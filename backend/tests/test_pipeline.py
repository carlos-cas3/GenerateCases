"""Pruebas unitarias del orquestador y del servicio de ejecución."""

from uuid import uuid4

from ai_service.core.errors import InvalidStateTransition
from ai_service.pipeline.cancellation import CACHE_SECONDS, CancellationToken, PipelineCancelled
from ai_service.pipeline.context import PipelineConfiguration, PipelineContext
from ai_service.pipeline.contracts.p6 import P6Output, UnitFailure
from ai_service.pipeline.events import PipelineEvent
from ai_service.pipeline.orchestrator import PipelineOrchestrator
from ai_service.pipeline.stages import StageBase, StageError, StageResult, build_stub_stages
from ai_service.repositories.in_memory import InMemoryGenerationsRepository
from ai_service.schemas.generations import GenerationStatus, LlmRun, StageKey, StageStatus, StageWarning
from ai_service.services.pipeline_runs import INTERNAL_FAILURE_MESSAGE, PipelineRunService
from tests.conftest import DOCUMENT_ID
from tests.factories import BASE_TIME, add_generation


class RecordingReporter:
    def __init__(self) -> None:
        self.events: list[PipelineEvent] = []

    async def report(self, event: PipelineEvent) -> None:
        self.events.append(event)


def _context(clustering: bool = True) -> PipelineContext:
    return PipelineContext(
        generation_id=uuid4(),
        document_id=DOCUMENT_ID,
        configuration=PipelineConfiguration(clustering_enabled=clustering, method_type="llm_pipeline"),
    )


def _summary(events: list[PipelineEvent]) -> list[str]:
    return [f"{e.type}:{getattr(e, 'stage_key', '')}" for e in events]


async def test_orchestrator_event_sequence_without_clustering() -> None:
    reporter = RecordingReporter()
    ok = await PipelineOrchestrator(build_stub_stages(0), reporter).run(_context(clustering=False))

    assert ok is True
    assert _summary(reporter.events) == [
        "stage_started:p1", "stage_completed:p1",
        "stage_started:p2", "stage_completed:p2",
        "stage_skipped:p3", "stage_skipped:p4",
        "stage_started:p5", "stage_completed:p5",
        "stage_started:p6", "stage_completed:p6",
        "stage_started:p7", "stage_completed:p7",
        "pipeline_completed:",
    ]


async def test_orchestrator_stops_after_failure() -> None:
    reporter = RecordingReporter()
    ok = await PipelineOrchestrator(build_stub_stages(0, "p2"), reporter).run(_context())

    assert ok is False
    assert _summary(reporter.events) == [
        "stage_started:p1", "stage_completed:p1", "stage_started:p2", "stage_failed:p2", "pipeline_failed:",
    ]


class FlakyRepository(InMemoryGenerationsRepository):
    """Falla la escritura que marca `running` la etapa P3."""

    async def update_stage(self, generation_id, stage_key, **kwargs):
        if stage_key.value == "p3" and kwargs["status"] == StageStatus.RUNNING:
            raise ConnectionError("supabase caído")
        await super().update_stage(generation_id, stage_key, **kwargs)


async def test_failed_state_write_marks_generation_failed(store) -> None:
    repo = FlakyRepository(store)
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    context = _context()
    context.generation_id = generation_id

    await PipelineRunService(repo, build_stub_stages(0)).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.FAILED
    assert record.error_message == INTERNAL_FAILURE_MESSAGE
    assert record.completed_at is not None
    statuses = {s.stage_key.value: s.status for s in record.stages}
    assert statuses["p2"] == StageStatus.COMPLETED
    assert statuses["p3"] == StageStatus.PENDING
    assert set(record.summary.values()) == {0}


async def test_guarded_update_rejects_invalid_transition(store) -> None:
    repo = InMemoryGenerationsRepository(store)
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.COMPLETED)

    try:
        await repo.update_generation_status(
            generation_id, expected={GenerationStatus.RUNNING}, status=GenerationStatus.FAILED
        )
    except InvalidStateTransition:
        pass
    else:
        raise AssertionError("se esperaba InvalidStateTransition")
    assert (await repo.get_by_id(generation_id)).status == GenerationStatus.COMPLETED


