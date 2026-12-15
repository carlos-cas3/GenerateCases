"""Fixtures: app con repositorios en memoria, delay 0 y sin Supabase."""

from collections.abc import Callable, Iterator
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from ai_service.clients.clustering_fake import FakeClusteringClient
from ai_service.clients.embeddings_fake import FakeEmbeddingsClient
from ai_service.clients.extractor_fake import FakeDocumentExtractor
from ai_service.clients.llm_fake import FakeLlmClient
from ai_service.config import Settings
from ai_service.main import create_app
from ai_service.repositories.in_memory import (
    InMemoryDocumentsRepository,
    InMemoryGenerationsRepository,
    InMemoryResultsRepository,
    InMemoryStore,
)
from ai_service.schemas.records import DocumentRecord
from tests.factories import FakeDocumentStorage

DOCUMENT_ID = UUID("6f9d1c2e-0a4b-4c8d-9e1f-2b3c4d5e6f70")
DOCUMENT_NAME = "historias-release-1.txt"


@pytest.fixture
def store() -> InMemoryStore:
    store = InMemoryStore()
    store.documents[DOCUMENT_ID] = DocumentRecord(
        id=DOCUMENT_ID,
        filename=DOCUMENT_NAME,
        file_type="txt",
        size_bytes=4821,
        storage_path=f"{DOCUMENT_ID}/{DOCUMENT_NAME}",
        checksum="9b74c9897bac770ffc029102a200c5de",
        uploaded_at=datetime(2026, 10, 25, 12, 0, tzinfo=UTC),
    )
    return store


def make_settings(**overrides: Any) -> Settings:
    # `stub` por defecto: los tests de API no programan respuestas de LLM ni extractor.
    values: dict[str, Any] = {"pipeline_stub_delay_seconds": 0, "pipeline_stages": "stub", **overrides}
    return Settings(_env_file=None, **values)


ClientFactory = Callable[..., TestClient]


@pytest.fixture
def storage() -> FakeDocumentStorage:
    return FakeDocumentStorage()


@pytest.fixture
def client_factory(store: InMemoryStore, storage: FakeDocumentStorage) -> Iterator[ClientFactory]:
    """Crea clientes con ajustes opcionales; se cierran al terminar el test."""
    opened: list[TestClient] = []

    def factory(*, raise_server_exceptions: bool = True, generations_repository: Any = None, **overrides: Any) -> TestClient:
        app = create_app(
            make_settings(**overrides),
            generations_repository=generations_repository or InMemoryGenerationsRepository(store),
            documents_repository=InMemoryDocumentsRepository(store),
            documents_storage=storage,
            results_repository=InMemoryResultsRepository(store),
            llm_client=FakeLlmClient(),
            embeddings_client=FakeEmbeddingsClient(),
            clustering_client=FakeClusteringClient(),
            extractor=FakeDocumentExtractor(),
        )
        client = TestClient(app, raise_server_exceptions=raise_server_exceptions)
        client.__enter__()
        opened.append(client)
        return client

    yield factory
    for client in opened:
        client.__exit__(None, None, None)


@pytest.fixture
def client(client_factory: ClientFactory) -> TestClient:
    return client_factory()
