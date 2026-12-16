"""Punto de entrada de la aplicación FastAPI."""

import logging
import time
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from types import TracebackType

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from ai_service.api.errors import register_exception_handlers
from ai_service.api.routes import documents, generations, health, results
from ai_service.api.security import make_require_access_token
from ai_service.clients.clustering import ClusteringClient  # puerto
from ai_service.clients.embeddings import EmbeddingsClient  # puerto
from ai_service.clients.extractor import DocumentTextExtractor  # puerto
from ai_service.clients.llm import LlmClient  # puerto
from ai_service.clients.storage import DocumentStorage  # puerto
from ai_service.config import Settings, get_settings
from ai_service.core.errors import ConfigurationError
from ai_service.core.logging import configure_logging
from ai_service.core.preflight import (
    ConfigProblem,
    construction_problems,
    describe_settings_errors,
    fatal_summary,
)
from ai_service.core.startup_checks import (
    StartupComponent,
    add_component,
    config_error_component,
    describe_error,
    embeddings_component,
    llm_component,
    run_startup_checks,
    secret_values,
    summarize,
    supabase_db_check,
    supabase_storage_check,
)
from ai_service.pipeline.stages import build_real_stages, build_stub_stages
from ai_service.repositories.documents import DocumentsRepository  # puerto
from ai_service.repositories.generations import GenerationsRepository  # puerto
from ai_service.repositories.pipeline_results import PipelineResultsRepository  # puerto
from ai_service.repositories.results import ResultsRepository  # puerto
from ai_service.schemas.common import ComponentStatus
from ai_service.schemas.generations import StageKey
from ai_service.services.documents import DocumentsService
from ai_service.services.generations import GenerationsService
from ai_service.services.pipeline_runs import PipelineRunService, recover_interrupted_generations
from ai_service.services.results import ResultsService

logger = logging.getLogger(__name__)

API_PREFIX = "/api/v1"


class _StartupStep:
    """Cronometra un paso de construcción del arranque y deja su línea `component=… ms=… result=…`.

    Si el paso falla, registra el componente culpable con el traceback original y no suprime la
    excepción (§4.7): el arranque muere igual, pero el log dice qué falló.
    """

    def __init__(self, component: str, secrets: tuple[str, ...], **fields: object) -> None:
        self.component = component
        self.ms = 0
        self._secrets = secrets
        self._fields = "".join(f" {key}={value}" for key, value in fields.items())
        self._started = 0.0

    def __enter__(self) -> "_StartupStep":
        self._started = time.perf_counter()
        return self

    def __exit__(
        self, exc_type: type[BaseException] | None, exc: BaseException | None, tb: TracebackType | None
    ) -> None:
        self.ms = _elapsed_ms(self._started)
        if exc is None:
            logger.info(
                "Componente construido component=%s%s ms=%d result=ok", self.component, self._fields, self.ms
            )
        elif isinstance(exc, Exception):
            logger.error(
                'Arranque fallido en construcción component=%s%s ms=%d result=error detail="%s"',
                self.component, self._fields, self.ms, describe_error(exc, self._secrets),
                exc_info=(exc_type, exc, tb),
            )


def _log_injected(component: str) -> None:
    """Componente inyectado por parámetro: no se construye ni se verifica (regla de inyección)."""
    logger.info("Componente inyectado component=%s result=ok", component)


def _degraded_detail_or_raise(
    settings: Settings, component: str, exc: ConfigurationError, secrets: tuple[str, ...]
) -> str:
    """Política única ante credenciales ausentes del LLM/embeddings (F9-02 D-1).

    Fuera de `soft` re-lanza: el aborto de F9-01 §4.7 queda intacto. En `soft` registra la
    degradación y devuelve el detail (secretos tachados) para el cliente de reserva y el reporte.
    """
    if settings.startup_checks != "soft":
        raise exc
    detail = describe_error(exc, secrets)
    logger.warning('Arranque degradado component=%s detail="%s"', component, detail)
    return detail


