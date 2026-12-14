"""Cancelación cooperativa del pipeline (F9-05). No conoce Supabase ni FastAPI.

El endpoint solo escribe la intención (`generations.cancelled_at`). El pipeline la consulta con un
`CancellationToken` en los límites de etapa y de llamada, y corta lanzando `PipelineCancelled`. La
llamada en vuelo no se aborta: termina y su resultado se conserva (D-6).
"""

import logging
import time
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any

from ai_service.schemas.generations import LlmRun, StageWarning

logger = logging.getLogger(__name__)

CACHE_SECONDS = 1.0

CANCELLED_WITH_PARTIAL_CODE = "CANCELLED_WITH_PARTIAL"


class PipelineCancelled(Exception):
    """La etapa en curso se detuvo por cancelación. Lleva los metadatos parciales que persistir."""

    def __init__(
        self,
        *,
        warnings: tuple[StageWarning, ...] = (),
        llm_runs: tuple[LlmRun, ...] = (),
        runtime_info: dict[str, Any] | None = None,
    ) -> None:
        super().__init__("Generación cancelada.")
        self.warnings = warnings
        self.llm_runs = llm_runs
        self.runtime_info = runtime_info


class CancellationToken:
    """Consulta si se pidió cancelar una ejecución. Uno por ejecución, nunca compartido (D-F9-4).

    `read` devuelve `cancelled_at` (o `None`). Las respuestas negativas se cachean `CACHE_SECONDS`
    (D-9) y la positiva para siempre: una cancelación no se deshace. Si la lectura falla se sigue
    como no cancelada, porque un fallo transitorio no debe tumbar la generación.
    """

    def __init__(
        self, read: Callable[[], Awaitable[datetime | None]], *, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self._read = read
        self._clock = clock
        self._cancelled = False
        self._checked_at: float | None = None
        self._read_failed = False

    @classmethod
    def never(cls) -> "CancellationToken":
        """Token que nunca cancela (ejecuciones sin intención persistida, p. ej. tests o scripts)."""

        async def _read() -> datetime | None:
            return None

        return cls(_read)

    async def __call__(self, *, fresh: bool = False) -> bool:
        """`True` si se pidió cancelar. `fresh` ignora la caché (último chequeo antes de completar)."""
        if self._cancelled:
            return True
        now = self._clock()
        if not fresh and self._checked_at is not None and now - self._checked_at < CACHE_SECONDS:
            return False
        self._checked_at = now
        try:
            self._cancelled = await self._read() is not None
        except Exception:
            if not self._read_failed:  # una sola vez por ejecución: se consulta cada segundo
                logger.warning("No se pudo consultar la cancelación; el pipeline continúa", exc_info=True)
            self._read_failed = True
        return self._cancelled

    async def raise_if_cancelled(self) -> None:
        """Lanza `PipelineCancelled` (sin datos parciales) si se pidió cancelar."""
        if await self():
            raise PipelineCancelled()
