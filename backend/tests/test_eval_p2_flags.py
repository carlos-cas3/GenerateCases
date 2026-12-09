"""Banco offline de P2 (F10-04 §4.1) con el fake de LLM y el fixture sintético commiteable."""

import asyncio
import json
from pathlib import Path

import pytest

from ai_service.clients.llm_fake import FakeLlmClient
from ai_service.config import Settings
from ai_service.core.errors import LlmError
from scripts import eval_p2_flags as bench

FIXTURE = Path(__file__).parent / "fixtures" / "p1_variantes.txt"


@pytest.fixture(autouse=True)
def _out_dir(tmp_path, monkeypatch) -> None:
    # Las cachés reales viven en datasets/pyunml/: los tests nunca las tocan.
    monkeypatch.setattr(bench, "OUT_DIR", tmp_path)


def _settings() -> Settings:
    return Settings(llm_provider="ollama", llm_base_url="http://ollama.test", llm_model="m", llm_temperature=0.0)


def _stage(llm, retries: int = 0):
    return bench.make_stage(llm, _settings(), "m", 5, retries, 7)


def _answer(codes, category: str = "candidata_funcional") -> str:
    classifications = [{"user_story_code": c, "category": category, "rationale": "r"} for c in codes]
    requirements = (
        [{"description": f"RF de {c}", "is_functional": True, "source_text": "t", "user_story_codes": [c]} for c in codes]
        if category != "no_aplicable" else []
    )
    return json.dumps({"classifications": classifications, "requirements": requirements})


def _lote(request) -> list[dict]:
    return json.loads(request.prompt.partition("\n\n")[2])["user_stories"]


def test_corpus_v4_marks_missing_benefit() -> None:
    stories = bench.load_corpus([FIXTURE])

    assert len(stories) == 10
    assert [s.story.code for s in stories if s.marked] == ["HU-001", "HU-005", "HU-010"]
    assert all(s.flags == "MISSING_BENEFIT" for s in stories if s.marked)
    assert [len(b) for _, _, b in bench.batches_of(stories, 5)] == [5, 5]


def test_arm_requests_differ_only_where_designed() -> None:
    stories = bench.load_corpus([FIXTURE])[:5]
    stage = _stage(FakeLlmClient())
    base = bench.resolve_p2_prompt("v1")
    a, b, c = (bench.build_arm_request(stage, arm, bench.arm_prompt(arm, base), stories) for arm in bench.ARMS)

    assert a.system == base.text  # A: prompt y lote reales, sin cambios
    assert a.prompt == b.prompt and b.system == base.text + bench.B_SECTION
    assert c.system == b.system
    assert all("issues" not in item for item in _lote(a))
    lote_c = _lote(c)
    assert [item["issues"] for item in lote_c] == [["MISSING_BENEFIT"], [], [], [], ["MISSING_BENEFIT"]]
    assert [{k: v for k, v in item.items() if k != "issues"} for item in lote_c] == _lote(a)
    assert list(lote_c[0])[-2:] == ["content_sections", "issues"]
    assert a.extra["seed"] == 7 and a.temperature == 0.0


def test_run_and_summary_record_failed_batches_without_aborting() -> None:
    stories = bench.load_corpus([FIXTURE])
    batches = bench.batches_of(stories, 5)
    first = [s.story.code for s in batches[0][2]]
    llm = FakeLlmClient(["no es json", _answer(first), LlmError("caído"), LlmError("caído")])
    stage = _stage(llm, retries=1)
    data = {"signature": {}, "batches": {}}

    asyncio.run(bench.run_arm(stage, "A", batches, data, 1, offline=False))
    run = bench.summarize_arm(stage, "A", batches, data)

    assert len(llm.requests) == 4
    assert data["batches"]["p1_variantes#1"]["retries"] == 1
    assert data["batches"]["p1_variantes#2"] == {**data["batches"]["p1_variantes#2"], "ok": False}
    assert data["batches"]["p1_variantes#2"]["last_raw"] is None  # solo LlmError: no hubo salida
    line = bench.arm_line(run, stories, "total")
    assert "validas=1 invalidas=1 retries=2 candidata=5" in line
    assert "fallo=5 rf=5 marcadas=3 marcadas_candidata=2" in line
    assert (bench.OUT_DIR / "eval_f10-04_A.json").exists()


def test_cache_signature_mismatch_is_refused() -> None:
    bench.save_cache("A", {"signature": {"model": "x"}, "batches": {}})

    with pytest.raises(SystemExit):
        bench.load_cache("A", {"model": "y"}, fresh=False)
    assert bench.load_cache("A", {"model": "y"}, fresh=True)["batches"] == {}


def test_sample_takes_discrepancies_and_fixed_control() -> None:
    stories = bench.load_corpus([FIXTURE])
    batches = bench.batches_of(stories, 5)
    runs = {}
    for arm, category in (("A", "candidata_funcional"), ("B", "requiere_aclaracion")):
        llm = FakeLlmClient([_answer([s.story.code for s in batches[0][2]], category),
                             _answer([s.story.code for s in batches[1][2]])])
        stage = _stage(llm)
        data = {"signature": {}, "batches": {}}
        asyncio.run(bench.run_arm(stage, arm, batches, data, 0, offline=False))
        runs[arm] = bench.summarize_arm(stage, arm, batches, data)

    sample = bench.choose_sample(runs, stories, control=2, seed=1)
    reasons = {s.story.code: why for s, why in sample}

    assert {c for c, why in reasons.items() if "discrepancia" in why} == {s.story.code for s in batches[0][2]}
    assert sum("control" in why for why in reasons.values()) == 2
    assert bench.discrepancy_line(runs, stories) == "discrepancias b_vs_a=5 b_vs_a_marcadas=2"
    again = bench.choose_sample(runs, stories, control=2, seed=1)
    assert [s.key for s, _ in again] == [s.key for s, _ in sample]


def test_failed_batch_keeps_last_raw_for_diagnosis() -> None:
    stories = bench.load_corpus([FIXTURE])
    batches = bench.batches_of(stories, 5)[:1]
    stage = _stage(FakeLlmClient(["no es json", "tampoco"]), retries=1)
    data = {"signature": {}, "batches": {}}

    asyncio.run(bench.run_arm(stage, "A", batches, data, 1, offline=False))

    record = data["batches"]["p1_variantes#1"]
    assert record["ok"] is False and record["last_raw"] == "tampoco"


def test_dump_arm_creates_missing_out_dir(tmp_path, monkeypatch) -> None:
    # `--report-only` sobre una carpeta nueva no pasa por `save_cache`: el volcado debe crearla.
    stories = bench.load_corpus([FIXTURE])
    fresh = tmp_path / "nueva carpeta"
    monkeypatch.setattr(bench, "OUT_DIR", fresh)

    path = bench.dump_arm(bench.ArmRun("A"), stories)

    assert path.parent == fresh and path.exists()


def test_write_sheet_creates_missing_parent(tmp_path) -> None:
    sheet = tmp_path / "hoja nueva" / "muestra.tsv"

    bench.write_sheet(sheet, [], {})

    assert sheet.exists()


def test_run_signature_ignores_cli_order_of_docs(tmp_path) -> None:
    one, other = tmp_path / "calibration_doc_U27.txt", tmp_path / "calibration_doc_US21.txt"
    kwargs = {"provider": "ollama", "model": "m", "parameters": {"num_ctx": 16384},
              "batch_size": 5, "max_retries": 2}

    assert (bench.run_signature(paths=[one, other], **kwargs)
            == bench.run_signature(paths=[other, one], **kwargs))
