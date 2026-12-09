r"""Banco offline de P2 (F10-04 §4.1): ¿mejora el LLM si consume las advertencias de P1?

Tres brazos sobre el corpus real, con la etapa real (`RequirementsStage`) y el cliente LLM de la
configuración local, sin servidor, sin Supabase y sin persistencia (nunca `run()` ni el
repositorio). El banco orquesta él mismo los lotes y reutiliza `_build_request`, `_parse` y
`_consolidate` de la etapa:

- **A = actual:** el lote de `_build_request` (método real) + prompt actual.
- **B = A + semántica de campos:** mismo lote + `B_SECTION` al final del `system`.
- **C = B + `issues`:** cada HU del lote lleva `"issues": [<rule_code>, …]` tras `content_sections`.

P1 corre con reglas **v4 explícitas** (`scripts/eval_p1_capture.segment`), sin depender del `.env`.
Marcadas = HU con `MISSING_BENEFIT` o `P1_FIELD_SUSPECT`; limpias = el resto.

Salida `clave=valor`, una fila por brazo × doc más el total:

    doc=total brazo=A validas=44 invalidas=0 retries=1 candidata=… requiere_aclaracion=… no_aplicable=… fallo=0 rf=…
    discrepancias b_vs_a=12 c_vs_a=15 c_vs_b=6

Volcados LOCALES (texto de terceros, `.gitignore`, jamás commiteados) en `datasets/pyunml/`:
`eval_f10-04_<brazo>.json` (caché reanudable de lotes: el banco salta los ya hechos con la misma
firma de modelo/num_ctx/semilla/lote), `eval_f10-04_<brazo>.txt` (por HU) y, con `--sheet`, la hoja
de verificación con la muestra (§4.2): (a) TODAS las HU con discrepancia de categoría entre
brazos, (b) todas las `P1_FIELD_SUSPECT`, (c) `--control` limpias al azar con `--seed` — el
control se elige sobre el corpus, independiente de la salida del LLM.

Uso:
    py scripts/eval_p2_flags.py --model qwen3.5:latest                       # 3 brazos × 4 docs
    py scripts/eval_p2_flags.py --model qwen3.5:latest --arms A              # un solo brazo
    py scripts/eval_p2_flags.py --model qwen3.5:latest --control 15 --seed 20261208 \
        --sheet datasets/pyunml/eval_f10-04_muestra.tsv
    py scripts/eval_p2_flags.py --report-only ...                            # solo la caché, sin LLM
    py scripts/eval_p2_flags.py datasets/pyunml/calibration_doc_U27.txt --arms A C         --out-dir <carpeta temporal>                                         # humo: no toca la caché real

Los `.txt` de PyUNML son datos de terceros y no se commitean (`datasets/README.md`).
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import json
import random
import sys
import time
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field, replace
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ai_service.clients.llm import LlmClient, LlmRequest  # noqa: E402
from ai_service.clients.llm_factory import LlmClientFactory  # noqa: E402
from ai_service.config import Settings  # noqa: E402
from ai_service.core.errors import LlmError  # noqa: E402
from ai_service.pipeline.contracts.common import LlmSettings, StoryValidationStatus  # noqa: E402
from ai_service.pipeline.contracts.p1 import UserStory  # noqa: E402
from ai_service.pipeline.contracts.p2 import P2Config  # noqa: E402
from ai_service.pipeline.prompts.p2 import ResolvedP2Prompt, resolve_p2_prompt  # noqa: E402
from ai_service.pipeline.stages import build_llm_parameters  # noqa: E402
from ai_service.pipeline.stages.p1_normalize import FIELD_SUSPECT_CODE  # noqa: E402
from ai_service.pipeline.stages.p2_requirements import RequirementsStage, _BatchResult  # noqa: E402
from ai_service.schemas.generations import LlmRun  # noqa: E402
from scripts.eval_p1_capture import BACKEND, DEFAULT_GLOB, doc_label, segment  # noqa: E402

P1_VERSION = "v4"
ARMS = ("A", "B", "C")
MARKED_CODES = ("MISSING_BENEFIT", FIELD_SUSPECT_CODE)
CATEGORIES = ("candidata_funcional", "requiere_aclaracion", "no_aplicable")
FAILED = "fallo"  # HU de un lote que no validó tras los reintentos
OUT_DIR = BACKEND / "datasets" / "pyunml"
OUT_PREFIX = "eval_f10-04"

# Brazo B (y C): explica al LLM los campos que produce P1. Se añade al final del `system`.
B_SECTION = """

