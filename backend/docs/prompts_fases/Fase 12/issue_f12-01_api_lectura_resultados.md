# Issue F12-01 — API de lectura de resultados: los 6 GET de resultados y trazabilidad de una generación

> **Estado:** ✅ revisado y cerrado (2026-12-15): revisión de cierre del agente + confirmación del responsable — ver §11.
> **Prioridad:** alta — es el primer issue de la fase: sin lectura de resultados no se puede
> consultar lo que producen P5/P6 (calibración) ni alimentar la vista de trazabilidad radial
> del frontend (d-10).
> **Depende de:** nada nuevo que construir. Las tablas y las RPC de persistencia ya existen
> (`supabase/schema.sql:64-200,387-620`), el contrato HTTP ya está escrito
> (`docs/openapi.yaml:455-635`) y los tests usan repositorios en memoria
> (`tests/conftest.py:59-82`). No depende de F9-05 ni de F10.
> **Tipo:** API de lectura (sin cambios de schema ni del pipeline).
> **Nota de uso:** refs verificadas sobre `inicio_fase12` (base `origin/main` `d1f960e`) el
> 2026-12-14. Cuando se integren F9-05 (cancelación) u otros cambios de backend, los números
> de línea de `docs/openapi.yaml`, `ai_service/api/routes/generations.py` y
> `supabase/schema.sql` se desplazan; los archivos son los mismos. Contrastar por texto con el
> árbol vivo antes de tocar código; si algo no coincide, anotarlo en §11 y consultarlo.

---

## Qué hay que hacer (resumen ejecutivo)

Implementar en FastAPI los **seis endpoints GET de lectura de resultados** que el contrato ya
define en `docs/openapi.yaml` —historias de usuario, requisitos funcionales, clústeres, casos
de prueba (lista y detalle) y trazabilidad de una generación— leyendo las tablas que las RPC
`persist_p1_user_stories`, `persist_p2_requirements`, `persist_p4_clusters` y
`persist_p6_unit` ya escriben. Hoy el SPA solo ve agregados (`summary`) y nadie expone los
artefactos: la calibración de P5/P6 y la vista de trazabilidad quedan bloqueadas hasta que
existan estos GET. Es solo lectura: no cambia el pipeline, no cambia el esquema SQL y no
cambia el YAML (el contrato se respeta tal cual).

---

## 1. Contexto del problema (estado actual del código)

### 1.1 La persistencia ya existe (y se está llenando)

- Tablas de resultados (`supabase/schema.sql`): `user_stories` (:64), `functional_requirements`
  (:91), `user_story_requirements` (:104), `clusters` (:118), `cluster_requirements` (:130),
  `unassigned_requirements` (:146), `test_cases` (:157), `test_steps` (:174),
  `requirement_test_cases` (:189).
- RPC que las escriben: `persist_p1_user_stories` (:387), `persist_p2_requirements` (:414;
  inserta vínculos HU↔RF en :476), `persist_p4_clusters` (:495; asignaciones en :541 y RF sin
  clúster en :550), `persist_p6_unit` (:567; casos, pasos y vínculos RF–CP en :617, siempre
  `relation_status = 'pending'`).
- El pipeline ya las llama en P1, P2, P4 y P6 vía `SupabasePipelineResultsRepository`
  (`repositories/supabase_pipeline_results.py:28-60`) y el fake en memoria
  `InMemoryPipelineResultsRepository` (`repositories/in_memory.py:293`) guarda las mismas filas
  en `InMemoryStore` (`in_memory.py:45-53`: `user_stories`, `requirements`,
  `story_requirements`, `clusters`, `cluster_requirements`, `unassigned_requirements`,
  `test_cases` con `steps` y `requirement_codes`).

### 1.2 La API no publica artefactos

- `ai_service/api/routes/generations.py` solo tiene: `POST ""` (:25), `GET ""` (:39),
  `GET "/{generation_id}"` (:51), `DELETE "/{generation_id}"` (:62) y
  `GET "/{generation_id}/events"` (:79-86, responde 501). No hay router de resultados.
- `GET /generations/{generation_id}` devuelve estado, etapas y `summary` (solo conteos:
  `schemas/generations.py:111-126`). `document_name` viene de la generación.
- `main.py:366-368` incluye solo `health`, `documents` y `generations`;
  `api/dependencies.py:9-15` solo expone `get_generations_service` y `get_documents_service`.
