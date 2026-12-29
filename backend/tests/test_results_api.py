"""F12-01 y d-13: los GET de lectura de resultados sobre el fake en memoria (§6 del issue)."""

import asyncio
from dataclasses import dataclass
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from ai_service.repositories.in_memory import InMemoryPipelineResultsRepository, InMemoryStore
from ai_service.repositories.supabase_results import SupabaseResultsRepository
from ai_service.schemas.generations import GenerationStatus
from tests.conftest import DOCUMENT_ID, make_settings
from tests.factories import add_generation

URL = "/api/v1/generations"
LIST_ENDPOINTS = ("user-stories", "requirements", "test-cases", "traceability")


@dataclass
class Seeded:
    generation_id: UUID
    stories: dict[str, UUID]
    requirements: dict[str, UUID]
    clusters: dict[str, UUID]
    cases: dict[str, UUID]


def seed_results(store: InMemoryStore, status: GenerationStatus = GenerationStatus.COMPLETED) -> Seeded:
    """Siembra por las RPC del fake: 3 HU (una sin `position`), 3 RF, 2 clústeres + 1 RF sin
    clúster, 3 CP con pasos y vínculos (validated / pending / rejected).

    Vínculos RF–CP: CP-001→RF-001 `validated`; CP-002→RF-002 `pending`;
    CP-003→RF-001 `rejected` y RF-002 `pending`. RF-003 queda sin clúster y sin CP.
    """
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=status)
    stories = {code: uuid4() for code in ("HU-001", "HU-002", "HU-003")}
    requirements = {code: uuid4() for code in ("RF-001", "RF-002", "RF-003")}
    clusters = {"A": uuid4(), "B": uuid4()}
    cases = {code: uuid4() for code in ("CP-001", "CP-002", "CP-003")}
    repo = InMemoryPipelineResultsRepository(store)

    async def _persist() -> None:
        await repo.persist_p1_user_stories(
            generation_id,
            [
                {"id": str(stories["HU-001"]), "code": "HU-001", "position": 2, "original_text": "Como admin quiero A",
                 "role": "admin", "action": "A", "goal": None, "validation_status": "valid"},
                {"id": str(stories["HU-002"]), "code": "HU-002", "position": 1, "original_text": "Como usuario quiero B",
                 "role": "usuario", "action": "B", "goal": "C", "validation_status": "valid_with_warnings"},
                {"id": str(stories["HU-003"]), "code": "HU-003", "position": None, "original_text": "texto suelto",
                 "role": None, "action": None, "goal": None, "validation_status": "invalid"},
            ],
        )
        await repo.persist_p2_requirements(
            generation_id,
            {
                "classifications": [
                    {"user_story_code": "HU-001", "classification": "candidata_funcional",
                     "classification_rationale": "Funcional.", "clarification_items": []},
                    {"user_story_code": "HU-002", "classification": "candidata_funcional",
                     "classification_rationale": "Funcional.", "clarification_items": ["¿Qué es C?"]},
                ],
                "requirements": [
                    {"id": str(requirements["RF-001"]), "code": "RF-001", "description": "El sistema hace A.",
                     "source_text": "quiero A", "user_story_codes": ["HU-001", "HU-002"]},
                    {"id": str(requirements["RF-002"]), "code": "RF-002", "description": "El sistema hace B.",
                     "source_text": None, "user_story_codes": ["HU-002"]},
                    {"id": str(requirements["RF-003"]), "code": "RF-003", "description": "El sistema hace C.",
                     "source_text": None, "user_story_codes": ["HU-001"]},
                ],
            },
        )
        await repo.persist_p4_clusters(
            generation_id,
            {
                "clusters": [
                    {"id": str(clusters["A"]), "name": "Cluster 0", "description": None, "cluster_label": 0,
                     "assignments": [{"requirement_code": "RF-001", "similarity_to_centroid": 0.91}]},
                    {"id": str(clusters["B"]), "name": "Cluster 1", "description": None, "cluster_label": 1,
                     "assignments": [{"requirement_code": "RF-002", "similarity_to_centroid": None}]},
                ],
                "unassigned_requirement_codes": ["RF-003"],
            },
        )
        await repo.persist_p6_unit(
            generation_id,
            {
                "test_cases": [
                    {"id": str(cases["CP-001"]), "code": "CP-001", "title": "Hace A", "objective": "Verificar A",
                     "preconditions": ["Usuario activo"], "test_data": {"inputs": {"campo": "valor"}},
                     "expected_result": "A hecho",
                     "steps": [
                         {"step_number": 2, "action": "Pulsar", "expected_result": "Se ve A"},
                         {"step_number": 1, "action": "Abrir", "expected_result": None},
                     ],
                     "requirement_codes": ["RF-001"]},
                    {"id": str(cases["CP-002"]), "code": "CP-002", "title": "Hace B", "objective": None,
                     "preconditions": [], "test_data": None, "expected_result": None,
                     "steps": [{"step_number": 1, "action": "Abrir B", "expected_result": None}],
                     "requirement_codes": ["RF-002"]},
                ]
            },
        )
        await repo.persist_p6_unit(
            generation_id,
            {
                "test_cases": [
                    {"id": str(cases["CP-003"]), "code": "CP-003", "title": "A y B", "objective": None,
                     "preconditions": [], "test_data": None, "expected_result": None,
                     "steps": [{"step_number": 1, "action": "Todo", "expected_result": None}],
                     "requirement_codes": ["RF-001", "RF-002"]},
                ]
            },
        )

    asyncio.run(_persist())
    # P6 deja todo `pending`; sin flujo de validación (PATCH propuesto) se fija el estado a mano.
    store.relation_statuses[generation_id] = {
        ("RF-001", "CP-001"): {"relation_status": "validated", "validation_method": "manual",
                               "validation_notes": "Revisado"},
        ("RF-001", "CP-003"): {"relation_status": "rejected", "validation_method": "manual",
                               "validation_notes": None},
    }
    return Seeded(generation_id, stories, requirements, clusters, cases)


