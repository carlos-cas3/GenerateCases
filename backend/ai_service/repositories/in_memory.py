"""Repositorios FAKE en memoria para tests. Replican la semántica de las RPC y las guardas."""

import itertools
import logging
import sys
from collections.abc import Collection, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any
from uuid import UUID, uuid4, uuid5

from ai_service.core.errors import (
    DocumentInUse,
    DocumentNotFound,
    DuplicateEntryError,
    GenerationInProgress,
    GenerationNotFound,
    InvalidReferenceError,
    InvalidStateTransition,
    MissingIdentifierError,
)
from ai_service.core.time import utc_now
from ai_service.repositories.pipeline_results import ReusableArtifacts, build_reusable_artifacts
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
from ai_service.schemas.generations import (
    ACTIVE_GENERATION_STATUSES,
    GenerationStatus,
    GenerationSummary,
    LlmRun,
    StageKey,
    StageStatus,
    StageWarning,
)
from ai_service.schemas.records import DocumentRecord, GenerationRecord, StageRecord

logger = logging.getLogger(__name__)


@dataclass
class InMemoryStore:
    """Estado compartido por los repositorios en memoria."""

    documents: dict[UUID, DocumentRecord] = field(default_factory=dict)
    generations: dict[UUID, GenerationRecord] = field(default_factory=dict)
    insertion_order: dict[UUID, int] = field(default_factory=dict)
    document_order: dict[UUID, int] = field(default_factory=dict)
    # Resultados del pipeline por generación (filas tal como las guardan las RPC persist_pN_*).
    user_stories: dict[UUID, dict[str, dict[str, Any]]] = field(default_factory=dict)  # gid → code → fila
    requirements: dict[UUID, dict[str, dict[str, Any]]] = field(default_factory=dict)  # gid → code → fila
    story_requirements: dict[UUID, set[tuple[str, str]]] = field(default_factory=dict)  # gid → {(HU, RF)}
    clusters: dict[UUID, dict[UUID, dict[str, Any]]] = field(default_factory=dict)  # gid → cluster_id → fila
    # gid → (cluster_id, RF) → fila de `cluster_requirements` (con `similarity_to_centroid`)
    cluster_requirements: dict[UUID, dict[tuple[UUID, str], dict[str, Any]]] = field(default_factory=dict)
    unassigned_requirements: dict[UUID, set[str]] = field(default_factory=dict)  # gid → {RF}
    # gid → code → fila de `test_cases` (con `steps` y `requirement_codes`, como el payload de P6)
    test_cases: dict[UUID, dict[str, dict[str, Any]]] = field(default_factory=dict)
    # gid → (RF, CP) → {relation_status, validation_method, validation_notes} de
    # `requirement_test_cases`. Ausente = como lo deja la RPC de P6: `pending` y sin método (F12-01).
    relation_statuses: dict[UUID, dict[tuple[str, str], dict[str, Any]]] = field(default_factory=dict)
    _sequence: itertools.count = field(default_factory=itertools.count)

    def add_generation(self, record: GenerationRecord) -> None:
        """Inserta una generación ya construida (útil para preparar escenarios)."""
        self.generations[record.id] = record.model_copy(deep=True)
        self.insertion_order[record.id] = next(self._sequence)


class InMemoryDocumentsRepository:
    """Fake de `DocumentsRepository`."""

    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    async def get_by_id(self, document_id: UUID) -> DocumentRecord | None:
        document = self._store.documents.get(document_id)
        return document.model_copy(deep=True) if document else None

    async def create(
        self,
        *,
        document_id: UUID,
        filename: str,
        file_type: str,
        size_bytes: int,
        storage_path: str,
        checksum: str,
        uploaded_at: datetime,
    ) -> None:
        self._store.documents[document_id] = DocumentRecord(
            id=document_id,
            filename=filename,
            file_type=file_type,
            size_bytes=size_bytes,
            storage_path=storage_path,
            checksum=checksum,
            uploaded_at=uploaded_at,
        )
        self._store.document_order[document_id] = next(self._store._sequence)

    async def list_documents(self, *, limit: int, offset: int) -> tuple[list[DocumentRecord], int]:
        # Los documentos sembrados directamente en el store no tienen orden de inserción (-1).
        matches = sorted(
            self._store.documents.values(),
            key=lambda d: (d.uploaded_at, self._store.document_order.get(d.id, -1)),
            reverse=True,
        )
        page = matches[offset : offset + limit]
        return [document.model_copy(deep=True) for document in page], len(matches)

    async def delete(self, document_id: UUID) -> None:
        if document_id not in self._store.documents:
            raise DocumentNotFound()
        # Replica la FK `on delete restrict` de `generations.document_id`.
        if any(record.document_id == document_id for record in self._store.generations.values()):
            raise DocumentInUse()
        del self._store.documents[document_id]
        self._store.document_order.pop(document_id, None)


