"""F13-01: acceso a la API con token Bearer compartido (`ACCESS_TOKEN`)."""

import json
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from ai_service.config import Settings
from ai_service.core.preflight import describe_settings_errors
from ai_service.core.startup_checks import secret_values
from tests.conftest import DOCUMENT_ID, ClientFactory, make_settings
from tests.test_contract import validate  # noqa: F401  (fixture: valida contra docs/openapi.yaml)

TOKEN = "test-access-token-123"
MISSING = UUID("00000000-0000-4000-8000-000000000001")
OTHER = UUID("00000000-0000-4000-8000-000000000002")
GEN = f"/api/v1/generations/{MISSING}"
TXT_FILE = {"file": ("notas.txt", b"Como usuario quiero entrar.", "text/plain")}

# (método, path, kwargs de la petición, status esperado con auth superada). Las 18 operaciones
# de documents (5), generations (6) y results (7); el store del conftest siembra DOCUMENT_ID.
PROTECTED: list[tuple[str, str, dict[str, Any], int]] = [
    ("POST", "/api/v1/documents", {"files": TXT_FILE}, 201),
    ("GET", "/api/v1/documents", {}, 200),
    ("GET", f"/api/v1/documents/{DOCUMENT_ID}", {}, 200),
    ("GET", f"/api/v1/documents/{MISSING}/download", {}, 404),
    ("DELETE", f"/api/v1/documents/{MISSING}", {}, 404),
    ("POST", "/api/v1/generations", {"json": {"document_id": str(DOCUMENT_ID)}}, 202),
    ("GET", "/api/v1/generations", {}, 200),
    ("GET", GEN, {}, 404),
    ("DELETE", GEN, {}, 404),
    ("POST", f"{GEN}/cancel", {}, 404),
    ("GET", f"{GEN}/events", {}, 501),
    ("GET", f"{GEN}/user-stories", {}, 404),
    ("GET", f"{GEN}/requirements", {}, 404),
    ("GET", f"{GEN}/clusters", {}, 404),
    ("GET", f"{GEN}/test-cases", {}, 404),
    ("GET", f"{GEN}/test-cases/{OTHER}", {}, 404),
    ("GET", f"{GEN}/traceability", {}, 404),
    ("GET", f"{GEN}/results-bundle", {}, 404),
]
IDS = [f"{method} {path}" for method, path, _, _ in PROTECTED]
BAD_HEADERS = [
    {},
    {"Authorization": "Bearer wrong-token"},
    {"Authorization": f"Basic {TOKEN}"},
    {"Authorization": "Bearer "},
    {"Authorization": f"Bearer  {TOKEN}"},  # dos espacios: no es `Bearer <token>`
    {"Authorization": TOKEN},
]


def _send(client: TestClient, method: str, path: str, kwargs: dict[str, Any], headers: dict[str, str]) -> Any:
    return client.request(method, path, headers=headers, **kwargs)


def _assert_unauthorized(response: Any) -> None:
    assert response.status_code == 401
    body = response.json()
    assert "detail" not in body
    assert body["error"]["code"] == "UNAUTHORIZED"
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]
    assert body["error"]["details"] == {}
    assert TOKEN not in response.text
    assert "www-authenticate" not in response.headers  # D-4


def test_inventory_covers_the_18_protected_operations() -> None:
    assert len(PROTECTED) == 18
    assert len({(method, path) for method, path, _, _ in PROTECTED}) == 18


# 1. Auth desactivada (regresión) -------------------------------------------------------------


def test_disabled_without_access_token(client: TestClient) -> None:
    assert client.get("/api/v1/documents").status_code == 200
    assert client.post("/api/v1/generations", json={"document_id": str(DOCUMENT_ID)}).status_code == 202
    assert client.get("/api/v1/health").status_code == 200
    assert client.get("/api/v1/health/components").status_code == 200


@pytest.mark.parametrize("access_token", [None, "", "   "])
def test_empty_access_token_means_disabled(access_token: str | None) -> None:
    assert make_settings(access_token=access_token).access_token is None


def test_access_token_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ACCESS_TOKEN", TOKEN)
    settings = make_settings()
    assert settings.access_token is not None
    assert settings.access_token.get_secret_value() == TOKEN
    assert TOKEN not in repr(settings)

    monkeypatch.setenv("ACCESS_TOKEN", "")
    assert make_settings().access_token is None


@pytest.mark.parametrize(("method", "path", "kwargs", "expected"), PROTECTED, ids=IDS)
def test_disabled_keeps_business_status(
    client_factory: ClientFactory, method: str, path: str, kwargs: dict[str, Any], expected: int
) -> None:
    response = _send(client_factory(), method, path, kwargs, {})
    assert response.status_code == expected


# 2. 401 en las 18 operaciones ----------------------------------------------------------------


