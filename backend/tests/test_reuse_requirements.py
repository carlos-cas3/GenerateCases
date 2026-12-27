"""F12-02: reutilizar P1 y P2 de otra generación (`reuse_from_generation_id`, §6.2 del issue)."""

import asyncio
import copy
import json
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from types import SimpleNamespace
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from ai_service.clients.clustering_fake import FakeClusteringClient
from ai_service.clients.embeddings_fake import FakeEmbeddingsClient
from ai_service.clients.extractor_fake import FakeDocumentExtractor
from ai_service.clients.llm_fake import FakeLlmClient
from ai_service.core.errors import PersistenceError
from ai_service.main import create_app
from ai_service.pipeline.context import PipelineConfiguration, PipelineContext
from ai_service.pipeline.contracts.p1 import P1Output
from ai_service.pipeline.stages import NormalizeStage, RequirementsStage, build_p1_config, build_p2_config
from ai_service.pipeline.stages.base import StageError
from ai_service.pipeline.stages.p1_normalize import REUSED_ISSUE_CODE
from ai_service.repositories.in_memory import (
    InMemoryDocumentsRepository,
    InMemoryGenerationsRepository,
    InMemoryPipelineResultsRepository,
    InMemoryResultsRepository,
    InMemoryStore,
)
from ai_service.repositories.supabase_pipeline_results import SupabasePipelineResultsRepository
from ai_service.schemas.generations import GenerationStatus, StageKey, StageStatus
from tests.conftest import DOCUMENT_ID, DOCUMENT_NAME, make_settings
from tests.factories import FakeDocumentStorage, add_generation
from tests.test_stages_wiring import _clusters, _embeddings, _p6_answer

URL = "/api/v1/generations"

STORY_LOGIN = """## Iniciar sesión
Como usuario, quiero iniciar sesión, para acceder a mi panel.

### Criterios de aceptación
- Bloquear tras 3 intentos."""
STORY_EXPORT = """## Exportar
Como usuario, quiero exportar el informe."""
STORY_HISTORY = """## Tema visual
Como usuario, quiero que todo sea bonito, para estar a gusto."""
DOCUMENT = "\n\n".join((STORY_LOGIN, STORY_EXPORT, STORY_HISTORY))

STORY_FIELDS = (
    "code", "position", "original_text", "role", "action", "goal", "validation_status",
    "classification", "classification_rationale", "clarification_items",
)
P2_ANSWER = json.dumps(
    {
        "classifications": [
            {"user_story_code": "HU-001", "category": "candidata_funcional", "rationale": "Acceso."},
            {"user_story_code": "HU-002", "category": "requiere_aclaracion", "rationale": "Falta el formato.",
             "clarification_items": ["¿PDF o CSV?"]},
            {"user_story_code": "HU-003", "category": "no_aplicable", "rationale": "Es estética."},
        ],
        "requirements": [
            {"description": "El sistema permite iniciar sesión.", "source_text": "quiero iniciar sesión",
             "user_story_codes": ["HU-001"]},
            {"description": "El sistema exporta el informe del usuario autenticado.", "source_text": None,
             "user_story_codes": ["HU-001", "HU-002"]},
        ],
    }
)


@dataclass
class CountingStorage(FakeDocumentStorage):
    downloads: list[str] = field(default_factory=list)

    async def download(self, storage_path: str) -> bytes:
        self.downloads.append(storage_path)
        return await super().download(storage_path)


@dataclass
class App:
    client: TestClient
    llm: FakeLlmClient
    storage: CountingStorage
    extractor: FakeDocumentExtractor


@pytest.fixture
def open_app(store: InMemoryStore) -> Iterator[Callable[..., App]]:
    """App con etapas reales P1–P6 y dependencias falsas; los clientes solo tienen lo que se encola."""
    opened: list[TestClient] = []

    def factory(llm: Any = (), embeddings: Any = (), clusterings: Any = (), texts: Any = ()) -> App:
        fakes = (FakeLlmClient(llm), CountingStorage({f"{DOCUMENT_ID}/{DOCUMENT_NAME}": b"x"}), FakeDocumentExtractor(texts))
        app = create_app(
            make_settings(pipeline_stages="real", llm_model="modelo-x"),
            generations_repository=InMemoryGenerationsRepository(store),
            documents_repository=InMemoryDocumentsRepository(store),
            documents_storage=fakes[1],
            pipeline_results_repository=InMemoryPipelineResultsRepository(store),
            results_repository=InMemoryResultsRepository(store),
            llm_client=fakes[0],
            embeddings_client=FakeEmbeddingsClient(embeddings),
            clustering_client=FakeClusteringClient(clusterings),
            extractor=fakes[2],
        )
        client = TestClient(app)
        client.__enter__()
        opened.append(client)
        return App(client, *fakes)

    yield factory
    for client in opened:
        client.__exit__(None, None, None)