class InMemoryGenerationsRepository:
    """Fake de `GenerationsRepository`."""

    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    async def create(
        self,
        *,
        document_id: UUID,
        clustering_enabled: bool,
        method_type: str,
        config_snapshot: dict[str, Any],
    ) -> UUID:
        document = self._store.documents.get(document_id)
        if document is None:
            raise DocumentNotFound()
        record = GenerationRecord(
            id=uuid4(),
            document_id=document_id,
            document_name=document.filename,
            status=GenerationStatus.QUEUED,
            clustering_enabled=clustering_enabled,
            method_type=method_type,
            config_snapshot=dict(config_snapshot),
            created_at=utc_now(),
            stages=[
                StageRecord(stage_key=key, stage_order=order, status=StageStatus.PENDING)
                for order, key in enumerate(StageKey, start=1)
            ],
        )
        self._store.add_generation(record)
        return record.id

    async def get_by_id(self, generation_id: UUID) -> GenerationRecord | None:
        record = self._store.generations.get(generation_id)
        return record.model_copy(deep=True) if record else None

    async def list_generations(
        self,
        *,
        document_id: UUID | None,
        status: GenerationStatus | None,
        limit: int,
        offset: int,
    ) -> tuple[list[GenerationRecord], int]:
        matches = [
            record
            for record in self._store.generations.values()
            if (document_id is None or record.document_id == document_id)
            and (status is None or record.status == status)
        ]
        matches.sort(key=lambda r: (r.created_at, self._store.insertion_order[r.id]), reverse=True)
        page = matches[offset : offset + limit]
        return [record.model_copy(deep=True) for record in page], len(matches)

    async def ids_by_document(
        self,
        document_id: UUID,
        *,
        statuses: Collection[GenerationStatus] | None,
        limit: int,
    ) -> tuple[list[UUID], int]:
        matches = [
            record
            for record in self._store.generations.values()
            if record.document_id == document_id and (statuses is None or record.status in statuses)
        ]
        matches.sort(key=lambda r: (r.created_at, self._store.insertion_order[r.id]), reverse=True)
        return [record.id for record in matches[:limit]], len(matches)

    async def update_generation_status(
        self,
        generation_id: UUID,
        *,
        expected: Collection[GenerationStatus],
        status: GenerationStatus,
        started_at: datetime | None = None,
        completed_at: datetime | None = None,
        error_message: str | None = None,
    ) -> None:
        record = self._store.generations.get(generation_id)
        if record is None or record.status not in expected:
            logger.warning(
                "Transición de generación rechazada generation_id=%s target=%s", generation_id, status.value
            )
            raise InvalidStateTransition(f"generation {generation_id} -> {status.value}")
        record.status = status
        if started_at is not None:
            record.started_at = started_at
        if completed_at is not None:
            record.completed_at = completed_at
        if error_message is not None:
            record.error_message = error_message

    async def update_stage(
        self,
        generation_id: UUID,
        stage_key: StageKey,
        *,
        expected: StageStatus,
        status: StageStatus,
        started_at: datetime | None = None,
        completed_at: datetime | None = None,
        error_message: str | None = None,
        error_code: str | None = None,
        warnings: Sequence[StageWarning] | None = None,
        llm_runs: Sequence[LlmRun] | None = None,
        runtime_info: dict[str, Any] | None = None,
    ) -> None:
        record = self._store.generations.get(generation_id)
        stage = next((s for s in record.stages if s.stage_key == stage_key), None) if record else None
        if stage is None or stage.status != expected:
            logger.warning(
                "Transición de etapa rechazada generation_id=%s stage_key=%s target=%s",
                generation_id,
                stage_key.value,
                status.value,
            )
            raise InvalidStateTransition(f"stage {generation_id}/{stage_key.value} -> {status.value}")
        stage.status = status
        if started_at is not None:
            stage.started_at = started_at
        if completed_at is not None:
            stage.completed_at = completed_at
        if error_message is not None:
            stage.error_message = error_message
        if error_code is not None:
            stage.error_code = error_code
        if warnings is not None:
            stage.warnings = list(warnings)
        if llm_runs is not None:
            stage.llm_runs = list(llm_runs)
        if runtime_info is not None:
            stage.runtime_info = dict(runtime_info)

    async def build_summary(self, generation_id: UUID, *, failed_units: int = 0) -> GenerationSummary:
        store = self._store
        return GenerationSummary(
            user_stories_count=len(store.user_stories.get(generation_id, {})),
            requirements_count=len(store.requirements.get(generation_id, {})),
            clusters_count=len(store.clusters.get(generation_id, {})),
            test_cases_count=len(store.test_cases.get(generation_id, {})),
            test_cases_failed_units=failed_units,
        )

    async def update_summary(self, generation_id: UUID, summary: GenerationSummary) -> None:
        record = self._store.generations.get(generation_id)
        if record is None:
            raise GenerationNotFound()
        record.summary = summary.model_dump(mode="json")

    async def delete(self, generation_id: UUID) -> None:
        record = self._store.generations.get(generation_id)
        if record is None:
            raise GenerationNotFound()
        if record.status in ACTIVE_GENERATION_STATUSES:
            raise GenerationInProgress()
        del self._store.generations[generation_id]
        del self._store.insertion_order[generation_id]

    async def request_cancel(self, generation_id: UUID, *, at: datetime) -> bool:
        record = self._store.generations.get(generation_id)
        if record is None or record.status not in ACTIVE_GENERATION_STATUSES or record.cancelled_at is not None:
            return False
        record.cancelled_at = at
        return True

    async def get_cancelled_at(self, generation_id: UUID) -> datetime | None:
        record = self._store.generations.get(generation_id)
        return record.cancelled_at if record else None

    async def mark_interrupted(self, *, message: str, code: str, at: datetime) -> list[UUID]:
        interrupted: list[UUID] = []
        for record in self._store.generations.values():
            if record.status not in ACTIVE_GENERATION_STATUSES:
                continue
            cancelled = record.cancelled_at is not None
            for stage in record.stages:
                if stage.status == StageStatus.RUNNING:
                    stage.status = StageStatus.CANCELLED if cancelled else StageStatus.FAILED
                    stage.completed_at = at
                    if not cancelled:
                        stage.error_message = message
                        stage.error_code = code
            record.status = GenerationStatus.CANCELLED if cancelled else GenerationStatus.FAILED
            record.completed_at = at
            if not cancelled:
                record.error_message = message
            interrupted.append(record.id)
        return interrupted


