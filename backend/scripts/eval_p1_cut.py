r"""Banco offline del corte objetivo/beneficio de P1 (F10-03 §4.1): reglas candidatas vs el actual.

Reutiliza la segmentación real de P1 (`NormalizeStage.segment`, vía `scripts/eval_p1_capture.py`)
para obtener las HU capturadas con v3 y vuelve a cortar cada declaración con cada regla
candidata, sin servidor, sin Supabase y sin LLM. La cabecera (`_V3_HEADER`, F10-01) y el léxico de
marcadores (`find_candidates`) son los del parser; solo cambia la ELECCIÓN del corte.

Reglas (componibles con «+», p. ej. `B+B2+C`; `actual` = `select_candidate` de hoy):

- `A<NN>`  cobertura mínima: descarta candidatos que dejan un objetivo con menos del NN % de las
           palabras del resto; si no queda ninguno, no corta (familia A de §4.2).
- `B`      complemento nominal: si el objetivo entero es «tener/contar con/disponer de» + un
           sintagma nominal indefinido corto («tener un mecanismo para …»), el nivel 3 completa
           al sustantivo (para qué sirve), no introduce finalidad (familia B).
- `B2`     coordinación: un nivel 3 cuyo beneficio contiene «, y que …» continúa la subordinada
           del objetivo («de que X para Y, y que Z»), no introduce finalidad (familia B).
- `C`      conector tardío: un marcador de cláusula (niveles 1, 2, 4) precedido de coma que
           aparece DESPUÉS del elegido le gana (familia C).
- `E`      cola relativa: si el objetivo termina en «, que <≤3 palabras>» (relativa partida por
           el marcador), esa cola sale del objetivo (semilla #11).
- `D`      activa el nivel 5 «porque» (`enable_porque`; familia D, decisión D-3).

Salida por documento × regla (`clave=valor`):

    doc=US21 regla=actual capturadas=115 con_beneficio=… cortes_cambiados=0
    doc=US21 regla=B+B2 capturadas=115 con_beneficio=… cortes_cambiados=4 arreglados=3 rotos=0

Con `--verdicts [RUTA]` cruza con los veredictos humanos de F10-02 (§11.4): `arreglados=` cuenta
las HU con error cuyo corte nuevo coincide con la lectura del revisor (`SEED_EXPECTED`) y `rotos=`
las HU revisadas sin error cuyo corte cambia. Sin RUTA usa la hoja local
`datasets/pyunml/auditoria_f10-02_muestra.tsv` y, si no existe, el CSV commiteado
`docs/calibracion_resultados/auditoria_f10-02_veredictos.csv`. Al final imprime una línea
`total` por regla y la medición de los disparadores de la advertencia generalizada (§4.3).

Uso:
    py scripts/eval_p1_cut.py --verdicts                       # corpus local + veredictos
    py scripts/eval_p1_cut.py --verdicts --detail              # + corte antes/después por HU con error
    py scripts/eval_p1_cut.py tests/fixtures/p1_cortes.txt --verdicts tests/fixtures/p1_cortes_veredictos.csv

Los `.txt` de PyUNML son datos de terceros y no se commitean (`datasets/README.md`); en CI solo
existe el fixture sintético `tests/fixtures/p1_cortes.txt` (patrones parafraseados).
"""

from __future__ import annotations

import argparse
import csv
import re
import sys
from dataclasses import dataclass, replace
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ai_service.pipeline.stages.p1_statement import (  # noqa: E402
    _V3_HEADER,
    RELATIVE_TAIL,
    MarkerCandidate,
    clean,
    find_candidates,
    is_coordinated,
    is_noun_complement,
    late_clause_connector,
    parse_statement,
    select_candidate,
    word_count,
)
from ai_service.pipeline.stages.p1_normalize import FIELD_SUSPECT_MIN_COVERAGE  # noqa: E402
from scripts.eval_p1_capture import BACKEND, DEFAULT_GLOB, doc_label, segment  # noqa: E402

LOCAL_VERDICTS = BACKEND / "datasets/pyunml/auditoria_f10-02_muestra.tsv"
COMMITTED_VERDICTS = BACKEND / "docs/calibracion_resultados/auditoria_f10-02_veredictos.csv"

DEFAULT_RULES = (
    "actual", "D", "A10", "A15", "A20", "B", "B2", "C", "E",
    "A15+B2", "B+B2", "B+B2+C", "B+B2+C+E", "B+B2+C+D", "B+B2+C+E+D", "v4",
)

