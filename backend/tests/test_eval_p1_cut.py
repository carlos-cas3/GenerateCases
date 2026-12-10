"""Banco offline del corte objetivo/beneficio de P1 (F10-03 §4.1) sobre el fixture sintético."""

from pathlib import Path

import pytest

from scripts.eval_p1_cut import (
    COMMITTED_VERDICTS,
    DEFAULT_RULES,
    collect,
    load_verdicts,
    main,
    parse_rule,
    rule_row,
    total_row,
    trigger_lines,
)

FIXTURES = Path(__file__).parent / "fixtures"
FIXTURE = FIXTURES / "p1_cortes.txt"
VERDICTS = FIXTURES / "p1_cortes_veredictos.csv"


def _stories(rules: tuple[str, ...] = DEFAULT_RULES):
    return collect(FIXTURE.read_text(encoding="utf-8"), "p1_cortes", [parse_rule(r) for r in rules])


def test_rows_on_fixture_are_exact() -> None:
    stories = _stories()
    verdicts = load_verdicts(VERDICTS)

    lines = {r: rule_row("p1_cortes", r, stories, verdicts).line() for r in DEFAULT_RULES}

    prefix = "doc=p1_cortes regla="
    assert lines["actual"] == prefix + "actual capturadas=13 con_beneficio=11 cortes_cambiados=0 arreglados=0/6 rotos=0/7"
    assert lines["D"] == prefix + "D capturadas=13 con_beneficio=12 cortes_cambiados=1 arreglados=1/6 rotos=0/7"
    assert lines["B"] == prefix + "B capturadas=13 con_beneficio=9 cortes_cambiados=2 arreglados=2/6 rotos=0/7"
    assert lines["B2"] == prefix + "B2 capturadas=13 con_beneficio=10 cortes_cambiados=1 arreglados=1/6 rotos=0/7"
    assert lines["C"] == prefix + "C capturadas=13 con_beneficio=11 cortes_cambiados=1 arreglados=1/6 rotos=0/7"
    assert lines["E"] == prefix + "E capturadas=13 con_beneficio=11 cortes_cambiados=1 arreglados=1/6 rotos=0/7"
    assert lines["B+B2+C+E+D"] == (
        prefix + "B+B2+C+E+D capturadas=13 con_beneficio=9 cortes_cambiados=6 arreglados=6/6 rotos=0/7"
    )
    # La fila del parser real (v4, default desde F10-03) coincide con la regla adoptada.
    assert lines["v4"] == lines["B+B2+C+E+D"].replace("B+B2+C+E+D", "v4")


def test_v4_parser_matches_adopted_rule_story_by_story() -> None:
    for story in _stories(("B+B2+C+E+D", "v4")):
        assert story.by_rule["v4"] == story.by_rule["B+B2+C+E+D"], story.code


def test_rows_without_verdicts_and_total() -> None:
    stories = _stories(("actual", "B"))
    rows = [rule_row("p1_cortes", r, stories, None) for r in ("actual", "B")]

    assert rows[1].line() == "doc=p1_cortes regla=B capturadas=13 con_beneficio=9 cortes_cambiados=2"
    assert total_row(rows, "B").line() == "doc=total regla=B capturadas=13 con_beneficio=9 cortes_cambiados=2"


def test_trigger_lines_measure_the_warning() -> None:
    stories = _stories(("actual", "v4"))
    verdicts = load_verdicts(VERDICTS)

    actual = trigger_lines(stories, "actual", verdicts)
    assert actual[1] == (
        "advertencia regla=actual disparador=cobertura<20 disparos_revisadas=1 aciertos=1 mal_cortadas=6 "
        "precision=1.00 sensibilidad=0.17 disparos_corpus=1"
    )
    # Con v4 no quedan cortes mal hechos en el fixture: nada que detectar.
    assert "mal_cortadas=0" in trigger_lines(stories, "v4", verdicts)[1]


def test_parse_rule() -> None:
    rule = parse_rule("A15+B+B2+C+E+D")
    assert (rule.coverage, rule.noun_complement, rule.coordination, rule.late_connector, rule.relative_tail,
            rule.porque) == (0.15, True, True, True, True, True)
    assert parse_rule("v4").parser_version == "v4"
    with pytest.raises(ValueError, match="regla desconocida"):
        parse_rule("B+Z")


def test_committed_verdicts_have_the_six_seeds() -> None:
    verdicts = load_verdicts(COMMITTED_VERDICTS)
    assert (len(verdicts), sum(verdicts.values())) == (43, 6)
    assert sorted(k for k, bad in verdicts.items() if bad) == [
        ("US21", "HU-012"), ("US21", "HU-032"), ("US21", "HU-048"),
        ("US21", "HU-100"), ("US21", "HU-103"), ("US24", "HU-026"),
    ]


def test_main_on_fixture(capsys) -> None:
    assert main([str(FIXTURE), "--verdicts", str(VERDICTS), "--rules", "actual", "v4", "--detail"]) == 0
    out = capsys.readouterr().out
    assert "doc=total regla=v4 capturadas=13 con_beneficio=9 cortes_cambiados=6 arreglados=6/6 rotos=0/7" in out
    assert "p1_cortes HU-006 [error/arreglado]" in out


def test_main_rejects_unknown_rule() -> None:
    with pytest.raises(SystemExit):
        main([str(FIXTURE), "--rules", "Z"])
