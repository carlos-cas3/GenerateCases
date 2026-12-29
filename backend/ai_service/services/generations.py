"""Casos de uso de generaciones: crear, consultar, listar, cancelar y eliminar."""

import logging
from collections.abc import Awaitable, Callable
from typing import Any, Protocol
from uuid import UUID

from ai_service.core.errors import (
    DocumentNotFound,
    GenerationNotActive,
    GenerationNotFound,
    ReuseSourceInvalid,
    ReuseSourceNotFound,
)
from ai_service.core.time import utc_now
from ai_service.pipeline.cancellation import CancellationToken
from ai_service.pipeline.catalog import get_stage_definition
from ai_service.pipeline.context import PipelineConfiguration, PipelineContext
from ai_service.repositories.documents import DocumentsRepository
from ai_service.repositories.generations import GenerationsRepository
from ai_service.schemas.generations import (
    ACTIVE_GENERATION_STATUSES,
    CreateGenerationRequest,
    Generation,
    GenerationConfiguration,
    GenerationList,
    GenerationStage,
    GenerationStatus,
    GenerationSummary,
    Pagination,
    StageKey,
    StageStatus,
)
from ai_service.schemas.records import DocumentRecord, GenerationRecord
from ai_service.services.pipeline_runs import PipelineRunService

logger = logging.getLogger(__name__)


class TaskScheduler(Protocol):
    """Programa trabajo en segundo plano. `fastapi.BackgroundTasks` cumple este contrato."""

    def add_task(self, func: Callable[..., Awaitable[None]], *args: Any, **kwargs: Any) -> None: ...


def to_generation(record: GenerationRecord) -> Generation:
    """Construye la respuesta pública.

    `summary` trae los conteos de lo persistido hasta el momento, en cualquier estado; es `null`
    solo si aún no cerró ninguna etapa que persiste ni la generación (D-F7-8, F12-03).
    """
    stages = []
    for stage in record.stages:
        definition = get_stage_definition(stage.stage_key)
        stages.append(
            GenerationStage(
                key=stage.stage_key,
                name=definition.name,
                status=stage.status,
                error_message=stage.error_message,
                error_code=stage.error_code,
                warnings=stage.warnings,
                llm_runs=stage.llm_runs,
                runtime_info=stage.runtime_info,
                started_at=stage.started_at,
                completed_at=stage.completed_at,
                order=stage.stage_order,
            )
        )
    return Generation(
        id=record.id,
        document_id=record.document_id,
        document_name=record.document_name,
        status=record.status,
        configuration=GenerationConfiguration(
            semantic_clustering_enabled=record.clustering_enabled,
            method_type=record.method_type,
        ),
        stages=stages,
        summary=GenerationSummary.model_validate(record.summary) if record.summary is not None else None,
        error_message=record.error_message,
        created_at=record.created_at,
        started_at=record.started_at,
        completed_at=record.completed_at,
        cancelled_at=record.cancelled_at,
    )