@pytest.fixture
def seeded(store: InMemoryStore) -> Seeded:
    return seed_results(store)


def _codes(body: dict, key: str = "code") -> list:
    return [item[key] for item in body["items"]]


# 1. Vacío -----------------------------------------------------------------------------------
def test_empty_generation_returns_empty_lists(client: TestClient, store: InMemoryStore) -> None:
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)

    for endpoint in LIST_ENDPOINTS:
        response = client.get(f"{URL}/{generation_id}/{endpoint}")
        assert response.status_code == 200, endpoint
        assert response.json() == {"items": [], "pagination": {"limit": 20, "offset": 0, "total": 0}}

    clusters = client.get(f"{URL}/{generation_id}/clusters")
    assert clusters.status_code == 200
    assert clusters.json() == {"items": [], "unassigned_requirement_ids": []}

    missing = client.get(f"{URL}/{generation_id}/test-cases/{uuid4()}")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "TEST_CASE_NOT_FOUND"


def test_test_case_of_another_generation_is_not_found(client: TestClient, seeded: Seeded, store) -> None:
    other = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.COMPLETED)

    response = client.get(f"{URL}/{other}/test-cases/{seeded.cases['CP-001']}")

    assert response.status_code == 404
    assert response.json()["error"] == {
        "code": "TEST_CASE_NOT_FOUND",
        "message": "El caso de prueba indicado no existe en esta generación.",
        "details": {},
    }


# 2. Listas ----------------------------------------------------------------------------------
def test_user_stories_order_by_position_with_nulls_last(client: TestClient, seeded: Seeded) -> None:
    body = client.get(f"{URL}/{seeded.generation_id}/user-stories").json()

    assert _codes(body) == ["HU-002", "HU-001", "HU-003"]
    assert body["pagination"] == {"limit": 20, "offset": 0, "total": 3}
    by_code = {item["code"]: item for item in body["items"]}
    assert set(by_code["HU-001"]["requirement_ids"]) == {
        str(seeded.requirements["RF-001"]), str(seeded.requirements["RF-003"])
    }
    assert set(by_code["HU-002"]["requirement_ids"]) == {
        str(seeded.requirements["RF-001"]), str(seeded.requirements["RF-002"])
    }
    assert by_code["HU-002"]["clarification_items"] == ["¿Qué es C?"]
    # HU `invalid`, sin clasificar y sin RF: se lista igual.
    invalid = by_code["HU-003"]
    assert invalid["validation_status"] == "invalid"
    assert invalid["classification"] is None
    assert invalid["position"] is None
    assert invalid["requirement_ids"] == []


