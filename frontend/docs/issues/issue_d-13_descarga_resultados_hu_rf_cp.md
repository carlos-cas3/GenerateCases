# Issue d-13 — Descarga de HU, RF, CP y clústeres en Resultados: función SQL de lectura (RPC) y exportación en cliente

> **Estado:** ✅ cerrado (2026-12-29): confirmado por el responsable en chat («ya está comprobado que sí funcionan correctamente»); PASO 1 y PASO 2 mergeados en `main` con la PR #201 (`6e40e64`, 2026-12-29); evidencia en §13.2 y §13.4, cierre en §13.5.
> **Rama:** el `.md` y la implementación viven en `main`: la PR #180 (`docs/d-13-funcion-sql`) trajo la revisión de la ficha y la PR #201 (`6e40e64`, 2026-12-29) el PASO 1 y el PASO 2 (backend `results-bundle` con sesión HTTP/1.1; frontend con modal, pool de 4 y ZIP). La rama de este cierre (`docs/cierre-d-13-d-24-a-d-29`) solo actualiza la documentación.
> **Numeración:** d-13. NO consume d-11 (reservado en d-10 §12 para limpieza de componentes
> huérfanos) ni d-12/d-12-v2 (vista Documentos, ya implementada en `main`). Comprobado el
> 2026-12-15 en todas las ramas remotas (`git ls-tree --name-only origin/<rama>
> frontend/docs/issues/`): no existe d-13 ni otro issue de descarga de resultados. Relacionado
> en GitHub: **#27** (OPEN, «Backend - Descagar multiples historial de ejecuciones zip»); este
> issue concreta la exportación real de Resultados y la PR de implementación podrá cerrarlo
> con `Closes #27` si el responsable confirma que cubre el pedido.
> **Prioridad:** media-alta · **Depende de:** F12-01 ✅ (6 GET de resultados,
> `Fase 12/fase12.md:50`). No depende de d-12 (descarga del documento original) ni de F9-05.
> **Tipo:** backend (función SQL de lectura en `schema.sql` + endpoint y contrato) + frontend
> (exportación cliente con pool acotado, ZIP + modal).
> **Nota de uso:** §2 se recotejó contra `main` `a89652f` el 2026-12-27 (backend de resultados
> y `schema.sql` sin cambios desde el 15-dic; refs de frontend actualizadas tras d-15, d-16 y
> d-20). Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no coincide,
> lo anota en §13 y lo consulta, no lo corrige en silencio. Este issue tiene DOS PASOS con
> parada obligatoria: **PASO 1** es el banco de evaluación (§5.1–§5.4, §7.1); al terminar se
> pega la tabla en §13 y se **frena**, sin implementar el endpoint definitivo ni el frontend.
> **PASO 2** solo se ejecuta tras la confirmación del responsable registrada en §5.6 (D-5). Sin
> sistema de fases (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta
> cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Hoy el botón **Descargar** de Resultados (`/results`) descarga un `.txt` simulado con
metadatos de la generación, no las historias de usuario (HU), los requisitos funcionales
(RF), los casos de prueba (CP) ni los clústeres. El objetivo es una exportación real en un
ZIP armado en el navegador con HU, RF, CP (completos: pasos, precondiciones y vínculos) y
clústeres de las generaciones seleccionadas, en formato JSON legible y fiel a los datos de
la API.

La API de resultados (F12-01) ya expone las HU, los RF, las listas de CP, el detalle de un
CP y los clústeres, pero hoy los CP completos (con pasos, precondiciones y vínculos RF-CP)
solo se pueden obtener uno por uno con `GET /generations/{id}/test-cases/{test_case_id}`.
Exportar una generación con 34 CP cuesta hoy 38 peticiones y ~185 consultas PostgREST por el
patrón N+1 (§2.4); un lote de 10 generaciones, ~380 peticiones y ~1,850 consultas. El cuello
de botella es el número de viajes SPA→Render→Supabase, no los joins ni el diseño de tablas:
el esquema ya está normalizado e indexado.

La solución elegida (D-3 revisada, 2026-12-27) es una **función SQL de lectura** en Supabase
expuesta por RPC: `public.export_generation_results(p_generation_id uuid) returns jsonb`,
que arma con `json_build_object`/`json_agg` el paquete completo (HU, RF, CP con pasos y
vínculos, clústeres) en una sola llamada. El backend la invoca con `client.rpc(...)` —patrón
que ya usan las RPC de persistencia— y la expone como un endpoint bundle; el navegador pide
**1 petición por generación** y, en lotes, usa un pool acotado de peticiones en vuelo (D-6).
El trabajo se divide en dos pasos:
1. **PASO 1 — banco de evaluación (solo backend):** medir V0 (N+1 actual) frente a V3 (función
   SQL) sobre una generación efímera sembrada en la Supabase actual con limpieza garantizada.
   El implementador entrega la tabla y se detiene (**parada 1**).
2. **PASO 2 — implementación (tras confirmación D-5):** endpoint `results-bundle` sobre la
   función, contrato/openapi/tests y la exportación en Resultados (modal de artefactos, ZIP
   cliente con JSON por generación y manifiesto, retiro del mock y del diálogo actual).

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` el 2026-12-27 (base `a89652f`): el backend de resultados
y `schema.sql` no cambiaron desde el 2026-12-15; las líneas del frontend de `history/` y
`generationExport.ts` se actualizaron tras d-15, d-16 y d-20. Si otro issue mueve esos
archivos antes de implementar, cambian los números de línea, no los archivos.

### 2.1 El botón Descargar de Resultados es un mock

- La vista Resultados (`/results`) tiene H1 «Resultados» (`HistoryPage.tsx:154`). La tabla
  muestra conteos de HU, RF y CP (`ExecutionHistoryTableCard.tsx:120-141`) y un icono
  Descargar por fila (`ExecutionHistoryTableCard.tsx:199-225`) que actúa sobre la fila o la
  selección (`getActionTargets`, `shared/utils/selection.ts:20-24`).
- Con una sola fila se descarga directo; con 2 o más se abre `ConfirmDownloadDialog`, cuyo
  título es «Descargar documentos» y cuyo texto dice «Se van a descargar N documentos»
  (`ConfirmDownloadDialog.tsx:72,81-84`; `HistoryPage.tsx:67-79,212-216`).
- `useDownloadExecutions` (`useDownloadExecutions.ts:15-50,32-35`) llama a
  `historyService.downloadExecutions` (`historyService.ts:53-65`): espera 600 ms
  (`historyService.ts:15,58`), vuelve a pedir `GET /generations?limit=100`
  (`historyService.ts:13-14,24-30`), filtra por ids y arma el archivo con `buildMockDownload`.
- `buildMockDownload` (`downloadMocks.ts:9-16,18-28`) genera un `.txt` con la cabecera
  «# Archivo simulado (el backend real devolverá el documento)» y, por generación, cinco
  líneas de metadatos (documento, id, estado, clustering, conteos HU/RF/CP). Con una
  generación el nombre es `<documento>_resultado.txt`; con varias,
  `generaciones_N_documentos.txt`.
- No hay endpoint de exportación en el backend (`backend/ai_service/api/routes/results.py:34-125`
  solo tiene los 6 GET de lectura). La descarga del documento original es otro flujo, ya
  resuelto en `main` por d-12/d-12-v2 (vista Documentos y `GET /documents/{id}/download`); no
  se toca aquí.
- El comentario de `historyService.ts:1-5` declara que la descarga sigue simulada; es
  correcto y es lo que este issue viene a cambiar tras el PASO 1.

### 2.2 El otro Descargar (Historial de generaciones) no sirve para esto

- En `/generations`, el botón Descargar sí arma un ZIP real en el cliente, pero solo con
  configuración y datos por etapa (`manifest.json`, `configuracion.json`, `p1.json`…`p6.json`):
  `useGenerationDownload.ts:28-38`, `generationExport.ts:150-155`.
- `generationExport.ts:1-5` afirma que «las listas de HU, RF, clústeres y casos no tienen
  endpoint». Era cierto al redactar d-05/d-07, pero ya no: F12-01 está implementado en
  `main` (`backend/ai_service/api/routes/results.py:34-125`; `Fase 12/fase12.md:50`).
- d-05 dejó fuera la descarga real de Resultados y #27 (ver `d-05:155-158`); §12 de d-05
  (`d-05:738-740`) y §12 de d-07 (`d-07:446`) la dejaron como pendiente. GitHub #27 sigue
  abierto.

### 2.3 API de lectura de resultados (F12-01) y cómo la usa la vista de Trazabilidad

- Seis GET en `backend/ai_service/api/routes/results.py:34-125`:
  `/{id}/user-stories`, `/requirements`, `/clusters`, `/test-cases`,
  `/test-cases/{test_case_id}` y `/traceability`. Esquemas en `schemas/results.py:22-155`.
- Las HU traen todos sus campos, incluidos `classification`, `clarification_items`,
  `position` y `requirement_ids` (`schemas/results.py:22-36`). Los RF traen `code`,
  `description`, `source_text` y `user_story_ids` (`schemas/results.py:42-49`).
- Los CP tienen dos formas: `TestCaseSummary` (lista: id, code, title, objective,
  expected_result, steps_count, requirement_ids, created_at; `schemas/results.py:86-97`) y
  `TestCase` (detalle: añade preconditions, test_data, steps[] y requirements[] con
  relation_status/validation_method/validation_notes; `schemas/results.py:109-116`).
- Los clústeres salen de `GET /generations/{id}/clusters` (sin paginación): `items[]` con
  `id`, `name`, `description`, `cluster_label` y `requirements[]` (`requirement_id`, `code`,
  `description`, `similarity_to_centroid`) + `unassigned_requirement_ids`
  (`schemas/results.py:56-75`).
- La vista de trazabilidad no pide todos los CP completos: al abrir carga 5 lecturas en
  paralelo con `traceabilityService.getBundle` (`traceabilityService.ts:50-64`) usando
  `fetchAllPages` con `PAGE_LIMIT=100` y `MAX_PAGES=20` (`traceabilityService.ts:19-43`); el
  grafo se dibuja con resúmenes. El detalle de un CP se pide solo al abrir su drawer
  (`traceabilityService.getTestCase`, `traceabilityService.ts:66-75`;
  `TraceabilityExplorer.tsx:98-113,214-223`) y se cachea por CP en memoria.

### 2.4 Costo real de leer todo (consultas a Supabase)

Las cifras de esta sección son una **estimación leída del código** (contraste de consultas
por petición), no una medición ejecutada; el PASO 1 las convierte en tabla real.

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
  generación; en V3 (función SQL) los joins ocurren dentro de Postgres y todo el paquete se
  obtiene con **1 llamada RPC**.

### 2.5 Por qué ahora sí se toca schema.sql (D-3 revisada, 2026-12-27)

- El modelo de datos no es el problema: `user_stories`, `functional_requirements`,
  `user_story_requirements`, `clusters`, `cluster_requirements`, `unassigned_requirements`,
  `test_cases`, `test_steps` y `requirement_test_cases` ya están normalizados e indexados por
  `generation_id` y por `test_case_id` (`schema.sql:65-204,298-313`). No se desnormaliza, no
  se agregan tablas ni índices.
- Lo que faltaba era una lectura en bloque. La regla anterior (no tocar `schema.sql`) dejaba
  solo lecturas hechas a mano desde el backend (V1a/V1b/V2); el responsable autorizó tocar
  el esquema para añadir **una función SQL de solo lectura** (V3), que concentra los joins
  dentro de Postgres y elimina el N+1 y los viajes PostgREST intermedios.
- El cambio es aditivo e idempotente: `create or replace function
  public.export_generation_results(p_generation_id uuid) returns jsonb`, con
  `set search_path = public` y `revoke execute ... from public, anon, authenticated` +
  `grant execute ... to service_role`, igual que las RPC existentes (`schema.sql:400-425`,
  `:640-651`). Sin DDL destructivo, sin tocar las RPC `persist_*` ni `create_generation` /
  `delete_generation_if_final`, sin RLS nueva ni tablas. `schema.sql` debe reflejar el
  esquema desplegado (`backend/README.md:522`); rollback: `drop function
  public.export_generation_results(uuid)`.

### 2.6 Pruebas y verificación disponibles

- Frontend: vitest (`frontend/package.json:8-9,11,13-14`: `npm run lint`, `npm run build`,
  `npm run perf:check`, `npm run test`, `npm run test:coverage`). Ya hay tests del flujo
  simulado (`historyService.test.ts`, `useDownloadExecutions.test.ts`,
  `ConfirmDownloadDialog.test.tsx`); el flujo nuevo debe traer los suyos (pool, exportación,
  hook, modal).
- Backend: pytest y `tests/test_contract.py` valida las respuestas contra
  `backend/docs/openapi.yaml` (`test_contract.py:1,17`). Cualquier cambio de contrato exige
  actualizar el YAML en el mismo issue.
- Ya existe infraestructura de integración contra Supabase real: gating por variables
  (`conftest_integration.py:33-70`), documento efímero sin objeto en Storage
  (`conftest_integration.py:83-101`), `GenerationTracker` (`conftest_integration.py:104-120`)
  y limpieza forzada `_force_cleanup` (`conftest_integration.py:127-145`). Los tests de
  integración tienen helpers de siembra: `_complete` y `_persist_all`
  (`tests/integration/test_generation_lifecycle.py:32-44`). El banco reutiliza el mismo
  patrón.
- El `.env` local del backend (en la máquina del responsable) ya tiene `SUPABASE_URL` y
  `SUPABASE_SERVICE_ROLE_KEY` (solo nombres; nunca se imprimen ni se commitean); el
  implementador solo lo tiene si comparte ese entorno (ver §5.3, «Quién aplica la función»).
  Render free tiene 512 MB (`backend/README.md:456`), CPU limitada (0.1) y se duerme por
  inactividad: el banco se corre en local contra Supabase, no en Render.

## 3. Objetivos medibles

**PASO 1 — banco (parada 1)**
1. Existe un script backend reproducible que, con un flag explícito, usa la Supabase actual:
   crea un documento y generaciones efímeras con prefijo identificable (`bench-export-…`),
   las siembra con las RPC reales sin LLM ni pipeline, y las borra en un `finally`
   (`_force_cleanup` + borrado del documento), verificando al final que no quedan filas. No
   modifica filas existentes ni ejecuta DDL; la única DDL (la función V3 de `schema.sql`) se
   aplica aparte, una vez, antes de medir.
2. El script mide V0 y V3 sobre el mismo corpus sembrado (S, M, L y lote de 10) y produce una
   tabla con: peticiones SPA→backend, llamadas PostgREST, bytes leídos de Supabase, bytes
   devueltos al cliente, tiempo del backend (p50/p95 de 15 repeticiones tras warm-up),
   correctitud frente a V0 y notas. V3 debe salir con 1 petición y 1 llamada PostgREST.
3. La correctitud va primero: V3 devuelve exactamente los mismos datos y en el mismo orden
   que V0 (mismos campos, nulos preservados, pasos por `step_number`, vínculos ordenados por
   `requirement_code`). Si difiere, queda documentado en §13 y el implementador se detiene.
4. La tabla real y el comando ejecutado se pegan en §13 del issue; el implementador se
   detiene ahí. No se implementa endpoint ni frontend antes de la decisión D-5.

**PASO 2 — implementación (tras decisión D-5)**
5. Backend: función `public.export_generation_results(uuid) returns jsonb` en `schema.sql`
   (aplicada en la Supabase del proyecto), método RPC en `supabase_results.py` y endpoint
   `GET /api/v1/generations/{generation_id}/results-bundle` (O-2) con contrato actualizado
   en `docs/openapi.yaml`, tests nuevos en `tests/test_results_api.py` y
   `tests/test_contract.py` en verde. Sin cambios en tablas, índices, RLS ni en la
   persistencia.
6. Frontend: en Resultados, Descargar (fila o selección) abre un modal de exportación con
   casillas HU, RF, CP y Clústeres (marcadas por defecto) y el resumen de generaciones
   destino; confirmar arma un ZIP en el navegador (fflate dinámico) con una carpeta por
   generación y los JSON de artefactos + manifiesto. Pide **1 petición por generación** con un
   pool de 4 en vuelo (ventana deslizante, D-6), preserva el orden de selección y muestra
   progreso por generación.
7. Los JSON contienen los datos completos: HU con todos sus campos, RF con todos los suyos,
   CP completos con precondiciones, test_data, expected_result, pasos ordenados y vínculos
   RF-CP con su estado/validación, y clústeres con sus RF miembros (código, descripción,
   similitud) y los RF sin asignar. Nada se inventa: una generación sin resultados (o sin
   clustering) exporta listas vacías y conteos 0 en el manifiesto.
8. `downloadMocks.ts` y `ConfirmDownloadDialog` se retiran; las etiquetas visibles y
   aria-labels dejan de decir «documentos» cuando son «resultados/generaciones»; no quedan
   imports muertos ni referencias al mock.
9. `npm run lint`, `npm run test` y `npm run build` verdes; `npm run perf:check` sin romper
   el presupuesto; la librería ZIP sigue en su chunk dinámico (el inicial no crece); checklist
   manual §7.2 completo; sin errores de consola.

## 4. Alcance

**Dentro**

- PASO 1: script de banco backend (`backend/scripts/…`, ver O-1), siembra/limpieza efímera
  (con clústeres y RF sin asignar), envoltura de conteo de llamadas PostgREST, la función SQL
  V3 en `schema.sql` (aplicada a la Supabase del proyecto) y el método RPC que la llama.
- PASO 2 backend: función/grants en `schema.sql` (si su ajuste queda para este paso), puerto
  `repositories/results.py`, adaptador `supabase_results.py`, `services/results.py`,
  `schemas/results.py`, `api/routes/results.py`, `docs/openapi.yaml` y tests
  (`tests/test_results_api.py`, `tests/test_contract.py`).
- PASO 2 frontend: `features/history/services/historyService.ts`,
  `hooks/useDownloadExecutions.ts`, `pages/HistoryPage.tsx`,
  `components/ConfirmDownloadDialog.tsx` (retiro), `mocks/downloadMocks.ts` (retiro),
  `types.ts`, `components/ExecutionHistoryTableCard.tsx` (solo textos de la acción) y piezas
  nuevas: `utils/exportPool.ts` (pool de concurrencia), `utils/resultsExport.ts`
  (JSON/manifiesto/ZIP), `components/ResultsDownloadDialog.tsx` (modal con casillas,
  progreso y errores) y sus tests.
- Este issue (documentación y actualización en sitio).

**Fuera (NO hacerlo aquí)**

- Tablas, índices, RLS, vistas materializadas, desnormalización, migraciones destructivas ni
  cambios en las RPC `persist_*`/`create_generation`/`delete_generation_if_final`. La única
  DDL permitida es la función de lectura V3 y sus grants en `schema.sql`.
- Un snapshot o precálculo persistido de la exportación (read model en tabla/Storage) y la
  RPC por lotes con `uuid[]`: van a §12 si se piden después.
- Pipeline P1–P6, documentos/Storage, descarga del documento original (d-12), vista
  Documentos.
- Un archivo de trazabilidad derivado aparte (el `covered` por RF y la lista compacta de
  `/traceability`): las relaciones HU↔RF y RF↔CP ya viajan dentro de los JSON de HU, RF y CP
  (`requirement_ids`, `user_story_ids`, `requirements[]`), así que la trazabilidad no se
  pierde al exportar. Queda para §12. No cambiar la vista de Trazabilidad, la descarga del
  Historial de generaciones (d-05/d-07) ni su ZIP.
- Render, Vercel, variables de entorno, deployment, auth, fixtures existentes.
- Correr el banco en Render o someter la Supabase real a carga: solo lecturas y siembra
  efímera acotada.

## 5. Diseño

### 5.1 Variantes a medir

Todas usan las mismas tablas y el mismo `ResultsService`/adaptador; las diferencias son de
lectura y forma de respuesta. La línea base V0 no se implementa: se mide con los endpoints
actuales/llamadas del servicio tal como están. **V3 es la elegida (D-3 revisada); V1a, V1b y
V2 quedan descartadas.**

| Variante | Mecanismo | Peticiones SPA→backend (est.) | Llamadas PostgREST (est., gen. S) | Toca schema.sql |
|---|---|---|---|---|
| **V0** línea base | Listas HU, RF, CP resumen y clústeres + 1 GET `/test-cases/{id}` por CP (N+1) | 38 | ~185 | No |
| **V3** función SQL (elegida) | `public.export_generation_results(p_generation_id uuid) returns jsonb`: arma HU + RF + CP completos + clústeres con `json_build_object`/`json_agg`; el adaptador la invoca con `client.rpc(...)` | 1 | 1 | Sí: función + grants |

Notas de diseño de V3:
- **Forma de la función:** sigue el patrón de las RPC existentes (`persist_p1_user_stories`
  en `schema.sql:400-425`; grants en `:640-651`): `create or replace function public.…`,
  `set search_path = public`, `revoke execute … from public, anon, authenticated` y
  `grant execute … to service_role`. Es de solo lectura (solo SELECTs), `stable` si el
  implementador lo considera; sin tocar tablas ni RLS.
- **Salida:** un objeto JSON con las claves `user_stories`, `requirements`, `test_cases` y
  `clusters` (esta última `{ items[], unassigned_requirement_ids[] }`), con los mismos campos
  y formas que los esquemas actuales (`schemas/results.py:22-36,42-49,56-75,109-116`). Si el
  `generation_id` no existe la función devuelve `null` y el servicio responde 404
  `NOT_FOUND` igual que el `GET /generations/{id}`; una generación existente sin artefactos
  devuelve las cuatro claves con listas vacías. El nombre del esquema de respuesta y de la
  ruta los fija O-2.
- **Orden canónico:** HU por `position` con nulos al final, luego `code` e `id` (como
  `supabase_results.py:80-86`); RF por `code` e `id`; CP por `code` e `id`; pasos por
  `step_number`; vínculos por `requirement_code`; clústeres por `cluster_label`/`name`/`id`
  (como `supabase_results.py:137-143`), sus RF por `code` y `unassigned_requirement_ids`
  tal como los devuelve la API. Los nulos y listas vacías se preservan; nada se inventa.
- **Lectura:** los joins viven en la función (mismas tablas e índices por `generation_id`);
  el backend hace **1 llamada PostgREST** por generación y no pagina en Python (`limit`/
  `offset` no aplican: el paquete completo viaja en un JSON). Si una generación tuviera más
  de los 2,000 elementos que antes topaban `MAX_PAGES=20`, igual se exporta entera.
- **Plan B documentado:** si el banco mostrara que V3 no es viable (p. ej. la función no
  puede replicar fielmente el orden o el costo no mejora), el implementador lo documenta en
  §13, pega la tabla igual y se detiene en la parada 1; el responsable decidirá entonces el
  fallback (bundle V1b o snapshot de §12) y actualizará este issue. No se implementa el plan
  B por iniciativa propia.
- El ZIP se arma siempre en el navegador en PASO 2; que el servidor comprima o genere el
  ZIP queda fuera de esta comparación (la CPU de compresión es del cliente, gratis).

### 5.2 Métricas, corpus y regla de comparación

- **Correctitud primero:** para cada tamaño, serializar la salida de V0 y de V3 de forma
  canónica (mismo orden, mismas claves) y compararlas; cualquier diferencia de campo, null,
  orden o conteo invalida la V3 para la comparación de costo y se para en la parada 1.
- **Métricas por variante y tamaño:**
  - peticiones SPA→backend por exportación (estructural: 1 por endpoint llamado);
  - llamadas PostgREST por exportación (contadas con un envoltorio alrededor del cliente
    Supabase que registre cada `execute()`; no se instrumenta código de producción con
    contadores permanentes);
  - bytes leídos de Supabase: suma de bytes UTF-8 de las respuestas JSON de esas llamadas
    (mismo método para V0 y V3);
  - bytes devueltos al cliente por la respuesta del endpoint (JSON sin comprimir);
  - tiempo del backend: llamada al servicio/repositorio real con dependencias reales;
    2 llamadas de warm-up, luego 15 repeticiones; reportar mediana y p95 (la latencia en el
    plan free es ruidosa; las llamadas y bytes son la evidencia determinista principal).
- **Corpus reproducible (sembrado con las RPC, sin LLM):**
  - **S:** 28 HU, 41 RF, 34 CP con pasos (2–4 por CP), vínculos RF-CP y 5 clústeres con al
    menos 1 RF sin asignar (como el fixture
    `generation-completed-clustering.json:366-369`); 1 página por lista.
  - **M:** ~120 HU, ~180 RF, ~150 CP y ~15 clústeres (cruza el límite de 100 por lista).
  - **L:** ~300 HU, ~500 RF, ~350 CP y ~30 clústeres (volumen alto; si el tiempo de siembra
    es excesivo, el implementador puede reducirlo y lo anota en §13).
  - **Lote:** 10 generaciones de tamaño S, para confirmar que el costo por generación se
    mantiene y ver el efecto de las peticiones repetidas.
  - Códigos únicos por generación (`HU-001…`, `RF-001…`, `CP-001…`), vínculos y estados de
    relación variados (pending/validated/rejected), clústeres con nombre/label y algún campo
    nulo para probar fidelidad. Sembrar los clústeres con `persist_p4_clusters` (incluye RF
    sin asignar).
- **Lectura y decisión:** la tabla se pega en §13; el implementador puede añadir su lectura
  de los números, pero **no decide**. El responsable confirma V3 y el contrato (D-5) con la
  tabla en mano; «se queda V0 / solo resumen» también es una decisión válida con números.

### 5.3 Método del banco y salvaguardas sobre la Supabase actual

El banco corre contra la **Supabase actual** (D-2). Para que sea seguro:

- Leer credenciales de `backend/.env` (mismo patrón `Settings`/`IntegrationSettings`), nunca
  imprimirlas ni commitearlas. Exigir un flag explícito para usar el proyecto compartido
  (p. ej. `--allow-shared-project` o `BENCH_ALLOW_SHARED_PROJECT=1`); sin flag, el script se
  niega a ejecutarse y explica que use el fallback local.
- **DDL permitida solo la de V3:** la función de `schema.sql` se aplica una vez en la
  Supabase del proyecto (idempotente, `create or replace function`); no hay otras DDL,
  temporales ni permanentes. El script del banco no ejecuta DDL. Si hace falta retirarla:
  `drop function public.export_generation_results(uuid)`.
- **Quién aplica la función:** el DDL lo escribe el implementador en `schema.sql`, pero lo
  ejecuta el responsable en el SQL Editor de la Supabase del proyecto (el implementador no
  tiene acceso al dashboard). Secuencia: commit/PR con el bloque de `schema.sql` → el
  responsable ejecuta `create or replace function …` + `revoke`/`grant` (y
  `notify pgrst, 'reload schema';` si la RPC no aparece aún) → confirma al implementador → el
  implementador corre el PASO 1. Si el implementador tampoco tiene en su entorno
  `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` para el script del banco, el responsable ejecuta
  `bench_results_export.py` en su copia del repo con `backend/.env` y pega la tabla en §13;
  el resto del PASO 1 (script, comando, salida) sigue igual.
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

- Función `public.export_generation_results(uuid)` en `backend/supabase/schema.sql` (con sus
  `revoke`/`grant`) aplicada en la Supabase del proyecto, y el método RPC que la llama en
  `supabase_results.py` / `repositories/results.py` (lo mínimo para poder medir V3).
- Script de banco (ubicación orientativa: `backend/scripts/bench_results_export.py`, O-1),
  con modo de siembra/limpieza y salida de tabla legible (Markdown o CSV), midiendo V0 y V3.
- Tabla de resultados y comando ejecutado en §13, más confirmación de limpieza (consulta de
  conteo 0) y de que `anon`/`authenticated` no pueden ejecutar la función. Parada 1:
  **no** mergear el endpoint, los esquemas Pydantic ni el frontend aún.

### 5.5 PASO 2 — exportación en Resultados (diseño funcional)

Se implementa V3. El contrato exacto del endpoint/esquema se fija en O-2 y, si cambia tras
la parada 1, el responsable/agente actualiza antes esta sección y la empuja; el implementador
hace pull y recién implementa.

**Backend**
- `schema.sql`: función de lectura V3 y sus grants (ya aplicada en el PASO 1; si el
  implementador ajusta algo, se reaplica de forma idempotente).
- `supabase_results.py`: método `export_generation_results(generation_id)` que hace
  `self._client.rpc("export_generation_results", {"p_generation_id": str(generation_id)})`
  con el envoltorio `_run` existente (`supabase_results.py:51-58`), 1 sola llamada.
- `repositories/results.py` (puerto), `services/results.py` (mapeo al esquema y 404 si la
  función devuelve null) y `schemas/results.py` (`ResultsBundle`: `generation_id`,
  `user_stories`, `requirements`, `test_cases`, `clusters`; O-2).
- `api/routes/results.py`: `GET /{generation_id}/results-bundle` (nombre orientativo, O-2),
  con la misma protección de auth que el resto de rutas de resultados.
- `docs/openapi.yaml` actualizado y tests (`tests/test_results_api.py`,
  `tests/test_contract.py`) en verde. La respuesta debe ser igual de fiel que los GET
  actuales (sin recortar campos ni alterar el orden); `clusters` conserva `items` y
  `unassigned_requirement_ids` (`ClusterList`, `schemas/results.py:71-75`).

**Frontend**
- En `HistoryPage` (Resultados), la acción Descargar (fila o selección) abre un modal
  (`ResultsDownloadDialog`) con:
  - resumen de generaciones destino (hasta 5 nombres + «y N más…», como el modal actual);
  - casillas **Historias de usuario (HU)**, **Requisitos funcionales (RF)**, **Casos de prueba
    (CP)** y **Clústeres**, marcadas por defecto; el confirmar se deshabilita sin ninguna;
  - botón «Descargar ZIP» (o «Descargar resultados») con estado ocupado/`CircularProgress` y
    bloqueo de cierre mientras prepara; error dentro del diálogo sin cerrar; Escape/Cancelar
    cierran si no está ocupado.
- **Flujo de descarga (D-6):** por cada generación destino se pide **1 petición** al endpoint
  `results-bundle` con un **pool de 4 peticiones en vuelo** (tope 6) y **ventana deslizante**:
  en cuanto una termina entra la siguiente de la cola (sin bloques ni esperas por la más
  lenta); la cola es `min(4, N)`. El orden de selección se preserva al armar el ZIP aunque las
  respuestas lleguen desordenadas. Opcional: despachar primero las generaciones con más peso
  estimado (`huCount`/`rfCount`/`cpCount` ya visibles en la tabla, p. ej.
  `cpCount*3 + rfCount + huCount`), sin cambiar el orden del ZIP. Progreso visible por
  generación o contador (`3/10`) en el diálogo.
- **Errores y cancelación:** ante el primer fallo (404/409/red) no se lanza nada más, se
  abortan las peticiones en vuelo con `AbortController`, no se guarda archivo y el error se
  muestra dentro del diálogo (O-5); reintentar empieza de cero. Guarda contra doble clic y
  abort al salir de la vista, como el flujo actual. Sin el retardo fijo de 600 ms: el estado
  ocupado es el real.
- **Peso y ZIP:** el paquete de una generación S ronda decenas de KB (~50–150 KB); L puede
  llegar a 0.5–1.5 MB; un lote de 100, ~10–15 MB. Armar el ZIP con `fflate` cargado con
  `import()` dinámico (patrón `generationExport.ts:150-155`); si el lote supera ~10
  generaciones, usar la variante asíncrona (Web Worker) para no bloquear el hilo principal.
  No copiar el `Promise.all` de `useGenerationDownload.ts:31-34` sobre hasta 100 peticiones:
  el pool explícito da progreso, abort y límite.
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
  esa fila).
- **Retiro del mock:** eliminar `mocks/downloadMocks.ts` y `ConfirmDownloadDialog.tsx` (y su
  test); actualizar `historyService.ts` (ya no usa `delay` ni `buildMockDownload`, y el
  comentario `:1-5` deja de decir que está simulada), `useDownloadExecutions.ts`, `types.ts`
  y `ExecutionHistoryTableCard.tsx`. Grep final sin referencias a `downloadMocks`,
  `buildMockDownload` ni `ConfirmDownloadDialog`.
- Reutilizar `documentSlug`/la convención de nombres de `generationExport.ts:73-91` y
  `saveBlob`; si se extrae un helper de nombres a `shared/`, verificar que el ZIP del
  Historial de generaciones no cambie.

### 5.6 Decisiones cerradas (responsable) y pendiente de parada 1

| D | Decisión | Estado |
|---|---|---|
| D-1 | Sustituir la descarga simulada de Resultados por una exportación real de **HU, RF, CP y clústeres**; un archivo de trazabilidad aparte (y el `covered` derivado) queda fuera por ahora, porque las relaciones HU↔RF y RF↔CP ya viajan dentro de los JSON de HU/RF/CP (`requirement_ids`, `user_story_ids`, `requirements[]`); el documento original no es parte de este issue: ya está contemplado en d-12 (vista Documentos). | Cerrada (responsable, 2026-12-15) |
| D-2 | Banco contra la **Supabase actual** con generación efímera, flag explícito y limpieza verificada. Fallback solo si falla: Supabase local en Docker (Postgres + PostgREST); Postgres pelado no sirve para métricas HTTP. | Cerrada (responsable, 2026-12-15) |
| D-3 | **Revisada (2026-12-27).** Se permite tocar `schema.sql` para añadir la **función SQL de lectura** `public.export_generation_results(uuid) returns jsonb` (V3) y sus grants a `service_role`, con el patrón de las RPC existentes; es la lectura elegida para exportar. Sin tablas, índices, RLS ni desnormalización. V1a/V1b/V2 quedan descartadas; si V3 fallara en el banco, el responsable decidirá el fallback (parada 1). | Cerrada (responsable) |
| D-4 | Flujo en dos pasos: el implementador ejecuta el banco V0 vs V3, pega la tabla en §13 y hace push; el responsable hace pull; el agente revisa y el responsable confirma V3 y el contrato (D-5). Recién con la decisión se actualiza este issue y el implementador hace pull e implementa. El implementador no implementa endpoint ni frontend antes de la parada 1 (solo la función SQL y el método RPC que necesita el banco). | Cerrada (responsable, 2026-12-15; matizada 2026-12-27) |
| D-5 | **Confirmada (responsable, 2026-12-28) con la tabla de §13.2.** V3 es la variante definitiva: 1 petición SPA→backend y 1 llamada PostgREST por generación, salida idéntica a V0 en S/M/L/lote. Contrato final: `GET /api/v1/generations/{generation_id}/results-bundle` (router `results.py`, prefijo `/generations`) y esquema `ResultsBundle` (`generation_id`, `user_stories`, `requirements`, `test_cases`, `clusters`), con los nombres recomendados en O-2; §5.5 no cambia. `null` de la función → 404 `NOT_FOUND`; generación sin artefactos → las cuatro claves con listas vacías. | Cerrada (responsable, 2026-12-28) |
| D-6 | **Descarga en el frontend (2026-12-27).** 1 petición por generación contra el endpoint bundle (respaldado por la función SQL); pool de **4 peticiones en vuelo** (máximo 6) con ventana deslizante y cola implícita `min(4, N)`, sin bloques por rangos; orden de selección preservado; progreso visible; guarda de doble clic y abort; se retira el retardo fijo de 600 ms. Peso: no cambia el pool (el orden «pesados primero» es opcional); el ZIP usa fflate dinámico y la variante asíncrona (worker) si el lote supera ~10 generaciones. | Cerrada (responsable) |
| D-7 | **Sesión PostgREST en HTTP/1.1 (2026-12-28), junto con la D-5.** En `clients/supabase.py` la sesión del cliente PostgREST se crea con `http2=False` (igual que hace el banco), porque la sesión HTTP/2 que crea postgrest-py no admite varios hilos a la vez: con llamadas simultáneas falla con `LocalProtocolError`/`RemoteProtocolError` (§13.2). Con HTTP/1.1 cada llamada en vuelo toma su conexión del pool; es requisito del pool de 4 de D-6. Sin cambios en tablas, índices ni RLS. | Cerrada (responsable, 2026-12-28) |

## 6. Archivos que cambian

| # | Archivo | Paso | Cambio |
|---|---|---|---|
| 1 | `backend/supabase/schema.sql` | PASO 1 | **NUEVA** función `public.export_generation_results(uuid) returns jsonb` de solo lectura + revoke/grant a `service_role` (patrón `:400-425`,`:640-651`); sin tablas, índices ni RLS. La aplica el responsable en la Supabase del proyecto antes de correr el PASO 1 (§5.3) |
| 2 | `backend/ai_service/repositories/supabase_results.py` | PASO 1 / 2 | Método `export_generation_results(generation_id)` vía `client.rpc(...)` con `_run` (1 llamada PostgREST) |
| 3 | `backend/ai_service/repositories/results.py` | PASO 1 / 2 | Puerto del método de lectura V3 |
| 4 | `backend/ai_service/services/results.py` | PASO 2 | Método de servicio, mapeo al esquema y 404 si no existe |
| 5 | `backend/ai_service/schemas/results.py` | PASO 2 | `ResultsBundle` (`generation_id`, `user_stories`, `requirements`, `test_cases`, `clusters`; O-2) |
| 6 | `backend/ai_service/api/routes/results.py` | PASO 2 | `GET /{generation_id}/results-bundle` (O-2) |
| 7 | `backend/docs/openapi.yaml`, `backend/tests/test_results_api.py`, `backend/tests/test_contract.py` | PASO 2 | Contrato y tests del endpoint y del contrato |
| 8 | `backend/scripts/bench_results_export.py` (nombre orientativo, O-1) | PASO 1 | **NUEVO**: banco reproducible V0 vs V3 con siembra efímera, salvaguardas, envoltura de conteo PostgREST y tabla de resultados |
| 9 | `frontend/src/features/history/services/historyService.ts` | PASO 2 | Descarga real con el endpoint bundle; retirar `delay`/`buildMockDownload` y actualizar comentario `:1-5` |
| 10 | `frontend/src/features/history/utils/exportPool.ts` | PASO 2 | **NUEVO**: pool de concurrencia con ventana deslizante (4 por defecto; máx. 6) |
| 11 | `frontend/src/features/history/hooks/useDownloadExecutions.ts` | PASO 2 | Orquesta las N peticiones con el pool, progreso, orden, abort, errores y busy |
| 12 | `frontend/src/features/history/utils/resultsExport.ts` | PASO 2 | **NUEVO**: constructores puros de JSON (incluye `clusteres.json`)/manifiesto/ZIP |
| 13 | `frontend/src/features/history/components/ResultsDownloadDialog.tsx` | PASO 2 | **NUEVO**: modal con casillas HU/RF/CP/Clústeres, progreso, estados y errores |
| 14 | `frontend/src/features/history/pages/HistoryPage.tsx` | PASO 2 | Conectar el modal nuevo; retirar `ConfirmDownloadDialog` |
| 15 | `frontend/src/features/history/components/ConfirmDownloadDialog.tsx` (+ test) y `mocks/downloadMocks.ts` | PASO 2 | Retirar |
| 16 | `frontend/src/features/history/types.ts` | PASO 2 | Tipos del bundle y de la exportación |
| 17 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | PASO 2 | Solo etiquetas/aria-labels de la acción («Descargar resultados»; nada de «documentos») |
| 18 | `frontend/src/features/history/hooks/useDownloadExecutions.test.ts`, `services/historyService.test.ts`, nuevos `utils/exportPool.test.ts`, `utils/resultsExport.test.ts`, `components/ResultsDownloadDialog.test.tsx` | PASO 2 | Ajustar los del mock y cubrir pool (tope 4, ventana, orden), exportación, error/abort y modal |
| 19 | `frontend/docs/issues/issue_d-13_descarga_resultados_hu_rf_cp.md` | Ambas | Este issue: tabla §13 de la parada 1 y estado de implementación |
| 20 | `backend/ai_service/clients/supabase.py` | PASO 2 | Sesión del cliente PostgREST con `http2=False` (D-7), para que las llamadas concurrentes del pool no fallen |
| 21 | `backend/ai_service/repositories/in_memory.py` | PASO 2 | Implementar `export_generation_results` en el fake `InMemoryResultsRepository` para los tests del endpoint, como anota §13.2 |

**No se toca**

- Tablas, índices, RLS, vistas, migraciones destructivas ni las RPC `persist_p1..p6`,
  `create_generation`, `delete_generation_if_final`; tampoco el pipeline P1–P6. En
  `schema.sql` solo entra la función de lectura V3 y sus grants.
- `backend/ai_service/api/routes/documents.py`, Storage, descarga del documento original
  (d-12) ni la vista Documentos.
- La vista de Trazabilidad (`frontend/src/features/traceability/**`) ni su UI; la
  exportación del Historial de generaciones (`generationExport.ts`,
  `useGenerationDownload.ts`, `GenerationDownloadDialog.tsx`) salvo leer `documentSlug` o
  un helper de nombres.
- `shared/api/http.ts`, `saveBlob.ts`, `package.json`/`package-lock.json` (fflate ya existe),
  fixtures de `__fixtures__/`, `.env`, despliegues (Render/Vercel) y
  `backend/docs/prompts_fases`.
- Los issues d-05, d-07 y d-12 (ya en `main`) no se reabren.

## 7. Pruebas

### 7.1 PASO 1 — banco de evaluación (obligatorio antes de parada 1)

Comandos de referencia (el implementador ajusta nombres/rutas y lo anota en §13):

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/backend
venv/Scripts/python.exe scripts/bench_results_export.py \
  --allow-shared-project --variants v0,v3 --sizes S,M,L,batch10
```

Evidencia y checklist de la parada 1:
1. La función V3 está en `schema.sql`, aplicada en la Supabase del proyecto; `anon` y
   `authenticated` no pueden ejecutarla y `service_role` sí.
2. El script se niega a ejecutarse contra la Supabase compartida sin el flag; no imprime ni
   escribe credenciales.
3. Siembra correcta de S/M/L y del lote; todos los datos sembrados usan el prefijo
   `bench-export-…`; la ejecución completa las RPC sin LLM ni pipeline.
4. Al terminar (y también forzando un fallo a mitad) no quedan generaciones, documentos ni
   filas hijas del banco: consulta de conteo 0 pegada en §13.
5. Tabla comparativa V0 vs V3 × S/M/L/lote: peticiones, llamadas PostgREST, bytes
   Supabase→backend, bytes backend→cliente, p50/p95 y correctitud vs V0. V3 debe salir con 1
   petición y 1 llamada PostgREST; si V3 no es viable o su correctitud difiere, explicarlo
   en §13 y consultar.
6. La tabla se pega en §13 y el implementador **se detiene**. No se implementa el endpoint,
   el esquema Pydantic ni el frontend sin D-5 cerrada en §5.6.

### 7.2 PASO 2 — pruebas de la implementación (tras decisión)

Backend (suite y contrato; sustituir por el filtro real del proyecto si difiere):

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/backend
venv/Scripts/python.exe -m pytest tests/test_results_api.py tests/test_contract.py
```

Frontend (vitest + lint + build + presupuesto):

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run test
npm run build
npm run perf:check
```

Checklist manual del frontend (con backend local y la Supabase de pruebas; no requiere
Render):
1. En Resultados, una fila: Descargar abre el modal con las casillas HU/RF/CP/Clústeres
   marcadas y el nombre de la generación.
2. Con 2+ filas seleccionadas, Descargar actúa sobre la selección; el modal lista hasta 5
   nombres + «y N más…»; desmarcar todo deshabilita confirmar; marcar/desmarcar funciona.
3. Confirmar genera y guarda `resultados_<slug>_<id8>.zip` (o lote con su nombre); abrir el
   ZIP y comprobar: una carpeta por generación; `manifiesto.json`, `historias_usuario.json`,
   `requisitos_funcionales.json`, `casos_prueba.json`, `clusteres.json`; los conteos del
   manifiesto cuadran.
4. En la pestaña Red del navegador: 1 petición por generación al endpoint `results-bundle`
   (nunca 38 por generación); con 10 seleccionadas no hay más de 4 peticiones en vuelo a la
   vez y el ZIP conserva el orden de selección.
5. Comparar el contenido de los JSON con las respuestas de la API para la misma generación:
   HU con todos los campos, RF con todos, CP con precondiciones, test_data, pasos ordenados
   y vínculos RF-CP (estado/método/notas); clústeres con `requirements[]` (código,
   descripción, similitud) y `unassigned_requirement_ids` iguales a `/clusters`; campos
   ausentes como null/vacío, nunca inventados.
6. Generación sin resultados (en cola o sin etapas) o sin clustering: ZIP válido con listas
   vacías (clústeres `items: []`, `unassigned_requirement_ids: []`) y conteos 0.
7. Error simulado (red caída/ID inexistente en una del lote): Alert dentro del diálogo, sin
   archivo parcial, se abortan las demás y el botón vuelve a habilitarse; Escape/Cancelar
   cierran si no está ocupado.
8. Doble clic en confirmar: una sola descarga en curso (botón deshabilitado/progress); salir
   de la vista aborta lo pendiente.
9. Textos y aria: la acción/diálogo dicen «resultados»/«generaciones» donde corresponde; sin
   referencias a «documentos» en este flujo; sin errores de consola; UI fluida con un lote
   grande (sin congelarse al armar el ZIP).
10. Con `Descargar todo` sobre 100 filas cargadas (o el máximo que permita la tabla): todas
    las generaciones salen en el ZIP, con su manifiesto, y la descarga termina sin colgar la
    pestaña.
11. Selección/acciones de la tabla siguen funcionando como antes (Ver resultados, Eliminar,
    fila marcada afecta a la selección); no quedó `ConfirmDownloadDialog` ni
    `downloadMocks.ts` (grep).
12. `npm run lint`, `npm run test` y `npm run build` verdes; `npm run perf:check` en
    presupuesto; chunks anotados en §13 (fflate en chunk dinámico, chunk inicial sin
    crecimiento por la exportación).

### 7.3 Orden de trabajo, commits y handoff

1. **Rama:** implementar en rama nueva `issue_d-13` desde `main` (el .md ya está en `main`
   tras mergear la PR de docs). Sin .md pendiente de commitear: el primer commit es de
   implementación.
2. **PASO 1 en commit propio:** `schema.sql` con la función y grants, método RPC en
   `supabase_results.py`/`repositories/results.py`, script de banco y §13 con la tabla de
   resultados de la parada 1. Push para que el responsable aplique el bloque SQL en la
   Supabase del proyecto (§5.3) y haga pull; si el implementador no tiene credenciales de
   Supabase, el responsable corre el script del banco. Entrega en dos tramos si se pide:
   (a) primero `schema.sql` (función + grants) y el método RPC, con el bloque SQL listo para
   que el responsable lo aplique; (b) tras la confirmación de que la función está aplicada,
   el script de banco, su ejecución y §13. Prohibido avanzar al endpoint, Pydantic u
   frontend antes de la decisión.
3. **Decisión D-5 (responsable, en sesión aparte con la tabla en mano):** se registra en
   §5.6 y, si aplica, se ajusta §5.5/O-2 con el contrato final; el agente/responsable hace el
   commit de documentación y push. El implementador hace pull.
4. **PASO 2 en commits separados:** un commit de backend (servicio, esquema, route, openapi,
   tests) y otro de frontend (pool, exportación, modal, retiro del mock), cada uno
   compilando/probado. Actualizar este issue en sitio (cabecera 🟡, checklist, §13 con
   evidencia real) y push.
5. El responsable hace pull, revisa y cierra (✅); el implementador no cierra su propio
   issue. Si la decisión fuera «se queda V0 / solo resumen», se registra y se cierra sin
   implementación, o se abre el alcance reducido que decida el responsable.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — Nombre y ubicación del banco.** Recomendado:
  `backend/scripts/bench_results_export.py` con flags `--allow-shared-project`,
  `--variants`, `--sizes`; alternativa: script en `backend/tests/` marcado `integration` y
  fuera de la suite por defecto. Lo importante es que sea reproducible y no corra por
  accidente.
- **O-2 — Nombres del endpoint y del esquema de respuesta.** Recomendado:
  `GET /api/v1/generations/{generation_id}/results-bundle` (router `results.py`, prefijo
  `/generations`) y esquema `ResultsBundle` (`generation_id`, `user_stories`,
  `requirements`, `test_cases`, `clusters`); función SQL `export_generation_results(uuid)`.
  Anotar en §13 si el implementador elige otros y actualizar `openapi.yaml` en el mismo
  commit.
- **O-3 — Nombres de claves en los JSON exportados.** Recomendado: conservar los nombres de
  campos de la API (snake_case, como en `schemas/results.py`) en los cuatro archivos de
  artefactos; el manifiesto sigue las claves camelCase de los manifiestos de
  `generationExport.ts` o se unifica a snake_case si el implementador lo justifica. Documentar
  el formato exacto en §13.
- **O-4 — Nombres del ZIP/carpetas y slug.** Recomendado reutilizar `documentSlug` y el
  patrón de `generationExport.ts:73-91`: `resultados_<slug>_<id8>.zip` o
  `resultados_<n>_<YYYYMMDD-HHmm>.zip`, carpeta `<slug>_<id8>/`. Si se extrae el helper a
  `shared/`, verificar que el ZIP del Historial de generaciones no cambie.
- **O-5 — Fallo parcial en un lote.** Recomendado: si falla cualquier generación, no guardar
  archivo y mostrar error (coherente con d-05: si falla una, no se descarga nada); alternativa:
  guardar ZIP con las que sí llegaron avisando cuáles fallaron. Si no se decide, aplicar la
  recomendación.

## 9. Riesgos

- **Tocar la Supabase actual:** es el riesgo principal del banco y de la DDL de V3.
  Mitigación: flag explícito, prefijo `bench-export-…`, solo filas propias, `_force_cleanup`
  (`conftest_integration.py:127-145`) y verificación de conteo 0; probar primero el camino de
  limpieza forzando un fallo. La única DDL es `create or replace function` (idempotente) y
  sus grants; nada de `alter`/`drop` sobre objetos existentes. Rollback:
  `drop function public.export_generation_results(uuid)`. Si el script se corta, dejar
  instrucción de limpieza por prefijo.
- **Métricas engañosas:** la latencia en la nube/free es ruidosa; priorizar llamadas
  PostgREST y bytes (deterministas) y reportar p50/p95 como secundario; warm-up y mismo
  método para V0 y V3. No medir en Render ni comparar entornos distintos.
- **V3 no viable o sin ganancia:** la función podría no replicar fielmente algún orden/nulo o
  no bajar el tiempo. Es un resultado válido del banco: documentarlo en §13 y parar en la
  parada 1; el responsable decidirá el fallback (bundle V1b o snapshot) sin que el
  implementador lo improvise.
- **Render cold start:** la primera descarga tras inactividad paga el arranque en frío; no
  se mitiga con warm-ping (fuera de alcance) ni se mide en el banco.
- **Fallback Docker no trivial:** `schema.sql` incluye grants a roles de Supabase y
  `storage.buckets` (`schema.sql:640-659`); un Postgres pelado fallaría. Solo usar si la
  Supabase actual falla, con Postgres + PostgREST (o Supabase local) y sin mezclar la tabla
  con mediciones de la nube.
- **Tamaño L en Supabase free:** la siembra sintética de cientos de filas debe caber en
  cuota y tiempo; si tarda, reducir L y documentarlo; nunca dejar filas huérfanas.
- **Contrato desactualizado:** el endpoint/campo nuevo rompe `tests/test_contract.py` si no
  se actualiza `docs/openapi.yaml` en el mismo commit.
- **Peso del paquete y memoria:** S ~50–150 KB, L ~0.5–1.5 MB, 100 generaciones ~10–15 MB;
  4 respuestas en vuelo son manejables en Render (512 MB) pero la serialización corre en
  0.1 CPU; el ZIP en el navegador puede bloquear el hilo principal si es `zipSync` con mucho
  volumen: usar la variante asíncrona (worker) en lotes grandes. No copiar el `Promise.all`
  sobre 100 peticiones de `useGenerationDownload.ts:31-34`.
- **Doble descarga y abort:** pool de 4 con ventana deslizante, guarda contra doble clic,
  abortar en vuelo al salir de la vista o ante el primer error; progreso por fila/contador.
- **Carrera con borrado:** una generación seleccionada puede borrarse mientras se exporta
  (404/409); mostrar mensaje legible y no guardar archivo parcial (O-5).
- **Referencias cruzadas obsoletas:** el comentario de `generationExport.ts:1-5` y el de
  `historyService.ts:1-5` quedarán desactualizados al cerrar; este issue solo obliga a
  actualizar el de `historyService.ts`; el de `generationExport.ts` puede anotarse como
  hallazgo menor si no se toca ese archivo.

## 10. Criterios de cierre

- [x] PASO 1: función V3 en `schema.sql` aplicada en la Supabase del proyecto, con
      `revoke`/`grant` a `service_role`; `anon`/`authenticated` sin permiso.
- [x] PASO 1: banco ejecutado contra la Supabase actual (o fallback declarado en §13), con
      salvaguardas y limpieza verificada (conteo 0).
- [x] PASO 1: tabla comparativa V0/V3 × S/M/L/lote pegada en §13, con correctitud y, si
      aplica, motivo documentado de inviabilidad de V3.
- [x] Parada 1 cumplida: sin endpoint definitivo ni frontend antes de la decisión.
- [x] D-5 cerrada en §5.6 por el responsable con la tabla en mano; §5.5/O-2 actualizados con
      el contrato final si aplica.
- [x] PASO 2 backend: método RPC, endpoint `results-bundle`, `ResultsBundle` y
      `openapi.yaml` implementados según §6; `test_results_api.py` + `test_contract.py`
      verdes con output real en §13.
- [x] PASO 2 frontend: modal, pool de 4 con ventana deslizante, ZIP cliente con JSON de
      HU/RF/CP/clústeres por generación y manifiesto, estados de error/ocupado/progreso,
      retiro del mock y del diálogo viejo; `npm run lint`, `npm run test`, `npm run build` y
      `npm run perf:check` verdes; checklist §7.2 corrido.
- [x] Diff acotado a §6; «No se toca» intacto (`git show --stat`); sin restos del mock ni
      imports muertos; fflate sigue en chunk dinámico.
- [x] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado,
      «Estado de implementación» con evidencia real, commit/rama empujados.
- [x] Revisión y cierre ✅ por el responsable (confirmado en chat, 2026-12-29); nadie cierra su
      propio issue. El issue #27 de GitHub se cierra con la PR #211 (`Closes #27`), que consigna
      además la decisión del responsable de aceptar que el nombre del ZIP no se elija (ver §13.5).

## 11. Referencias

| Tema | Referencias verificadas sobre `main` al 2026-12-27 (base `a89652f`) |
|---|---|
| Descarga simulada actual | `HistoryPage.tsx:67-79,154,212-216` · `ConfirmDownloadDialog.tsx:72,81-84` · `ExecutionHistoryTableCard.tsx:20,120-141,199-225,275` · `useDownloadExecutions.ts:15-50` · `historyService.ts:1-5,13-15,24-30,53-65` · `downloadMocks.ts:9-16,18-28` |
| Descarga real del Historial (contraste) | `useGenerationDownload.ts:22-49,31-34` · `generationExport.ts:1-5,73-91,150-155` |
| API resultados F12-01 | `backend/ai_service/api/routes/results.py:34-125` · `backend/ai_service/schemas/results.py:22-36,42-49,56-75,86-97,109-116,146-155` · `backend/ai_service/services/results.py:33-35,53-58,60-77,79-108` |
| Consultas por endpoint | `supabase_results.py:3-6,61-70,77-106,109-134,137-179,182-229,231-278,281-341` · `supabase_generations.py:99-104` |
| Patrón RPC y grants (V3) | `backend/supabase/schema.sql:336-363,400-425,580-638,640-651` · `supabase_generations.py:92,266` · `supabase_pipeline_results.py:113` |
| Tablas y claves (solo lectura) | `backend/supabase/schema.sql:65-89,92-102,105-116,119-128,131-144,147-155,158-172,175-187,190-204,298-313` |
| Vista de trazabilidad (cómo carga) | `traceabilityService.ts:19-23,26-43,50-64,66-75` · `TraceabilityExplorer.tsx:98-113,214-223` |
| Fixture de conteos | `frontend/src/features/generation/__fixtures__/generation-completed-clustering.json:366-369` |
| Integración Supabase / siembra | `backend/tests/conftest_integration.py:33-70,83-101,104-120,127-145` · `backend/tests/integration/test_generation_lifecycle.py:32-44` |
| Pruebas y contrato | `frontend/package.json:8-9,11,13-14` · `backend/tests/test_contract.py:1,17` · `backend/tests/test_results_api.py:1` · vitest en `frontend/` (`npm run test`) |
| Antecedentes | `d-05:155-158,738-740` · `d-07:446` · `d-12:1-3` · `Fase 12/fase12.md:50` · GitHub #27 (OPEN) |
| Infra | `backend/README.md:456` (Render free: 512 MB) y `:522` (`schema.sql` refleja el esquema desplegado) · `.env.example:2-3` (nombres de variables) |

## 12. Pendientes para la serie (d-14+; NO en este issue)

- Un snapshot o precálculo persistido de la exportación (read model en jsonb/tabla o archivo
  en Storage) si la descarga se vuelve frecuente o crece el volumen; los resultados no se
  editan (d-08 quitó «Editar»), así que no requeriría invalidación. Fuera de este issue.
- RPC por lotes con `uuid[]` (varios paquetes por llamada, chunks de 10–25 ids o ~2 MB de
  peso estimado) si el lote de 100 generaciones lo justifica; el diseño actual es 1 petición
  por generación con pool de 4.
- Un archivo de trazabilidad derivado aparte (lista compacta / `covered` por RF) si se pide
  después; las relaciones RF-HU-CP ya se exportan dentro de los JSON de HU, RF y CP
  (`requirement_ids`, `user_story_ids`, `requirements[]`), y los clústeres ya entran en
  `clusteres.json` (D-1).
- Descarga del documento original: fuera de este issue y **ya implementada** en `main` por
  d-12/d-12-v2 (vista Documentos + `GET /documents/{id}/download`); no es un pendiente nuevo.
- Optimizar `/traceability` si se pagina (hoy relee todas las tablas por página,
  `supabase_results.py:281-341`); no bloquea este issue.
- Unificar del todo la descarga de Resultados con el ZIP del Historial de generaciones si se
  quiere un único formato de exportación; hoy son flujos distintos.

## 13. Estado de implementación

<!-- Lo llena quien implementa. PASO 1: pegar aquí la tabla real del banco y el comando
ejecutado, y frenar (no marcar PASO 2). Tras D-5, completar el PASO 2 con evidencia real
(pytest, lint/test/build, checklist §7.2). Sin implementar: 🔲 redactado el 2026-12-15;
revisado el 2026-12-27. -->

**Estado:** ✅ cerrado (2026-12-29). PASO 1 y PASO 2 implementados, probados y mergeados en `main` con la PR #201 (`6e40e64`).

### 13.1 Contraste de §2 con el árbol vivo

<!-- Anotar aquí cualquier diferencia encontrada antes de tocar código. -->

Contraste 2026-12-27 (esta revisión): el backend de resultados y `schema.sql` no cambiaron
desde el 2026-12-15; en frontend, `history/` y `generationExport.ts` sí (d-15, d-16, d-20),
por lo que las refs de §2.1/§2.2 se recotearon. Sin otras diferencias.

Contraste 2026-12-28 (antes del tramo (a), sobre `58ab92d`): backend de resultados y
`schema.sql` coinciden con §2. Al insertar la función, los `revoke`/`grant` que §2.5, §5.1, §6
y §11 citan en `schema.sql:640-651` pasan a `:797-810`.

### 13.2 PASO 1 — función SQL y tabla del banco

**Tramo (a), 2026-12-28, commit `761ae8a`:**

- `backend/supabase/schema.sql:640-795`: `public.export_generation_results(uuid) returns jsonb`
  (`language sql`, `stable`, `set search_path = public`, solo SELECT); `revoke` en `:803` y
  `grant` en `:810`. Usa `jsonb_build_object`/`jsonb_agg` porque el retorno es `jsonb`.
- `repositories/results.py` (puerto) y `repositories/supabase_results.py` (1 llamada
  `client.rpc`): `export_generation_results(generation_id) -> dict | None`, sin mapear a
  Pydantic. El fake `InMemoryResultsRepository` aún no lo implementa: hará falta para los tests
  del endpoint (PASO 2) y `in_memory.py` no figura en §6.
- **Orden donde V0 no lo define:** `requirement_ids` de HU, `user_story_ids` de RF y
  `unassigned_requirement_ids` salen de V0 sin `ORDER BY`; la función los ordena por código. El
  banco debe comparar esas tres listas como conjuntos; el resto, con orden exacto.

**Verificación local** (PGlite, PostgreSQL 19 embebido, con `schema.sql` completo; no se tocó
Supabase ni se midió V0, así que no sustituye al banco):

- Datos sintéticos sembrados con las RPC `persist_*`, tamaños S, M y L: salida idéntica, en
  campos, nulos y orden, a un cálculo independiente hecho desde las filas de las tablas.
- `generation_id` inexistente → `null`; generación sin artefactos → cuatro claves vacías.
- `anon` y `authenticated` → `permission denied`; `service_role` la ejecuta. En la
  Supabase del proyecto lo comprobó el responsable al aplicarla (2026-12-28).
- Método RPC con el cliente `supabase` real contra un servidor HTTP local: 1 petición por
  exportación, `null` → `None`, y la salida S valida contra los esquemas de `schemas/results.py`.
- `pytest` (suite por defecto): 981 pasan y 8 fallan, todos en `tests/test_llm_clients.py`. Los
  mismos 8 fallan en `main` (`58ab92d`) en ese entorno, que tiene `anthropic` 0.125.0 en vez
  del `>=2.23.0` de `requirements.txt`.

**Tramo (b), 2026-12-28, commit `b74fd91`:** `backend/scripts/bench_results_export.py` contra la
Supabase del proyecto (sin fallback local), desde un equipo local. Comando, en `backend/`:

```bash
venv/Scripts/python.exe scripts/bench_results_export.py --allow-shared-project \
  --variants v0,v3 --sizes S,M,L,batch10
```

**Tabla del banco** (2 rondas de calentamiento + 15 repeticiones, variantes intercaladas):

| Variante | Tamaño | Peticiones SPA→backend | Llamadas PostgREST | Bytes Supabase→backend | Bytes backend→cliente | Total p50 / p95 (ms) | Suma de servicio p50 / p95 (ms) | Correctitud vs V0 |
|---|---|---|---|---|---|---|---|---|
| V0 | S | 38 | 185 | 210,068 | 89,372 | 6316 / 6676 | 33379 / 34776 | referencia |
| V3 | S | 1 | 1 | 81,448 | 77,367 | 357 / 449 | 356 / 448 | idéntica (17/17 rondas) |
| V0 | M | 157 | 775 | 892,397 | 387,816 | 24961 / 27035 | 141054 / 150490 | referencia |
| V3 | M | 1 | 1 | 353,566 | 335,801 | 564 / 737 | 564 / 737 | idéntica (17/17 rondas) |
| V0 | L | 363 | 1,795 | 2,175,477 | 973,192 | 56048 / 58979 | 330926 / 344719 | referencia |
| V3 | L | 1 | 1 | 895,666 | 851,526 | 1287 / 2427 | 1285 / 2387 | idéntica (17/17 rondas) |
| V0 | batch10 | 380 | 1,850 | 2,100,458 | 892,665 | 56090 / 58799 | 333624 / 349227 | referencia |
| V3 | batch10 | 10 | 10 | 814,471 | 773,356 | 1132 / 1351 | 3850 / 4436 | idéntica (17/17 rondas) |

Cómo leerla:

- **Total** es el tiempo de pared de la exportación. **Suma de servicio** acumula lo que tarda
  cada petición, aunque se solapen.
- V0 se midió con 6 peticiones a la vez, como un navegador; V3 en el lote, con el pool de 4 de
  D-6. Con V0 en serie, el total se acercaría a la suma de servicio.
- V0 usa el `ResultsService` real. V3 usa el método RPC, los esquemas actuales por artefacto y la
  serialización JSON. Ninguna incluye auth ni el salto HTTP navegador→backend. Los bytes al
  cliente de V3 pueden variar un poco con el contrato final (O-2).
- Tamaños: S 28 HU/41 RF/34 CP/5 clústeres; M 120/180/150/15; L 300/500/350/30; lote, 10
  generaciones S.
- **Correctitud:** en cada ronda se compara todo el contenido con orden exacto, salvo las tres
  listas que V0 no ordena, que se comparan como conjuntos.

Lectura (no decide): V3 baja de 185 a 1 llamada en S y de 1,795 a 1 en L; el total p50 baja unas
18 veces en S, 44 en M y L, y 50 en el lote. V3 es viable.

**Limpieza (conteo 0):**

```text
limpieza bench-export-7a4fff6d-ab54-4386-a737-746b9521d73e: 1 generaciones borradas, filas restantes = 0
limpieza bench-export-945311de-51d9-4c9a-ac1c-7892b4bcc5c6: 1 generaciones borradas, filas restantes = 0
limpieza bench-export-cca72e3d-b10c-4adf-9233-9f7143c8361f: 1 generaciones borradas, filas restantes = 0
limpieza bench-export-926e36f8-e993-48ef-bd88-3ee7ed0e628e: 10 generaciones borradas, filas restantes = 0
Filas del banco restantes: 0; documentos bench-export-*: 0
```

- Consulta aparte al terminar: 0 documentos `bench-export-*` y 0 generaciones con
  `config_snapshot.source = "bench-export-"`.
- `--fail-after-seed` (fallo forzado tras sembrar): 1 generación borrada, 0 filas restantes.
- Sin `--allow-shared-project` el script se niega a ejecutarse (código 2).
- Incidencia: en una prueba previa la limpieza falló porque reutilizaba la conexión rota y quedó
  una generación del banco; se borró con `--cleanup-only` (0 restantes). Desde entonces la
  limpieza abre un cliente nuevo y reintenta.

**Hallazgo para el PASO 2 (HTTP/2 y concurrencia):** el cliente Supabase de la aplicación usa una
sola sesión HTTP/2, compartida entre hilos por `asyncio.to_thread`. Con llamadas simultáneas falla
de forma intermitente: V0 con 6 a la vez abortó con `LocalProtocolError`, y con 4 hilos llamando a
la RPC hubo 6 `RemoteProtocolError` de 40 en una de tres tandas (en serie, ninguno). Las RPC son
`POST` y postgrest-py no las reintenta. El banco usa HTTP/1.1 en ambas variantes y no falló. El
pool de 4 de D-6 puede provocarlo en el backend; conviene decidir junto con la D-5 si el PASO 2
cambia ese cliente a HTTP/1.1 (`clients/supabase.py`, fuera de §6).

### 13.3 Decisión D-5 (responsable, tras la parada 1)

**Cerrada el 2026-12-28 por el responsable, con la tabla de §13.2 a la vista.** Se confirma V3
(función `export_generation_results`) como variante definitiva y se adopta el contrato
recomendado en O-2, sin cambios en §5.5:

- `GET /api/v1/generations/{generation_id}/results-bundle` (router `results.py`, prefijo
  `/generations`).
- Esquema `ResultsBundle`: `generation_id`, `user_stories`, `requirements`, `test_cases`,
  `clusters`.
- `null` de la función → 404 `NOT_FOUND`; generación sin artefactos → las cuatro claves con
  listas vacías; `clusters` conserva `items` y `unassigned_requirement_ids` (`ClusterList`).

Se cierra además la D-7 (§5.6): `clients/supabase.py` crea la sesión PostgREST con
`http2=False`, lo que responde al hallazgo de §13.2 (sesión HTTP/2 compartida entre hilos) y es
requisito del pool de 4 de D-6. Ambas decisiones añaden a §6 los archivos
`clients/supabase.py` e `in_memory.py`.

Con esto se levanta la parada 1: el implementador hace pull de `main` (la rama `issue_d-13`
está por detrás) y sigue con el PASO 2 completo (backend y frontend) según §5.5, §6 y §7.2.
Sin cambios en `schema.sql`: la función ya está aplicada en la Supabase del proyecto. La
casilla de D-5 en §10 queda cumplida y se marcará junto con el resto de la lista al cerrar el
PASO 2.

### 13.4 PASO 2 — implementación (2026-12-28)

**Backend (commit `88eabcf`)**

- `GET /api/v1/generations/{generation_id}/results-bundle` → `ResultsBundle`, con una sola
  llamada al repositorio. `null` → 404 con código `GENERATION_NOT_FOUND`: es el del
  `GET /generations/{id}`, como pide §5.1, y el que usan los demás GET (D-5 lo abrevia como
  `NOT_FOUND`).
- `clients/supabase.py`: la sesión PostgREST pasa a HTTP/1.1 (D-7). `bench_client()` del banco
  queda redundante, pero sigue funcionando; no se tocó.
- `InMemoryResultsRepository.export_generation_results`, `openapi.yaml` y tests.
- `schema.sql` sin cambios.

**Frontend**

- `ResultsDownloadDialog` (sustituye a `ConfirmDownloadDialog`), `exportPool.ts` (pool de 4, tope
  6), `resultsExport.ts` (JSON, manifiesto, ZIP) y `useDownloadExecutions` (progreso, abort,
  doble clic). Con una sola fila también se abre el modal. Se retiró el mock.
- **Formato (O-3, O-4):** los cuatro JSON llevan el contenido de la API sin cambios (snake_case;
  los CP incluyen también `steps_count` y `requirement_ids`). El manifiesto va en camelCase:
  `id`, `documentName`, `status`, `exportedAt`, `counts` (`userStories`, `requirements`,
  `testCases`, `clusters`, `unassignedRequirements`; `null` si ese artefacto no se eligió),
  `files` y `source`.
- **Fallo parcial (O-5):** no se guarda nada y el error sale en el modal.
- Se mantiene la espera de 3 s entre descargas (`DOWNLOAD_COOLDOWN_MS`), que ya existía; solo se
  retiraron los 600 ms simulados.

**Diferencias con §5.5/§6, consultadas y aprobadas por el responsable (2026-12-28)**

1. **ZIP sin Web Worker (ajusta D-6).** La variante asíncrona de fflate crea workers desde
   `blob:` para archivos de 160 kB o más. La CSP de `vercel.json` (`script-src 'self'`, sin
   `worker-src`) los bloquea y fflate no captura ese error: el modal quedaría esperando para
   siempre. En su lugar se comprime archivo a archivo y se cede el hilo principal cada 30 ms, con
   cualquier tamaño de lote. `vercel.json` no se toca.
2. **Tres archivos fuera de §6:** `features/generation/index.ts` exporta `documentSlug`,
   `tests/test_auth.py` suma la operación 18 al inventario protegido y `history/constants.ts`
   pierde el comentario sobre la descarga simulada.
3. **`GenerationDownloadDialog.tsx`, que está en «No se toca» (aprobado tras abrir la PR #201).**
   SonarCloud rechazó el frontend por duplicación (3.6 %, máximo 3 %): 37 líneas del modal nuevo
   repetían el encabezado y la lista de generaciones de ese archivo. Ambos modales usan ahora
   `shared/components/DownloadDialogParts.tsx`, sin cambios visibles ni de comportamiento. Tras el
   cambio pasan de nuevo los 866 tests, lint, build y `perf:check` (carga inicial 224.2 kB).

**Pruebas**

| Comprobación | Resultado |
|---|---|
| `pytest`, suite por defecto | 998 pasan (Python 3.12 con `requirements-ci.txt`) |
| `npm run lint` | sin errores |
| `npm run test:coverage` (incluye toda la suite de `npm run test`) | archivos: 87 passed (87); tests: 866 passed (866); 98.84 % sentencias, 96.84 % ramas |
| `npm run build` | correcto |
| `npm run perf:check` | dentro del presupuesto |

- **Entornos:** el frontend se probó con Node 24.24.0 portátil (la CI usa 24); con el Node 22.12
  del equipo vitest no arranca. El backend, en un entorno temporal: el `venv` local tiene
  `anthropic` 0.125.0 y por eso fallaban 8 tests en el PASO 1.
- **Chunks (gzip):** carga inicial 224.2 kB, igual que `main`; presupuesto 250. fflate sigue en su
  chunk dinámico (`browser-*.js`), que pasa de 6.2 a 7.4 kB por las clases de ZIP por partes.
- **Supabase real, solo lectura:** 5 generaciones leídas 5 veces, 4 a la vez, con el cliente de la
  aplicación: 25 de 25 correctas en 2.8 s. En la de más casos (30 HU, 30 RF, 61 CP, 7 clústeres),
  los clústeres y los 5 primeros CP coinciden con sus GET. Un id inexistente da
  `GENERATION_NOT_FOUND`.

**Checklist §7.2**, con el build de producción en Chrome, las cabeceras de `vercel.json` (CSP
incluida) y el backend real sobre repositorios en memoria con datos sintéticos:

- 1, 3 y 5: una generación de tamaño L (JSON mayor, 570 kB): 1 petición, 5 archivos; HU, RF y
  clústeres iguales a la API, y también los 20 primeros CP.
- 4, 6, 8 y 10: «Descargar todo» con 100 generaciones y doble clic: 100 peticiones, pico de 4 en
  vuelo, 100 carpetas en el orden de selección y 1.6 MB. La generación sin resultados y la que no
  tiene clústeres exportan listas vacías. La tarea más larga del hilo principal duró 67 ms.
- 7: con un 404 en el lote, el error sale en el modal, sin archivo; 4 peticiones, 3 abortadas.
- 2 y 8: sin casillas marcadas no deja confirmar; al salir de la vista se abortan las 4
  peticiones en vuelo.
- 9 y 11: textos sin «documentos», consola limpia y sin restos del mock. Ver resultados, eliminar
  y la selección quedan cubiertos por los tests de componentes.
- La caída de red (7) y Escape (7) se comprobaron en tests, no a mano.

**Pendiente:** probarlo desplegado (Render y Vercel). `shared/utils/delay.ts` quedó sin uso en la
aplicación (solo lo importan tests) y la tabla de endpoints de `backend/README.md` no incluye el
nuevo; ninguno está en §6.

### 13.5 Revisión y cierre (2026-12-29)

El responsable confirmó en chat que la exportación funciona correctamente («ya está comprobado que sí
funcionan correctamente», 2026-12-29); la implementación ya estaba en `main` con la PR #201 (`6e40e64`).
Este cierre es documental: cabecera a ✅, §10 y §13; sin cambios de código. Límites que no bloquean: no
consta prueba desplegada en Render/Vercel; `shared/utils/delay.ts` queda sin uso en la aplicación (solo
lo importan tests) y la tabla de endpoints de `backend/README.md` no incluye `results-bundle` (fuera de
§6). El issue #27 de GitHub («Descargar múltiples archivos devuelva un .zip y que pueda elegir el
nombre») se cierra con la PR #211 (`Closes #27`): el responsable aceptó en chat el 2026-12-29 que el
nombre del ZIP no se elija (lo pone la aplicación) y la descarga múltiple en `.zip` está implementada
y probada (§13.2 y §13.4).

Citas históricas que `verify_refs.py` ya no puede validar contra el árbol actual (no se reescriben):
`ConfirmDownloadDialog.tsx` y `downloadMocks.ts` los retiró esta implementación; `historyService.downloadExecutions`
se retiró con ellos (`historyService.ts` tiene hoy 53 líneas y su equivalente, `getResultsBundle`, está en `:46-52`).
`HistoryPage.tsx:212-216` volvió a quedar en rango: tiene hoy 262 líneas (215 al redactar este cierre; la
PR #214, d-23, lo amplió el 2026-12-29).
