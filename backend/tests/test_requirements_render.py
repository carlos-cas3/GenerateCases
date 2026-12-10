"""Guard contra drift de `requirements-render.txt` (Fase 9, issue F9-03 §6.2). Offline.

El build de Render instala el conjunto liviano: núcleo runtime sin la cadena torch
(`sentence-transformers`) ni deps de tests. Local/experimento sigue con `requirements.txt`.
"""

import re
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
RENDER_REQUIREMENTS = BACKEND_DIR / "requirements-render.txt"

RUNTIME_CORE = (
    "fastapi",
    "supabase",
    "openai",
    "anthropic",
    "httpx",
    "hdbscan",
    "numpy",
    "pdfplumber",
    "python-docx",
    "python-multipart",
)
TEST_ONLY_PREFIXES = ("pytest", "pyyaml", "jsonschema", "rfc3339")


def _package_names(path: Path) -> set[str]:
    """Nombres de paquete normalizados (PEP 503), sin extras, versiones ni comentarios."""
    names: set[str] = set()
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        match = re.match(r"[A-Za-z0-9][A-Za-z0-9._-]*", line)
        assert match, f"Línea no reconocida en {path.name}: {raw!r}"
        names.add(re.sub(r"[-_.]+", "-", match.group(0)).lower())
    return names


@pytest.fixture(scope="module")
def render_packages() -> set[str]:
    return _package_names(RENDER_REQUIREMENTS)


def test_render_requirements_file_exists() -> None:
    assert RENDER_REQUIREMENTS.is_file()


@pytest.mark.parametrize("package", RUNTIME_CORE)
def test_render_requirements_has_runtime_core(render_packages: set[str], package: str) -> None:
    assert package in render_packages


def test_render_requirements_excludes_heavy_chain(render_packages: set[str]) -> None:
    assert "sentence-transformers" not in render_packages
    assert "torch" not in render_packages


@pytest.mark.parametrize("prefix", TEST_ONLY_PREFIXES)
def test_render_requirements_excludes_test_deps(render_packages: set[str], prefix: str) -> None:
    assert not [name for name in render_packages if name.startswith(prefix)]
