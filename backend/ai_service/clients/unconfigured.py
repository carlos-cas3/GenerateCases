"""Clientes de reserva para LLM/embeddings sin configurar (F9-02).

Con `STARTUP_CHECKS=soft`, si la factory lanza `ConfigurationError` (credenciales ausentes),
`main.py` construye uno de estos en su lugar: el servicio arranca `degraded` y la primera
etapa que los use falla como ante un proveedor caído. Implementan los puertos por duck typing
(R-AP-3); no abren conexiones, así que `aclose` no hace nada. No pasan por las factories:
la política de modo vive en `main.py`.
"""

from ai_service.clients.embeddings import EmbeddingsRequest, EmbeddingsResponse
from ai_service.clients.llm import LlmRequest, LlmResponse
from ai_service.core.errors import EmbeddingsNotConfiguredError, LlmNotConfiguredError


class UnconfiguredLlmClient:
    """`LlmClient` que lanza `LlmNotConfiguredError` con el motivo del arranque en cada llamada."""

    def __init__(self, detail: str) -> None:
        self.detail = detail

    async def complete(self, request: LlmRequest) -> LlmResponse:
        raise LlmNotConfiguredError(f"El modelo de lenguaje no está configurado: {self.detail}")

    async def aclose(self) -> None:
        return None


class UnconfiguredEmbeddingsClient:
    """`EmbeddingsClient` que lanza `EmbeddingsNotConfiguredError` con el motivo del arranque."""

    def __init__(self, detail: str) -> None:
        self.detail = detail

    async def embed(self, request: EmbeddingsRequest) -> EmbeddingsResponse:
        raise EmbeddingsNotConfiguredError(f"El proveedor de embeddings no está configurado: {self.detail}")

    async def aclose(self) -> None:
        return None