def _create(client: TestClient, *, clustering: bool, source: UUID | str | None = None, document_id: UUID = DOCUMENT_ID) -> Any:
    body: dict[str, Any] = {
        "document_id": str(document_id), "configuration": {"semantic_clustering_enabled": clustering}
    }
    if source is not None:
        body["reuse_from_generation_id"] = str(source)
    return client.post(URL, json=body)


def _read(client: TestClient, response: Any) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    assert response.status_code == 202, response.text
    body = client.get(f"{URL}/{response.json()['id']}").json()
    return body, {stage["key"]: stage for stage in body["stages"]}


def _run_source(open_app: Callable[..., App], *, clustering: bool) -> UUID:
    """Generación origen ejecutada de verdad: P1 segmenta y P2 usa la respuesta encolada."""
    app = open_app([P2_ANSWER, _p6_answer(("RF-001",), ("RF-002",))], [_embeddings(2)], [_clusters((0, 0))], [DOCUMENT])
    body, _ = _read(app.client, _create(app.client, clustering=clustering))
    assert body["status"] == "completed", body
    return UUID(body["id"])


def _rows(store: InMemoryStore, generation_id: UUID) -> dict[str, Any]:
    """Filas de P1/P2 de una generación sin los `id`."""
    return {
        "stories": [{k: row.get(k) for k in STORY_FIELDS} for row in store.user_stories[generation_id].values()],
        "requirements": [
            {k: row[k] for k in ("code", "description", "source_text")} for row in store.requirements[generation_id].values()
        ],
        "links": store.story_requirements[generation_id],
    }


def _ids(store: InMemoryStore, generation_id: UUID) -> set[str]:
    rows = [*store.user_stories[generation_id].values(), *store.requirements[generation_id].values()]
    return {str(row["id"]) for row in rows}


def _seed(
    store: InMemoryStore,
    *,
    status: GenerationStatus = GenerationStatus.COMPLETED,
    p1: StageStatus = StageStatus.COMPLETED,
    p2: StageStatus = StageStatus.COMPLETED,
    p2_info: dict[str, Any] | None = None,
    extra: dict[StageKey, StageStatus] | None = None,
) -> UUID:
    """Origen sembrada por las RPC del fake: HU-001 con aviso de P1, HU-002 `invalid` y 2 RF."""
    generation_id = add_generation(
        store, document_id=DOCUMENT_ID, status=status,
        stage_statuses={StageKey.P1: p1, StageKey.P2: p2, **(extra or {})},
    )
    store.generations[generation_id].stages[1].runtime_info = {"requirements_count": 2} if p2_info is None else p2_info
    repo = InMemoryPipelineResultsRepository(store)
    base = {"role": "usuario", "action": "iniciar sesión", "goal": None}

    async def persist() -> None:
        await repo.persist_p1_user_stories(generation_id, [
            {"id": str(uuid4()), "code": "HU-001", "position": 1, "original_text": STORY_LOGIN,
             "validation_status": "valid_with_warnings", **base},
            {"id": str(uuid4()), "code": "HU-002", "position": 2, "original_text": "texto suelto",
             "validation_status": "invalid", **base},
        ])
        await repo.persist_p2_requirements(generation_id, {
            "classifications": [{"user_story_code": "HU-001", "classification": "candidata_funcional",
                                 "classification_rationale": "Acceso.", "clarification_items": []}],
            "requirements": [
                {"id": str(uuid4()), "code": code, "description": f"El sistema hace {code}.", "source_text": None,
                 "user_story_codes": ["HU-001"]}
                for code in ("RF-001", "RF-002")
            ],
        })

    asyncio.run(persist())
    return generation_id


# 1. Creación normal ---------------------------------------------------------------------------
@pytest.mark.parametrize("extra", [{}, {"reuse_from_generation_id": None}])
def test_creation_without_reuse_is_unchanged(client: TestClient, store: InMemoryStore, extra: dict[str, Any]) -> None:
    response = client.post(URL, json={"document_id": str(DOCUMENT_ID), **extra})

    assert response.status_code == 202
    assert [stage["status"] for stage in response.json()["stages"]] == ["pending"] * 7
    record = store.generations[UUID(response.json()["id"])]
    assert record.config_snapshot == {"semantic_clustering_enabled": True, "method_type": "llm_pipeline"}


