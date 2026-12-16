"""Pre-flight de arranque (F9-04): reporte legible de la configuración, todos los fallos de una vez.

Solo formato y evaluación, sin I/O ni red. No decide qué es fatal: refleja las exigencias que ya
imponen `Settings` (compuerta de config) y los builders de `stages/__init__.py` (compuerta de
construcción), que siguen siendo la fuente de verdad. El pre-flight las anticipa para que un solo
intento de arranque las liste todas (variable → por qué → ejemplo), en `clave=valor` (D-F9-5).
"""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Literal
from urllib.parse import urlsplit

from pydantic import ValidationError

from ai_service.config import Settings
from ai_service.pipeline.stages.p1_statement import SUPPORTED_RULES_VERSIONS

ProblemKind = Literal["config_falta", "config_invalida", "config_info"]

# Campos cuyo valor nunca se escribe en el reporte (F9-01 §2.5).
_SECRET_FIELDS = frozenset({
    "supabase_service_role_key", "llm_api_key", "embeddings_api_key", "access_token",
    # Cabeceras de sesión de gateways (backend → proveedor): su valor es una credencial (F13-01).
    "llm_extra_headers", "embeddings_extra_headers",
})
_LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})
_MAX_VALUE_CHARS = 60
# Ejemplo de `LLM_MODEL` según el proveedor configurado (orientativo, no una recomendación).
_LLM_MODEL_EXAMPLES: Mapping[str, str] = {
    "openai": "gpt-4o-mini",
    "anthropic": "claude-haiku-5-5",
    "ollama": "llama3.1:8b",
}


@dataclass(frozen=True)
class ConfigProblem:
    """Un ítem del reporte: una línea `tipo clave=valor …`. `fatal` = el arranque muere por él."""

    kind: ProblemKind
    variable: str
    fields: tuple[tuple[str, str], ...]
    fatal: bool

    @property
    def line(self) -> str:
        pairs = "".join(f" {key}={_quote(value)}" for key, value in (("variable", self.variable), *self.fields))
        return f"{self.kind}{pairs}"


def _quote(value: str) -> str:
    """Comillas solo si el valor lleva espacios o está vacío, como el `detail="…"` de F9-01."""
    if len(value) > _MAX_VALUE_CHARS:
        value = value[: _MAX_VALUE_CHARS - 1] + "…"
    if not value or any(char.isspace() for char in value) or '"' in value:
        return '"' + value.replace('"', "'") + '"'
    return value


def _example_for(field: str) -> str | None:
    """Ejemplo de valor válido: el default del campo, si lo tiene y no es secreto."""
    info = Settings.model_fields.get(field)
    if info is None or field in _SECRET_FIELDS:
        return None
    default: Any = info.get_default(call_default_factory=True)
    if default is None:
        return None
    if isinstance(default, list):
        return ",".join(str(item) for item in default)
    return str(default)


def describe_settings_errors(exc: ValidationError) -> list[ConfigProblem]:
    """Todos los errores de validación de `Settings` como ítems legibles (compuerta 1).

    Pydantic ya valida todo de una vez; aquí solo se traduce cada error a
    variable → regla incumplida → ejemplo. Los valores de campos secretos no se escriben.
    """
    problems: list[ConfigProblem] = []
    for error in exc.errors(include_url=False):
        loc = error.get("loc") or ("?",)
        field = str(loc[0])
        variable = field.upper()
        fields: list[tuple[str, str]] = []
        missing = error.get("type") == "missing"
        if not missing and field not in _SECRET_FIELDS and "input" in error:
            fields.append(("valor", str(error["input"])))
        fields.append(("regla", str(error.get("msg", error.get("type", "")))))
        expected = (error.get("ctx") or {}).get("expected")
        if expected:
            fields.append(("validas", str(expected).replace("'", "")))
        example = _example_for(field)
        if example is not None:
            fields.append(("ejemplo", example))
        problems.append(
            ConfigProblem(
                kind="config_falta" if missing else "config_invalida",
                variable=variable,
                fields=tuple(fields),
                fatal=True,
            )
        )
    return problems


def _origins_problem(origins: list[str]) -> ConfigProblem | None:
    """Fallo mudo de CORS: sin un origen remoto, el navegador bloquea la SPA desplegada (D-4)."""
    if not origins:
        return ConfigProblem(
            kind="config_info", variable="FRONTEND_ORIGINS",
            fields=(("motivo", "sin-origenes"), ("nota", "CORS-bloquea-toda-SPA")), fatal=False,
        )
    if all(urlsplit(origin).hostname in _LOCAL_HOSTS for origin in origins):
        return ConfigProblem(
            kind="config_info", variable="FRONTEND_ORIGINS",
            fields=(
                ("motivo", "solo-localhost"),
                ("nota", "CORS-bloquea-SPA-remota"),
                ("ejemplo", "https://mi-frontend.example.com"),
            ),
            fatal=False,
        )
    return None


def construction_problems(settings: Settings) -> list[ConfigProblem]:
    """Exigencias conocidas de la construcción del pipeline, evaluadas de una vez (compuerta 3).

    Con `PIPELINE_STAGES=real`: `LLM_MODEL` (P2 y P6, `build_llm_settings`) y
    `P1_RULES_VERSION` soportada (`build_p1_config`). Siempre: la informativa de origins.
    Los fatales reflejan, no reemplazan, la validación de los builders (D-3).
    """
    problems: list[ConfigProblem] = []
    if settings.pipeline_stages == "real":
        if not settings.llm_model:
            problems.append(
                ConfigProblem(
                    kind="config_falta", variable="LLM_MODEL",
                    fields=(
                        ("exige", "P2,P6"),
                        ("motivo", "PIPELINE_STAGES=real"),
                        ("ejemplo", _LLM_MODEL_EXAMPLES.get(settings.llm_provider, "nombre-del-modelo")),
                    ),
                    fatal=True,
                )
            )
        if settings.p1_rules_version not in SUPPORTED_RULES_VERSIONS:
            problems.append(
                ConfigProblem(
                    kind="config_invalida", variable="P1_RULES_VERSION",
                    fields=(
                        ("valor", settings.p1_rules_version),
                        ("validas", ",".join(sorted(SUPPORTED_RULES_VERSIONS))),
                        ("ejemplo", _example_for("p1_rules_version") or "v4"),
                    ),
                    fatal=True,
                )
            )
    origins = _origins_problem(settings.frontend_origins)
    if origins is not None:
        problems.append(origins)
    return problems


def fatal_summary(problems: list[ConfigProblem]) -> str:
    """Resumen corto de los fatales para el `ConfigurationError` agregado (cabe en el `detail`)."""
    fatal = [problem.variable for problem in problems if problem.fatal]
    return f"Pre-flight de configuración fallido: {len(fatal)} problema(s) en {', '.join(fatal)} (ver config_* arriba)."