- Errores: no existe `TestCaseNotFound` en `core/errors.py` (códigos actuales :9-56) ni su
  entrada en `_STATUS_BY_ERROR` (`api/errors.py:26-35`).

### 1.3 El contrato ya está escrito (`docs/openapi.yaml`)

| Endpoint (`/api/v1/generations/{generation_id}/…`) | operationId | Query | Respuesta 200 | YAML |
|---|---|---|---|---|
| `…/user-stories` | `listUserStories` | `limit`, `offset` | `UserStoryList` | :455 |
| `…/requirements` | `listRequirements` | `limit`, `offset` | `RequirementList` | :482 |
| `…/clusters` | `listClusters` | — | `ClusterList` | :506 |
| `…/test-cases` | `listTestCases` | `limit`, `offset`, `requirement_id` | `TestCaseList` | :531 |
| `…/test-cases/{test_case_id}` | `getTestCase` | — | `TestCase` | :561 |
| `…/traceability` | `getTraceability` | `limit`, `offset`, `covered`, `relation_status` | `TraceabilityList` | :597 |

Convenciones del propio YAML que estos GET deben cumplir: resultados parciales («devuelven lo
que esté persistido»; una generación `failed` o en curso puede tener filas; `:43-48`), orden
de las HU por `position` con nulos al final (`:49-51`), paginación `limit` 1–100 por defecto 20
y `offset` (`:52`, parámetros en `:783-790`), errores `{ "error": { code, message, details } }`
(`api/errors.py`). Respuestas de error definidas: `BadRequest` (:840), `GenerationNotFound`
(:876), `TestCaseNotFound` (:884). Esquemas: `UserStory` :1166, `UserStoryList` :1199,
`Requirement` :1207, `RequirementList` :1218, `ClusterRequirement` :1228, `Cluster` :1240,
`ClusterList` :1251, `RelationStatus` :1264, `TestStep` :1270, `TestCaseSummary` :1278,
`TestCase` :1302, `TestCaseList` :1336, `TraceabilityUserStory` :1346, `TraceabilityTestCase`
:1352, `TraceabilityItem` :1362, `TraceabilityList` :1382.

Fuera del contrato vigente: el `PATCH /requirements/{requirement_id}/test-cases/{test_case_id}`
está marcado `x-status: proposed` (`:637-641`) y no se implementa aquí; los endpoints de
`metrics` y `findings` tampoco entran en este issue.

### 1.4 Quién los va a consumir

- **d-10 (frontend, trazabilidad radial)**: al abrir la ficha carga 4 listas paginadas con
  `limit=100` (user-stories, requirements, clusters, test-cases) y pide `test-cases/{id}` al
  abrir el drawer de un CP; el diagnóstico de huecos se calcula en el cliente con esos datos.
- **Calibración de P5/P6 (fase 12)**: scripts/consultas sobre las mismas respuestas
  (unidades, RF sin caso, truncados, etc.) sin entrar a Supabase a mano.

---

## 2. Objetivos medibles

1. Los seis GET existen con los `operationId`, `tags` y parámetros del YAML y responden `200`
   validando contra `UserStoryList`, `RequirementList`, `ClusterList`, `TestCaseList`,
   `TestCase` y `TraceabilityList` (`tests/test_contract.py` ampliado).
2. Generación inexistente → `404 GENERATION_NOT_FOUND` en los seis; `test_case_id` que no
   pertenece a la generación → `404 TEST_CASE_NOT_FOUND`; UUID mal formado o `limit` fuera de
   1–100 o `offset < 0` → `400 VALIDATION_ERROR`.
3. Generación existente sin filas (p. ej. `queued`) → `200` con `items: []`,
   `pagination.total: 0`, y en `clusters`: `items: []`, `unassigned_requirement_ids: []`.
   Resultados parciales de una generación `failed`/`cancelled`/`running` se devuelven igual.
4. Paginación exacta: `pagination.total` = total de filas (sin recortar por el filtro), `limit`
   por defecto 20, máximo 100; `offset`/`limit` recorren todas las filas sin repetir ni saltar.
5. Filtros del contrato funcionando: `test-cases?requirement_id=` (relaciones en cualquier
   estado); `traceability?covered=false` (solo RF sin ninguna relación `validated`);
   `traceability?relation_status=pending|validated|rejected` (RF con al menos una relación en
   ese estado). Con ambos filtros a la vez se combinan (AND).
