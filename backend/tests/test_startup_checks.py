"""Runner puro de verificaciones de arranque y contratos del reporte (F9-01 §6.1)."""

import asyncio
import logging
import time
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest
from pydantic import ValidationError

from ai_service.core.errors import AppError, StartupCheckError
from ai_service.core.startup_checks import (
    ComponentCheck,
    add_component,
    config_only_component,
    embeddings_component,
    llm_component,
    ollama_check,
    run_startup_checks,
    summarize,
    supabase_db_check,
    supabase_storage_check,
)
from ai_service.schemas.common import ComponentStatus, StartupReport
from tests.conftest import make_settings

SERVICE_KEY = "marca-service-role-123"
LLM_KEY = "marca-llm-key-456"
EMBEDDINGS_KEY = "marca-emb-key-789"


def _check(
    name: str,
    result: str | None = None,
    *,
    error: Exception | None = None,
    delay: float = 0.0,
    calls: list[str] | None = None,
) -> ComponentCheck:
    calls = calls if calls is not None else []

    async def probe() -> str | None:
        calls.append(name)
        if delay:
            await asyncio.sleep(delay)
        if error is not None:
            raise error
        return result

    return ComponentCheck(name=name, check="ping", probe=probe)


# ------------------------------------------------------------------ contratos
def test_report_contract_uses_tuples_and_explicit_fields() -> None:
    report = StartupReport(
        status="ok", mode="soft", checked_at=datetime(2026, 12, 5, tzinfo=UTC),
        components=[ComponentStatus(name="llm", status="ok")],
    )
    assert isinstance(report.components, tuple)
    assert report.components[0].latency_ms is None
    assert report.components[0].detail is None
    with pytest.raises(ValidationError):
        StartupReport(status="ok", mode="soft", checked_at=datetime.now(UTC))  # components obligatorio
    with pytest.raises(ValidationError):
        ComponentStatus(name="llm", status="unknown")


def test_settings_defaults_soft_and_45_seconds() -> None:
    settings = make_settings()
    assert settings.startup_checks == "soft"
    assert settings.startup_check_timeout_seconds == 45.0
    with pytest.raises(ValidationError):
        make_settings(startup_check_timeout_seconds=0)
    with pytest.raises(ValidationError):
        make_settings(startup_checks="loose")


def test_startup_check_error_is_not_an_http_error() -> None:
    report = StartupReport(
        status="degraded", mode="strict", checked_at=datetime.now(UTC),
        components=(ComponentStatus(name="supabase_db", status="error"), ComponentStatus(name="llm", status="ok")),
    )
    error = StartupCheckError(report)
    assert not isinstance(error, AppError)
    assert error.report is report
    assert str(error) == "Arranque fallido componentes_error=supabase_db"


# ------------------------------------------------------------------ runner
async def test_all_components_ok() -> None:
    report = await run_startup_checks(make_settings(), [_check("supabase_db"), _check("llm", "llm_model presente")])
    assert report.status == "ok"
    assert report.mode == "soft"
    assert [(c.name, c.status) for c in report.components] == [("supabase_db", "ok"), ("llm", "ok")]
    assert report.components[1].detail == "llm_model presente"
    assert all(c.latency_ms is not None for c in report.components)
    assert summarize(report) == "ok:2"