# 2, 3, 4 y 11. Copia, etapas según la configuración, sin LLM ni Storage y GET de resultados ---------
@pytest.mark.parametrize("clustering", [True, False], ids=["sin→con", "con→sin"])
def test_reuse_copies_p1_and_p2_and_runs_only_the_rest(
    open_app: Callable[..., App], store: InMemoryStore, clustering: bool
) -> None:
    source_id = _run_source(open_app, clustering=not clustering)
    source_before = copy.deepcopy((store.generations[source_id], _rows(store, source_id), _ids(store, source_id)))
    # Sin respuesta de P2 ni texto del extractor: si P1 o P2 los pidieran, la generación fallaría.
    app = open_app([_p6_answer(("RF-001",), ("RF-002",))], [_embeddings(2)], [_clusters((0, 0))])

    body, stages = _read(app.client, _create(app.client, clustering=clustering, source=source_id))

    assert body["status"] == "completed", body
    new_id = UUID(body["id"])
    assert _rows(store, new_id) == _rows(store, source_id)
    assert len(_rows(store, new_id)["stories"]) == 3 and len(_rows(store, new_id)["links"]) == 3
    assert _ids(store, new_id).isdisjoint(_ids(store, source_id))
    assert (store.generations[source_id], _rows(store, source_id), _ids(store, source_id)) == source_before
    assert store.generations[new_id].config_snapshot == {
        "semantic_clustering_enabled": clustering, "method_type": "llm_pipeline"
    }

    provenance = {"reused": True, "reused_from_generation_id": str(source_id)}
    for key in ("p1", "p2"):
        assert stages[key]["status"] == "completed" and stages[key]["llm_runs"] == [] and stages[key]["warnings"] == []
    assert stages["p1"]["runtime_info"] == {
        **provenance, "stories_identified": 3, "valid_count": 2, "warning_count": 1, "invalid_count": 0
    }
    assert stages["p2"]["runtime_info"] == {**provenance, "stories_processed": 3, "requirements_count": 2, "batches": 0}
    assert app.storage.downloads == []
    assert len(app.llm.requests) == 1  # la de P6

    skipped = "completed" if clustering else "skipped"
    assert stages["p3"]["status"] == stages["p4"]["status"] == skipped
    assert stages["p5"]["runtime_info"]["strategy"] == ("by_cluster" if clustering else "by_user_story")
    assert stages["p5"]["status"] == stages["p6"]["status"] == stages["p7"]["status"] == "completed"
    source_summary = store.generations[source_id].summary or {}
    for count in ("user_stories_count", "requirements_count"):
        assert body["summary"][count] == source_summary[count]
    assert body["summary"]["clusters_count"] == (1 if clustering else 0)

    base = f"{URL}/{new_id}"
    listed = {name: app.client.get(f"{base}/{name}") for name in ("user-stories", "requirements", "clusters", "test-cases", "traceability")}
    assert {response.status_code for response in listed.values()} == {200}
    assert [item["code"] for item in listed["requirements"].json()["items"]] == ["RF-001", "RF-002"]
    case_id = listed["test-cases"].json()["items"][0]["id"]
    assert app.client.get(f"{base}/test-cases/{case_id}").status_code == 200


def test_source_can_be_deleted_afterwards(open_app: Callable[..., App], store: InMemoryStore) -> None:
    """D-3: la copia es autocontenida."""
    source_id = _seed(store)
    app = open_app([_p6_answer(("RF-001",), ("RF-002",))])
    body, _ = _read(app.client, _create(app.client, clustering=False, source=source_id))
    assert body["status"] == "completed", body

    assert app.client.delete(f"{URL}/{source_id}").status_code == 204
    items = app.client.get(f"{URL}/{body['id']}/requirements").json()["items"]
    assert [item["code"] for item in items] == ["RF-001", "RF-002"]