6. `covered` de cada fila de trazabilidad es `true` solo si el RF tiene al menos un vínculo
   `validated`; las relaciones `pending` o `rejected` no cuentan como cobertura.
7. Cero cambios en `supabase/schema.sql`, en las RPC, en `docs/openapi.yaml` y en
   `ai_service/pipeline/**`. La suite existente sigue verde y la nueva también.
8. Sin N+1: número fijo de consultas por petición (1 conteo + 1 página + 1 consulta de enlaces
   de los ids de la página; en `test-cases/{id}` 1 caso + 1 pasos + 1 enlaces; en
   `traceability`, consultas acotadas a la página, ver D-4).

---

## 3. Alcance

**Dentro**

- Los 6 handlers GET, con sus esquemas de respuesta y errores.
- Puerto de lectura + adaptador Supabase + fake en memoria + servicio + dependencia + wiring
  en `create_app`.
- `TestCaseNotFound` (`core/errors.py` + mapa 404 en `api/errors.py`).
- Tests de API, contrato y paginación/filtros (y la inyección del repo en
  `tests/conftest.py`).

**Fuera**

- El `PATCH` de validación de relaciones (`x-status: proposed`) y cualquier cambio de
  `relation_status`; los endpoints de `metrics` y `findings`.
- Cambios al pipeline (P1–P7), a los contratos de etapa, a `schema.sql` o a las RPC.
- Endpoints agregados nuevos (conteos de huecos, vecinos, grafo): no se necesitan ahora.
- Frontend (vive en d-10), SSE y descargas.

---

## 4. Diseño

### 4.1 Router

- Archivo nuevo `ai_service/api/routes/results.py` con
  `router = APIRouter(prefix="/generations")`; cada endpoint declara su `tags`
  (`["Results"]` para los cinco primeros, `["Traceability"]` para `/traceability`), su
  `operation_id` idéntico al YAML y `responses` con los códigos de `_ERRORS`/`_NOT_FOUND` como
  en `routes/generations.py:18-22`. Paths:
  `/{generation_id}/user-stories`, `/{generation_id}/requirements`, `/{generation_id}/clusters`,
  `/{generation_id}/test-cases`, `/{generation_id}/test-cases/{test_case_id}`,
  `/{generation_id}/traceability`.
- `limit: Annotated[int, Query(ge=1, le=100)] = 20`, `offset: Annotated[int, Query(ge=0)] = 0`,
  `generation_id: UUID`, `test_case_id: UUID`; en `/test-cases`: `requirement_id: UUID | None`;
  en `/traceability`: `covered: bool | None`, `relation_status: RelationStatus | None`.
- Registrar en `main.py`: `app.include_router(results.router, prefix=API_PREFIX)` junto a
  `:366-368`.

### 4.2 Esquemas (`ai_service/schemas/results.py`, nuevo)

Modelos pydantic v2 con los campos y obligatoriedad de los esquemas del YAML (ver §1.3):
`UserStory` (id, code nullable, original_text, role, action, goal, validation_status,
classification, classification_rationale, clarification_items, position, requirement_ids),
`UserStoryList`; `Requirement` (id, code, description, source_text, user_story_ids),
`RequirementList`; `ClusterRequirement` (requirement_id, code, description,
similarity_to_centroid), `Cluster` (id, name, description, cluster_label, requirements),
`ClusterList` (items, unassigned_requirement_ids); `RelationStatus` (StrEnum
pending/validated/rejected, propio de la capa HTTP: no importar el enum de
`pipeline.contracts.common`), `TestStep`, `TestCaseSummary`, `TestCaseRequirementLink`,
`TestCase`, `TestCaseList`; `TraceabilityUserStory`, `TraceabilityTestCase`,
`TraceabilityItem`, `TraceabilityList`. Reutilizar `Pagination`
(`schemas/generations.py:144`) en las listas paginadas.

### 4.3 Puerto de lectura (`ai_service/repositories/results.py`, nuevo)

`class ResultsRepository(Protocol)` con records ligeros (p. ej. dataclasses o pydantic `Record`
en el mismo módulo; seguir el estilo de `repositories/pipeline_results.py`, que es solo
contrato):

- `list_user_stories(generation_id, *, limit, offset) -> tuple[list[UserStoryRow], int]`
  (cada fila con sus `requirement_ids`).
- `list_requirements(generation_id, *, limit, offset) -> tuple[list[RequirementRow], int]`
  (con `user_story_ids`).
