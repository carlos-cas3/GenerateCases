# Issue d-13 — Descarga de HU, RF, CP y clústeres en Resultados: banco de evaluación de lectura en bloque y exportación en cliente

> **Estado:** 🔲 redactado (2026-12-15; pendiente PASO 1 banco de evaluación → parada 1)
> **Rama:** implementar en rama nueva desde `main`; este .md vive en
> `analisis/descarga-resultados`, que se fusiona a `main` con el issue. El implementador
> contrasta §2 con el árbol vivo antes de tocar; si algo no coincide, lo anota en §13 y lo
> consulta, no lo corrige en silencio.
> **Numeración:** d-13. NO consume d-11 (reservado en d-10 §12 para limpieza de componentes
> huérfanos) ni d-12/d-12-v2 (vista Documentos, ya implementada en `main`). Comprobado el
> 2026-12-15 en todas las
> ramas remotas (`git ls-tree --name-only origin/<rama> frontend/docs/issues/`): no existe
> d-13 ni otro issue de descarga de resultados. Relacionado en GitHub: **#27** (OPEN,
> «Backend - Descargar múltiples historial de ejecuciones zip»); este issue no lo consume.
> **Prioridad:** media-alta · **Depende de:** F12-01 ✅ (6 GET de resultados,
> `Fase 12/fase12.md:50`). No depende de d-12 (descarga del documento original) ni de F9-05.
> **Tipo:** backend pequeño (PASO 1 banco de evaluación; PASO 2 lectura en bloque, contrato,
> openapi y tests de la variante ganadora) + frontend (exportación de resultados en cliente,
> ZIP + modal, retiro del mock).
> **Nota de uso:** §2 es la recolección verificada sobre `analisis/descarga-resultados` (base
> `origin/main` `aafa4d1`) el 2026-12-15, recotejada contra `main` tras d-12-v2,
> `feature/embeddings-gateway` y la Fase 13: los archivos citados no cambiaron de contenido
> (solo se desplazaron `Fase 12/fase12.md` +1 y `backend/README.md` +2 líneas). Quien
> implementa contrasta §2 con el árbol vivo
> antes de tocar; si algo no coincide, lo anota en §13 y lo consulta, no lo corrige en
> silencio. Este issue tiene DOS PASOS con parada obligatoria: **PASO 1** es el banco de
> evaluación (§5.1–§5.5, §7); al terminar se pega la tabla en §13 y se **frena**, sin
> implementar el endpoint definitivo ni el frontend. **PASO 2** solo se ejecuta tras la
> decisión del responsable registrada en §5.6 (variante ganadora). Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Hoy el botón **Descargar** de Resultados (`/results`) descarga un `.txt` simulado con
metadatos de la generación, no las historias de usuario (HU), los requisitos funcionales
(RF), los casos de prueba (CP) ni los clústeres. El objetivo es una exportación real en un
ZIP armado en el navegador con HU, RF, CP y clústeres de las generaciones seleccionadas, en
formato JSON legible y fiel a los datos de la API.

La API de resultados (F12-01) ya expone las HU, los RF, las listas de CP, el detalle de un
CP y los clústeres, pero hoy los CP completos (con pasos, precondiciones y vínculos RF-CP)
solo se pueden obtener uno por uno con `GET /generations/{id}/test-cases/{test_case_id}`.
Exportar una generación con 34 CP costaría 37 peticiones y ~180 consultas PostgREST por el
patrón N+1, más 1 petición y 5 consultas de clústeres (~185 en total; §2.4). El esquema de
la base ya está normalizado e indexado; el problema es la granularidad de lectura, no el
modelo de datos, y por eso **no se toca `schema.sql`**.

El trabajo se divide en dos pasos:
1. **PASO 1 — banco de evaluación (solo backend):** medir con números la línea base V0
   (N+1 actual) y las variantes de lectura en bloque V1a, V1b y V2 (sin cambios de
   `schema.sql`), sobre una generación efímera sembrada en la **Supabase actual** con
   limpieza garantizada. El implementador entrega la tabla y se detiene (**parada 1**).
2. **PASO 2 — implementación (tras decisión del responsable):** implementar la variante
   ganadora con contrato/openapi/tests y la exportación en Resultados (modal de artefactos,
   ZIP cliente con JSON por generación y manifiesto, retiro del mock y del diálogo actual).

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `analisis/descarga-resultados` (base `origin/main` `aafa4d1`) el
2026-12-15; recotejadas contra `main` el 2026-12-15: los archivos citados no cambiaron de
contenido (solo se desplazaron `Fase 12/fase12.md` +1 y `backend/README.md` +2 líneas).

### 2.1 El botón Descargar de Resultados es un mock

- La vista Resultados (`/results`) tiene H1 «Resultados» (`HistoryPage.tsx:124`). La tabla
  muestra conteos de HU, RF y CP (`ExecutionHistoryTableCard.tsx:458-475`) y un icono
  Descargar por fila (`ExecutionHistoryTableCard.tsx:510-537`) que actúa sobre la fila o la
  selección (`getActionTargets`, `ExecutionHistoryTableCard.tsx:391-394`).
- Con una sola fila se descarga directo; con 2 o más se abre `ConfirmDownloadDialog`, cuyo
  título es «Descargar documentos» y cuyo texto dice «Se van a descargar N documentos»
  (`ConfirmDownloadDialog.tsx:72,81-84`; `HistoryPage.tsx:67-74,181-187`).
- `useDownloadExecutions` (`useDownloadExecutions.ts:24-54`) llama a
  `historyService.downloadExecutions` (`historyService.ts:33-45`): espera 600 ms
  (`historyService.ts:14`), vuelve a pedir `GET /generations?limit=100`
  (`historyService.ts:12,17-24`), filtra por ids y arma el archivo con `buildMockDownload`.
- `buildMockDownload` (`downloadMocks.ts:18-28`) genera un `.txt` con la cabecera
  «# Archivo simulado (el backend real devolverá el documento)» y, por generación, cinco
  líneas de metadatos (documento, id, estado, clustering, conteos HU/RF/CP;
  `downloadMocks.ts:9-16`). Con una generación el nombre es `<documento>_resultado.txt`; con
  varias, `generaciones_N_documentos.txt` (`downloadMocks.ts:20-23`).
- No hay endpoint de exportación en el backend (`results.py:34-125` solo tiene los 6 GET de
  lectura). La descarga del documento original es otro flujo, ya resuelto en `main` por
  d-12/d-12-v2 (vista Documentos y `GET /documents/{id}/download`); no se toca aquí.
- El comentario de `historyService.ts:1-5` declara que la descarga sigue simulada; es
  correcto y es lo que este issue viene a cambiar tras el PASO 1.

### 2.2 El otro Descargar (Historial de generaciones) no sirve para esto

- En `/generations`, el botón Descargar sí arma un ZIP real en el cliente, pero solo con
  configuración y datos por etapa (`manifest.json`, `configuracion.json`, `p1.json`…`p6.json`):
  `useGenerationDownload.ts:22-49`, `generationExport.ts:110-147`.