async def test_connectivity_error_marks_only_that_component(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    calls: list[str] = []
    failing = _check("supabase_db", error=httpx.ConnectError("Connection refused"))
    other = _check("llm", calls=calls)

    report = await run_startup_checks(make_settings(), [failing, other])

    assert report.status == "degraded"
    db, llm = report.components
    assert (db.status, db.detail) == ("error", "ConnectError: Connection refused")
    assert llm.status == "ok"
    assert calls == ["llm"]
    assert summarize(report) == "ok:1 error:1"
    errors = [r for r in caplog.records if r.levelno == logging.ERROR]
    assert len(errors) == 1
    assert "component=supabase_db check=ping" in errors[0].getMessage()
    assert "result=error" in errors[0].getMessage()


async def test_hung_check_times_out() -> None:
    settings = make_settings(startup_check_timeout_seconds=0.05)
    report = await run_startup_checks(settings, [_check("llm", delay=5)])
    (llm,) = report.components
    assert llm.status == "error"
    assert llm.detail is not None and llm.detail.startswith("timeout")
    assert report.status == "degraded"


async def test_checks_run_in_parallel() -> None:
    started = time.perf_counter()
    report = await run_startup_checks(make_settings(), [_check("a", delay=0.2), _check("b", delay=0.2)])
    assert time.perf_counter() - started < 0.3
    assert report.status == "ok"


async def test_no_components_means_nothing_to_report() -> None:
    # Regla de inyección (§4.3): lo inyectado no llega al runner, así que no aparece en el reporte.
    report = await run_startup_checks(make_settings(), [])
    assert report.components == ()
    assert report.status == "ok"
    assert summarize(report) == "none"


async def test_off_mode_skips_everything_without_calling_clients() -> None:
    calls: list[str] = []
    check = _check("supabase_db", error=RuntimeError("no debería llamarse"), calls=calls)
    report = await run_startup_checks(
        make_settings(startup_checks="off"), [check, config_only_component("llm", "openai")]
    )
    assert calls == []
    assert [c.status for c in report.components] == ["skipped", "skipped"]
    assert report.mode == "off"
    assert report.status == "ok"


async def test_strict_mode_raises_with_report(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    with pytest.raises(StartupCheckError) as raised:
        await run_startup_checks(
            make_settings(startup_checks="strict"),
            [_check("supabase_db", error=RuntimeError("caído")), _check("llm", error=RuntimeError("caído")), _check("x")],
        )
    report = raised.value.report
    assert report.mode == "strict"
    assert report.status == "degraded"
    assert [c.status for c in report.components] == ["error", "error", "ok"]
    assert "Arranque fallido componentes_error=supabase_db, llm" in caplog.text


async def test_strict_mode_without_errors_returns_report() -> None:
    report = await run_startup_checks(make_settings(startup_checks="strict"), [_check("llm")])
    assert report.status == "ok"


@pytest.mark.parametrize("provider", ["openai", "anthropic"])
async def test_remote_llm_is_config_only(provider: str) -> None:
    component = llm_component(make_settings(llm_provider=provider, llm_api_key="k"))
    report = await run_startup_checks(make_settings(), [component])
    (llm,) = report.components
    assert llm.status == "config_only"
    assert llm.detail is not None and "no se llama al proveedor" in llm.detail
    assert report.status == "ok"
    assert summarize(report) == "config_only:1"


async def test_embeddings_local_reports_load_time_and_openai_is_config_only() -> None:
    local = embeddings_component(make_settings(embeddings_provider="local", embeddings_model="m-1"), 1234)
    remote = embeddings_component(make_settings(embeddings_provider="openai", embeddings_api_key="k"), 0)
    report = await run_startup_checks(make_settings(), [local, remote])
    assert [(c.status, c.latency_ms) for c in report.components] == [("ok", 1234), ("config_only", None)]
    assert report.components[0].detail == "modelo cargado: m-1"


async def test_secrets_never_reach_detail_or_logs(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG)
    settings = make_settings(
        supabase_service_role_key=SERVICE_KEY, llm_api_key=LLM_KEY, embeddings_api_key=EMBEDDINGS_KEY
    )
    leaky = [
        _check("supabase_db", error=RuntimeError(f"401 apikey={SERVICE_KEY}")),
        _check("llm", error=RuntimeError(f"Bearer {LLM_KEY}")),
        _check("embeddings", error=RuntimeError(f"key {EMBEDDINGS_KEY}")),
    ]
    report = await run_startup_checks(settings, leaky)
    payload = report.model_dump_json()
    for secret in (SERVICE_KEY, LLM_KEY, EMBEDDINGS_KEY):
        assert secret not in payload
        assert secret not in caplog.text
    assert "***" in (report.components[0].detail or "")


async def test_long_details_are_truncated() -> None:
    report = await run_startup_checks(make_settings(), [_check("llm", error=RuntimeError("x" * 1000))])
    assert len(report.components[0].detail or "") <= 200


async def test_add_component_recomputes_status() -> None:
    report = await run_startup_checks(make_settings(), [_check("supabase_db")])
    updated = add_component(report, ComponentStatus(name="recovery", status="error", detail="caído"))
    assert updated.status == "degraded"
    assert [c.name for c in updated.components] == ["supabase_db", "recovery"]
    assert report.status == "ok"  # el original no se modifica


# ------------------------------------------------------------------ sondas concretas
def _ollama(handler: Any, model: str | None = "qwen3:8b") -> ComponentCheck:
    return ollama_check("http://ollama.test", model, timeout=5, transport=httpx.MockTransport(handler))


async def test_ollama_tags_ok_with_model_present() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json={"models": [{"name": "qwen3:8b", "model": "qwen3:8b"}]})

    report = await run_startup_checks(make_settings(), [_ollama(handler)])
    (llm,) = report.components
    assert (llm.status, llm.detail) == ("ok", "llm_model presente")
    assert [(r.method, r.url.path) for r in requests] == [("GET", "/api/tags")]  # sin inferencia


async def test_ollama_accepts_implicit_latest_tag() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"models": [{"name": "llama3:latest"}]})

    report = await run_startup_checks(make_settings(), [_ollama(handler, model="llama3")])
    assert report.components[0].status == "ok"