- `list_clusters(generation_id) -> tuple[list[ClusterRow], list[UUID]]` (clústeres con sus
  `requirements` y la lista de `unassigned_requirement_ids`).
- `list_test_cases(generation_id, *, limit, offset, requirement_id=None) -> tuple[list[TestCaseSummaryRow], int]`
  (con `steps_count` y `requirement_ids` de cualquier estado).
- `get_test_case(generation_id, test_case_id) -> TestCaseRow | None` (pasos ordenados por
  `step_number` y `requirements` con `requirement_code`, estado, método y notas).
- `list_traceability(generation_id, *, limit, offset, covered=None, relation_status=None) -> tuple[list[TraceabilityRow], int]`.

No mezclar este puerto con `PipelineResultsRepository` (ese es de escritura por RPC).

### 4.4 Adaptador Supabase (`ai_service/repositories/supabase_results.py`, nuevo)

- Cliente síncrono en hilo como `supabase_generations.py` (`asyncio.to_thread`).
- Listas paginadas: `select(..., count=CountMethod.exact)` + `.range(offset, offset+limit-1)`
  (patrón de `supabase_generations.py:106-130`); `total` del conteo exacto.
- Vínculos de la página: consultar `user_story_requirements`/`requirement_test_cases`/
  `cluster_requirements` filtrando por los ids de la página (no por toda la generación).
- `clusters`: leer `clusters`, `cluster_requirements` (con join a
  `functional_requirements` para `code`/`description`) y `unassigned_requirements` de la
  generación; el contrato no pagina clústeres.
- `test-cases/{id}`: `test_cases` (con `id` y `generation_id`), `test_steps` ordenado por
  `step_number` y `requirement_test_cases` + `functional_requirements` para el código del RF.
- `traceability`: leer los RF de la generación y sus enlaces (HU y CP con estado) y aplicar
  filtros/orden/paginación en el adaptador (ver D-4). Si el volumen creciera, se sustituye por
  vista/RPC sin cambiar el contrato.

### 4.5 Fake en memoria (`repositories/in_memory.py`)

Añadir `InMemoryResultsRepository(store: InMemoryStore)` que responde con las estructuras ya
existentes (`user_stories`, `requirements`, `story_requirements`, `clusters`,
`cluster_requirements`, `unassigned_requirements`, `test_cases`; `in_memory.py:45-53`),
respetando orden, filtros, `covered` y paginación igual que el adaptador Supabase. Sin cambios
en las claves del store salvo lo imprescindible.

### 4.6 Servicio, dependencia y errores

- `ai_service/services/results.py` (nuevo): `ResultsService(generations: GenerationsRepository, results: ResultsRepository)`.
  Cada método verifica primero que la generación existe (`generations.get_by_id`; si es `None`
  → `GenerationNotFound()`, como `services/generations.py:119-124`) y luego compone la
  respuesta; en el detalle de CP: si no hay fila → `TestCaseNotFound()`.
- `core/errors.py`: añadir
  `class TestCaseNotFound(AppError): code = "TEST_CASE_NOT_FOUND"` con el mensaje del ejemplo
  del YAML (`docs/openapi.yaml:884-891`); `api/errors.py`: entrada `TestCaseNotFound: 404` en
  `_STATUS_BY_ERROR` (:26-35).
- `api/dependencies.py`: `get_results_service(request) -> request.app.state.results_service`.
- `main.py`: nuevo parámetro `results_repository: ResultsRepository | None = None` en
  `create_app` (:133-146). En el `lifespan`: si se construye Supabase, `results_repo =
  results_repo or SupabaseResultsRepository(client)`; si el camino es sin Supabase (repos
  inyectados) y `results_repo` sigue `None`, usar `InMemoryResultsRepository(InMemoryStore())`
  vacío para no romper los tests existentes que no pasan resultados. Construir
  `app.state.results_service = ResultsService(generations_repo, results_repo)` junto a
  `app.state.generations_service` (`main.py:337`).

### 4.7 Semántica por endpoint

- **user-stories**: filas de `user_stories` ordenadas por `position` ascendente con nulos al
  final y luego por `code`; `requirement_ids` desde `user_story_requirements`. Incluye HU
  `invalid` y `classification` nula (el contrato lo pide).
- **requirements**: filas de `functional_requirements` con `user_story_ids`.
- **clusters**: `items[]` con `requirements[]` (`requirement_id`, `code`, `description`,
  `similarity_to_centroid` de `cluster_requirements`) y `unassigned_requirement_ids`. Si la
  generación no tiene clústeres (clustering desactivado o P4 no ejecutado), ambos vacíos.
