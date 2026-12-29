"""Recuperación de ejecuciones interrumpidas al arrancar (criterio 9)."""

from uuid import uuid4

from ai_service.repositories.supabase_generations import SupabaseGenerationsRepository
from ai_service.schemas.generations import GenerationStatus, GenerationSummary, StageKey, StageStatus
from ai_service.services.pipeline_runs import INTERRUPTED_MESSAGE
from tests.conftest import DOCUMENT_ID, ClientFactory
from tests.factories import BASE_TIME, add_generation


def _counts(**values: int) -> dict[str, int]:
    return dict.fromkeys(GenerationSummary.model_fields, 0) | values


def test_startup_marks_active_generations_failed(client_factory: ClientFactory, store) -> None:
    running = add_generation(
        store,
        document_id=DOCUMENT_ID,
        status=GenerationStatus.RUNNING,
        stage_statuses={StageKey.P1: StageStatus.COMPLETED, StageKey.P2: StageStatus.RUNNING},
    )
    queued = add_generation(store, document_id=DOCUMENT_ID, status=GenerationStatus.QUEUED)
    completed = add_generation(
        store,
        document_id=DOCUMENT_ID,
        status=GenerationStatus.COMPLETED,
        stage_statuses={key: StageStatus.COMPLETED for key in StageKey},
    )
    store.user_stories[running] = {"HU-001": {}, "HU-002": {}}
    store.user_stories[completed] = {"HU-001": {}}  # su summary no debe recalcularse

    client = client_factory()  # el lifespan ejecuta la recuperación

    body = client.get(f"/api/v1/generations/{running}").json()
    assert body["status"] == "failed"
    assert body["error_message"] == INTERRUPTED_MESSAGE
    assert body["completed_at"] is not None
    assert body["summary"] == _counts(user_stories_count=2)
    stages = {s["key"]: s for s in body["stages"]}
    assert stages["p1"]["status"] == "completed"
    assert stages["p2"]["status"] == "failed"
    assert stages["p2"]["error_message"] == INTERRUPTED_MESSAGE
    assert stages["p2"]["completed_at"] is not None
    assert all(stages[k]["status"] == "pending" for k in ("p3", "p4", "p5", "p6", "p7"))

    body = client.get(f"/api/v1/generations/{queued}").json()
    assert body["status"] == "failed"
    assert body["error_message"] == INTERRUPTED_MESSAGE
    assert all(s["status"] == "pending" for s in body["stages"])
    assert body["summary"] == _counts()

    body = client.get(f"/api/v1/generations/{completed}").json()
    assert body["status"] == "completed"
    assert body["summary"] is None  # la recuperación no toca las ya cerradas

    # Tras la recuperación, la generación ya es final y puede eliminarse.
    assert client.delete(f"/api/v1/generations/{running}").status_code == 204


def test_startup_closes_generations_with_pending_cancellation_as_cancelled(client_factory: ClientFactory, store) -> None:
    cancelled = add_generation(
        store,
        document_id=DOCUMENT_ID,
        status=GenerationStatus.RUNNING,
        stage_statuses={StageKey.P1: StageStatus.COMPLETED, StageKey.P2: StageStatus.RUNNING},
    )
    store.generations[cancelled].cancelled_at = BASE_TIME
    store.user_stories[cancelled] = {"HU-001": {}}
    interrupted = add_generation(
        store, document_id=DOCUMENT_ID, status=GenerationStatus.RUNNING, stage_statuses={StageKey.P1: StageStatus.RUNNING}
    )

    client = client_factory()

    body = client.get(f"/api/v1/generations/{cancelled}").json()
    assert body["status"] == "cancelled"
    assert body["error_message"] is None and body["completed_at"] is not None
    stages = {s["key"]: s for s in body["stages"]}
    assert stages["p1"]["status"] == "completed"
    assert stages["p2"]["status"] == "cancelled"
    assert stages["p2"]["error_code"] is None and stages["p2"]["completed_at"] is not None
    assert stages["p3"]["status"] == "pending"
    assert body["summary"] == _counts(user_stories_count=1)

    body = client.get(f"/api/v1/generations/{interrupted}").json()
    assert body["status"] == "failed"
    assert body["stages"][0]["status"] == "failed"
    assert body["stages"][0]["error_code"] == "INTERRUPTED"
    assert body["summary"] == _counts()