class GenerationsService:
    """Coordina documentos, generaciones y la ejecución del pipeline."""

    def __init__(
        self,
        generations: GenerationsRepository,
        documents: DocumentsRepository,
        pipeline_runs: PipelineRunService,
        default_method_type: str,
    ) -> None:
        self._generations = generations
        self._documents = documents
        self._pipeline_runs = pipeline_runs
        self._default_method_type = default_method_type

    async def create(self, request: CreateGenerationRequest, scheduler: TaskScheduler) -> Generation:
        """Valida el documento (y la generación origen, si se reutiliza), crea la generación con sus
        etapas y programa el pipeline."""
        document = await self._documents.get_by_id(request.document_id)
        if document is None:
            raise DocumentNotFound()
        reuse_id = request.reuse_from_generation_id
        if reuse_id is not None:
            await self._check_reuse_source(reuse_id, document)

        requested = request.configuration
        configuration = PipelineConfiguration(
            clustering_enabled=requested.semantic_clustering_enabled,
            method_type=requested.method_type if requested.method_type is not None else self._default_method_type,
        )
        config_snapshot = {
            "semantic_clustering_enabled": configuration.clustering_enabled,
            "method_type": configuration.method_type,
        }
        generation_id = await self._generations.create(
            document_id=request.document_id,
            clustering_enabled=configuration.clustering_enabled,
            method_type=configuration.method_type,
            config_snapshot=config_snapshot,
        )
        record = await self._generations.get_by_id(generation_id)
        if record is None:
            raise RuntimeError(f"La generación {generation_id} no se pudo leer tras crearse")

        context = PipelineContext(
            generation_id=generation_id,
            document_id=request.document_id,
            configuration=configuration,
            reuse_from_generation_id=reuse_id,
        )
        token = CancellationToken(lambda: self._generations.get_cancelled_at(generation_id))
        scheduler.add_task(self._pipeline_runs.run, context, token)
        if reuse_id is None:
            logger.info("Generación creada y programada generation_id=%s", generation_id)
        else:
            logger.info(
                "Generación creada y programada generation_id=%s reuse_from_generation_id=%s", generation_id, reuse_id
            )
        return to_generation(record)

    async def _check_reuse_source(self, source_id: UUID, target: DocumentRecord) -> None:
        """Exige que la generación origen sea del mismo contenido y tenga P1/P2 completas con RF (F12-02).

        La identidad es `documents.checksum`, no el nombre ni la fila. No se exige que la origen haya
        terminado ni que su configuración sea la opuesta (D-5): con P1 y P2 `completed`, sus filas ya
        no cambian.
        """
        source = await self._generations.get_by_id(source_id)
        if source is None:
            raise ReuseSourceNotFound()
        source_document = await self._documents.get_by_id(source.document_id)
        if source_document is None or source_document.checksum != target.checksum:
            raise ReuseSourceInvalid(details={"reason": "document_mismatch"})
        stages = {stage.stage_key: stage for stage in source.stages}
        for key in (StageKey.P1, StageKey.P2):
            if key not in stages or stages[key].status != StageStatus.COMPLETED:
                raise ReuseSourceInvalid(details={"reason": f"{key.value}_not_completed"})
        count = (stages[StageKey.P2].runtime_info or {}).get("requirements_count")
        if type(count) is not int or count <= 0:
            raise ReuseSourceInvalid(details={"reason": "no_requirements"})

    async def get(self, generation_id: UUID) -> Generation:
        """Devuelve el estado persistido de una generación."""
        record = await self._generations.get_by_id(generation_id)
        if record is None:
            raise GenerationNotFound()
        return to_generation(record)

    async def list(
        self,
        *,
        limit: int,
        offset: int,
        document_id: UUID | None = None,
        status: GenerationStatus | None = None,
    ) -> GenerationList:
        """Lista generaciones paginadas, de la más reciente a la más antigua."""
        records, total = await self._generations.list_generations(
            document_id=document_id, status=status, limit=limit, offset=offset
        )
        return GenerationList(
            items=[to_generation(record) for record in records],
            pagination=Pagination(limit=limit, offset=offset, total=total),
        )

    async def cancel(self, generation_id: UUID) -> Generation:
        """Registra la intención de cancelar (F9-05). El estado lo cambia solo el pipeline (D-1)."""
        requested = await self._generations.request_cancel(generation_id, at=utc_now())
        record = await self._generations.get_by_id(generation_id)
        if record is None:
            raise GenerationNotFound()
        # Si esta llamada escribió la marca, el pipeline pudo cerrar antes de la relectura: sigue siendo 202.
        if not requested and record.status not in ACTIVE_GENERATION_STATUSES:
            raise GenerationNotActive()
        logger.info("cancelacion_solicitada generation_id=%s status=%s", generation_id, record.status.value)
        return to_generation(record)

    async def delete(self, generation_id: UUID) -> None:
        """Elimina una generación final y sus datos dependientes."""
        await self._generations.delete(generation_id)
        logger.info("Generación eliminada generation_id=%s", generation_id)