async def test_run_does_not_reopen_final_generation(store) -> None:
    repo = InMemoryGenerationsRepository(store)
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.FAILED)
    context = _context()
    context.generation_id = generation_id

    await PipelineRunService(repo, build_stub_stages(0)).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.FAILED
    assert all(s.status == StageStatus.PENDING for s in record.stages)


class _P2Without(StageBase):
    """P2 que no extrae requisitos (D-29) o que falla con un `StageError` controlado."""

    key = StageKey.P2

    def __init__(self, *, error: StageError | None = None) -> None:
        self._error = error

    async def run(self, context):
        if self._error is not None:
            raise self._error
        return StageResult(
            warnings=(StageWarning(code="NO_REQUIREMENTS_EXTRACTED", message="Ninguna HU produjo requisitos."),),
            llm_runs=(LlmRun(provider="fake", model="m", prompt_version="v1", attempts=1),),
            runtime_info={"model": "m"},
            skip_remaining=True,
        )


def _stages_with(p2: StageBase) -> list[StageBase]:
    return [p2 if stage.key.value == "p2" else stage for stage in build_stub_stages(0)]


async def test_zero_requirements_skips_remaining_stages(store) -> None:
    repo = InMemoryGenerationsRepository(store)
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    context = _context()
    context.generation_id = generation_id

    await PipelineRunService(repo, _stages_with(_P2Without())).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.COMPLETED
    stages = {s.stage_key.value: s for s in record.stages}
    assert stages["p1"].status == stages["p2"].status == StageStatus.COMPLETED
    assert all(stages[k].status == StageStatus.SKIPPED for k in ("p3", "p4", "p5", "p6", "p7"))
    assert [w.code for w in stages["p2"].warnings] == ["NO_REQUIREMENTS_EXTRACTED"]
    assert stages["p2"].llm_runs[0].model == "m"
    assert stages["p2"].runtime_info == {"model": "m"}


async def test_stage_error_code_and_message_are_persisted(store) -> None:
    repo = InMemoryGenerationsRepository(store)
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    context = _context()
    context.generation_id = generation_id
    error = StageError("LLM_INVALID_OUTPUT", "La respuesta del LLM no cumple el formato esperado.")

    await PipelineRunService(repo, _stages_with(_P2Without(error=error))).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.FAILED
    p2 = next(s for s in record.stages if s.stage_key.value == "p2")
    assert p2.status == StageStatus.FAILED
    assert p2.error_code == "LLM_INVALID_OUTPUT"
    assert p2.error_message == error.message
    assert all(s.status == StageStatus.PENDING for s in record.stages if s.stage_order > 2)


# --- stop_after: parada limpia tras la etapa N (calibracion_stop.md) ---


async def test_stop_after_p4_skips_tail_and_completes() -> None:
    reporter = RecordingReporter()
    orchestrator = PipelineOrchestrator(build_stub_stages(0), reporter, stop_after=StageKey.P4)
    ok = await orchestrator.run(_context(clustering=True))

    assert ok is True
    assert _summary(reporter.events) == [
        "stage_started:p1", "stage_completed:p1",
        "stage_started:p2", "stage_completed:p2",
        "stage_started:p3", "stage_completed:p3",
        "stage_started:p4", "stage_completed:p4",
        "stage_skipped:p5", "stage_skipped:p6", "stage_skipped:p7",
        "pipeline_completed:",
    ]


async def test_stop_after_p1_runs_only_p1() -> None:
    reporter = RecordingReporter()
    ok = await PipelineOrchestrator(build_stub_stages(0), reporter, stop_after=StageKey.P1).run(_context())

    assert ok is True
    assert _summary(reporter.events) == [
        "stage_started:p1", "stage_completed:p1",
        "stage_skipped:p2", "stage_skipped:p3", "stage_skipped:p4",
        "stage_skipped:p5", "stage_skipped:p6", "stage_skipped:p7",
        "pipeline_completed:",
    ]


