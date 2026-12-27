"""Excepciones de dominio. No conocen HTTP; `api/errors.py` las traduce."""

from typing import TYPE_CHECKING, Any, ClassVar

if TYPE_CHECKING:
    from ai_service.schemas.common import StartupReport


class AppError(Exception):
    """Error de aplicación con código estable y mensaje seguro para el cliente."""

    code: ClassVar[str] = "INTERNAL_ERROR"
    default_message: ClassVar[str] = "Ocurrió un error interno."

    def __init__(self, message: str | None = None, details: dict[str, Any] | list[Any] | None = None) -> None:
        self.message = message or self.default_message
        self.details: dict[str, Any] | list[Any] = details if details is not None else {}
        super().__init__(self.message)


class Unauthorized(AppError):
    """Falta la clave de acceso Bearer o no coincide con `ACCESS_TOKEN` (F13-01)."""

    code = "UNAUTHORIZED"
    default_message = "Se requiere una clave de acceso válida."


class DocumentNotFound(AppError):
    code = "DOCUMENT_NOT_FOUND"
    default_message = "El documento indicado no existe."


class DocumentInUse(AppError):
    code = "DOCUMENT_IN_USE"
    default_message = "El documento tiene generaciones asociadas y no puede eliminarse."


class InvalidDocumentUpload(AppError):
    code = "VALIDATION_ERROR"
    default_message = "El archivo está vacío."


class PayloadTooLarge(AppError):
    code = "PAYLOAD_TOO_LARGE"
    default_message = "El archivo supera el tamaño máximo permitido."


class UnsupportedMediaType(AppError):
    code = "UNSUPPORTED_MEDIA_TYPE"
    default_message = "Tipo de archivo no soportado. Use TXT, PDF o DOCX."


class GenerationNotFound(AppError):
    code = "GENERATION_NOT_FOUND"
    default_message = "La generación indicada no existe."


class GenerationInProgress(AppError):
    code = "GENERATION_IN_PROGRESS"
    default_message = "La generación está en procesamiento y no puede eliminarse."


class GenerationNotActive(AppError):
    code = "GENERATION_NOT_ACTIVE"
    default_message = "La generación ya terminó y no puede cancelarse."


class ReuseSourceNotFound(AppError):
    """La generación origen de `reuse_from_generation_id` no existe (F12-02)."""

    code = "REUSE_SOURCE_NOT_FOUND"
    default_message = "La generación origen indicada no existe."


class ReuseSourceInvalid(AppError):
    """La generación origen no cumple las condiciones para reutilizar P1/P2; `details.reason` dice cuál."""

    code = "REUSE_SOURCE_INVALID"
    default_message = "La generación origen no se puede reutilizar."


class TestCaseNotFound(AppError):
    __test__ = False  # no es una clase de pytest

    code = "TEST_CASE_NOT_FOUND"
    default_message = "El caso de prueba indicado no existe en esta generación."


class FeatureNotImplemented(AppError):
    code = "NOT_IMPLEMENTED"
    default_message = "Funcionalidad aún no implementada."


class LlmError(AppError):
    """Fallo en la llamada al LLM. Los adaptadores lo lanzan; las etapas lo capturan."""

    code = "LLM_ERROR"
    default_message = "Falló la llamada al modelo de lenguaje."


class LlmRateLimitError(LlmError):
    """El proveedor rechazó la llamada por límite de tasa. Reintentable."""

    code = "LLM_RATE_LIMIT"
    default_message = "El proveedor del modelo de lenguaje rechazó la llamada por límite de tasa."


class LlmInvalidResponseError(LlmError):
    """La respuesta no es JSON válido o no supera la validación del contrato."""

    code = "LLM_INVALID_OUTPUT"
    default_message = "La respuesta del modelo de lenguaje no es válida."


class LlmContextLengthError(LlmError):
    """El prompt supera el límite de tokens del modelo."""

    code = "LLM_CONTEXT_LENGTH"
    default_message = "El prompt supera el límite de contexto del modelo."


