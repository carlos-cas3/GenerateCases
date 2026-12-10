r"""Auditoría offline de colocación de campos de P1 (F10-02 §4.1): rol / objetivo / beneficio.

Reutiliza la segmentación real de P1 a través del banco de F10-01 (`scripts/eval_p1_capture.py`,
que llama a `NormalizeStage.segment`) sin servidor, sin Supabase y sin LLM. Por cada HU capturada
imprime una línea `clave=valor` con los campos parseados y los flags de sospecha de §1.2:

    doc=US21 version=v3 code=HU-074 pos=74 flags=rol_vacio_o_largo marcador="para que" rol="…" objetivo="…" beneficio="…"

y al final de cada documento × versión, una línea de resumen con el conteo por flag:

    resumen doc=US21 version=v3 historias=115 rol_con_coma=0 … sospechosas_union=8

Los flags son PROXIES (heurísticas baratas), no errores: el error real solo lo fija la revisión a
ojo con los criterios escritos de F10-02 §4.2.

Muestra de auditoría (`--sample N --seed S`): todas las HU con algún flag + N HU sin flags
elegidas al azar con semilla fija entre todos los documentos dados (orden estable doc, posición).
Con `--sheet RUTA` escribe además la muestra como TSV (UTF-8 con BOM, abre en Excel/Sheets) con
columnas vacías de veredicto por campo para la revisión humana.

Uso:
    py scripts/eval_p1_fields.py                                  # todo el corpus, v3
    py scripts/eval_p1_fields.py --sample 30 --seed 20261206      # solo la muestra fijada
    py scripts/eval_p1_fields.py --sample 30 --seed 20261206 --sheet muestra.tsv
    py scripts/eval_p1_fields.py tests/fixtures/p1_variantes.txt --versions v2 v3

Los `.txt` de PyUNML son datos de terceros y no se commitean (`datasets/README.md`); en CI solo
existe el fixture sintético `tests/fixtures/p1_variantes.txt`.
"""

from __future__ import annotations

import argparse
import csv
import random
import re
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ai_service.pipeline.stages.p1_statement import _V3_WISH_VERB  # noqa: E402
from scripts.eval_p1_capture import BACKEND, DEFAULT_GLOB, doc_label, segment  # noqa: E402

DEFAULT_VERSIONS = ("v3",)

# Umbrales de la sonda del revisor (F10-02 §1.2): con ellos el corpus de 3 docs da exactamente
# rol_vacio_o_largo=1 y sospechosas_union=12/189.
ROLE_MAX_WORDS = 7
OBJECTIVE_MIN_WORDS = 3

_WISH_VERB = re.compile(rf"\b{_V3_WISH_VERB}\b", re.IGNORECASE)
_PARA = re.compile(r"\bpara\b", re.IGNORECASE)
_COMO = re.compile(r"\bcomo\b", re.IGNORECASE)

FLAG_NAMES = (
    "rol_con_coma",
    "rol_vacio_o_largo",
    "verbo_deseo_en_objetivo",
    "objetivo_vacio_o_corto",
    "beneficio_contiene_para",
    "beneficio_contiene_como",
    "beneficio_igual_objetivo",
)


def field_flags(role: str | None, objective: str | None, benefit: str | None) -> tuple[str, ...]:
    """Flags de sospecha de §1.2, en el orden de `FLAG_NAMES`. Ausencia de beneficio no es flag."""
    role, objective = role or "", objective or ""
    checks = {
        "rol_con_coma": "," in role,
        "rol_vacio_o_largo": not role or len(role.split()) > ROLE_MAX_WORDS,
        "verbo_deseo_en_objetivo": bool(_WISH_VERB.search(objective)),
        "objetivo_vacio_o_corto": not objective or len(objective.split()) < OBJECTIVE_MIN_WORDS,
        "beneficio_contiene_para": bool(benefit and _PARA.search(benefit)),
        "beneficio_contiene_como": bool(benefit and _COMO.search(benefit)),
        "beneficio_igual_objetivo": bool(benefit) and benefit.casefold() == objective.casefold(),
    }
    return tuple(name for name in FLAG_NAMES if checks[name])


