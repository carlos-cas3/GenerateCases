"""Lifespan instrumentado: logs por paso, modos soft/strict/off y regla de inyección (F9-01 §6.2)."""

import logging
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_service.clients.clustering_fake import FakeClusteringClient
from ai_service.clients.embeddings_fake import FakeEmbeddingsClient
from ai_service.clients.extractor_fake import FakeDocumentExtractor
from ai_service.clients.llm_fake import FakeLlmClient
from ai_service.core.errors import ConfigurationError, StartupCheckError
from ai_service.main import create_app
from ai_service.repositories.in_memory import (
    InMemoryDocumentsRepository,
    InMemoryGenerationsRepository,
    InMemoryPipelineResultsRepository,
    InMemoryStore,
)
from ai_service.schemas.generations import GenerationStatus
from tests.conftest import DOCUMENT_ID, ClientFactory, make_settings
from tests.factories import FakeDocumentStorage, add_generation
from tests.test_startup_checks import FakeSupabaseClient


class _BrokenRecoveryRepository(InMemoryGenerationsRepository):
    async def mark_interrupted(self, **kwargs: Any) -> list[Any]:
        raise RuntimeError("Supabase no respondió")


def _app(store: InMemoryStore, *, generations_repository: Any = None, inject_storage: bool = False, **overrides: Any) -> FastAPI:
    """App con P1–P6 reales y todo inyectado salvo Storage: el lifespan construye el cliente Supabase."""
    values: dict[str, Any] = {"pipeline_stages": "real", "llm_model": "m", **overrides}
    return create_app(
        make_settings(**values),
        generations_repository=generations_repository or InMemoryGenerationsRepository(store),
        documents_repository=InMemoryDocumentsRepository(store),
        documents_storage=FakeDocumentStorage() if inject_storage else None,
        pipeline_results_repository=InMemoryPipelineResultsRepository(store),
        llm_client=FakeLlmClient(),
        embeddings_client=FakeEmbeddingsClient(),
        clustering_client=FakeClusteringClient(),
        extractor=FakeDocumentExtractor(),
    )


@pytest.fixture
def supabase(monkeypatch: pytest.MonkeyPatch) -> FakeSupabaseClient:
    client = FakeSupabaseClient()
    monkeypatch.setattr("ai_service.clients.supabase.create_supabase_client", lambda settings: client)
    return client


def _messages(caplog: pytest.LogCaptureFixture) -> list[str]:
    return [record.getMessage() for record in caplog.records if record.name.startswith("ai_service")]


def test_startup_with_fakes_logs_each_step(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    store = InMemoryStore()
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
    with TestClient(app):
        pass

    messages = _messages(caplog)
    assert messages[0].startswith("Arranque iniciado pipeline_stages=stub")
    assert "checks=soft" in messages[0]
    for component in ("supabase_db", "llm", "embeddings", "clustering", "extractor"):
        assert f"Componente inyectado component={component} result=ok" in messages
    assert any(m.startswith("Componente construido component=pipeline stages=stub ms=") for m in messages)
    assert any(m.startswith("Recuperación de arranque generaciones_interrumpidas=0 ms=") for m in messages)
    assert messages[-1].startswith("Servicio iniciado checks=none ms_total=")
    assert messages[-1].endswith("status=ok")


def test_recovery_logs_its_count(client_factory: ClientFactory, store: InMemoryStore, caplog: pytest.LogCaptureFixture) -> None:
    add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.RUNNING)
    add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    caplog.set_level(logging.INFO)

    client_factory()

    assert any(m.startswith("Recuperación de arranque generaciones_interrumpidas=2 ") for m in _messages(caplog))


