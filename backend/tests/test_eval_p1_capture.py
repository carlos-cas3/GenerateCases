"""Banco de evaluación offline de P1 (F10-01 §4.1) sobre el fixture sintético commiteable."""

from pathlib import Path

from scripts.eval_p1_capture import CaptureRow, doc_label, evaluate, main

FIXTURE = Path(__file__).parent / "fixtures" / "p1_variantes.txt"


def test_evaluate_reports_capture_and_benefit_by_version() -> None:
    text = FIXTURE.read_text(encoding="utf-8")

    rows = {version: evaluate(text, version, "fixture") for version in ("v1", "v2", "v3")}

    assert rows["v2"] == CaptureRow("fixture", "v2", 11, 5, 6, 2, 3)
    assert rows["v3"] == CaptureRow("fixture", "v3", 11, 10, 1, 7, 3)
    assert rows["v3"].line() == (
        "doc=fixture version=v3 historias=11 capturadas=10 fragmentos=1 con_beneficio=7 missing_benefit=3"
    )


def test_evaluate_counts_no_stories_found_as_all_fragments() -> None:
    row = evaluate("## Notas\nSin historias aquí.\n", "v2", "vacio")
    assert row == CaptureRow("vacio", "v2", 1, 0, 1, 0, 0)


def test_doc_label() -> None:
    assert doc_label(Path("datasets/pyunml/calibration_doc_US21.txt")) == "US21"
    assert doc_label(FIXTURE) == "p1_variantes"


def test_main_prints_one_line_per_doc_and_version(capsys) -> None:
    assert main([str(FIXTURE), "--versions", "v2", "v3"]) == 0
    lines = capsys.readouterr().out.splitlines()
    assert [line.split()[1] for line in lines] == ["version=v2", "version=v3"]