- `generationExport.ts:1-5` afirma que «las listas de HU, RF, clústeres y casos no tienen
  endpoint». Era cierto al redactar d-05/d-07, pero ya no: F12-01 está implementado en
  `main` (`results.py:34-125`; `Fase 12/fase12.md:50`).
- d-05 dejó fuera la descarga real de Resultados y #27 (§2.4 en `d-05:155-158`); §12 de d-05
  (`d-05:738-740`) y §12 de d-07 (`d-07:446`) la dejaron como pendiente. GitHub #27 sigue
  abierto.

### 2.3 API de lectura de resultados (F12-01) y cómo la usa la vista de Trazabilidad

- Seis GET en `backend/ai_service/api/routes/results.py:34-125`:
  `/{id}/user-stories`, `/requirements`, `/clusters`, `/test-cases`,
  `/test-cases/{test_case_id}` y `/traceability`. Esquemas en `schemas/results.py:22-155`.
- Las HU traen todos sus campos, incluidos `classification`, `clarification_items`,
  `position` y `requirement_ids` (`schemas/results.py:22-34`). Los RF traen `code`,
  `description`, `source_text` y `user_story_ids` (`schemas/results.py:42-47`).
- Los CP tienen dos formas: `TestCaseSummary` (lista: id, code, title, objective,
  expected_result, steps_count, requirement_ids, created_at; `schemas/results.py:86-96`) y
  `TestCase` (detalle: añade preconditions, test_data, steps[] y requirements[] con
  relation_status/validation_method/validation_notes; `schemas/results.py:109-116`).
- Los clústeres salen de `GET /generations/{id}/clusters` (sin paginación): `items[]` con
  `id`, `name`, `description`, `cluster_label` y `requirements[]` (`requirement_id`, `code`,
  `description`, `similarity_to_centroid`) + `unassigned_requirement_ids`
  (`schemas/results.py:56-73`).
- La vista de trazabilidad no pide todos los CP completos: al abrir carga 5 lecturas en
  paralelo con `traceabilityService.getBundle` (`traceabilityService.ts:50-64`) usando
  `fetchAllPages` con `PAGE_LIMIT=100` y `MAX_PAGES=20` (`traceabilityService.ts:19-43`); el
  grafo se dibuja con resúmenes. El detalle de un CP se pide solo al abrir su drawer
  (`traceabilityService.getTestCase`, `traceabilityService.ts:66-75`;
  `TraceabilityExplorer.tsx:98-113,214-223`) y se cachea por CP en memoria.

### 2.4 Costo real de leer todo (consultas a Supabase)

- El adaptador `SupabaseResultsRepository` documenta un número fijo de consultas por
  petición (`supabase_results.py:3-6`). Además, **cada** petición de resultados llama antes a
  `_ensure_generation`, que hace un SELECT a `generations` (1 consulta):
  `services/results.py:33-35`, `supabase_generations.py:99-104`.
- Consultas PostgREST por petición (página de hasta 100 elementos; verificado en
  `supabase_results.py`):
  - HU por página: 1 check + 1 página con conteo + 1 vínculos = **3** (`:77-106`).
  - RF por página: 1 check + 1 página + 1 vínculos = **3** (`:109-134`).
  - CP resumen por página: 1 check + 1 página + 1 pasos (solo para contar) + 1 vínculos =
    **4** (`:182-229`).
  - CP detalle (`/test-cases/{id}`): 1 check + caso + pasos + vínculos + códigos de RF =
    **5 por cada CP** (`:231-278`).
  - Clústeres: 1 check + 4 lecturas = **5** (`:137-179`).
  - Trazabilidad: 1 check + 5 lecturas completas de tablas por CADA página = **6 por
    página**; pagina en memoria y relee todo en cada página (`:281-341`).
- Con los conteos reales del fixture de generación completada con clustering (28 HU, 41 RF,
  34 CP; `generation-completed-clustering.json:366-369`), todo cabe en una página de 100:
  - Vista de trazabilidad al abrir: 5 peticiones en paralelo y ~21 consultas PostgREST
    (HU 3 + RF 3 + clústeres 5 + CP resumen 4 + trazabilidad 6); abrir un CP suma 1 petición
    y 5 consultas. No crece con el número de CP.
  - Exportar hoy todos los CP completos + clústeres: HU 3 + RF 3 + clústeres 5 + CP resumen
    4 + 34×5 = **~185 consultas y 38 peticiones** por generación (34 de ellas repiten el
    check de generación). Un lote de 10 generaciones serían ~380 peticiones y ~1,850
    consultas.
- La lectura en bloque con las mismas tablas reduce los CP a 4–5 consultas fijas por
  generación (se agrupan en memoria igual que hace `list_test_cases` por página).

### 2.5 Por qué no se toca `schema.sql`

- El modelo ya es el adecuado: `test_cases` (`schema.sql:158-170`), `test_steps` con hijos
  ordenados y `unique (test_case_id, step_number)` (`schema.sql:175-185`) y
  `requirement_test_cases` como puente RF-CP con estado de validación (`schema.sql:190-203`).
- Ya existen índices para leer por generación y por caso: `test_steps_generation_id_idx`
  (`schema.sql:304`), `requirement_test_cases_tc_idx` (`schema.sql:312-313`) y las
  PK/unique que empiezan por `generation_id` (`schema.sql:298-313`).
- La persistencia idempotente de P6 escribe esas tres tablas en `persist_p6_unit`
  (`schema.sql:580-638`). Desnormalizar o agregar tablas obligaría a tocar la RPC, los
  contratos de P6, repositorios, tests, migración y backfill, sin beneficio: el cuello de
  botella es el número de peticiones, no el diseño de tablas.

### 2.6 Pruebas y verificación disponibles

- El frontend no tiene runner: `package.json:6-11` no define `test`; la evidencia es
  `npm run lint`, `npm run build` y checklist manual.
- Backend: pytest y `tests/test_contract.py` valida las respuestas contra
  `backend/docs/openapi.yaml` (`test_contract.py:1,17`). Cualquier cambio de contrato exige
  actualizar el YAML en el mismo issue.
- Ya existe infraestructura de integración contra Supabase real: gating por variables
  (`conftest_integration.py:33-70`), documento efímero sin objeto en Storage
  (`conftest_integration.py:83-101`), `GenerationTracker` (`conftest_integration.py:104-120`)
  y limpieza forzada `_force_cleanup` (`conftest_integration.py:127-145`). Los tests de
  integración tienen helpers de siembra: `_complete` y `_persist_all`
  (`tests/integration/test_generation_lifecycle.py:32-44`). El banco puede reutilizar el
  mismo patrón.