async def test_stop_after_none_runs_full_pipeline() -> None:
    reporter = RecordingReporter()
    ok = await PipelineOrchestrator(build_stub_stages(0), reporter, stop_after=None).run(_context())

    assert ok is True
    assert _summary(reporter.events) == [
        f"{kind}:p{n}" for n in range(1, 8) for kind in ("stage_started", "stage_completed")
    ] + ["pipeline_completed:"]


async def test_stop_after_p4_without_clustering() -> None:
    reporter = RecordingReporter()
    orchestrator = PipelineOrchestrator(build_stub_stages(0), reporter, stop_after=StageKey.P4)
    ok = await orchestrator.run(_context(clustering=False))

    assert ok is True
    assert _summary(reporter.events) == [
        "stage_started:p1", "stage_completed:p1",
        "stage_started:p2", "stage_completed:p2",
        "stage_skipped:p3", "stage_skipped:p4",
        "stage_skipped:p5", "stage_skipped:p6", "stage_skipped:p7",
        "pipeline_completed:",
    ]


async def test_stop_after_does_not_mask_blocking_failure() -> None:
    reporter = RecordingReporter()
    orchestrator = PipelineOrchestrator(build_stub_stages(0, "p2"), reporter, stop_after=StageKey.P4)
    ok = await orchestrator.run(_context())

    assert ok is False
    assert _summary(reporter.events) == [
        "stage_started:p1", "stage_completed:p1", "stage_started:p2", "stage_failed:p2", "pipeline_failed:",
    ]


async def test_run_service_stop_after_p4_completes_with_partial_summary(store) -> None:
    repo = InMemoryGenerationsRepository(store)
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    context = _context()
    context.generation_id = generation_id

    await PipelineRunService(repo, build_stub_stages(0), stop_after=StageKey.P4).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.COMPLETED
    statuses = {s.stage_key.value: s.status for s in record.stages}
    assert all(statuses[k] == StageStatus.COMPLETED for k in ("p1", "p2", "p3", "p4"))
    assert all(statuses[k] == StageStatus.SKIPPED for k in ("p5", "p6", "p7"))
    assert record.summary is not None
    summary = record.summary if isinstance(record.summary, dict) else record.summary.model_dump()
    assert summary["test_cases_count"] == 0
    assert summary["test_cases_failed_units"] == 0


def test_settings_stop_after_stage_accepts_case_and_empty(monkeypatch) -> None:
    from ai_service.config import Settings

    monkeypatch.setenv("PIPELINE_STOP_AFTER_STAGE", "P4")
    assert Settings(_env_file=None).pipeline_stop_after_stage == "p4"
    monkeypatch.setenv("PIPELINE_STOP_AFTER_STAGE", "")
    assert Settings(_env_file=None).pipeline_stop_after_stage is None
    monkeypatch.delenv("PIPELINE_STOP_AFTER_STAGE")
    assert Settings(_env_file=None).pipeline_stop_after_stage is None


# --- cancelación cooperativa (F9-05) ---


class _HookStage(StageBase):
    """Etapa que ejecuta `hook` durante su `run` (p. ej. pedir la cancelación) y luego consulta el token."""

    def __init__(self, key: StageKey, hook, *, checks: bool = False) -> None:
        self.key = key  # type: ignore[misc]
        self._hook = hook
        self._checks = checks

    async def run(self, context):
        await self._hook()
        if self._checks and await context.cancellation():
            raise PipelineCancelled(
                warnings=(StageWarning(code="CANCELLED_WITH_PARTIAL", message="Parcial."),),
                llm_runs=(LlmRun(provider="fake", model="m", prompt_version="v1", attempts=1),),
                runtime_info={"batches": 1},
            )
        return None


def _replace(stage: StageBase) -> list[StageBase]:
    return [stage if item.key == stage.key else item for item in build_stub_stages(0)]


