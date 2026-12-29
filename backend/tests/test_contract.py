"""Las respuestas cumplen los esquemas de `docs/openapi.yaml` (criterio 10)."""

from pathlib import Path
from uuid import uuid4

import pytest
import yaml
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012

from ai_service.schemas.generations import GenerationStatus, StageKey, StageStatus
from tests.conftest import DOCUMENT_ID, ClientFactory
from tests.factories import add_generation

SPEC_PATH = Path(__file__).resolve().parents[1] / "docs" / "openapi.yaml"
SPEC_URI = "urn:testgen:openapi"
URL = "/api/v1/generations"
DOCUMENTS_URL = "/api/v1/documents"


@pytest.fixture(scope="module")
def validate():
    spec = yaml.safe_load(SPEC_PATH.read_text(encoding="utf-8"))
    registry = Registry().with_resource(SPEC_URI, Resource.from_contents(spec, default_specification=DRAFT202012))

    def _validate(instance: object, schema_name: str) -> None:
        schema = {"$ref": f"{SPEC_URI}#/components/schemas/{schema_name}"}
        validator = Draft202012Validator(
            schema, registry=registry, format_checker=Draft202012Validator.FORMAT_CHECKER
        )
        errors = sorted(validator.iter_errors(instance), key=lambda e: list(e.path))
        assert not errors, "\n".join(f"{list(e.path)}: {e.message}" for e in errors)

    return _validate


def test_health_contract(client: TestClient, validate) -> None:
    validate(client.get("/api/v1/health").json(), "Health")


def test_generation_contracts(client: TestClient, validate) -> None:
    created = client.post(URL, json={"document_id": str(DOCUMENT_ID)})
    validate(created.json(), "Generation")

    validate(client.get(f"{URL}/{created.json()['id']}").json(), "Generation")
    validate(client.get(URL).json(), "GenerationList")


def test_document_contracts(client: TestClient, validate) -> None:
    created = client.post(DOCUMENTS_URL, files={"file": ("notas.txt", b"Como usuario quiero...", "text/plain")})
    assert created.status_code == 201
    validate(created.json(), "Document")

    validate(client.get(f"{DOCUMENTS_URL}/{created.json()['id']}").json(), "Document")
    validate(client.get(DOCUMENTS_URL).json(), "DocumentList")


def test_failed_generation_contract(client_factory: ClientFactory, validate) -> None:
    client = client_factory(pipeline_stub_fail_at_stage="p2")
    generation_id = client.post(URL, json={"document_id": str(DOCUMENT_ID)}).json()["id"]
    validate(client.get(f"{URL}/{generation_id}").json(), "Generation")


def test_cancelled_generation_contract(client: TestClient, store, validate) -> None:
    active = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.RUNNING)
    response = client.post(f"{URL}/{active}/cancel")
    assert response.status_code == 202
    validate(response.json(), "Generation")

    cancelled = add_generation(
        store, document_id=DOCUMENT_ID, status=GenerationStatus.CANCELLED,
        stage_statuses={StageKey.P1: StageStatus.COMPLETED, StageKey.P2: StageStatus.CANCELLED},
    )
    validate(client.get(f"{URL}/{cancelled}").json(), "Generation")
    conflict = client.post(f"{URL}/{cancelled}/cancel")
    assert conflict.status_code == 409
    validate(conflict.json(), "Error")


def test_status_enums_match_the_spec() -> None:
    schemas = yaml.safe_load(SPEC_PATH.read_text(encoding="utf-8"))["components"]["schemas"]
    assert schemas["GenerationStatus"]["enum"] == [status.value for status in GenerationStatus]
    assert schemas["StageStatus"]["enum"] == [status.value for status in StageStatus]


def test_error_contracts(client: TestClient, store, validate) -> None:
    active = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.RUNNING)
    responses = [
        client.post(URL, json={}),
        client.get(URL, params={"limit": 0}),
        client.get(f"{URL}/no-es-uuid"),
        client.post(URL, json={"document_id": str(uuid4())}),
        client.get(f"{URL}/{uuid4()}"),
        client.delete(f"{URL}/{active}"),
        client.get(f"{URL}/{uuid4()}/events"),
        client.post(DOCUMENTS_URL, files={"file": ("vacio.txt", b"", "text/plain")}),
        client.post(DOCUMENTS_URL, files={"file": ("imagen.png", b"png", "image/png")}),
        client.get(f"{DOCUMENTS_URL}/{uuid4()}"),
        client.delete(f"{DOCUMENTS_URL}/{DOCUMENT_ID}"),
    ]
    assert [r.status_code for r in responses] == [400, 400, 400, 404, 404, 409, 501, 400, 415, 404, 409]
    for response in responses:
        validate(response.json(), "Error")


def test_reuse_source_contracts(client: TestClient, store, validate) -> None:
    """F12-02: `reuse_from_generation_id` y sus errores 404/409 cumplen el YAML."""
    from ai_service.schemas.generations import CreateGenerationRequest

    body = {"document_id": str(DOCUMENT_ID), "reuse_from_generation_id": str(uuid4())}
    validate(body, "CreateGenerationRequest")
    spec = yaml.safe_load(SPEC_PATH.read_text(encoding="utf-8"))
    schema = spec["components"]["schemas"]["CreateGenerationRequest"]
    assert set(schema["properties"]) == set(CreateGenerationRequest.model_fields)
    assert schema["required"] == ["document_id"] and schema["additionalProperties"] is False

    missing = client.post(URL, json=body)
    not_ready = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    invalid = client.post(URL, json={**body, "reuse_from_generation_id": str(not_ready)})
    assert (missing.status_code, invalid.status_code) == (404, 409)
    for response, component in ((missing, "ReuseSourceNotFound"), (invalid, "ReuseSourceInvalid")):
        validate(response.json(), "Error")
        declared = spec["paths"][URL]["post"]["responses"][str(response.status_code)]
        assert declared == {"$ref": f"#/components/responses/{component}"}


