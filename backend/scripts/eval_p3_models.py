r"""Banco offline de P3 (F11-01 §4): modelo local de embeddings sobre los RF congelados de F10-05.

Tres brazos (todos locales, in-process, D-F11-1) sobre la MISMA entrada:

- **A = actual:** `all-mpnet-base-v2` (768, baseline obligatorio).
- **B:** `paraphrase-multilingual-mpnet-base-v2` (768, ~50 idiomas, español incluido).
- **C:** `distiluse-base-multilingual-cased-v2` (512, multilingüe liviano).

Única entrada: `datasets/pyunml/eval_f10-05_A.json` (caché del brazo A de F10-05, D-F11-4). Se
verifica su sha256 antes de empezar; si no cuadra, el banco se detiene. Los RF salen del JSON
crudo del LLM guardado en la caché, parseado y numerado con los métodos reales de la etapa P2
(`_parse` + `_consolidate`, como `scripts/eval_p2_flags.summarize_arm`) y cargado con
`scripts/eval_p2_rubric.load_cache` (verificación de firma). No se leen los `.txt` del corpus,
no se instancia `Settings` (no hace falta `.env` ni claves), no hay LLM ni red salvo la descarga
inicial de los modelos al caché de HuggingFace del usuario.

Por brazo: texto con la plantilla actual (`{description}`), `normalize_embeddings=True`, lotes de
32; P4 con los params ACTUALES fijos (`hdbscan`, `cosine` → `algorithm="generic"`,
`min_cluster_size=2`, `min_samples=1`) y la misma guarda D-32 de la etapa. Se clusteriza por
conjunto: muestra = U27+US21+US24 (un solo P4 sobre los tres docs) y held-out = US28.

Salidas LOCALES (texto de terceros, `.gitignore`):
`datasets/pyunml/eval_f11-01_<brazo>_vectors.json` (vectores por brazo; insumo de F11-02) y
`datasets/pyunml/eval_f11-01_report.md` (tabla + composición; también a stdout).
`--report-only` regenera el informe desde las cachés de vectores sin cargar ningún modelo.

Uso:
    py scripts/eval_p3_models.py                     # 3 brazos
    py scripts/eval_p3_models.py --arms A            # un brazo
    py scripts/eval_p3_models.py --report-only       # solo cachés de vectores, sin modelos
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
import time
from collections import Counter
from collections.abc import Sequence
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ai_service.config import Settings  # noqa: E402  (solo defaults de clase: nunca se instancia)
from ai_service.pipeline.contracts.common import LlmSettings  # noqa: E402
from ai_service.pipeline.contracts.p2 import P2Config  # noqa: E402
from ai_service.pipeline.prompts.p2 import resolve_p2_prompt  # noqa: E402
from ai_service.pipeline.stages.p2_requirements import RequirementsStage, _BatchResult  # noqa: E402
from ai_service.schemas.generations import LlmRun  # noqa: E402
from scripts import eval_p2_rubric as rubric  # noqa: E402
from scripts.eval_p1_capture import BACKEND  # noqa: E402

OUT_DIR = BACKEND / "datasets" / "pyunml"
OUT_PREFIX = "eval_f11-01"
INPUT_ARM = "A"  # caché del brazo A de F10-05
INPUT_SHA256 = "75565673144ad846ac580f8af255e19abe9b5fb5f463a0200b1af4932f108f9e"  # issue §1 (2026-12-10)
INPUT_SIGNATURE: dict[str, Any] = {
    "provider": "ollama", "model": "qwen3.5:latest",
    "parameters": {"temperature": 0.0, "num_ctx": 16384, "think": False, "seed": 20261208},
    "batch_size": 5, "max_retries": 2, "p1": "v4", "docs": ["U27", "US21", "US24", "US28"],
    "bench": "eval_f10-05", "arm": "A", "prompt_sha": "dc142f09aa3ad208",
}

MODELS: dict[str, str] = {
    "A": "all-mpnet-base-v2",
    "B": "paraphrase-multilingual-mpnet-base-v2",
    "C": "distiluse-base-multilingual-cased-v2",
}
EXPECTED_DIM = {"A": 768, "B": 768, "C": 512}
SETS: dict[str, tuple[str, ...]] = {"muestra": ("U27", "US21", "US24"), "heldout": ("US28",)}

_DEFAULTS = Settings.model_fields  # defaults de clase: no lee .env ni exige LLM_MODEL
TEMPLATE = _DEFAULTS["p3_input_template"].default
NORMALIZE = _DEFAULTS["p3_normalize"].default
BATCH_SIZE = _DEFAULTS["p3_batch_size"].default
METRIC = _DEFAULTS["p4_metric"].default
P4_PARAMS = {"min_cluster_size": _DEFAULTS["p4_min_cluster_size"].default,
             "min_samples": _DEFAULTS["p4_min_samples"].default}
DESC_CUT = 90


# --------------------------------------------------------------------- entrada
def sha256_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def p2_stage() -> RequirementsStage:
    """Etapa P2 solo para `_parse`/`_consolidate`: sin LLM, sin repositorio, sin `Settings()`."""
    config = P2Config(
        prompt_version=_DEFAULTS["p2_prompt_version"].default,
        llm=LlmSettings(provider=INPUT_SIGNATURE["provider"], model=INPUT_SIGNATURE["model"],
                        parameters=dict(INPUT_SIGNATURE["parameters"])),
        max_stories_per_call=INPUT_SIGNATURE["batch_size"],
        max_retries=INPUT_SIGNATURE["max_retries"],
    )
    return RequirementsStage(llm_client=None, prompt_resolver=resolve_p2_prompt, results=None, config=config)  # type: ignore[arg-type]


def load_requirements() -> tuple[list[dict[str, str]], dict[str, Any]]:
    """RF congelados por documento (`doc`, `code`, `description`), numerados como una generación."""
    data = rubric.load_cache(INPUT_ARM, INPUT_SIGNATURE, fresh=False)
    stage = p2_stage()
    context = SimpleNamespace(generation_id=uuid4())
    per_doc: dict[str, list[_BatchResult]] = {}
    bad: list[str] = []
    stories: Counter[str] = Counter()
    for key, record in data["batches"].items():  # orden de inserción = orden de la corrida
        doc, number = key.split("#")
        if not record["ok"]:
            bad.append(key)
            continue
        parsed = stage._parse(context, SimpleNamespace(text=record["raw"]), set(record["codes"]), int(number), 0)  # type: ignore[arg-type]
        assert parsed is not None, f"la caché {key} ya no valida con el parser actual de P2"
        stories[doc] += len(record["codes"])
        dummy = LlmRun(provider="-", model="-", prompt_version="-", attempts=1)
        per_doc.setdefault(doc, []).append(_BatchResult(response=parsed, run=dummy, retries=record["retries"]))
    rows: list[dict[str, str]] = []
    for doc in INPUT_SIGNATURE["docs"]:
        output, _ = stage._consolidate(per_doc.get(doc, []))
        rows += [{"doc": doc, "code": rf.code, "description": rf.description} for rf in output.requirements]
    meta = {"failed_batches": bad, "stories_ok": dict(stories), "batches": len(data["batches"])}
    return rows, meta


# --------------------------------------------------------------------- embeddings
def hf_model_dir(model: str) -> Path:
    from huggingface_hub.constants import HF_HUB_CACHE

    return Path(HF_HUB_CACHE) / f"models--sentence-transformers--{model}"


def dir_bytes(path: Path) -> int:
    return sum(f.stat().st_size for f in path.rglob("*") if f.is_file() and not f.is_symlink()) if path.exists() else 0


def embed_arm(arm: str, rows: Sequence[dict[str, str]]) -> dict[str, Any]:
    from sentence_transformers import SentenceTransformer

    model_name = MODELS[arm]
    cache_dir = hf_model_dir(model_name)
    cached_before = dir_bytes(cache_dir) > 0
    start = time.perf_counter()
    model = SentenceTransformer(model_name)
    first_load = time.perf_counter() - start
    warm_load = first_load
    if not cached_before:  # la primera carga incluyó la descarga: medir también la carga en caliente
        del model
        start = time.perf_counter()
        model = SentenceTransformer(model_name)
        warm_load = time.perf_counter() - start
    texts = [TEMPLATE.format(code=r["code"], description=r["description"]) for r in rows]
    start = time.perf_counter()
    raw = model.encode(texts, batch_size=BATCH_SIZE, normalize_embeddings=NORMALIZE,
                       convert_to_numpy=True, show_progress_bar=False)
    encode_seconds = time.perf_counter() - start
    vectors = [[float(x) for x in v] for v in raw.tolist()]
    dim = (getattr(model, "get_embedding_dimension", None) or model.get_sentence_embedding_dimension)()
    # sanity (§6): dimensión esperada, finitos, uno por RF
    assert dim == EXPECTED_DIM[arm], f"brazo {arm}: dimensión {dim} != {EXPECTED_DIM[arm]}"
    assert len(vectors) == len(rows), f"brazo {arm}: {len(vectors)} vectores para {len(rows)} RF"
    assert all(len(v) == dim and all(math.isfinite(x) for x in v) for v in vectors), f"brazo {arm}: vector inválido"
    return {
        "signature": {"bench": OUT_PREFIX, "arm": arm, "model": model_name, "input": "eval_f10-05_A.json",
                      "input_sha256": INPUT_SHA256, "template": TEMPLATE, "normalize": NORMALIZE,
                      "batch_size": BATCH_SIZE},
        "dimension": dim,
        "downloaded_this_run": not cached_before,
        "download_bytes": dir_bytes(cache_dir),
        "load_seconds_first": round(first_load, 2),
        "load_seconds_warm": round(warm_load, 2),
        "encode_seconds": round(encode_seconds, 2),
        "items": [{**r, "vector": v} for r, v in zip(rows, vectors, strict=True)],
    }


def vectors_path(arm: str) -> Path:
    return OUT_DIR / f"{OUT_PREFIX}_{arm}_vectors.json"


# --------------------------------------------------------------------- P4 (params actuales fijos)
def cluster(vectors: Sequence[Sequence[float]]) -> list[int]:
    import hdbscan
    import numpy as np

    if len(vectors) < P4_PARAMS["min_cluster_size"]:  # guarda D-32 de la etapa
        return [-1] * len(vectors)
    params: dict[str, Any] = dict(P4_PARAMS)
    if METRIC == "cosine":
        params["algorithm"] = "generic"
    return [int(x) for x in hdbscan.HDBSCAN(metric=METRIC, **params).fit_predict(np.asarray(vectors, dtype=np.float64))]


def analyze(cache: dict[str, Any], set_name: str) -> dict[str, Any]:
    items = [i for i in cache["items"] if i["doc"] in SETS[set_name]]
    labels = cluster([i["vector"] for i in items])
    groups: dict[int, list[dict[str, Any]]] = {}
    for item, label in zip(items, labels, strict=True):
        if label >= 0:
            groups.setdefault(label, []).append(item)
    ranked = sorted(groups.values(), key=lambda g: (-len(g), min(f"{i['doc']}:{i['code']}" for i in g)))
    unassigned = labels.count(-1)
    warning = "INSUFFICIENT_REQUIREMENTS" if not groups else ("UNASSIGNED_REQUIREMENTS" if unassigned else "-")
    return {"n": len(items), "clusters": len(groups), "unassigned": unassigned,
            "largest": len(ranked[0]) if ranked else 0, "top": ranked[:2], "warning": warning,
            "sizes": sorted((len(g) for g in groups.values()), reverse=True)}


# --------------------------------------------------------------------- informe
def short(text: str) -> str:
    text = " ".join(text.split())
    return text if len(text) <= DESC_CUT else text[: DESC_CUT - 1] + "…"


def report(caches: dict[str, dict[str, Any]], meta: dict[str, Any] | None) -> str:
    lines = [f"# {OUT_PREFIX} — banco P3 (modelos de embeddings)", "",
             f"- Entrada: `eval_f10-05_A.json` sha256 `{INPUT_SHA256}` (verificado al cargar)",
             f"- P3: plantilla `{TEMPLATE}`, normalize={NORMALIZE}, lote={BATCH_SIZE}; "
             f"P4: hdbscan metric={METRIC} {P4_PARAMS} (algorithm=generic)",
             f"- Conjuntos: muestra = {'+'.join(SETS['muestra'])}; held-out = {'+'.join(SETS['heldout'])}"]
    if meta:
        lines.append(f"- Lotes de la caché: {meta['batches']}, fallidos (HU fuera): {', '.join(meta['failed_batches']) or '-'}")
    lines += ["", "| Brazo | Modelo | Conjunto | Dim | RF | clusters_count | UNASSIGNED (%) | Cluster mayor | "
              "Aviso P4 | Carga (s) | Descarga |", "|---|---|---|---|---|---|---|---|---|---|---|"]
    results = {arm: {s: analyze(c, s) for s in SETS} for arm, c in caches.items()}
    for arm, cache in caches.items():
        load = f"{cache['load_seconds_warm']}"
        if cache["downloaded_this_run"]:
            load += f" (1.ª con descarga {cache['load_seconds_first']})"
        size = f"{cache['download_bytes'] / 1e6:.0f} MB" + ("" if cache["downloaded_this_run"] else " (ya en caché)")
        for s, r in results[arm].items():
            pct = 100 * r["unassigned"] / r["n"] if r["n"] else 0
            lines.append(f"| {arm} | `{cache['signature']['model']}` | {s} | {cache['dimension']} | {r['n']} | "
                         f"{r['clusters']} | {r['unassigned']} ({pct:.1f} %) | {r['largest']} | {r['warning']} | "
                         f"{load} | {size} |")
    lines += ["", "Tamaños de cluster (desc.):", ""]
    for arm in caches:
        for s, r in results[arm].items():
            lines.append(f"- {arm} {s}: {r['sizes']}")
    lines += ["", "## Composición: 2 clusters mayores por brazo y conjunto", ""]
    for arm in caches:
        for s, r in results[arm].items():
            for rank, group in enumerate(r["top"], start=1):
                lines.append(f"### {arm} · {s} · cluster #{rank} ({len(group)} RF)")
                lines += [f"- {i['doc']}:{i['code']} — {short(i['description'])}" for i in group]
                lines.append("")
    return "\n".join(lines).rstrip() + "\n"


# --------------------------------------------------------------------- main
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--arms", nargs="+", default=list(MODELS), choices=list(MODELS))
    parser.add_argument("--report-only", action="store_true", help="informe desde las cachés de vectores, sin modelos")
    args = parser.parse_args(argv)

    meta = None
    if not args.report_only:
        source = rubric.cache_path(INPUT_ARM)
        if not source.exists():
            print(f"Falta la entrada {source.as_posix()} (viaja fuera de git).", file=sys.stderr)
            return 2
        digest = sha256_of(source)
        if digest != INPUT_SHA256:
            print(f"sha256 de {source.name} = {digest} != {INPUT_SHA256}: FRENO (issue §1).", file=sys.stderr)
            return 2
        print(f"entrada {source.name} sha256={digest} ok", file=sys.stderr)
        rows, meta = load_requirements()
        print(f"rf={len(rows)} por_doc={dict(Counter(r['doc'] for r in rows))} "
              f"hu_ok={meta['stories_ok']} lotes_fallidos={meta['failed_batches']}", file=sys.stderr)
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        for arm in args.arms:
            print(f"brazo={arm} modelo={MODELS[arm]} …", file=sys.stderr, flush=True)
            try:
                cache = embed_arm(arm, rows)
            except OSError as exc:  # red/descarga: el brazo queda «no corrido», sin inferir nada
                print(f"brazo={arm} NO CORRIDO: {exc}", file=sys.stderr)
                continue
            cache["input_meta"] = meta
            vectors_path(arm).write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
            print(f"brazo={arm} dim={cache['dimension']} carga={cache['load_seconds_warm']}s "
                  f"encode={cache['encode_seconds']}s -> {vectors_path(arm).as_posix()}", file=sys.stderr)

    caches: dict[str, dict[str, Any]] = {}
    for arm in args.arms:
        path = vectors_path(arm)
        if not path.exists():
            print(f"brazo={arm}: sin caché de vectores ({path.name}) — no corrido", file=sys.stderr)
            continue
        cache = json.loads(path.read_text(encoding="utf-8"))
        if cache["signature"]["input_sha256"] != INPUT_SHA256 or cache["signature"]["model"] != MODELS[arm]:
            raise SystemExit(f"{path.name} es de otra configuración: {cache['signature']}")
        caches[arm] = cache
        meta = meta or cache.get("input_meta")
    if not caches:
        return 2
    text = report(caches, meta)
    (OUT_DIR / f"{OUT_PREFIX}_report.md").write_text(text, encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
