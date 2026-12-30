# Issue d-23 — Resultados: la generación en curso arriba como «En ejecución» y sus conteos subiendo (#97)

> **Estado:** ✅ cerrado (2026-12-29): revisado y probado por el responsable y mergeado en `main`
> con la PR #214 (`942fe4a`, 2026-12-29); evidencia en §13.3 y §13.4, cierre en §13.5.
> **Rama:** el `.md` original se mergeó a `main` (PR #179) y esta actualización con d-30 entró por
> la PR #209 (`13f3d7f`, 2026-12-29). La implementación va en la rama `issue_d-23`, creada desde
> `origin/main` `bfdab57` y **sin apilar** (F12-03, PR #212, y d-30, PR #213, ya estaban
> mergeados; el flujo apilado de §7.3 no hizo falta, indicación del responsable); se mergeó en
> `main` con la PR #214 (`942fe4a`, 2026-12-29). La rama de este cierre
> (`docs/cierre-d-13-d-24-a-d-29`) solo actualiza la documentación.
> **Numeración:** d-23. **NO consume** d-30 (🔲 redactado en esta misma rama de docs: es la base
> compartida que este issue consume; el siguiente libre es d-31), ni d-24..d-29 (ya redactados
> en `main`).
> **Prioridad:** media-alta — es la issue #97 de GitHub y el caso que reportó el responsable
> (la generación en curso no se ve en Resultados; los conteos no suben y una fallida muestra
> «—»).
> **Depende de:** F12-03 (backend) 🔲 — `summary` publicado como conteos de lo persistido por
> etapa (`backend/docs/prompts_fases/Fase 12/issue_f12-03_summary_publicado_por_etapa.md`).
> Sin F12-03 la fila en curso y el refresco manual funcionan, pero los conteos de una activa
> siguen «—» y una fallida también; no se simula ni se calcula el summary en el frontend (D-3).
> **Y de d-30** (frontend) 🔲 — `useManualRefresh` y el botón `RefreshButton` compartidos
> (`frontend/docs/issues/issue_d-30_refresco_manual_compartido.md`); no entregar la
> implementación de d-23 antes de que d-30 esté implementado y mergeado en `main`.
> **Tipo:** frontend (Resultados: orden, refresco manual con el botón compartido, tabla,
> filtro compartido de estados y tests); sin cambios de backend, sin contrato, sin dependencias
> nuevas.
> **Relacionado en GitHub:** **#97** (CLOSED, «hacer que en la tabla de generaciones de la vista
> Resultados tambien aparezca como en ejecución y vaya subiendo los resultados parciales»).
> **Interpretación de #97 (actualizada 2026-12-29):** «vaya subiendo los resultados parciales»
> se cumple **al refrescar** con el botón «Actualizar» (un GET de la lista por clic): el
> responsable decidió (2026-12-29, chat) homogeneizar Resultados con el Historial de
> generaciones y **sin sondeo automático**; se reemplazan D-2 y D-6. La fila activa sí se ve
> siempre arriba (D-1).
> **Nota de uso:** §2 está verificado sobre `origin/main` `4bfa331` el 2026-12-29 en las
> secciones de frontend tocadas; las refs de backend se conservan de la verificación del
> 2026-12-27 (no cambia su comportamiento en este issue). Quien implementa contrasta §2 con el
> árbol vivo y con una corrida local antes de tocar — incluida la verificación de estados de
> §5.6, obligatoria —; si algo no coincide, lo anota en §13 y lo consulta, no lo corrige en
> silencio. Sin sistema de fases (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive
> solo en esta cabecera.
> **Decisiones (2026-12-27; D-2 y D-6 cambiadas el 2026-12-29):** D-1 y D-3 fijadas por #97;
> D-4 (quitar «En espera» del filtro), D-5 (omitir activas en «Eliminar todo») y D-7 (acciones
> de fila como en el Historial: cancelar disponible, eliminar bloqueado) confirmadas en chat;
> D-2 (refresco manual con el botón compartido, sin sondeo) y D-6 (mecanismo: `useManualRefresh`
> + `RefreshButton` de d-30) reemplazan las decisiones de sondeo del 2026-12-27 por decisión
> del responsable (2026-12-29, chat); sin decisiones abiertas.

## 1. Qué hay que hacer (resumen ejecutivo)

En «Resultados» (`/results`, `HistoryPage`), sobre la tabla «Generaciones»:

1. **La fila en curso se ve arriba (D-1).** Las generaciones activas (`pending` /
   `in_progress`) se pintan en las primeras filas de la tabla, antes de paginar, conservando
   el orden elegido dentro de cada grupo. Hoy una generación en ejecución queda al final —el
   orden por defecto es «Fecha de término» descendente y los `completedAt` nulos van últimos—
   y con la página de 5 filas no aparece hasta que termina.
2. **La vista se refresca a mano, como el Historial de generaciones (D-2).** Se carga al
   montar (con la caché y la revalidación de siempre) y se vuelve a pedir solo al pulsar el
   botón «Actualizar» compartido con el Historial (D-6, piezas de d-30): un GET de la lista
   por clic, con la misma animación (icono girando + barra indeterminada, mínimo 400 ms), el
   botón deshabilitado mientras consulta y las filas visibles atenuadas. No hay sondeo ni
   temporizadores: sin pulsar, la tabla no cambia (aunque haya una generación en curso) y en
   reposo no hay ninguna petición extra.
3. **Conteos parciales (D-3).** Las columnas HU/RF/CP ya salen de `summary`
   (`executionDetail.ts:5-18`); con F12-03 publicado por etapa, los conteos de la fila en
   curso se ven al refrescar y suben con lo publicado al cerrar P1, P2, P4 y P6, y una
   generación `failed` muestra lo persistido en vez de «—». El frontend no calcula conteos a
   partir de las etapas (d-03 §5.2 lo descartó).
4. **Estados verificados y filtro limpio (D-4).** Hoy la opción «En espera» del filtro «Estado»
   no puede devolver filas: `queued` solo existe entre la respuesta de `POST /generations` y
   el arranque de la tarea en segundo plano, y la interfaz impide iniciar otra generación
   mientras hay una activa (`GenerationPage.tsx:47-52,94`); no hay cola. Se verifica en local
   (§5.6) y se retira «En espera» de las opciones de filtro de las dos listas de generaciones
   (confirmado por el responsable el 2026-12-27: en las etapas «En espera» sí ocurre; en los
   filtros de las listas de generaciones no).
5. **Acciones de fila como en el Historial de generaciones (D-5, D-7).** En Resultados se
   añade «Cancelar generación» para filas activas (mismo diálogo compartido y «Cancelando…»),
   «Eliminar» queda deshabilitado mientras la fila esté activa (hoy llama al DELETE y devuelve
   409), «Ver resultados» sigue disponible como «Ver pipeline» en el Historial (abre la ficha,
   que en una activa avisa que el seguimiento está en Generación) y «Eliminar todo» omite las
   activas e informa cuántas omitió. «Descargar» no se toca: queda pendiente de evaluar en otra
   issue (#27).

No cambia el resto de las vistas (Generación, Historial de generaciones, Documentos, Ajustes)
ni la ficha de Trazabilidad (`/results/:id` sigue sin abrir generaciones activas).

## 2. Contexto del problema (qué hace hoy el código)

### 2.1 Por qué la generación en curso no se ve en Resultados

- `HistoryPage` carga con `useExecutions` (`history/hooks/useExecutions.ts:22-33`):
  `historyService.listExecutions` → `generationService.listGenerations(100)` →
  `GET /generations?limit=100` (`historyService.ts:17-23`; `generationService.ts:188-198`).
  El backend devuelve todas, **incluidas las activas**: `list_generations` solo filtra si se
  pasa `status` (`backend/ai_service/services/generations.py:173-188`;
  `repositories/supabase_generations.py:106-141`).
- **No hay sondeo ni botón «Actualizar»:** `useAsyncData` se llama sin `refreshInterval`
  (`useExecutions.ts:23-32`); la lista solo se pide al montar (y al pulsar «Reintentar» si
  falla). Tampoco hay botón de refresco: el Historial de generaciones sí lo tiene
  (`GenerationListCard.tsx:252-268`, `GenerationsPage.tsx:36-58,114`) y tampoco sondea
  (d-01-v2), por lo que este issue lleva el mismo botón compartido a Resultados (D-2, D-6;
  piezas en d-30). Con la vista abierta, la fila nunca pasa a «Completada» ni aparecen
  conteos hasta refrescar.
- **Orden:** el orden por defecto es «Fecha de término» descendente (`history/constants.ts:13`;
  `useHistoryQuery.ts:22-42`) y `sortRecords` deja los `completedAt` nulos al final en ambos
  sentidos (`historyQuery.ts:36-44,89-96,113-119`). Una generación en curso tiene
  `completedAt: null` → queda la última. Con la página por defecto de 5 filas
  (`history/constants.ts:9-10`; `useHistoryQuery.ts:26`), si hay 5 o más terminadas la activa cae en
  una página posterior: solo se ve al terminar, cuando gana `completedAt` y sube al primer
  puesto.
- En el Historial de generaciones (`/generations`) sí se ve arriba porque ordena por
  `createdAt` descendente (`generationListQuery.ts:20-36`), no por fecha de término.
- La ficha de Trazabilidad (`/results/:id`) sigue bloqueando generaciones activas a propósito
  (`TraceabilityPage.tsx:41-42,102-106`, d-03 D-2): este issue no la toca.

### 2.2 Por qué los conteos no suben: `summary` solo se escribe al cerrar

- Las columnas HU/RF/CP salen de `summary` (`executionDetail.ts:5-18`;
  `ExecutionHistoryTableCard.tsx:70,120-146`; `count = (v) => v ?? "—"`).
- `summary` es `null` mientras la generación corre y también en `failed`
  (`backend/ai_service/schemas/generations.py:115-121`;
  `backend/ai_service/services/pipeline_runs.py:109-120`), como documenta el YAML
  (`backend/docs/openapi.yaml:1318-1320`) y fija d-03 §5.2.
- El issue F12-03 (backend, misma tanda) cambia eso: `summary` pasa a publicarse al cerrar
  cada etapa que persiste (P1, P2, P4, P6) y en todo cierre; este issue es su consumidor. Sin
  F12-03 no hay nada que «suba».
- Granularidad real (para no prometer de más): los conteos solo cambian al cerrar P1 (HU), P2
  (RF), P4 (clústeres) y P6 (CP), no dentro de P2 ni de P6 (F12-03 §1.2). Antes de P1 `summary`
  sigue `null` y se pinta «—». Se ven al pulsar «Actualizar» (D-2), no solos.

### 2.3 Qué estados existen, cuáles ocurren de verdad y con qué etiqueta

Las etiquetas ya están alineadas (`shared/components/statusConfig.ts:12-18`;
`generationMappers.ts:16-22`). Lo que pide el responsable es **verificar cuáles llegan a
verse**; el estado esperado del código es:

| Estado API | Etiqueta (chip) | ¿Ocurre en una generación? | Cuándo (código) |
|---|---|---|---|
| `queued` | «En espera» | solo transitorio (milisegundos) | lo escribe la creación (`repositories/in_memory.py:153`; RPC `create_generation`) y pasa a `running` en cuanto arranca la tarea en segundo plano (`services/pipeline_runs.py:164-173`); `POST /generations` devuelve `queued` (`test_generations_api.py:44`). No hay cola y la UI no deja iniciar otra mientras hay una activa (`GenerationPage.tsx:47-52,94`). Si el proceso muere entre medias, la recuperación de arranque lo cierra `failed`/`cancelled` (`pipeline_runs.py:204-214`). |
| `running` | «En ejecución» | sí, durante P1–P7 | `PipelineRunService.run` (`pipeline_runs.py:164-179`). Se ve en la vista Generación (sondeo 2 s, `useExecutionProgress.ts:9-37`) y en «Generaciones recientes» (sondeo si hay activas, `useRecentExecutions.ts:10-24`); en Resultados se arregla en este issue (arriba y refresco manual). |
| `completed` | «Completada» | sí | cierre sin etapa bloqueante fallida (`pipeline_runs.py:109-115`). |
| `failed` | «Fallida» | sí (etapa bloqueante con `StageError`, error interno, interrupción por reinicio) | `pipeline_runs.py:116-120,181-201,204-214`. |
| `cancelled` | «Cancelada» | sí (F9-05) | `POST /generations/{id}/cancel` deja `cancelled_at` y el pipeline cierra cooperativamente (`pipeline_runs.py:102-108`); con estado activo y `cancelled_at` la lista muestra «Cancelando…» (`generationMappers.ts:135-136`; `GenerationListCard.tsx:162-174`). |
| (etapas) `pending` | «En espera» | sí, y es normal | etapas que aún no arrancan; en una cancelada quedan `pending` a propósito (`orchestrator.py:51-69`). «Omitida» (`skipped`) = P3/P4 sin clustering, P7 no implementada o `stop_after` (`orchestrator.py:44-50,72-75`). |

Consecuencia para las listas: la opción «En espera» del filtro «Estado» de Resultados
(`ExecutionFiltersCard.tsx:69-82`) e Historial de generaciones (`GenerationsPage.tsx:227-242`)
sale de `STATUS_FILTER_OPTIONS` (`statusConfig.ts:36-43`) y hoy nunca devuelve filas de una
generación: se retira (D-4). El chip «En espera» (etapas y el instante `queued`) se conserva.

### 2.4 Acciones y selección de Resultados con filas activas

- `ExecutionHistoryTableCard` pinta por fila «Ver resultados», «Descargar» y «Eliminar»
  (`:204-245`). Ninguna acción mira el estado: «Eliminar» sobre una activa llama a
  `DELETE /generations/{id}` → 409 → «La generación sigue en curso y no se puede eliminar»
  (`HistoryPage.tsx:20-26`); «Ver resultados» abre la ficha que dice «Aún no hay resultados…»
  (`TraceabilityPage.tsx:102-106`).
- «Eliminar todo» (`ExecutionHistoryTableCard.tsx:277-284`; `HistoryPage.tsx:79-83`) intenta
  borrar también las activas. En el Historial de generaciones no: la fila activa tiene
  «Eliminar» deshabilitada con motivo (`GenerationListCard.tsx:127-132,383-384`) y
  «Eliminar todo» las omite y lo informa (`GenerationsPage.tsx:155-158`;
  `GenerationListCard.tsx:135-139,244-247`; `BulkActions.tsx:20-22,76-77,118-119`).
- El Historial de generaciones ofrece además «Cancelar» en la fila activa (`CancelAction`,
  `GenerationListCard.tsx:89-124`), que abre `ConfirmCancelGenerationDialog`
  (`ConfirmCancelGenerationDialog.tsx:22-30,55-71,111-144`), el mismo que usa la vista de
  ejecución; Resultados no tiene hoy esa acción.
- Mientras las activas no se veían arriba esto apenas se notaba; con D-1 quedan a la vista y
  seleccionables.

### 2.5 Restricciones del repo que la implementación debe respetar

- Tests existentes que fijan la conducta actual y cambiarán: `historyQuery.test.ts:94-110`
  (nulos al final), `ExecutionHistoryTableCard.test.tsx:124-160,213-310` (vacío, filas, «—» y
  acciones), `useExecutions.test.ts:32-97`. Se listan en §7.1.
- **Sin sondeo; refresco manual:** cada clic de «Actualizar» pide la lista completa
  (`GET /generations?limit=100`: ~0,7–1 MB por respuesta; el fixture
  `generation-completed-clustering.json` mide 10,5 KB por generación). Es aceptable porque es
  una acción explícita del usuario; no repetirla con temporizador (sin `refreshInterval`).
- `useAsyncData` (`shared/hooks/useAsyncData.ts:27-43,91-160,171-181,183-192`) ya trae
  `isFetching` (`:186`), `reload` (`:139`), `mutate` (`:171-181`) y datos previos
  (`keepPreviousData`); no se toca. El botón se deshabilita con `isFetching || isRefreshing`
  para no lanzar peticiones solapadas.
- `useManualRefresh` y `RefreshButton` salen de `d-30` (`shared/hooks/useManualRefresh.ts` y
  `shared/components/RefreshButton.tsx`); este issue solo los consume. Hoy viven en
  `GenerationsPage.tsx:35-58,114` y `GenerationListCard.tsx:252-268`, y su comportamiento
  visible (etiquetas, icono, animación de 400 ms, deshabilitado) no cambia.
- `isActiveStatus` (`generationMappers.ts:131-132`) no está exportado por el barrel de
  `generation` (`features/generation/index.ts:1-22`); si Resultados lo usa para D-1, exportarlo
  allí (precedente: las funciones puras de `stageDetail`). `POLL_INTERVAL_MS` ya no hace falta
  en este issue.
- No se toca la decisión de d-01-v2 (Historial de generaciones sin sondeo: se carga al montar
  y con «Actualizar», `GenerationsPage.tsx:114,290`) ni su comportamiento visible; d-30 mueve
  su hook y su botón a `shared/` sin cambio observable.
- CI: `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage`,
  `npm run perf:check` (`vitest.config.ts:10-29`; `frontend/scripts/perf-budget.mjs:31-34`).

## 3. Objetivos medibles

1. Con una generación en ejecución y 5 o más terminadas, la fila activa es la primera de la
   tabla de Resultados (página 1) con el chip «En ejecución», sin tocar filtros ni orden; las
   demás filas conservan el orden elegido.
2. Con la vista abierta y una generación en curso, al pulsar «Actualizar» se hace **un** GET
   de la lista y la fila activa trae el estado y los conteos del `summary` publicado (F12-03);
   al terminar, una nueva pulsación la pasa a «Completada» / «Fallida» / «Cancelada» con su
   fecha de término y conteos finales, y se recoloca según el orden. Sin pulsar, los datos
   mostrados no cambian.
3. Sin pulsar «Actualizar» la vista no hace peticiones extra: 1 petición al montar (2 con
   revalidación de caché) y 0 peticiones durante 30 s de inactividad, haya o no activas;
   ningún temporizador de sondeo.
4. El botón «Actualizar» de Resultados es el componente compartido de d-30, con el mismo
   comportamiento que en Historial: etiqueta «Actualizar» / «Actualizando…», icono girando,
   barra indeterminada, `aria-busy` en la tabla, mínimo 400 ms, deshabilitado mientras
   consulta; conserva filtros, orden, página y selección.
5. El filtro «Estado» ya no ofrece «En espera» en Resultados ni en Historial de generaciones
   (D-4); el resto de opciones no cambia.
6. Las filas activas ofrecen «Cancelar generación» (como el Historial de generaciones) y
   tienen «Eliminar» deshabilitado con su motivo; «Ver resultados» sigue disponible; «Eliminar
   todo» omite las activas e informa cuántas omitió (D-5, D-7).
7. La verificación de estados de §5.6 queda anotada en §13.1 con la corrida que la respalda.
8. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; cobertura de los umbrales de `vitest.config.ts`; presupuesto
   de `perf:check` sin cambios.

## 4. Alcance

**Dentro**

- `frontend/src/features/history/hooks/useExecutions.ts`: exponer `isFetching` en el retorno
  (ya viene de `useAsyncData`); sin sondeo; `remove` igual.
- `frontend/src/features/history/utils/historyQuery.ts`: partición estable de filas activas
  primero en `sortRecords` (D-1).
- `frontend/src/features/history/types.ts` y `history/utils/executionDetail.ts`: `cancelledAt`
  en `ExecutionRecord` y su mapeo en `toExecutionRecord` (D-7).
- `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx`: botón «Actualizar»
  con `RefreshButton` de `shared/` (d-30) como último hijo de `BulkActions` en `headerAction`
  (`isFetching`/`isRefreshing`/`onRefresh`), barra indeterminada + `aria-busy` + atenuado como
  el Historial; acción «Cancelar generación» en filas activas (D-7), «Eliminar» deshabilitado
  en activas con motivo, subtítulo «Cancelando…» en la celda Estado y `BulkActions` con el
  motivo/hint de lote (D-5).
- `frontend/src/features/history/pages/HistoryPage.tsx`: `useManualRefresh(isFetching, reload)`
  de `shared/` (d-30) y props de refresco a la tarjeta; «Eliminar todo» omite activas y lo
  informa (D-5); estado de cancelación y `ConfirmCancelGenerationDialog` con aviso y `reload()`
  (D-7).
- `frontend/src/shared/components/statusConfig.ts`: `STATUS_FILTER_OPTIONS` sin `pending`
  (D-4).
- `frontend/src/features/generation/index.ts`: exportar `isActiveStatus`,
  `ConfirmCancelGenerationDialog` y `CancelOutcome` (precedente: `stageDetail`); ya no hace
  falta exportar `POLL_INTERVAL_MS`.
- `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx`: ampliar la
  prop `generation` a `Pick<Generation, "id" | "documentName"> | null` (D-7); sin cambios de
  comportamiento.
- Tests de §7.1 y este `.md`.

**Fuera**

- Backend y F12-03 (otra rama): no se toca `summary`, el contrato ni `openapi.yaml`.
- La ficha de Trazabilidad (`TraceabilityPage`, `traceability/**`): sigue sin abrir activas;
  abrirla con resultados parciales es otro issue (§12).
- El Historial de generaciones (`GenerationsPage`, `GenerationListCard`, `useGenerationList`):
  no se le añade sondeo; solo cambia la opción compartida del filtro (D-4). La extracción de
  su `useManualRefresh` y su botón a `shared/` va en d-30, con resultado visible idéntico; el
  refactor de esos dos archivos no entra en este issue.
- Vistas Documentos, Generación, Ajustes; `generationService`, `BulkActions`, `DataTable`,
  `RowActionButton`, `StatusChip`, `useAsyncData` y las piezas nuevas de `shared/` que aporta
  d-30 (se consumen; si algo exigiera cambiarlas, anotarlo en §13 y consultar).
- La descarga de Resultados (sigue simulada, issue #27) y SSE/tiempo real
  (`GET /generations/{id}/events` 501; ver §12).
- `package.json`/lockfile, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`.

## 5. Diseño

### 5.1 Filas activas arriba (D-1)

- En `sortRecords` (`historyQuery.ts:51-121`), al final del cálculo, particionar de forma
  estable: primero las filas con `isActiveStatus(r.status)` (`pending`/`in_progress`), luego el
  resto, conservando en cada grupo el orden que ya salía del criterio (con su desempate
  `uploadedAt` desc y `id`, `:113-119`). Aplicarlo en `sortRecords` (no solo en el hook) hace
  que cualquier consumidor del orden lo herede y deja el cambio en una sola función.
  ```ts
  const sorted = [...records].sort(comparar…);           // como hoy
  return [...sorted.filter((r) => isActiveStatus(r.status)),
          ...sorted.filter((r) => !isActiveStatus(r.status))];
  ```
- Se aplica antes de `paginate` (`useHistoryQuery.ts:37-42`): la fila activa aparece en la
  página 0 aunque el usuario estuviera en otra; las activas cuentan en `totalCount`,
  `filteredRows` y el checkbox de cabecera como cualquier fila (`useHistoryQuery.ts:78-83`).
- No se cambia `DEFAULT_SORT` ni la dirección ni el criterio de nulos al final (d-03 D-1): el
  orden pedido por columna sigue gobernando el resto de filas, con las activas delante.
- La fecha de término y la duración de una fila activa siguen en «—» (`:90-110`); el chip de
  estado lo pinta `StatusChip` con el mapeo actual.

### 5.2 Refresco manual con el botón compartido (D-2; mecanismo D-6)

- **Comportamiento:** la lista se pide al montar la vista (con la caché y la revalidación de
  siempre, `cacheKey: "executions"`) y, mientras sigues en ella, solo al pulsar el botón
  «Actualizar»: **un** `GET /generations?limit=100` por clic, con las filas actuales visibles
  (`keepPreviousData`), la tabla atenuada y `aria-busy="true"`, el botón deshabilitado y con
  «Actualizando…» + icono girando + barra indeterminada durante la petición y un mínimo de
  400 ms desde el clic (`MIN_REFRESH_MS`). No hay sondeo, ni temporizadores, ni peticiones en
  reposo: si no pulsas, la tabla no cambia. No se pierden filtros, orden, página ni selección.
- **Mecanismo (D-6, piezas de d-30):** `HistoryPage` consume `useManualRefresh(isFetching,
  reload)` (`shared/hooks/useManualRefresh.ts`) y pasa `isFetching`, `isRefreshing` y
  `onRefresh` a `ExecutionHistoryTableCard`, que pinta `RefreshButton`
  (`shared/components/RefreshButton.tsx`) como último hijo de `BulkActions` dentro de
  `headerAction` (mismo sitio y aspecto que en el Historial, `GenerationListCard.tsx:252-268`).
  `useExecutions` expone `isFetching` (ya lo devuelve `useAsyncData`, `:186`) y el `reload`
  que ya usa para «Reintentar»; el botón queda `disabled={isFetching || isRefreshing}`.
- **Barra y atenuado:** como en el Historial (`GenerationListCard.tsx:409-413,433-439`),
  reservar 3 px sobre la tabla para la `LinearProgress` indeterminada
  (`aria-label="Actualizando generaciones"`) y aplicar `opacity` 0.6 + `pointerEvents: none`
  al contenedor mientras `isRefreshing`, para que el refresco se note también en Resultados.
- **Qué NO se hace:** no se introduce `refreshInterval` en `useExecutions`; no se consulta
  `getGeneration` por fila; no se añaden temporizadores (`setInterval`/`setTimeout` fuera del
  mínimo de animación de `useManualRefresh`). Alternativa descartada (D-2 anterior,
  2026-12-27): sondeo cada 2 s de las filas activas con `getGeneration`; el responsable lo
  reemplazó el 2026-12-29 para homogeneizar con el Historial.

### 5.3 Conteos: sin cambios de cálculo (D-3)

- `executionDetail.ts:5-18` ya mapea `huCount/rfCount/cpCount` desde `summary` (`null` si no
  hay) y la tabla pinta «—» con `count` (`ExecutionHistoryTableCard.tsx:70`) o el número.
  Con F12-03, al cerrar P1/P2/P4/P6 llegan los conteos; antes de P1 sigue «—». Se ven al
  pulsar «Actualizar» (D-2).
- No se derivan conteos de `stages[].runtime_info` (d-03 §5.2).

### 5.4 Filtro «Estado» sin «En espera» (D-4)

- Quitar `{ value: 'pending', label: 'En espera' }` de
  `STATUS_FILTER_OPTIONS` (`statusConfig.ts:36-43`). Lo consumen Resultados
  (`ExecutionFiltersCard.tsx:69-82`) e Historial de generaciones (`GenerationsPage.tsx:227-242`);
  ambas dejan de ofrecerla.
- Confirmada por el responsable (2026-12-27, chat): «en las etapas lo de en espera sí pasa,
  pero para los filtros de las listas no».
- No cambian `ExecutionStatus`, `STATUS_CONFIG`, `STATUS_LABEL` ni `StatusChip`: el chip «En
  espera» sigue existiendo para etapas y para `queued`.
- Sin migración de estado: los filtros arrancan en `DEFAULT_FILTERS` (`status: 'all'`).

### 5.5 Acciones de fila con generaciones activas (D-5, D-7)

Criterio: la fila de Resultados se comporta como la del Historial de generaciones
(`GenerationListCard.tsx:89-132,162-174,335-389`). El responsable lo confirmó el 2026-12-27:
«debería ser como en la tabla de acciones del de generations… que ahí se pueda cancelar y
aparezca la opción y mientras está ejecutándose la de borrar quede inactiva»; «Descargar» no
se toca (pendiente, #27).

- **Cancelar (D-7, nuevo en Resultados):** acción por fila «Cancelar generación»
  (`ExecutionHistoryTableCard.tsx:204-245`), habilitada solo si la fila está activa y sin
  cancelación pedida; deshabilitada con motivo si no está activa («Solo disponible mientras la
  generación está en curso»), si ya se pidió («Cancelando…») o con selección múltiple
  («Disponible solo con una generación a la vez»), como `CancelAction`
  (`GenerationListCard.tsx:89-124`). Al pulsarla se abre `ConfirmCancelGenerationDialog`
  (`ConfirmCancelGenerationDialog.tsx:22-30,55-71,111-144`) con `onSettled` → aviso (éxito, o
  «La generación ya no está en curso.» si el backend responde 404/`GENERATION_NOT_ACTIVE`) y
  `reload()` de la lista (que la vuelve a pedir una vez; ya sin sondeo, D-2); en la celda
  «Estado», subtítulo «Cancelando…» si hay `cancelledAt` y sigue activa
  (`GenerationListCard.tsx:162-174`).
  Para eso: `ExecutionRecord` gana `cancelledAt: string | null` (mapeado en `toExecutionRecord`,
  `executionDetail.ts:5-18`) y la prop `generation` del diálogo pasa a
  `Pick<Generation, "id" | "documentName"> | null` (hoy pide `Generation`; `ExecutionRecord`
  ya tiene `id` y `documentName`, `history/types.ts:3-19`).
- **Eliminar (D-7):** deshabilitado en fila activa con motivo «Solo disponible cuando la
  generación ha terminado» (como `GenerationListCard.tsx:127-132,383-384`). Hoy no mira el
  estado y llama al `DELETE` → 409 «La generación sigue en curso y no se puede eliminar»
  (`HistoryPage.tsx:20-26`); ese 409 es la regla del backend (`DELETE /generations/{id}` solo
  en estados finales, `repositories/generations.py:103-105`) y no se cambia.
- **Ver resultados (D-7):** sigue habilitado, como «Ver pipeline» en el Historial
  (`GenerationListCard.tsx:342-350`). En una activa abre la ficha con «Aún no hay resultados.
  El seguimiento en vivo está en la vista de Generación.» (`TraceabilityPage.tsx:102-106`),
  que no se cambia aquí (parciales en la ficha → §12).
- **Lote (D-5):** «Eliminar todo» (`ExecutionHistoryTableCard.tsx:277-284`;
  `HistoryPage.tsx:79-83`) calcula las seleccionadas terminadas, omite las activas y lo
  informa (aviso y hint), con el patrón de `GenerationsPage.tsx:155-158` y
  `GenerationListCard.tsx:135-139,244-247` (`BulkActions`: `deleteBlockedReason`,
  `deleteHint`, `BulkActions.tsx:20-22,76-77,118-119`); si todas las seleccionadas están
  activas, el botón queda deshabilitado con motivo. La selección y el checkbox de cabecera
  siguen abarcando las activas.
- **Descargar:** no se toca (hoy simulada); su comportamiento se evaluará en otra issue
  (#27).

### 5.6 Verificación de estados (obligatoria antes de tocar código)

Con backend local (`PIPELINE_STAGES=stub` y `PIPELINE_STUB_DELAY_*`, o real) y el SPA
(`npm run dev`), comprobar y anotar en §13.1:

1. `POST /generations` devuelve `status: queued` y el siguiente `GET /generations/{id}` ya
   devuelve `running` (el intervalo `queued` dura milisegundos).
2. En «Nueva generación» el envío queda deshabilitado mientras hay una activa y se ve el aviso
   «Hay una generación en curso («…»). Podrás iniciar otra cuando termine.»
   (`GenerationPage.tsx:47-52,94`).
3. En «Generaciones recientes» la fila nueva aparece «En ejecución»; «En espera» no se ve en
   reposo.
4. En Historial de generaciones, tras «Actualizar» con una activa, la fila sale «En ejecución»
   y arriba (orden `createdAt` desc).
5. En Resultados, antes de este issue, la fila activa queda al final y fuera de la primera
   página si hay 5+ terminadas (§2.1); después, primera con el chip y, al pulsar «Actualizar»,
   con su estado y conteos actuales; sin pulsar sigue como en la última carga.
6. Una cancelación muestra «Cancelando…» y luego «Cancelada» (al refrescar la lista; el
   `reload()` tras cancelar trae el estado en ese momento).
7. Una fallida (`PIPELINE_STUB_FAIL_AT_STAGE=p2`) muestra «Fallida»; tras F12-03, sus conteos
   persistidos (HU de P1) en vez de «—».
8. Anotar cualquier discrepancia (estado que no aparece, etiqueta rara, filtro sin efecto).
9. Con una activa, anotar qué acciones ofrece hoy cada vista antes del cambio (en Resultados,
   «Ver resultados» y «Eliminar» habilitados; en el Historial de generaciones, «Cancelar»
   disponible y «Eliminar» deshabilitado con motivo) y comprobar después que Resultados se
   comporta como el Historial (D-7).

### 5.7 Decisiones fijadas

| D | Decisión | Estado |
|---|---|---|
| D-1 | Las filas activas se pintan primero, antes de paginar, y conservan el orden elegido dentro de cada grupo. | Fijada (issue #97) |
| D-2 | La lista de Resultados se refresca a mano, como el Historial de generaciones: se carga al montar (como hoy) y se vuelve a pedir solo al pulsar «Actualizar» (un GET de la lista por clic); sin sondeo automático. | Cambiada por el responsable (2026-12-29, chat); reemplaza la «actualización sola mientras haya activas» del 2026-12-27 para homogeneizar con Historial |
| D-3 | Los conteos de la fila activa son los del `summary` que publica F12-03 por etapa; el frontend no calcula conteos desde las etapas; se ven al refrescar. | Fijada (issue #97; reafirma d-03 §5.2; matiz de refresco 2026-12-29) |
| D-4 | Se retira la opción «En espera» del filtro «Estado» de las dos listas de generaciones (`STATUS_FILTER_OPTIONS`); el chip «En espera» de las etapas y del instante `queued` se conserva. | Confirmada por el responsable (2026-12-27, chat) |
| D-5 | En Resultados, «Eliminar todo» omite las generaciones activas y lo informa (como en el Historial de generaciones); la selección y el checkbox siguen abarcando las activas. | Confirmada por el responsable (2026-12-27, chat) |
| D-6 | Refresco manual con las piezas compartidas de d-30 (`useManualRefresh` y `RefreshButton`, extraídas del Historial): mismo botón y animación (mínimo 400 ms), deshabilitado mientras consulta, filas atenuadas y `aria-busy`; sin temporizadores ni peticiones en reposo. | Cambiada por el responsable (2026-12-29, chat); sustituye el sondeo ligero de `getGeneration` |
| D-7 | En Resultados, las acciones de fila siguen el criterio del Historial de generaciones: se añade «Cancelar generación» para filas activas (mismo diálogo compartido, con «Cancelando…»); «Eliminar» queda deshabilitado mientras la fila esté activa; «Ver resultados» sigue disponible; «Descargar» no se toca (pendiente, #27). | Confirmada por el responsable (2026-12-27, chat) |

Nota: D-2 y D-6 se cambiaron el 2026-12-29 por decisión del responsable; la redacción anterior
(sondeo de las filas activas cada 2 s) queda superada y no debe implementarse.

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/history/hooks/useExecutions.ts` | Exponer `isFetching` en el retorno (viene de `useAsyncData`) además de `reload`; sin sondeo; `remove` igual |
| 2 | `frontend/src/features/history/utils/historyQuery.ts` | `sortRecords`: partición estable activas primero (D-1) al final de `:51-121` |
| 3 | `frontend/src/features/history/types.ts`, `frontend/src/features/history/utils/executionDetail.ts` | `ExecutionRecord.cancelledAt: string \| null` y su mapeo en `toExecutionRecord` (`generation.cancelledAt ?? null`) para «Cancelando…» y el bloqueo de acciones (D-7) |
| 4 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Botón «Actualizar» con `RefreshButton` de `shared/` (d-30) como último hijo de `BulkActions`, props `isFetching`/`isRefreshing`/`onRefresh`; barra indeterminada y `aria-busy`/atenuado como el Historial; acción «Cancelar generación» en filas activas (D-7); «Eliminar» deshabilitado con motivo en activas (D-7); subtítulo «Cancelando…» en la celda Estado; props de lote con motivo/hint (D-5) |
| 5 | `frontend/src/features/history/pages/HistoryPage.tsx` | `useManualRefresh(isFetching, reload)` de `shared/` (d-30) y props de refresco a la tarjeta; «Eliminar todo» omite activas e informa (D-5); estado de cancelación (`cancelTarget`/`cancelOpen`) y `ConfirmCancelGenerationDialog` con aviso y `reload()` (D-7) |
| 6 | `frontend/src/shared/components/statusConfig.ts` | `STATUS_FILTER_OPTIONS` sin `pending` (D-4); `STATUS_CONFIG`/`STATUS_LABEL` intactos |
| 7 | `frontend/src/features/generation/index.ts` | Exportar `isActiveStatus`, `ConfirmCancelGenerationDialog` y `CancelOutcome` (precedente `stageDetail`); sin `POLL_INTERVAL_MS` |
| 8 | `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx` | Prop `generation: Pick<Generation, "id" \| "documentName"> \| null` para aceptar también `ExecutionRecord` (ya los tiene); comportamiento intacto |
| 9 | `frontend/src/features/history/utils/historyQuery.test.ts` | Casos nuevos de partición (activas arriba, orden interno, con búsqueda); actualizar expectativas de `:94-110` si aplica |
| 10 | `frontend/src/features/history/hooks/useExecutions.test.ts` | `isFetching` en el retorno (pasa de `true` a `false`); sin sondeo: con una fila activa, avanzar el tiempo con fake timers no llama a `listExecutions` ni a `getGeneration`; `remove()` igual |
| 11 | `frontend/src/features/history/utils/executionDetail.test.ts` | `cancelledAt` mapeado; `null` si el backend no lo trae |
| 12 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` | Fila activa: «Cancelar» habilitado, «Cancelando…» deshabilitado con motivo, «Eliminar» deshabilitado con motivo, «Ver resultados» habilitado; hint/motivo de lote; botón «Actualizar»: habilitado llama `onRefresh`, con `isRefreshing` muestra «Actualizando…» deshabilitado y la barra, con `isFetching` deshabilitado sin barra |
| 13 | `frontend/src/features/history/pages/HistoryPage.test.tsx` | Refresco manual: clic en «Actualizar» llama a `reload` una vez y muestra «Actualizando…» + barra; con fake timers vuelve a «Actualizar» a los 400 ms; flujo de cancelación (diálogo, éxito, «ya no está en curso», error, recarga); «Eliminar todo» con activas; select sin «En espera» (D-4) |
| 14 | `frontend/src/features/history/components/ExecutionFiltersCard.test.tsx` | (D-4) opciones sin «En espera»; elegir «En ejecución» sigue filtrando |
| 15 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | (D-4) el select «Estado» no ofrece «En espera» (filtro compartido) |
| 16 | `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- Backend completo (`backend/**`): F12-03 va en `issue_f12-03`.
- `frontend/src/features/history/pages/TraceabilityPage.tsx` y `features/traceability/**`.
- El refactor de `frontend/src/features/generation/pages/GenerationsPage.tsx` y
  `components/GenerationListCard.tsx` a las piezas compartidas: va en d-30. Aquí solo se
  consumen `useManualRefresh` y `RefreshButton` ya existentes en `shared/`. Tampoco cambian
  `hooks/useGenerationList.ts`, `services/generationService.ts` ni
  `utils/generationListQuery.ts`.
- `frontend/src/shared/hooks/useManualRefresh.ts` y `shared/components/RefreshButton.tsx`
  (los crea d-30; se consumen sin modificar), `shared/components/{DataTable,BulkActions,
  RowActionButton,StatusChip}.tsx` y `shared/hooks/useAsyncData.ts` (si algo exigiera
  cambiarlos, anotarlo en §13 y consultar).
- `frontend/src/features/history/services/historyService.ts`: no cambia (el refresco es
  `reload` de `useAsyncData` sobre `listExecutions`).
- La descarga de Resultados (sigue simulada, #27): «Descargar» no cambia de comportamiento.
- `package.json`/`package-lock.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`.
- Documentos de otros issues (`frontend/docs/issues/*.md`), salvo d-30 en la misma rama de docs.

## 7. Pruebas

### 7.1 Automáticas (vitest + CI)

Comandos (desde `frontend/`):

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
npm run test
npm run test:coverage
npm run perf:check        # sobre el dist/ recién construido
```

Casos que deben cubrir los tests nuevos o ampliados (nombres orientativos):

- `historyQuery.test.ts`: con mezcla de `completed`, `failed`, `in_progress` y `pending`,
  `sortRecords` devuelve primero las activas (en su orden interno) y luego el resto con el
  criterio elegido; orden por `completedAt` con nulos al final se conserva para las no activas;
  con búsqueda activa la relevancia ordena dentro de cada grupo; `paginate` recibe el orden ya
  particionado.
- `useExecutions.test.ts`: `isFetching` es `true` mientras carga y `false` al terminar; sin
  sondeo: con una fila `in_progress` y `vi.useFakeTimers()`, avanzar 30 s no dispara ninguna
  llamada extra (ni `listExecutions` ni `getGeneration`); `reload()` sí vuelve a pedir la
  lista; `remove()` sigue funcionando; el caso de error de carga se conserva.
- `ExecutionHistoryTableCard.test.tsx`: fila activa ⇒ «Cancelar generación» habilitado,
  «Eliminar» deshabilitado con su motivo y «Ver resultados» habilitado; cancelación pedida
  (`cancelledAt` + activa) ⇒ «Cancelar» deshabilitado con motivo «Cancelando…» y subtítulo
  «Cancelando…» en Estado; con selección múltiple ⇒ «Cancelar» y «Ver resultados»
  deshabilitados; fila terminada ⇒ «Cancelar» deshabilitado con motivo; `BulkActions` con
  motivo/hint cuando hay activas seleccionadas; botón «Actualizar»: etiqueta «Actualizar»,
  clic llama `onRefresh`, con `isRefreshing` muestra «Actualizando…», está deshabilitado y
  aparece la `progressbar` «Actualizando generaciones», con `isFetching` (sin refresco) está
  deshabilitado sin barra; las filas inactivas se comportan como hoy.
- `HistoryPage.test.tsx`: clic en «Actualizar» llama a `reload` una vez y muestra
  «Actualizando…» deshabilitado + barra; con fake timers a los 400 ms vuelve a «Actualizar»
  habilitado y la barra desaparece; «Eliminar todo» con activas + terminadas seleccionadas
  llama a `deleteExecutions` solo con las terminadas e informa cuántas omitió; si todas son
  activas, el botón queda deshabilitado con motivo; flujo de cancelación: pulsar «Cancelar»
  abre `ConfirmCancelGenerationDialog` con el nombre del documento, confirmar llama a
  `generationService.cancelGeneration(id)`, muestra el aviso de éxito y recarga la lista; si
  el backend responde 404/`GENERATION_NOT_ACTIVE`, aviso «La generación ya no está en curso.»;
  si falla, el diálogo queda con el error (patrón de `GenerationsPage`,
  `GenerationsPage.test.tsx:289-342`).
- `executionDetail.test.ts`: `toExecutionRecord` mapea `cancelledAt` y deja `null` si la
  generación no lo trae.
- `ExecutionFiltersCard.test.tsx` y `GenerationsPage.test.tsx` (D-4): las opciones del select
  «Estado» son Todas, En ejecución, Completadas, Fallidas, Canceladas (sin «En espera»);
  elegir «En ejecución» filtra igual.
- Cobertura: no bajar los umbrales de `frontend/vitest.config.ts:10-29`; cubrir las ramas
  nuevas (activas/no activas, con/sin refresco, final/activa, motivo de lote).

### 7.2 Checklist manual (navegador)

Backend local de la rama `issue_f12-03` (stub o real) y SPA (`npm run dev`):

1. Dejar 5 o más generaciones terminadas y lanzar una nueva; ir a «Resultados»: la nueva está
   **primera** con el chip «En ejecución» y la fecha de término en «—».
2. Sin pulsar «Actualizar», esperar a que el backend cierre P1 (y termine): la tabla sigue
   igual (la fila en «En ejecución» y los conteos como estaban). Pulsar «Actualizar»: la
   tabla se atenúa, el botón muestra «Actualizando…», se ve la barra y la petición dura al
   menos 400 ms; al volver, la fila activa trae el estado y los conteos del `summary` (F12-03;
   HU al cerrar P1 y RF, clústeres y CP al cerrar P2, P4 y P6). Al terminar, una nueva
   pulsación la pasa a «Completada» en su lugar del orden, con fecha de término y duración.
3. Mira la pestaña Red: al entrar, 1 GET de la lista (2 si revalida caché); en reposo, 0
   peticiones durante 30 s, con o sin activas; cada clic en «Actualizar» hace exactamente 1
   GET de la lista (no `getGeneration` por fila).
4. Ordenar por «Documento» y por «Duración»: la activa sigue primera; el resto sigue el orden
   pedido. Filtrar por «En ejecución»: solo la activa. El filtro «Estado» ya no ofrece «En
   espera» (en Resultados y en Historial de generaciones).
5. Con una activa en Resultados: «Cancelar generación» habilitado, «Eliminar» deshabilitado
   con su motivo y «Ver resultados» habilitado (abre la ficha con el aviso); «Eliminar todo»
   con activas + terminadas borra solo las terminadas y el aviso dice cuántas activas se
   omitieron; si solo hay activas seleccionadas, queda deshabilitado con motivo.
6. Pulsar «Cancelar generación» en Resultados: se abre el diálogo compartido con el nombre
   del documento; al confirmar sale el aviso y se recarga la lista (1 GET): la fila muestra
   «Cancelando…» (y «Cancelar» deshabilitado); al pulsar «Actualizar» más tarde pasa a
   «Cancelada». Una fallida muestra «Fallida» y, con F12-03, sus conteos persistidos.
7. Cerrar y volver a abrir la vista con caché: se ve la última lista conocida y se revalida;
   los filtros y el orden elegidos siguen como hoy. Pulsar «Actualizar» con el botón
   deshabilitado por una carga en curso no lanza otra petición.
8. Comandos de §7.1 en verde; anotar el tamaño de la carga inicial (perf:check).

### 7.3 Orden de trabajo, commits y handoff

1. Prerrequisito: d-30 implementado y mergeado en `main` (deja `useManualRefresh` y
   `RefreshButton` en `shared/`, sin cambio visible en el Historial). La PR de docs de esta
   rama (`docs/d-23-d-30-refresco-compartido`) mergea este `.md` y el de d-30 antes de
   implementar.
2. F12-03: crear `issue_f12-03` desde `main` (que ya incluye d-30) e implementar F12-03
   primero, sin esperar su revisión (F12-03 §6.3).
3. Después crear `issue_d-23` **desde `issue_f12-03`** (apilada, no desde `main`: el `summary`
   por etapa aún no está mergeado), con `main` mergeado en ella si `issue_f12-03` se creó antes
   de que d-30 entrara a `main`; implementar este issue contra el backend de esa rama,
   actualizar este `.md` en sitio (cabecera 🟡, §10, §13 con la evidencia real) y empujarlo.
4. Dos PRs: F12-03 → `main`; d-23 contra `issue_f12-03` (o rebasada a `main` tras mergear
   F12-03). `git show --stat` de cada rama acotado a su §6: la rama de d-23 no toca backend.
5. El responsable revisa visualmente y cierra (✅); nadie cierra su propio issue. Si la
   revisión de F12-03 pide cambios, se rebasa `issue_d-23` sobre la nueva punta antes de
   seguir.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` e impleméntalo según su
tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-7. Parte de
`issue_f12-03` (ya implementada, sin esperar su merge) con `main` mergeado para traer d-30
(`useManualRefresh` y `RefreshButton` en `shared/`), haz primero la verificación de estados
de §5.6 y anótala en §13.1; al terminar actualiza el issue en sitio (cabecera a 🟡, checklist
§10, §13 con el output real de los comandos y del checklist manual) y devuélveme el
resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1..D-7 están fijadas en §5.7.

## 9. Riesgos

- **Tests con expectativas viejas:** `historyQuery.test.ts:94-110` (orden global de nulos al
  final), `ExecutionHistoryTableCard.test.tsx:124-160,213-310` (filas, «—» y acciones),
  `useExecutions.test.ts:32-97`. Fallan por diseño; se actualizan en el mismo commit.
- **La vista puede quedar desactualizada:** sin sondeo (D-2), una fila activa sigue en «En
  ejecución» y con los conteos de la última carga hasta que se pulsa «Actualizar»; es la
  decisión que homogeneiza con el Historial. El botón debe quedar visible y habilitado (salvo
  `isFetching`/`isRefreshing`) en todos los estados de la tarjeta, también con selección.
- **Peticiones solapadas:** el botón se deshabilita con `isFetching || isRefreshing` y
  `useManualRefresh` no debe lanzar otra recarga mientras la anterior siga en vuelo; sin
  `setInterval` ni temporizadores de sondeo. El mínimo de 400 ms lo maneja el hook de d-30
  (limpia su timeout al desmontar; probarlo con fake timers).
- **Regresión al tocar el Historial:** d-30 mueve su hook/botón a `shared/`; en d-23 no se
  tocan `GenerationsPage`/`GenerationListCard` y sus tests (`GenerationListCard.test.tsx`,
  18 tests; `GenerationsPage.test.tsx`, 22 tests) deben seguir en verde sin cambiar
  expectativas.
- **Carrera con eliminar:** `remove()` sigue usando `mutate` (`useExecutions.ts:36-55`); si
  entre tanto hubo un refresco, la fila borrada ya no está. No re-añadir ids nuevos al
  sustituir.
- **Cancelación duplicada:** reutilizar `ConfirmCancelGenerationDialog` y el patrón de
  `CancelAction` (D-7); no duplicar el diálogo ni sus textos. El diálogo hoy tipa
  `generation: Generation`; ampliar a `Pick<Generation, "id" | "documentName">` en vez de
  fabricar un `Generation` falso en Resultados.
- **Caché entre vistas:** `useAsyncData` guarda la última lista (`cacheKey: "executions"`,
  `useExecutions.ts:31`); al volver a Resultados se muestra lo último y se revalida. No romper
  eso.
- **Dependencia de F12-03:** sin él los conteos de una activa/fallida siguen «—»; los tests de
  d-23 usan mocks con `summary` parcial (no exigir F12-03 en CI), pero la prueba manual se
  hace contra `issue_f12-03` (backend de la rama apilada).
- **Dependencia de d-30:** si d-30 no está en `main`, no duplicar `useManualRefresh` ni el
  botón en Resultados; esperar su merge o mergear `main` en la rama apilada.
- **Cobertura:** al añadir el hook de refresco en la página y ramas nuevas, el umbral global
  puede caer; cubrir los caminos de §7.1.
- **Presupuesto:** d-23 no añade componentes, iconos ni dependencias nuevos (el botón ya lo
  aporta d-30); `perf:check` debe quedar igual (anotarlo).
- **Confusión «En espera» de etapas:** el chip de etapas no se toca; solo se quita la opción
  del filtro de listas de generaciones (D-4).

## 10. Criterios de cierre

- [x] En Resultados, una generación activa aparece en las primeras filas de la tabla (antes de
      paginar), con su chip, aunque haya 5+ terminadas y con cualquier orden elegido.
- [x] Resultados tiene el botón «Actualizar» con el componente compartido de d-30 y el mismo
      comportamiento que en Historial: 1 GET de la lista por clic, «Actualizando…»
      deshabilitado, icono girando + barra indeterminada, mínimo 400 ms, filas visibles
      atenuadas y `aria-busy`; conserva filtros, orden, página y selección.
- [x] Sin pulsar «Actualizar» no hay peticiones extra (0 durante 30 s, con o sin activas) y la
      tabla no cambia; al refrescar, la fila activa trae estado y conteos del `summary` de
      F12-03 (D-3) y al terminar pasa a su estado final con fecha de término y conteos; nada
      se calcula desde las etapas en el frontend.
- [x] Verificación de estados §5.6 corrida y anotada en §13.1.
- [x] D-5, D-6 y D-7 cubiertas por sus tests (lote, refresco manual y acciones por fila —
      cancelar, eliminar bloqueado, ver habilitado) y comprobadas en la checklist manual.
- [x] Tests de §7.1 actualizados y nuevos; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); sin backend, sin dependencias nuevas.
      Excepción: una línea en el dato de prueba de seis tests (§13.4, desvío 1).
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); rama
      `issue_d-23` empujada, creada desde `main` con F12-03 y d-30 ya mergeados; el responsable
      revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `4bfa331` (2026-12-29) |
|---|---|
| Vista Resultados | `frontend/src/features/history/pages/HistoryPage.tsx:20-39,47-55,74-105,138-171,174-200` · `app/HistoryRoute.tsx` |
| Carga y refresco manual | `frontend/src/features/history/hooks/useExecutions.ts:22-57` · `historyService.ts:17-23,29-44` · `generationService.ts:160-166,188-198,204-210` · `shared/hooks/useAsyncData.ts:27-43,91-160,171-181,183-192` · `generation/pages/GenerationsPage.tsx:36-58,114,290` · `generation/components/GenerationListCard.tsx:252-268` |
| Refresco manual compartido (d-30) | `shared/hooks/useManualRefresh.ts` (nuevo en d-30) · `shared/components/RefreshButton.tsx` (nuevo en d-30) · patrón actual `GenerationsPage.tsx:35-58,114` · `GenerationListCard.tsx:217-272,409-413,433-439` · `GenerationListCard.test.tsx:196-236` · `GenerationsPage.test.tsx:595-619` |
| Mapeo y orden | `frontend/src/features/history/utils/executionDetail.ts:5-18` · `historyQuery.ts:36-44,51-121,123-125` · `useHistoryQuery.ts:22-42,78-83` · `history/constants.ts:9-23` |
| Tabla | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:70,86-152,204-245,247-271,274-285,289-314,316-357` |
| Filtros y estados | `frontend/src/features/history/components/ExecutionFiltersCard.tsx:69-82` · `shared/components/statusConfig.ts:12-18,21-24,27-33,36-43` · `generation/services/generationMappers.ts:16-22,33-34,131-136` |
| Regla «una a la vez» y polling existente | `generation/pages/GenerationPage.tsx:47-52,94` · `generation/hooks/useRecentExecutions.ts:10-24` · `generation/hooks/useExecutionProgress.ts:9-12,36` |
| Historial de generaciones (patrón/precedente) | `generation/pages/GenerationsPage.tsx:155-158,227-242,290` · `generation/components/GenerationListCard.tsx:89-132,162-174,244-247,252-268,335,383-384` · `generation/utils/generationListQuery.ts:20-36` |
| Cancelación reutilizable (D-7) | `generation/components/ConfirmCancelGenerationDialog.tsx:22-30,55-71,111-144` · `generation/pages/GenerationsPage.tsx:136-139,279-316` · `generation/pages/ExecutionPage.tsx:27-28,491` · `history/types.ts:3-19` · `history/utils/executionDetail.ts:5-18` |
| Ficha de Trazabilidad (no se toca) | `frontend/src/features/history/pages/TraceabilityPage.tsx:41-42,102-106,108-121` |
| Backend (solo lectura) | `services/pipeline_runs.py:102-130,164-179,204-214` · `services/generations.py:46-82,173-188` · `services/results.py:22-35` · `repositories/supabase_generations.py:106-141` · `repositories/in_memory.py:153` · `docs/openapi.yaml:1318-1320,1347-1350` |
| Tests de la vista | `history/utils/historyQuery.test.ts:94-110` · `history/hooks/useExecutions.test.ts:32-97` · `history/components/ExecutionHistoryTableCard.test.tsx:124-160,213-310` · `history/pages/HistoryPage.test.tsx:106-466` · `history/components/ExecutionFiltersCard.test.tsx:37-84` · `generation/pages/GenerationsPage.test.tsx:70-165` |
| Componentes compartidos | `shared/components/BulkActions.tsx:9-26,76-77,95-124` · `RowActionButton.tsx:7-19,22-38` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` |
| Issue GitHub y backend dependiente | #97 (OPEN) · `backend/docs/prompts_fases/Fase 12/issue_f12-03_summary_publicado_por_etapa.md` (misma tanda) |

## 12. Pendientes para la serie (d-31+; NO en este issue)

- Abrir la ficha de Trazabilidad de una generación activa con resultados parciales (hoy avisa
  «Aún no hay resultados…»; el explorador y los 6 GET ya devuelven lo persistido).
- Sondeo automático o tiempo real (SSE, `GET /generations/{id}/events` sigue 501) para las
  listas de generaciones: descartado en d-23 (2026-12-29) para homogeneizar con el Historial
  (botón «Actualizar»); si se retoma, va en issue aparte (backend + frontend).
- Conteos intra-etapa de P2 y P6 (requiere cambiar la persistencia al vuelo; D-F7-2/D-F7-7).
- Descarga de Resultados: hoy simulada; el comportamiento de «Descargar» se evaluará y
  redactará en otra issue (pedido del responsable, 2026-12-27; ver #27).
- Estado `queued` real con cola de trabajos (semillero de Fase 1 §8: «cola de trabajos con
  worker dedicado»): si llega, la opción «En espera» del filtro vuelve.

El siguiente número libre tras esta tanda (d-23 actualizada y d-30) es d-31.

## 13. Estado de implementación

✅ Cerrado (2026-12-29). Implementado en la rama `issue_d-23`, creada desde `origin/main` `bfdab57`
(F12-03 y d-30 ya mergeados); revisado y probado por el responsable y mergeado en `main` con la
PR #214 (`942fe4a`, 2026-12-29).

### 13.1 Contraste de §2 y verificación de estados (§5.6)

**Entorno.** Backend de `main` (código real de API, servicios, orquestador y `summary` por etapa) con
los repositorios en memoria del repo, para no escribir en el Supabase real de `backend/.env`. Las
etapas son los stubs; como no persisten filas, el arnés añade 3 HU en P1, 7 RF en P2, 2 clústeres en
P4 y 11 CP en P6, y libera cada etapa a mano. SPA: build de producción servido con `vite preview`,
en Chrome headless. No se probó con LLM ni Supabase reales.

Antes de tocar código, sobre el build de `main`, con 6 terminadas y una activa:

| §5.6 | Resultado |
|---|---|
| 1 | ✅ `POST` → `queued`; el `GET` siguiente → `running` (39 ms entre ambos) |
| 2 | ✅ «Generar casos de prueba» deshabilitado; su tooltip: «Hay una generación en curso («doc-6.txt»). Podrás iniciar otra cuando termine.» |
| 3 | ✅ En «Generaciones recientes» sale «En ejecución»; «En espera» no aparece |
| 4 | ✅ En el Historial, tras «Actualizar», primera y «En ejecución». El filtro «En espera» no devuelve filas |
| 5 | ✅ En Resultados la activa era la última, en la página 2 y con «—» en los conteos; no había botón «Actualizar» |
| 6 | ✅ «En ejecución» + «Cancelando…»; al refrescar, «Cancelada» |
| 7 | ✅ Fallo en P2 → «Fallida» con 3 HU, 0 RF y 0 CP (F12-03) |
| 8 | Sin discrepancias de estados, etiquetas ni filtros |
| 9 | ✅ Resultados: «Ver», «Descargar» y «Eliminar» habilitados (el `DELETE` daba «La generación sigue en curso y no se puede eliminar.»). Historial: «Cancelar» habilitado y «Eliminar» deshabilitado |

La parte «después» de los puntos 5, 6 y 9 está en §13.3. §2 coincide con el árbol vivo salvo lo
que ya trajeron las dos dependencias: `summary` ya se publica por etapa y en `failed` (§2.2), y
`useManualRefresh` y el botón ya están en `shared/` (§2.5).

Matiz para la revisión: desde el cierre de P1, RF y CP de una activa muestran `0`, no «—». Es el
`summary` de F12-03 tal cual (D-3); «—» queda solo para antes de P1.

### 13.2 Output real de los comandos

Node 24.24.0 portable, fuera del repo: el Node 22.12.0 de la máquina no arranca vitest (d-30 §13.2).

```text
npm run lint            → sin avisos, exit 0
npm run build           → exit 0
npm run test -- --maxWorkers=6            → exit 0
  Test Files  89 passed (89)
       Tests  917 passed (917)
npm run test:coverage -- --maxWorkers=6   → exit 0
       Tests  917 passed (917)
  Statements   : 98.86% ( 3482/3522 )
  Branches     : 96.83% ( 2477/2558 )
  Functions    : 98.97% ( 1060/1071 )
  Lines        : 99.3% ( 3019/3040 )
npm run perf:check      → Dentro del presupuesto, exit 0
  TOTAL inicial: 6 archivos JS, 716.5 kB crudo / 224.2 kB gzip / 190.8 kB brotli
```

- 28 tests nuevos (`main`: 889). Carga inicial igual que en `main` (224.2 kB gzip).
- **Hubo corridas en rojo antes de esta.** Con la máquina más cargada, `test` dio 10 fallos y
  `test:coverage` 13: timeouts de 5 s y `useDownloadExecutions.test.ts`. Con `--testTimeout=20000`
  solo quedaron los 4 de ese archivo. Son las mismas pruebas, sin cambios de código entre medias.
- **`useDownloadExecutions.test.ts` (d-13) es inestable en máquinas lentas, también en `main`.** Su
  primer test congela `setTimeout`, y `buildResultsZip` lo usa para ceder el hilo si un tramo pasa de
  30 ms: entonces se cuelga y arrastra a los otros tres. En `main`, forzando un tramo lento, fallan
  los mismos 4. No se corrigió aquí (fuera de §6).

### 13.3 Checklist manual (§7.2)

Automatizada en Chrome headless con el entorno de §13.1. Falta la revisión visual del responsable.

| # | Resultado |
|---|---|
| 1 | ✅ La activa es la primera de 7, «En ejecución», con término, duración y conteos en «—» |
| 2 | ✅ Tras cerrar P1, 30 s sin pulsar y la fila no cambió. Al pulsar: «Actualizando…», deshabilitado, icono girando, barra, `aria-busy`, opacidad 0.6 y las 5 filas visibles; volvió a los 451 ms. Conserva selección y filtro. HU/RF/CP por etapa: 3/0/0 (P1) → 3/7/0 (P2) → 3/7/11 (P6) → «Completada» |
| 3 | ✅ 1 GET al entrar; 0 peticiones en 30 s con una activa y 0 en 5 s sin activas; 1 GET de la lista por clic y ninguno por fila |
| 4 | ✅ Por «Documento» y «Duración», en ambos sentidos, la activa sigue primera y el resto respeta el orden. «En ejecución» deja solo la activa. Sin «En espera» en las dos listas |
| 5 | ✅ «Cancelar» y «Ver resultados» habilitados (la ficha avisa); «Eliminar» deshabilitado con motivo. Lote de 1 activa + 2 terminadas: borra 2 y avisa «2 generaciones eliminadas. 1 en curso no se eliminó.». Solo activas: deshabilitado, «Todas las generaciones están en curso» |
| 6 | ✅ Diálogo con el documento, aviso y 1 GET; «Cancelando…» con «Cancelar» deshabilitado; al actualizar, «Cancelada». Una fallida en P2 muestra 3/0/0 |
| 7 | ✅ Al volver se ve la lista en caché mientras revalida, con el botón deshabilitado y sin barra; pulsarlo no lanza otra petición. El orden y los filtros se reinician al volver a entrar, como antes |
| 8 | ✅ Comandos en verde (§13.2); sin errores ni avisos en consola |

La pérdida de foco al deshabilitarse «Actualizar» (d-30 §13.3) se deja como está, por indicación del
responsable.

### 13.4 Cierre y desvíos

1. **Seis tests fuera de §6**, con una línea cada uno (`cancelledAt: null`): el campo es obligatorio
   en `ExecutionRecord` y sin él no compilan o no coinciden. Son `ConfirmDeleteDialog`,
   `ResultsDownloadDialog`, `useDownloadExecutions`, `useHistoryQuery`, `historyMisc` y
   `resultsExport`.
2. **Ancho mínimo de «Documento», de 240 a 208 px.** Con la cuarta acción la tabla pedía 1197 px y a
   1280 px solo hay 1182: aparecía scroll horizontal. Ahora pide 1165 y cabe. Este ajuste se hizo
   después de la checklist; tras él se repitieron los comandos de §13.2 y la medida de anchos, no el
   resto de la checklist.
3. **«Eliminar todo» avisa solo si omitió activas.** Sin omitidas sigue sin aviso, como antes.

```text
50f802b feat(frontend): d-23, muestra la generación en curso arriba en Resultados y permite actualizar y cancelar (#97)

 .../components/ConfirmCancelGenerationDialog.tsx   |   4 +-
 frontend/src/features/generation/index.ts          |   4 +-
 .../generation/pages/GenerationsPage.test.tsx      |  22 ++++
 .../components/ConfirmDeleteDialog.test.tsx        |   1 +
 .../components/ExecutionFiltersCard.test.tsx       |  18 +++
 .../components/ExecutionHistoryTableCard.test.tsx  | 142 +++++++++++++++++++-
 .../components/ExecutionHistoryTableCard.tsx       | 124 ++++++++++++++++--
 .../components/ResultsDownloadDialog.test.tsx      |   1 +
 .../history/hooks/useDownloadExecutions.test.ts    |   1 +
 .../features/history/hooks/useExecutions.test.ts   |  43 +++++++
 .../src/features/history/hooks/useExecutions.ts    |   4 +-
 .../features/history/hooks/useHistoryQuery.test.ts |   1 +
 .../features/history/pages/HistoryPage.test.tsx    | 143 ++++++++++++++++++++-
 .../src/features/history/pages/HistoryPage.tsx     |  63 +++++++--
 frontend/src/features/history/types.ts             |   2 +
 .../features/history/utils/executionDetail.test.ts |   6 +
 .../src/features/history/utils/executionDetail.ts  |   1 +
 .../src/features/history/utils/historyMisc.test.ts |   1 +
 .../features/history/utils/historyQuery.test.ts    |  50 +++++++
 .../src/features/history/utils/historyQuery.ts     |  10 +-
 .../features/history/utils/resultsExport.test.ts   |   1 +
 frontend/src/shared/components/statusConfig.ts     |   6 +-
 22 files changed, 621 insertions(+), 27 deletions(-)
```

El commit de documentación toca solo este `.md`.

### 13.5 Revisión y cierre (2026-12-29)

El responsable confirmó en chat (2026-12-29) que revisó y probó d-23 en local y pasa; la
implementación ya estaba en `main` con la PR #214 (`942fe4a`, 2026-12-29), que cerró la issue #97 de
GitHub (CLOSED). También atiende la issue #206 de GitHub («Ordenar la tabla de la vista de
'Resultados'»: «Hacer aparecer los más recientes primeros»), que se cierra con la PR #211
(`Closes #206`): las filas activas quedan arriba y el resto sigue por «Fecha de término» descendente,
por lo que una generación recién lanzada ya no cae al final de la tabla. Este cierre es documental:
cabecera a ✅ y §13; sin cambios de código. Límites que
no bloquean: la pérdida de foco al deshabilitarse «Actualizar» se deja como está, por indicación del
responsable (§13.3, heredada de d-30 §13.3); los pendientes de §12 siguen fuera de este issue.