def _uncached_token(repo, generation_id) -> CancellationToken:
    """Token sin efecto de caché: cada consulta ocurre `CACHE_SECONDS` después de la anterior."""
    clock = iter(range(0, 10_000, int(CACHE_SECONDS) + 1))
    return CancellationToken(lambda: repo.get_cancelled_at(generation_id), clock=lambda: next(clock))


def _run_setup(store, repo=None):
    repo = repo or InMemoryGenerationsRepository(store)
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    context = _context()
    context.generation_id = generation_id
    return repo, generation_id, context


async def test_cancelled_before_p1_runs_nothing(store) -> None:
    repo, generation_id, context = _run_setup(store)
    await repo.request_cancel(generation_id, at=BASE_TIME)

    await PipelineRunService(repo, build_stub_stages(0)).run(context, _uncached_token(repo, generation_id))

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.CANCELLED
    assert record.completed_at is not None and record.error_message is None
    assert all(s.status == StageStatus.PENDING and s.started_at is None for s in record.stages)
    assert set(record.summary.values()) == {0}


async def test_cancelled_inside_a_stage_persists_its_partial_metadata(store) -> None:
    repo, generation_id, context = _run_setup(store)
    p2 = _HookStage(StageKey.P2, lambda: repo.request_cancel(generation_id, at=BASE_TIME), checks=True)

    await PipelineRunService(repo, _replace(p2)).run(context, _uncached_token(repo, generation_id))

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.CANCELLED
    stages = {s.stage_key: s for s in record.stages}
    assert stages[StageKey.P1].status == StageStatus.COMPLETED
    cancelled = stages[StageKey.P2]
    assert cancelled.status == StageStatus.CANCELLED and cancelled.completed_at is not None
    assert cancelled.error_code is None and cancelled.error_message is None
    assert [w.code for w in cancelled.warnings] == ["CANCELLED_WITH_PARTIAL"]
    assert len(cancelled.llm_runs) == 1 and cancelled.runtime_info == {"batches": 1}
    assert all(s.status == StageStatus.PENDING for s in record.stages if s.stage_order > 2)
    assert record.summary is not None


async def test_cancelled_during_a_stage_without_checks_stops_before_the_next(store) -> None:
    repo, generation_id, context = _run_setup(store)
    p4 = _HookStage(StageKey.P4, lambda: repo.request_cancel(generation_id, at=BASE_TIME))

    await PipelineRunService(repo, _replace(p4)).run(context, _uncached_token(repo, generation_id))

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.CANCELLED
    assert [s.status.value for s in record.stages] == ["completed"] * 4 + ["pending"] * 3


async def test_cancelled_during_p7_does_not_complete_even_with_a_warm_cache(store) -> None:
    repo, generation_id, context = _run_setup(store)
    p7 = _HookStage(StageKey.P7, lambda: repo.request_cancel(generation_id, at=BASE_TIME))
    frozen = CancellationToken(lambda: repo.get_cancelled_at(generation_id), clock=lambda: 0.0)

    await PipelineRunService(repo, _replace(p7)).run(context, frozen)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.CANCELLED
    assert all(s.status == StageStatus.COMPLETED for s in record.stages)


async def test_summary_is_written_before_the_cancelled_status(store) -> None:
    class Recording(InMemoryGenerationsRepository):
        order: list[str] = []

        async def update_summary(self, generation_id, summary):
            self.order.append("summary")
            await super().update_summary(generation_id, summary)

        async def update_generation_status(self, generation_id, **kwargs):
            self.order.append(kwargs["status"].value)
            await super().update_generation_status(generation_id, **kwargs)

    repo, generation_id, context = _run_setup(store, Recording(store))
    await repo.request_cancel(generation_id, at=BASE_TIME)

    await PipelineRunService(repo, build_stub_stages(0)).run(context, _uncached_token(repo, generation_id))

    assert repo.order == ["running", "summary", "cancelled"]


# --- summary publicado por etapa y en todo cierre (F12-03) ---