@dataclass(frozen=True, slots=True)
class FieldRow:
    doc: str
    version: str
    code: str
    position: int
    role: str | None
    objective: str | None
    benefit: str | None
    marker: str | None
    flags: tuple[str, ...]
    original: str

    @property
    def key(self) -> str:
        return f"{self.doc}:{self.code}"

    def line(self) -> str:
        return (
            f"doc={self.doc} version={self.version} code={self.code} pos={self.position} "
            f"flags={','.join(self.flags) or '-'} marcador={_quote(self.marker)} "
            f"rol={_quote(self.role)} objetivo={_quote(self.objective)} beneficio={_quote(self.benefit)}"
        )


def _quote(value: str | None) -> str:
    return "-" if value is None else '"' + value.replace('"', "'") + '"'


def collect(text: str, version: str, doc: str) -> tuple[list[FieldRow], int]:
    """`(filas por HU capturada, bloques)`. Sin HU (`NO_STORIES_FOUND`) → lista vacía."""
    output, blocks = segment(text, version)
    if output is None:
        return [], blocks
    rows = [
        FieldRow(
            doc=doc,
            version=version,
            code=s.code,
            position=s.position,
            role=s.role,
            objective=s.objective,
            benefit=s.benefit,
            marker=s.benefit_marker,
            flags=field_flags(s.role, s.objective, s.benefit),
            original=" ".join(s.original_text.split()),
        )
        for s in output.user_stories
    ]
    return rows, blocks


def summary(rows: list[FieldRow], blocks: int, version: str, doc: str) -> str:
    counts = " ".join(f"{name}={sum(name in r.flags for r in rows)}" for name in FLAG_NAMES)
    union = sum(bool(r.flags) for r in rows)
    return f"resumen doc={doc} version={version} historias={blocks} {counts} sospechosas_union={union}"


def sample(rows: list[FieldRow], n: int, seed: int) -> list[FieldRow]:
    """Todas las sospechosas + `n` limpias al azar (semilla fija); orden doc/posición estable."""
    ordered = sorted(rows, key=lambda r: (r.doc, r.version, r.position))
    flagged = [r for r in ordered if r.flags]
    clean = [r for r in ordered if not r.flags]
    picked = random.Random(seed).sample(clean, min(n, len(clean)))
    chosen = {id(r) for r in (*flagged, *picked)}
    return [r for r in ordered if id(r) in chosen]


SHEET_COLUMNS = (
    "doc", "version", "code", "pos", "flags", "marcador", "rol", "objetivo", "beneficio", "original",
    "veredicto_rol", "veredicto_objetivo", "veredicto_beneficio", "nota",
)


def write_sheet(rows: list[FieldRow], path: Path) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle, delimiter="\t", lineterminator="\n")
        writer.writerow(SHEET_COLUMNS)
        for r in rows:
            writer.writerow(
                (r.doc, r.version, r.code, r.position, ",".join(r.flags), r.marker or "", r.role or "",
                 r.objective or "", r.benefit or "", r.original, "", "", "", "")
            )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("docs", nargs="*", type=Path, help=f"documentos .txt (default: {DEFAULT_GLOB})")
    parser.add_argument("--versions", nargs="+", default=list(DEFAULT_VERSIONS))
    parser.add_argument("--sample", type=int, metavar="N", help="sospechosas + N limpias al azar")
    parser.add_argument("--seed", type=int, default=0, help="semilla de la muestra (default 0)")
    parser.add_argument("--sheet", type=Path, metavar="RUTA", help="escribe la muestra como TSV de revisión")
    args = parser.parse_args(argv)
    if args.sheet is not None and args.sample is None:
        parser.error("--sheet requiere --sample")

    docs = args.docs or sorted(BACKEND.glob(DEFAULT_GLOB))
    if not docs:
        print(f"No hay documentos en {DEFAULT_GLOB} (datos locales, no se commitean).", file=sys.stderr)
        return 2

    all_rows: list[FieldRow] = []
    for path in docs:
        text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
        for version in args.versions:
            rows, blocks = collect(text, version, doc_label(path))
            all_rows += rows
            if args.sample is None:
                print("\n".join(r.line() for r in rows))
            print(summary(rows, blocks, version, doc_label(path)))

    if args.sample is not None:
        picked = sample(all_rows, args.sample, args.seed)
        flagged = sum(bool(r.flags) for r in picked)
        print(
            f"muestra seed={args.seed} sospechosas={flagged} limpias={len(picked) - flagged} "
            f"total={len(picked)} de={len(all_rows)}"
        )
        print("\n".join(r.line() for r in picked))
        if args.sheet is not None:
            write_sheet(picked, args.sheet)
    return 0


if __name__ == "__main__":
    sys.exit(main())