def test_stage_metadata_contract(store, validate) -> None:
    from ai_service.schemas.generations import LlmRun, StageWarning
    from ai_service.services.generations import to_generation

    generation_id = add_generation(
        store, document_id=DOCUMENT_ID, status=GenerationStatus.COMPLETED,
        stage_statuses={StageKey.P2: StageStatus.COMPLETED, StageKey.P7: StageStatus.FAILED},
    )
    record = store.generations[generation_id]
    record.stages[1].warnings = [StageWarning(code="NO_REQUIREMENTS_EXTRACTED", message="Sin requisitos.")]
    record.stages[1].llm_runs = [LlmRun(provider="fake", model="m", prompt_version="v1", attempts=2, unit_id=None)]
    record.stages[1].runtime_info = {"model": "m"}
    record.stages[6].error_code = "INTERNAL_ERROR"
    record.stages[6].error_message = "La etapa falló."

    validate(to_generation(record).model_dump(mode="json"), "Generation")


def test_results_contracts(client: TestClient, store, validate) -> None:
    """F12-01: las respuestas 200 de los GET de resultados cumplen sus esquemas del YAML."""
    from tests.test_results_api import seed_results

    seeded = seed_results(store)
    base = f"{URL}/{seeded.generation_id}"
    requirement_id = str(seeded.requirements["RF-001"])
    checks = [
        (f"{base}/user-stories", {}, "UserStoryList"),
        (f"{base}/requirements", {}, "RequirementList"),
        (f"{base}/clusters", {}, "ClusterList"),
        (f"{base}/test-cases", {}, "TestCaseList"),
        (f"{base}/test-cases", {"requirement_id": requirement_id}, "TestCaseList"),
        (f"{base}/test-cases/{seeded.cases['CP-001']}", {}, "TestCase"),
        (f"{base}/test-cases/{seeded.cases['CP-002']}", {}, "TestCase"),
        (f"{base}/results-bundle", {}, "ResultsBundle"),
        (f"{base}/traceability", {}, "TraceabilityList"),
        (f"{base}/traceability", {"covered": "false", "relation_status": "pending"}, "TraceabilityList"),
    ]
    for path, params, schema_name in checks:
        response = client.get(path, params=params)
        assert response.status_code == 200, path
        validate(response.json(), schema_name)


def test_empty_results_contracts(client: TestClient, store, validate) -> None:
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    base = f"{URL}/{generation_id}"
    for suffix, schema_name in (
        ("user-stories", "UserStoryList"),
        ("requirements", "RequirementList"),
        ("clusters", "ClusterList"),
        ("test-cases", "TestCaseList"),
        ("results-bundle", "ResultsBundle"),
        ("traceability", "TraceabilityList"),
    ):
        validate(client.get(f"{base}/{suffix}").json(), schema_name)


def test_results_error_contracts(client: TestClient, store, validate) -> None:
    generation_id = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    responses = [
        client.get(f"{URL}/{uuid4()}/user-stories"),
        client.get(f"{URL}/{generation_id}/test-cases/{uuid4()}"),
        client.get(f"{URL}/{generation_id}/traceability", params={"limit": 101}),
        client.get(f"{URL}/no-es-uuid/clusters"),
        client.get(f"{URL}/{uuid4()}/results-bundle"),
    ]
    assert [r.status_code for r in responses] == [404, 404, 400, 400, 404]
    for response in responses:
        validate(response.json(), "Error")


def test_unauthorized_contract(client_factory: ClientFactory, validate) -> None:
    """F13-01: el 401 cumple el esquema `Error` del contrato."""
    client = client_factory(access_token="test-access-token-123")
    for response in (client.get(URL), client.get(DOCUMENTS_URL), client.get(f"{URL}/{uuid4()}/traceability")):
        assert response.status_code == 401
        validate(response.json(), "Error")
        assert response.json()["error"]["code"] == "UNAUTHORIZED"


def test_security_scheme_in_spec(client: TestClient) -> None:
    spec = yaml.safe_load(SPEC_PATH.read_text(encoding="utf-8"))
    assert spec["components"]["securitySchemes"]["bearerAuth"] == {
        **spec["components"]["securitySchemes"]["bearerAuth"], "type": "http", "scheme": "bearer"
    }
    assert spec["security"] == [{"bearerAuth": []}]
    assert spec["paths"]["/api/v1/health"]["get"]["security"] == []
    assert spec["paths"]["/api/v1/health/components"]["get"]["security"] == []

    # Operaciones con handler (las del app real), salvo Health: las 18 protegidas llevan 401.
    implemented = {
        (path, method)
        for path, item in client.app.openapi()["paths"].items()
        for method in item
    }
    protected = {op for op in implemented if not op[0].startswith("/api/v1/health")}
    assert len(protected) == 18
    assert [op for op in sorted(protected) if "401" not in spec["paths"][op[0]][op[1]]["responses"]] == []
    assert all("security" not in spec["paths"][path][method] for path, method in protected)