def test_requirements_carry_user_story_ids(client: TestClient, seeded: Seeded) -> None:
    body = client.get(f"{URL}/{seeded.generation_id}/requirements").json()

    assert _codes(body) == ["RF-001", "RF-002", "RF-003"]
    by_code = {item["code"]: item for item in body["items"]}
    assert set(by_code["RF-001"]["user_story_ids"]) == {str(seeded.stories["HU-001"]), str(seeded.stories["HU-002"])}
    assert by_code["RF-002"]["user_story_ids"] == [str(seeded.stories["HU-002"])]
    assert by_code["RF-001"]["source_text"] == "quiero A"


def test_clusters_with_requirements_and_unassigned(client: TestClient, seeded: Seeded) -> None:
    body = client.get(f"{URL}/{seeded.generation_id}/clusters").json()

    assert [item["name"] for item in body["items"]] == ["Cluster 0", "Cluster 1"]
    first = body["items"][0]
    assert first["id"] == str(seeded.clusters["A"])
    assert first["cluster_label"] == 0
    assert first["requirements"] == [
        {"requirement_id": str(seeded.requirements["RF-001"]), "code": "RF-001",
         "description": "El sistema hace A.", "similarity_to_centroid": 0.91}
    ]
    assert body["items"][1]["requirements"][0]["similarity_to_centroid"] is None
    assert body["unassigned_requirement_ids"] == [str(seeded.requirements["RF-003"])]


# 3. Casos de prueba -------------------------------------------------------------------------
def test_test_case_detail(client: TestClient, seeded: Seeded) -> None:
    response = client.get(f"{URL}/{seeded.generation_id}/test-cases/{seeded.cases['CP-001']}")

    assert response.status_code == 200
    body = response.json()
    assert body["code"] == "CP-001"
    assert body["preconditions"] == ["Usuario activo"]
    assert body["test_data"] == {"inputs": {"campo": "valor"}}
    assert [step["step_number"] for step in body["steps"]] == [1, 2]
    assert [step["action"] for step in body["steps"]] == ["Abrir", "Pulsar"]
    assert len({step["id"] for step in body["steps"]}) == 2
    assert body["steps_count"] == 2
    assert body["requirement_ids"] == [str(seeded.requirements["RF-001"])]
    assert body["requirements"] == [
        {"requirement_id": str(seeded.requirements["RF-001"]), "requirement_code": "RF-001",
         "relation_status": "validated", "validation_method": "manual", "validation_notes": "Revisado"}
    ]


def test_test_case_detail_pending_links(client: TestClient, seeded: Seeded) -> None:
    body = client.get(f"{URL}/{seeded.generation_id}/test-cases/{seeded.cases['CP-003']}").json()

    assert [(link["requirement_code"], link["relation_status"]) for link in body["requirements"]] == [
        ("RF-001", "rejected"), ("RF-002", "pending")
    ]
    assert body["requirements"][1]["validation_method"] is None


def test_test_cases_list_summary_and_filter(client: TestClient, seeded: Seeded) -> None:
    body = client.get(f"{URL}/{seeded.generation_id}/test-cases").json()

    assert _codes(body) == ["CP-001", "CP-002", "CP-003"]
    first = body["items"][0]
    assert first["steps_count"] == 2
    assert first["requirement_ids"] == [str(seeded.requirements["RF-001"])]
    assert "steps" not in first and "requirements" not in first
    assert body["items"][2]["requirement_ids"] == [
        str(seeded.requirements["RF-001"]), str(seeded.requirements["RF-002"])
    ]

    # Filtro por RF: relaciones en cualquier estado (CP-003 está `rejected` para RF-001).
    filtered = client.get(
        f"{URL}/{seeded.generation_id}/test-cases", params={"requirement_id": str(seeded.requirements["RF-001"])}
    ).json()
    assert _codes(filtered) == ["CP-001", "CP-003"]
    assert filtered["pagination"]["total"] == 2

    none = client.get(
        f"{URL}/{seeded.generation_id}/test-cases", params={"requirement_id": str(seeded.requirements["RF-003"])}
    ).json()
    assert none == {"items": [], "pagination": {"limit": 20, "offset": 0, "total": 0}}


