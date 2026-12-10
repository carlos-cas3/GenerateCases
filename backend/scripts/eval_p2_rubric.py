r"""Banco offline de P2 (F10-05 §4.1): rúbrica RF / RNF / negocio en el prompt.

Tres brazos CUMULATIVOS sobre el corpus real, con la etapa real (`RequirementsStage`) y el cliente
LLM de la configuración local, sin servidor, sin Supabase y sin persistencia. Reutiliza los
helpers del banco de F10-04 (`scripts/eval_p2_flags.py`: corpus P1 v4, lotes por documento,
`make_stage`, `call_batch` con reintentos, `run_signature`, `summarize_arm`, `arm_line`):

- **A = actual:** el lote de `_build_request` (método real) + prompt actual, sin cambios.
- **R3 = A + cascada de clasificación** (Q1–Q3 con precedencia): `R3_SECTION` al final del `system`.
- **R5 = R3 + filtro de fidelidad** (Q4–Q5 sobre los RF extraídos): `R3_SECTION + R5_SECTION`.

El lote NO cambia entre brazos: la rúbrica es solo texto del prompt. R3−A mide la cascada y
R5−R3 mide el filtro, en una sola corrida.

Salida `clave=valor`: una fila por brazo × doc más el total, discrepancias de categoría y de RF
entre brazos, la matriz de cambios respecto de A, el marcador de los 5 casos semilla y de los
controles heredados de F10-04 (solo categoría: la fidelidad de los RF la juzga el humano) y la
muestra de verificación (§4.2).

Volcados LOCALES (texto de terceros, `.gitignore`, jamás commiteados) en `datasets/pyunml/`:
`eval_f10-05_<brazo>.json` (caché reanudable por lote; la firma incluye modelo/num_ctx/semilla/
lote/docs y el hash del prompt del brazo, así que cambiar la redacción de la rúbrica invalida la
caché en vez de mezclar corridas), `eval_f10-05_<brazo>.txt` (por HU) y, con `--sheet`, la hoja de
verificación con texto. `--csv` escribe la misma muestra SIN texto (esqueleto commiteable de
`docs/calibracion_resultados/eval_f10-05_veredictos.csv`; los veredictos se transcriben después).

Uso:
    py scripts/eval_p2_rubric.py --model qwen3.5:latest                      # 3 brazos × 4 docs
    py scripts/eval_p2_rubric.py --model qwen3.5:latest --arms A R3          # brazos sueltos
    py scripts/eval_p2_rubric.py --model qwen3.5:latest --control 10 --seed 20261209 \
        --sheet datasets/pyunml/eval_f10-05_muestra.tsv
    py scripts/eval_p2_rubric.py --report-only ...                           # solo la caché, sin LLM
    py scripts/eval_p2_rubric.py datasets/pyunml/calibration_doc_U27.txt --arms A R5 \
        --out-dir <carpeta temporal>                                        # humo: no toca la caché real

Los `.txt` de PyUNML son datos de terceros y no se commitean (`datasets/README.md`).
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import hashlib
import json
import random
import sys
from collections import Counter
from collections.abc import Sequence
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ai_service.clients.llm import LlmClient  # noqa: E402
from ai_service.clients.llm_factory import LlmClientFactory  # noqa: E402
from ai_service.config import Settings  # noqa: E402
from ai_service.pipeline.prompts.p2 import ResolvedP2Prompt, resolve_p2_prompt  # noqa: E402
from ai_service.pipeline.stages.p2_requirements import RequirementsStage  # noqa: E402
from scripts.eval_p1_capture import BACKEND, DEFAULT_GLOB  # noqa: E402
from scripts.eval_p2_flags import (  # noqa: E402
    FAILED,
    P1_VERSION,
    ArmRun,
    Story,
    StoryVerdict,
    arm_line,
    batches_of,
    call_batch,
    category,
    load_corpus,
    make_stage,
    run_signature,
    summarize_arm,
)

ARMS = ("A", "R3", "R5")
OUT_DIR = BACKEND / "datasets" / "pyunml"
OUT_PREFIX = "eval_f10-05"
F10_04_CSV = BACKEND / "docs" / "calibracion_resultados" / "eval_f10-04_veredictos.csv"

# Texto candidato de §1 del issue (D-2 abierta: la redacción final la madura el responsable).
R3_SECTION = """

---

## 6. Preguntas clave para clasificar (cascada)

