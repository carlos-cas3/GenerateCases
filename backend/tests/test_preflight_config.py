"""Pre-flight de arranque (F9-04): vacía ≡ ausente y reporte legible de la configuración."""

import logging
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from ai_service.clients.clustering_fake import FakeClusteringClient
from ai_service.clients.embeddings_fake import FakeEmbeddingsClient
from ai_service.clients.extractor_fake import FakeDocumentExtractor
from ai_service.clients.llm_fake import FakeLlmClient
from ai_service.config import Settings, get_settings
from ai_service.core.errors import ConfigurationError
from ai_service.core.preflight import construction_problems, describe_settings_errors
from ai_service.main import create_app
from ai_service.repositories.in_memory import (
    InMemoryDocumentsRepository,
    InMemoryGenerationsRepository,
    InMemoryPipelineResultsRepository,
    InMemoryStore,
)
from tests.conftest import make_settings
from tests.factories import FakeDocumentStorage

SECRET = "sk-secreto-no-debe-salir-123"


@pytest.mark.parametrize(
    ("variable", "field", "default"),
    [
        ("EMBEDDINGS_MODEL", "embeddings_model", "all-mpnet-base-v2"),
        ("EMBEDDINGS_PROVIDER", "embeddings_provider", "local"),
        ("LLM_PROVIDER", "llm_provider", "openai"),
    ],
)
def test_empty_env_variable_means_absent(
    monkeypatch: pytest.MonkeyPatch, variable: str, field: str, default: str
) -> None:
    monkeypatch.setenv(variable, "")
    assert getattr(Settings(_env_file=None), field) == default