# 4. Paginación ------------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("endpoint", "expected"),
    [
        ("user-stories", ["HU-002", "HU-001", "HU-003"]),
        ("requirements", ["RF-001", "RF-002", "RF-003"]),
        ("test-cases", ["CP-001", "CP-002", "CP-003"]),
        ("traceability", ["RF-001", "RF-002", "RF-003"]),
    ],
)
def test_pagination_walks_all_rows(client: TestClient, seeded: Seeded, endpoint: str, expected: list[str]) -> None:
    seen = []
    for offset in range(len(expected) + 1):
        body = client.get(f"{URL}/{seeded.generation_id}/{endpoint}", params={"limit": 1, "offset": offset}).json()
        assert body["pagination"] == {"limit": 1, "offset": offset, "total": len(expected)}
        items = body["items"]
        seen += [item["requirement"]["code"] if endpoint == "traceability" else item["code"] for item in items]
    assert seen == expected


@pytest.mark.parametrize("endpoint", LIST_ENDPOINTS)
@pytest.mark.parametrize("params", [{"limit": 101}, {"limit": 0}, {"offset": -1}, {"limit": "x"}])
def test_pagination_bounds(client: TestClient, seeded: Seeded, endpoint: str, params: dict) -> None:
    response = client.get(f"{URL}/{seeded.generation_id}/{endpoint}", params=params)

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize(
    "path",
    [
        "no-es-uuid/user-stories",
        "no-es-uuid/requirements",
        "no-es-uuid/clusters",
        "no-es-uuid/test-cases",
        "no-es-uuid/traceability",
        f"{uuid4()}/test-cases/no-es-uuid",
    ],
)
def test_invalid_uuid_is_400(client: TestClient, path: str) -> None:
    response = client.get(f"{URL}/{path}")

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_invalid_filters_are_400(client: TestClient, seeded: Seeded) -> None:
    base = f"{URL}/{seeded.generation_id}"
    responses = [
        client.get(f"{base}/test-cases", params={"requirement_id": "x"}),
        client.get(f"{base}/traceability", params={"relation_status": "approved"}),
        client.get(f"{base}/traceability", params={"covered": "quizas"}),
    ]
    assert [r.status_code for r in responses] == [400, 400, 400]


# 5. Trazabilidad ----------------------------------------------------------------------------
def test_traceability_rows_and_covered(client: TestClient, seeded: Seeded) -> None:
    body = client.get(f"{URL}/{seeded.generation_id}/traceability").json()

    assert [item["requirement"]["code"] for item in body["items"]] == ["RF-001", "RF-002", "RF-003"]
    rows = {item["requirement"]["code"]: item for item in body["items"]}
    assert rows["RF-001"]["covered"] is True  # validated (+ rejected)
    assert rows["RF-002"]["covered"] is False  # solo pending
    assert rows["RF-003"]["covered"] is False  # sin CP

    first = rows["RF-001"]
    assert first["requirement"] == {
        "id": str(seeded.requirements["RF-001"]), "code": "RF-001", "description": "El sistema hace A."
    }
    assert first["user_stories"] == [
        {"id": str(seeded.stories["HU-001"]), "code": "HU-001"},
        {"id": str(seeded.stories["HU-002"]), "code": "HU-002"},
    ]
    assert first["test_cases"] == [
        {"id": str(seeded.cases["CP-001"]), "code": "CP-001", "title": "Hace A", "relation_status": "validated",
         "validation_method": "manual", "validation_notes": "Revisado"},
        {"id": str(seeded.cases["CP-003"]), "code": "CP-003", "title": "A y B", "relation_status": "rejected",
         "validation_method": "manual", "validation_notes": None},
    ]
    assert rows["RF-003"]["test_cases"] == []


