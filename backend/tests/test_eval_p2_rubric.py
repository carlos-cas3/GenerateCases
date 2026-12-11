"""Banco offline de P2 (F10-05 §4.1) con el fake de LLM y el fixture sintético commiteable."""

import asyncio
import csv
import json
from pathlib import Path

import pytest

from ai_service.clients.llm_fake import FakeLlmClient
from ai_service.config import Settings
from ai_service.core.errors import LlmError
from scripts import eval_p2_rubric as bench

FIXTURE = Path(__file__).parent / "fixtures" / "p1_variantes.txt"


@pytest.fixture(autouse=True)
def _out_dir(tmp_path, monkeypatch) -> None:
    # Las cachés reales viven en datasets/pyunml/: los tests nunca las tocan.
    monkeypatch.setattr(bench, "OUT_DIR", tmp_path)


def _settings() -> Settings:
    return Settings(llm_provider="ollama", llm_base_url="http://ollama.test", llm_model="m", llm_temperature=0.0)


def _stage(llm, retries: int = 0):
    return bench.make_stage(llm, _settings(), "m", 5, retries, 7)


def _answer(codes, category: str = "candidata_funcional", rf: str = "RF de {c}") -> str:
    classifications = [{"user_story_code": c, "category": category, "rationale": "r"} for c in codes]
    requirements = (
        [{"description": rf.format(c=c), "is_functional": True, "source_text": "t", "user_story_codes": [c]}
         for c in codes]
        if category == "candidata_funcional" else []
    )
    return json.dumps({"classifications": classifications, "requirements": requirements})


def _mixed(codes, overrides: dict[str, str]) -> str:
    """Lote candidata salvo las HU de `overrides` (sin RF las que no son candidatas)."""
    cats = {c: overrides.get(c, "candidata_funcional") for c in codes}
    return json.dumps({
        "classifications": [{"user_story_code": c, "category": cat, "rationale": "r"} for c, cat in cats.items()],
        "requirements": [{"description": f"RF de {c}", "is_functional": True, "source_text": "t",
                          "user_story_codes": [c]} for c, cat in cats.items() if cat == "candidata_funcional"],
    })


def _run(arm, batches, answers, retries: int = 0):
    stage = _stage(FakeLlmClient(answers), retries)
    data = {"signature": {}, "batches": {}}
    asyncio.run(bench.run_arm(stage, arm, batches, data, retries, offline=False))
    return bench.summarize_arm(stage, arm, batches, data), data


def _codes(batch) -> list[str]:
    return [s.story.code for s in batch[2]]


def test_arms_are_cumulative_and_only_change_the_system() -> None:
    stories = bench.load_corpus([FIXTURE])[:5]
    stage = _stage(FakeLlmClient())
    base = bench.resolve_p2_prompt("v1")
    a, r3, r5 = (stage._build_request(bench.arm_prompt(arm, base), [s.story for s in stories]) for arm in bench.ARMS)

    assert a.system == base.text  # A: prompt real, sin cambios
    assert r3.system == base.text + bench.R3_SECTION
    assert r5.system == r3.system + bench.R5_SECTION
    assert a.prompt == r3.prompt == r5.prompt  # el lote no cambia
    assert a.extra["seed"] == 7 and a.temperature == 0.0
    # Cascada en R3 (Q1–Q3); el filtro (Q4–Q5) solo en R5.
    assert "detente en la primera que aplique" in bench.R3_SECTION
    assert "filtro de fidelidad" in bench.R5_SECTION and "filtro de fidelidad" not in bench.R3_SECTION


def test_signature_depends_on_arm_prompt_text() -> None:
    base = bench.resolve_p2_prompt("v1")
    sig = {"model": "m"}
    signatures = {arm: bench.arm_signature(sig, arm, bench.arm_prompt(arm, base)) for arm in bench.ARMS}

    assert len({s["prompt_sha"] for s in signatures.values()}) == 3
    assert bench.arm_signature(sig, "R3", bench.arm_prompt("R3", base)) == signatures["R3"]
    other = bench.ResolvedP2Prompt(prompt_version="v1", text=base.text + "otra redacción")
    assert bench.arm_signature(sig, "R3", other) != signatures["R3"]