- **test-cases**: resumen (`id`, `code`, `title`, `objective`, `expected_result`,
  `steps_count`, `requirement_ids`, `created_at`); `requirement_id` filtra por relación en
  cualquier estado; `steps_count` = filas de `test_steps`.
- **test-cases/{id}**: `TestCase` completo con `preconditions` (lista de texto),
  `test_data`, `steps[]` (orden `step_number`) y `requirements[]` (`requirement_id`,
  `requirement_code`, `relation_status`, `validation_method`, `validation_notes`).
- **traceability**: una fila por RF: `requirement {id, code, description}`,
  `user_stories [{id, code(nullable)}]`, `test_cases [{id, code, title, relation_status,
  validation_method, validation_notes}]`, `covered` = existe al menos una relación
  `validated`.

### 4.8 Orden y paginación

- HU: `position` asc (nulos al final) y `code` asc (regla del YAML).
- RF, CP y filas de trazabilidad: `code` asc (los códigos van prefijados con ceros, p. ej.
  `RF-001`/`CP-001`); estable para paginar.
- `pagination.total` siempre es el total de la consulta filtrada (no el de la página).

---

## 5. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `backend/ai_service/api/routes/results.py` | **NUEVO**: router con los 6 GET |
| 2 | `backend/ai_service/schemas/results.py` | **NUEVO**: modelos de respuesta del §4.2 |
| 3 | `backend/ai_service/repositories/results.py` | **NUEVO**: puerto `ResultsRepository` + records |
| 4 | `backend/ai_service/repositories/supabase_results.py` | **NUEVO**: adaptador Supabase |
| 5 | `backend/ai_service/repositories/in_memory.py` | Añadir `InMemoryResultsRepository` |
| 6 | `backend/ai_service/services/results.py` | **NUEVO**: `ResultsService` |
| 7 | `backend/ai_service/api/dependencies.py` | Añadir `get_results_service` |
| 8 | `backend/ai_service/core/errors.py` | Añadir `TestCaseNotFound` |
| 9 | `backend/ai_service/api/errors.py` | Mapa `TestCaseNotFound: 404` |
| 10 | `backend/ai_service/main.py` | Parámetro `results_repository`, `app.state.results_service`, `include_router(results.router)` |
| 11 | `backend/tests/conftest.py` | `client_factory` pasa `results_repository=InMemoryResultsRepository(store)` |
| 12 | `backend/tests/test_results_api.py` | **NUEVO**: casos de §6 |
| 13 | `backend/tests/test_contract.py` | Test de contrato de las 6 respuestas con el fixture `validate` (:24-36) |

**No se toca**

- `backend/supabase/schema.sql` (tablas, RPC, triggers), `backend/docs/openapi.yaml` (si algo
  no cuadra con el YAML, se anota en §11 y se consulta; no se edita en silencio).
- `backend/ai_service/pipeline/**` (etapas, contratos, orquestador) y
  `backend/ai_service/repositories/pipeline_results.py` /
  `supabase_pipeline_results.py` (escritura).
- `routes/generations.py`, `documents.py`, `health.py`, `services/generations.py`,
  `schemas/generations.py` (salvo importar `Pagination`).
- `backend/tests/**` existentes salvo `conftest.py` y `test_contract.py` (añadir, no quitar
  nada).
- Frontend (`d-10` es otro repo/carpeta y otro issue).

---

## 6. Pruebas

Comandos (desde `backend/`):

```bash
venv/Scripts/python.exe -m pytest tests/test_results_api.py tests/test_contract.py -q
venv/Scripts/python.exe -m pytest -q
```

Casos mínimos en `tests/test_results_api.py` (con `client_factory` y
`InMemoryPipelineResultsRepository` sembrando resultados en el `store`; usar
`factories.add_generation` para la generación):

1. **Vacío**: generación `queued` sin filas → los 6 GET: 5 con `200` y `items: []`,
   `total: 0`; `test-cases/{id}` con id ajeno → `404 TEST_CASE_NOT_FOUND`.
2. **Listas**: generar/sembrar 3 HU (una con `position` nula), 2 RF, 2 clústeres + 1 RF sin
   clúster, 3 CP con pasos y vínculos (uno `validated`, otro `pending`) →
   `user-stories` ordena por `position` y nulos al final, trae `requirement_ids`;
   `requirements` trae `user_story_ids`; `clusters` trae `requirements` y
   `unassigned_requirement_ids`.
