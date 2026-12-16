"""Acceso a la API con token Bearer compartido (F13-01).

Con `ACCESS_TOKEN` ausente o vacío la dependencia no hace nada (D-1). Con valor exige
`Authorization: Bearer <token>`; si falta o no coincide lanza `Unauthorized` (401, D-4).
El header y el token nunca se registran ni se devuelven en la respuesta.
"""

import secrets
from collections.abc import Callable

from fastapi import Request

from ai_service.config import Settings
from ai_service.core.errors import Unauthorized

_SCHEME = "bearer"


def _bearer_token(header: str | None) -> str | None:
    """Token de `Bearer <token>` (esquema sin distinguir mayúsculas, un espacio); None si no aplica."""
    if not header:
        return None
    scheme, sep, token = header.partition(" ")
    if not sep or scheme.lower() != _SCHEME or not token or token != token.strip():
        return None
    return token


def make_require_access_token(settings: Settings) -> Callable[[Request], None]:
    """Construye la dependencia de FastAPI que protege los routers de datos y acciones."""
    expected = (
        settings.access_token.get_secret_value().encode("utf-8")
        if settings.access_token is not None
        else None
    )

    def require_access_token(request: Request) -> None:
        if expected is None:
            return
        candidate = _bearer_token(request.headers.get("authorization"))
        # `compare_digest` en bytes: en `str` exige ASCII y un header no ASCII lanzaría TypeError.
        if candidate is None or not secrets.compare_digest(candidate.encode("utf-8"), expected):
            raise Unauthorized()

    return require_access_token
