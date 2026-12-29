"""Puerto de LECTURA de resultados de una generación (F12-01) — contrato, sin infraestructura.

Separado de `PipelineResultsRepository` (escritura por RPC, D-5). Lo cumplen
`SupabaseResultsRepository` y el fake `InMemoryResultsRepository`. Los records son
filas ya compuestas (con sus vínculos); el servicio las traduce a los esquemas HTTP.

Orden estable (D-3): HU por `position` (nulos al final) y `code`; RF, CP y filas de
trazabilidad por `code`. Los listados devuelven `(página, total)`, con `total` = total filtrado.
"""

from collections.abc import Sequence
from datetime import datetime
from typing import Any, Protocol
from uuid import UUID

from pydantic import BaseModel, Field

VALIDATED = "validated"


class UserStoryRow(BaseModel):
    id: UUID
    code: str | None
    original_text: str
    role: str | None = None
    action: str | None = None
    goal: str | None = None
    validation_status: str | None = None
    classification: str | None = None
    classification_rationale: str | None = None
    clarification_items: list[str] = Field(default_factory=list)
    position: int | None = None
    requirement_ids: list[UUID] = Field(default_factory=list)


class RequirementRow(BaseModel):
    id: UUID
    code: str
    description: str
    source_text: str | None = None
    user_story_ids: list[UUID] = Field(default_factory=list)


class ClusterMemberRow(BaseModel):
    requirement_id: UUID
    code: str
    description: str
    similarity_to_centroid: float | None = None


class ClusterRow(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    cluster_label: int | None = None
    requirements: list[ClusterMemberRow] = Field(default_factory=list)


class TestStepRow(BaseModel):
    __test__ = False  # no es una clase de pytest

    id: UUID
    step_number: int
    action: str
    expected_result: str | None = None


class TestCaseLinkRow(BaseModel):
    __test__ = False

    requirement_id: UUID
    requirement_code: str
    relation_status: str
    validation_method: str | None = None
    validation_notes: str | None = None


class TestCaseSummaryRow(BaseModel):
    __test__ = False

    id: UUID
    code: str
    title: str
    objective: str | None = None
    expected_result: str | None = None
    steps_count: int = 0
    requirement_ids: list[UUID] = Field(default_factory=list)
    created_at: datetime


class TestCaseRow(TestCaseSummaryRow):
    __test__ = False

    preconditions: list[str] = Field(default_factory=list)
    test_data: dict[str, Any] | None = None
    steps: list[TestStepRow] = Field(default_factory=list)
    requirements: list[TestCaseLinkRow] = Field(default_factory=list)


class TraceStoryRow(BaseModel):
    id: UUID
    code: str | None


class TraceCaseRow(BaseModel):
    id: UUID
    code: str
    title: str
    relation_status: str
    validation_method: str | None = None
    validation_notes: str | None = None


class TraceabilityRow(BaseModel):
    requirement_id: UUID
    code: str
    description: str
    user_stories: list[TraceStoryRow] = Field(default_factory=list)
    test_cases: list[TraceCaseRow] = Field(default_factory=list)

    @property
    def covered(self) -> bool:
        """`true` solo con al menos una relación `validated` (`pending`/`rejected` no cubren)."""
        return any(case.relation_status == VALIDATED for case in self.test_cases)


def select_traceability_page(
    rows: Sequence[TraceabilityRow],
    *,
    limit: int,
    offset: int,
    covered: bool | None = None,
    relation_status: str | None = None,
) -> tuple[list[TraceabilityRow], int]:
    """Filtra (AND), ordena por `code` y pagina las filas de trazabilidad (D-4).

    Compartido por el adaptador Supabase y el fake para que ambos tengan la misma semántica.
    """
    matches = [
        row
        for row in rows
        if (covered is None or row.covered == covered)
        and (relation_status is None or any(case.relation_status == relation_status for case in row.test_cases))
    ]
    matches.sort(key=lambda row: (row.code, str(row.requirement_id)))
    return matches[offset : offset + limit], len(matches)


class ResultsRepository(Protocol):
    """Contrato de lectura de los artefactos persistidos de una generación."""

    async def list_user_stories(
        self, generation_id: UUID, *, limit: int, offset: int
    ) -> tuple[list[UserStoryRow], int]:
        """HU por `position` (nulos al final) y `code`, con sus `requirement_ids`."""
        ...

    async def list_requirements(
        self, generation_id: UUID, *, limit: int, offset: int
    ) -> tuple[list[RequirementRow], int]:
        """RF por `code`, con sus `user_story_ids`."""
        ...

    async def list_clusters(self, generation_id: UUID) -> tuple[list[ClusterRow], list[UUID]]:
        """Clústeres con sus RF y la lista de RF sin clúster. Sin paginar (contrato)."""
        ...

    async def list_test_cases(
        self,
        generation_id: UUID,
        *,
        limit: int,
        offset: int,
        requirement_id: UUID | None = None,
    ) -> tuple[list[TestCaseSummaryRow], int]:
        """CP por `code`, con `steps_count` y `requirement_ids` (cualquier estado de relación)."""
        ...

    async def get_test_case(self, generation_id: UUID, test_case_id: UUID) -> TestCaseRow | None:
        """CP completo (pasos por `step_number`, vínculos con estado) o `None` si no es de la generación."""
        ...

    async def list_traceability(
        self,
        generation_id: UUID,
        *,
        limit: int,
        offset: int,
        covered: bool | None = None,
        relation_status: str | None = None,
    ) -> tuple[list[TraceabilityRow], int]:
        """Una fila por RF (por `code`) con sus HU y CP; filtros combinados con AND."""
        ...

    async def export_generation_results(self, generation_id: UUID) -> dict[str, Any] | None:
        """Paquete completo sin paginar (d-13), o `None` si la generación no existe.

        Claves: `user_stories`, `requirements`, `test_cases` (completos) y `clusters`
        (`items`, `unassigned_requirement_ids`), con los campos y el orden de los demás métodos.
        """
        ...
