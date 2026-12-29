r"""Banco d-13 (PASO 1): exportar los resultados de una generación, V0 (N+1) frente a V3 (función SQL).

Uso (desde `backend/`, con SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en `.env`):

    venv/Scripts/python.exe scripts/bench_results_export.py --allow-shared-project \
        --variants v0,v3 --sizes S,M,L,batch10

    # solo limpiar restos de una ejecución interrumpida:
    venv/Scripts/python.exe scripts/bench_results_export.py --allow-shared-project --cleanup-only

Siembra documentos y generaciones propias (`bench-export-<uuid>`) con las RPC reales, sin LLM ni
pipeline, y las borra en un `finally` con verificación de conteo 0. No ejecuta DDL ni toca filas
ajenas. La función `export_generation_results` de `supabase/schema.sql` debe estar aplicada.

- V0: lo que haría la SPA hoy, con el `ResultsService` real: listas paginadas de HU, RF y CP,
  clústeres y un detalle por CP, con hasta `--v0-concurrency` peticiones a la vez.
- V3: `export_generation_results` + los esquemas actuales + JSON; en el lote, 4 a la vez (D-6).

Las llamadas y los bytes se cuentan en el cliente HTTP de este script, no en código de producción.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import random
import statistics
import sys
import threading
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx
from pydantic import BaseModel

from ai_service.clients.supabase import create_supabase_client
from ai_service.config import get_settings
from ai_service.core.time import utc_now
from ai_service.repositories.supabase_generations import SupabaseGenerationsRepository
from ai_service.repositories.supabase_pipeline_results import SupabasePipelineResultsRepository
from ai_service.repositories.supabase_results import SupabaseResultsRepository
from ai_service.schemas.generations import GenerationStatus
from ai_service.schemas.results import ClusterList, Requirement, TestCase, UserStory
from ai_service.services.results import ResultsService

PREFIX = "bench-export-"
PAGE_LIMIT = 100  # como `fetchAllPages` de la SPA
V3_POOL = 4  # D-6
P6_UNIT = 50
CHILD_TABLES = (
    "generation_stages", "user_stories", "functional_requirements", "user_story_requirements", "clusters",
    "cluster_requirements", "unassigned_requirements", "test_cases", "test_steps", "requirement_test_cases",
)


@dataclass(frozen=True)
class Size:
    stories: int
    requirements: int
    cases: int
    clusters: int
    generations: int = 1


SIZES = {
    "S": Size(28, 41, 34, 5),
    "M": Size(120, 180, 150, 15),
    "L": Size(300, 500, 350, 30),
    "batch10": Size(28, 41, 34, 5, generations=10),
}


def bench_client() -> Any:
    """Cliente Supabase de la aplicación, pero con sesión HTTP/1.1 (un socket por hilo).

    La sesión HTTP/2 que crea postgrest-py no admite varios hilos a la vez: con peticiones
    concurrentes falla con `LocalProtocolError` / `ConnectionState.CLOSED`.
    """
    client = create_supabase_client(get_settings())
    old = client.postgrest.session
    client.postgrest.session = httpx.Client(
        base_url=old.base_url, headers=old.headers, timeout=old.timeout, follow_redirects=True, http2=False
    )
    old.close()
    return client


# ---------- Medición ----------
class HttpMeter:
    """Cuenta respuestas de PostgREST y sus bytes (JSON ya descomprimido)."""

    def __init__(self, client: Any) -> None:
        self._lock = threading.Lock()
        self.calls = self.bytes = 0
        session = client.postgrest.session
        hooks = session.event_hooks
        hooks["response"].append(self._on_response)
        session.event_hooks = hooks

    def _on_response(self, response: Any) -> None:
        response.read()
        with self._lock:
            self.calls += 1
            self.bytes += len(response.content)

    def reset(self) -> None:
        with self._lock:
            self.calls = self.bytes = 0


@dataclass
class Http:
    """Peticiones SPA→backend simuladas: límite de concurrencia, conteo, bytes y tiempo de servicio."""

    limit: asyncio.Semaphore
    requests: int = 0
    bytes: int = 0
    service_ms: float = 0.0

    async def get(self, call: Callable[[], Awaitable[Any]]) -> Any:
        async with self.limit:
            start = time.perf_counter()
            result = await call()
            self.bytes += len(_body(result))
            self.service_ms += (time.perf_counter() - start) * 1000
            self.requests += 1
        return result


def _body(result: Any) -> bytes:
    """Cuerpo JSON compacto, como lo serializa la API."""
    if isinstance(result, BaseModel):
        return result.model_dump_json().encode()
    data = {
        key: value.model_dump(mode="json") if isinstance(value, BaseModel) else [i.model_dump(mode="json") for i in value]
        for key, value in result.items()
    }
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()


async def _all_pages(http: Http, fetch: Callable[[int], Awaitable[Any]]) -> list[Any]:
    first = await http.get(lambda: fetch(0))
    offsets = range(PAGE_LIMIT, first.pagination.total, PAGE_LIMIT)
    rest = await asyncio.gather(*(http.get(lambda o=offset: fetch(o)) for offset in offsets))
    return [item for page in (first, *rest) for item in page.items]


async def export_v0(http: Http, service: ResultsService, _: SupabaseResultsRepository, gid: UUID) -> dict[str, Any]:
    async def cases() -> list[TestCase]:
        summaries = await _all_pages(http, lambda o: service.list_test_cases(gid, limit=PAGE_LIMIT, offset=o))
        return list(await asyncio.gather(*(http.get(lambda c=c: service.get_test_case(gid, c.id)) for c in summaries)))

    stories, requirements, test_cases, clusters = await asyncio.gather(
        _all_pages(http, lambda o: service.list_user_stories(gid, limit=PAGE_LIMIT, offset=o)),
        _all_pages(http, lambda o: service.list_requirements(gid, limit=PAGE_LIMIT, offset=o)),
        cases(),
        http.get(lambda: service.list_clusters(gid)),
    )
    return {"user_stories": stories, "requirements": requirements, "test_cases": test_cases, "clusters": clusters}


async def export_v3(http: Http, _: ResultsService, repo: SupabaseResultsRepository, gid: UUID) -> dict[str, Any]:
    async def bundle() -> dict[str, Any]:
        raw = await repo.export_generation_results(gid)
        if raw is None:
            raise RuntimeError(f"export_generation_results devolvió null para {gid}")
        check_keys(raw)
        return {
            "user_stories": [UserStory.model_validate(row) for row in raw["user_stories"]],
            "requirements": [Requirement.model_validate(row) for row in raw["requirements"]],
            "test_cases": [TestCase.model_validate(row) for row in raw["test_cases"]],
            "clusters": ClusterList.model_validate(raw["clusters"]),
        }

    return await http.get(bundle)


VARIANTS = {"v0": export_v0, "v3": export_v3}


# ---------- Correctitud ----------
def check_keys(raw: dict[str, Any]) -> None:
    """Las claves crudas son las del esquema: un campo ausente no puede pasar por su valor por defecto."""

    def same(row: dict[str, Any], model: type[BaseModel]) -> None:
        if set(row) != set(model.model_fields):
            raise RuntimeError(f"{model.__name__}: claves distintas {sorted(set(row) ^ set(model.model_fields))}")

    if set(raw) != {"user_stories", "requirements", "test_cases", "clusters"}:
        raise RuntimeError(f"claves de primer nivel inesperadas: {sorted(raw)}")
    same(raw["clusters"], ClusterList)
    for key, model in (("user_stories", UserStory), ("requirements", Requirement), ("test_cases", TestCase)):
        for row in raw[key]:
            same(row, model)
    nested = [(raw["clusters"]["items"], ClusterList.model_fields["items"].annotation.__args__[0])]
    for name in ("steps", "requirements"):
        model = TestCase.model_fields[name].annotation.__args__[0]
        nested += [(case[name], model) for case in raw["test_cases"]]
    cluster_model = nested[0][1]
    member = cluster_model.model_fields["requirements"].annotation.__args__[0]
    nested += [(cluster["requirements"], member) for cluster in raw["clusters"]["items"]]
    for rows, model in nested:
        for row in rows:
            same(row, model)


def canonical(result: dict[str, Any]) -> dict[str, Any]:
    """JSON comparable. Solo se reordenan las tres listas que V0 devuelve sin orden definido (§13.2)."""
    data = json.loads(_body(result))
    for story in data["user_stories"]:
        story["requirement_ids"].sort()
    for requirement in data["requirements"]:
        requirement["user_story_ids"].sort()
    data["clusters"]["unassigned_requirement_ids"].sort()
    return data


def first_difference(a: Any, b: Any, path: str = "$") -> str | None:
    if isinstance(a, dict) and isinstance(b, dict):
        if a.keys() != b.keys():
            return f"{path}: claves {sorted(a.keys() ^ b.keys())}"
        pairs = [(f"{path}.{key}", a[key], b[key]) for key in a]
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return f"{path}: {len(a)} vs {len(b)} elementos"
        pairs = [(f"{path}[{i}]", x, y) for i, (x, y) in enumerate(zip(a, b, strict=True))]
    else:
        return None if a == b else f"{path}: {a!r} vs {b!r}"
    return next((diff for p, x, y in pairs if (diff := first_difference(x, y, p))), None)


# ---------- Siembra ----------
def payloads(size: Size, seed: int) -> tuple[list[Any], dict[str, Any], dict[str, Any], list[Any]]:
    """Corpus sintético reproducible (salvo los UUID): nulos, vínculos variados y RF sin asignar."""
    rng = random.Random(seed)
    code = "{}-{:03d}".format
    stories = [
        {
            "id": str(uuid4()), "code": code("HU", i), "position": None if i % 14 == 0 else size.stories - i + 1,
            "original_text": f"Como usuario {i} quiero gestionar el módulo «{i}» para completar mi trabajo diario.",
            "role": f"usuario {i}" if i % 5 else None, "action": f"gestionar el módulo {i}",
            "goal": "completar mi trabajo" if i % 3 else None,
            "validation_status": "valid" if i % 4 else "valid_with_warnings",
        }
        for i in range(1, size.stories + 1)
    ]
    codes = [story["code"] for story in stories]
    requirements = [
        {
            "id": str(uuid4()), "code": code("RF", i),
            "description": f"El sistema permite gestionar la operación {i} y registra el resultado con fecha y autor.",
            "source_text": f"gestionar el módulo {i}" if i % 4 else None,
            "user_story_codes": rng.sample(codes, rng.randint(1, 2)),
        }
        for i in range(1, size.requirements + 1)
    ]
    classifications = [
        {
            "user_story_code": c, "classification": "candidata_funcional" if i % 6 else "requiere_aclaracion",
            "classification_rationale": f"Describe la funcionalidad {i}.",
            "clarification_items": [] if i % 6 else ["¿Qué rol la ejecuta?", "¿Con qué límite?"],
        }
        for i, c in enumerate(codes)
    ]
    rf_codes = [r["code"] for r in requirements]
    unassigned = rf_codes[:: max(len(rf_codes) // 3, 1)]
    assigned = [c for c in rf_codes if c not in unassigned]
    clusters = [
        {
            "id": str(uuid4()), "name": f"Grupo {k}", "description": f"Operaciones del grupo {k}" if k % 2 else None,
            "cluster_label": None if k == size.clusters - 1 else k,
            "assignments": [
                {"requirement_code": c, "similarity_to_centroid": None if i % 9 == 0 else round(rng.random(), 6)}
                for i, c in enumerate(assigned) if i % size.clusters == k
            ],
        }
        for k in range(size.clusters)
    ]
    cases = [
        {
            "id": str(uuid4()), "code": code("CP", i), "title": f"Verificar la operación {i}",
            "objective": f"Comprobar que la operación {i} se registra." if i % 3 else None,
            "preconditions": [f"El usuario {i} inició sesión", "Existe un registro previo"][: i % 3],
            "test_data": {"inputs": {"id": i, "monto": i * 1.5}, "notes": None} if i % 4 else None,
            "expected_result": "La operación queda registrada." if i % 5 else None,
            "steps": [
                {"step_number": n, "action": f"Ejecutar el paso {n} de la operación {i}",
                 "expected_result": f"El paso {n} termina" if n % 2 else None}
                for n in range(1, rng.randint(2, 4) + 1)
            ],
            "requirement_codes": rng.sample(rf_codes, rng.randint(1, 3)),
        }
        for i in range(1, size.cases + 1)
    ]
    return (
        stories,
        {"classifications": classifications, "requirements": requirements},
        {"clusters": clusters, "unassigned_requirement_codes": unassigned},
        cases,
    )


async def seed_generation(client: Any, document_id: UUID, size: Size, seed: int) -> UUID:
    generations, results = SupabaseGenerationsRepository(client), SupabasePipelineResultsRepository(client)
    gid = await generations.create(
        document_id=document_id, clustering_enabled=True, method_type="llm_pipeline", config_snapshot={"source": PREFIX}
    )
    await generations.update_generation_status(
        gid, expected={GenerationStatus.QUEUED}, status=GenerationStatus.RUNNING, started_at=utc_now()
    )
    p1, p2, p4, cases = payloads(size, seed)
    await results.persist_p1_user_stories(gid, p1)
    await results.persist_p2_requirements(gid, p2)
    await results.persist_p4_clusters(gid, p4)
    for start in range(0, len(cases), P6_UNIT):
        await results.persist_p6_unit(gid, {"test_cases": cases[start : start + P6_UNIT]})
    # Estados de relación variados: la RPC siempre inserta `pending`. Solo filas de esta generación.
    ids = [r["id"] for r in p2["requirements"]]
    for status, chosen in (("validated", ids[::3]), ("rejected", ids[1::3])):
        for start in range(0, len(chosen), 100):
            client.table("requirement_test_cases").update(
                {"relation_status": status, "validation_method": "bench", "validation_notes": f"nota {status}"}
            ).eq("generation_id", str(gid)).in_("requirement_id", chosen[start : start + 100]).execute()
    await generations.update_generation_status(
        gid, expected={GenerationStatus.RUNNING}, status=GenerationStatus.COMPLETED, completed_at=utc_now()
    )
    return gid


def create_document(client: Any) -> UUID:
    document_id = uuid4()
    name = f"{PREFIX}{document_id}"
    client.table("documents").insert(
        {"id": str(document_id), "filename": f"{name}.txt", "file_type": "txt", "size_bytes": 0,
         "storage_path": f"{PREFIX}/{name}.txt", "checksum": "0" * 32}
    ).execute()
    return document_id


# ---------- Limpieza ----------
def _count(client: Any, table: str, column: str, value: str) -> int:
    return client.table(table).select("*", count="exact", head=True).eq(column, value).execute().count or 0


def cleanup(client: Any, document_id: UUID) -> int:
    """Borra las generaciones del documento del banco y el documento; devuelve las filas que queden.

    Busca por documento, no por una lista en memoria: así cubre una generación creada justo antes
    de un fallo. Se niega a tocar documentos sin el prefijo del banco.
    """
    doc = str(document_id)
    found = client.table("documents").select("filename").eq("id", doc).execute().data
    if found and not found[0]["filename"].startswith(PREFIX):
        raise RuntimeError(f"el documento {doc} no es del banco; no se borra")
    rows = client.table("generations").select("id").eq("document_id", doc).execute().data or []
    gids = [row["id"] for row in rows]
    for gid in gids:
        client.table("generations").update({"status": "failed"}).eq("id", gid).in_(
            "status", ["queued", "running"]
        ).execute()
        client.rpc("delete_generation_if_final", {"p_id": gid}).execute()
    client.table("documents").delete().eq("id", doc).execute()
    left = _count(client, "documents", "id", doc) + _count(client, "generations", "document_id", doc)
    left += sum(_count(client, table, "generation_id", gid) for gid in gids for table in CHILD_TABLES)
    print(f"limpieza {PREFIX}{doc}: {len(gids)} generaciones borradas, filas restantes = {left}", flush=True)
    return left


def cleanup_reliably(document_id: UUID, attempts: int = 4) -> int:
    """`cleanup` con un cliente nuevo por intento: la conexión del banco puede ser la que falló."""
    for attempt in range(1, attempts + 1):
        try:
            return cleanup(bench_client(), document_id)
        except Exception as exc:  # cualquier fallo se reintenta; el último se propaga
            print(f"limpieza {PREFIX}{document_id}: intento {attempt} falló ({type(exc).__name__})", flush=True)
            if attempt == attempts:
                print("quedan restos: repite con --allow-shared-project --cleanup-only", flush=True)
                raise
            time.sleep(2**attempt)
    raise AssertionError("inalcanzable")


def leftovers(client: Any) -> list[UUID]:
    rows = client.table("documents").select("id").like("filename", f"{PREFIX}%").execute().data or []
    return [UUID(row["id"]) for row in rows]


# ---------- Banco ----------
@dataclass
class Samples:
    wall_ms: list[float] = field(default_factory=list)
    service_ms: list[float] = field(default_factory=list)
    shape: set[tuple[int, int, int, int]] = field(default_factory=set)  # peticiones, llamadas, bytes BD, bytes cliente


def _percentiles(values: list[float]) -> str:
    if len(values) < 2:
        return f"{values[0]:.0f} / —"
    p95 = statistics.quantiles(values, n=20, method="inclusive")[18]
    return f"{statistics.median(values):.0f} / {p95:.0f}"


async def measure(args: argparse.Namespace, client: Any, meter: HttpMeter, name: str, gids: list[UUID]) -> list[str]:
    repo = SupabaseResultsRepository(client)
    service = ResultsService(SupabaseGenerationsRepository(client), repo)
    samples = {variant: Samples() for variant in args.variants}
    verdict = "sin comparar"
    for round_number in range(args.warmup + args.reps):
        outputs: dict[str, list[dict[str, Any]]] = {}
        for variant in args.variants:  # intercaladas: la deriva de la red afecta a ambas
            http = Http(asyncio.Semaphore(args.v0_concurrency if variant == "v0" else V3_POOL))
            meter.reset()
            start = time.perf_counter()
            outputs[variant] = list(
                await asyncio.gather(*(VARIANTS[variant](http, service, repo, gid) for gid in gids))
            )
            wall = (time.perf_counter() - start) * 1000
            if round_number >= args.warmup:
                sample = samples[variant]
                sample.wall_ms.append(wall)
                sample.service_ms.append(http.service_ms)
                sample.shape.add((http.requests, meter.calls, meter.bytes, http.bytes))
        if {"v0", "v3"} <= outputs.keys():
            for a, b in zip(outputs["v0"], outputs["v3"], strict=True):
                if diff := first_difference(canonical(a), canonical(b)):
                    raise RuntimeError(f"{name}: V3 difiere de V0 en {diff}")
            verdict = f"idéntica ({args.warmup + args.reps}/{args.warmup + args.reps} rondas)"
    rows = []
    for variant, sample in samples.items():
        cells = [" – ".join(f"{v:,}" for v in sorted(set(column))) for column in zip(*sample.shape, strict=True)]
        correct = "referencia" if variant == "v0" else verdict
        rows.append(
            f"| {variant.upper()} | {name} | {' | '.join(cells)} | {_percentiles(sample.wall_ms)} "
            f"| {_percentiles(sample.service_ms)} | {correct} |"
        )
    return rows


async def run_size(args: argparse.Namespace, client: Any, meter: HttpMeter, name: str) -> tuple[list[str], int]:
    size = SIZES[name]
    document_id = create_document(client)
    print(f"[{name}] documento {PREFIX}{document_id}", flush=True)
    rows: list[str] = []
    try:
        start = time.perf_counter()
        gids = [await seed_generation(client, document_id, size, seed=i) for i in range(size.generations)]
        print(f"[{name}] sembradas {len(gids)} generaciones en {time.perf_counter() - start:.1f} s", flush=True)
        if args.fail_after_seed:
            raise RuntimeError("fallo forzado tras la siembra (--fail-after-seed)")
        start = time.perf_counter()
        rows = await measure(args, client, meter, name, gids)
        print(f"[{name}] medido en {time.perf_counter() - start:.1f} s", flush=True)
        print("\n".join(rows), flush=True)
    finally:
        left = cleanup_reliably(document_id)
    return rows, left


async def main(args: argparse.Namespace) -> int:
    client = bench_client()
    meter = HttpMeter(client)
    if args.cleanup_only:
        return 1 if sum(cleanup_reliably(document_id) for document_id in leftovers(client)) else 0
    rows: list[str] = []
    left = 0
    for name in args.sizes:
        size_rows, size_left = await run_size(args, client, meter, name)
        rows += size_rows
        left += size_left
    print(f"\n{args.warmup} de calentamiento + {args.reps} repeticiones; V0 con {args.v0_concurrency} peticiones a la vez\n")
    print("| Variante | Tamaño | Peticiones SPA→backend | Llamadas PostgREST | Bytes Supabase→backend "
          "| Bytes backend→cliente | Total p50 / p95 (ms) | Suma de servicio p50 / p95 (ms) | Correctitud vs V0 |")
    print("|---|---|---|---|---|---|---|---|---|")
    print("\n".join(rows))
    print(f"\nFilas del banco restantes: {left}; documentos {PREFIX}*: {len(leftovers(client))}")
    return 1 if left else 0


def parse_args() -> argparse.Namespace:
    def choices(valid: dict[str, Any]) -> Callable[[str], list[str]]:
        def parse(text: str) -> list[str]:
            values = text.split(",")
            if unknown := [v for v in values if v not in valid]:
                raise argparse.ArgumentTypeError(f"desconocido: {unknown}; válidos: {list(valid)}")
            return values

        return parse

    parser = argparse.ArgumentParser(description="Banco d-13: V0 (N+1) frente a V3 (función SQL).")
    parser.add_argument("--allow-shared-project", action="store_true", help="permite usar la Supabase de .env")
    parser.add_argument("--variants", type=choices(VARIANTS), default=list(VARIANTS))
    parser.add_argument("--sizes", type=choices(SIZES), default=list(SIZES))
    parser.add_argument("--reps", type=int, default=15)
    parser.add_argument("--warmup", type=int, default=2)
    parser.add_argument("--v0-concurrency", type=int, default=6, help="peticiones V0 a la vez (6 = navegador)")
    parser.add_argument("--fail-after-seed", action="store_true", help="fuerza un fallo para probar la limpieza")
    parser.add_argument("--cleanup-only", action="store_true", help=f"solo borra restos {PREFIX}*")
    args = parser.parse_args()
    if not args.allow_shared_project:
        parser.error(
            "este banco escribe filas efímeras en la Supabase de .env (proyecto compartido). Repite con "
            "--allow-shared-project, o apunta SUPABASE_URL a una instancia local (d-13 §5.3)."
        )
    if args.reps < 1 or args.warmup < 0 or args.v0_concurrency < 1:
        parser.error("--reps y --v0-concurrency deben ser >= 1 y --warmup >= 0")
    return args


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(asyncio.run(main(parse_args())))
