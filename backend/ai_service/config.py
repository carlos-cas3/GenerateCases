"""Configuración de la aplicación a partir de variables de entorno."""

import re
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

StageKeyLiteral = Literal["p1", "p2", "p3", "p4", "p5", "p6", "p7"]
LlmProviderLiteral = Literal["openai", "anthropic", "ollama"]
EmbeddingsProviderLiteral = Literal["local", "openai"]
ClusteringAlgorithmLiteral = Literal["hdbscan"]
PipelineStagesLiteral = Literal["real", "stub"]
StartupChecksLiteral = Literal["off", "soft", "strict"]


class Settings(BaseSettings):
    """Variables de entorno del backend. La clave de servicio nunca sale del servidor."""

    # `env_ignore_empty`: variable definida vacía ≡ ausente → toma el default (F9-04 §4.1).
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore", env_ignore_empty=True
    )

    supabase_url: str | None = None
    supabase_service_role_key: SecretStr | None = None

    # Token Bearer compartido para el acceso SPA → API (F13-01). Ausente o vacío: auth
    # desactivada. Solo vive en el servidor (dashboard de Render); nunca en `VITE_*` ni en el
    # repo. No se reenvía al proveedor LLM (eso sigue siendo `LLM_API_KEY`).
    access_token: SecretStr | None = None

    # `real`: P1–P6 reales, P7 stub (Fase 7). `stub`: las 7 simuladas
    # (arranque sin LLM/Supabase de resultados y tests del orquestador).
    pipeline_stages: PipelineStagesLiteral = "real"
    pipeline_stub_delay_seconds: float = Field(default=2.0, ge=0)
    pipeline_stub_fail_at_stage: StageKeyLiteral | None = None
    # Detiene el pipeline tras esta etapa (calibración, calibracion_stop.md). None = run completo.
    pipeline_stop_after_stage: StageKeyLiteral | None = None
    default_method_type: str = Field(default="llm_pipeline", min_length=1)

    # Subida de documentos: límite por archivo (20 MiB) y bucket privado de Supabase Storage.
    max_upload_size_bytes: int = Field(default=20 * 1024 * 1024, gt=0)
    documents_bucket: str = Field(default="docs_testgen", min_length=1)

    # Orígenes del frontend autorizados por CORS. En `.env`: lista separada por comas.
    # El valor por defecto solo cubre desarrollo local; producción debe definir los suyos.
    frontend_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )

    # Verificación de componentes en el arranque (F9-01). `soft`: el servicio arranca aunque algo
    # falle y lo reporta en `/health/components` (`degraded`); `strict`: aborta; `off`: sin checks.
    startup_checks: StartupChecksLiteral = "soft"
    # Plazo por verificación; corren en paralelo, así que es también el sobrecoste máximo total.
    startup_check_timeout_seconds: float = Field(default=45.0, gt=0)

    # Cliente LLM de P2/P6 (ver docs/llm_client_design.md). La coherencia proveedor ↔
    # credenciales la comprueba `LlmClientFactory` al construir el cliente en el arranque.
    llm_provider: LlmProviderLiteral = "openai"
    llm_api_key: SecretStr | None = None  # obligatoria para openai y anthropic
    llm_base_url: str | None = None  # obligatoria para ollama; opcional (proxy) para el resto
    llm_timeout_seconds: float = Field(default=60.0, gt=0)
    llm_model: str | None = None  # nombre del modelo concreto para P2/P6 (LlmSettings.model)
    # Opciones de generación (docs/llm_ollama_context.md, D-OLLAMA-1). `temperature` aplica a
    # OpenAI y Ollama (el adaptador de Anthropic lo ignora: la API 2026-10-21 quitó los
    # parámetros de muestreo); `num_ctx` y `think` solo se envían con `llm_provider=ollama`
    # (sin ellos Ollama usa num_ctx=4096 y thinking activo, y el JSON de P2 sale truncado).
    llm_num_ctx: int = Field(default=16384, gt=0)
    llm_think: bool = False
    llm_temperature: float = Field(default=0.0, ge=0)
    # Cabeceras HTTP extra del cliente LLM (objeto JSON en `LLM_EXTRA_HEADERS`). Necesarias con
    # gateways OpenAI-compatibles que exigen cabecera de sesión (OpenCode Go:
    # `x-opencode-session`); el SDK de OpenAI/Anthropic las envía en cada petición.
    llm_extra_headers: dict[str, str] = Field(default_factory=dict)

    # Configuración de P1 (camino B: heurística, sin LLM). Ver plantilla_hu.md (T-F4-02).
    # Default v4 desde F10-03 (D-2, 2026-12-07: corte objetivo/beneficio refinado + «porque»);
    # rollback sin revertir commits: P1_RULES_VERSION=v3 (o v2, el default previo a F10-01).
    p1_rules_version: str = Field(default="v4", min_length=1)
    p1_language: str = Field(default="es", min_length=1)
    p1_story_delimiter_pattern: str = Field(default=r"^##\s+.+$", min_length=1)
    p1_max_story_chars: int = Field(default=5000, gt=0)

    # Configuración de P2 (LLM en batches). Ver prompt_p2.md (T-F4-03).
    p2_prompt_version: str = Field(default="v1", min_length=1)
    p2_max_stories_per_call: int = Field(default=5, gt=0)
    p2_max_retries: int = Field(default=2, ge=0)

    # Embeddings de P3 y clustering de P4 (ver issue_resolver_embeddings.md). La coherencia
    # proveedor ↔ credenciales la comprueba `EmbeddingsClientFactory` en el arranque.
    embeddings_provider: EmbeddingsProviderLiteral = "local"
    embeddings_model: str = Field(default="all-mpnet-base-v2", min_length=1)
    embeddings_api_key: SecretStr | None = None  # obligatoria para openai
    # Opcional solo con `openai`: base URL de un gateway OpenAI-compatible (p. ej. OpenCode Go,
    # que expone text-embedding-3-small); vacía = API de OpenAI.
    embeddings_base_url: str | None = None
    embeddings_timeout_seconds: float = Field(default=60.0, gt=0)  # solo proveedores remotos
    # Cabeceras HTTP extra del cliente de embeddings (objeto JSON en `EMBEDDINGS_EXTRA_HEADERS`),
    # análogas a LLM_EXTRA_HEADERS (gateways OpenAI-compatibles que exigen cabecera de sesión).
    embeddings_extra_headers: dict[str, str] = Field(default_factory=dict)
    clustering_algorithm: ClusteringAlgorithmLiteral = "hdbscan"

    # Configuración de P3 (embeddings en lotes). Ver Fase 5 (fase5.md, decisiones 3–5).
    p3_normalize: bool = True
    # Solo {description} por defecto: el código del RF (p. ej. RF-001) es un identificador
    # arbitrario sin semántica y añade ruido al embedding. El template es configurable y
    # sigue admitiendo {code} (ver validador `_valid_template`).
    p3_input_template: str = Field(default="{description}", min_length=1)
    p3_batch_size: int = Field(default=32, gt=0)
    p3_max_retries: int = Field(default=2, ge=0)  # solo fallos transitorios del proveedor

    # Configuración de P4 (clustering). Pisos mínimos de HDBSCAN, no tamaños forzados (decisión 1).
    p4_metric: str = Field(default="cosine", min_length=1)
    p4_min_cluster_size: int = Field(default=2, ge=2)  # HDBSCAN no admite clusters de 1
    p4_min_samples: int = Field(default=1, ge=1)

    # Configuración de P5 (contexto estructurado). Ver Fase 6 (fase6.md, PA-1 a PA-3).
    # Umbral del estimado heurístico (caracteres / 4): solo marca la unidad, no la parte (D-F6-6).
    p5_max_tokens_per_unit: int = Field(default=8000, gt=0)
    # Versión única de P5: identifica la agrupación y el `output_spec` de P6 (PA-3).
    p5_instructions_version: str = Field(default="v1", min_length=1)
    p5_include_prerequisites: bool = False  # D-17: siempre False en v1

    # Configuración de P6 (generación de casos). Ver Fase 7 (fase7.md, D-F7-1 a D-F7-5).
    # Versión de los prompts `contexto`/`contexto_sin_clustering`; v2 = revisión T-F7-06.
    p6_prompt_version: str = Field(default="v2", min_length=1)
    p6_max_retries: int = Field(default=1, ge=0)  # por unidad; no se reintenta LLM_CONTEXT_LENGTH
    # Proporción máxima de unidades fallidas sin que la generación quede `failed` (0.0 = ninguna).
    p6_failure_threshold: float = Field(default=0.0, ge=0.0, le=1.0)
    # Tope de casos por unidad: min(multiplicador × RF objetivo, absoluto).
    p6_max_cases_multiplier: int = Field(default=3, gt=0)
    p6_max_cases_absolute: int = Field(default=50, gt=0)

    @field_validator(
        "pipeline_stub_fail_at_stage", "pipeline_stop_after_stage", "llm_base_url", "llm_model",
        "embeddings_base_url", mode="before"
    )
    @classmethod
    def _empty_as_none(cls, value: object) -> object:
        """Permite dejar la variable vacía en `.env` (fallo simulado desactivado, sin URL base)."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("pipeline_stop_after_stage", mode="before")
    @classmethod
    def _lower_stage_key(cls, value: object) -> object:
        """Acepta `P4` igual que `p4` en `PIPELINE_STOP_AFTER_STAGE`."""
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @field_validator("p3_input_template")
    @classmethod
    def _valid_template(cls, value: str) -> str:
        """La plantilla solo admite `{code}` y `{description}` y debe usar `{description}`."""
        try:
            rendered = value.format(code="RF-000", description="\x00")
        except (KeyError, IndexError, ValueError) as exc:
            raise ValueError(
                f"P3_INPUT_TEMPLATE inválida (solo admite {{code}} y {{description}}): {exc}"
            ) from exc
        if "\x00" not in rendered:
            raise ValueError("P3_INPUT_TEMPLATE debe incluir {description}.")
        return value

    @field_validator("p1_story_delimiter_pattern")
    @classmethod
    def _valid_regex(cls, value: str) -> str:
        """Valida que el delimitador de HU sea una expresión regular compilable."""
        try:
            re.compile(value)
        except re.error as exc:
            raise ValueError(f"P1_STORY_DELIMITER_PATTERN es una regex inválida: {exc}") from exc
        return value

    @field_validator("llm_api_key", "embeddings_api_key", "access_token", mode="before")
    @classmethod
    def _empty_secret_as_none(cls, value: object) -> object:
        """`LLM_API_KEY=`, `EMBEDDINGS_API_KEY=` o `ACCESS_TOKEN=` vacías equivalen a no tener clave."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("frontend_origins", mode="before")
    @classmethod
    def _parse_origins(cls, value: object) -> object:
        """Convierte `a,b,c` en lista, descarta vacíos y rechaza el comodín `*`."""
        if isinstance(value, str):
            value = [origin.strip() for origin in value.split(",")]
        if isinstance(value, list):
            origins = [str(origin).strip().rstrip("/") for origin in value if str(origin).strip()]
            if "*" in origins:
                raise ValueError("FRONTEND_ORIGINS no admite '*'; indica orígenes explícitos.")
            return origins
        return value


@lru_cache
def get_settings() -> Settings:
    """Devuelve la configuración cargada una sola vez por proceso."""
    return Settings()
