"""Adaptador Supabase del puerto de lectura `ResultsRepository` (F12-01).

Solo lectura por PostgREST; la exportación completa (d-13) usa una única RPC de lectura,
`export_generation_results`. En el resto, número fijo de consultas por petición: listas
paginadas = 1 página con conteo exacto + consultas de vínculos filtradas por los ids de la
página. `traceability` lee los RF y vínculos de la generación y filtra/ordena/pagina en
memoria (D-4); PostgREST corta en ~1000 filas por consulta (riesgo §8 del issue).
"""

import asyncio
from collections import defaultdict
from collections.abc import Callable, Iterable
from typing import Any, TypeVar
from uuid import UUID

from postgrest.exceptions import APIError
from postgrest.types import CountMethod
from supabase import Client

from ai_service.repositories.results import (
    ClusterMemberRow,
    ClusterRow,
    RequirementRow,
    TestCaseLinkRow,
    TestCaseRow,
    TestCaseSummaryRow,
    TestStepRow,
    TraceabilityRow,
    TraceCaseRow,
    TraceStoryRow,
    UserStoryRow,
    select_traceability_page,
)

T = TypeVar("T")

_RANGE_NOT_SATISFIABLE = "PGRST103"
_USER_STORY_COLUMNS = (
    "id,code,original_text,role,action,goal,validation_status,classification,"
    "classification_rationale,clarification_items,position"
)
_TEST_CASE_SUMMARY_COLUMNS = "id,code,title,objective,expected_result,created_at"


