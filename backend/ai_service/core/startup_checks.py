"""Verificación de componentes en el arranque (F9-01).

Runner puro: recibe los componentes que el `lifespan` construyó (nunca los inyectados, §4.3)
y devuelve un `StartupReport`. Sin globals; cada verificación es una función aislada envuelta
en `asyncio.wait_for` y todas corren en paralelo, así que el peor caso suma un solo plazo.

Los checks de Supabase usan el cliente síncrono en un hilo (`asyncio.to_thread`, como los
repositorios): `wait_for` cancela la espera, no el hilo, lo que es aceptable para un ping.
Se ejecutan una sola vez por arranque; no hay re-verificación por petición (D-5).
"""

import asyncio
import logging
import time
from collections import Counter
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from typing import Any

from ai_service.config import Settings
from ai_service.core.errors import StartupCheckError
from ai_service.core.time import utc_now
from ai_service.schemas.common import ComponentStatus, StartupReport

logger = logging.getLogger(__name__)

# La sonda devuelve un detalle opcional si el componente responde; lanza si no.
Probe = Callable[[], Awaitable[str | None]]

_MAX_DETAIL_CHARS = 200
_REDACTED = "***"


@dataclass(frozen=True)
class ComponentCheck:
    """Verificación de red de un componente construido por el `lifespan`."""

    name: str
    check: str  # etiqueta del log: ping, bucket_list, ollama_tags
    probe: Probe


@dataclass(frozen=True)
class KnownComponent:
    """Componente cuyo resultado ya se conoce sin llamar a la red (carga local, `config_only`)."""

    check: str
    status: ComponentStatus

    @property
    def name(self) -> str:
        return self.status.name


StartupComponent = ComponentCheck | KnownComponent


# ------------------------------------------------------------------ verificaciones por componente
def supabase_db_check(client: Any) -> ComponentCheck:
    """`select id from documents limit 1` con la clave de servicio (D-2).

    «La tabla no existe» también es `error`: señala que `schema.sql` no está desplegado.
    """

    async def probe() -> str | None:
        await asyncio.to_thread(lambda: client.table("documents").select("id").limit(1).execute())
        return None

    return ComponentCheck(name="supabase_db", check="ping", probe=probe)


def supabase_storage_check(client: Any, bucket: str) -> ComponentCheck:
    """Lista una página del bucket con el mismo cliente service-role que usa el adaptador."""

    async def probe() -> str | None:
        await asyncio.to_thread(lambda: client.storage.from_(bucket).list(options={"limit": 1}))
        return f"bucket={bucket}"

    return ComponentCheck(name="supabase_storage", check="bucket_list", probe=probe)


def ollama_check(base_url: str, model: str | None, *, timeout: float, transport: Any = None) -> ComponentCheck:
    """`GET /api/tags` (sin inferencia) y comprobación de que `llm_model` está descargado.

    `transport` solo lo usan los tests (`httpx.MockTransport`).
    """

    async def probe() -> str | None:
        import httpx

        async with httpx.AsyncClient(base_url=base_url, timeout=timeout, transport=transport) as http:
            response = await http.get("/api/tags")
            response.raise_for_status()
        models = response.json().get("models", [])
        names = {str(item.get(key)) for item in models for key in ("name", "model") if item.get(key)}
        if model is None:
            return "servidor arriba; LLM_MODEL sin configurar"
        if model in names or f"{model}:latest" in names:
            return "llm_model presente"
        raise LookupError(f"llm_model '{model}' no está descargado en Ollama")

    return ComponentCheck(name="llm", check="ollama_tags", probe=probe)


def config_only_component(name: str, provider: str) -> KnownComponent:
    """Proveedor remoto de pago: no se llama en el arranque (D-3); la factory validó la clave."""
    return KnownComponent(
        check="config",
        status=ComponentStatus(
            name=name,
            status="config_only",
            detail=f"provider={provider}: credenciales validadas por la factory; no se llama al proveedor",
        ),
    )


def config_error_component(name: str, detail: str) -> KnownComponent:
    """Construcción fallida por configuración y tolerada en `soft` (F9-02): componente en `error`."""
    return KnownComponent(check="config", status=ComponentStatus(name=name, status="error", detail=detail))


def llm_component(settings: Settings) -> StartupComponent:
    """Verificación del LLM según el proveedor configurado."""
    if settings.llm_provider == "ollama" and settings.llm_base_url:
        return ollama_check(
            settings.llm_base_url, settings.llm_model, timeout=settings.startup_check_timeout_seconds
        )
    return config_only_component("llm", settings.llm_provider)