# Lectura del revisor para las HU con error (F10-03 §1, tabla de semillas): marcador esperado y
# número de palabras del objetivo esperado (`None, None` = sin corte: todo es objetivo). Se guarda
# la FORMA del corte, no el texto (los `.txt` de PyUNML no se commitean).
SEED_EXPECTED: dict[tuple[str, str], tuple[str | None, int | None]] = {
    ("US21", "HU-012"): (None, None),
    ("US21", "HU-032"): ("porque", 21),
    ("US21", "HU-048"): ("para", 21),
    ("US21", "HU-100"): (None, None),
    ("US21", "HU-103"): (None, None),
    ("US24", "HU-026"): ("de modo que", 11),
    # Fixture sintético `tests/fixtures/p1_cortes.txt` (mismos patrones, parafraseados).
    ("p1_cortes", "HU-001"): (None, None),
    ("p1_cortes", "HU-002"): ("porque", 8),
    ("p1_cortes", "HU-003"): ("para", 8),
    ("p1_cortes", "HU-004"): (None, None),
    ("p1_cortes", "HU-005"): (None, None),
    ("p1_cortes", "HU-006"): ("de modo que", 10),
}

_RULE_PART = re.compile(r"^(?:A(\d{1,2})|B2|B|C|D|E)$")


@dataclass(frozen=True, slots=True)
class CutRule:
    name: str
    coverage: float | None = None  # A
    noun_complement: bool = False  # B
    coordination: bool = False  # B2
    late_connector: bool = False  # C
    relative_tail: bool = False  # E
    porque: bool = False  # D
    parser_version: str | None = None  # fila del parser real (`v4`), no una combinación del banco


def parse_rule(name: str) -> CutRule:
    if name == "actual":
        return CutRule(name)
    if name == "v4":
        return CutRule(name, parser_version="v4")
    flags: dict[str, object] = {}
    for part in name.split("+"):
        match = _RULE_PART.match(part)
        if match is None:
            raise ValueError(f"regla desconocida: {part!r} (en {name!r})")
        if match.group(1):
            flags["coverage"] = int(match.group(1)) / 100
        else:
            key = {"B": "noun_complement", "B2": "coordination", "C": "late_connector",
                   "D": "porque", "E": "relative_tail"}[part]
            flags[key] = True
    return CutRule(name, **flags)  # type: ignore[arg-type]


@dataclass(frozen=True, slots=True)
class Cut:
    objective: str | None
    benefit: str | None
    marker: str | None
    others: tuple[str, ...]

    @property
    def objective_words(self) -> int:
        return word_count(self.objective)


def _keep(rule: CutRule, rest: str, c: MarkerCandidate) -> bool:
    if rule.coverage is not None and word_count(rest[: c.start]) < rule.coverage * word_count(rest):
        return False
    if rule.noun_complement and is_noun_complement(rest, c):
        return False
    return not (rule.coordination and is_coordinated(rest, c))


def cut(statement: str, rest: str, rule: CutRule) -> Cut:
    """Corta la declaración con la regla dada (`rest` = lo que sigue al verbo de deseo)."""
    if rule.parser_version is not None:
        parsed = parse_statement(statement, rule.parser_version)
        assert parsed is not None  # capturada por v3 → v4 comparte cabecera
        return Cut(parsed.objective, parsed.benefit, parsed.benefit_marker, parsed.other_markers)
    candidates = find_candidates(rest, enable_porque=rule.porque)
    kept = [c for c in candidates if _keep(rule, rest, c)]
    chosen = select_candidate(kept)
    if chosen is not None and rule.late_connector:
        chosen = late_clause_connector(rest, kept, chosen) or chosen
    if chosen is None:
        return Cut(clean(rest), None, None, ())
    objective = clean(rest[: chosen.start])
    if rule.relative_tail and objective:
        objective = clean(RELATIVE_TAIL.sub("", objective)) or objective
    others = tuple(
        c.label for c in candidates if c is not chosen and not (c.start < chosen.end and chosen.start < c.end)
    )
    return Cut(objective, clean(rest[chosen.end :]), chosen.label, others)


@dataclass(frozen=True, slots=True)
class StoryCuts:
    doc: str
    code: str
    rest: str
    base: Cut
    by_rule: dict[str, Cut]