def test_startup_keeps_the_failed_units_published_by_p6(client_factory: ClientFactory, store) -> None:
    """Reinicio durante P7: el `P6Output` ya no existe, pero su conteo estaba publicado."""
    generation_id = add_generation(
        store,
        document_id=DOCUMENT_ID,
        status=GenerationStatus.RUNNING,
        stage_statuses={key: StageStatus.COMPLETED for key in StageKey} | {StageKey.P7: StageStatus.RUNNING},
    )
    store.test_cases[generation_id] = {"CP-001": {}}
    store.generations[generation_id].summary = _counts(test_cases_count=1, test_cases_failed_units=2)

    body = client_factory().get(f"/api/v1/generations/{generation_id}").json()

    assert body["status"] == "failed"
    assert body["summary"] == _counts(test_cases_count=1, test_cases_failed_units=2)


class _Query:
    """Doble mínimo del query builder de PostgREST: registra la cadena y devuelve filas fijas."""

    def __init__(self, calls: list, table: str, rows: list[dict]) -> None:
        self._calls, self._table, self._rows = calls, table, rows
        self._chain: list[tuple] = []

    def __getattr__(self, name: str):
        def method(*args, **kwargs):
            self._chain.append((name, *args))
            return self

        return method

    def execute(self):
        self._calls.append((self._table, self._chain))
        ids = next((step[2] for step in self._chain if step[0] == "in_" and step[1] == "id"), None)
        rows = self._rows if ids is None else [row for row in self._rows if row["id"] in ids]
        return type("Response", (), {"data": rows})()


class _Client:
    def __init__(self, rows: list[dict]) -> None:
        self.calls: list = []
        self._rows = rows

    def table(self, name: str) -> _Query:
        return _Query(self.calls, name, self._rows)


async def test_supabase_mark_interrupted_splits_by_cancelled_at() -> None:
    cancelled, interrupted = str(uuid4()), str(uuid4())
    client = _Client([{"id": cancelled, "cancelled_at": BASE_TIME.isoformat()}, {"id": interrupted}])

    ids = await SupabaseGenerationsRepository(client).mark_interrupted(message="m", code="INTERRUPTED", at=BASE_TIME)

    assert {str(value) for value in ids} == {cancelled, interrupted}
    at = BASE_TIME.isoformat()
    updates = [(table, dict([chain[0]])["update"], chain[1][2]) for table, chain in client.calls[1:]]
    assert updates == [
        ("generation_stages", {"completed_at": at, "status": "cancelled"}, [cancelled]),
        ("generations", {"completed_at": at, "status": "cancelled"}, [cancelled]),
        ("generation_stages", {"completed_at": at, "status": "failed", "error_message": "m", "error_code": "INTERRUPTED"}, [interrupted]),
        ("generations", {"completed_at": at, "status": "failed", "error_message": "m"}, [interrupted]),
    ]


async def test_supabase_request_cancel_is_guarded_and_never_touches_status() -> None:
    generation_id = uuid4()
    client = _Client([{"id": str(generation_id)}])

    assert await SupabaseGenerationsRepository(client).request_cancel(generation_id, at=BASE_TIME) is True

    _, chain = client.calls[0]
    assert chain[0] == ("update", {"cancelled_at": BASE_TIME.isoformat()})
    assert ("eq", "id", str(generation_id)) in chain
    assert ("is_", "cancelled_at", "null") in chain
    assert next(sorted(step[2]) for step in chain if step[:2] == ("in_", "status")) == ["queued", "running"]