class _SummaryLog(InMemoryGenerationsRepository):
    """Anota en orden las etapas cerradas, los estados de la generación y cada summary escrito."""

    def __init__(self, store) -> None:
        super().__init__(store)
        self.log: list[str] = []
        self.summaries: list[dict[str, int]] = []

    async def update_stage(self, generation_id, stage_key, **kwargs):
        await super().update_stage(generation_id, stage_key, **kwargs)
        if kwargs["status"] != StageStatus.RUNNING:
            self.log.append(stage_key.value)

    async def update_summary(self, generation_id, summary):
        await super().update_summary(generation_id, summary)
        self.log.append("summary")
        self.summaries.append(summary.model_dump())

    async def update_generation_status(self, generation_id, **kwargs):
        await super().update_generation_status(generation_id, **kwargs)
        self.log.append(kwargs["status"].value)


def _counts(stories: int, requirements: int, clusters: int, cases: int, failed_units: int) -> dict[str, int]:
    return {
        "user_stories_count": stories,
        "requirements_count": requirements,
        "clusters_count": clusters,
        "test_cases_count": cases,
        "test_cases_failed_units": failed_units,
    }


def _persisting_stages(store, generation_id, context, *, failing: StageBase | None = None) -> list[StageBase]:
    """Stubs en los que P1, P2, P4 y P6 siembran filas: 3 HU, 2 RF, 1 clúster, 4 CP y 1 unidad fallida."""

    def seed(table: str, count: int):
        async def hook() -> None:
            getattr(store, table)[generation_id] = {str(n): {} for n in range(count)}
            if table == "test_cases":
                failure = UnitFailure(unit_id="U-002", error_code="UNIT_GENERATION_FAILED", message="Fallo.")
                context.p6_output = P6Output(failed_units=(failure,))

        return hook

    replacements: dict[StageKey, StageBase] = {
        StageKey.P1: _HookStage(StageKey.P1, seed("user_stories", 3)),
        StageKey.P2: _HookStage(StageKey.P2, seed("requirements", 2)),
        StageKey.P4: _HookStage(StageKey.P4, seed("clusters", 1)),
        StageKey.P6: _HookStage(StageKey.P6, seed("test_cases", 4)),
    }
    if failing is not None:
        replacements[failing.key] = failing
    return [replacements.get(stage.key, stage) for stage in build_stub_stages(0)]


def _failing_stage(key: StageKey, error: Exception) -> StageBase:
    async def hook() -> None:
        raise error

    return _HookStage(key, hook)


async def test_summary_is_published_after_each_persisting_stage(store) -> None:
    repo, generation_id, context = _run_setup(store, _SummaryLog(store))

    await PipelineRunService(repo, _persisting_stages(store, generation_id, context)).run(context)

    assert repo.log == [
        "running", "p1", "summary", "p2", "summary", "p3", "p4", "summary", "p5", "p6", "summary", "p7",
        "summary", "completed",
    ]
    assert repo.summaries == [
        _counts(3, 0, 0, 0, 0),
        _counts(3, 2, 0, 0, 0),
        _counts(3, 2, 1, 0, 0),
        _counts(3, 2, 1, 4, 1),
        _counts(3, 2, 1, 4, 1),
    ]


async def test_summary_is_null_until_p1_completes(store) -> None:
    repo, generation_id, context = _run_setup(store)
    seen: list = []

    async def look() -> None:
        seen.append((await repo.get_by_id(generation_id)).summary)

    stages = [_HookStage(s.key, look) if s.key in (StageKey.P1, StageKey.P2) else s for s in build_stub_stages(0)]
    await PipelineRunService(repo, stages).run(context)

    assert seen[0] is None
    assert seen[1] is not None


async def test_blocking_failure_publishes_summary_before_failed(store) -> None:
    repo, generation_id, context = _run_setup(store, _SummaryLog(store))

    await PipelineRunService(repo, build_stub_stages(0, "p2")).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.FAILED
    assert set(record.summary.values()) == {0}
    assert repo.log == ["running", "p1", "summary", "p2", "summary", "failed"]