def test_lifespan_builds_and_verifies_supabase(
    store: InMemoryStore, supabase: FakeSupabaseClient, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    app = _app(store)
    with TestClient(app) as client:
        body = client.get("/api/v1/health/components").json()

    assert body["status"] == "ok"
    assert [(c["name"], c["status"]) for c in body["components"]] == [("supabase_db", "ok"), ("supabase_storage", "ok")]
    assert "table:documents" in supabase.calls
    messages = _messages(caplog)
    assert any(m.startswith("Componente construido component=supabase_db ms=") and m.endswith("result=ok") for m in messages)
    assert any(m.startswith("Componente construido component=supabase_storage bucket=docs_testgen ms=") for m in messages)
    assert any(m.startswith("Verificación component=supabase_db check=ping ") and "result=ok" in m for m in messages)
    assert any(m.startswith("Verificación component=supabase_storage check=bucket_list ") for m in messages)
    assert any(m.startswith("Servicio iniciado checks=ok:2 ") and m.endswith("status=ok") for m in messages)


def test_injected_storage_is_not_verified(store: InMemoryStore, supabase: FakeSupabaseClient) -> None:
    # Con todos los repos y el storage inyectados el lifespan no crea el cliente: nada que verificar.
    with TestClient(_app(store, inject_storage=True)) as client:
        body = client.get("/api/v1/health/components").json()
    assert body["components"] == []
    assert supabase.calls == []


def test_soft_mode_keeps_service_up_when_a_component_fails(
    store: InMemoryStore, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    broken = FakeSupabaseClient(db_error=RuntimeError("proyecto pausado"), storage_error=RuntimeError("Bucket not found"))
    monkeypatch.setattr("ai_service.clients.supabase.create_supabase_client", lambda settings: broken)
    caplog.set_level(logging.INFO)

    with TestClient(_app(store, startup_checks="soft")) as client:
        assert client.get("/api/v1/health").json() == {"status": "ok"}
        body = client.get("/api/v1/health/components").json()

    assert body["status"] == "degraded"
    assert {c["name"]: c["status"] for c in body["components"]} == {"supabase_db": "error", "supabase_storage": "error"}
    assert body["components"][0]["detail"] == "RuntimeError: proyecto pausado"
    final = [r for r in caplog.records if r.getMessage().startswith("Servicio iniciado")][-1]
    assert final.levelno == logging.WARNING
    assert "checks=error:2" in final.getMessage()
    assert final.getMessage().endswith("status=degraded")


def test_strict_mode_aborts_without_report(
    store: InMemoryStore, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    broken = FakeSupabaseClient(db_error=RuntimeError("proyecto pausado"))
    monkeypatch.setattr("ai_service.clients.supabase.create_supabase_client", lambda settings: broken)
    caplog.set_level(logging.INFO)
    app = _app(store, startup_checks="strict")

    with pytest.raises(StartupCheckError) as raised, TestClient(app):
        pass

    assert [c.name for c in raised.value.report.components if c.status == "error"] == ["supabase_db"]
    assert not hasattr(app.state, "startup_report")
    assert "Arranque fallido componentes_error=supabase_db" in caplog.text
    assert not any(m.startswith("Servicio iniciado") for m in _messages(caplog))


def test_off_mode_reports_skipped_without_calling_supabase(store: InMemoryStore, supabase: FakeSupabaseClient) -> None:
    with TestClient(_app(store, startup_checks="off")) as client:
        body = client.get("/api/v1/health/components").json()
    assert body["mode"] == "off"
    assert [c["status"] for c in body["components"]] == ["skipped", "skipped"]
    assert supabase.calls == []


def test_stub_pipeline_does_not_verify(
    store: InMemoryStore, supabase: FakeSupabaseClient, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    with TestClient(_app(store, pipeline_stages="stub")) as client:
        body = client.get("/api/v1/health/components").json()
    assert body["components"] == []
    assert supabase.calls == []
    messages = _messages(caplog)
    assert any(m.startswith("Componente construido component=supabase_db ") for m in messages)
    assert "Verificación omitida pipeline_stages=stub componentes=2" in messages
    assert not any(m.startswith("Verificación component=") for m in messages)


def test_construction_failure_names_the_component(
    store: InMemoryStore, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    def missing_credentials(settings: Any) -> None:
        raise ConfigurationError("SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son obligatorias.")

    monkeypatch.setattr("ai_service.clients.supabase.create_supabase_client", missing_credentials)
    caplog.set_level(logging.INFO)

    with pytest.raises(ConfigurationError), TestClient(_app(store)):
        pass

    failure = [r for r in caplog.records if "Arranque fallido en construcción" in r.getMessage()]
    assert len(failure) == 1
    assert "component=supabase_db" in failure[0].getMessage()
    assert "ConfigurationError: SUPABASE_URL" in failure[0].getMessage()
    assert failure[0].exc_info is not None  # traceback original conservado


def test_recovery_failure_in_soft_mode_is_reported(store: InMemoryStore, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    app = create_app(
        make_settings(startup_checks="soft"),
        generations_repository=_BrokenRecoveryRepository(store),
        documents_repository=InMemoryDocumentsRepository(store),
        documents_storage=FakeDocumentStorage(),
        llm_client=FakeLlmClient(),
        embeddings_client=FakeEmbeddingsClient(),
        clustering_client=FakeClusteringClient(),
        extractor=FakeDocumentExtractor(),
    )
    with TestClient(app) as client:
        body = client.get("/api/v1/health/components").json()

    assert body["status"] == "degraded"
    assert body["components"] == [
        {"name": "recovery", "status": "error", "latency_ms": body["components"][0]["latency_ms"],
         "detail": "RuntimeError: Supabase no respondió"}
    ]
    assert "component=recovery" in caplog.text


@pytest.mark.parametrize("mode", ["off", "strict"])
def test_recovery_failure_outside_soft_aborts(store: InMemoryStore, mode: str, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    app = _app(store, generations_repository=_BrokenRecoveryRepository(store), inject_storage=True, startup_checks=mode)
    with pytest.raises(RuntimeError, match="Supabase no respondió"), TestClient(app):
        pass
    assert "Arranque fallido en construcción component=recovery" in caplog.text


# ------------------------------------------------------------------ F9-02: credenciales opcionales en `soft`
def _app_without(store: InMemoryStore, *, inject_llm: bool, inject_embeddings: bool, **overrides: Any) -> FastAPI:
    """App real con Supabase y extractor/clustering inyectados; LLM y/o embeddings por factory."""
    values: dict[str, Any] = {"pipeline_stages": "real", "llm_model": "m", **overrides}
    return create_app(
        make_settings(**values),
        generations_repository=InMemoryGenerationsRepository(store),
        documents_repository=InMemoryDocumentsRepository(store),
        documents_storage=FakeDocumentStorage(),
        pipeline_results_repository=InMemoryPipelineResultsRepository(store),
        llm_client=FakeLlmClient() if inject_llm else None,
        embeddings_client=FakeEmbeddingsClient() if inject_embeddings else None,
        clustering_client=FakeClusteringClient(),
        extractor=FakeDocumentExtractor(),
    )


@pytest.mark.parametrize(
    ("provider", "missing"),
    [
        ("openai", "LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai."),
        ("anthropic", "LLM_API_KEY es obligatoria cuando LLM_PROVIDER=anthropic."),
        ("ollama", "LLM_BASE_URL es obligatoria cuando LLM_PROVIDER=ollama."),
    ],
)
def test_llm_without_api_key_starts_degraded_in_soft_mode(
    store: InMemoryStore, provider: str, missing: str, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    app = _app_without(
        store, inject_llm=False, inject_embeddings=True,
        llm_provider=provider, llm_api_key="", llm_base_url="", startup_checks="soft",
    )

    with TestClient(app) as client:
        assert client.get("/api/v1/health").json() == {"status": "ok"}
        body = client.get("/api/v1/health/components").json()

    detail = f"ConfigurationError: {missing}"
    assert body["status"] == "degraded"
    assert body["components"] == [{"name": "llm", "status": "error", "latency_ms": None, "detail": detail}]
    messages = _messages(caplog)
    assert any(m.startswith(f"Arranque fallido en construcción component=llm provider={provider} ") for m in messages)
    assert f'Arranque degradado component=llm detail="{detail}"' in messages
    assert any(m.startswith("Verificación component=llm check=config ms=- result=error") for m in messages)
    final = [r for r in caplog.records if r.getMessage().startswith("Servicio iniciado")][-1]
    assert final.levelno == logging.WARNING
    assert "checks=error:1" in final.getMessage()
    assert final.getMessage().endswith("status=degraded")


def test_remote_embeddings_without_api_key_starts_degraded_in_soft_mode(
    store: InMemoryStore, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    app = _app_without(
        store, inject_llm=True, inject_embeddings=False, embeddings_provider="openai", embeddings_api_key=""
    )

    with TestClient(app) as client:
        body = client.get("/api/v1/health/components").json()

    assert body["status"] == "degraded"
    assert [(c["name"], c["status"]) for c in body["components"]] == [("embeddings", "error")]
    assert body["components"][0]["detail"].startswith("ConfigurationError: EMBEDDINGS_API_KEY")
    assert any(m.startswith("Arranque degradado component=embeddings ") for m in _messages(caplog))


@pytest.mark.parametrize("mode", ["off", "strict"])
def test_llm_without_api_key_aborts_outside_soft_mode(
    store: InMemoryStore, mode: str, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    app = _app_without(
        store, inject_llm=False, inject_embeddings=True, llm_provider="openai", llm_api_key="", startup_checks=mode
    )

    with pytest.raises(ConfigurationError, match="LLM_API_KEY"), TestClient(app):
        pass

    messages = _messages(caplog)
    assert any(m.startswith("Arranque fallido en construcción component=llm ") for m in messages)
    assert not any(m.startswith("Arranque degradado") for m in messages)
    assert not hasattr(app.state, "startup_report")
