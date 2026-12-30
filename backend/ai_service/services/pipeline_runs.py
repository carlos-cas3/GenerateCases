"""Ejecución de una generación persistida: traduce eventos del pipeline en escrituras de estado.

Tabla de transiciones aplicada (pipeline-orchestration.md §5):

| Evento             | Etapa                    | Generación                                   |
|--------------------|--------------------------|----------------------------------------------|
| inicio (implícito) | —                        | queued → running, started_at                 |
| stage_started      | pending → running        | —                                            |
| stage_completed    | running → completed      | summary de lo persistido, solo tras P1, P2, P4 y P6 (F12-03) |
| stage_skipped      | pending → skipped        | —                                            |
| stage_failed       | running → failed + error | —                                            |
| stage_cancelled    | running → cancelled      | —                                            |
| pipeline_cancelled | —                        | summary parcial; running → cancelled, completed_at (F9-05) |
| pipeline_completed | —                        | summary (D-F7-8); running → completed (si 7 etapas finales ok) |
| pipeline_failed    | —                        | summary parcial; queued|running → failed + error, completed_at (F12-03) |
| error no previsto  | running → failed + error | summary parcial; queued|running → failed + error, completed_at (F12-03) |
| reinicio (arranque)| running → failed|cancelled | queued|running → failed|cancelled, completed_at; después summary (F12-03) |

Una etapa no bloqueante (P7) puede quedar `failed` en una generación `completed` (D-33).
"""

import logging
from collections.abc import Sequence
from uuid import UUID

from ai_service.core.errors import InvalidStateTransition
from ai_service.core.time import utc_now
from ai_service.pipeline.cancellation import CancellationToken
from ai_service.pipeline.catalog import get_stage_definition
from ai_service.pipeline.context import PipelineContext
from ai_service.pipeline.events import (
    PipelineCancelled,
    PipelineCompleted,
    PipelineEvent,
    PipelineFailed,
    StageCancelled,
    StageCompleted,
    StageFailed,
    StageSkipped,
    StageStarted,
)
from ai_service.pipeline.orchestrator import INTERNAL_STAGE_ERROR_CODE, PipelineOrchestrator
from ai_service.pipeline.stages.base import StageBase
from ai_service.repositories.generations import GenerationsRepository
from ai_service.schemas.generations import (
    ACTIVE_GENERATION_STATUSES,
    GenerationStatus,
    StageKey,
    StageStatus,
)

logger = logging.getLogger(__name__)

INTERNAL_FAILURE_MESSAGE = "La generación falló por un error interno."
INTERNAL_STAGE_FAILURE_MESSAGE = "La etapa se interrumpió por un error interno."
INTERRUPTED_MESSAGE = "Ejecución interrumpida por reinicio del servicio."
INTERRUPTED_CODE = "INTERRUPTED"

_FINAL_STAGE_STATUSES = frozenset({StageStatus.COMPLETED, StageStatus.SKIPPED})

# Únicas etapas que persisten filas: solo al cerrarlas cambian los conteos de `summary` (F12-03).
_PERSISTING_STAGES = frozenset({StageKey.P1, StageKey.P2, StageKey.P4, StageKey.P6})


async def _publish_summary(
    repository: GenerationsRepository, generation_id: UUID, context: PipelineContext | None
) -> None:
    """D-F7-8: conteos desde el repositorio + unidades fallidas de `P6Output` (0 si P6 no lo produjo)."""
    p6_output = context.p6_output if context is not None else None
    failed_units = len(p6_output.failed_units) if p6_output is not None else 0
    summary = await repository.build_summary(generation_id, failed_units=failed_units)
    await repository.update_summary(generation_id, summary)