async def test_failure_before_any_persisting_stage_leaves_a_zero_summary(store) -> None:
    repo, generation_id, context = _run_setup(store, _SummaryLog(store))

    await PipelineRunService(repo, build_stub_stages(0, "p1")).run(context)

    assert repo.log == ["running", "p1", "summary", "failed"]
    assert repo.summaries == [_counts(0, 0, 0, 0, 0)]


async def test_p6_threshold_failure_keeps_partial_counts_and_zero_failed_units(store) -> None:
    repo, generation_id, context = _run_setup(store)
    p6 = _failing_stage(StageKey.P6, StageError("GENERATION_THRESHOLD_EXCEEDED", "2 de 3 unidad(es) fallaron."))

    await PipelineRunService(repo, _persisting_stages(store, generation_id, context, failing=p6)).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.FAILED
    assert record.summary == _counts(3, 2, 1, 0, 0)
    assert record.stages[5].error_code == "GENERATION_THRESHOLD_EXCEEDED"


async def test_unexpected_error_after_p6_keeps_its_failed_units(store) -> None:
    class FailsAtP7(_SummaryLog):
        async def update_stage(self, generation_id, stage_key, **kwargs):
            if stage_key == StageKey.P7:
                raise ConnectionError("supabase caído")
            await super().update_stage(generation_id, stage_key, **kwargs)

    repo, generation_id, context = _run_setup(store, FailsAtP7(store))

    await PipelineRunService(repo, _persisting_stages(store, generation_id, context)).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.FAILED
    assert record.error_message == INTERNAL_FAILURE_MESSAGE
    assert record.summary == _counts(3, 2, 1, 4, 1)
    assert repo.log[-2:] == ["summary", "failed"]


async def test_stop_after_publishes_summary_per_stage(store) -> None:
    repo, generation_id, context = _run_setup(store, _SummaryLog(store))

    await PipelineRunService(repo, build_stub_stages(0), stop_after=StageKey.P4).run(context)

    assert repo.log == [
        "running", "p1", "summary", "p2", "summary", "p3", "p4", "summary", "p5", "p6", "p7", "summary", "completed",
    ]


async def test_late_writes_cannot_reopen_a_cancelled_generation(store) -> None:
    """Otra instancia cierra la generación a mitad de P2: las guardas rechazan el resto sin excepciones."""
    repo, generation_id, context = _run_setup(store)

    async def close() -> None:
        record = store.generations[generation_id]
        record.status = GenerationStatus.CANCELLED
        record.stages[1].status = StageStatus.CANCELLED

    await PipelineRunService(repo, _replace(_HookStage(StageKey.P2, close))).run(context)

    record = await repo.get_by_id(generation_id)
    assert record.status == GenerationStatus.CANCELLED
    assert record.stages[1].status == StageStatus.CANCELLED
    assert record.error_message is None


async def test_token_caches_negative_reads_and_latches_the_positive() -> None:
    now, reads, marked = 0.0, 0, None

    async def read():
        nonlocal reads
        reads += 1
        return marked

    token = CancellationToken(read, clock=lambda: now)
    assert [await token(), await token()] == [False, False]
    assert reads == 1
    marked = BASE_TIME
    assert await token() is False  # aún dentro de la caché
    now = CACHE_SECONDS
    assert await token() is True
    marked = None
    assert await token(fresh=True) is True
    assert reads == 2


async def test_token_read_failure_does_not_stop_the_pipeline(store) -> None:
    class Unreadable(InMemoryGenerationsRepository):
        async def get_cancelled_at(self, generation_id):
            raise ConnectionError("supabase caído")

    repo, generation_id, context = _run_setup(store, Unreadable(store))

    await PipelineRunService(repo, build_stub_stages(0)).run(context, _uncached_token(repo, generation_id))

    assert (await repo.get_by_id(generation_id)).status == GenerationStatus.COMPLETED