def test_cache_signature_mismatch_is_refused() -> None:
    bench.save_cache("R3", {"signature": {"prompt_sha": "x"}, "batches": {}})

    with pytest.raises(SystemExit):
        bench.load_cache("R3", {"prompt_sha": "y"}, fresh=False)
    assert bench.load_cache("R3", {"prompt_sha": "y"}, fresh=True)["batches"] == {}
    assert (bench.OUT_DIR / "eval_f10-05_R3.json").exists()


def test_run_records_failed_batches_and_is_resumable() -> None:
    stories = bench.load_corpus([FIXTURE])
    batches = bench.batches_of(stories, 5)
    llm = FakeLlmClient(["no es json", _answer(_codes(batches[0])), LlmError("caído"), LlmError("caído")])
    stage = _stage(llm, retries=1)
    data = {"signature": {}, "batches": {}}

    asyncio.run(bench.run_arm(stage, "R5", batches, data, 1, offline=False))
    run = bench.summarize_arm(stage, "R5", batches, data)

    assert len(llm.requests) == 4
    assert all(req.system.endswith(bench.R5_SECTION) for req in llm.requests)
    assert data["batches"]["p1_variantes#1"]["retries"] == 1
    assert data["batches"]["p1_variantes#2"]["ok"] is False
    assert "validas=1 invalidas=1 retries=2 candidata=5" in bench.arm_line(run, stories, "total")
    saved = json.loads((bench.OUT_DIR / "eval_f10-05_R5.json").read_text(encoding="utf-8"))
    assert set(saved["batches"]) == {"p1_variantes#1", "p1_variantes#2"}

    # Reanudar: los lotes ya registrados no se vuelven a pedir.
    again = FakeLlmClient()
    asyncio.run(bench.run_arm(_stage(again), "R5", batches, saved, 1, offline=False))
    assert again.requests == []


def test_report_only_does_not_call_llm() -> None:
    batches = bench.batches_of(bench.load_corpus([FIXTURE]), 5)
    llm = FakeLlmClient()
    data = {"signature": {}, "batches": {}}

    asyncio.run(bench.run_arm(_stage(llm), "A", batches, data, 0, offline=True))

    assert llm.requests == [] and data["batches"] == {}


def test_discrepancies_count_category_and_rf_changes_excluding_failures() -> None:
    stories = bench.load_corpus([FIXTURE])
    b1, b2 = bench.batches_of(stories, 5)
    runs = {
        "A": _run("A", [b1, b2], [_answer(_codes(b1)), _answer(_codes(b2))])[0],
        # R3: el lote 1 pasa a no_aplicable (cambio de categoría); el lote 2 falla.
        "R3": _run("R3", [b1, b2], [_answer(_codes(b1), "no_aplicable"), "x"])[0],
        # R5: misma categoría que A, RF redactado distinto en el lote 1 (cambio de RF).
        "R5": _run("R5", [b1, b2], [_answer(_codes(b1), rf="Otro RF de {c}"), _answer(_codes(b2))])[0],
    }

    line = bench.discrepancy_line(runs, stories)

    assert "r3_vs_a_cat=5 r3_vs_a_rf=5" in line  # sin RF en no_aplicable: también cambia el RF
    assert "r5_vs_a_cat=0 r5_vs_a_rf=5" in line
    assert "excluidas_por_fallo=5" in line  # el lote 2 de R3 no cuenta como discrepancia
    assert bench.transitions(runs, stories) == [
        "cambios r3_vs_a candidata_funcional->no_aplicable=5", "cambios r5_vs_a -"]
    # La comparación de RF ignora mayúsculas y espacios (no la numeración RF-xxx).
    same = {"A": runs["A"], "R5": _run("R5", [b1, b2], [_answer(_codes(b1), rf="rf   DE {c}"),
                                                         _answer(_codes(b2))])[0]}
    assert all(bench.changes_vs(same, s, "R5") == [] for s in stories)