def collect(text: str, doc: str, rules: list[CutRule]) -> list[StoryCuts]:
    """Cortes por regla de cada HU capturada con v3 (la base `actual` es v3: el default previo)."""
    output, _ = segment(text, "v3")
    if output is None:
        return []
    stories: list[StoryCuts] = []
    for s in output.user_stories:
        header = _V3_HEADER.match(s.normalized_text)
        assert header is not None  # capturada por v3 → la cabecera encaja
        rest = header.group(2)
        base = cut(s.normalized_text, rest, parse_rule("actual"))
        stories.append(StoryCuts(doc, s.code, rest, base, {r.name: cut(s.normalized_text, rest, r) for r in rules}))
    return stories


# --- veredictos ---------------------------------------------------------------------------------


def load_verdicts(path: Path) -> dict[tuple[str, str], bool]:
    """`{(doc, code): tiene_error}` desde la hoja TSV local o el CSV commiteado (columnas `veredicto_*`)."""
    delimiter = "\t" if path.suffix == ".tsv" else ","
    with path.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle, delimiter=delimiter))
    fields = ("veredicto_rol", "veredicto_objetivo", "veredicto_beneficio")
    return {(r["doc"], r["code"]): any(r[f].strip().lower() == "error" for f in fields) for r in rows}


def default_verdicts() -> Path:
    """La hoja local si existe y ya trae veredictos; si no, el CSV commiteado."""
    if LOCAL_VERDICTS.exists() and any(load_verdicts(LOCAL_VERDICTS).values()):
        return LOCAL_VERDICTS
    return COMMITTED_VERDICTS


def is_fixed(story: StoryCuts, c: Cut) -> bool:
    expected = SEED_EXPECTED.get((story.doc, story.code))
    if expected is None:
        return False
    marker, words = expected
    return c.marker == marker and (words is None or c.objective_words == words)


def changed(story: StoryCuts, c: Cut) -> bool:
    return (c.objective, c.benefit) != (story.base.objective, story.base.benefit)


@dataclass(frozen=True, slots=True)
class RuleRow:
    doc: str
    rule: str
    capturadas: int
    con_beneficio: int
    cortes_cambiados: int
    arreglados: int | None = None
    errores: int | None = None
    rotos: int | None = None
    correctas: int | None = None

    def line(self) -> str:
        text = (
            f"doc={self.doc} regla={self.rule} capturadas={self.capturadas} "
            f"con_beneficio={self.con_beneficio} cortes_cambiados={self.cortes_cambiados}"
        )
        if self.arreglados is not None:
            text += f" arreglados={self.arreglados}/{self.errores} rotos={self.rotos}/{self.correctas}"
        return text


def rule_row(doc: str, rule: str, stories: list[StoryCuts], verdicts: dict[tuple[str, str], bool] | None) -> RuleRow:
    cuts = [(s, s.by_rule[rule]) for s in stories]
    row = RuleRow(
        doc=doc,
        rule=rule,
        capturadas=len(stories),
        con_beneficio=sum(c.benefit is not None for _, c in cuts),
        cortes_cambiados=sum(changed(s, c) for s, c in cuts),
    )
    if verdicts is None:
        return row
    reviewed = [(s, c, verdicts[(s.doc, s.code)]) for s, c in cuts if (s.doc, s.code) in verdicts]
    errors = [(s, c) for s, c, bad in reviewed if bad]
    oks = [(s, c) for s, c, bad in reviewed if not bad]
    return replace(
        row,
        arreglados=sum(is_fixed(s, c) for s, c in errors),
        errores=len(errors),
        rotos=sum(changed(s, c) for s, c in oks),
        correctas=len(oks),
    )


def total_row(rows: list[RuleRow], rule: str) -> RuleRow:
    mine = [r for r in rows if r.rule == rule]
    with_verdicts = all(r.arreglados is not None for r in mine)

    def add(attr: str) -> int:
        return sum(getattr(r, attr) for r in mine)

    return RuleRow(
        doc="total",
        rule=rule,
        capturadas=add("capturadas"),
        con_beneficio=add("con_beneficio"),
        cortes_cambiados=add("cortes_cambiados"),
        **(
            dict(arreglados=add("arreglados"), errores=add("errores"), rotos=add("rotos"), correctas=add("correctas"))
            if with_verdicts and mine
            else {}
        ),
    )


# --- advertencia generalizada (§4.3) ------------------------------------------------------------

TRIGGERS = ("otros_marcadores", "cobertura<20", "ambos", "cualquiera")


def triggers(story: StoryCuts, c: Cut) -> dict[str, bool]:
    others = bool(c.others)
    low = c.marker is not None and c.objective_words < FIELD_SUSPECT_MIN_COVERAGE * word_count(story.rest)
    return {"otros_marcadores": others, "cobertura<20": low, "ambos": others and low, "cualquiera": others or low}