def embeddings_component(settings: Settings, load_ms: int) -> StartupComponent:
    """Embeddings locales: la carga del modelo ya ocurrió en la factory; solo se registra (D-4)."""
    if settings.embeddings_provider == "local":
        return KnownComponent(
            check="model_load",
            status=ComponentStatus(
                name="embeddings", status="ok", latency_ms=load_ms, detail=f"modelo cargado: {settings.embeddings_model}"
            ),
        )
    return config_only_component("embeddings", settings.embeddings_provider)


# ------------------------------------------------------------------ runner
async def run_startup_checks(settings: Settings, components: Sequence[StartupComponent]) -> StartupReport:
    """Verifica los componentes en paralelo y devuelve el reporte del arranque.

    `off`: todos `skipped`, sin llamar a ningún cliente. `strict`: si alguno queda en `error`,
    registra el resumen y lanza `StartupCheckError` con el reporte adjunto.
    """
    mode = settings.startup_checks
    if mode == "off":
        statuses = tuple(
            ComponentStatus(name=component.name, status="skipped", detail="STARTUP_CHECKS=off") for component in components
        )
    else:
        secrets = secret_values(settings)
        timeout = settings.startup_check_timeout_seconds
        statuses = tuple(await asyncio.gather(*(_verify(component, timeout, secrets) for component in components)))

    report = StartupReport(
        status=_aggregate(mode, statuses), mode=mode, checked_at=utc_now(), components=statuses
    )
    failed = [status.name for status in statuses if status.status == "error"]
    if mode == "strict" and failed:
        logger.error("Arranque fallido componentes_error=%s", ", ".join(failed))
        raise StartupCheckError(report)
    return report


def add_component(report: StartupReport, component: ComponentStatus) -> StartupReport:
    """Añade un componente al reporte (p. ej. la recuperación fallida) y recalcula el agregado."""
    components = (*report.components, component)
    return report.model_copy(update={"components": components, "status": _aggregate(report.mode, components)})


def summarize(report: StartupReport) -> str:
    """`ok:4` / `ok:2 error:2` para la línea final del arranque; `none` si no hubo componentes."""
    counts = Counter(component.status for component in report.components)
    order = ("ok", "config_only", "skipped", "error")
    return " ".join(f"{status}:{counts[status]}" for status in order if counts[status]) or "none"


def secret_values(settings: Settings) -> tuple[str, ...]:
    """Valores secretos de la configuración que nunca deben salir en logs ni en respuestas."""
    secrets = (
        settings.supabase_service_role_key, settings.llm_api_key, settings.embeddings_api_key,
        settings.access_token,
    )
    values = [value for secret in secrets if secret is not None and (value := secret.get_secret_value())]
    # Cabeceras de sesión de los gateways LLM/embeddings (F13-01 §4.5).
    for headers in (settings.llm_extra_headers, settings.embeddings_extra_headers):
        values.extend(value for value in headers.values() if value)
    return tuple(values)


def describe_error(exc: BaseException, secrets: Sequence[str]) -> str:
    """`<Clase>: <texto corto>` con los secretos tachados (§4.7)."""
    text = str(exc).strip()
    detail = f"{type(exc).__name__}: {text}" if text else type(exc).__name__
    for secret in secrets:
        detail = detail.replace(secret, _REDACTED)
    if len(detail) > _MAX_DETAIL_CHARS:
        detail = detail[: _MAX_DETAIL_CHARS - 1] + "…"
    return detail


async def _verify(component: StartupComponent, timeout: float, secrets: Sequence[str]) -> ComponentStatus:
    if isinstance(component, KnownComponent):
        status = component.status
    else:
        started = time.perf_counter()
        try:
            detail = await asyncio.wait_for(component.probe(), timeout)
        except TimeoutError:
            status = ComponentStatus(
                name=component.name, status="error", latency_ms=_elapsed_ms(started),
                detail=f"timeout: sin respuesta en {timeout:g} s",
            )
        except Exception as exc:
            status = ComponentStatus(
                name=component.name, status="error", latency_ms=_elapsed_ms(started),
                detail=describe_error(exc, secrets),
            )
        else:
            status = ComponentStatus(name=component.name, status="ok", latency_ms=_elapsed_ms(started), detail=detail)

    logger.log(
        logging.ERROR if status.status == "error" else logging.INFO,
        'Verificación component=%s check=%s ms=%s result=%s detail="%s"',
        status.name, component.check, status.latency_ms if status.latency_ms is not None else "-",
        status.status, status.detail or "",
    )
    return status


def _aggregate(mode: str, components: Sequence[ComponentStatus]) -> str:
    statuses = {component.status for component in components}
    if "error" in statuses or (mode == "soft" and "skipped" in statuses):
        return "degraded"
    return "ok"


def _elapsed_ms(started: float) -> int:
    return int((time.perf_counter() - started) * 1000)