def test_score_lines_and_sample_with_seeds_and_inherited_controls() -> None:
    stories = bench.load_corpus([FIXTURE])
    b1, b2 = bench.batches_of(stories, 5)
    first, second = _codes(b1), _codes(b2)
    runs = {
        "A": _run("A", [b1, b2], [_answer(first), _answer(second)])[0],
        # R3: solo la primera HU pasa a requiere_aclaracion (y pierde su RF).
        "R3": _run("R3", [b1, b2], [_mixed(first, {first[0]: "requiere_aclaracion"}), _answer(second)])[0],
    }
    seeds = {f"p1_variantes:{first[0]}": "requiere_aclaracion", "p1_variantes:HU-999": "no_aplicable"}
    inherited = {f"p1_variantes:{second[0]}": "candidata_funcional"}

    lines = bench.score_lines(runs, stories, seeds, "semilla")

    assert lines[0] == f"semilla p1_variantes:{first[0]} esperada=requiere_aclaracion " \
                       "A=candidata_funcional(X) R3=requiere_aclaracion"
    assert lines[1] == "semilla p1_variantes:HU-999 esperada=no_aplicable ausente_del_corpus"
    assert lines[-1] == "aciertos semilla A=0/1 R3=1/1"
    assert bench.score_lines(runs, stories, inherited, "control_heredado")[-1] == "aciertos control_heredado A=1/1 R3=1/1"

    sample = bench.choose_sample(runs, stories, control=2, seed=1, seeds=seeds, inherited=inherited)
    reasons = {s.key: why for s, why in sample}
    assert reasons[f"p1_variantes:{first[0]}"] == "semilla+cambio(cat_R3,rf_R3)"
    assert reasons[f"p1_variantes:{second[0]}"] == "control_heredado"
    randoms = [k for k, why in reasons.items() if why == "control"]
    assert len(randoms) == 2 and not any(next(s for s in stories if s.key == k).marked for k in randoms)
    again = bench.choose_sample(runs, stories, control=2, seed=1, seeds=seeds, inherited=inherited)
    assert [s.key for s, _ in again] == [s.key for s, _ in sample]


def test_inherited_controls_from_committed_f10_04_csv() -> None:
    controls = bench.inherited_controls()

    assert len(controls) == 9  # los 9 controles limpios con veredicto humano (§2.2)
    assert not set(controls) & set(bench.SEEDS)
    assert controls["US28:HU-009"] == "no_aplicable"
    assert controls["US21:HU-094"] == "candidata_funcional"


def test_csv_has_no_text_and_sheet_has_it(tmp_path) -> None:
    stories = bench.load_corpus([FIXTURE])
    b1, b2 = bench.batches_of(stories, 5)
    runs = {"A": _run("A", [b1, b2], [_answer(_codes(b1)), "x"])[0]}
    sample = [(s, "control") for s in stories[:6]]
    csv_path, sheet_path = tmp_path / "nueva" / "v.csv", tmp_path / "otra" / "h.tsv"

    bench.write_sheet(csv_path, sample, runs, {stories[0].key: "candidata_funcional"}, with_text=False)
    bench.write_sheet(sheet_path, sample, runs, {}, with_text=True)

    rows = list(csv.DictReader(csv_path.open(encoding="utf-8", newline="")))
    assert list(rows[0]) == list(bench.SHEET_COLUMNS)
    assert rows[0]["esperada"] == "candidata_funcional" and rows[0]["n_rf_A"] == "1"
    assert rows[5]["cat_A"] == "fallo" and "lote fallido" in rows[5]["nota"]
    assert "Como" not in csv_path.read_text(encoding="utf-8")  # sin texto de las HU
    sheet = sheet_path.read_text(encoding="utf-8-sig")
    assert "Como bibliotecario" in sheet and "RF de HU-001" in sheet


def test_dump_arm_creates_missing_out_dir(tmp_path, monkeypatch) -> None:
    # `--report-only` sobre una carpeta nueva no pasa por `save_cache`: el volcado debe crearla.
    stories = bench.load_corpus([FIXTURE])
    fresh = tmp_path / "nueva carpeta"
    monkeypatch.setattr(bench, "OUT_DIR", fresh)

    path = bench.dump_arm(bench.ArmRun("R3"), stories)

    assert path == fresh / "eval_f10-05_R3.txt" and path.exists()