---

## 6. Campos que produce P1 (informativo)

Cada HU llega con campos que la etapa P1 extrajo **automáticamente** de la declaración
«Como <rol>, quiero <objetivo>, para <beneficio>»:

- `role`: quién pide la funcionalidad.
- `objective`: lo que la HU pide que el sistema permita hacer (el «quiero …»).
- `benefit`: para qué lo pide (el «para …»). `benefit: null` significa que **P1 no encontró un
  beneficio explícito** en la HU. Por sí solo no hace a la HU ambigua ni funcionalmente
  incompleta: el beneficio explica el porqué, no el comportamiento del sistema.
- `content_sections`: secciones adicionales de la HU (criterios, reglas, notas) separadas del
  enunciado.

P1 es una heurística: el corte entre `objective` y `benefit` puede estar mal hecho. Si los campos
contradicen `original_text`, **manda `original_text`**.

P1 puede adjuntar a cada HU una lista `issues` con códigos informativos (si la entrada no la trae,
ignora este párrafo):

- `MISSING_BENEFIT`: no se encontró beneficio explícito (equivale a `benefit: null`).
- `P1_FIELD_SUSPECT`: el objetivo cubre muy poco del enunciado; el corte objetivo/beneficio puede
  ser prematuro y parte del comportamiento pedido puede haber quedado en `benefit`. Lee la HU
  completa en `original_text` antes de extraer los RF.

