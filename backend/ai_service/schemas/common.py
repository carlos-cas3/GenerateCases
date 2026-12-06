"""Esquemas comunes: salud, diagnóstico de arranque y formato de error."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class Health(BaseModel):
    status: Literal["ok"] = "ok"


class ComponentStatus(BaseModel):
    """Resultado de la verificación de un componente en el arranque (F9-01). Sin secretos.

    `config_only`: proveedor remoto cuya conectividad no se comprueba por coste (OpenAI/Anthropic);
    la factory ya validó las credenciales. `skipped`: no se verificó en esta configuración.
    """

    name: str  # "supabase_db", "supabase_storage", "llm", "embeddings"
    status: Literal["ok", "error", "skipped", "config_only"]
    latency_ms: int | None = None
    detail: str | None = None  # mensaje corto, sin secretos; p. ej. "timeout: sin respuesta en 45 s"


class StartupReport(BaseModel):
    """Reporte del arranque que expone `GET /health/components`. Se construye una vez por proceso."""

    status: Literal["ok", "degraded"]  # degraded = algún componente con error (o skipped en soft)
    mode: Literal["off", "soft", "strict"]
    checked_at: datetime
    components: tuple[ComponentStatus, ...]


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: dict[str, Any] | list[Any] = Field(default_factory=dict)


class ErrorResponse(BaseModel):
    """Formato común `{"error": {"code", "message", "details"}}`."""

    error: ErrorDetail