@pytest.mark.parametrize(
    ("params", "expected"),
    [
        ({"covered": "false"}, ["RF-002", "RF-003"]),
        ({"covered": "true"}, ["RF-001"]),
        ({"relation_status": "pending"}, ["RF-002"]),
        ({"relation_status": "validated"}, ["RF-001"]),
        ({"relation_status": "rejected"}, ["RF-001"]),
        ({"covered": "false", "relation_status": "pending"}, ["RF-002"]),
        ({"covered": "true", "relation_status": "pending"}, []),
    ],
)
def test_traceability_filters(client: TestClient, seeded: Seeded, params: dict, expected: list[str]) -> None:
    body = client.get(f"{URL}/{seeded.generation_id}/traceability", params=params).json()

    assert [item["requirement"]["code"] for item in body["items"]] == expected
    assert body["pagination"]["total"] == len(expected)


def test_traceability_filtered_pagination_total(client: TestClient, seeded: Seeded) -> None:
    body = client.get(
        f"{URL}/{seeded.generation_id}/traceability", params={"covered": "false", "limit": 1, "offset": 1}
    ).json()

    assert [item["requirement"]["code"] for item in body["items"]] == ["RF-003"]
    assert body["pagination"] == {"limit": 1, "offset": 1, "total": 2}


# 6. Parcial ---------------------------------------------------------------------------------
@pytest.mark.parametrize("status", [GenerationStatus.FAILED, GenerationStatus.RUNNING])
def test_partial_results_are_returned(client: TestClient, store: InMemoryStore, status: GenerationStatus) -> None:
    seeded = seed_results(store, status=status)

    for endpoint, total in (("user-stories", 3), ("requirements", 3), ("test-cases", 3), ("traceability", 3)):
        response = client.get(f"{URL}/{seeded.generation_id}/{endpoint}")
        assert response.status_code == 200
        assert response.json()["pagination"]["total"] == total
    assert len(client.get(f"{URL}/{seeded.generation_id}/clusters").json()["items"]) == 2
    assert client.get(f"{URL}/{seeded.generation_id}/test-cases/{seeded.cases['CP-002']}").status_code == 200


def test_generation_without_clustering_has_empty_clusters(client: TestClient, store: InMemoryStore) -> None:
    seeded = seed_results(store)
    store.clusters.pop(seeded.generation_id)
    store.cluster_requirements.pop(seeded.generation_id)
    store.unassigned_requirements.pop(seeded.generation_id)

    assert client.get(f"{URL}/{seeded.generation_id}/clusters").json() == {
        "items": [], "unassigned_requirement_ids": []
    }


# 6b. Paquete completo para exportar (d-13) ----------------------------------------------------
def test_results_bundle_matches_the_other_endpoints(client: TestClient, seeded: Seeded) -> None:
    base = f"{URL}/{seeded.generation_id}"
    summaries = client.get(f"{base}/test-cases").json()["items"]

    response = client.get(f"{base}/results-bundle")

    assert response.status_code == 200
    assert response.json() == {
        "generation_id": str(seeded.generation_id),
        "user_stories": client.get(f"{base}/user-stories").json()["items"],
        "requirements": client.get(f"{base}/requirements").json()["items"],
        "test_cases": [client.get(f"{base}/test-cases/{case['id']}").json() for case in summaries],
        "clusters": client.get(f"{base}/clusters").json(),
    }
    assert [case["code"] for case in response.json()["test_cases"]] == ["CP-001", "CP-002", "CP-003"]


def test_results_bundle_of_empty_generation(client: TestClient, store: InMemoryStore) -> None:
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)

    response = client.get(f"{URL}/{generation_id}/results-bundle")

    assert response.status_code == 200
    assert response.json() == {
        "generation_id": str(generation_id),
        "user_stories": [],
        "requirements": [],
        "test_cases": [],
        "clusters": {"items": [], "unassigned_requirement_ids": []},
    }


class _RpcClient:
    """Cliente Supabase mínimo: responde `data` a cualquier RPC y anota las llamadas."""

    def __init__(self, data: object) -> None:
        self._data = data
        self.calls: list[tuple[str, dict]] = []

    def rpc(self, name: str, params: dict) -> "_RpcClient":
        self.calls.append((name, params))
        return self

    def execute(self) -> SimpleNamespace:
        return SimpleNamespace(data=self._data)