# 5. Identidad por contenido -------------------------------------------------------------------
def test_same_checksum_in_another_document_is_reusable(open_app: Callable[..., App], store: InMemoryStore) -> None:
    source_id = _seed(store)
    other = store.documents[DOCUMENT_ID].model_copy(update={"id": uuid4(), "filename": "copia.pdf", "file_type": "pdf"})
    store.documents[other.id] = other
    app = open_app([_p6_answer(("RF-001",), ("RF-002",))])

    body, _ = _read(app.client, _create(app.client, clustering=False, source=source_id, document_id=other.id))

    assert body["status"] == "completed", body
    assert body["document_id"] == str(other.id)
    assert _rows(store, UUID(body["id"]))["requirements"] == _rows(store, source_id)["requirements"]


def _assert_rejected(client: TestClient, store: InMemoryStore, reason: str, **kwargs: Any) -> None:
    before = set(store.generations)
    response = _create(client, clustering=False, **kwargs)
    assert response.status_code == 409, response.text
    assert response.json()["error"]["code"] == "REUSE_SOURCE_INVALID"
    assert response.json()["error"]["details"] == {"reason": reason}
    assert set(store.generations) == before


def test_same_filename_with_other_checksum_is_rejected(client: TestClient, store: InMemoryStore) -> None:
    source_id = _seed(store)
    other = store.documents[DOCUMENT_ID].model_copy(update={"id": uuid4(), "checksum": "otro"})
    store.documents[other.id] = other
    _assert_rejected(client, store, "document_mismatch", source=source_id, document_id=other.id)


# 6. Elegibilidad ------------------------------------------------------------------------------
def test_unknown_source_returns_404(client: TestClient, store: InMemoryStore) -> None:
    response = _create(client, clustering=False, source=uuid4())
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "REUSE_SOURCE_NOT_FOUND"
    assert store.generations == {}


def test_unknown_document_wins_over_the_source(client: TestClient, store: InMemoryStore) -> None:
    response = _create(client, clustering=False, source=_seed(store), document_id=uuid4())
    assert (response.status_code, response.json()["error"]["code"]) == (404, "DOCUMENT_NOT_FOUND")


@pytest.mark.parametrize("status", [StageStatus.PENDING, StageStatus.RUNNING, StageStatus.FAILED])
def test_p1_must_be_completed(client: TestClient, store: InMemoryStore, status: StageStatus) -> None:
    source_id = _seed(store, status=GenerationStatus.FAILED, p1=status, p2=StageStatus.PENDING)
    _assert_rejected(client, store, "p1_not_completed", source=source_id)


@pytest.mark.parametrize("status", [StageStatus.PENDING, StageStatus.FAILED, StageStatus.CANCELLED, StageStatus.SKIPPED])
def test_p2_must_be_completed(client: TestClient, store: InMemoryStore, status: StageStatus) -> None:
    _assert_rejected(client, store, "p2_not_completed", source=_seed(store, status=GenerationStatus.FAILED, p2=status))


@pytest.mark.parametrize("info", [{}, {"requirements_count": 0}, {"requirements_count": "2"}, {"requirements_count": True}])
def test_source_needs_requirements(client: TestClient, store: InMemoryStore, info: dict[str, Any]) -> None:
    _assert_rejected(client, store, "no_requirements", source=_seed(store, p2_info=info))


# 7. La origen no tiene que haber terminado bien -----------------------------------------------
@pytest.mark.parametrize(
    ("status", "extra"),
    [(GenerationStatus.FAILED, {StageKey.P4: StageStatus.FAILED}), (GenerationStatus.RUNNING, {StageKey.P6: StageStatus.RUNNING})],
)
def test_failed_or_active_source_with_p2_completed_is_reusable(
    open_app: Callable[..., App], store: InMemoryStore, status: GenerationStatus, extra: dict[StageKey, StageStatus]
) -> None:
    app = open_app([_p6_answer(("RF-001",), ("RF-002",))])
    source_id = _seed(store, status=status, extra=extra)  # tras abrir la app: el arranque cierra las `running`
    body, _ = _read(app.client, _create(app.client, clustering=False, source=source_id))
    assert body["status"] == "completed", body
    assert store.generations[source_id].status == status


# 8. Fallos en ejecución -----------------------------------------------------------------------
def _drop_rows(store: InMemoryStore, gid: UUID) -> None:
    del store.user_stories[gid], store.requirements[gid], store.story_requirements[gid]