Estas señales son informativas: no son por sí solas motivo para cambiar la clasificación.
"""


# --------------------------------------------------------------------- modelos de datos
@dataclass(frozen=True, slots=True)
class Story:
    doc: str
    story: UserStory

    @property
    def key(self) -> str:
        return f"{self.doc}:{self.story.code}"

    @property
    def codes(self) -> tuple[str, ...]:
        return tuple(issue.rule_code for issue in self.story.issues)

    @property
    def marked(self) -> bool:
        return any(code in MARKED_CODES for code in self.codes)

    @property
    def suspect(self) -> bool:
        return FIELD_SUSPECT_CODE in self.codes

    @property
    def flags(self) -> str:
        return ",".join(c for c in self.codes if c in MARKED_CODES) or "-"


@dataclass(slots=True)
class StoryVerdict:
    """Lo que un brazo dijo de una HU (categoría y RF funcionales que la citan)."""

    category: str = FAILED
    rationale: str = ""
    clarification_items: tuple[str, ...] = ()
    requirements: list[dict[str, Any]] = field(default_factory=list)


@dataclass(slots=True)
class ArmRun:
    arm: str
    batches_ok: Counter[str] = field(default_factory=Counter)  # por doc
    batches_bad: Counter[str] = field(default_factory=Counter)
    retries: Counter[str] = field(default_factory=Counter)
    rf: Counter[str] = field(default_factory=Counter)
    verdicts: dict[str, StoryVerdict] = field(default_factory=dict)  # por Story.key


# --------------------------------------------------------------------- corpus
def load_corpus(paths: Sequence[Path]) -> list[Story]:
    stories: list[Story] = []
    for path in paths:
        text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
        output, _ = segment(text, P1_VERSION)
        if output is None:
            continue
        doc = doc_label(path)
        stories += [
            Story(doc, s) for s in output.user_stories if s.validation_status != StoryValidationStatus.INVALID
        ]
    return stories


def batches_of(stories: Sequence[Story], size: int) -> list[tuple[str, int, list[Story]]]:
    """Lotes por documento (una generación = un documento), en orden de P2."""
    out: list[tuple[str, int, list[Story]]] = []
    docs = list(dict.fromkeys(s.doc for s in stories))
    for doc in docs:
        own = [s for s in stories if s.doc == doc]
        for number, start in enumerate(range(0, len(own), size), start=1):
            out.append((doc, number, own[start : start + size]))
    return out


# --------------------------------------------------------------------- brazos
def arm_prompt(arm: str, base: ResolvedP2Prompt) -> ResolvedP2Prompt:
    if arm == "A":
        return base
    return ResolvedP2Prompt(prompt_version=f"{base.prompt_version}+f10-04-{arm}", text=base.text + B_SECTION)


def build_arm_request(stage: RequirementsStage, arm: str, prompt: ResolvedP2Prompt, batch: Sequence[Story]) -> LlmRequest:
    """`_build_request` real; en C se inyecta `issues` por HU en el JSON del lote, tras `content_sections`."""
    request = stage._build_request(prompt, [s.story for s in batch])
    if arm != "C":
        return request
    head, sep, body = request.prompt.partition("\n\n")
    payload = json.loads(body)
    by_code = {s.story.code: s for s in batch}
    for item in payload["user_stories"]:
        item["issues"] = list(by_code[item["code"]].codes)
    return replace(request, prompt=head + sep + json.dumps(payload, ensure_ascii=False, indent=2))


def make_stage(llm: LlmClient, settings: Settings, model: str, size: int, retries: int, llm_seed: int | None) -> RequirementsStage:
    parameters = build_llm_parameters(settings)
    if llm_seed is not None:
        parameters["seed"] = llm_seed  # Ollama lo admite en `options`; los SDK lo vuelcan de `extra`
    config = P2Config(
        prompt_version=settings.p2_prompt_version,
        llm=LlmSettings(provider=settings.llm_provider, model=model, parameters=parameters),
        max_stories_per_call=size,
        max_retries=retries,
    )
    # Sin repositorio: el banco nunca llama a `run()` ni persiste nada.
    return RequirementsStage(llm_client=llm, prompt_resolver=resolve_p2_prompt, results=None, config=config)  # type: ignore[arg-type]


async def call_batch(stage: RequirementsStage, request: LlmRequest, batch: Sequence[Story], number: int, max_retries: int) -> dict[str, Any]:
    """Un lote con reintentos (como `_run_batch`, pero un fallo se registra en vez de abortar)."""
    context = SimpleNamespace(generation_id=uuid4())
    codes = {s.story.code for s in batch}
    errors: list[str] = []
    last_raw: str | None = None
    started = time.monotonic()
    for attempt in range(1, max_retries + 2):
        try:
            response = await stage._llm.complete(request)
        except LlmError as exc:
            errors.append(exc.code)
            continue
        last_raw = response.text
        if stage._parse(context, response, codes, number, attempt) is not None:  # type: ignore[arg-type]
            return {"ok": True, "raw": response.text, "retries": attempt - 1, "errors": errors,
                    "seconds": round(time.monotonic() - started, 1)}
        errors.append("LLM_INVALID_OUTPUT")
    # `last_raw`: la última salida no válida, para diagnosticar el lote (con temperature=0 y semilla
    # los reintentos suelen repetir la misma salida).
    return {"ok": False, "raw": None, "last_raw": last_raw, "retries": max_retries, "errors": errors,
            "seconds": round(time.monotonic() - started, 1)}


# --------------------------------------------------------------------- caché
def run_signature(*, provider: str, model: str, parameters: dict[str, Any],
                  batch_size: int, max_retries: int, paths: Sequence[Path]) -> dict[str, Any]:
    """Firma de comparabilidad de la caché: qué docs/modelo/parámetros — no el orden del CLI.

    El orden de `paths` no cambia ni los lotes (se agrupan por doc) ni los veredictos, así que
    reanudar con los mismos docs citados en otro orden comparte caché en vez de rechazarse.
    """
    return {
        "provider": provider, "model": model, "parameters": parameters,
        "batch_size": batch_size, "max_retries": max_retries, "p1": P1_VERSION,
        "docs": sorted(doc_label(p) for p in paths),
    }


def cache_path(arm: str) -> Path:
    return OUT_DIR / f"{OUT_PREFIX}_{arm}.json"


def load_cache(arm: str, signature: dict[str, Any], fresh: bool) -> dict[str, Any]:
    path = cache_path(arm)
    if fresh or not path.exists():
        return {"signature": signature, "batches": {}}
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("signature") != signature:
        raise SystemExit(
            f"La caché {path.name} es de otra configuración ({data.get('signature')}); "
            "usa --fresh para descartarla o repite con la misma firma."
        )
    return data


def save_cache(arm: str, data: dict[str, Any]) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cache_path(arm).write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


async def run_arm(stage: RequirementsStage, arm: str, batches: list[tuple[str, int, list[Story]]],
                  data: dict[str, Any], max_retries: int, offline: bool) -> None:
    prompt = arm_prompt(arm, resolve_p2_prompt(stage._config.prompt_version))
    total = len(batches)
    for index, (doc, number, batch) in enumerate(batches, start=1):
        key = f"{doc}#{number}"
        if key in data["batches"] or offline:
            continue
        request = build_arm_request(stage, arm, prompt, batch)
        record = await call_batch(stage, request, batch, number, max_retries)
        record["codes"] = [s.story.code for s in batch]
        data["batches"][key] = record
        save_cache(arm, data)  # tras cada lote: la corrida es reanudable
        status = "ok" if record["ok"] else "INVALIDO"
        print(f"  brazo={arm} lote={index}/{total} {key} {status} retries={record['retries']} s={record['seconds']}",
              file=sys.stderr, flush=True)


def summarize_arm(stage: RequirementsStage, arm: str, batches: list[tuple[str, int, list[Story]]], data: dict[str, Any]) -> ArmRun:
    run = ArmRun(arm)
    context = SimpleNamespace(generation_id=uuid4())
    per_doc: dict[str, list[_BatchResult]] = {}
    for doc, number, batch in batches:
        record = data["batches"].get(f"{doc}#{number}")
        if record is None:
            continue
        if not record["ok"]:
            run.batches_bad[doc] += 1
            run.retries[doc] += record["retries"]
            continue
        response = SimpleNamespace(text=record["raw"])
        parsed = stage._parse(context, response, {s.story.code for s in batch}, number, 0)  # type: ignore[arg-type]
        assert parsed is not None, f"la caché de {arm} {doc}#{number} ya no valida"
        run.batches_ok[doc] += 1
        run.retries[doc] += record["retries"]
        dummy = LlmRun(provider="-", model="-", prompt_version="-", attempts=1)
        per_doc.setdefault(doc, []).append(_BatchResult(response=parsed, run=dummy, retries=record["retries"]))
    for doc, results in per_doc.items():
        output, _ = stage._consolidate(results)  # numeración RF por documento, como una generación
        run.rf[doc] = len(output.requirements)
        for item in output.classifications:
            run.verdicts[f"{doc}:{item.user_story_code}"] = StoryVerdict(
                category=item.category.value, rationale=item.rationale, clarification_items=item.clarification_items
            )
        for requirement in output.requirements:
            for code in requirement.user_story_codes:
                verdict = run.verdicts.get(f"{doc}:{code}")
                if verdict is not None:
                    verdict.requirements.append(
                        {"code": requirement.code, "description": requirement.description,
                         "source_text": requirement.source_text}
                    )
    return run


# --------------------------------------------------------------------- informe
def category(run: ArmRun, story: Story) -> str:
    verdict = run.verdicts.get(story.key)
    return verdict.category if verdict else FAILED


def arm_line(run: ArmRun, stories: Sequence[Story], doc: str) -> str:
    own = [s for s in stories if doc == "total" or s.doc == doc]
    docs = {s.doc for s in own}
    pick = lambda counter: sum(counter[d] for d in docs)  # noqa: E731
    cats = Counter(category(run, s) for s in own)
    marked = [s for s in own if s.marked]
    clean = [s for s in own if not s.marked]

    def group(name: str, group_stories: list[Story]) -> str:
        c = Counter(category(run, s) for s in group_stories)
        rf = sum(len(run.verdicts[s.key].requirements) for s in group_stories if s.key in run.verdicts)
        return (f"{name}={len(group_stories)} {name}_candidata={c['candidata_funcional']} "
                f"{name}_aclaracion={c['requiere_aclaracion']} {name}_no_aplicable={c['no_aplicable']} "
                f"{name}_rf={rf}")

    return (
        f"doc={doc} brazo={run.arm} validas={pick(run.batches_ok)} invalidas={pick(run.batches_bad)} "
        f"retries={pick(run.retries)} candidata={cats['candidata_funcional']} "
        f"requiere_aclaracion={cats['requiere_aclaracion']} no_aplicable={cats['no_aplicable']} "
        f"fallo={cats[FAILED]} rf={pick(run.rf)} {group('marcadas', marked)} {group('limpias', clean)}"
    )


def discrepancy_line(runs: dict[str, ArmRun], stories: Sequence[Story]) -> str:
    pairs = [(x, y) for x, y in (("B", "A"), ("C", "A"), ("C", "B")) if x in runs and y in runs]
    parts = []
    for x, y in pairs:
        diff = [s for s in stories if category(runs[x], s) != category(runs[y], s)]
        parts.append(f"{x.lower()}_vs_{y.lower()}={len(diff)} "
                     f"{x.lower()}_vs_{y.lower()}_marcadas={sum(s.marked for s in diff)}")
    return "discrepancias " + " ".join(parts) if parts else "discrepancias (un solo brazo)"


def transitions(runs: dict[str, ArmRun], stories: Sequence[Story]) -> list[str]:
    """Matriz de cambios de categoría respecto de A, por grupo (marcadas/limpias)."""
    lines: list[str] = []
    for arm in ("B", "C"):
        if arm not in runs or "A" not in runs:
            continue
        for name, marked in (("marcadas", True), ("limpias", False)):
            moves = Counter(
                f"{category(runs['A'], s)}->{category(runs[arm], s)}"
                for s in stories if s.marked == marked and category(runs["A"], s) != category(runs[arm], s)
            )
            body = " ".join(f"{k}={v}" for k, v in sorted(moves.items())) or "-"
            lines.append(f"cambios {arm.lower()}_vs_a grupo={name} {body}")
    return lines


def dump_arm(run: ArmRun, stories: Sequence[Story]) -> Path:
    # `--report-only` sobre una carpeta nueva no pasa por `save_cache`: el volcado crea su carpeta.
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"{OUT_PREFIX}_{run.arm}.txt"
    lines: list[str] = []
    for s in stories:
        v = run.verdicts.get(s.key, StoryVerdict())
        lines.append(f"## {s.key} pos={s.story.position} flags={s.flags} brazo={run.arm} categoria={v.category}")
        lines.append(f"texto: {' '.join(s.story.original_text.split())}")
        lines.append(f"rationale: {v.rationale}")
        for item in v.clarification_items:
            lines.append(f"aclarar: {item}")
        for rf in v.requirements:
            lines.append(f"{rf['code']}: {rf['description']}  [fuente: {rf['source_text']}]")
        lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")
    return path


# --------------------------------------------------------------------- muestra (§4.2)
def choose_sample(runs: dict[str, ArmRun], stories: Sequence[Story], control: int, seed: int) -> list[tuple[Story, str]]:
    """(a) discrepancias de categoría, (b) `P1_FIELD_SUSPECT`, (c) control de limpias con semilla.

    El control se elige sobre TODAS las limpias del corpus (no sobre la salida del LLM), así que
    queda fijado por la semilla antes de mirar nada.
    """
    clean = [s for s in stories if not s.marked]
    picked = {s.key for s in random.Random(seed).sample(clean, min(control, len(clean)))}
    sample: list[tuple[Story, str]] = []
    for s in stories:
        reasons = []
        if len({category(run, s) for run in runs.values()}) > 1:
            reasons.append("discrepancia")
        if s.suspect:
            reasons.append("field_suspect")
        if s.key in picked:
            reasons.append("control")
        if reasons:
            sample.append((s, "+".join(reasons)))
    return sample


SHEET_COLUMNS = ("n", "doc", "code", "pos", "flags_p1", "motivo", "cat_A", "cat_B", "cat_C",
                 "ok_A", "ok_B", "ok_C", "rf_ok_A", "rf_ok_B", "rf_ok_C", "cambio_B", "cambio_C", "nota")


def sample_lines(sample: Sequence[tuple[Story, str]], runs: dict[str, ArmRun]) -> list[str]:
    return [
        f"muestra n={n} doc={s.doc} code={s.story.code} pos={s.story.position} flags={s.flags} motivo={why} "
        + " ".join(f"{arm}={category(runs[arm], s)}" for arm in ARMS if arm in runs)
        for n, (s, why) in enumerate(sample, start=1)
    ]


def write_sheet(path: Path, sample: Sequence[tuple[Story, str]], runs: dict[str, ArmRun]) -> None:
    """Hoja LOCAL con texto (UTF-8 con BOM, abre en Excel/Sheets); veredictos vacíos."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle, delimiter="\t")
        writer.writerow((*SHEET_COLUMNS, "texto"))
        for n, (s, why) in enumerate(sample, start=1):
            cats = [category(runs[a], s) if a in runs else "" for a in ARMS]
            writer.writerow((n, s.doc, s.story.code, s.story.position, s.flags, why, *cats,
                             *([""] * 9), " ".join(s.story.original_text.split())))


