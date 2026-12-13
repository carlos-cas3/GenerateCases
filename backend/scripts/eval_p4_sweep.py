r"""Sweep offline de P4 (F11-02 §4): HDBSCAN `min_cluster_size` × `min_samples` + muestra de auditoría.

Entrada: `datasets/pyunml/eval_f11-01_<brazo>_vectors.json` (vectores cacheados por F11-01; no se
re-embeddea, no hay LLM ni red, no se instancia `Settings`). Brazo A por defecto (D-1 de F11-01).
Cada config corre con el adaptador real de P4 (`HDBSCANClusteringClient`, `cosine`), sobre:

- **muestra** = U27+US21+US24 en un solo P4 (la misma agrupación de F11-01: es la tabla del §2.1);
- **por documento** (U27, US21, US24 por separado), complementario: así corre P4 en el pipeline
  real, donde una generación es un documento;
- **held-out** US28: solo la config baseline (número ya publicado en F11-01, sirve de sanity) y la
  que se pida con `--heldout MCS,MS` una vez decidida la ganadora (§4.4).

Sanity (§6): la config actual debe reproducir los números del banco de F11-01
(`eval_p3_models.analyze` sobre los mismos vectores); si no cuadra, el sweep se detiene.

Finalistas (regla fijada solo con números, antes de mirar la composición): la baseline + las 2
configs con menos RF sin asignar en la muestra; empates → más clusters, luego params menores; una
config con la misma partición que otra ya elegida no cuenta.

Muestra de auditoría: 15 clusters por finalista, semilla 20261210, estratificada por tamaño
(2 · 3-4 · ≥5 RF, reparto proporcional con mínimo 1). Los ítems van barajados entre configs; `n`
identifica la composición: si dos finalistas comparten un cluster, sus filas comparten `n` y se
juzga una sola vez. Si la muestra ya existe no se reescribe (puede tener veredictos): se comprueba
que coincide y, si no, el script se detiene.

Salidas: `datasets/pyunml/eval_f11-02_{sweep_<brazo>.json,report.md,muestra.tsv}` (LOCALES) y
`docs/calibracion_resultados/eval_f11-02_veredictos.csv` (commiteable: solo códigos). Otro brazo
escribe su sweep y `eval_f11-02_report_<brazo>.md`, sin tocar la muestra de auditoría.

Uso:
    py scripts/eval_p4_sweep.py                  # sweep + informe + muestra
    py scripts/eval_p4_sweep.py --report-only    # informe desde la caché del sweep
    py scripts/eval_p4_sweep.py --heldout 4,1    # añade US28 con esa config (tras D-1)
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import json
import random
import sys
from collections import Counter
from collections.abc import Sequence
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ai_service.clients.clustering import ClusteringRequest  # noqa: E402
from ai_service.clients.hdbscan_clustering import HDBSCANClusteringClient  # noqa: E402
from scripts import eval_p3_models as p3bench  # noqa: E402
from scripts.eval_p1_capture import BACKEND  # noqa: E402

OUT_PREFIX = "eval_f11-02"
DEFAULT_ARM = "A"
SIZES = (2, 3, 4, 5, 6, 8, 10)
SAMPLES = (1, 2, 3)
GRID = [(mcs, ms) for mcs in SIZES for ms in SAMPLES]
BASELINE = (p3bench.P4_PARAMS["min_cluster_size"], p3bench.P4_PARAMS["min_samples"])
DOCS = p3bench.SETS["muestra"]
SCOPES: dict[str, tuple[str, ...]] = {**p3bench.SETS, **{doc: (doc,) for doc in DOCS}}
SEED = 20261210
N_FINALISTS = 3  # baseline incluida
PER_CONFIG = 15
STRATA = ((2, 2), (3, 4), (5, None))
VERDICTS = ("si", "dudoso", "no")

CSV_PATH = BACKEND / "docs" / "calibracion_resultados" / f"{OUT_PREFIX}_veredictos.csv"
TSV_PATH = p3bench.OUT_DIR / f"{OUT_PREFIX}_muestra.tsv"
CSV_FIELDS = ["n", "doc", "config", "cluster", "codigos_rf", "veredicto", "nota"]

Config = tuple[int, int]


def key(config: Config) -> str:
    return f"{config[0]},{config[1]}"


def parse_config(text: str) -> Config:
    mcs, ms = (int(x) for x in text.split(","))
    if mcs < 2 or ms < 1:
        raise argparse.ArgumentTypeError("min_cluster_size >= 2 y min_samples >= 1")
    return mcs, ms


def sweep_path(arm: str) -> Path:
    return p3bench.OUT_DIR / f"{OUT_PREFIX}_sweep_{arm}.json"


def report_path(arm: str) -> Path:
    suffix = "" if arm == DEFAULT_ARM else f"_{arm}"
    return p3bench.OUT_DIR / f"{OUT_PREFIX}_report{suffix}.md"


# --------------------------------------------------------------------- sweep
def load_vectors(arm: str) -> dict[str, Any]:
    path = p3bench.vectors_path(arm)
    if not path.exists():
        raise SystemExit(f"Falta {path.as_posix()} (insumo de F11-01, viaja fuera de git).")
    cache = json.loads(path.read_text(encoding="utf-8"))
    signature = cache["signature"]
    if signature["input_sha256"] != p3bench.INPUT_SHA256 or signature["model"] != p3bench.MODELS[arm]:
        raise SystemExit(f"{path.name} es de otra configuración: {signature}")
    return cache


def scope_items(items: Sequence[dict[str, Any]], scope: str) -> list[dict[str, Any]]:
    return [i for i in items if i["doc"] in SCOPES[scope]]


def labels_for(items: Sequence[dict[str, Any]], config: Config) -> list[int]:
    """Labels del adaptador real de P4."""
    assert len(items) >= config[0], "menos RF que min_cluster_size: aplicaría la guarda D-32 de la etapa"
    request = ClusteringRequest(
        vectors=tuple(tuple(i["vector"]) for i in items),
        codes=tuple(f"{i['doc']}:{i['code']}" for i in items),
        metric=p3bench.METRIC,
        params={"min_cluster_size": config[0], "min_samples": config[1]},
    )
    return list(asyncio.run(HDBSCANClusteringClient().cluster(request)).labels)


def stats(labels: Sequence[int]) -> dict[str, Any]:
    sizes = sorted(Counter(x for x in labels if x >= 0).values(), reverse=True)
    noise = sum(x < 0 for x in labels)
    return {"n": len(labels), "clusters": len(sizes), "unassigned": noise,
            "pct": 100 * noise / len(labels), "largest": sizes[0] if sizes else 0,
            "ge3": sum(s >= 3 for s in sizes), "sizes": sizes}


def check_baseline(vectors: dict[str, Any], labels: dict[str, dict[str, list[int]]]) -> None:
    """§6: la config actual reproduce el banco de F11-01 sobre el mismo espacio."""
    for scope in p3bench.SETS:
        mine, reference = stats(labels[scope][key(BASELINE)]), p3bench.analyze(vectors, scope)
        for field in ("n", "clusters", "unassigned", "largest", "sizes"):
            if mine[field] != reference[field]:
                raise SystemExit(f"SANITY: {scope}.{field} = {mine[field]} != F11-01 {reference[field]}")
        print(f"sanity {scope} {key(BASELINE)}: clusters={mine['clusters']} sin_asignar={mine['unassigned']} "
              f"mayor={mine['largest']} = F11-01 ok", file=sys.stderr)


def run_sweep(arm: str) -> dict[str, Any]:
    vectors = load_vectors(arm)
    labels: dict[str, dict[str, list[int]]] = {}
    for scope in SCOPES:
        items = scope_items(vectors["items"], scope)
        configs = [BASELINE] if scope == "heldout" else GRID
        labels[scope] = {key(c): labels_for(items, c) for c in configs}
    check_baseline(vectors, labels)
    return {
        "signature": {"bench": OUT_PREFIX, "arm": arm, "model": vectors["signature"]["model"],
                      "vectors": p3bench.vectors_path(arm).name,
                      "vectors_sha256": p3bench.sha256_of(p3bench.vectors_path(arm)),
                      "input_sha256": p3bench.INPUT_SHA256, "metric": p3bench.METRIC,
                      "grid": [key(c) for c in GRID]},
        "items": [{k: i[k] for k in ("doc", "code", "description")} for i in vectors["items"]],
        "labels": labels,
    }


# --------------------------------------------------------------------- finalistas y muestra
def groups(sweep: dict[str, Any], scope: str, config: Config) -> dict[int, list[dict[str, str]]]:
    out: dict[int, list[dict[str, str]]] = {}
    for item, label in zip(scope_items(sweep["items"], scope), sweep["labels"][scope][key(config)], strict=True):
        if label >= 0:
            out.setdefault(label, []).append(item)
    return out


def codes_of(group: Sequence[dict[str, str]]) -> tuple[str, ...]:
    return tuple(f"{i['doc']}:{i['code']}" for i in group)


def partition(sweep: dict[str, Any], config: Config) -> frozenset[tuple[str, ...]]:
    return frozenset(codes_of(g) for g in groups(sweep, "muestra", config).values())


def finalists(sweep: dict[str, Any]) -> list[Config]:
    def rank(config: Config) -> tuple[int, int, Config]:
        s = stats(sweep["labels"]["muestra"][key(config)])
        return s["unassigned"], -s["clusters"], config

    chosen, seen = [BASELINE], {partition(sweep, BASELINE)}
    for config in sorted(GRID, key=rank):
        if len(chosen) == N_FINALISTS:
            break
        part = partition(sweep, config)
        if part and part not in seen:
            chosen.append(config)
            seen.add(part)
    return chosen


def allocate(counts: Sequence[int], total: int) -> list[int]:
    """Reparto proporcional (restos mayores) con mínimo 1 por estrato no vacío."""
    population = sum(counts)
    if population <= total:
        return list(counts)
    exact = [total * c / population for c in counts]
    quota = [max(1, int(e)) if c else 0 for e, c in zip(exact, counts, strict=True)]
    while sum(quota) != total:
        step = 1 if sum(quota) < total else -1
        options = [i for i, c in enumerate(counts) if (quota[i] < c if step > 0 else quota[i] > 1)]
        quota[max(options, key=lambda i: step * (exact[i] - quota[i]))] += step
    return quota


def build_sample(sweep: dict[str, Any]) -> list[dict[str, Any]]:
    rng = random.Random(SEED)
    picked: list[dict[str, Any]] = []
    for config in finalists(sweep):
        clusters = sorted(groups(sweep, "muestra", config).items())
        strata = [[c for c in clusters if low <= len(c[1]) and (high is None or len(c[1]) <= high)]
                  for low, high in STRATA]
        for stratum, quota in zip(strata, allocate([len(s) for s in strata], PER_CONFIG), strict=True):
            picked += [{"config": key(config), "cluster": label, "group": group}
                       for label, group in rng.sample(stratum, quota)]
    order = sorted({codes_of(p["group"]) for p in picked})
    rng.shuffle(order)
    number = {codes: n for n, codes in enumerate(order, start=1)}
    rows = [{"n": number[codes_of(p["group"])],
             "doc": "+".join(d for d in DOCS if any(i["doc"] == d for i in p["group"])),
             "config": p["config"], "cluster": p["cluster"], "codigos_rf": " ".join(codes_of(p["group"])),
             "descripciones": " | ".join(f"{i['doc']}:{i['code']} {' '.join(i['description'].split())}"
                                         for i in p["group"]),
             "veredicto": "", "nota": ""} for p in picked]
    return sorted(rows, key=lambda r: (r["n"], r["config"]))


def write_sample(rows: Sequence[dict[str, Any]]) -> None:
    identity = ("n", "config", "cluster", "codigos_rf")
    tsv_fields = [*CSV_FIELDS[:5], "descripciones", *CSV_FIELDS[5:]]
    for path, fields, delimiter, encoding in ((TSV_PATH, tsv_fields, "\t", "utf-8-sig"),
                                              (CSV_PATH, CSV_FIELDS, ",", "utf-8")):
        if path.exists():
            with path.open(encoding=encoding, newline="") as fh:
                current = [tuple(r[f] for f in identity) for r in csv.DictReader(fh, delimiter=delimiter)]
            if current != [tuple(str(r[f]) for f in identity) for r in rows]:
                raise SystemExit(f"{path.name} ya existe con OTRA muestra: no se reescribe (puede tener veredictos).")
            print(f"{path.name}: ya existe con la misma muestra, se conserva", file=sys.stderr)
            continue
        with path.open("w", encoding=encoding, newline="") as fh:
            writer = csv.DictWriter(fh, fieldnames=fields, delimiter=delimiter, extrasaction="ignore")
            writer.writeheader()
            writer.writerows(rows)
        print(f"{path.name}: {len(rows)} filas, {len({r['n'] for r in rows})} ítems distintos", file=sys.stderr)


# --------------------------------------------------------------------- informe
def verdict_lines(chosen: Sequence[Config]) -> list[str]:
    if not CSV_PATH.exists():
        return ["Muestra de auditoría sin generar."]
    with CSV_PATH.open(encoding="utf-8", newline="") as fh:
        rows = list(csv.DictReader(fh))
    invalid = sorted({r["veredicto"] for r in rows} - {"", *VERDICTS})
    if invalid:
        raise SystemExit(f"{CSV_PATH.name}: veredictos no reconocidos {invalid}; válidos: {VERDICTS}")
    lines = ["| Config | Ítems | sí | dudoso | no | pendientes |", "|---|---|---|---|---|---|"]
    for config in chosen:
        count = Counter(r["veredicto"] for r in rows if r["config"] == key(config))
        lines.append(f"| {key(config)} | {sum(count.values())} | {count['si']} | {count['dudoso']} | "
                     f"{count['no']} | {count['']} |")
    return lines


def report(sweep: dict[str, Any]) -> str:
    signature, chosen = sweep["signature"], finalists(sweep)
    lines = [f"# {OUT_PREFIX} — sweep P4 (HDBSCAN), brazo {signature['arm']} (`{signature['model']}`)", "",
             f"- Vectores: `{signature['vectors']}` sha256 `{signature['vectors_sha256']}`",
             f"- RF congelados: `eval_f10-05_A.json` sha256 `{signature['input_sha256']}`",
             f"- P4: hdbscan metric={signature['metric']} (algorithm=generic); grid {len(GRID)} configs; "
             f"baseline = {key(BASELINE)}", "",
             f"## Muestra {'+'.join(DOCS)} (un solo P4)", "",
             "| min_cluster_size | min_samples | clusters_count | Sin asignar (%) | Cluster mayor | "
             "Clusters ≥3 RF | Clusters que mezclan docs | |", "|---|---|---|---|---|---|---|---|"]
    for config in GRID:
        s = stats(sweep["labels"]["muestra"][key(config)])
        mixed = sum(len({i["doc"] for i in g}) > 1 for g in groups(sweep, "muestra", config).values())
        mark = "**baseline** · finalista" if config == BASELINE else ("finalista" if config in chosen else "")
        lines.append(f"| {config[0]} | {config[1]} | {s['clusters']} | {s['unassigned']} ({s['pct']:.1f} %) | "
                     f"{s['largest']} | {s['ge3']} | {mixed} | {mark} |")
    lines += ["", "## Por documento (como corre P4 en el pipeline): clusters / sin asignar / mayor", "",
              "| Config | " + " | ".join(f"{d} ({len(scope_items(sweep['items'], d))} RF)" for d in DOCS)
              + " | Sin asignar total (%) |", "|---|" + "---|" * (len(DOCS) + 1)]
    for config in GRID:
        per = [stats(sweep["labels"][d][key(config)]) for d in DOCS]
        noise, total = sum(s["unassigned"] for s in per), sum(s["n"] for s in per)
        cells = [f"{s['clusters']} / {s['unassigned']} / {s['largest']}" if s["clusters"]
                 else "**0 clusters** (INSUFFICIENT_REQUIREMENTS)" for s in per]
        lines.append(f"| {key(config)} | {' | '.join(cells)} | {noise} ({100 * noise / total:.1f} %) |")
    lines += ["", "## Tamaños de cluster de las finalistas (muestra, desc.)", ""]
    lines += [f"- {key(c)}: {stats(sweep['labels']['muestra'][key(c)])['sizes']}" for c in chosen]
    lines += ["", "## Held-out US28", "",
              "| Config | RF | clusters_count | Sin asignar (%) | Cluster mayor | Clusters ≥3 RF |",
              "|---|---|---|---|---|---|"]
    for name, labels in sweep["labels"]["heldout"].items():
        s = stats(labels)
        lines.append(f"| {name} | {s['n']} | {s['clusters']} | {s['unassigned']} ({s['pct']:.1f} %) | "
                     f"{s['largest']} | {s['ge3']} |")
    if signature["arm"] == DEFAULT_ARM:
        lines += ["", "## Auditoría humana (veredictos del responsable)", "", *verdict_lines(chosen)]
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------------- main
def load_sweep(arm: str) -> dict[str, Any]:
    path = sweep_path(arm)
    if not path.exists():
        raise SystemExit(f"Falta {path.name}: corre primero el sweep.")
    sweep = json.loads(path.read_text(encoding="utf-8"))
    if sweep["signature"]["input_sha256"] != p3bench.INPUT_SHA256 or sweep["signature"]["grid"] != [key(c) for c in GRID]:
        raise SystemExit(f"{path.name} es de otra configuración: {sweep['signature']}")
    return sweep


def save_sweep(arm: str, sweep: dict[str, Any]) -> None:
    sweep_path(arm).write_text(json.dumps(sweep, ensure_ascii=False), encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--arm", default=DEFAULT_ARM, choices=list(p3bench.MODELS))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--report-only", action="store_true", help="informe desde la caché del sweep, sin clusterizar")
    mode.add_argument("--heldout", type=parse_config, metavar="MCS,MS", help="añade US28 con la config decidida")
    args = parser.parse_args(argv)

    if args.report_only:
        sweep = load_sweep(args.arm)
    elif args.heldout:
        sweep = load_sweep(args.arm)
        vectors = load_vectors(args.arm)
        if p3bench.sha256_of(p3bench.vectors_path(args.arm)) != sweep["signature"]["vectors_sha256"]:
            raise SystemExit("Los vectores no son los del sweep guardado: vuelve a correr el sweep.")
        sweep["labels"]["heldout"][key(args.heldout)] = labels_for(scope_items(vectors["items"], "heldout"), args.heldout)
        save_sweep(args.arm, sweep)
    else:
        sweep = run_sweep(args.arm)
        save_sweep(args.arm, sweep)
        if args.arm == DEFAULT_ARM:
            write_sample(build_sample(sweep))

    text = report(sweep)
    report_path(args.arm).write_text(text, encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