@pytest.mark.parametrize(
    ("damage", "stage", "code"),
    [
        (_drop_rows, "p1", "REUSE_SOURCE_UNAVAILABLE"),
        (lambda s, g: s.user_stories[g].clear(), "p1", "REUSE_SOURCE_UNAVAILABLE"),
        (lambda s, g: s.user_stories[g]["HU-001"].update(validation_status="invalid"), "p1", "REUSE_SOURCE_INVALID"),
        (lambda s, g: s.user_stories[g]["HU-001"].update(position=None), "p1", "REUSE_SOURCE_INVALID"),
        (lambda s, g: s.requirements[g].clear(), "p2", "REUSE_SOURCE_UNAVAILABLE"),
        (lambda s, g: s.user_stories[g]["HU-001"].update(classification=None), "p2", "REUSE_SOURCE_INVALID"),
        (lambda s, g: s.user_stories[g]["HU-001"].update(classification="no_aplicable"), "p2", "REUSE_SOURCE_INVALID"),
        (lambda s, g: s.user_stories[g]["HU-001"].update(classification_rationale=None), "p2", "REUSE_SOURCE_INVALID"),
        (lambda s, g: s.user_stories[g]["HU-002"].update(classification="candidata_funcional", classification_rationale="x"),
         "p2", "REUSE_SOURCE_INVALID"),
        (lambda s, g: s.story_requirements[g].discard(("HU-001", "RF-002")), "p2", "REUSE_SOURCE_INVALID"),
        (lambda s, g: s.story_requirements[g].add(("HU-999", "RF-002")), "p2", "REUSE_SOURCE_INVALID"),
    ],
    ids=["sin-filas", "sin-hu", "todas-invalid", "sin-position", "sin-rf", "hu-sin-clasificar", "rf-de-no-aplicable",
         "sin-justificacion", "invalid-clasificada", "rf-sin-vinculo", "rf-de-hu-inexistente"],
)
def test_missing_or_incoherent_rows_fail_the_stage(
    open_app: Callable[..., App], store: InMemoryStore, damage: Callable[[InMemoryStore, UUID], Any], stage: str, code: str
) -> None:
    source_id = _seed(store)
    damage(store, source_id)
    app = open_app()

    body, stages = _read(app.client, _create(app.client, clustering=False, source=source_id))

    assert body["status"] == "failed"
    assert (stages[stage]["status"], stages[stage]["error_code"]) == ("failed", code)
    assert UUID(body["id"]) not in store.requirements  # P2 no persistió nada
    assert app.llm.requests == [] and app.storage.downloads == []


# 9. Reconstrucción de P1 y errores de persistencia --------------------------------------------
def _context(source_id: UUID) -> PipelineContext:
    return PipelineContext(
        generation_id=uuid4(), document_id=DOCUMENT_ID,
        configuration=PipelineConfiguration(clustering_enabled=False, method_type="llm_pipeline"),
        reuse_from_generation_id=source_id,
    )


def _p1_stage(store: InMemoryStore, results: Any) -> NormalizeStage:
    return NormalizeStage(
        documents=InMemoryDocumentsRepository(store), storage=FakeDocumentStorage(),
        extractor=FakeDocumentExtractor(), results=results, config=build_p1_config(make_settings()),
    )


async def test_rebuilt_p1_output_matches_the_original_parser(store: InMemoryStore) -> None:
    results = InMemoryPipelineResultsRepository(store)
    stage = _p1_stage(store, results)
    original, _ = stage.segment(DOCUMENT)
    source_id = uuid4()
    await results.persist_p1_user_stories(source_id, original.to_rpc_payload())
    context = _context(source_id)

    await stage.run(context)

    rebuilt = context.p1_output
    assert isinstance(rebuilt, P1Output)
    assert [s.content_sections for s in rebuilt.user_stories] == [s.content_sections for s in original.user_stories]
    assert rebuilt.user_stories[0].content_sections[0].kind == "criterios_aceptacion"
    assert [[i.rule_code for i in s.issues] for s in rebuilt.user_stories] == [[], [REUSED_ISSUE_CODE], []]
    assert "issues" not in rebuilt.to_rpc_payload()[1]


class _FailingResults(InMemoryPipelineResultsRepository):
    async def load_reusable_artifacts(self, generation_id: UUID) -> Any:
        raise PersistenceError("caído")