# --------------------------------------------------------------------- main
def main(argv: list[str] | None = None) -> int:
    global OUT_DIR
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("docs", nargs="*", type=Path, help=f"documentos .txt (default: {DEFAULT_GLOB})")
    parser.add_argument("--arms", nargs="+", default=list(ARMS), choices=ARMS)
    parser.add_argument("--model", help="modelo (default: LLM_MODEL de la configuración local)")
    parser.add_argument("--num-ctx", type=int, help="num_ctx de Ollama (default: LLM_NUM_CTX)")
    parser.add_argument("--llm-seed", type=int, default=20261208, help="semilla del LLM (Ollama `options.seed`)")
    defaults = Settings.model_fields
    parser.add_argument("--batch-size", type=int, default=defaults["p2_max_stories_per_call"].default)
    parser.add_argument("--max-retries", type=int, default=defaults["p2_max_retries"].default)
    parser.add_argument("--control", type=int, default=15, help="HU limpias de control en la muestra")
    parser.add_argument("--seed", type=int, default=20261208, help="semilla del control de la muestra")
    parser.add_argument("--sheet", type=Path, help="escribe la hoja de verificación (TSV LOCAL, con texto)")
    parser.add_argument("--report-only", action="store_true", help="no llama al LLM: informe desde la caché")
    parser.add_argument("--fresh", action="store_true", help="descarta la caché de los brazos pedidos")
    parser.add_argument("--out-dir", type=Path,
                        help="carpeta de cachés y volcados (default: datasets/pyunml; otra para corridas de humo)")
    args = parser.parse_args(argv)
    OUT_DIR = args.out_dir or OUT_DIR

    paths = args.docs or sorted(BACKEND.glob(DEFAULT_GLOB))
    if not paths:
        print(f"No hay documentos en {DEFAULT_GLOB} (datos locales, no se commitean).", file=sys.stderr)
        return 2
    stories = load_corpus(paths)
    batches = batches_of(stories, args.batch_size)

    settings = Settings(llm_temperature=0.0, **({"llm_num_ctx": args.num_ctx} if args.num_ctx else {}))
    model = args.model or settings.llm_model
    if not model:
        print("Falta el modelo: --model o LLM_MODEL.", file=sys.stderr)
        return 2
    llm: LlmClient = LlmClientFactory.create(settings)
    stage = make_stage(llm, settings, model, args.batch_size, args.max_retries, args.llm_seed)
    signature = run_signature(
        provider=settings.llm_provider, model=model, parameters=stage._config.llm.parameters,
        batch_size=args.batch_size, max_retries=args.max_retries, paths=paths,
    )
    print(
        f"config proveedor={settings.llm_provider} modelo={model} temperature={settings.llm_temperature} "
        f"num_ctx={stage._config.llm.parameters.get('num_ctx', '-')} semilla={args.llm_seed} "
        f"lote={args.batch_size} max_retries={args.max_retries} p1={P1_VERSION} "
        f"carpeta={OUT_DIR.as_posix()} "
        f"historias={len(stories)} marcadas={sum(s.marked for s in stories)} "
        f"missing_benefit={sum('MISSING_BENEFIT' in s.codes for s in stories)} "
        f"field_suspect={sum(s.suspect for s in stories)} lotes={len(batches)}"
    )

    async def go() -> dict[str, ArmRun]:
        runs: dict[str, ArmRun] = {}
        try:
            for arm in args.arms:
                data = load_cache(arm, signature, args.fresh and not args.report_only)
                await run_arm(stage, arm, batches, data, args.max_retries, args.report_only)
                runs[arm] = summarize_arm(stage, arm, batches, data)
        finally:
            await llm.aclose()
        return runs

    runs = asyncio.run(go())
    docs = list(dict.fromkeys(s.doc for s in stories))
    for arm, run in runs.items():
        for doc in (*docs, "total"):
            print(arm_line(run, stories, doc))
        print(f"volcado brazo={arm} {dump_arm(run, stories).as_posix()}")
    print(discrepancy_line(runs, stories))
    print("\n".join(transitions(runs, stories)))
    sample = choose_sample(runs, stories, args.control, args.seed)
    print(f"muestra total={len(sample)} control={args.control} seed={args.seed}")
    print("\n".join(sample_lines(sample, runs)))
    if args.sheet:
        write_sheet(args.sheet, sample, runs)
        print(f"hoja {args.sheet.as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