@pytest.mark.parametrize(("method", "path", "kwargs", "expected"), PROTECTED, ids=IDS)
def test_protected_operations_reject_missing_or_wrong_token(
    client_factory: ClientFactory, method: str, path: str, kwargs: dict[str, Any], expected: int
) -> None:
    client = client_factory(access_token=TOKEN)
    for headers in BAD_HEADERS:
        _assert_unauthorized(_send(client, method, path, kwargs, headers))


def test_non_ascii_header_is_rejected_without_crash(client_factory: ClientFactory) -> None:
    client = client_factory(access_token=TOKEN)
    response = client.get("/api/v1/documents", headers={"Authorization": "Bearer clave-ñ".encode()})
    _assert_unauthorized(response)


def test_rejected_requests_have_no_side_effects(client_factory: ClientFactory, store: Any) -> None:
    client = client_factory(access_token=TOKEN)
    documents_before = set(store.documents)
    _assert_unauthorized(client.post("/api/v1/documents", files=TXT_FILE))
    _assert_unauthorized(client.post("/api/v1/generations", json={"document_id": str(DOCUMENT_ID)}))
    _assert_unauthorized(client.delete(f"/api/v1/documents/{DOCUMENT_ID}"))
    assert set(store.documents) == documents_before
    assert store.generations == {}


# 3. Token válido -----------------------------------------------------------------------------


@pytest.mark.parametrize(("method", "path", "kwargs", "expected"), PROTECTED, ids=IDS)
def test_valid_token_keeps_business_status(
    client_factory: ClientFactory, method: str, path: str, kwargs: dict[str, Any], expected: int
) -> None:
    client = client_factory(access_token=TOKEN)
    for scheme in ("Bearer", "bearer"):
        response = _send(client, method, path, kwargs, {"Authorization": f"{scheme} {TOKEN}"})
        if method in {"POST", "DELETE"} and scheme == "bearer":
            continue  # las mutaciones ya se aplicaron con el primer esquema
        assert response.status_code == expected, response.text
        assert response.status_code != 401


def test_valid_token_upload_and_download(client_factory: ClientFactory) -> None:
    client = client_factory(access_token=TOKEN)
    auth = {"Authorization": f"Bearer {TOKEN}"}
    created = client.post("/api/v1/documents", files=TXT_FILE, headers=auth)
    assert created.status_code == 201
    document_id = created.json()["id"]

    _assert_unauthorized(client.get(f"/api/v1/documents/{document_id}/download"))
    downloaded = client.get(f"/api/v1/documents/{document_id}/download", headers=auth)
    assert downloaded.status_code == 200
    assert downloaded.content == TXT_FILE["file"][1]

    assert client.get(f"/api/v1/generations/{MISSING}", headers=auth).json()["error"]["code"] == "GENERATION_NOT_FOUND"


# 4. Salud pública con token activo -----------------------------------------------------------


def test_health_is_public_with_access_token(client_factory: ClientFactory, validate: Any) -> None:  # noqa: F811
    client = client_factory(access_token=TOKEN)
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}

    components = client.get("/api/v1/health/components")
    assert components.status_code == 200
    validate(components.json(), "StartupReport")
    assert TOKEN not in components.text


# 5. Docs condicionadas -----------------------------------------------------------------------


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_docs_hidden_with_access_token(client_factory: ClientFactory, path: str) -> None:
    response = client_factory(access_token=TOKEN).get(path)
    assert response.status_code == 404
    body = response.json()
    assert "detail" not in body
    assert body["error"]["code"] == "NOT_FOUND"


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_docs_available_without_access_token(client: TestClient, path: str) -> None:
    assert client.get(path).status_code == 200


# 6. Sin secretos (pre-flight y redacción) ----------------------------------------------------


def test_secret_values_include_token_and_gateway_headers() -> None:
    settings = make_settings(
        access_token=TOKEN,
        llm_extra_headers={"x-opencode-session": "sess_secreta"},
        embeddings_extra_headers={"x-opencode-session": "sess_emb_secreta"},
    )
    values = secret_values(settings)
    assert {TOKEN, "sess_secreta", "sess_emb_secreta"} <= set(values)
    assert secret_values(make_settings()) == ()


@pytest.mark.parametrize("field", ["llm_extra_headers", "embeddings_extra_headers", "access_token"])
def test_preflight_never_echoes_secret_header_values(field: str) -> None:
    raw = "no-json-sess_cruda" if field != "access_token" else 12345
    with pytest.raises(ValidationError) as caught:
        Settings(_env_file=None, **{field: raw})
    (problem,) = describe_settings_errors(caught.value)
    assert problem.variable == field.upper()
    assert str(raw) not in problem.line and "valor=" not in problem.line


def test_unauthorized_body_does_not_leak_settings(client_factory: ClientFactory) -> None:
    client = client_factory(access_token=TOKEN, llm_extra_headers={"x-opencode-session": "sess_secreta"})
    response = client.get("/api/v1/documents", headers={"Authorization": "Bearer otro"})
    _assert_unauthorized(response)
    assert "sess_secreta" not in json.dumps(response.json())