async def test_read_failure_is_a_retryable_stage_error(store: InMemoryStore) -> None:
    with pytest.raises(StageError) as p1_error:
        await _p1_stage(store, _FailingResults(store)).run(_context(uuid4()))
    assert p1_error.value.code == PersistenceError.code and p1_error.value.retryable

    working = InMemoryPipelineResultsRepository(store)
    source_id = uuid4()
    original, _ = _p1_stage(store, working).segment(DOCUMENT)
    await working.persist_p1_user_stories(source_id, original.to_rpc_payload())
    context = _context(source_id)
    await _p1_stage(store, working).run(context)
    p2 = RequirementsStage(
        llm_client=FakeLlmClient(), prompt_resolver=lambda _: pytest.fail("no debe resolver prompts"),
        results=_FailingResults(store), config=build_p2_config(make_settings(llm_model="m")),
    )
    with pytest.raises(StageError) as p2_error:
        await p2.run(context)
    assert p2_error.value.code == PersistenceError.code and context.p2_output is None


# Adaptador Supabase ---------------------------------------------------------------------------
class _Query:
    """Imita lo que se usa de PostgREST: filtro, orden, `range` y un tope de filas del servidor."""

    def __init__(self, rows: list[dict[str, Any]], max_rows: int) -> None:
        self._rows, self._max_rows = rows, max_rows

    def select(self, *_: Any, **__: Any) -> "_Query":
        return self

    def eq(self, column: str, value: str) -> "_Query":
        return _Query([row for row in self._rows if row[column] == value], self._max_rows)

    def order(self, _: str) -> "_Query":
        return self

    def range(self, start: int, end: int) -> "_Query":
        self._window = (start, min(end + 1, start + self._max_rows))
        return self

    def execute(self) -> SimpleNamespace:
        return SimpleNamespace(data=self._rows[slice(*self._window)], count=len(self._rows))


class _Client:
    def __init__(self, tables: dict[str, list[dict[str, Any]]], max_rows: int = 1000) -> None:
        self._tables, self._max_rows = tables, max_rows

    def table(self, name: str) -> _Query:
        return _Query(self._tables.get(name, []), self._max_rows)


def _tables(gid: UUID, stories: int) -> dict[str, list[dict[str, Any]]]:
    owner = {"generation_id": str(gid)}
    return {
        "user_stories": [
            {**owner, "id": f"s{n}", "code": f"HU-{n:04d}", "position": stories - n or None, "original_text": "t", "role": None,
             "action": "a", "goal": None, "validation_status": "valid", "classification": "candidata_funcional",
             "classification_rationale": "r", "clarification_items": None}
            for n in range(1, stories + 1)
        ],
        "functional_requirements": [
            {**owner, "id": "r2", "code": "RF-002", "description": "dos", "source_text": None},
            {**owner, "id": "r1", "code": "RF-001", "description": "uno", "source_text": "x"},
        ],
        "user_story_requirements": [
            {**owner, "user_story_id": f"s{n}", "requirement_id": "r1"} for n in range(stories, 0, -1)
        ] + [{**owner, "user_story_id": "s1", "requirement_id": "r2"}],
    }


@pytest.mark.parametrize("max_rows", [1000, 400])
async def test_supabase_reads_every_page_and_orders(max_rows: int) -> None:
    gid = uuid4()
    repo = SupabasePipelineResultsRepository(_Client(_tables(gid, 1500), max_rows))  # type: ignore[arg-type]

    artifacts = await repo.load_reusable_artifacts(gid)

    assert artifacts is not None
    assert len(artifacts.user_stories) == 1500
    assert [s.position for s in artifacts.user_stories] == [*range(1, 1500), None]
    assert artifacts.user_stories[0].objective == "a" and artifacts.user_stories[0].clarification_items == ()
    assert [r.code for r in artifacts.requirements] == ["RF-001", "RF-002"]
    assert len(artifacts.requirements[0].user_story_codes) == 1500
    assert artifacts.requirements[1].user_story_codes == ("HU-0001",)
    assert await repo.load_reusable_artifacts(uuid4()) is None


async def test_supabase_dangling_link_and_api_error_are_persistence_errors() -> None:
    gid = uuid4()
    tables = _tables(gid, 1)
    tables["user_story_requirements"][0]["user_story_id"] = "borrada"
    with pytest.raises(PersistenceError) as dangling:
        await SupabasePipelineResultsRepository(_Client(tables)).load_reusable_artifacts(gid)  # type: ignore[arg-type]
    assert dangling.value.details["reason"] == "dangling_link"

    class Broken:
        def table(self, _: str) -> Any:
            raise APIError({"code": "42501", "message": "permiso denegado"})

    with pytest.raises(PersistenceError) as denied:
        await SupabasePipelineResultsRepository(Broken()).load_reusable_artifacts(gid)  # type: ignore[arg-type]
    assert denied.value.details["sql_code"] == "42501"