3. **Detalle de CP**: `test-cases/{id}` trae `steps` ordenados y `requirements` con estado,
   método y notas; `test-cases` lista trae `steps_count` y `requirement_ids`; el filtro
   `?requirement_id=` devuelve solo los CP del RF.
4. **Paginación**: `limit=1&offset=0` y `limit=1&offset=1` no repiten fila y
   `pagination.total` es el total; `limit=101` → `400 VALIDATION_ERROR`; `offset=-1` →
   `400`; UUID inválido → `400`.
5. **Trazabilidad**: RF con vínculo `validated` → `covered: true`; RF solo con `pending` →
   `covered: false`; `?covered=false` excluye al validado; `?relation_status=pending`
   devuelve solo los RF que tengan al menos una relación `pending`;
   `user_stories`/`test_cases` de la fila con sus códigos y estados.
6. **Parcial**: generación `failed` (o `running`) con filas ya persistidas → `200` con esas
   filas (no 404 ni 409).
7. **404 transversal**: los 6 con un `generation_id` inexistente → `404 GENERATION_NOT_FOUND`
   con el cuerpo de error común.
8. **Contrato** (`tests/test_contract.py`): validar cada respuesta `200` contra su esquema del
   YAML (nombres de §1.3) usando el fixture `validate` (:24-36).
9. **Sin cambios de contrato/esquema**: `git diff` no toca `schema.sql` ni `openapi.yaml`.

---

## 7. Decisiones (cerradas salvo indicación)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Contrato = `docs/openapi.yaml` tal cual: mismos paths, `operationId`, tags, parámetros y esquemas; no se añaden campos ni endpoints. | Cerrada |
| D-2 | Generación existente sin filas → `200` con listas vacías (resultados parciales del YAML); `404` solo si la generación no existe; `TEST_CASE_NOT_FOUND` solo en el detalle de CP. | Cerrada |
| D-3 | Orden estable: HU por `position` (nulos al final) y `code`; RF y CP por `code`; trazabilidad por `code` del RF; `pagination.total` = total filtrado. | Cerrada |
| D-4 | `traceability` puede resolver filtros/orden/paginación en el adaptador (leer RF y enlaces de la generación y cortar en memoria): el volumen por generación es acotado y evita SQL complejo; si crece, se cambia por vista/RPC sin tocar el contrato. | Cerrada |
| D-5 | Puerto de lectura separado (`ResultsRepository`) del de escritura (`PipelineResultsRepository`); servicio propio `ResultsService`; el `GenerationNotFound` se lanza tras comprobar la generación con `GenerationsRepository`. | Cerrada |
| D-6 | `TestCaseNotFound` es un `AppError` nuevo con código `TEST_CASE_NOT_FOUND` (mensaje del YAML `:884-891`), mapeado a 404. | Cerrada |

---

## 8. Riesgos

- **Tope de filas de PostgREST**: Supabase devuelve como máximo ~1000 filas por consulta; las
  listas paginan ≤100 y los enlaces se filtran por ids de la página. En `traceability` (D-4) se
  leen los RF de la generación: un caso patológico con >1000 RF se corta; se documenta y, si
  ocurre, se pasa a vista/RPC.
- **Capas gated**: los tests de integración (`tests/integration/**`) corren contra Supabase
  real; los nuevos casos de API usan el fake en memoria y el contrato usa el YAML, sin red.
- **Dependencia del contrato validado por test**: cualquier divergencia entre los modelos
  pydantic y `docs/openapi.yaml` la detecta `test_contract.py`; si el YAML tuviera un hueco
  real, se anota en §11 y se consulta antes de cambiarlo.
- **Orden por `code` textual**: con códigos de más de 3 dígitos (`RF-1000`) el orden
  lexicográfico no es numérico; se acepta (orden estable y YAML no exige otro) y se anota si
  llegara a notarse.

---

## 9. Criterios de cierre (checklist)

- [x] Los 6 GET implementados con `operationId`/tags/parámetros del YAML.
- [x] Respuestas `200` validadas contra los esquemas del YAML (`test_contract.py` ampliado).
- [x] `404 GENERATION_NOT_FOUND`, `404 TEST_CASE_NOT_FOUND`, `400 VALIDATION_ERROR` cubiertos.
- [x] Paginación, filtros (`requirement_id`, `covered`, `relation_status`) y `covered` con la
      semántica de §2 y §4.7.
