"""Adaptador Supabase para la persistencia de resultados del pipeline (RPC `persist_pN_*`).

`load_reusable_artifacts` (F12-02) lee por PostgREST, paginando: una consulta sin `range` se corta
en ~1000 filas sin avisar.
"""

import asyncio
import logging
from collections import defaultdict
from typing import Any
from uuid import UUID

from postgrest.exceptions import APIError
from postgrest.types import CountMethod
from supabase import Client

from ai_service.core.errors import (
    DuplicateEntryError,
    InvalidReferenceError,
    MissingIdentifierError,
    PersistenceError,
)
from ai_service.repositories.pipeline_results import ReusableArtifacts, build_reusable_artifacts

logger = logging.getLogger(__name__)

# errcode SQL → excepción de dominio. El resto se reporta como `PersistenceError` genérico.
_ERRORS_BY_SQLSTATE: dict[str, type[PersistenceError]] = {
    "23503": InvalidReferenceError,  # FK / HU o RF inexistente
    "23502": MissingIdentifierError,  # NOT NULL / id faltante
    "23505": DuplicateEntryError,  # unique / HU duplicada en el payload (T-02)
}

_PAGE_SIZE = 1000
_STORY_COLUMNS = (
    "id,code,position,original_text,role,action,goal,validation_status,"
    "classification,classification_rationale,clarification_items"
)


class SupabasePipelineResultsRepository:
    """Implementación de `PipelineResultsRepository` sobre las RPC de Supabase.

    El cliente síncrono de supabase-py se ejecuta en un hilo para no bloquear el event loop.
    """

    def __init__(self, client: Client) -> None:
        self._client = client

    async def persist_p1_user_stories(self, generation_id: UUID, payload: list[dict[str, Any]]) -> None:
        await self._call("persist_p1_user_stories", generation_id, payload)

    async def persist_p2_requirements(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        await self._call("persist_p2_requirements", generation_id, payload)

    async def persist_p4_clusters(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        await self._call("persist_p4_clusters", generation_id, payload)

    async def persist_p6_unit(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        await self._call("persist_p6_unit", generation_id, payload)

    async def load_reusable_artifacts(self, generation_id: UUID) -> ReusableArtifacts | None:
        stories = await self._read_all("user_stories", _STORY_COLUMNS, generation_id, order=("id",))
        requirements = await self._read_all(
            "functional_requirements", "id,code,description,source_text", generation_id, order=("id",)
        )
        links = await self._read_all(
            "user_story_requirements", "user_story_id,requirement_id", generation_id,
            order=("requirement_id", "user_story_id"),
        )
        story_codes = {row["id"]: row["code"] for row in stories}
        requirement_codes = {row["id"]: row["code"] for row in requirements}
        codes_by_requirement: dict[str, set[str]] = defaultdict(set)
        for link in links:
            story = story_codes.get(link["user_story_id"])
            requirement = requirement_codes.get(link["requirement_id"])
            if story is None or requirement is None:
                # La FK lo impide en reposo: las filas cambiaron entre lecturas. No se copia a medias.
                raise PersistenceError(details={"table": "user_story_requirements", "reason": "dangling_link"})
            codes_by_requirement[requirement].add(story)
        return build_reusable_artifacts(stories, requirements, codes_by_requirement)

    async def _read_all(
        self, table: str, columns: str, generation_id: UUID, *, order: tuple[str, ...]
    ) -> list[dict[str, Any]]:
        """Todas las filas de la generación, por páginas hasta el conteo exacto que informa PostgREST."""
        rows: list[dict[str, Any]] = []

        def fetch(offset: int) -> Any:
            query = self._client.table(table).select(columns, count=CountMethod.exact)
            query = query.eq("generation_id", str(generation_id))
            for column in order:  # orden total: sin él las páginas podrían repetir u omitir filas
                query = query.order(column)
            return query.range(offset, offset + _PAGE_SIZE - 1).execute()

        try:
            while True:
                response = await asyncio.to_thread(fetch, len(rows))
                page = list(response.data or [])
                rows.extend(page)
                if not page or len(rows) >= (response.count or 0):
                    return rows
        except APIError as exc:
            logger.warning(
                "Lectura rechazada table=%s generation_id=%s code=%s message=%s",
                table, generation_id, exc.code, exc.message,
            )
            raise PersistenceError(details={"table": table, "sql_code": exc.code, "sql_message": exc.message}) from exc

    async def _call(self, rpc_name: str, generation_id: UUID, payload: Any) -> None:
        params = {"p_generation_id": str(generation_id), "p_payload": payload}
        try:
            await asyncio.to_thread(lambda: self._client.rpc(rpc_name, params).execute())
        except APIError as exc:
            logger.warning(
                "RPC rechazada rpc=%s generation_id=%s code=%s message=%s",
                rpc_name, generation_id, exc.code, exc.message,
            )
            error_cls = _ERRORS_BY_SQLSTATE.get(exc.code or "", PersistenceError)
            # El mensaje de la BD puede incluir códigos HU-xxx (útiles), nunca texto del documento.
            raise error_cls(details={"rpc": rpc_name, "sql_code": exc.code, "sql_message": exc.message}) from exc
