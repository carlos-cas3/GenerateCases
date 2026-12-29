"""Servicio de lectura de resultados de una generación (F12-01). Solo lectura."""

from uuid import UUID

from ai_service.core.errors import GenerationNotFound, TestCaseNotFound
from ai_service.repositories.generations import GenerationsRepository
from ai_service.repositories.results import ResultsRepository
from ai_service.schemas.generations import Pagination
from ai_service.schemas.results import (
    ClusterList,
    RelationStatus,
    RequirementList,
    ResultsBundle,
    TestCase,
    TestCaseList,
    TraceabilityItem,
    TraceabilityList,
    TraceabilityRequirement,
    UserStoryList,
)


class ResultsService:
    """Compone las respuestas de los GET de resultados.

    Cada método comprueba antes que la generación existe (`GenerationNotFound`, D-5), salvo
    `get_results_bundle`, que lo sabe por su única lectura. Una generación existente sin filas
    devuelve listas vacías (resultados parciales, D-2).
    """

    def __init__(self, generations: GenerationsRepository, results: ResultsRepository) -> None:
        self._generations = generations
        self._results = results

    async def _ensure_generation(self, generation_id: UUID) -> None:
        if await self._generations.get_by_id(generation_id) is None:
            raise GenerationNotFound()

    async def list_user_stories(self, generation_id: UUID, *, limit: int, offset: int) -> UserStoryList:
        await self._ensure_generation(generation_id)
        rows, total = await self._results.list_user_stories(generation_id, limit=limit, offset=offset)
        return UserStoryList.model_validate(
            {"items": [row.model_dump() for row in rows],
             "pagination": Pagination(limit=limit, offset=offset, total=total)}
        )

    async def list_requirements(self, generation_id: UUID, *, limit: int, offset: int) -> RequirementList:
        await self._ensure_generation(generation_id)
        rows, total = await self._results.list_requirements(generation_id, limit=limit, offset=offset)
        return RequirementList.model_validate(
            {"items": [row.model_dump() for row in rows],
             "pagination": Pagination(limit=limit, offset=offset, total=total)}
        )

    async def list_clusters(self, generation_id: UUID) -> ClusterList:
        await self._ensure_generation(generation_id)
        clusters, unassigned = await self._results.list_clusters(generation_id)
        return ClusterList.model_validate(
            {"items": [cluster.model_dump() for cluster in clusters], "unassigned_requirement_ids": unassigned}
        )

    async def list_test_cases(
        self, generation_id: UUID, *, limit: int, offset: int, requirement_id: UUID | None = None
    ) -> TestCaseList:
        await self._ensure_generation(generation_id)
        rows, total = await self._results.list_test_cases(
            generation_id, limit=limit, offset=offset, requirement_id=requirement_id
        )
        return TestCaseList.model_validate(
            {"items": [row.model_dump() for row in rows],
             "pagination": Pagination(limit=limit, offset=offset, total=total)}
        )

    async def get_test_case(self, generation_id: UUID, test_case_id: UUID) -> TestCase:
        await self._ensure_generation(generation_id)
        row = await self._results.get_test_case(generation_id, test_case_id)
        if row is None:
            raise TestCaseNotFound()
        return TestCase.model_validate(row.model_dump())

    async def get_traceability(
        self,
        generation_id: UUID,
        *,
        limit: int,
        offset: int,
        covered: bool | None = None,
        relation_status: RelationStatus | None = None,
    ) -> TraceabilityList:
        await self._ensure_generation(generation_id)
        rows, total = await self._results.list_traceability(
            generation_id,
            limit=limit,
            offset=offset,
            covered=covered,
            relation_status=relation_status.value if relation_status is not None else None,
        )
        items = [
            TraceabilityItem.model_validate(
                {
                    "requirement": TraceabilityRequirement(id=row.requirement_id, code=row.code,
                                                           description=row.description),
                    "user_stories": [story.model_dump() for story in row.user_stories],
                    "test_cases": [case.model_dump() for case in row.test_cases],
                    "covered": row.covered,
                }
            )
            for row in rows
        ]
        return TraceabilityList(items=items, pagination=Pagination(limit=limit, offset=offset, total=total))

    async def get_results_bundle(self, generation_id: UUID) -> ResultsBundle:
        """Paquete completo para exportar (d-13), con una sola llamada al repositorio."""
        bundle = await self._results.export_generation_results(generation_id)
        if bundle is None:
            raise GenerationNotFound()
        return ResultsBundle.model_validate({"generation_id": generation_id, **bundle})
