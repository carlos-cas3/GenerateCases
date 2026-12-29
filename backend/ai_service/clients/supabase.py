"""Cliente de Supabase con la clave de servicio. Solo lo usan los repositorios."""

from supabase import Client, create_client

from ai_service.config import Settings
from ai_service.core.errors import ConfigurationError


def create_supabase_client(settings: Settings) -> Client:
    """Crea el cliente o falla de forma explícita si faltan credenciales."""
    if not settings.supabase_url or settings.supabase_service_role_key is None:
        raise ConfigurationError("SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son obligatorias.")
    client = create_client(settings.supabase_url, settings.supabase_service_role_key.get_secret_value())
    _use_http1(client)
    return client


def _use_http1(client: Client) -> None:
    """Cambia la sesión PostgREST a HTTP/1.1 (d-13, D-7).

    Los repositorios comparten el cliente entre hilos (`asyncio.to_thread`) y la sesión HTTP/2 que
    crea postgrest-py no lo admite: con llamadas simultáneas falla con `LocalProtocolError` o
    `RemoteProtocolError`. Con HTTP/1.1 cada llamada en vuelo toma su propia conexión del pool.
    """
    default = client.postgrest.session
    # `type(default)`: la misma librería HTTP que use la versión instalada de postgrest-py.
    client.postgrest.session = type(default)(
        base_url=default.base_url,
        headers=default.headers,
        timeout=default.timeout,
        follow_redirects=True,
        http2=False,
    )
    default.close()
