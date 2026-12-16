"""`GET /api/v1/health/components`: reporte del arranque, sin secretos (F9-01 §6.3).

La regresión de `/health` ya la cubren `test_contract.py`, `test_generations_api.py` y
`test_http_errors_and_cors.py`; aquí solo lo nuevo.
"""

import json
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_service.clients.clustering_fake import FakeClusteringClient
from ai_service.clients.embeddings_fake import FakeEmbeddingsClient
from ai_service.clients.extractor_fake import FakeDocumentExtractor
from ai_service.main import create_app
from ai_service.repositories.in_memory import (
    InMemoryDocumentsRepository,
    InMemoryGenerationsRepository,
    InMemoryPipelineResultsRepository,
    InMemoryStore,
)
from tests.conftest import make_settings
from tests.test_contract import validate  # noqa: F401  (fixture: valida contra docs/openapi.yaml)
from tests.test_startup_checks import FakeSupabaseClient

URL = "/api/v1/health/components"
SERVICE_KEY = "marca-service-role-123"
LLM_KEY = "marca-llm-key-456"


def _app_building_supabase_and_llm(monkeypatch: pytest.MonkeyPatch, supabase: FakeSupabaseClient, **overrides: Any) -> FastAPI:
    """El lifespan construye Supabase (fake) y el LLM OpenAI (factory, sin red); el resto, fakes."""
    monkeypatch.setattr("ai_service.clients.supabase.create_supabase_client", lambda settings: supabase)
    store = InMemoryStore()
    values: dict[str, Any] = {
        "pipeline_stages": "real", "llm_model": "m", "llm_provider": "openai", "llm_api_key": LLM_KEY,
        "supabase_url": "https://proyecto.supabase.co", "supabase_service_role_key": SERVICE_KEY, **overrides,
    }
    return create_app(
        make_settings(**values),
        generations_repository=InMemoryGenerationsRepository(store),
        documents_repository=InMemoryDocumentsRepository(store),
        pipeline_results_repository=InMemoryPipelineResultsRepository(store),
        embeddings_client=FakeEmbeddingsClient(),
        clustering_client=FakeClusteringClient(),
        extractor=FakeDocumentExtractor(),
    )


def test_returns_startup_report(client: TestClient, validate: Any) -> None:  # noqa: F811
    response = client.get(URL)

    assert response.status_code == 200
    body = response.json()
    validate(body, "StartupReport")
    assert (body["status"], body["mode"]) == ("ok", "soft")
    assert body["components"] == []  # todo inyectado por conftest: nada que verificar
    assert client.app.state.startup_report.model_dump(mode="json") == body


def test_report_is_cached_from_startup(monkeypatch: pytest.MonkeyPatch, validate: Any) -> None:  # noqa: F811
    supabase = FakeSupabaseClient()
    with TestClient(_app_building_supabase_and_llm(monkeypatch, supabase)) as client:
        calls_after_startup = len(supabase.calls)
        first = client.get(URL).json()
        second = client.get(URL).json()

    validate(first, "StartupReport")
    assert first == second
    assert len(supabase.calls) == calls_after_startup  # sin red por petición (D-5)
    assert [(c["name"], c["status"]) for c in first["components"]] == [
        ("supabase_db", "ok"), ("supabase_storage", "ok"), ("llm", "config_only")
    ]


def test_off_mode_returns_skipped(monkeypatch: pytest.MonkeyPatch, validate: Any) -> None:  # noqa: F811
    supabase = FakeSupabaseClient()
    with TestClient(_app_building_supabase_and_llm(monkeypatch, supabase, startup_checks="off")) as client:
        body = client.get(URL).json()

    validate(body, "StartupReport")
    assert body["mode"] == "off"
    assert {c["status"] for c in body["components"]} == {"skipped"}
    assert supabase.calls == []


def test_payload_has_no_secrets(monkeypatch: pytest.MonkeyPatch, validate: Any) -> None:  # noqa: F811
    # Un error que arrastra la clave en su mensaje: el reporte la tacha.
    supabase = FakeSupabaseClient(db_error=RuntimeError(f"401 Invalid API key {SERVICE_KEY}"))
    with TestClient(_app_building_supabase_and_llm(monkeypatch, supabase)) as client:
        response = client.get(URL)  # sin cabecera ni cookie especial (D-6)

    body = response.json()
    validate(body, "StartupReport")
    assert body["status"] == "degraded"
    raw = json.dumps(body)
    assert SERVICE_KEY not in raw
    assert LLM_KEY not in raw
    assert "***" in raw


def test_payload_has_no_access_token_nor_gateway_headers(monkeypatch: pytest.MonkeyPatch, validate: Any) -> None:  # noqa: F811
    """F13-01 §6.6: `ACCESS_TOKEN` y las cabeceras de sesión de los gateways se tachan igual."""
    token, llm_session, emb_session = "test-access-token-123", "sess_secreta", "sess_emb_secreta"
    supabase = FakeSupabaseClient(db_error=RuntimeError(f"fallo {token} {llm_session} {emb_session}"))
    app = _app_building_supabase_and_llm(
        monkeypatch, supabase, access_token=token,
        llm_extra_headers={"x-opencode-session": llm_session},
        embeddings_extra_headers={"x-opencode-session": emb_session},
    )
    with TestClient(app) as client:
        response = client.get(URL)  # público también con ACCESS_TOKEN definido (D-2)

    assert response.status_code == 200
    body = response.json()
    validate(body, "StartupReport")
    raw = json.dumps(body)
    for secret in (token, llm_session, emb_session):
        assert secret not in raw
    assert "***" in raw