@pytest.mark.parametrize("data", [None, {"user_stories": []}])
def test_supabase_repository_exports_with_a_single_rpc(data: object) -> None:
    client = _RpcClient(data)
    generation_id = uuid4()

    result = asyncio.run(SupabaseResultsRepository(client).export_generation_results(generation_id))

    assert result == data
    assert client.calls == [("export_generation_results", {"p_generation_id": str(generation_id)})]


def test_supabase_client_uses_http1_and_keeps_its_configuration(monkeypatch: pytest.MonkeyPatch) -> None:
    """D-7: la sesión PostgREST se comparte entre hilos y HTTP/2 no lo admite."""
    from supabase import create_client

    from ai_service.clients import supabase as module

    created = create_client("https://example.supabase.co", "test-key")
    default = created.postgrest.session
    options: dict = {}

    class RecordingSession(type(default)):
        def __init__(self, **kwargs: object) -> None:
            options.update(kwargs)
            super().__init__(**kwargs)

    default.__class__ = RecordingSession
    monkeypatch.setattr(module, "create_client", lambda url, key: created)
    settings = make_settings(supabase_url="https://example.supabase.co", supabase_service_role_key="test-key")

    session = module.create_supabase_client(settings).postgrest.session

    assert options["http2"] is False
    assert default.is_closed and not session.is_closed
    assert (session.base_url, session.timeout) == (default.base_url, default.timeout)
    assert session.headers["apikey"] == "test-key"


# 7. 404 transversal -------------------------------------------------------------------------
@pytest.mark.parametrize(
    "suffix", ["user-stories", "requirements", "clusters", "test-cases", "traceability", "results-bundle",
               f"test-cases/{uuid4()}"]
)
def test_unknown_generation_is_404(client: TestClient, suffix: str) -> None:
    response = client.get(f"{URL}/{uuid4()}/{suffix}")

    assert response.status_code == 404
    assert response.json() == {
        "error": {"code": "GENERATION_NOT_FOUND", "message": "La generación indicada no existe.", "details": {}}
    }


# Wiring -------------------------------------------------------------------------------------
def test_app_without_injected_results_repository_starts_empty(store: InMemoryStore) -> None:
    """`create_app` con repos inyectados y sin lector de resultados usa uno en memoria vacío."""
    from ai_service.clients.clustering_fake import FakeClusteringClient
    from ai_service.clients.embeddings_fake import FakeEmbeddingsClient
    from ai_service.clients.extractor_fake import FakeDocumentExtractor
    from ai_service.clients.llm_fake import FakeLlmClient
    from ai_service.main import create_app
    from ai_service.repositories.in_memory import InMemoryDocumentsRepository, InMemoryGenerationsRepository
    from tests.factories import FakeDocumentStorage

    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.COMPLETED)
    app = create_app(
        make_settings(),
        generations_repository=InMemoryGenerationsRepository(store),
        documents_repository=InMemoryDocumentsRepository(store),
        documents_storage=FakeDocumentStorage(),
        llm_client=FakeLlmClient(),
        embeddings_client=FakeEmbeddingsClient(),
        clustering_client=FakeClusteringClient(),
        extractor=FakeDocumentExtractor(),
    )
    with TestClient(app) as client:
        response = client.get(f"{URL}/{generation_id}/requirements")
    assert response.status_code == 200
    assert response.json()["pagination"]["total"] == 0


def test_openapi_exposes_operation_ids_and_tags(client: TestClient) -> None:
    paths = client.get("/openapi.json").json()["paths"]
    base = "/api/v1/generations/{generation_id}"
    expected = {
        f"{base}/user-stories": ("listUserStories", ["Results"]),
        f"{base}/requirements": ("listRequirements", ["Results"]),
        f"{base}/clusters": ("listClusters", ["Results"]),
        f"{base}/test-cases": ("listTestCases", ["Results"]),
        f"{base}/test-cases/{{test_case_id}}": ("getTestCase", ["Results"]),
        f"{base}/traceability": ("getTraceability", ["Traceability"]),
        f"{base}/results-bundle": ("getResultsBundle", ["Results"]),
    }
    for path, (operation_id, tags) in expected.items():
        operation = paths[path]["get"]
        assert operation["operationId"] == operation_id
        assert operation["tags"] == tags