- [x] `test_results_api.py` verde; suite completa verde; output real pegado en §11.
- [x] `tests/conftest.py` inyecta `InMemoryResultsRepository(store)`.
- [x] `git diff --stat`: solo los archivos de §5; sin cambios en `schema.sql`, `openapi.yaml`
      ni `ai_service/pipeline/**`.
- [x] Fila F12-01 de `fase12.md` §3 actualizada a 🟡 implementado-pendiente-de-revisión.
- [x] §11 «Estado de implementación» con fecha, archivos tocados, output real de pytest y
      desviaciones.

---

## 10. Referencias

| Tema | Archivo:línea |
|---|---|
| Rutas existentes de generaciones (sin lectura) | `ai_service/api/routes/generations.py:25-86` |
| Wiring de servicios y routers | `ai_service/main.py:133-146,337-349,366-368` |
| Dependencias HTTP | `ai_service/api/dependencies.py:9-15` |
| Errores de dominio y mapa HTTP | `ai_service/core/errors.py:9-59`; `ai_service/api/errors.py:26-35` |
| `GenerationSummary` (solo conteos) | `ai_service/schemas/generations.py:111-126`; `Pagination` :144-151 |
| Contrato de los 6 GET | `docs/openapi.yaml:455-635` |
| Convenciones (parciales, orden, paginación) | `docs/openapi.yaml:43-52,783-790` |
| Respuestas de error | `docs/openapi.yaml:840,876,884` |
| PATCH propuesto (fuera) | `docs/openapi.yaml:637-641` |
| Tablas de resultados | `supabase/schema.sql:64-200` |
| RPC de persistencia | `supabase/schema.sql:387,414,495,567` (inserts :476, :541, :550, :617) |
| Puerto/fake de persistencia | `ai_service/repositories/pipeline_results.py:13-43`; `in_memory.py:45-53,293` |
| Adaptador Supabase de ejemplo | `ai_service/repositories/supabase_generations.py:106-130` |
| Orden de HU por posición en el YAML | `docs/openapi.yaml:49-51` |
| Fixture de contrato y clientes de test | `tests/test_contract.py:24-36`; `tests/conftest.py:59-82`; `tests/factories.py:16-42` |

---

## 11. Estado de implementación

**2026-12-14 — implementado; ✅ revisado y cerrado el 2026-12-15** (rama `inicio_fase12`, base `5c5ba45`; integrado a `issue_d-01` por `f409a0a`; revisión de cierre del agente + confirmación del responsable).

**Archivos tocados** (exactamente los 13 de §5; `git diff --stat` no toca `supabase/schema.sql`,
`docs/openapi.yaml` ni `ai_service/pipeline/**`):

| # | Archivo | Qué se hizo |
|---|---|---|
| 1 | `ai_service/api/routes/results.py` (nuevo) | Router `/generations` con los 6 GET; `operation_id` y `tags` del YAML (`Results` ×5, `Traceability` ×1); `limit` 1–100 (20), `offset ≥ 0`, `requirement_id: UUID`, `covered: bool`, `relation_status: RelationStatus` |
| 2 | `ai_service/schemas/results.py` (nuevo) | Modelos pydantic del §4.2 (`RelationStatus` propio de HTTP; reutiliza `Pagination`) |
| 3 | `ai_service/repositories/results.py` (nuevo) | Puerto `ResultsRepository` + records (`UserStoryRow`, `RequirementRow`, `ClusterRow`, `TestCaseSummaryRow`, `TestCaseRow`, `TraceabilityRow`…) y la función pura `select_traceability_page` (filtro AND + orden por `code` + página), compartida por ambos adaptadores |
| 4 | `ai_service/repositories/supabase_results.py` (nuevo) | Adaptador PostgREST en hilo (`asyncio.to_thread`); conteo exacto + `.range`; 416/`PGRST103` → página vacía con total; vínculos filtrados por ids de la página |
| 5 | `ai_service/repositories/in_memory.py` | `InMemoryResultsRepository(store)` + clave nueva del store `relation_statuses` (ver desviación 1) |
| 6 | `ai_service/services/results.py` (nuevo) | `ResultsService(generations, results)`: comprueba la generación (`GenerationNotFound`) y compone; `TestCaseNotFound` en el detalle |
| 7 | `ai_service/api/dependencies.py` | `get_results_service` |
| 8 | `ai_service/core/errors.py` | `TestCaseNotFound` (`TEST_CASE_NOT_FOUND`, mensaje del YAML) |
| 9 | `ai_service/api/errors.py` | `TestCaseNotFound: 404` |
| 10 | `ai_service/main.py` | `create_app(results_repository=…)`; Supabase → `SupabaseResultsRepository(client)`; repos inyectados sin lector → `InMemoryResultsRepository(InMemoryStore())` vacío; `app.state.results_service`; `include_router(results.router)` |
| 11 | `tests/conftest.py` | `client_factory` pasa `results_repository=InMemoryResultsRepository(store)` |
| 12 | `tests/test_results_api.py` (nuevo) | Casos 1–7 de §6 + wiring sin lector inyectado + `operationId`/`tags` en `/openapi.json` (55 tests) |
| 13 | `tests/test_contract.py` | `test_results_contracts` (9 respuestas 200 contra `UserStoryList`, `RequirementList`, `ClusterList`, `TestCaseList`, `TestCase`, `TraceabilityList`), `test_empty_results_contracts`, `test_results_error_contracts` (solo se añade) |