class LlmNotConfiguredError(LlmError):
    """El LLM no se pudo construir al arrancar (credenciales ausentes, `soft`; F9-02).

    Lo lanza `UnconfiguredLlmClient` en cada uso. Las etapas lo tratan como un proveedor caído;
    el código solo distingue la causa en sus logs (el stage sigue fallando con `LLM_UNAVAILABLE`).
    """

    code = "LLM_NOT_CONFIGURED"
    default_message = "El modelo de lenguaje no está configurado."


class EmbeddingsError(AppError):
    """Fallo en la generación de embeddings. Los adaptadores lo lanzan; P3 lo captura."""

    code = "EMBEDDING_PROVIDER_UNAVAILABLE"
    default_message = "Falló la generación de embeddings."


class EmbeddingsNotConfiguredError(EmbeddingsError):
    """El cliente de embeddings no se pudo construir al arrancar (credenciales ausentes, `soft`; F9-02).

    Lo lanza `UnconfiguredEmbeddingsClient` en cada uso; P3 lo trata como un proveedor caído.
    """

    code = "EMBEDDINGS_NOT_CONFIGURED"
    default_message = "El proveedor de embeddings no está configurado."


class EmbeddingsDimensionError(EmbeddingsError):
    """Los vectores devueltos tienen una dimensión distinta a la esperada."""

    code = "EMBEDDING_DIMENSION_MISMATCH"
    default_message = "Los vectores devueltos tienen una dimensión inesperada."


class EmbeddingsInvalidVectorError(EmbeddingsError):
    """Un vector contiene NaN o valores infinitos."""

    code = "EMBEDDING_INVALID_VECTOR"
    default_message = "El proveedor devolvió un vector con valores no válidos."


class ClusteringError(AppError):
    """Fallo en el clustering. Los adaptadores lo lanzan; P4 lo captura.

    Código alineado con el catálogo de errores de P4 (`pipeline_design.md`).
    """

    code = "CLUSTERING_FAILED"
    default_message = "Falló el algoritmo de clustering."


class StoredDocumentUnavailable(AppError):
    """No se pudo leer el archivo desde Storage. Lo lanza el adaptador; P1 lo captura."""

    code = "DOCUMENT_UNREADABLE"
    default_message = "No se pudo leer el archivo del documento."


class DocumentExtractionError(AppError):
    """Fallo al extraer texto del archivo. Lo lanzan los adaptadores; P1 lo captura."""

    code = "DOCUMENT_UNREADABLE"
    default_message = "No se pudo extraer el texto del documento."


class PersistenceError(AppError):
    """Fallo al persistir resultados de una etapa (RPC `persist_pN_*`). Las etapas lo capturan."""

    code = "PERSISTENCE_FAILED"
    default_message = "No se pudieron guardar los resultados de la etapa."


class InvalidReferenceError(PersistenceError):
    """La RPC rechazó una referencia rota (HU/RF inexistente; errcode `23503`)."""

    code = "INVALID_STORY_REFERENCE"
    default_message = "Los resultados referencian historias de usuario o requisitos inexistentes."


class MissingIdentifierError(PersistenceError):
    """La RPC rechazó una fila sin un identificador obligatorio (errcode `23502`)."""

    code = "MISSING_IDENTIFIER"
    default_message = "Los resultados contienen filas sin un identificador obligatorio."


class DuplicateEntryError(PersistenceError):
    """La RPC rechazó entradas duplicadas en el payload (errcode `23505`, T-02)."""

    code = "DUPLICATE_ENTRY"
    default_message = "Los resultados contienen entradas duplicadas."


class InvalidStateTransition(Exception):
    """Una actualización con guarda de estado no afectó ninguna fila. Error interno."""


class ConfigurationError(Exception):
    """Falta configuración crítica para arrancar el servicio."""


class StartupCheckError(Exception):
    """Aborto del arranque con `STARTUP_CHECKS=strict`: algún componente falló su verificación.

    No es un `AppError`: no se traduce a respuesta HTTP. Lleva adjunto el `StartupReport` completo.
    """

    def __init__(self, report: "StartupReport") -> None:
        self.report = report
        failed = [component.name for component in report.components if component.status == "error"]
        super().__init__(f"Arranque fallido componentes_error={', '.join(failed)}")