class InMemoryPipelineResultsRepository:
    """Fake de `PipelineResultsRepository`. Replica la semántica de las RPC (idempotencia, T-02, FK)."""

    def __init__(self, store: InMemoryStore) -> None:
        self._store = store
        self.calls: list[tuple[str, UUID]] = []

    async def persist_p1_user_stories(self, generation_id: UUID, payload: list[dict[str, Any]]) -> None:
        self.calls.append(("persist_p1_user_stories", generation_id))
        stories = self._store.user_stories.setdefault(generation_id, {})
        for row in payload:
            # ON CONFLICT (generation_id, code) DO UPDATE: conserva el id de la fila existente.
            existing = stories.get(row["code"])
            stories[row["code"]] = {**row, "id": existing["id"] if existing else row["id"]}

    async def persist_p2_requirements(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        self.calls.append(("persist_p2_requirements", generation_id))
        stories = self._store.user_stories.get(generation_id, {})
        classifications = payload.get("classifications", [])
        codes = [item["user_story_code"] for item in classifications]
        repeated = sorted({code for code in codes if codes.count(code) > 1})
        if repeated:
            raise DuplicateEntryError(f"la HU {repeated[0]} aparece 2 o más veces en el payload")
        missing = [code for code in codes if code not in stories]
        missing += [c for r in payload.get("requirements", []) for c in r["user_story_codes"] if c not in stories]
        if missing:
            raise InvalidReferenceError(f"la HU {missing[0]} no existe en la generación")

        for item in classifications:
            stories[item["user_story_code"]].update(
                classification=item["classification"],
                classification_rationale=item["classification_rationale"],
                clarification_items=list(item.get("clarification_items") or []),
            )
        requirements = self._store.requirements.setdefault(generation_id, {})
        links = self._store.story_requirements.setdefault(generation_id, set())
        for row in payload.get("requirements", []):
            existing = requirements.get(row["code"])
            requirements[row["code"]] = {**row, "id": existing["id"] if existing else row["id"]}
            links.update((code, row["code"]) for code in row["user_story_codes"])

    async def persist_p4_clusters(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        self.calls.append(("persist_p4_clusters", generation_id))
        clusters_payload = payload.get("clusters", [])
        if any(not cluster.get("id") for cluster in clusters_payload):
            raise MissingIdentifierError("todo cluster debe traer su id")  # errcode 23502
        requirements = self._store.requirements.get(generation_id, {})
        codes = [a["requirement_code"] for c in clusters_payload for a in c.get("assignments", [])]
        codes += list(payload.get("unassigned_requirement_codes", []))
        missing = [code for code in codes if code not in requirements]
        if missing:
            raise InvalidReferenceError(f"el RF {missing[0]} no existe en la generación")  # errcode 23503

        clusters = self._store.clusters.setdefault(generation_id, {})
        members = self._store.cluster_requirements.setdefault(generation_id, {})
        for cluster in clusters_payload:
            cluster_id = UUID(str(cluster["id"]))
            # ON CONFLICT (id) DO UPDATE
            clusters[cluster_id] = {
                "id": cluster_id,
                "name": cluster["name"],
                "description": cluster.get("description"),
                "cluster_label": cluster["cluster_label"],
            }
            for assignment in cluster.get("assignments", []):
                # ON CONFLICT (generation_id, cluster_id, requirement_id) DO NOTHING
                members.setdefault(
                    (cluster_id, assignment["requirement_code"]),
                    {
                        "cluster_id": cluster_id,
                        "requirement_code": assignment["requirement_code"],
                        "similarity_to_centroid": assignment.get("similarity_to_centroid"),
                    },
                )
        # ON CONFLICT (generation_id, requirement_id) DO NOTHING
        self._store.unassigned_requirements.setdefault(generation_id, set()).update(
            payload.get("unassigned_requirement_codes", [])
        )

    async def persist_p6_unit(self, generation_id: UUID, payload: dict[str, Any]) -> None:
        self.calls.append(("persist_p6_unit", generation_id))
        cases_payload = payload.get("test_cases", [])
        if any(not case.get("id") for case in cases_payload):
            raise MissingIdentifierError("todo caso de prueba debe traer su id")  # errcode 23502
        requirements = self._store.requirements.get(generation_id, {})
        missing = [code for case in cases_payload for code in case.get("requirement_codes", []) if code not in requirements]
        if missing:
            raise InvalidReferenceError(f"el RF {missing[0]} no existe en la generación")  # errcode 23503

        cases = self._store.test_cases.setdefault(generation_id, {})
        for case in cases_payload:
            existing = cases.get(case["code"])
            if existing is None:
                cases[case["code"]] = {**case, "steps": list(case.get("steps", [])),
                                       "requirement_codes": list(case.get("requirement_codes", []))}
                continue
            # ON CONFLICT (generation_id, code) DO UPDATE de los campos del caso; pasos y vínculos
            # existentes se conservan (DO NOTHING) y solo se añaden los nuevos.
            existing.update({k: case.get(k) for k in ("title", "objective", "preconditions", "test_data", "expected_result")})
            numbers = {step["step_number"] for step in existing["steps"]}
            existing["steps"].extend(step for step in case.get("steps", []) if step["step_number"] not in numbers)
            existing["requirement_codes"].extend(
                code for code in case.get("requirement_codes", []) if code not in existing["requirement_codes"]
            )

    async def load_reusable_artifacts(self, generation_id: UUID) -> ReusableArtifacts | None:
        self.calls.append(("load_reusable_artifacts", generation_id))
        codes_by_requirement: dict[str, set[str]] = {}
        for story_code, requirement_code in self._store.story_requirements.get(generation_id, set()):
            codes_by_requirement.setdefault(requirement_code, set()).add(story_code)
        return build_reusable_artifacts(
            list(self._store.user_stories.get(generation_id, {}).values()),
            list(self._store.requirements.get(generation_id, {}).values()),
            codes_by_requirement,
        )


_STEP_NAMESPACE = UUID("5b0f3c1e-7a2d-4e8f-9c61-0d2a4b6e8f10")


class InMemoryResultsRepository:
    """Fake de `ResultsRepository` (F12-01) sobre las filas que guarda `InMemoryPipelineResultsRepository`.

    Mismo orden, filtros, `covered` y paginación que `SupabaseResultsRepository`. Los pasos no
    traen id en el payload de P6: se deriva uno estable (uuid5 del caso y `step_number`). Sin
    `created_at` en el caso se usa el de la generación.
    """

    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    # ---------- helpers ----------
    def _requirements_by_code(self, generation_id: UUID) -> dict[str, dict[str, Any]]:
        return self._store.requirements.get(generation_id, {})

    def _stories_by_code(self, generation_id: UUID) -> dict[str, dict[str, Any]]:
        return self._store.user_stories.get(generation_id, {})

    def _links(self, generation_id: UUID) -> set[tuple[str, str]]:
        return self._store.story_requirements.get(generation_id, set())

    def _relation(self, generation_id: UUID, requirement_code: str, case_code: str) -> dict[str, Any]:
        stored = self._store.relation_statuses.get(generation_id, {}).get((requirement_code, case_code), {})
        return {
            "relation_status": stored.get("relation_status", "pending"),
            "validation_method": stored.get("validation_method"),
            "validation_notes": stored.get("validation_notes"),
        }

    def _created_at(self, generation_id: UUID, case: dict[str, Any]) -> datetime:
        if case.get("created_at") is not None:
            return case["created_at"]
        return self._store.generations[generation_id].created_at

    def _sorted_cases(self, generation_id: UUID) -> list[dict[str, Any]]:
        cases = self._store.test_cases.get(generation_id, {})
        return [cases[code] for code in sorted(cases)]

    def _case_requirement_ids(self, generation_id: UUID, case: dict[str, Any]) -> list[UUID]:
        requirements = self._requirements_by_code(generation_id)
        return [UUID(str(requirements[code]["id"])) for code in sorted(case.get("requirement_codes", []))
                if code in requirements]

    # ---------- puerto ----------
    async def list_user_stories(
        self, generation_id: UUID, *, limit: int, offset: int
    ) -> tuple[list[UserStoryRow], int]:
        stories = list(self._stories_by_code(generation_id).values())
        # `position` asc con nulos al final, luego `code`.
        stories.sort(key=lambda s: (s.get("position") is None, s.get("position") or 0, s.get("code") or "", str(s["id"])))
        requirements = self._requirements_by_code(generation_id)
        links = self._links(generation_id)
        page = stories[offset : offset + limit]
        return [
            UserStoryRow.model_validate(
                {
                    **story,
                    "clarification_items": list(story.get("clarification_items") or []),
                    "requirement_ids": [
                        requirements[rf]["id"] for hu, rf in sorted(links) if hu == story.get("code") and rf in requirements
                    ],
                }
            )
            for story in page
        ], len(stories)

    async def list_requirements(
        self, generation_id: UUID, *, limit: int, offset: int
    ) -> tuple[list[RequirementRow], int]:
        requirements = self._requirements_by_code(generation_id)
        stories = self._stories_by_code(generation_id)
        links = self._links(generation_id)
        codes = sorted(requirements)
        return [
            RequirementRow.model_validate(
                {
                    **requirements[code],
                    "user_story_ids": [stories[hu]["id"] for hu, rf in sorted(links) if rf == code and hu in stories],
                }
            )
            for code in codes[offset : offset + limit]
        ], len(codes)

    async def list_clusters(self, generation_id: UUID) -> tuple[list[ClusterRow], list[UUID]]:
        requirements = self._requirements_by_code(generation_id)
        members = self._store.cluster_requirements.get(generation_id, {})
        clusters = sorted(
            self._store.clusters.get(generation_id, {}).values(),
            key=lambda c: (c.get("cluster_label") is None, c.get("cluster_label") or 0, c["name"], str(c["id"])),
        )
        items = [
            ClusterRow(
                id=cluster["id"],
                name=cluster["name"],
                description=cluster.get("description"),
                cluster_label=cluster.get("cluster_label"),
                requirements=[
                    ClusterMemberRow(
                        requirement_id=requirements[code]["id"],
                        code=code,
                        description=requirements[code]["description"],
                        similarity_to_centroid=member.get("similarity_to_centroid"),
                    )
                    for (cluster_id, code), member in sorted(members.items(), key=lambda item: item[0][1])
                    if cluster_id == cluster["id"] and code in requirements
                ],
            )
            for cluster in clusters
        ]
        unassigned = [
            UUID(str(requirements[code]["id"]))
            for code in sorted(self._store.unassigned_requirements.get(generation_id, set()))
            if code in requirements
        ]
        return items, unassigned

    async def list_test_cases(
        self,
        generation_id: UUID,
        *,
        limit: int,
        offset: int,
        requirement_id: UUID | None = None,
    ) -> tuple[list[TestCaseSummaryRow], int]:
        cases = self._sorted_cases(generation_id)
        if requirement_id is not None:
            cases = [case for case in cases if requirement_id in self._case_requirement_ids(generation_id, case)]
        return [self._summary(generation_id, case) for case in cases[offset : offset + limit]], len(cases)

    def _summary(self, generation_id: UUID, case: dict[str, Any]) -> TestCaseSummaryRow:
        return TestCaseSummaryRow(
            id=case["id"],
            code=case["code"],
            title=case["title"],
            objective=case.get("objective"),
            expected_result=case.get("expected_result"),
            steps_count=len(case.get("steps", [])),
            requirement_ids=self._case_requirement_ids(generation_id, case),
            created_at=self._created_at(generation_id, case),
        )

    async def get_test_case(self, generation_id: UUID, test_case_id: UUID) -> TestCaseRow | None:
        case = next(
            (c for c in self._store.test_cases.get(generation_id, {}).values() if UUID(str(c["id"])) == test_case_id),
            None,
        )
        if case is None:
            return None
        requirements = self._requirements_by_code(generation_id)
        summary = self._summary(generation_id, case)
        return TestCaseRow(
            **summary.model_dump(),
            preconditions=list(case.get("preconditions") or []),
            test_data=case.get("test_data"),
            steps=[
                TestStepRow(
                    id=uuid5(_STEP_NAMESPACE, f"{case['id']}:{step['step_number']}"),
                    step_number=step["step_number"],
                    action=step["action"],
                    expected_result=step.get("expected_result"),
                )
                for step in sorted(case.get("steps", []), key=lambda s: s["step_number"])
            ],
            requirements=[
                TestCaseLinkRow(
                    requirement_id=requirements[code]["id"],
                    requirement_code=code,
                    **self._relation(generation_id, code, case["code"]),
                )
                for code in sorted(case.get("requirement_codes", []))
                if code in requirements
            ],
        )

    async def list_traceability(
        self,
        generation_id: UUID,
        *,
        limit: int,
        offset: int,
        covered: bool | None = None,
        relation_status: str | None = None,
    ) -> tuple[list[TraceabilityRow], int]:
        requirements = self._requirements_by_code(generation_id)
        stories = self._stories_by_code(generation_id)
        links = self._links(generation_id)
        cases = self._sorted_cases(generation_id)
        rows = [
            TraceabilityRow(
                requirement_id=requirement["id"],
                code=code,
                description=requirement["description"],
                user_stories=[
                    TraceStoryRow(id=stories[hu]["id"], code=stories[hu].get("code"))
                    for hu, rf in sorted(links)
                    if rf == code and hu in stories
                ],
                test_cases=[
                    TraceCaseRow(
                        id=case["id"], code=case["code"], title=case["title"],
                        **self._relation(generation_id, code, case["code"]),
                    )
                    for case in cases
                    if code in case.get("requirement_codes", [])
                ],
            )
            for code, requirement in requirements.items()
        ]
        return select_traceability_page(
            rows, limit=limit, offset=offset, covered=covered, relation_status=relation_status
        )

    async def export_generation_results(self, generation_id: UUID) -> dict[str, Any] | None:
        """Mismo JSON que la función SQL `export_generation_results`; `None` si no existe (d-13)."""
        if generation_id not in self._store.generations:
            return None
        everything = {"limit": sys.maxsize, "offset": 0}
        stories, _ = await self.list_user_stories(generation_id, **everything)
        requirements, _ = await self.list_requirements(generation_id, **everything)
        summaries, _ = await self.list_test_cases(generation_id, **everything)
        cases = [await self.get_test_case(generation_id, summary.id) for summary in summaries]
        clusters, unassigned = await self.list_clusters(generation_id)
        return {
            "user_stories": [row.model_dump(mode="json") for row in stories],
            "requirements": [row.model_dump(mode="json") for row in requirements],
            "test_cases": [case.model_dump(mode="json") for case in cases if case is not None],
            "clusters": {
                "items": [row.model_dump(mode="json") for row in clusters],
                "unassigned_requirement_ids": [str(requirement_id) for requirement_id in unassigned],
            },
        }