Para clasificar cada HU, responde en este orden y detente en la primera que aplique:
1. ¿Qué acción o capacidad del sistema solicita explícitamente el usuario?
   → Si hay al menos una: clasifícala `candidata_funcional` y extrae SOLO esas acciones
     como RF.
2. Si no hay acción explícita: ¿se establece alguna característica, restricción o
   condición que debe cumplir el sistema (calidad, cumplimiento, capacidad, rendimiento)?
   → clasifícala `no_aplicable` (requisito no funcional: no extraer RF).
3. Si tampoco: ¿se expresa alguna política, obligación o condición propia del negocio
   (que el sistema a lo sumo consulta o registra, pero no garantiza ni ejecuta)?
   → clasifícala `requiere_aclaracion`.
"""

R5_SECTION = """
## 7. Filtro de fidelidad de cada RF

Antes de emitir cada RF, pásalo por el filtro de fidelidad:
4. ¿La frase expresa esta funcionalidad o solamente el resultado que se espera conseguir?
5. ¿Estoy agregando algún comportamiento que la historia no especifica?
   → Si cualquiera falla, no emitas ese RF.
"""

# Casos semilla (§1/§4.2a): veredicto humano de F10-04 sobre la clasificación correcta.
SEEDS: dict[str, str] = {
    "US21:HU-111": "requiere_aclaracion",  # plan formal = obligación del negocio
    "US24:HU-024": "no_aplicable",  # cumplimiento GDPR = RNF
    "US28:HU-008": "candidata_funcional",  # «agregar usuarios» = RF; «ampliable» = RNF
    "US21:HU-079": "candidata_funcional",  # RF fiel: «solicitar», no «enviar»
    "US28:HU-027": "candidata_funcional",  # sin el RF no explícito «indicar cuándo están encendidos»
}


# --------------------------------------------------------------------- brazos
def arm_prompt(arm: str, base: ResolvedP2Prompt) -> ResolvedP2Prompt:
    if arm == "A":
        return base
    text = base.text + R3_SECTION + (R5_SECTION if arm == "R5" else "")
    return ResolvedP2Prompt(prompt_version=f"{base.prompt_version}+f10-05-{arm}", text=text)


def arm_signature(base_signature: dict[str, Any], arm: str, prompt: ResolvedP2Prompt) -> dict[str, Any]:
    """Firma de F10-04 + brazo + hash del `system`: otra redacción de la rúbrica no reusa la caché."""
    digest = hashlib.sha256(prompt.text.encode("utf-8")).hexdigest()[:16]
    return {**base_signature, "bench": OUT_PREFIX, "arm": arm, "prompt_sha": digest}


# --------------------------------------------------------------------- caché (carpeta propia)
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
        request = stage._build_request(prompt, [s.story for s in batch])  # lote real, sin cambios
        record = await call_batch(stage, request, batch, number, max_retries)
        record["codes"] = [s.story.code for s in batch]
        data["batches"][key] = record
        save_cache(arm, data)  # tras cada lote: la corrida es reanudable
        status = "ok" if record["ok"] else "INVALIDO"
        print(f"  brazo={arm} lote={index}/{total} {key} {status} retries={record['retries']} s={record['seconds']}",
              file=sys.stderr, flush=True)


# --------------------------------------------------------------------- comparación
def rf_set(run: ArmRun, story: Story) -> tuple[str, ...]:
    """RF de la HU sin el código RF-xxx (la numeración cambia entre brazos), normalizados."""
    verdict = run.verdicts.get(story.key)
    if verdict is None:
        return ()
    return tuple(sorted(" ".join(rf["description"].lower().split()) for rf in verdict.requirements))


def failed_anywhere(runs: dict[str, ArmRun], story: Story) -> bool:
    return any(category(run, story) == FAILED for run in runs.values())


def changes_vs(runs: dict[str, ArmRun], story: Story, arm: str, ref: str = "A") -> list[str]:
    """`cat` y/o `rf` si `arm` cambia respecto de `ref` (vacío si falta un brazo o un lote falló)."""
    if arm not in runs or ref not in runs or failed_anywhere({arm: runs[arm], ref: runs[ref]}, story):
        return []
    out = []
    if category(runs[arm], story) != category(runs[ref], story):
        out.append("cat")
    if rf_set(runs[arm], story) != rf_set(runs[ref], story):
        out.append("rf")
    return out


def discrepancy_line(runs: dict[str, ArmRun], stories: Sequence[Story]) -> str:
    pairs = [(x, y) for x, y in (("R3", "A"), ("R5", "A"), ("R5", "R3")) if x in runs and y in runs]
    parts = []
    for x, y in pairs:
        name = f"{x.lower()}_vs_{y.lower()}"
        moves = [changes_vs(runs, s, x, y) for s in stories]
        parts.append(f"{name}_cat={sum('cat' in m for m in moves)} {name}_rf={sum('rf' in m for m in moves)}")
    excluded = sum(failed_anywhere(runs, s) for s in stories)
    body = " ".join(parts) if parts else "(un solo brazo)"
    return f"discrepancias {body} excluidas_por_fallo={excluded}"


def transitions(runs: dict[str, ArmRun], stories: Sequence[Story]) -> list[str]:
    """Matriz de cambios de categoría de cada brazo R respecto de A (sin lotes fallidos)."""
    lines: list[str] = []
    for arm in ARMS[1:]:
        if arm not in runs or "A" not in runs:
            continue
        moves = Counter(f"{category(runs['A'], s)}->{category(runs[arm], s)}"
                        for s in stories if "cat" in changes_vs(runs, s, arm))
        body = " ".join(f"{k}={v}" for k, v in sorted(moves.items())) or "-"
        lines.append(f"cambios {arm.lower()}_vs_a {body}")
    return lines


# --------------------------------------------------------------------- semillas y controles
def inherited_controls(path: Path = F10_04_CSV, seeds: dict[str, str] = SEEDS) -> dict[str, str]:
    """Controles con veredicto humano de F10-04 (§4.2c): clave → categoría correcta.

    Filas juzgadas (algún `ok_*` con valor) que no son semilla; la categoría correcta es la de un
    brazo marcado `ok=si`. Si ningún brazo acertó, la fila no da categoría y no entra.
    """
    out: dict[str, str] = {}
    with path.open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            key = f"{row['doc']}:{row['code']}"
            if key in seeds:
                continue
            right = [row[f"cat_{arm}"] for arm in ("A", "B", "C") if row.get(f"ok_{arm}") == "si"]
            if right:
                out[key] = right[0]
    return out


def score_lines(runs: dict[str, ArmRun], stories: Sequence[Story], expected: dict[str, str], label: str) -> list[str]:
    """Aciertos de categoría por brazo sobre `expected`; las HU ausentes del corpus se señalan."""
    by_key = {s.key: s for s in stories}
    lines: list[str] = []
    hits: Counter[str] = Counter()
    for key, want in expected.items():
        story = by_key.get(key)
        if story is None:
            lines.append(f"{label} {key} esperada={want} ausente_del_corpus")
            continue
        cells = []
        for arm, run in runs.items():
            got = category(run, story)
            ok = got == want
            hits[arm] += ok
            cells.append(f"{arm}={got}{'' if ok else '(X)'}")
        lines.append(f"{label} {key} esperada={want} " + " ".join(cells))
    present = sum(k in by_key for k in expected)
    lines.append(f"aciertos {label} " + " ".join(f"{arm}={hits[arm]}/{present}" for arm in runs))
    return lines


# --------------------------------------------------------------------- muestra (§4.2)
def choose_sample(runs: dict[str, ArmRun], stories: Sequence[Story], control: int, seed: int,
                  seeds: dict[str, str] = SEEDS, inherited: dict[str, str] | None = None) -> list[tuple[Story, str]]:
    """(a) semillas, (b) cambios de categoría/RF de R3 o R5 respecto de A (sin lotes fallidos),
    (c) los controles heredados SIEMPRE + `control` limpias al azar con `seed`.

    El control aleatorio se elige sobre el corpus (limpias no semilla ni heredadas), no sobre la
    salida del LLM: queda fijado por la semilla antes de mirar nada.
    """
    inherited = inherited or {}
    pool = [s for s in stories if not s.marked and s.key not in seeds and s.key not in inherited]
    picked = {s.key for s in random.Random(seed).sample(pool, min(control, len(pool)))}
    sample: list[tuple[Story, str]] = []
    for s in stories:
        reasons = []
        if s.key in seeds:
            reasons.append("semilla")
        moved = sorted({f"{kind}_{arm}" for arm in ARMS[1:] for kind in changes_vs(runs, s, arm)})
        if moved:
            reasons.append("cambio(" + ",".join(moved) + ")")
        if s.key in inherited:
            reasons.append("control_heredado")
        if s.key in picked:
            reasons.append("control")
        if reasons:
            sample.append((s, "+".join(reasons)))
    return sample


SHEET_COLUMNS = ("n", "doc", "code", "pos", "flags_p1", "motivo", "esperada",
                 *(f"cat_{a}" for a in ARMS), *(f"n_rf_{a}" for a in ARMS),
                 *(f"ok_{a}" for a in ARMS), *(f"rf_ok_{a}" for a in ARMS), "nota")


def sample_lines(sample: Sequence[tuple[Story, str]], runs: dict[str, ArmRun]) -> list[str]:
    return [
        f"muestra n={n} doc={s.doc} code={s.story.code} pos={s.story.position} flags={s.flags} motivo={why} "
        + " ".join(f"{arm}={category(runs[arm], s)}" for arm in ARMS if arm in runs)
        for n, (s, why) in enumerate(sample, start=1)
    ]


def write_sheet(path: Path, sample: Sequence[tuple[Story, str]], runs: dict[str, ArmRun],
                expected: dict[str, str], with_text: bool = True) -> None:
    """Hoja de verificación; veredictos vacíos.

    `with_text=True`: hoja LOCAL (TSV, UTF-8 con BOM) con el texto de la HU y los RF de cada
    brazo — datos de terceros, nunca se commitea. `with_text=False`: CSV commiteable sin texto.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    extra = ("texto", *(f"rf_{a}" for a in ARMS)) if with_text else ()
    with path.open("w", encoding="utf-8-sig" if with_text else "utf-8", newline="") as handle:
        writer = csv.writer(handle, delimiter="\t" if with_text else ",")
        writer.writerow((*SHEET_COLUMNS, *extra))
        for n, (s, why) in enumerate(sample, start=1):
            cats = [category(runs[a], s) if a in runs else "" for a in ARMS]
            counts = [len(runs[a].verdicts.get(s.key, StoryVerdict()).requirements) if a in runs else "" for a in ARMS]
            note = "lote fallido en algún brazo — fuera de la verificación de criterio" if failed_anywhere(runs, s) else ""
            row: list[Any] = [n, s.doc, s.story.code, s.story.position, s.flags, why, expected.get(s.key, ""),
                              *cats, *counts, *([""] * (2 * len(ARMS))), note]
            if with_text:
                row.append(" ".join(s.story.original_text.split()))
                row += [" | ".join(rf["description"] for rf in runs[a].verdicts.get(s.key, StoryVerdict()).requirements)
                        if a in runs else "" for a in ARMS]
            writer.writerow(row)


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
    parser.add_argument("--control", type=int, default=10, help="HU limpias de control aleatorio en la muestra")
    parser.add_argument("--seed", type=int, default=20261209, help="semilla del control aleatorio de la muestra")
    parser.add_argument("--sheet", type=Path, help="hoja de verificación (TSV LOCAL, con texto)")
    parser.add_argument("--csv", type=Path, help="muestra SIN texto (CSV commiteable, veredictos vacíos)")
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
        f"carpeta={OUT_DIR.as_posix()} historias={len(stories)} lotes={len(batches)} "
        f"llamadas_max={len(batches) * len(args.arms)}"
    )

    async def go() -> dict[str, ArmRun]:
        runs: dict[str, ArmRun] = {}
        base = resolve_p2_prompt(stage._config.prompt_version)
        try:
            for arm in args.arms:
                arm_sig = arm_signature(signature, arm, arm_prompt(arm, base))
                data = load_cache(arm, arm_sig, args.fresh and not args.report_only)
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
    inherited = inherited_controls()
    print("\n".join(score_lines(runs, stories, SEEDS, "semilla")))
    print("\n".join(score_lines(runs, stories, inherited, "control_heredado")))
    sample = choose_sample(runs, stories, args.control, args.seed, SEEDS, inherited)
    print(f"muestra total={len(sample)} control={args.control} seed={args.seed}")
    print("\n".join(sample_lines(sample, runs)))
    expected = {**inherited, **SEEDS}
    if args.sheet:
        write_sheet(args.sheet, sample, runs, expected, with_text=True)
        print(f"hoja {args.sheet.as_posix()}")
    if args.csv:
        write_sheet(args.csv, sample, runs, expected, with_text=False)
        print(f"csv {args.csv.as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