def _log_preflight(problems: list[ConfigProblem], header: str) -> None:
    """Bloque único del pre-flight (F9-04): cabecera y una línea `config_* clave=valor` por ítem."""
    fatal = sum(problem.fatal for problem in problems)
    if fatal:
        logger.error("%s problemas_fatales=%d problemas_info=%d", header, fatal, len(problems) - fatal)
    for problem in problems:
        logger.log(logging.ERROR if problem.fatal else logging.INFO, problem.line)


def _load_settings() -> Settings:
    """`get_settings()` con reporte legible: lista TODOS los errores y re-lanza (fail-fast, D-2)."""
    try:
        return get_settings()
    except ValidationError as exc:
        _log_preflight(describe_settings_errors(exc), "Configuración inválida al arrancar")
        raise


def _elapsed_ms(started: float) -> int:
    return int((time.perf_counter() - started) * 1000)


def create_app(
    settings: Settings | None = None,
    *,
    generations_repository: GenerationsRepository | None = None,
    documents_repository: DocumentsRepository | None = None,
    documents_storage: DocumentStorage | None = None,
    pipeline_results_repository: PipelineResultsRepository | None = None,
    results_repository: ResultsRepository | None = None,
    llm_client: LlmClient | None = None,
    embeddings_client: EmbeddingsClient | None = None,
    clustering_client: ClusteringClient | None = None,
    extractor: DocumentTextExtractor | None = None,
) -> FastAPI:
    """Construye la aplicación.

    Repositorios, Storage, clientes LLM/embeddings/clustering y extractor se inyectan en
    tests (R-DI-4); si no, se usan Supabase, las factories (`LLM_PROVIDER`,
    `EMBEDDINGS_PROVIDER`, `CLUSTERING_ALGORITHM`) y los extractores TXT/PDF/DOCX reales.
    `PIPELINE_STAGES` elige entre P1–P4 reales (`real`) o las siete etapas simuladas (`stub`).
    """
    configure_logging()
    app_settings = settings or _load_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        started = time.perf_counter()
        logger.info(
            "Arranque iniciado pipeline_stages=%s llm_provider=%s embeddings_provider=%s checks=%s",
            app_settings.pipeline_stages, app_settings.llm_provider, app_settings.embeddings_provider,
            app_settings.startup_checks,
        )
        secrets = secret_values(app_settings)
        # Solo se verifica lo que el propio lifespan construye; lo inyectado no (F9-01 §4.3).
        checks: list[StartupComponent] = []
        real_stages = app_settings.pipeline_stages == "real"
        generations_repo = generations_repository
        documents_repo = documents_repository
        storage = documents_storage
        results_repo = pipeline_results_repository
        read_repo = results_repository  # lectura de resultados (F12-01)
        needs_results = real_stages and results_repo is None
        if generations_repo is None or documents_repo is None or storage is None or needs_results:
            from ai_service.clients.supabase import create_supabase_client
            from ai_service.clients.supabase_storage import SupabaseDocumentStorage  # adaptador
            from ai_service.repositories.supabase_documents import SupabaseDocumentsRepository  # adaptador
            from ai_service.repositories.supabase_generations import SupabaseGenerationsRepository  # adaptador
            from ai_service.repositories.supabase_pipeline_results import SupabasePipelineResultsRepository  # adaptador
            from ai_service.repositories.supabase_results import SupabaseResultsRepository  # adaptador

            with _StartupStep("supabase_db", secrets):
                client = create_supabase_client(app_settings)
                generations_repo = generations_repo or SupabaseGenerationsRepository(client)
                documents_repo = documents_repo or SupabaseDocumentsRepository(client)
                if needs_results:
                    results_repo = SupabasePipelineResultsRepository(client)
                read_repo = read_repo or SupabaseResultsRepository(client)
            checks.append(supabase_db_check(client))
            if storage is None:
                with _StartupStep("supabase_storage", secrets, bucket=app_settings.documents_bucket):
                    storage = SupabaseDocumentStorage(client, app_settings.documents_bucket)
                checks.append(supabase_storage_check(client, app_settings.documents_bucket))
            else:
                _log_injected("supabase_storage")
        else:
            _log_injected("supabase_db")
        if read_repo is None:
            # Repos inyectados sin lector de resultados: uno en memoria vacío (no rompe tests previos).
            from ai_service.repositories.in_memory import InMemoryResultsRepository, InMemoryStore

            read_repo = InMemoryResultsRepository(InMemoryStore())

        # Quien construye, cierra (R-FA-7): solo se registran los clientes de las factories,
        # y en orden inverso, aunque el arranque falle a mitad.
        async with AsyncExitStack() as closers:
            llm = llm_client
            if llm is None:
                from ai_service.clients.llm_factory import LlmClientFactory  # factory (R-FA-5)

                try:
                    with _StartupStep("llm", secrets, provider=app_settings.llm_provider):
                        llm = LlmClientFactory.create(app_settings)
                except ConfigurationError as exc:
                    # `soft`: arranca sin LLM; la generación fallará en P2 (F9-02).
                    from ai_service.clients.unconfigured import UnconfiguredLlmClient

                    detail = _degraded_detail_or_raise(app_settings, "llm", exc, secrets)
                    llm = UnconfiguredLlmClient(detail)
                    checks.append(config_error_component("llm", detail))
                else:
                    checks.append(llm_component(app_settings))
                closers.push_async_callback(llm.aclose)
            else:
                _log_injected("llm")

            embeddings = embeddings_client
            if embeddings is None:
                from ai_service.clients.embeddings_factory import EmbeddingsClientFactory  # factory (R-FA-5)

                step = _StartupStep(
                    "embeddings", secrets,
                    provider=app_settings.embeddings_provider, model=app_settings.embeddings_model,
                )
                try:
                    with step:
                        embeddings = EmbeddingsClientFactory.create(app_settings)
                except ConfigurationError as exc:
                    # `soft`: arranca sin embeddings; la generación fallará en P3 (F9-02).
                    from ai_service.clients.unconfigured import UnconfiguredEmbeddingsClient

                    detail = _degraded_detail_or_raise(app_settings, "embeddings", exc, secrets)
                    embeddings = UnconfiguredEmbeddingsClient(detail)
                    checks.append(config_error_component("embeddings", detail))
                else:
                    checks.append(embeddings_component(app_settings, step.ms))
                closers.push_async_callback(embeddings.aclose)
            else:
                _log_injected("embeddings")

            clustering = clustering_client
            if clustering is None:
                from ai_service.clients.clustering_factory import ClusteringClientFactory  # factory (R-FA-5)

                with _StartupStep("clustering", secrets, algorithm=app_settings.clustering_algorithm):
                    clustering = ClusteringClientFactory.create(app_settings)
                closers.push_async_callback(clustering.aclose)
            else:
                _log_injected("clustering")

            document_extractor = extractor
            if document_extractor is None:
                # Sin factory (D-EXT-5): los tres adaptadores coexisten y el tipo de archivo elige.
                from ai_service.clients.composite_extractor import CompositeDocumentExtractor
                from ai_service.clients.docx_extractor import DocxDocumentExtractor  # adaptador
                from ai_service.clients.pdf_extractor import PdfDocumentExtractor  # adaptador
                from ai_service.clients.txt_extractor import TxtDocumentExtractor  # adaptador
                from ai_service.pipeline.contracts.common import FileType

                with _StartupStep("extractor", secrets):
                    document_extractor = CompositeDocumentExtractor(
                        {
                            FileType.TXT: TxtDocumentExtractor(),
                            FileType.PDF: PdfDocumentExtractor(),
                            FileType.DOCX: DocxDocumentExtractor(),
                        }
                    )
            else:
                _log_injected("extractor")

            # Las etapas los reciben por constructor (`build_real_stages`; P2 y P6 comparten el LLM).
            # Nadie más debe leerlos de aquí.
            app.state.llm_client = llm
            app.state.embeddings_client = embeddings
            app.state.clustering_client = clustering
            app.state.extractor = document_extractor

            # Una sola vez por arranque, en paralelo; `strict` aborta aquí con StartupCheckError.
            # Con `stub` no se verifica nada (F9-01 §4.3): solo quedan los logs de construcción.
            if not real_stages and checks:
                logger.info("Verificación omitida pipeline_stages=stub componentes=%d", len(checks))
            report = await run_startup_checks(app_settings, checks if real_stages else ())

            # Supone un único proceso: nada activo puede seguir vivo tras el arranque.
            recovery_started = time.perf_counter()
            try:
                interrupted = await recover_interrupted_generations(generations_repo)
            except Exception as exc:
                detail = describe_error(exc, secrets)
                ms = _elapsed_ms(recovery_started)
                if app_settings.startup_checks != "soft":
                    logger.exception(
                        'Arranque fallido en construcción component=recovery ms=%d result=error detail="%s"', ms, detail
                    )
                    raise
                # `soft`: el servicio sigue vivo y declara el fallo en /health/components.
                logger.exception('Recuperación de arranque component=recovery ms=%d result=error detail="%s"', ms, detail)
                report = add_component(
                    report, ComponentStatus(name="recovery", status="error", latency_ms=ms, detail=detail)
                )
            else:
                logger.info(
                    "Recuperación de arranque generaciones_interrumpidas=%d ms=%d",
                    len(interrupted), _elapsed_ms(recovery_started),
                )

            # Pre-flight (F9-04): todas las exigencias conocidas de una vez, antes que los builders,
            # que siguen validando (fuente de verdad). Lo informativo nunca es fatal (D-4).
            problems = construction_problems(app_settings)
            _log_preflight(problems, "Pre-flight de construcción fallido")
            with _StartupStep("pipeline", secrets, stages=app_settings.pipeline_stages):
                if any(problem.fatal for problem in problems):
                    raise ConfigurationError(fatal_summary(problems))
                if real_stages:
                    assert results_repo is not None
                    stages = build_real_stages(
                        app_settings,
                        documents=documents_repo,
                        storage=storage,
                        extractor=document_extractor,
                        llm_client=llm,
                        results=results_repo,
                        embeddings_client=embeddings,
                        clustering_client=clustering,
                    )
                else:
                    stages = build_stub_stages(
                        app_settings.pipeline_stub_delay_seconds, app_settings.pipeline_stub_fail_at_stage
                    )
            # Parada limpia tras la etapa N (calibración, calibracion_stop.md). None = run completo.
            stop_after = (
                StageKey(app_settings.pipeline_stop_after_stage)
                if app_settings.pipeline_stop_after_stage is not None
                else None
            )
            app.state.generations_service = GenerationsService(
                generations=generations_repo,
                documents=documents_repo,
                pipeline_runs=PipelineRunService(generations_repo, stages, stop_after=stop_after),
                default_method_type=app_settings.default_method_type,
            )
            app.state.results_service = ResultsService(generations_repo, read_repo)
            app.state.documents_service = DocumentsService(
                documents=documents_repo,
                generations=generations_repo,
                storage=storage,
                max_upload_size_bytes=app_settings.max_upload_size_bytes,
            )
            app.state.startup_report = report
            logger.log(
                logging.INFO if report.status == "ok" else logging.WARNING,
                "Servicio iniciado checks=%s ms_total=%d status=%s",
                summarize(report), _elapsed_ms(started), report.status,
            )
            yield

    # Con `ACCESS_TOKEN` definido no se publican /docs, /redoc ni /openapi.json (F13-01 D-3).
    auth_enabled = app_settings.access_token is not None
    docs_kwargs: dict[str, None] = (
        {"docs_url": None, "redoc_url": None, "openapi_url": None} if auth_enabled else {}
    )
    app = FastAPI(title="TestGen API", version="2.0.0", lifespan=lifespan, **docs_kwargs)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.frontend_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type", "Authorization"],
    )
    register_exception_handlers(app)
    # Dependencia por router, no middleware: el preflight OPTIONS (sin Authorization) lo
    # responde CORSMiddleware antes de enrutar. Health queda público (F13-01 D-2).
    protected = [Depends(make_require_access_token(app_settings))]
    app.include_router(health.router, prefix=API_PREFIX)
    app.include_router(documents.router, prefix=API_PREFIX, dependencies=protected)
    app.include_router(generations.router, prefix=API_PREFIX, dependencies=protected)
    app.include_router(results.router, prefix=API_PREFIX, dependencies=protected)
    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("ai_service.main:app", host="127.0.0.1", port=8000)