class RepositoryProgressReporter:
    """`ProgressReporter` que persiste cada evento a través del repositorio."""

    def __init__(
        self, repository: GenerationsRepository, generation_id: UUID, context: PipelineContext | None = None
    ) -> None:
        self._repository = repository
        self._generation_id = generation_id
        self._context = context

    async def report(self, event: PipelineEvent) -> None:
        repo = self._repository
        gid = self._generation_id
        match event:
            case StageStarted():
                await repo.update_stage(
                    gid, event.stage_key, expected=StageStatus.PENDING, status=StageStatus.RUNNING,
                    started_at=event.occurred_at,
                )
            case StageCompleted():
                await repo.update_stage(
                    gid, event.stage_key, expected=StageStatus.RUNNING, status=StageStatus.COMPLETED,
                    completed_at=event.occurred_at, warnings=event.warnings, llm_runs=event.llm_runs,
                    runtime_info=event.runtime_info,
                )
                if event.stage_key in _PERSISTING_STAGES:
                    await self._write_summary()
            case StageSkipped():
                await repo.update_stage(
                    gid, event.stage_key, expected=StageStatus.PENDING, status=StageStatus.SKIPPED,
                    completed_at=event.occurred_at,
                )
            case StageFailed():
                await repo.update_stage(
                    gid, event.stage_key, expected=StageStatus.RUNNING, status=StageStatus.FAILED,
                    completed_at=event.occurred_at, error_message=event.error_message,
                    error_code=event.error_code,
                )
            case StageCancelled():
                await repo.update_stage(
                    gid, event.stage_key, expected=StageStatus.RUNNING, status=StageStatus.CANCELLED,
                    completed_at=event.occurred_at, warnings=event.warnings, llm_runs=event.llm_runs,
                    runtime_info=event.runtime_info,
                )
            case PipelineCancelled():
                # Sin `_ensure_all_stages_final`: hay etapas `pending` a propósito.
                await self._write_summary()
                await repo.update_generation_status(
                    gid, expected={GenerationStatus.RUNNING}, status=GenerationStatus.CANCELLED,
                    completed_at=event.occurred_at,
                )
            case PipelineCompleted():
                await self._ensure_all_stages_final()
                await self._write_summary()
                await repo.update_generation_status(
                    gid, expected={GenerationStatus.RUNNING}, status=GenerationStatus.COMPLETED,
                    completed_at=event.occurred_at,
                )
            case PipelineFailed():
                await self._write_summary()
                await repo.update_generation_status(
                    gid, expected=ACTIVE_GENERATION_STATUSES, status=GenerationStatus.FAILED,
                    completed_at=event.occurred_at, error_message=event.error_message,
                )

    async def _write_summary(self) -> None:
        """Publica los conteos de lo persistido hasta ahora (F12-03).

        En los cierres se escribe antes del estado final para que nadie lo vea sin su summary.
        """
        await _publish_summary(self._repository, self._generation_id, self._context)

    async def _ensure_all_stages_final(self) -> None:
        """Una generación solo se completa si sus 7 etapas están `completed` o `skipped`.

        Excepción: una etapa no bloqueante (P7) también puede estar `failed`.
        """
        record = await self._repository.get_by_id(self._generation_id)
        if record is None:
            raise InvalidStateTransition(f"generation {self._generation_id} no existe")
        pending = [
            s.stage_key.value
            for s in record.stages
            if s.status not in _FINAL_STAGE_STATUSES
            and not (s.status == StageStatus.FAILED and not get_stage_definition(s.stage_key).blocking)
        ]
        if len(record.stages) != 7 or pending:
            raise InvalidStateTransition(f"generation {self._generation_id}: etapas no finales {pending}")


class PipelineRunService:
    """Adapta una generación persistida a una ejecución del orquestador."""

    def __init__(
        self,
        repository: GenerationsRepository,
        stages: Sequence[StageBase],
        *,
        stop_after: StageKey | None = None,
    ) -> None:
        self._repository = repository
        self._stages = stages
        self._stop_after = stop_after

    async def run(self, context: PipelineContext, token: CancellationToken | None = None) -> None:
        """Ejecuta el pipeline completo. Nunca propaga excepciones (corre en segundo plano)."""
        generation_id = context.generation_id
        try:
            await self._repository.update_generation_status(
                generation_id,
                expected={GenerationStatus.QUEUED},
                status=GenerationStatus.RUNNING,
                started_at=utc_now(),
            )
            logger.info("Pipeline iniciado generation_id=%s", generation_id)
            reporter = RepositoryProgressReporter(self._repository, generation_id, context)
            await PipelineOrchestrator(self._stages, reporter, stop_after=self._stop_after).run(context, token)
        except Exception:
            logger.exception("Error no previsto en el pipeline generation_id=%s", generation_id)
            await self._fail_safely(context)

    async def _fail_safely(self, context: PipelineContext) -> None:
        """Publica `summary` y marca `failed` la generación y su etapa `running`, si aún están activas."""
        generation_id = context.generation_id
        now = utc_now()
        try:
            record = await self._repository.get_by_id(generation_id)
            if record is None or record.status not in ACTIVE_GENERATION_STATUSES:
                return
            for stage in record.stages:
                if stage.status == StageStatus.RUNNING:
                    await self._repository.update_stage(
                        generation_id, stage.stage_key, expected=StageStatus.RUNNING, status=StageStatus.FAILED,
                        completed_at=now, error_message=INTERNAL_STAGE_FAILURE_MESSAGE,
                        error_code=INTERNAL_STAGE_ERROR_CODE,
                    )
            await _publish_summary(self._repository, generation_id, context)
            await self._repository.update_generation_status(
                generation_id, expected=ACTIVE_GENERATION_STATUSES, status=GenerationStatus.FAILED,
                completed_at=now, error_message=INTERNAL_FAILURE_MESSAGE,
            )
        except Exception:
            # Sin escritura confirmada; la recuperación de arranque la marcará como interrumpida.
            logger.exception("No se pudo registrar el fallo generation_id=%s", generation_id)


async def recover_interrupted_generations(repository: GenerationsRepository) -> list[UUID]:
    """Recuperación de arranque: asume un único proceso, así que ninguna ejecución activa sigue viva.

    Las que tenían la cancelación pedida se cierran como `cancelled`; el resto, como `failed`.
    Después se publica el `summary` de lo que alcanzaron a persistir (F12-03).
    """
    interrupted = await repository.mark_interrupted(
        message=INTERRUPTED_MESSAGE, code=INTERRUPTED_CODE, at=utc_now()
    )
    for generation_id in interrupted:
        logger.warning("Generación interrumpida por reinicio cerrada (cancelled si tenía cancelled_at, si no failed) generation_id=%s", generation_id)
        # El `P6Output` se perdió con el proceso: se conserva el conteo que P6 ya hubiera publicado.
        record = await repository.get_by_id(generation_id)
        published = record.summary if record is not None else None
        failed_units = published["test_cases_failed_units"] if published else 0
        summary = await repository.build_summary(generation_id, failed_units=failed_units)
        await repository.update_summary(generation_id, summary)
    return interrupted