async def test_ollama_missing_model_is_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"models": [{"name": "otro:1b"}]})

    (llm,) = (await run_startup_checks(make_settings(), [_ollama(handler)])).components
    assert llm.status == "error"
    assert "qwen3:8b" in (llm.detail or "")


async def test_ollama_down_is_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused", request=request)

    (llm,) = (await run_startup_checks(make_settings(), [_ollama(handler)])).components
    assert llm.status == "error"
    assert (llm.detail or "").startswith("ConnectError")


async def test_ollama_http_error_includes_status_code() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="busy")

    (llm,) = (await run_startup_checks(make_settings(), [_ollama(handler)])).components
    assert llm.status == "error"
    assert "503" in (llm.detail or "")


async def test_llm_component_picks_ollama_probe() -> None:
    component = llm_component(make_settings(llm_provider="ollama", llm_base_url="http://localhost:11434"))
    assert isinstance(component, ComponentCheck)
    assert component.check == "ollama_tags"


class _FakeQuery:
    def __init__(self, calls: list[str], error: Exception | None) -> None:
        self._calls = calls
        self._error = error

    def select(self, columns: str) -> "_FakeQuery":
        self._calls.append(f"select:{columns}")
        return self

    def limit(self, n: int) -> "_FakeQuery":
        self._calls.append(f"limit:{n}")
        return self

    def execute(self) -> object:
        if self._error is not None:
            raise self._error
        return object()


class _FakeBucket:
    def __init__(self, calls: list[str], error: Exception | None) -> None:
        self._calls = calls
        self._error = error

    def list(self, path: str | None = None, options: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        self._calls.append(f"list:{options}")
        if self._error is not None:
            raise self._error
        return []


class FakeSupabaseClient:
    """Lo justo del cliente supabase-py que usan las sondas."""

    def __init__(self, *, db_error: Exception | None = None, storage_error: Exception | None = None) -> None:
        self.calls: list[str] = []
        self._db_error = db_error
        self._storage_error = storage_error
        self.storage = self

    def table(self, name: str) -> _FakeQuery:
        self.calls.append(f"table:{name}")
        return _FakeQuery(self.calls, self._db_error)

    def from_(self, bucket: str) -> _FakeBucket:
        self.calls.append(f"bucket:{bucket}")
        return _FakeBucket(self.calls, self._storage_error)


async def test_supabase_probes_use_documents_select_and_bucket_list() -> None:
    client = FakeSupabaseClient()
    report = await run_startup_checks(
        make_settings(), [supabase_db_check(client), supabase_storage_check(client, "docs_testgen")]
    )
    assert [c.status for c in report.components] == ["ok", "ok"]
    assert "table:documents" in client.calls
    assert "select:id" in client.calls
    assert "limit:1" in client.calls
    assert "bucket:docs_testgen" in client.calls
    assert report.components[1].detail == "bucket=docs_testgen"


async def test_supabase_db_and_storage_fail_independently() -> None:
    client = FakeSupabaseClient(storage_error=RuntimeError("Bucket not found"))
    report = await run_startup_checks(
        make_settings(), [supabase_db_check(client), supabase_storage_check(client, "docs_testgen")]
    )
    db, storage = report.components
    assert db.status == "ok"
    assert (storage.status, storage.detail) == ("error", "RuntimeError: Bucket not found")