class SupabaseResultsRepository:
    """Implementación de `ResultsRepository` sobre Supabase (cliente síncrono en un hilo)."""

    def __init__(self, client: Client) -> None:
        self._client = client

    @staticmethod
    async def _run(fn: Callable[[], T]) -> T:
        return await asyncio.to_thread(fn)

    def _table(self, name: str, columns: str, generation_id: UUID, **select_kwargs: Any) -> Any:
        return self._client.table(name).select(columns, **select_kwargs).eq("generation_id", str(generation_id))

    async def _rows(self, query: Callable[[], Any]) -> list[dict[str, Any]]:
        response = await self._run(lambda: query().execute())
        return list(response.data or [])

    async def _page(self, build: Callable[[str, bool], Any], columns: str, *, limit: int, offset: int) -> tuple[list[dict[str, Any]], int]:
        """Página con conteo exacto; offset más allá del total (416) → página vacía con su total."""
        try:
            response = await self._run(lambda: build(columns, False).range(offset, offset + limit - 1).execute())
        except APIError as exc:
            if exc.code != _RANGE_NOT_SATISFIABLE:
                raise
            count_response = await self._run(lambda: build("id", True).execute())
            return [], count_response.count or 0
        return list(response.data or []), response.count or 0

    @staticmethod
    def _ids(values: Iterable[Any]) -> list[str]:
        return [str(value) for value in values]

    # ---------- HU ----------
    async def list_user_stories(
        self, generation_id: UUID, *, limit: int, offset: int
    ) -> tuple[list[UserStoryRow], int]:
        def build(columns: str, head: bool) -> Any:
            return (
                self._table("user_stories", columns, generation_id, count=CountMethod.exact, head=head)
                .order("position", nullsfirst=False)
                .order("code")
                .order("id")
            )

        rows, total = await self._page(build, _USER_STORY_COLUMNS, limit=limit, offset=offset)
        if not rows:
            return [], total
        ids = self._ids(row["id"] for row in rows)
        links = await self._rows(
            lambda: self._table("user_story_requirements", "user_story_id,requirement_id", generation_id).in_(
                "user_story_id", ids
            )
        )
        by_story: dict[str, list[str]] = defaultdict(list)
        for link in links:
            by_story[str(link["user_story_id"])].append(link["requirement_id"])
        return [
            UserStoryRow.model_validate(
                {**row, "clarification_items": row.get("clarification_items") or [],
                 "requirement_ids": by_story.get(str(row["id"]), [])}
            )
            for row in rows
        ], total

    # ---------- RF ----------
    async def list_requirements(
        self, generation_id: UUID, *, limit: int, offset: int
    ) -> tuple[list[RequirementRow], int]:
        def build(columns: str, head: bool) -> Any:
            return (
                self._table("functional_requirements", columns, generation_id, count=CountMethod.exact, head=head)
                .order("code")
                .order("id")
            )

        rows, total = await self._page(build, "id,code,description,source_text", limit=limit, offset=offset)
        if not rows:
            return [], total
        ids = self._ids(row["id"] for row in rows)
        links = await self._rows(
            lambda: self._table("user_story_requirements", "user_story_id,requirement_id", generation_id).in_(
                "requirement_id", ids
            )
        )
        by_requirement: dict[str, list[str]] = defaultdict(list)
        for link in links:
            by_requirement[str(link["requirement_id"])].append(link["user_story_id"])
        return [
            RequirementRow.model_validate({**row, "user_story_ids": by_requirement.get(str(row["id"]), [])})
            for row in rows
        ], total

    # ---------- Clústeres ----------
    async def list_clusters(self, generation_id: UUID) -> tuple[list[ClusterRow], list[UUID]]:
        clusters = await self._rows(
            lambda: self._table("clusters", "id,name,description,cluster_label", generation_id)
            .order("cluster_label", nullsfirst=False)
            .order("name")
            .order("id")
        )
        members = await self._rows(
            lambda: self._table(
                "cluster_requirements", "cluster_id,requirement_id,similarity_to_centroid", generation_id
            )
        )
        unassigned = await self._rows(lambda: self._table("unassigned_requirements", "requirement_id", generation_id))
        requirement_ids = sorted({str(member["requirement_id"]) for member in members})
        requirements: dict[str, dict[str, Any]] = {}
        if requirement_ids:
            rows = await self._rows(
                lambda: self._table("functional_requirements", "id,code,description", generation_id).in_(
                    "id", requirement_ids
                )
            )
            requirements = {str(row["id"]): row for row in rows}

        by_cluster: dict[str, list[ClusterMemberRow]] = defaultdict(list)
        for member in members:
            requirement = requirements.get(str(member["requirement_id"]))
            if requirement is None:  # FK compuesta: no debería ocurrir
                continue
            by_cluster[str(member["cluster_id"])].append(
                ClusterMemberRow(
                    requirement_id=member["requirement_id"],
                    code=requirement["code"],
                    description=requirement["description"],
                    similarity_to_centroid=member.get("similarity_to_centroid"),
                )
            )
        items = [
            ClusterRow.model_validate(
                {**row, "requirements": sorted(by_cluster.get(str(row["id"]), []), key=lambda m: m.code)}
            )
            for row in clusters
        ]
        return items, [UUID(str(row["requirement_id"])) for row in unassigned]

    # ---------- CP ----------
    async def list_test_cases(
        self,
        generation_id: UUID,
        *,
        limit: int,
        offset: int,
        requirement_id: UUID | None = None,
    ) -> tuple[list[TestCaseSummaryRow], int]:
        case_filter: list[str] | None = None
        if requirement_id is not None:
            related = await self._rows(
                lambda: self._table("requirement_test_cases", "test_case_id", generation_id).eq(
                    "requirement_id", str(requirement_id)
                )
            )
            case_filter = sorted({str(row["test_case_id"]) for row in related})
            if not case_filter:
                return [], 0

        def build(columns: str, head: bool) -> Any:
            query = self._table("test_cases", columns, generation_id, count=CountMethod.exact, head=head)
            if case_filter is not None:
                query = query.in_("id", case_filter)
            return query.order("code").order("id")

        rows, total = await self._page(build, _TEST_CASE_SUMMARY_COLUMNS, limit=limit, offset=offset)
        if not rows:
            return [], total
        ids = self._ids(row["id"] for row in rows)
        steps = await self._rows(lambda: self._table("test_steps", "test_case_id", generation_id).in_("test_case_id", ids))
        links = await self._rows(
            lambda: self._table("requirement_test_cases", "test_case_id,requirement_id", generation_id).in_(
                "test_case_id", ids
            )
        )
        steps_count: dict[str, int] = defaultdict(int)
        for step in steps:
            steps_count[str(step["test_case_id"])] += 1
        by_case: dict[str, list[str]] = defaultdict(list)
        for link in links:
            by_case[str(link["test_case_id"])].append(link["requirement_id"])
        return [
            TestCaseSummaryRow.model_validate(
                {**row, "steps_count": steps_count.get(str(row["id"]), 0),
                 "requirement_ids": by_case.get(str(row["id"]), [])}
            )
            for row in rows
        ], total

    async def get_test_case(self, generation_id: UUID, test_case_id: UUID) -> TestCaseRow | None:
        cases = await self._rows(
            lambda: self._table(
                "test_cases", _TEST_CASE_SUMMARY_COLUMNS + ",preconditions,test_data", generation_id
            )
            .eq("id", str(test_case_id))
            .limit(1)
        )
        if not cases:
            return None
        steps = await self._rows(
            lambda: self._table("test_steps", "id,step_number,action,expected_result", generation_id)
            .eq("test_case_id", str(test_case_id))
            .order("step_number")
        )
        links = await self._rows(
            lambda: self._table(
                "requirement_test_cases",
                "requirement_id,relation_status,validation_method,validation_notes",
                generation_id,
            ).eq("test_case_id", str(test_case_id))
        )
        codes: dict[str, str] = {}
        if links:
            ids = sorted({str(link["requirement_id"]) for link in links})
            rows = await self._rows(
                lambda: self._table("functional_requirements", "id,code", generation_id).in_("id", ids)
            )
            codes = {str(row["id"]): row["code"] for row in rows}
        requirements = sorted(
            (
                TestCaseLinkRow.model_validate({**link, "requirement_code": codes[str(link["requirement_id"])]})
                for link in links
                if str(link["requirement_id"]) in codes
            ),
            key=lambda link: link.requirement_code,
        )
        case = cases[0]
        return TestCaseRow.model_validate(
            {
                **case,
                "preconditions": case.get("preconditions") or [],
                "steps_count": len(steps),
                "requirement_ids": [link.requirement_id for link in requirements],
                "steps": [TestStepRow.model_validate(step) for step in steps],
                "requirements": requirements,
            }
        )

    # ---------- Trazabilidad ----------
    async def list_traceability(
        self,
        generation_id: UUID,
        *,
        limit: int,
        offset: int,
        covered: bool | None = None,
        relation_status: str | None = None,
    ) -> tuple[list[TraceabilityRow], int]:
        requirements = await self._rows(
            lambda: self._table("functional_requirements", "id,code,description", generation_id).order("code")
        )
        if not requirements:
            return [], 0
        story_links = await self._rows(
            lambda: self._table("user_story_requirements", "user_story_id,requirement_id", generation_id)
        )
        stories = await self._rows(lambda: self._table("user_stories", "id,code", generation_id))
        case_links = await self._rows(
            lambda: self._table(
                "requirement_test_cases",
                "requirement_id,test_case_id,relation_status,validation_method,validation_notes",
                generation_id,
            )
        )
        cases = await self._rows(lambda: self._table("test_cases", "id,code,title", generation_id))

        story_by_id = {str(row["id"]): row for row in stories}
        case_by_id = {str(row["id"]): row for row in cases}
        stories_by_requirement: dict[str, list[TraceStoryRow]] = defaultdict(list)
        for link in story_links:
            story = story_by_id.get(str(link["user_story_id"]))
            if story is not None:
                stories_by_requirement[str(link["requirement_id"])].append(TraceStoryRow.model_validate(story))
        cases_by_requirement: dict[str, list[TraceCaseRow]] = defaultdict(list)
        for link in case_links:
            case = case_by_id.get(str(link["test_case_id"]))
            if case is not None:
                cases_by_requirement[str(link["requirement_id"])].append(
                    TraceCaseRow.model_validate(
                        {
                            **case,
                            "relation_status": link["relation_status"],
                            "validation_method": link.get("validation_method"),
                            "validation_notes": link.get("validation_notes"),
                        }
                    )
                )
        rows = [
            TraceabilityRow(
                requirement_id=row["id"],
                code=row["code"],
                description=row["description"],
                user_stories=sorted(stories_by_requirement.get(str(row["id"]), []), key=lambda s: s.code or ""),
                test_cases=sorted(cases_by_requirement.get(str(row["id"]), []), key=lambda c: c.code),
            )
            for row in requirements
        ]
        return select_traceability_page(
            rows, limit=limit, offset=offset, covered=covered, relation_status=relation_status
        )

    # ---------- Exportación (d-13) ----------
    async def export_generation_results(self, generation_id: UUID) -> dict[str, Any] | None:
        params = {"p_generation_id": str(generation_id)}
        response = await self._run(lambda: self._client.rpc("export_generation_results", params).execute())
        return response.data
