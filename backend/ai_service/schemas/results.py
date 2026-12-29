"""Esquemas HTTP de lectura de resultados (F12-01). Espejo de `docs/openapi.yaml` (§1.3 del issue)."""

from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from ai_service.schemas.generations import Pagination


class RelationStatus(StrEnum):
    """Estado de una relación RF–CP. Propio de la capa HTTP (no reutiliza el enum del pipeline)."""

    PENDING = "pending"
    VALIDATED = "validated"
    REJECTED = "rejected"


# ---------- Historias y requisitos ----------
class UserStory(BaseModel):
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


class UserStoryList(BaseModel):
    items: list[UserStory]
    pagination: Pagination


class Requirement(BaseModel):
    id: UUID
    code: str
    description: str
    source_text: str | None = None
    user_story_ids: list[UUID] = Field(default_factory=list)


class RequirementList(BaseModel):
    items: list[Requirement]
    pagination: Pagination


# ---------- Clusters ----------
class ClusterRequirement(BaseModel):
    requirement_id: UUID
    code: str
    description: str
    similarity_to_centroid: float | None = None


class Cluster(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    cluster_label: int | None = None
    requirements: list[ClusterRequirement]


class ClusterList(BaseModel):
    items: list[Cluster]
    unassigned_requirement_ids: list[UUID]


# ---------- Casos de prueba ----------
class TestStep(BaseModel):
    __test__ = False  # no es una clase de pytest

    id: UUID
    step_number: int = Field(ge=1)
    action: str
    expected_result: str | None = None


class TestCaseSummary(BaseModel):
    __test__ = False

    id: UUID
    code: str
    title: str
    objective: str | None = None
    expected_result: str | None = None
    steps_count: int = Field(ge=0)
    requirement_ids: list[UUID] = Field(default_factory=list)
    created_at: datetime


class TestCaseRequirementLink(BaseModel):
    __test__ = False

    requirement_id: UUID
    requirement_code: str
    relation_status: RelationStatus
    validation_method: str | None = None
    validation_notes: str | None = None


class TestCase(TestCaseSummary):
    __test__ = False

    preconditions: list[str] = Field(default_factory=list)
    test_data: dict[str, Any] | None = None
    steps: list[TestStep]
    requirements: list[TestCaseRequirementLink]


class TestCaseList(BaseModel):
    __test__ = False

    items: list[TestCaseSummary]
    pagination: Pagination


# ---------- Exportación (d-13) ----------
class ResultsBundle(BaseModel):
    """Todos los resultados de una generación en una respuesta, sin paginar."""

    generation_id: UUID
    user_stories: list[UserStory]
    requirements: list[Requirement]
    test_cases: list[TestCase]
    clusters: ClusterList


# ---------- Trazabilidad ----------
class TraceabilityRequirement(BaseModel):
    id: UUID
    code: str
    description: str


class TraceabilityUserStory(BaseModel):
    id: UUID
    code: str | None


class TraceabilityTestCase(BaseModel):
    id: UUID
    code: str
    title: str
    relation_status: RelationStatus
    validation_method: str | None = None
    validation_notes: str | None = None


class TraceabilityItem(BaseModel):
    requirement: TraceabilityRequirement
    user_stories: list[TraceabilityUserStory]
    test_cases: list[TraceabilityTestCase]
    covered: bool


class TraceabilityList(BaseModel):
    items: list[TraceabilityItem]
    pagination: Pagination
