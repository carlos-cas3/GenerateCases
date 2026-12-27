"""Puerto de persistencia de resultados del pipeline — solo el contrato, sin infraestructura.

Cada método `persist_*` invoca una RPC transaccional e idempotente de `supabase/schema.sql`
(`persist_p1_user_stories`, `persist_p2_requirements`, `persist_p4_clusters`, `persist_p6_unit`). Los payloads
los construyen los contratos (`P1Output`, `P2Output`, `P4Output`, `P6UnitOutput` → `to_rpc_payload()`); el repositorio solo
los envía y traduce los errores SQL a excepciones de dominio (`PersistenceError` y subtipos).

`load_reusable_artifacts` es la única lectura (F12-02): devuelve lo que P1 y P2 persistieron en
una generación para copiarlo a otra.
"""

from dataclasses import dataclass
from typing import Any, Protocol
from uuid import UUID


@dataclass(frozen=True, slots=True)
class StoredUserStory:
    """Fila de `user_stories` tal como la dejaron P1 y P2, sin su `id` (la copia genera otro)."""

    code: str
    position: int | None
    original_text: str
    role: str | None
    objective: str | None  # columna `action` (D-02)
    benefit: str | None  # columna `goal` (D-02)
    validation_status: str
    classification: str | None
    classification_rationale: str | None
    clarification_items: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class StoredRequirement:
    """Fila de `functional_requirements` con los códigos de sus HU de origen, sin su `id`."""

    code: str
    description: str
    source_text: str | None
    user_story_codes: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class ReusableArtifacts:
    """Artefactos de P1 y P2 de una generación. HU por `position` (nulos al final) y `code`; RF por `code`."""

    user_stories: tuple[StoredUserStory, ...]
    requirements: tuple[StoredRequirement, ...]


def build_reusable_artifacts(
    stories: list[dict[str, Any]], requirements: list[dict[str, Any]], codes_by_requirement: dict[str, set[str]]
) -> ReusableArtifacts | None:
    """Convierte filas de las tablas en `ReusableArtifacts`; `None` si no hay ninguna.

    `codes_by_requirement`: código de RF → códigos de sus HU. La comparten el adaptador de
    Supabase y el fake para que orden y nulos se resuelvan igual.
    """
    if not stories and not requirements:
        return None
    ordered = sorted(stories, key=lambda row: (row.get("position") is None, row.get("position") or 0, row["code"]))
    return ReusableArtifacts(
        user_stories=tuple(
            StoredUserStory(
                code=row["code"],
                position=row.get("position"),
                original_text=row["original_text"],
                role=row.get("role"),
                objective=row.get("action"),
                benefit=row.get("goal"),
                validation_status=row["validation_status"],
                classification=row.get("classification"),
                classification_rationale=row.get("classification_rationale"),
                clarification_items=tuple(row.get("clarification_items") or ()),
            )
            for row in ordered
        ),
        requirements=tuple(
            StoredRequirement(
                code=row["code"],
                description=row["description"],
                source_text=row.get("source_text"),
                user_story_codes=tuple(sorted(codes_by_requirement.get(row["code"], ()))),
            )
            for row in sorted(requirements, key=lambda row: row["code"])
        ),
    )


class PipelineResultsRepository(Protocol):
    """Contrato de persistencia de resultados de etapa. Lo cumplen Supabase y el fake en memoria."""

    async def persist_p1_user_stories(self, generation_id: UUID, payload: list[dict[str, Any]]) -> None:
        """Inserta o actualiza (por `generation_id` + `code`) las HU de P1. Idempotente."""
        ...

    async def persist_p2_requirements(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        """Guarda clasificaciones, RF y vínculos HU↔RF de P2 en una transacción. Idempotente.

        Lanza `DuplicateEntryError` si una HU se clasifica dos veces (T-02) e
        `InvalidReferenceError` si se referencian HU inexistentes.
        """
        ...

    async def persist_p4_clusters(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        """Guarda clusters, asignaciones RF↔cluster y RF sin cluster en una transacción. Idempotente.

        Lanza `MissingIdentifierError` si un cluster no trae `id` e `InvalidReferenceError` si se
        referencian RF inexistentes en la generación.
        """
        ...

    async def persist_p6_unit(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        """Guarda los casos de una unidad de P6 (casos, pasos y vínculos RF–CP `pending`) en una
        transacción. Idempotente por (`generation_id`, `code`).

        Lanza `MissingIdentifierError` si un caso no trae `id` e `InvalidReferenceError` si se
        enlazan RF inexistentes en la generación.
        """
        ...

    async def load_reusable_artifacts(self, generation_id: UUID) -> ReusableArtifacts | None:
        """Lee HU, clasificaciones, RF y vínculos HU↔RF de una generación (F12-02). No escribe nada.

        Devuelve `None` si la generación no tiene filas (o ya no existe). La coherencia entre HU,
        clasificaciones y RF la valida quien consume. Lanza `PersistenceError` si falla la lectura.
        """
        ...