**Output real de pytest** (desde `backend/`):

```text
$ venv/Scripts/python.exe -m pytest tests/test_results_api.py tests/test_contract.py -q
................................................................         [100%]
64 passed in 5.76s

$ venv/Scripts/python.exe -m pytest -q
........................................................................ [ 87%]
........................................................................ [ 96%]
.................................                                        [100%]
825 passed, 15 deselected in 34.59s
```

Línea base antes del cambio: `767 passed, 15 deselected` (+58 = 55 de `test_results_api.py` + 3 de
`test_contract.py`). Los 15 deseleccionados son las capas gated de siempre.

**Desviaciones y notas (para revisión)**

1. **Clave nueva en `InMemoryStore`: `relation_statuses`** (gid → (RF, CP) → `relation_status`,
   `validation_method`, `validation_notes`). Imprescindible: el fake guardaba solo
   `requirement_codes` por caso, sin estado, y no hay flujo que valide (PATCH `proposed`). Ausente
   = lo que deja la RPC de P6 (`pending`, sin método). Los tests la usan para sembrar `validated`
   y `rejected`. `InMemoryPipelineResultsRepository` no cambia.
2. **Fake: ids de paso y `created_at`.** El payload de P6 no trae id de paso ni `created_at`; el
   fake deriva un id estable (`uuid5` de caso + `step_number`) y usa el `created_at` de la
   generación. En Supabase vienen de las columnas reales.
3. **Consultas por petición en Supabase (fijas, sin N+1, algo más que las de §2.8)**: listas HU/RF
   = 2 (página+conteo, enlaces); `test-cases` = 3 (+1 si `requirement_id`: se resuelven antes los
   ids de CP del RF); `test-cases/{id}` = 4 (caso, pasos, enlaces, códigos de RF) — no se usó
   embedding de PostgREST sobre las FK compuestas `(generation_id, id)` para no depender de su
   detección de relaciones sin poder probarlo aquí; `clusters` = 4; `traceability` = 5 sobre toda
   la generación (D-4). Si se prefiere, el detalle de CP puede bajar a 3 con
   `functional_requirements(code)` embebido tras verificarlo contra Supabase real.
4. **Adaptador Supabase sin prueba contra base real.** §5 no pide test de integración; solo se
   verificó offline que los parámetros PostgREST generados son los esperados
   (`order=position.asc.nullslast,code.asc`, `offset/limit`, `Prefer: count=exact`, `in.(…)`).
   Recomendado: una pasada manual con una generación real antes de cerrar.
5. **Órdenes no fijados por el issue:** clústeres por `cluster_label` (nulos al final) y `name`;
   RF dentro de un clúster, enlaces del detalle de CP y CP/HU de una fila de trazabilidad por
   `code`. El orden de `requirement_ids`/`user_story_ids` no lo fija el contrato: el fake los da
   por código y Supabase en el orden de la consulta.
6. **`__test__ = False`** en las clases `Test*` (esquemas, records y `TestCaseNotFound`) para que
   pytest no intente recolectarlas al importarlas en tests.
7. **Refs de línea:** coincidían con el árbol de `inicio_fase12` al empezar; tras este cambio se
   desplazan en `main.py`, `in_memory.py`, `core/errors.py` y `api/errors.py`. Sin divergencias
   con `docs/openapi.yaml`: el YAML no se tocó y `test_contract.py` valida contra él.

