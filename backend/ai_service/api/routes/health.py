"""Endpoints de salud: liveness (`/health`) y diagnóstico del arranque (`/health/components`)."""

from fastapi import APIRouter, Request

from ai_service.schemas.common import Health, StartupReport

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=Health, operation_id="getHealth")
async def get_health() -> Health:
    """Comprueba que el servicio responde."""
    return Health()


@router.get("/health/components", response_model=StartupReport, operation_id="getHealthComponents")
async def get_health_components(request: Request) -> StartupReport:
    """Reporte del último arranque: estado por componente, latencia y detalle.

    Lee el reporte cacheado en el arranque: no hace red por petición (F9-01 D-5).
    """
    report: StartupReport = request.app.state.startup_report
    return report