- El `.env` local del backend ya tiene `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (solo
  nombres; nunca se imprimen ni se commitean). Render free tiene 512 MB y 0.1 CPU
  (`backend/README.md:446`): el banco se corre en local contra Supabase, no en Render.

## 3. Objetivos medibles

**PASO 1 — banco (parada 1)**
1. Existe un script backend reproducible que, con un flag explícito, usa la Supabase actual:
   crea un documento y generaciones efímeras con prefijo identificable (`bench-export-…`),
   las siembra con las RPC reales sin LLM ni pipeline, y las borra en un `finally`
   (`_force_cleanup` + borrado del documento), verificando al final que no quedan filas. No
   modifica filas existentes ni ejecuta DDL.
2. El script mide V0, V1a, V1b y V2 sobre el mismo corpus sembrado (S, M, L y lote de 10) y
   produce una tabla con: peticiones SPA→backend, llamadas PostgREST, bytes leídos de
   Supabase, bytes devueltos al cliente, tiempo del backend (p50/p95 de 15 repeticiones tras
   warm-up), correctitud frente a V0 y notas (p. ej. V2 no viable).
3. La correctitud va primero: V1a, V1b y V2 devuelven exactamente los mismos datos y en el
   mismo orden que V0 (mismos campos, nulos preservados, pasos por `step_number`, vínculos
   ordenados por `requirement_code`). Una variante que difiera queda fuera antes de comparar
   tiempos.
4. La tabla real y el comando ejecutado se pegan en §13 del issue; el implementador se
   detiene ahí. No se implementa endpoint definitivo ni frontend antes de la decisión.

**PASO 2 — implementación (tras decisión D-5)**
5. Backend: lectura en bloque de la variante ganadora disponible por API según el contrato
   actualizado en `docs/openapi.yaml`, con tests nuevos en `tests/test_results_api.py` y
   `tests/test_contract.py` en verde. Sin cambios en `schema.sql` ni en la persistencia.
6. Frontend: en Resultados, Descargar abre un modal de exportación con casillas HU, RF, CP y
   Clústeres (marcadas por defecto) y el resumen de generaciones destino; confirmar arma un
   ZIP en el navegador (fflate dinámico) con una carpeta por generación y los JSON de
   artefactos + manifiesto; funciona con 1 o N generaciones.
7. Los JSON contienen los datos completos: HU con todos sus campos, RF con todos los suyos,
   CP completos con precondiciones, test_data, expected_result, pasos ordenados y vínculos
   RF-CP con su estado/validación, y clústeres con sus RF miembros (código, descripción,
   similitud) y los RF sin asignar. Nada se inventa: una generación sin resultados (o sin
   clustering) exporta listas vacías y conteos 0 en el manifiesto.
8. `downloadMocks.ts` y `ConfirmDownloadDialog` se retiran; las etiquetas visibles y
   aria-labels dejan de decir «documentos» cuando son «resultados/generaciones»; no quedan
   imports muertos ni referencias al mock.
9. `npm run lint` y `npm run build` verdes; la librería ZIP sigue en su chunk dinámico (el
   inicial no crece); checklist manual §7.2 completo; sin errores de consola.

## 4. Alcance

**Dentro**

- PASO 1: script de banco backend (`backend/scripts/…`, ver O-1), siembra/limpieza
  efímera (con clústeres y RF sin asignar), envoltura de conteo de llamadas PostgREST y
  variantes candidatas de lectura en bloque (V1a, V1b, V2) para HU, RF, CP y clústeres. Los
  candidatos son experimentales: pueden vivir en módulos descartables; solo sobrevive la
  variante ganadora.
- PASO 2 backend: puerto `repositories/results.py`, adaptador `supabase_results.py`,
  `services/results.py`, `schemas/results.py`, `api/routes/results.py`,
  `docs/openapi.yaml` y tests (`tests/test_results_api.py`, `tests/test_contract.py`).
- PASO 2 frontend: `features/history/services/historyService.ts`,
  `hooks/useDownloadExecutions.ts`, `pages/HistoryPage.tsx`,
  `components/ConfirmDownloadDialog.tsx`, `mocks/downloadMocks.ts`, `types.ts`,
  `components/ExecutionHistoryTableCard.tsx` (solo textos de la acción) y piezas nuevas de
  exportación (`utils/resultsExport.ts`, `components/ResultsDownloadDialog.tsx`); reutilizar
  el paginado de `traceabilityService` o extraerlo a un helper compartido (O-7).
- Este issue (documentación y actualización en sitio).

**Fuera (NO hacerlo aquí)**

- `schema.sql`, RPC, tablas, índices, migraciones o DDL en Supabase (V3 excluida por D-3;
  si se evalúa alguna vez, va aparte y solo como función/vista de lectura, con su propio
  DDL y limpieza).
- Pipeline P1–P6, documentos/Storage, descarga del documento original (d-12), vista
  Documentos.
- Un archivo de trazabilidad derivado aparte (el `covered` por RF y la lista compacta de
  `/traceability`): las relaciones HU↔RF y RF↔CP ya viajan dentro de los JSON de HU, RF y CP
  (`requirement_ids`, `user_story_ids`, `requirements[]`), así que la trazabilidad no se
  pierde al exportar. Queda para §12. No cambiar la vista de Trazabilidad, la descarga del
  Historial de generaciones (d-05/d-07) ni su ZIP (salvo compartir un helper de nombre/slug
  si se decide).
- Render, Vercel, variables de entorno, deployment, auth, fixtures existentes.
- Correr el banco en Render o someter la Supabase real a carga: solo lecturas y siembra
  efímera acotada.

## 5. Diseño

### 5.1 Variantes a medir

Todas usan las mismas tablas y el mismo `ResultsService`/adaptador; las diferencias son de
lectura y forma de respuesta. La línea base V0 no se implementa: se mide con los endpoints
actuales/llamadas del servicio tal como están.

| Variante | Mecanismo | Peticiones SPA→backend (est.) | Llamadas PostgREST (est., gen. S) | Toca schema.sql |
|---|---|---|---|---|
| **V0** línea base | Listas HU, RF, CP resumen y clústeres + 1 GET `/test-cases/{id}` por CP (N+1) | 38 | ~185 | No |
| **V1a** bloque por endpoint | Extender `GET /test-cases?include=steps` (o `detail=true`) para devolver `TestCase[]` completos paginados; el adaptador hace por página: check + página + pasos + vínculos + códigos RF = 5; HU, RF y clústeres (`/clusters`) siguen igual | 4 | 16 (3 + 3 + 5 + 5; si >100 CP, +5 por página extra) | No |
| **V1b** bundle único | Nuevo `GET /generations/{id}/results-bundle` (nombre orientativo) que devuelve HU + RF + CP completos + clústeres en una respuesta; adaptador: check + 2 (HU y vínculos) + 2 (RF y vínculos) + 4 (CP, pasos, vínculos, códigos RF) + 4 (clústeres, miembros, no asignados, RF) = 13 llamadas | 1 | 13 | No |
| **V2** embedded select | Como V1a/V1b pero usando selects anidados de PostgREST (`test_cases?select=*,test_steps(*),requirement_test_cases(*)` con hints de relación) para reducir llamadas por endpoint, incluidos los clústeres | 1–4 | a medir | No |

Notas de diseño de las variantes:
- **V1a** reutiliza la ruta y los esquemas existentes de `/test-cases`: los elementos pasan de
  `TestCaseSummary` a `TestCase` (`schemas/results.py:86-116`) y se conserva la paginación
  `limit`/`offset`; los clústeres se leen con el `GET /clusters` actual
  (`supabase_results.py:137-179`: 1 check + 4 lecturas = 5 llamadas, sin paginación).
  **V1b** concentra todo (HU + RF + CP + clústeres) en una respuesta y evita las peticiones
  paralelas del frontend, a costa de un contrato nuevo y de un payload único grande.
- **V2** es la misma idea de V1 en menos vueltas: hay que verificar si PostgREST resuelve
  las FK compuestas (`test_steps(generation_id, test_case_id) → test_cases(generation_id, id)`
  y `requirement_test_cases → test_cases/functional_requirements`; `schema.sql:182-184,199-202`)
  y si hace falta desambiguar la relación. Si no es viable o devuelve formas inestables, se
  documenta «no viable» en la tabla y se sigue con V1a/V1b.
- **V3 (función/vista SQL de solo lectura) queda excluida** por D-3: exigiría DDL en
  Supabase y acoplaría la lectura a la base. Solo si V1/V2 no convencen en la parada 1, el
  responsable puede decidir abrir una evaluación aparte de V3 (función `bench_*` creada y
  borrada con `drop function` en un entorno local; nunca en `schema.sql` ni en la Supabase
  compartida durante el banco).
- Orden canónico de salida para todas: HU por `position` con nulos al final, luego `code` e
  `id` (ya lo hace `supabase_results.py:80-86`); RF por `code` e `id`; CP por `code` e `id`;
  pasos por `step_number`; vínculos por `requirement_code`; clústeres por
  `cluster_label`/`name`/`id` (como `supabase_results.py:137-143`), sus RF por `code` y
  `unassigned_requirement_ids` tal como los devuelve la API. Los nulos y listas vacías se
  preservan; nada se inventa.
- El ZIP se arma siempre en el navegador en PASO 2; que el servidor comprima o genere el
  ZIP queda fuera de esta comparación (la CPU de compresión es del cliente, gratis).

### 5.2 Métricas, corpus y regla de comparación

- **Correctitud primero:** para cada tamaño, serializar la salida de V0 y de cada variante de
  forma canónica (mismo orden, mismas claves) y compararlas; cualquier diferencia de campo,
  null, orden o conteo invalida la variante para la comparación de costo.
- **Métricas por variante y tamaño:**
  - peticiones SPA→backend por exportación (estructural: 1 por endpoint llamado);
  - llamadas PostgREST por exportación (contadas con un envoltorio alrededor del cliente
    Supabase que registre cada `execute()`; no se instrumenta código de producción con
    contadores permanentes);
  - bytes leídos de Supabase: suma de bytes UTF-8 de las respuestas JSON de esas llamadas
    (mismo método para todas las variantes);
  - bytes devueltos al cliente por la respuesta del endpoint (JSON sin comprimir);
  - tiempo del backend: llamada al servicio/repositorio real con dependencias reales;
    2 llamadas de warm-up, luego 15 repeticiones; reportar mediana y p95 (la latencia en el
    plan free es ruidosa; las llamadas y bytes son la evidencia determinista principal).
- **Corpus reproducible (sembrado con las RPC, sin LLM):**
  - **S:** 28 HU, 41 RF, 34 CP con pasos (2–4 por CP), vínculos RF-CP y 5 clústeres con al
    menos 1 RF sin asignar (como el fixture
    `generation-completed-clustering.json:366-369`); 1 página por lista.
  - **M:** ~120 HU, ~180 RF, ~150 CP y ~15 clústeres (cruza el límite de 100 y fuerza
    paginación).
  - **L:** ~300 HU, ~500 RF, ~350 CP y ~30 clústeres (volumen alto; si el tiempo de siembra
    es excesivo, el implementador puede reducirlo y lo anota en §13).
  - **Lote:** 10 generaciones de tamaño S, para confirmar que el costo por generación se
    mantiene y ver el efecto de las peticiones repetidas.
  - Códigos únicos por generación (`HU-001…`, `RF-001…`, `CP-001…`), vínculos y estados de
    relación variados (pending/validated/rejected), clústeres con nombre/label y algún campo
    nulo para probar fidelidad. Sembrar los clústeres con `persist_p4_clusters` (incluye RF
    sin asignar).
- **Lectura y decisión:** la tabla se pega en §13; el implementador puede añadir su lectura
  de los números, pero **no decide**. El responsable elige la variante (D-5) con la tabla en
  mano; «se queda V0 / solo resumen» también es una decisión válida con números.

### 5.3 Método del banco y salvaguardas sobre la Supabase actual

El banco corre contra la **Supabase actual** (D-2). Para que sea seguro:

- Leer credenciales de `backend/.env` (mismo patrón `Settings`/`IntegrationSettings`), nunca
  imprimirlas ni commitearlas. Exigir un flag explícito para usar el proyecto compartido
  (p. ej. `--allow-shared-project` o `BENCH_ALLOW_SHARED_PROJECT=1`); sin flag, el script se
  niega a ejecutarse y explica que use el fallback local.
- **Siembra efímera:** crear una fila en `documents` con prefijo `bench-export-<uuid>` (sin
  objeto en Storage, igual que `conftest_integration.py:83-101`), crear las generaciones con
  `SupabaseGenerationsRepository.create`, llevarlas a `completed` con las transiciones
  (`_complete`, `test_generation_lifecycle.py:32-40`) y persistir con las RPC
  `persist_p1_user_stories`, `persist_p2_requirements`, `persist_p4_clusters` y
  `persist_p6_unit` (patrón `_persist_all`, `:42-44`). No se escriben filas fuera de esas
  generaciones propias.
- **Limpieza garantizada:** en `finally`, por cada generación creada, `_force_cleanup`
  (`conftest_integration.py:127-132`: pasar activas a `failed` y llamar
  `delete_generation_if_final`), borrar el documento y verificar con un SELECT final que no
  quedan filas con esos ids. Si el proceso se interrumpe, dejar el prefijo para poder
  localizarlas y un comando de limpieza; nunca borrar datos ajenos.
- **Cero DDL y cero cambios de esquema:** V1a/V1b/V2 se miden con métodos/endpoints
  experimentales en el código backend; no se ejecuta DDL en Supabase. V3 no participa.
- **Fallback local solo si la Supabase actual falla** (credenciales ausentes, error de
  permisos/RLS, límites): levantar una instancia local con Docker Desktop usando Postgres +
  PostgREST (o `supabase start`), aplicar `schema.sql` con el ajuste necesario para los roles
  `anon`/`authenticated`/`service_role` y el bloque `storage.buckets`
  (`schema.sql:640-659`). Un Postgres pelado no basta para medir llamadas HTTP: el backend
  habla con PostgREST. Si se usa el fallback, decirlo en §13 y no mezclar métricas de ambos
  entornos en la misma tabla.
- **Costo acotado:** solo GETs y siembra; 15 repeticiones por variante y tamaño; evitar el
  tamaño L en Supabase si la siembra se vuelve lenta. No correr en Render (cold start y
  0.1 CPU distorsionan) ni en horas de uso real si se nota contención.

### 5.4 Qué debe quedar del PASO 1

- Script de banco (ubicación orientativa: `backend/scripts/bench_results_export.py`, O-1),
  con modo de siembra/limpieza y salida de tabla legible (Markdown o CSV).
- Los métodos candidatos (V1a/V1b/V2) en el backend, claramente separados para poder
  retirar los perdedores sin dejar código muerto. Si V2 no es viable, basta el intento
  documentado y su descarte razonado.
- Tabla de resultados y comando ejecutado en §13, más confirmación de limpieza (consulta de
  conteo 0). Parada 1: **no** mergear endpoints definitivos ni tocar el frontend aún.

### 5.5 PASO 2 — exportación en Resultados (diseño funcional)

Se implementa solo la variante ganadora (D-5). Si el contrato exacto del endpoint depende
de la variante elegida, el responsable/agente actualiza antes esta sección con el contrato
final y la empuja; el implementador hace pull y recién implementa.

**Backend**
- Exponer la lectura en bloque ganadora en `api/routes/results.py` según §5.1, con su
  esquema en `schemas/results.py`, puerto en `repositories/results.py`, adaptador en
  `supabase_results.py` y servicio en `services/results.py`. `docs/openapi.yaml` actualizado
  y tests (`tests/test_results_api.py`, `tests/test_contract.py`) en verde.
- Sin cambios en `schema.sql`, ni en RPC, ni en persistencia; la respuesta del endpoint debe
  ser igual de fiel que los GET actuales (sin recortar campos ni alterar el orden).
- Clústeres: en V1a se consume el `GET /generations/{id}/clusters` ya existente (sin contrato
  nuevo); en V1b/V2 el bundle ganador los devuelve junto al resto (esquemas `ClusterList`,
  `Cluster` y `ClusterRequirement`, `schemas/results.py:56-73`). En cualquier caso
  `clusteres.json` refleja `items` y `unassigned_requirement_ids` sin recortes.

**Frontend**
- En `HistoryPage` (Resultados), la acción Descargar (fila o selección) abre un modal
  (`ResultsDownloadDialog`) con:
  - resumen de generaciones destino (hasta 5 nombres + «y N más…», como el modal actual);
  - casillas **Historias de usuario (HU)**, **Requisitos funcionales (RF)**, **Casos de prueba
    (CP)** y **Clústeres**, marcadas por defecto; el confirmar se deshabilita sin ninguna;
  - botón «Descargar ZIP» (o «Descargar resultados») con estado ocupado/`CircularProgress` y
    bloqueo de cierre mientras prepara; error dentro del diálogo sin cerrar; Escape/Cancelar
    cierran si no está ocupado.
- Flujo de descarga: por cada generación destino (secuencial o como máximo 2 en paralelo si
  hay varias), pedir las lecturas necesarias (paginando con `limit=100`, `MAX_PAGES=20`),
  armar las entradas del ZIP y guardarlo con `saveBlob` al final. Si falla cualquier
  generación o petición, no se guarda archivo y se muestra un error honesto (O-5).
- **Estructura del ZIP** (una carpeta por generación, también con una sola): nombres y
  convención recomendados en O-4:
  ```
  resultados_<slug>_<id8>.zip                  (1 generación)
  resultados_<n>_<YYYYMMDD-HHmm>.zip           (varias)
    <slug>_<id8>/
      manifiesto.json
      historias_usuario.json
      requisitos_funcionales.json
      casos_prueba.json
      clusteres.json
  ```
- **Contenido mínimo de los JSON** (fiel a la API; ver O-3 para nombres de claves):
  - `historias_usuario.json`: array de HU con `id`, `code`, `original_text`, `role`,
    `action`, `goal`, `validation_status`, `classification`, `classification_rationale`,
    `clarification_items`, `position`, `requirement_ids`.
  - `requisitos_funcionales.json`: array de RF con `id`, `code`, `description`,
    `source_text`, `user_story_ids`.
  - `casos_prueba.json`: array de CP completos con `id`, `code`, `title`, `objective`,
    `expected_result`, `preconditions`, `test_data`, `steps[]` (`id`, `step_number`,
    `action`, `expected_result`), `requirements[]` (`requirement_id`, `requirement_code`,
    `relation_status`, `validation_method`, `validation_notes`), `created_at`.
  - `clusteres.json`: objeto con `items[]` (cada clúster: `id`, `name`, `description`,
    `cluster_label`, `requirements[]` con `requirement_id`, `code`, `description`,
    `similarity_to_centroid`) y `unassigned_requirement_ids[]`. Si la generación no tiene
    clustering, `{ "items": [], "unassigned_requirement_ids": [] }`.
  - `manifiesto.json`: `id`, `documentName`, `status`, `exportedAt` (ISO), conteos de
    HU/RF/CP/clústeres (y RF sin asignar) exportados, lista de archivos incluidos y
    `source: "resultados-f12-01"`. Los ausentes se exportan como `null`/listas vacías;
    nunca se inventan métricas.
- **UI y textos:** la acción y el diálogo hablan de «resultados»/«generaciones» (no
  «documentos»); aria-labels actualizados; el bloque de selección y las acciones de fila
  mantienen su comportamiento actual (fila marcada => selección; fila no marcada => solo
  esa fila). El botón queda deshabilitado mientras hay una descarga en curso (guarda contra
  doble clic) y se aplica una espera breve o estado ocupado coherente con
  `useDownloadExecutions` (O-6).
- **Retiro del mock:** eliminar `mocks/downloadMocks.ts` y `ConfirmDownloadDialog.tsx` (o
  sustituirlo por el nuevo modal); actualizar `historyService.ts` (ya no usa `delay` ni
  `buildMockDownload`), `useDownloadExecutions.ts`, `types.ts` y el comentario de
  `historyService.ts:1-5`. Grep final sin referencias a `downloadMocks`,
  `buildMockDownload` ni `ConfirmDownloadDialog`.
- Reutilizar `documentSlug`/la convención de nombres de `generationExport.ts:65-86,110-147`
  (exportándolo a un helper compartido o duplicándolo con nota; O-4) y `saveBlob`.
- `fflate` ya es dependencia y se carga con `import()` dinámico dentro del armado del ZIP
  (patrón `generationExport.ts:141-147`); el chunk inicial no debe crecer.

### 5.6 Decisiones cerradas (responsable, 2026-12-15) y pendiente de parada 1

| D | Decisión | Estado |
|---|---|---|
| D-1 | Sustituir la descarga simulada de Resultados por una exportación real de **HU, RF, CP y clústeres**; un archivo de trazabilidad aparte (y el `covered` derivado) queda fuera por ahora, porque las relaciones HU↔RF y RF↔CP ya viajan dentro de los JSON de HU/RF/CP (`requirement_ids`, `user_story_ids`, `requirements[]`); el documento original no es parte de este issue: ya está contemplado en d-12 (vista Documentos). | Cerrada (responsable) |
| D-2 | Banco contra la **Supabase actual** con generación efímera, flag explícito y limpieza verificada. Fallback solo si falla: Supabase local en Docker (Postgres + PostgREST); Postgres pelado no sirve para métricas HTTP. | Cerrada (responsable) |
| D-3 | Variantes del banco: V0 línea base, V1a, V1b y V2. **V3 (función/vista SQL) fuera**; solo si V1/V2 no convencen, el responsable decide aparte una evaluación de V3 con DDL experimental y `drop function` al terminar. Nada de schema.sql en el banco. | Cerrada (responsable) |
| D-4 | Flujo en dos pasos: el implementador ejecuta el banco, pega la tabla en §13 y hace push; el responsable hace pull; el agente revisa y el responsable elige variante. Recién con la decisión se actualiza este issue y el implementador hace pull e implementa. El implementador no implementa ni decide antes de la parada 1. | Cerrada (responsable) |
| D-5 | Variante ganadora del banco (V1a, V1b, V2 o «se queda V0 / solo resumen») y contrato final del PASO 2. | **Pendiente (parada 1; decide el responsable con la tabla)** |

## 6. Archivos que cambian

| # | Archivo | Paso | Cambio |
|---|---|---|---|
| 1 | `backend/scripts/bench_results_export.py` (nombre orientativo, O-1) | PASO 1 | **NUEVO**: banco reproducible con siembra efímera, salvaguardas, envoltura de conteo PostgREST y tabla de resultados |
| 2 | `backend/ai_service/repositories/supabase_results.py` | PASO 1 / 2 | Métodos candidatos de lectura en bloque (V1a/V1b/V2); al final solo queda el ganador |
| 3 | `backend/ai_service/repositories/results.py` | PASO 1 / 2 | Puerto del método de lectura en bloque ganador |
| 4 | `backend/ai_service/services/results.py` | PASO 1 / 2 | Método de servicio y mapeo de la variante ganadora |
| 5 | `backend/ai_service/schemas/results.py` | PASO 2 | Esquema de respuesta del endpoint ganador (p. ej. `TestCase` en lista o bundle) |
| 6 | `backend/ai_service/api/routes/results.py` | PASO 2 | Endpoint/parámetro de la variante ganadora |
| 7 | `backend/docs/openapi.yaml`, `backend/tests/test_results_api.py`, `backend/tests/test_contract.py` | PASO 2 | Contrato y tests de la variante ganadora |
| 8 | `frontend/src/features/history/services/historyService.ts` | PASO 2 | Descarga real con la API de resultados; retirar `delay`/`buildMockDownload` |
| 9 | `frontend/src/features/history/hooks/useDownloadExecutions.ts` | PASO 2 | Adaptar busy/errores/progreso al nuevo flujo |
| 10 | `frontend/src/features/history/pages/HistoryPage.tsx` | PASO 2 | Conectar el modal de exportación |
| 11 | `frontend/src/features/history/components/ConfirmDownloadDialog.tsx` | PASO 2 | Retirar o sustituir por el modal de artefactos |
| 12 | `frontend/src/features/history/mocks/downloadMocks.ts` | PASO 2 | Retirar el mock |
| 13 | `frontend/src/features/history/utils/resultsExport.ts` | PASO 2 | **NUEVO**: constructores puros de JSON (incluye `clusteres.json`)/manifiesto/ZIP |
| 14 | `frontend/src/features/history/components/ResultsDownloadDialog.tsx` | PASO 2 | **NUEVO**: modal con casillas HU/RF/CP/Clústeres, estados y errores |
| 15 | `frontend/src/features/history/types.ts` | PASO 2 | Ajustar `DownloadedFile`/tipos de exportación si hace falta |
| 16 | `frontend/src/features/traceability/services/traceabilityService.ts` o helper compartido | PASO 2 | Compartir `fetchAllPages` (O-7) para no duplicar el paginado 100/20 |
| 17 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | PASO 2 | Solo etiquetas/aria-labels de la acción («Descargar resultados», selección) |
| 18 | `frontend/docs/issues/issue_d-13_descarga_resultados_hu_rf_cp.md` | Ambas | Este issue: tabla §13 de la parada 1 y estado de implementación |

**No se toca**

- `backend/supabase/schema.sql` ni RPC, tablas, índices, DDL o migraciones; tampoco
  `persist_p1..p6` ni pipeline P1–P6.
- `backend/ai_service/api/routes/documents.py`, Storage, descarga del documento original
  (d-12) ni la vista Documentos.
- La vista de Trazabilidad (`frontend/src/features/traceability/**` salvo compartir
  `fetchAllPages` si se adopta O-7) ni su UI; la exportación del Historial de generaciones
  (`generationExport.ts`, `useGenerationDownload.ts`, `GenerationDownloadDialog.tsx`) salvo
  leer/exportar `documentSlug` o un helper de nombres.
- `shared/api/http.ts`, `saveBlob.ts`, `package.json`/`package-lock.json` (fflate ya existe),
  fixtures de `__fixtures__/`, `.env`, despliegues (Render/Vercel) y `backend/docs/prompts_fases`.
- Los issues d-05, d-07 y d-12 (ya en `main`) no se reabren.

## 7. Pruebas

### 7.1 PASO 1 — banco de evaluación (obligatorio antes de parada 1)

Comandos de referencia (el implementador ajusta nombres/rutas y lo anota en §13):

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/backend
venv/Scripts/python.exe scripts/bench_results_export.py \
  --allow-shared-project --variants v0,v1a,v1b,v2 --sizes S,M,L,batch10
```

Evidencia y checklist de la parada 1:
1. El script se niega a ejecutarse contra la Supabase compartida sin el flag; no imprime ni
   escribe credenciales.
2. Siembra correcta de S/M/L y del lote; todos los datos sembrados usan el prefijo
   `bench-export-…`; la ejecución completa las RPC sin LLM ni pipeline.
3. Al terminar (y también forzando un fallo a mitad) no quedan generaciones, documentos ni
   filas hijas del banco: consulta de conteo 0 pegada en §13.
4. Tabla comparativa con V0, V1a, V1b y V2 × S/M/L/lote: peticiones, llamadas PostgREST,
   bytes Supabase→backend, bytes backend→cliente, p50/p95 y correctitud vs V0. Si V2 no es
   viable, explicar el motivo (p. ej. relación compuesta ambigua en PostgREST).
5. La tabla se pega en §13 y el implementador **se detiene**. No se implementa PASO 2 sin
   D-5 cerrada en §5.6.

### 7.2 PASO 2 — pruebas de la implementación (tras decisión)

Backend (suite y contrato; sustituir por el filtro real del proyecto si difiere):

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/backend
venv/Scripts/python.exe -m pytest tests/test_results_api.py tests/test_contract.py
```

Frontend (no hay runner):

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual del frontend (con fixtures/backend local o la Supabase de pruebas; no
requiere Render):
1. En Resultados, una fila: Descargar abre el modal (o descarga directa si se decide igual
   que hoy) con las casillas HU/RF/CP/Clústeres marcadas y el nombre de la generación.
2. Con 2+ filas seleccionadas, Descargar actúa sobre la selección; el modal lista hasta 5
   nombres + «y N más…»; desmarcar todo deshabilita confirmar; marcar/desmarcar funciona.
3. Confirmar genera y guarda `resultados_<slug>_<id8>.zip` (o lote con su nombre); abrir el
   ZIP y comprobar: una carpeta por generación; `manifiesto.json`, `historias_usuario.json`,
   `requisitos_funcionales.json`, `casos_prueba.json`, `clusteres.json`; los conteos del
   manifiesto cuadran.
4. Comparar el contenido de los JSON con las respuestas de la API para la misma generación:
   HU con todos los campos, RF con todos, CP con precondiciones, test_data, pasos ordenados
   y vínculos RF-CP (estado/método/notas); clústeres con `requirements[]` (código,
   descripción, similitud) y `unassigned_requirement_ids` iguales a `/clusters`; campos
   ausentes como null/vacío, nunca inventados.
5. Generación sin resultados (en cola o sin etapas) o sin clustering: ZIP válido con listas
   vacías (clústeres `items: []`, `unassigned_requirement_ids: []`) y conteos 0.
6. Error simulado (red caída/ID inexistente): Alert dentro del diálogo, sin archivo parcial;
   el botón vuelve a habilitarse; Escape/Cancelar cierran si no está ocupado.
7. Doble clic en confirmar: una sola descarga en curso (botón deshabilitado/progress).
8. Textos y aria: la acción/diálogo dicen «resultados»/«generaciones» donde corresponde; sin
   referencias a «documentos» en este flujo; sin errores de consola.
9. Selección/acciones de la tabla siguen funcionando como antes (Ver resultados, Eliminar,
   fila marcada afecta a la selección); no quedó `ConfirmDownloadDialog` ni
   `downloadMocks.ts` (grep).
10. `npm run lint` y `npm run build` verdes; chunks anotados en §13 (fflate en chunk dinámico,
    chunk inicial sin crecimiento por la exportación).

### 7.3 Orden de trabajo, commits y handoff

1. **Rama:** implementar en rama nueva desde `main` (el .md vive en `main` al fusionar
   `analisis/descarga-resultados`). Sin .md pendiente de commitear: el primer commit es solo
   de implementación.
2. **PASO 1 en commit propio:** script de banco + métodos candidatos experimentales + §13
   con la tabla de resultados de la parada 1. Push para que el responsable haga pull.
   Prohibido avanzar al PASO 2 antes de la decisión.
3. **Decisión D-5 (responsable, en sesión aparte con la tabla en mano):** se registra en
   §5.6 y, si aplica, se ajusta §5.5 con el contrato final; el agente/responsable hace el
   commit de documentación y push. El implementador hace pull.
4. **PASO 2 en commits separados:** un commit de backend (endpoint, esquema, openapi, tests)
   y otro de frontend (exportación, modal, retiro del mock), cada uno compilando/probado.
   Retirar los candidatos perdedores (sin código muerto). Actualizar este issue en sitio
   (cabecera 🟡, checklist, §13 con evidencia real) y push.
5. El responsable hace pull, revisa y cierra (✅); el implementador no cierra su propio
   issue. Si la decisión es «se queda V0 / solo resumen», se registra y se cierra sin
   implementación, o se abre el alcance reducido que decida el responsable.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — Nombre y ubicación del banco.** Recomendado:
  `backend/scripts/bench_results_export.py` con flags `--allow-shared-project`,
  `--variants`, `--sizes`; alternativa: script en `backend/tests/` marcado `integration` y
  fuera de la suite por defecto. Lo importante es que sea reproducible y no corra por
  accidente.
- **O-2 — Forma del contrato ganador (V1a vs V1b).** Se decide con la tabla; si el empate
  técnico es claro, V1a reutiliza `/test-cases` y sus esquemas con menos superficie de
  contrato nuevo; V1b incluye también los clústeres en el bundle, ahorra 3 peticiones al
  cliente y da una respuesta única. Anotar en §13.
- **O-3 — Nombres de claves en los JSON exportados.** Recomendado: conservar los nombres de
  campos de la API (snake_case, como en `schemas/results.py`) en los cuatro archivos de
  artefactos; el manifiesto sigue las claves camelCase de los manifiestos de
  `generationExport.ts` o se unifica a snake_case si el implementador lo justifica. Documentar
  el formato exacto en §13.
- **O-4 — Nombres del ZIP/carpetas y slug.** Recomendado reutilizar `documentSlug` y el
  patrón de `generationExport.ts:65-86,110-147`: `resultados_<slug>_<id8>.zip` o
  `resultados_<n>_<YYYYMMDD-HHmm>.zip`, carpeta `<slug>_<id8>/`. Si se extrae el helper a
  `shared/`, verificar que el ZIP del Historial de generaciones no cambie.
- **O-5 — Fallo parcial en un lote.** Recomendado: si falla cualquier generación, no guardar
  archivo y mostrar error (coherente con d-05: si falla una, no se descarga nada); alternativa:
  guardar ZIP con las que sí llegaron avisando cuáles fallaron. Si no se decide, aplicar la
  recomendación.
- **O-6 — Política de descarga (1 fila, busy/cooldown).** Recomendado: mantener el patrón de
  Resultados (1 fila ejecuta directo si se decide; 2+ confirman) y sustituir el retardo fijo
  de 600 ms por el estado real de preparación + la guarda de doble clic; si se quiere conservar
  un cooldown, reutilizar `DOWNLOAD_COOLDOWN_MS` solo si sigue teniendo sentido. Anotar en §13.
- **O-7 — Dónde vive `fetchAllPages`.** Recomendado extraerlo a un helper compartido (p. ej.
  `shared/api/pagination.ts` o similar) y que tanto trazabilidad como history lo importen;
  alternativa: exportarlo desde `traceabilityService.ts` (crea dependencia history→traceability).
  No duplicar la regla `PAGE_LIMIT=100`/`MAX_PAGES=20` sin necesidad.

## 9. Riesgos

- **Tocar la Supabase actual:** es el riesgo principal del banco. Mitigación: flag explícito,
  prefijo `bench-export-…`, solo filas propias, `_force_cleanup` (`conftest_integration.py:127-145`)
  y verificación de conteo 0; probar primero el camino de limpieza forzando un fallo. Si el
  script se corta, dejar instrucción de limpieza por prefijo. No ejecutar DDL nunca.
- **Métricas engañosas:** la latencia en la nube/free es ruidosa; priorizar llamadas
  PostgREST y bytes (deterministas) y reportar p50/p95 como secundario; warm-up y mismo
  método para todas. No medir en Render ni comparar entornos distintos.
- **V2 puede no ser viable:** las FK compuestas y la ambigüedad de relaciones en PostgREST
  pueden impedir el embedded select. Es un resultado válido del banco: documentarlo y seguir
  con V1a/V1b; no forzar cambios de esquema para hacerlo funcionar.
- **Fallback Docker no trivial:** `schema.sql` incluye grants a roles de Supabase y
  `storage.buckets` (`schema.sql:640-659`); un Postgres pelado fallaría. Solo usar si la
  Supabase actual falla, con Postgres + PostgREST (o Supabase local) y sin mezclar la tabla
  con mediciones de la nube.
- **Tamaño L en Supabase free:** la siembra sintética de cientos de filas debe caber en
  cuota y tiempo; si tarda, reducir L y documentarlo; nunca dejar filas huérfanas.
- **Contrato desactualizado:** cualquier endpoint/campo nuevo rompe `tests/test_contract.py`
  si no se actualiza `docs/openapi.yaml` en el mismo commit.
- **Paginación del frontend:** el límite de 20 páginas × 100 (2,000 elementos) existe en
  trazabilidad; si una generación lo supera, el export debe fallar con mensaje visible, no
  producir un archivo a medias. Decisión de UI para ese error en §7.2.
- **Doble descarga y memoria:** el ZIP se arma en memoria del navegador; para lotes grandes
  puede pesar. Guarda contra doble clic, procesar generaciones con concurrencia limitada
  (≤2) y abortar limpiamente; no bloquear el hilo en exceso (fflate es rápido para estos
  tamaños).
- **Carrera con borrado:** una generación seleccionada puede borrarse mientras se exporta
  (404/409); mostrar mensaje legible y no guardar archivo parcial (O-5).
- **Referencias cruzadas obsoletas:** el comentario de `generationExport.ts:1-5` y el de
  `historyService.ts:1-5` quedarán desactualizados al cerrar; este issue solo obliga a
  actualizar el de `historyService.ts`; el de `generationExport.ts` puede anotarse como
  hallazgo menor si no se toca ese archivo.

## 10. Criterios de cierre

- [ ] PASO 1: banco ejecutado contra la Supabase actual (o fallback declarado en §13), con
      salvaguardas y limpieza verificada (conteo 0).
- [ ] PASO 1: tabla comparativa V0/V1a/V1b/V2 × S/M/L/lote pegada en §13, con correctitud y
      motivo documentado si V2 no es viable.
- [ ] Parada 1 cumplida: sin endpoint definitivo ni frontend antes de la decisión.
- [ ] D-5 cerrada en §5.6 por el responsable con la tabla en mano; §5.5 actualizada con el
      contrato final si aplica.
- [ ] PASO 2 backend: endpoint/parámetro ganador implementado según §6; `openapi.yaml` y
      `test_contract.py` actualizados; suite `test_results_api.py` + `test_contract.py` verde
      con output real en §13.
- [ ] PASO 2 frontend: modal, ZIP cliente con JSON de HU/RF/CP/clústeres por generación y
      manifiesto, estados de error/ocupado, retiro del mock y del diálogo viejo; checklist
      §7.2 corrido.
- [ ] `npm run lint` y `npm run build` verdes; chunks anotados en §13 (sin crecimiento del
      inicial por fflate).
- [ ] Diff acotado a §6; «No se toca» intacto (`git show --stat`); sin restos de candidatos
      perdedores ni del mock.
- [ ] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado,
      «Estado de implementación» con evidencia real, commit/rama empujados.
- [ ] Revisión y cierre ✅ por el responsable; nadie cierra su propio issue.

## 11. Referencias

| Tema | Referencias verificadas sobre `main` al 2026-12-15 (base original `aafa4d1`) |
|---|---|
| Descarga simulada actual | `HistoryPage.tsx:40-79,124,181-187` · `ConfirmDownloadDialog.tsx:72,81-84` · `ExecutionHistoryTableCard.tsx:391-394,458-475,510-537` · `useDownloadExecutions.ts:24-54` · `historyService.ts:1-5,12-24,33-45` · `downloadMocks.ts:9-28` |
| Descarga real del Historial (contraste) | `useGenerationDownload.ts:22-49` · `generationExport.ts:1-5,65-86,110-147` · ZIP con fflate (`generationExport.ts:141-147`) |
| API resultados F12-01 | `backend/ai_service/api/routes/results.py:34-125` · `schemas/results.py:22-34,42-47,56-73,86-96,109-116,146-155` · `services/results.py:33-35,53-58,60-77,79-108` |
| Consultas por endpoint | `supabase_results.py:3-6,61-70,77-106,109-134,137-179,182-229,231-278,281-341` · `supabase_generations.py:99-104` |
| Esquema y persistencia (no se toca) | `backend/supabase/schema.sql:158-170,175-185,190-203,298-313,580-638,640-659` |
| Vista de trazabilidad (cómo carga) | `traceabilityService.ts:19-23,26-43,50-64,66-75` · `TraceabilityExplorer.tsx:98-113,214-223` |
| Fixture de conteos | `frontend/src/features/generation/__fixtures__/generation-completed-clustering.json:366-369` |
| Integración Supabase / siembra | `backend/tests/conftest_integration.py:33-70,83-101,104-120,127-145` · `backend/tests/integration/test_generation_lifecycle.py:32-44` |
| Pruebas y contrato | `frontend/package.json:6-11` · `backend/tests/test_contract.py:1,17` · `backend/tests/test_results_api.py:1` · suite pytest backend |
| Antecedentes | `d-05:155-158,738-740` · `d-07:446` · `d-12:1-3` · `Fase 12/fase12.md:50` · GitHub #27 (OPEN) |
| Infra | `backend/README.md:446` (Render free: 512 MB; CPU 0.1 del plan free) · `.env.example:2-3` (nombres de variables) |

## 12. Pendientes para la serie (d-14+; NO en este issue)

- Un archivo de trazabilidad derivado aparte (lista compacta / `covered` por RF) si se pide
  después; las relaciones RF-HU-CP ya se exportan dentro de los JSON de HU, RF y CP
  (`requirement_ids`, `user_story_ids`, `requirements[]`), y los clústeres ya entran en
  `clusteres.json` (D-1).
- Evaluación de V3 (función/vista SQL de solo lectura) solo si la parada 1 no da una
  variante satisfactoria; iría en issue aparte con DDL manual en Supabase, rollback y
  pruebas.
- Descarga del documento original: fuera de este issue y **ya implementada** en `main` por
  d-12/d-12-v2 (vista Documentos + `GET /documents/{id}/download`); no es un pendiente nuevo.
- Optimizar `/traceability` si se pagina (hoy relee todas las tablas por página,
  `supabase_results.py:281-341`); no bloquea este issue.
- Unificar del todo la descarga de Resultados con el ZIP del Historial de generaciones si se
  quiere un único formato de exportación; hoy son flujos distintos.
- Runner de pruebas del frontend si se decide; ajeno a este issue.

## 13. Estado de implementación

<!-- Lo llena quien implementa. PASO 1: pegar aquí la tabla real del banco y el comando
ejecutado, y frenar (no marcar PASO 2). Tras D-5, completar el PASO 2 con evidencia real
(pytest, lint/build, checklist §7.2). Sin implementar: 🔲 redactado el 2026-12-15. -->

**Estado:** 🔲 pendiente PASO 1 (banco de evaluación). Sin implementación.

### 13.1 Contraste de §2 con el árbol vivo

<!-- Anotar aquí cualquier diferencia encontrada antes de tocar código. -->

### 13.2 PASO 1 — tabla del banco (pendiente)

<!-- Columnas mínimas: Variante | Tamaño | Peticiones | Llamadas PostgREST | Bytes Supabase→backend |
Bytes backend→cliente | p50/p95 ms | Correctitud vs V0 | Notas. Pegar también el comando y la
verificación de limpieza (conteo 0). -->

### 13.3 Decisión D-5 (responsable, tras la parada 1)

<!-- Variante elegida y fecha; actualizar §5.6 y §5.5 si aplica. -->