def trigger_lines(stories: list[StoryCuts], rule: str, verdicts: dict[tuple[str, str], bool]) -> list[str]:
    """Precisión/sensibilidad de cada disparador sobre las revisadas, con el corte de `rule`.

    Positivo = HU revisada que sigue mal tras la regla (error humano no arreglado, o correcta rota).
    """
    lines = []
    for name in TRIGGERS:
        tp = fp = fn = fired_all = 0
        for s in stories:
            c = s.by_rule[rule]
            fired = triggers(s, c)[name]
            fired_all += fired
            if (s.doc, s.code) not in verdicts:
                continue
            bad = (not is_fixed(s, c)) if verdicts[(s.doc, s.code)] else changed(s, c)
            tp += fired and bad
            fp += fired and not bad
            fn += (not fired) and bad
        precision = f"{tp / (tp + fp):.2f}" if tp + fp else "-"
        sensitivity = f"{tp / (tp + fn):.2f}" if tp + fn else "-"
        lines.append(
            f"advertencia regla={rule} disparador={name} disparos_revisadas={tp + fp} aciertos={tp} "
            f"mal_cortadas={tp + fn} precision={precision} sensibilidad={sensitivity} disparos_corpus={fired_all}"
        )
    return lines


def detail_lines(stories: list[StoryCuts], rule: str, verdicts: dict[tuple[str, str], bool] | None) -> list[str]:
    lines = []
    for s in stories:
        bad = verdicts.get((s.doc, s.code)) if verdicts is not None else None
        c = s.by_rule[rule]
        if bad or changed(s, c):
            tag = "error" if bad else ("ok" if bad is False else "sin_revisar")
            state = "arreglado" if bad and is_fixed(s, c) else ("cambia" if changed(s, c) else "igual")
            lines.append(
                f"  {s.doc} {s.code} [{tag}/{state}] antes: obj={_q(s.base.objective)} ben={_q(s.base.benefit)}"
                f" | {rule}: marcador={_q(c.marker)} obj={_q(c.objective)} ben={_q(c.benefit)}"
            )
    return lines


def _q(value: str | None) -> str:
    return "-" if value is None else '"' + value + '"'


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("docs", nargs="*", type=Path, help=f"documentos .txt (default: {DEFAULT_GLOB})")
    parser.add_argument("--rules", nargs="+", default=list(DEFAULT_RULES))
    parser.add_argument("--verdicts", nargs="?", const="auto", metavar="RUTA",
                        help="veredictos humanos (default: hoja local o CSV commiteado)")
    parser.add_argument("--detail", action="store_true", help="corte antes/después de las HU con error o cambiadas")
    parser.add_argument(
        "--warning-rule", default=None, help="regla con la que medir los disparadores (default: la última)"
    )
    args = parser.parse_args(argv)

    docs = args.docs or sorted(BACKEND.glob(DEFAULT_GLOB))
    if not docs:
        print(f"No hay documentos en {DEFAULT_GLOB} (datos locales, no se commitean).", file=sys.stderr)
        return 2
    try:
        rules = [parse_rule(name) for name in args.rules]
    except ValueError as exc:
        parser.error(str(exc))
    verdicts = None
    if args.verdicts is not None:
        path = default_verdicts() if args.verdicts == "auto" else Path(args.verdicts)
        verdicts = load_verdicts(path)
        shown = path.relative_to(BACKEND) if path.is_relative_to(BACKEND) else path
        print(f"veredictos={shown} revisadas={len(verdicts)} con_error={sum(verdicts.values())}")

    rows: list[RuleRow] = []
    all_stories: list[StoryCuts] = []
    for path in docs:
        doc = doc_label(path)
        stories = collect(path.read_text(encoding="utf-8").replace("\r\n", "\n"), doc, rules)
        all_stories += stories
        for rule in rules:
            row = rule_row(doc, rule.name, stories, verdicts)
            rows.append(row)
            print(row.line())
    for rule in rules:
        print(total_row(rows, rule.name).line())

    if verdicts is not None:
        for name in dict.fromkeys(["actual", args.warning_rule or rules[-1].name]):
            if name in {r.name for r in rules}:
                print("\n".join(trigger_lines(all_stories, name, verdicts)))
    if args.detail:
        for rule in rules:
            if rule.name != "actual":
                print(f"detalle regla={rule.name}")
                print("\n".join(detail_lines(all_stories, rule.name, verdicts)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