def test_empty_values_in_dotenv_still_mean_absent(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    for variable in ("LLM_API_KEY", "EMBEDDINGS_API_KEY", "LLM_MODEL", "EMBEDDINGS_MODEL"):
        monkeypatch.delenv(variable, raising=False)
    env_file = tmp_path / ".env"
    env_file.write_text("LLM_API_KEY=\nEMBEDDINGS_API_KEY=   \nLLM_MODEL=\nEMBEDDINGS_MODEL=\n", encoding="utf-8")
    settings = Settings(_env_file=env_file)
    assert settings.llm_api_key is None
    assert settings.embeddings_api_key is None
    assert settings.llm_model is None
    assert settings.embeddings_model == "all-mpnet-base-v2"


def test_settings_errors_are_listed_readably_without_secrets(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("EMBEDDINGS_PROVIDER", "bogus")
    monkeypatch.setenv("LLM_PROVIDER", "nadie")
    monkeypatch.setenv("LLM_API_KEY", SECRET)
    with pytest.raises(ValidationError) as caught:
        Settings(_env_file=None)

    problems = describe_settings_errors(caught.value)
    lines = [problem.line for problem in problems]
    assert all(problem.fatal for problem in problems)
    embeddings = next(line for line in lines if "variable=EMBEDDINGS_PROVIDER" in line)
    assert embeddings.startswith("config_invalida ")
    assert "valor=bogus" in embeddings
    assert "local" in embeddings and "openai" in embeddings  # válidas
    assert "ejemplo=local" in embeddings
    assert any("variable=LLM_PROVIDER" in line for line in lines)  # todos de una vez
    assert all(SECRET not in line and "\n" not in line for line in lines)


def test_secret_field_values_are_never_echoed(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(ValidationError) as caught:
        Settings(_env_file=None, llm_api_key=12345)  # tipo inválido en un campo secreto
    (problem,) = describe_settings_errors(caught.value)
    assert problem.variable == "LLM_API_KEY"
    assert "12345" not in problem.line and "valor=" not in problem.line


def test_all_construction_problems_at_once() -> None:
    settings = make_settings(pipeline_stages="real", llm_model=None, p1_rules_version="v99")
    problems = construction_problems(settings)

    fatal = {problem.variable: problem.line for problem in problems if problem.fatal}
    assert set(fatal) == {"LLM_MODEL", "P1_RULES_VERSION"}
    assert fatal["LLM_MODEL"].startswith("config_falta variable=LLM_MODEL exige=P2,P6 ")
    assert "ejemplo=" in fatal["LLM_MODEL"]
    assert "valor=v99" in fatal["P1_RULES_VERSION"] and "v4" in fatal["P1_RULES_VERSION"]
    assert any(problem.variable == "FRONTEND_ORIGINS" and not problem.fatal for problem in problems)


def test_localhost_only_origins_are_informative() -> None:
    (problem,) = construction_problems(make_settings(pipeline_stages="real", llm_model="m"))
    assert not problem.fatal
    assert problem.line == (
        "config_info variable=FRONTEND_ORIGINS motivo=solo-localhost nota=CORS-bloquea-SPA-remota "
        "ejemplo=https://mi-frontend.example.com"
    )


def test_no_problems_when_requirements_are_met() -> None:
    settings = make_settings(
        pipeline_stages="real", llm_model="m", p1_rules_version="v3", frontend_origins="https://demo.example.com"
    )
    assert construction_problems(settings) == []


def test_stub_pipeline_has_no_construction_requirements() -> None:
    problems = construction_problems(make_settings(llm_model=None, p1_rules_version="v99"))
    assert not any(problem.fatal for problem in problems)


def _real_app(store: InMemoryStore, **overrides: object) -> TestClient:
    app = create_app(
        make_settings(pipeline_stages="real", **overrides),
        generations_repository=InMemoryGenerationsRepository(store),
        documents_repository=InMemoryDocumentsRepository(store),
        documents_storage=FakeDocumentStorage(),
        pipeline_results_repository=InMemoryPipelineResultsRepository(store),
        llm_client=FakeLlmClient(),
        embeddings_client=FakeEmbeddingsClient(),
        clustering_client=FakeClusteringClient(),
        extractor=FakeDocumentExtractor(),
    )
    return TestClient(app)


def test_startup_reports_every_fatal_in_one_attempt(store: InMemoryStore, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    with pytest.raises(ConfigurationError), _real_app(store, llm_model=None, p1_rules_version="v99"):
        pass

    text = caplog.text
    assert "Pre-flight de construcción fallido problemas_fatales=2 problemas_info=1" in text
    assert "config_falta variable=LLM_MODEL" in text
    assert "config_invalida variable=P1_RULES_VERSION valor=v99" in text
    assert "config_info variable=FRONTEND_ORIGINS" in text
    failures = [r.getMessage() for r in caplog.records if "Arranque fallido en construcción" in r.getMessage()]
    assert len(failures) == 1
    assert "component=pipeline" in failures[0]
    assert "LLM_MODEL" in failures[0] and "P1_RULES_VERSION" in failures[0]


def test_origins_info_does_not_stop_startup(store: InMemoryStore, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    with _real_app(store, llm_model="m"):
        pass
    assert "config_info variable=FRONTEND_ORIGINS motivo=solo-localhost" in caplog.text
    assert "Pre-flight de construcción fallido" not in caplog.text
    assert any(r.getMessage().startswith("Servicio iniciado") for r in caplog.records)


@pytest.fixture
def fresh_settings_cache() -> Iterator[None]:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_invalid_settings_are_reported_before_dying(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, fresh_settings_cache: None
) -> None:
    monkeypatch.chdir(tmp_path)  # sin `.env` local
    monkeypatch.setenv("EMBEDDINGS_PROVIDER", "bogus")
    monkeypatch.setenv("STARTUP_CHECKS", "a-veces")
    caplog.set_level(logging.INFO)

    with pytest.raises(ValidationError):
        create_app()

    assert "Configuración inválida al arrancar problemas_fatales=2 problemas_info=0" in caplog.text
    assert "config_invalida variable=EMBEDDINGS_PROVIDER valor=bogus" in caplog.text
    assert "config_invalida variable=STARTUP_CHECKS valor=a-veces" in caplog.text
