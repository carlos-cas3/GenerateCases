"""Controlador HTTP de lectura de resultados de una generación (F12-01). Sin acceso a Supabase."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from ai_service.api.dependencies import get_results_service
from ai_service.schemas.common import ErrorResponse
from ai_service.schemas.results import (
    ClusterList,
    RelationStatus,
    RequirementList,
    ResultsBundle,
    TestCase,
    TestCaseList,
    TraceabilityList,
    UserStoryList,
)
from ai_service.services.results import ResultsService

router = APIRouter(prefix="/generations")

Service = Annotated[ResultsService, Depends(get_results_service)]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]

_ERRORS: dict[int | str, dict] = {
    400: {"model": ErrorResponse, "description": "Parámetros inválidos."},
    500: {"model": ErrorResponse, "description": "Error interno inesperado."},
}
_NOT_FOUND: dict[int | str, dict] = {404: {"model": ErrorResponse, "description": "No existe la generación."}}


@router.get(
    "/{generation_id}/user-stories",
    response_model=UserStoryList,
    operation_id="listUserStories",
    tags=["Results"],
    responses={**_ERRORS, **_NOT_FOUND},
)
async def list_user_stories(
    generation_id: UUID, service: Service, limit: Limit = 20, offset: Offset = 0
) -> UserStoryList:
    """HU de la generación por `position` (nulos al final), con sus `requirement_ids`."""
    return await service.list_user_stories(generation_id, limit=limit, offset=offset)


@router.get(
    "/{generation_id}/requirements",
    response_model=RequirementList,
    operation_id="listRequirements",
    tags=["Results"],
    responses={**_ERRORS, **_NOT_FOUND},
)
async def list_requirements(
    generation_id: UUID, service: Service, limit: Limit = 20, offset: Offset = 0
) -> RequirementList:
    """RF de la generación por `code`, con sus `user_story_ids`."""
    return await service.list_requirements(generation_id, limit=limit, offset=offset)


@router.get(
    "/{generation_id}/clusters",
    response_model=ClusterList,
    operation_id="listClusters",
    tags=["Results"],
    responses={**_ERRORS, **_NOT_FOUND},
)
async def list_clusters(generation_id: UUID, service: Service) -> ClusterList:
    """Clústeres con sus RF y los RF sin clúster. Vacíos si no hubo clustering."""
    return await service.list_clusters(generation_id)


@router.get(
    "/{generation_id}/test-cases",
    response_model=TestCaseList,
    operation_id="listTestCases",
    tags=["Results"],
    responses={**_ERRORS, **_NOT_FOUND},
)
async def list_test_cases(
    generation_id: UUID,
    service: Service,
    limit: Limit = 20,
    offset: Offset = 0,
    requirement_id: Annotated[UUID | None, Query()] = None,
) -> TestCaseList:
    """CP de la generación (resumen) por `code`; `requirement_id` filtra por relación en cualquier estado."""
    return await service.list_test_cases(generation_id, limit=limit, offset=offset, requirement_id=requirement_id)


@router.get(
    "/{generation_id}/test-cases/{test_case_id}",
    response_model=TestCase,
    operation_id="getTestCase",
    tags=["Results"],
    responses={
        **_ERRORS,
        404: {"model": ErrorResponse, "description": "No existe la generación o el caso no pertenece a ella."},
    },
)
async def get_test_case(generation_id: UUID, test_case_id: UUID, service: Service) -> TestCase:
    """CP completo con pasos ordenados y requisitos relacionados (estado, método y notas)."""
    return await service.get_test_case(generation_id, test_case_id)


@router.get(
    "/{generation_id}/traceability",
    response_model=TraceabilityList,
    operation_id="getTraceability",
    tags=["Traceability"],
    responses={**_ERRORS, **_NOT_FOUND},
)
async def get_traceability(
    generation_id: UUID,
    service: Service,
    limit: Limit = 20,
    offset: Offset = 0,
    covered: Annotated[bool | None, Query()] = None,
    relation_status: Annotated[RelationStatus | None, Query()] = None,
) -> TraceabilityList:
    """Una fila por RF con HU y CP; `covered` solo con alguna relación `validated`."""
    return await service.get_traceability(
        generation_id, limit=limit, offset=offset, covered=covered, relation_status=relation_status
    )


@router.get(
    "/{generation_id}/results-bundle",
    response_model=ResultsBundle,
    operation_id="getResultsBundle",
    tags=["Results"],
    responses={**_ERRORS, **_NOT_FOUND},
)
async def get_results_bundle(generation_id: UUID, service: Service) -> ResultsBundle:
    """HU, RF, CP completos y clústeres en una sola respuesta sin paginar, para exportar."""
    return await service.get_results_bundle(generation_id)
