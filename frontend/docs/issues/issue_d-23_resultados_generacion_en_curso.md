# Issue d-23 — Resultados: la generación en curso arriba como «En ejecución» y sus conteos subiendo (#97)

> **Estado:** 🔲 redactado (2026-12-27; pendiente de implementar).
> **Rama:** este `.md` (y el de F12-03) vive en la rama de docs `issue_d-23` (base
> `origin/main` `546dec6`), empujada a `origin/issue_d-23` con PR solo de documentación →
> `main`, y se mergea a `main` antes de implementar. La implementación va en una rama
> `issue_d-23` nueva creada **desde `issue_f12-03`** (rama apilada: F12-03 puede estar aún en
> revisión), no desde `main`; cuando F12-03 se mergee, se rebasa sobre `main`. Detalle en
> §7.3.
> **Numeración:** d-23. **NO consume** d-22 (ya en `main`, ✅) ni números anteriores; el
> siguiente libre es d-24. Comprobado el 2026-12-27 en todas las ramas remotas y locales
> (`git ls-tree --name-only <rama> frontend/docs/issues/`): no existe d-23.
> **Prioridad:** media-alta — es la issue #97 de GitHub y el caso que reportó el responsable
> (la generación en curso no se ve en Resultados; los conteos no suben y una fallida muestra
> «—»).
> **Depende de:** F12-03 (backend) 🔲 — `summary` publicado como conteos de lo persistido por
> etapa (`backend/docs/prompts_fases/Fase 12/issue_f12-03_summary_publicado_por_etapa.md`).
> Sin F12-03 la fila en curso y el sondeo funcionan, pero los conteos de una activa siguen
> «—» y una fallida también; no se simula ni se calcula el summary en el frontend (D-3).
> **Tipo:** frontend (Resultados: hook de datos, orden, tabla, filtro compartido de estados y
> tests); sin cambios de backend, sin contrato, sin dependencias nuevas.
> **Relacionado en GitHub:** **#97** (OPEN, «hacer que en la tabla de generaciones de la vista
> Resultados tambien aparezca como en ejecución y vaya subiendo los resultados parciales»).
> **Nota de uso:** §2 está verificado sobre `origin/main` `546dec6` el 2026-12-27. Quien
> implementa contrasta §2 con el árbol vivo y con una corrida local antes de tocar — incluida
> la verificación de estados de §5.6, obligatoria —; si algo no coincide, lo anota en §13 y lo
> consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones (2026-12-27):** D-1..D-3 fijadas por #97; D-4 (quitar «En espera» del filtro),
> D-5 (omitir activas en «Eliminar todo»), D-6 (sondeo de la fila activa) y D-7 (acciones de
> fila como en el Historial: cancelar disponible, eliminar bloqueado) confirmadas en chat; sin
> decisiones abiertas.

## 1. Qué hay que hacer (resumen ejecutivo)

En «Resultados» (`/results`, `HistoryPage`), sobre la tabla «Generaciones»:

1. **La fila en curso se ve arriba (D-1).** Las generaciones activas (`pending` /
   `in_progress`) se pintan en las primeras filas de la tabla, antes de paginar, conservando
   el orden elegido dentro de cada grupo. Hoy una generación en ejecución queda al final —el
   orden por defecto es «Fecha de término» descendente y los `completedAt` nulos van últimos—
   y con la página de 5 filas no aparece hasta que termina.
2. **La vista se actualiza sola (D-2).** Mientras la lista tenga alguna fila activa se
   consulta cada 2 s (el `POLL_INTERVAL_MS` de la casa) solo el estado de la(s) activa(s); al
   terminar, una recarga completa única trae estado final, fecha de término y `summary`
   finales. Sin activas no hay ninguna petición extra (cero sondeo en reposo).
3. **Conteos parciales (D-3).** Las columnas HU/RF/CP ya salen de `summary`
   (`executionDetail.ts:13-15`); con F12-03 publicado por etapa, los conteos de la fila en
   curso suben al cerrar P1, P2, P4 y P6, y una generación `failed` muestra lo persistido en vez
   de «—». El frontend no calcula conteos a partir de las etapas (d-03 §5.2 lo descartó).
4. **Estados verificados y filtro limpio (D-4).** Hoy la opción «En espera» del filtro «Estado»
   no puede devolver filas: `queued` solo existe entre la respuesta de `POST /generations` y
   el arranque de la tarea en segundo plano, y la interfaz impide iniciar otra generación
   mientras hay una activa (`GenerationPage.tsx:48-50,112`); no hay cola. Se verifica en local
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
  `GET /generations?limit=100` (`historyService.ts:14,24-30`; `generationService.ts:188-198`).
  El backend devuelve todas, **incluidas las activas**: `list_generations` solo filtra si se
  pasa `status` (`backend/ai_service/services/generations.py:173-188`;
  `repositories/supabase_generations.py:106-141`).
- **No hay sondeo:** `useAsyncData` se llama sin `refreshInterval` (`useExecutions.ts:23-32`);
  la lista solo se pide al montar (y al pulsar «Reintentar»). Con la vista abierta la fila
  nunca pasa a «Completada» ni aparecen conteos.
- **Orden:** el orden por defecto es «Fecha de término» descendente (`history/constants.ts:13`;
  `useHistoryQuery.ts:22-42`) y `sortRecords` deja los `completedAt` nulos al final en ambos
  sentidos (`historyQuery.ts:36-44,89-96,113-119`). Una generación en curso tiene
  `completedAt: null` → queda la última. Con la página por defecto de 5 filas
  (`history/constants.ts:9-10`; `useHistoryQuery.ts:26`), si hay 5 o más terminadas la activa cae en
  una página posterior: solo se ve al terminar, cuando gana `completedAt` y sube al primer
  puesto.
- En el Historial de generaciones (`/generations`) sí se ve arriba porque ordena por
  `createdAt` descendente (`generationListQuery.ts:22-36`), no por fecha de término.
- La ficha de Trazabilidad (`/results/:id`) sigue bloqueando generaciones activas a propósito
  (`TraceabilityPage.tsx:41-42,102-106`, d-03 D-2): este issue no la toca.

### 2.2 Por qué los conteos no suben: `summary` solo se escribe al cerrar

- Las columnas HU/RF/CP salen de `summary` (`executionDetail.ts:5-18`;
  `ExecutionHistoryTableCard.tsx:66,116-143`; `count = (v) => v ?? "—"`).
- `summary` es `null` mientras la generación corre y también en `failed`
  (`backend/ai_service/schemas/generations.py:115-121`;
  `backend/ai_service/services/pipeline_runs.py:109-120`), como documenta el YAML
  (`backend/docs/openapi.yaml:1318-1320`) y fija d-03 §5.2.
- El issue F12-03 (backend, misma tanda) cambia eso: `summary` pasa a publicarse al cerrar
  cada etapa que persiste (P1, P2, P4, P6) y en todo cierre; este issue es su consumidor. Sin
  F12-03 no hay nada que «suba».
- Granularidad real (para no prometer de más): los conteos solo cambian al cerrar P1 (HU), P2
  (RF), P4 (clústeres) y P6 (CP), no dentro de P2 ni de P6 (F12-03 §1.2). Antes de P1 `summary`
  sigue `null` y se pinta «—».

### 2.3 Qué estados existen, cuáles ocurren de verdad y con qué etiqueta

Las etiquetas ya están alineadas (`shared/components/statusConfig.ts:12-18`;
`generationMappers.ts:16-22`). Lo que pide el responsable es **verificar cuáles llegan a
verse**; el estado esperado del código es:

| Estado API | Etiqueta (chip) | ¿Ocurre en una generación? | Cuándo (código) |
|---|---|---|---|
| `queued` | «En espera» | solo transitorio (milisegundos) | lo escribe la creación (`repositories/in_memory.py:153`; RPC `create_generation`) y pasa a `running` en cuanto arranca la tarea en segundo plano (`services/pipeline_runs.py:164-173`); `POST /generations` devuelve `queued` (`test_generations_api.py:44`). No hay cola y la UI no deja iniciar otra mientras hay una activa (`GenerationPage.tsx:48-50,112`). Si el proceso muere entre medias, la recuperación de arranque lo cierra `failed`/`cancelled` (`pipeline_runs.py:204-214`). |
| `running` | «En ejecución» | sí, durante P1–P7 | `PipelineRunService.run` (`pipeline_runs.py:164-179`). Se ve en la vista Generación (sondeo 2 s, `useExecutionProgress.ts:9-37`) y en «Generaciones recientes» (sondeo si hay activas, `useRecentExecutions.ts:10-24`); en Resultados se arregla en este issue. |
| `completed` | «Completada» | sí | cierre sin etapa bloqueante fallida (`pipeline_runs.py:109-115`). |
| `failed` | «Fallida» | sí (etapa bloqueante con `StageError`, error interno, interrupción por reinicio) | `pipeline_runs.py:116-120,181-201,204-214`. |
| `cancelled` | «Cancelada» | sí (F9-05) | `POST /generations/{id}/cancel` deja `cancelled_at` y el pipeline cierra cooperativamente (`pipeline_runs.py:102-108`); con estado activo y `cancelled_at` la lista muestra «Cancelando…» (`generationMappers.ts:135-136`; `GenerationListCard.tsx:164`). |
| (etapas) `pending` | «En espera» | sí, y es normal | etapas que aún no arrancan; en una cancelada quedan `pending` a propósito (`orchestrator.py:51-69`). «Omitida» (`skipped`) = P3/P4 sin clustering, P7 no implementada o `stop_after` (`orchestrator.py:44-50,72-75`). |

Consecuencia para las listas: la opción «En espera» del filtro «Estado» de Resultados
(`ExecutionFiltersCard.tsx:69-82`) e Historial de generaciones (`GenerationsPage.tsx:229-244`)
sale de `STATUS_FILTER_OPTIONS` (`statusConfig.ts:36-43`) y hoy nunca devuelve filas de una
generación: se retira (D-4). El chip «En espera» (etapas y el instante `queued`) se conserva.

### 2.4 Acciones y selección de Resultados con filas activas

- `ExecutionHistoryTableCard` pinta por fila «Ver resultados», «Descargar» y «Eliminar»
  (`:198-239`). Ninguna acción mira el estado: «Eliminar» sobre una activa llama a
  `DELETE /generations/{id}` → 409 → «La generación sigue en curso y no se puede eliminar»
  (`HistoryPage.tsx:20-26`); «Ver resultados» abre la ficha que dice «Aún no hay resultados…»
  (`TraceabilityPage.tsx:102-106`).
- «Eliminar todo» (`ExecutionHistoryTableCard.tsx:272-279`) intenta
  borrar también las activas. En el Historial de generaciones no: la fila activa tiene
  «Eliminar» deshabilitada con motivo (`GenerationListCard.tsx:121-127,335,379-380`) y
  «Eliminar todo» las omite y lo informa (`GenerationsPage.tsx:155-158`;
  `GenerationListCard.tsx:130-134,244-245`; `BulkActions.tsx:20-22,76-77`).
- El Historial de generaciones ofrece además «Cancelar» en la fila activa (`CancelAction`,
  `GenerationListCard.tsx:84-118`), que abre `ConfirmCancelGenerationDialog`
  (`ConfirmCancelGenerationDialog.tsx:22-30,111-144`), el mismo que usa la vista de ejecución;
  Resultados no tiene hoy esa acción.
- Mientras las activas no se veían arriba esto apenas se notaba; con D-1 quedan a la vista y
  seleccionables.

### 2.5 Restricciones del repo que la implementación debe respetar

- Tests existentes que fijan la conducta actual y cambiarán: `historyQuery.test.ts:103-110`
  (nulos al final), `ExecutionHistoryTableCard.test.tsx:131-190,249-300` (filas, «—» y
  acciones), `useExecutions.test.ts:32-90`. Se listan en §7.1.
- **Sondeo ligero:** `GET /generations?limit=100` devuelve 100 generaciones con sus 7 etapas,
  `llm_runs` y `runtime_info` (~0,7–1 MB por respuesta; el fixture
  `generation-completed-clustering.json` mide 10,5 KB por generación); no repetirlo cada 2 s.
- `useAsyncData` (`shared/hooks/useAsyncData.ts:22-43,91-160`) ya trae sondeo con reintentos
  y pausa en pestaña oculta; `mutate` (`:171-181`) permite cambios locales sin volver a pedir.
- `isActiveStatus` (`generationMappers.ts:131-132`) y `POLL_INTERVAL_MS`
  (`useExecutionProgress.ts:9`) no están exportados por el barrel de `generation`
  (`features/generation/index.ts`); si Resultados los usa, exportarlos allí (precedente: las
  funciones puras de `stageDetail`).
- No se toca la decisión de d-01-v2 (Historial de generaciones sin sondeo: se carga al montar
  y con «Actualizar», `GenerationsPage.tsx:312`).
- CI: `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage`,
  `npm run perf:check` (`vitest.config.ts:10-29`; `frontend/scripts/perf-budget.mjs:31-34`).

## 3. Objetivos medibles

1. Con una generación en ejecución y 5 o más terminadas, la fila activa es la primera de la
   tabla de Resultados (página 1) con el chip «En ejecución», sin tocar filtros ni orden; las
   demás filas conservan el orden elegido.
2. Con la vista abierta, en ≤ 2 s tras cerrar P1, P2, P4 o P6 los conteos HU/RF/CP de la fila
   activa muestran los del `summary` publicado (F12-03); al terminar, la fila pasa a
   «Completada» / «Fallida» / «Cancelada» con su fecha de término y conteos finales, sin
   intervención del usuario.
3. Sin ninguna generación activa la vista no hace más peticiones que hoy: 1 petición al montar
   (2 con revalidación de caché) y 0 peticiones durante 30 s de inactividad.
4. Con una activa, cada ciclo de 2 s hace **1** petición de datos (no la lista completa de 100).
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

- `frontend/src/features/history/hooks/useExecutions.ts`: sondeo de las filas activas (D-2;
  mecanismo D-6).
- `frontend/src/features/history/utils/historyQuery.ts`: partición estable de filas activas
  primero en `sortRecords` (D-1).
- `frontend/src/features/history/types.ts` y `history/utils/executionDetail.ts`: `cancelledAt`
  en `ExecutionRecord` y su mapeo en `toExecutionRecord` (D-7).
- `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx`: acción «Cancelar
  generación» en filas activas (D-7), «Eliminar» deshabilitado en activas con motivo,
  subtítulo «Cancelando…» en la celda Estado y `BulkActions` con el motivo/hint de lote (D-5).
- `frontend/src/features/history/pages/HistoryPage.tsx`: «Eliminar todo» omite activas y lo
  informa (D-5); estado de cancelación y `ConfirmCancelGenerationDialog` con aviso y `reload()`
  (D-7).
- `frontend/src/shared/components/statusConfig.ts`: `STATUS_FILTER_OPTIONS` sin `pending`
  (D-4).
- `frontend/src/features/generation/index.ts`: exportar `isActiveStatus`, `POLL_INTERVAL_MS`,
  `ConfirmCancelGenerationDialog` y `CancelOutcome` (precedente: `stageDetail`).
- `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx`: ampliar la
  prop `generation` a `Pick<Generation, "id" | "documentName"> | null` (D-7); sin cambios de
  comportamiento.
- Tests de §7.1 y este `.md`.

**Fuera**

- Backend y F12-03 (otra rama): no se toca `summary`, el contrato ni `openapi.yaml`.
- La ficha de Trazabilidad (`TraceabilityPage`, `traceability/**`): sigue sin abrir activas;
  abrirla con resultados parciales es otro issue (§12).
- El Historial de generaciones (`GenerationsPage`, `GenerationListCard`, `useGenerationList`):
  solo cambia la opción compartida del filtro (D-4); no se le añade sondeo.
- Vistas Documentos, Generación, Ajustes; `generationService`, `BulkActions`, `DataTable`,
  `RowActionButton`, `StatusChip`.
- La descarga de Resultados (sigue simulada, issue #27) y SSE (`GET /events` 501).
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

### 5.2 Sondeo solo de las filas activas (D-2; mecanismo D-6)

- **Comportamiento:** con ≥ 1 fila activa en la lista, cada `POLL_INTERVAL_MS` (2000 ms) se
  refresca solo el estado de la(s) activa(s). Al recibir una fila en estado final se sustituye
  el registro, se reposiciona (ya no es activa) y se hace **una** recarga completa
  (`reload()` de `useAsyncData`) para traer fecha de término, error y `summary` finales; si ya
  no queda ninguna activa, el sondeo se detiene. Sin activas: 0 peticiones.
- **Mecanismo (D-6, confirmado por el responsable el 2026-12-27: «haz lo recomendado»):** pedir cada fila activa con `generationService.getGeneration(id)`
  (`generationService.ts:160-166`; es el GET de `useExecutionProgress`) y sustituir el registro
  con `toExecutionRecord` (`executionDetail.ts:5-18`) sobre la lista en memoria con `mutate`
  (`useAsyncData.ts:171-181`); un fallo transitorio no cambia el estado mostrado y se reintenta
  en el ciclo siguiente (el estado mostrado es siempre el del backend,
  `useExecutionProgress.ts:14-17`). El temporizador se cancela al desmontar y no debe haber dos
  peticiones en vuelo.
- Alternativas descartadas al elegir D-6: (a) `GET /generations?status=running&limit=100`
  (1 petición por ciclo, solo activas; ojo: no devuelve `queued`, así que una fila `pending`
  no aparece hasta pasar a `running`) y recarga completa cuando devuelve vacío; (b) sondeo de
  la lista completa usando `refreshInterval` de `useAsyncData`
  (`refreshInterval: (recs) => recs.some((r) => isActiveStatus(r.status)) ? POLL_INTERVAL_MS : undefined`,
  patrón `useRecentExecutions.ts:10-24`): lo más simple, pero ~0,7–1 MB por ciclo con 100
  filas.
- El sondeo convive con `remove()` (`useExecutions.ts:36-52`), que sigue usando `mutate`; si
  entre tanto hubo recarga, la fila borrada ya no está.

### 5.3 Conteos: sin cambios de cálculo (D-3)

- `executionDetail.ts:5-18` ya mapea `huCount/rfCount/cpCount` desde `summary` (`null` si no
  hay) y la tabla pinta «—» con `count` (`ExecutionHistoryTableCard.tsx:66`) o el número.
  Con F12-03, al cerrar P1/P2/P4/P6 llegan los conteos; antes de P1 sigue «—».
- No se derivan conteos de `stages[].runtime_info` (d-03 §5.2).

### 5.4 Filtro «Estado» sin «En espera» (D-4)

- Quitar `{ value: 'pending', label: 'En espera' }` de
  `STATUS_FILTER_OPTIONS` (`statusConfig.ts:36-43`). Lo consumen Resultados
  (`ExecutionFiltersCard.tsx:69-82`) e Historial de generaciones (`GenerationsPage.tsx:229-244`);
  ambas dejan de ofrecerla.
- Confirmada por el responsable (2026-12-27, chat): «en las etapas lo de en espera sí pasa,
  pero para los filtros de las listas no».
- No cambian `ExecutionStatus`, `STATUS_CONFIG`, `STATUS_LABEL` ni `StatusChip`: el chip «En
  espera» sigue existiendo para etapas y para `queued`.
- Sin migración de estado: los filtros arrancan en `DEFAULT_FILTERS` (`status: 'all'`).

### 5.5 Acciones de fila con generaciones activas (D-5, D-7)

Criterio: la fila de Resultados se comporta como la del Historial de generaciones
(`GenerationListCard.tsx:84-118,330-390`). El responsable lo confirmó el 2026-12-27:
«debería ser como en la tabla de acciones del de generations… que ahí se pueda cancelar y
aparezca la opción y mientras está ejecutándose la de borrar quede inactiva»; «Descargar» no
se toca (pendiente, #27).

- **Cancelar (D-7, nuevo en Resultados):** acción por fila «Cancelar generación»
  (`ExecutionHistoryTableCard.tsx:198-239`), habilitada solo si la fila está activa y sin
  cancelación pedida; deshabilitada con motivo si no está activa («Solo disponible mientras la
  generación está en curso»), si ya se pidió («Cancelando…») o con selección múltiple
  («Disponible solo con una generación a la vez»), como `CancelAction`
  (`GenerationListCard.tsx:84-118`). Al pulsarla se abre `ConfirmCancelGenerationDialog`
  (`ConfirmCancelGenerationDialog.tsx:22-30,111-144`) con `onSettled` → aviso (éxito, o «La
  generación ya no está en curso.» si el backend responde 404/`GENERATION_NOT_ACTIVE`) y
  `reload()` de la lista (que ya sondea mientras haya activas, D-6); en la celda «Estado»,
  subtítulo «Cancelando…» si hay `cancelledAt` y sigue activa (`GenerationListCard.tsx:156-169`).
  Para eso: `ExecutionRecord` gana `cancelledAt: string | null` (mapeado en `toExecutionRecord`,
  `executionDetail.ts:5-18`) y la prop `generation` del diálogo pasa a
  `Pick<Generation, "id" | "documentName"> | null` (hoy pide `Generation`; `ExecutionRecord`
  ya tiene `id` y `documentName`, `history/types.ts:3-19`).
- **Eliminar (D-7):** deshabilitado en fila activa con motivo «Solo disponible cuando la
  generación ha terminado» (como `GenerationListCard.tsx:121-127,335,379-380`). Hoy no mira el
  estado y llama al `DELETE` → 409 «La generación sigue en curso y no se puede eliminar»
  (`HistoryPage.tsx:20-26`); ese 409 es la regla del backend (`DELETE /generations/{id}` solo
  en estados finales, `repositories/generations.py:103-105`) y no se cambia.
- **Ver resultados (D-7):** sigue habilitado, como «Ver pipeline» en el Historial
  (`GenerationListCard.tsx:338-346`). En una activa abre la ficha con «Aún no hay resultados.
  El seguimiento en vivo está en la vista de Generación.» (`TraceabilityPage.tsx:102-106`),
  que no se cambia aquí (parciales en la ficha → §12).
- **Lote (D-5):** «Eliminar todo» (`ExecutionHistoryTableCard.tsx:272-279`;
  `HistoryPage.tsx:107-111`) calcula las seleccionadas terminadas, omite las activas y lo
  informa (aviso y hint), con el patrón de `GenerationsPage.tsx:155-158` y
  `GenerationListCard.tsx:130-134,244-245` (`BulkActions`: `deleteBlockedReason`,
  `deleteHint`, `BulkActions.tsx:20-22,76-77`); si todas las seleccionadas están activas, el
  botón queda deshabilitado con motivo. La selección y el checkbox de cabecera siguen
  abarcando las activas.
- **Descargar:** no se toca (hoy simulada); su comportamiento se evaluará en otra issue
  (#27).

### 5.6 Verificación de estados (obligatoria antes de tocar código)

Con backend local (`PIPELINE_STAGES=stub` y `PIPELINE_STUB_DELAY_*`, o real) y el SPA
(`npm run dev`), comprobar y anotar en §13.1:

1. `POST /generations` devuelve `status: queued` y el siguiente `GET /generations/{id}` ya
   devuelve `running` (el intervalo `queued` dura milisegundos).
2. En «Nueva generación» el envío queda deshabilitado mientras hay una activa y se ve el aviso
   «Hay una generación en curso («…»). Podrás iniciar otra cuando termine.»
   (`GenerationPage.tsx:48-50,69-83,112`).
3. En «Generaciones recientes» la fila nueva aparece «En ejecución»; «En espera» no se ve en
   reposo.
4. En Historial de generaciones, tras «Actualizar» con una activa, la fila sale «En ejecución»
   y arriba (orden `createdAt` desc).
5. En Resultados, antes de este issue, la fila activa queda al final y fuera de la primera
   página si hay 5+ terminadas (§2.1); después, primero con el chip y actualizándose.
6. Una cancelación muestra «Cancelando…» y luego «Cancelada».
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
| D-2 | La lista de Resultados se actualiza sola (sondeo) mientras haya alguna fila activa; sin activas, cero sondeo. | Fijada (issue #97) |
| D-3 | Los conteos de la fila activa son los del `summary` que publica F12-03 por etapa; el frontend no calcula conteos desde las etapas. | Fijada (issue #97; reafirma d-03 §5.2) |
| D-4 | Se retira la opción «En espera» del filtro «Estado» de las dos listas de generaciones (`STATUS_FILTER_OPTIONS`); el chip «En espera» de las etapas y del instante `queued` se conserva. | Confirmada por el responsable (2026-12-27, chat) |
| D-5 | En Resultados, «Eliminar todo» omite las generaciones activas y lo informa (como en el Historial de generaciones); la selección y el checkbox siguen abarcando las activas. | Confirmada por el responsable (2026-12-27, chat) |
| D-6 | Sondeo ligero en Resultados: cada 2 s se pide solo la generación activa (`GET /generations/{id}`) y se actualiza su fila; al terminar se recarga la lista completa una vez; sin activas, cero peticiones. | Confirmada por el responsable (2026-12-27, chat) |
| D-7 | En Resultados, las acciones de fila siguen el criterio del Historial de generaciones: se añade «Cancelar generación» para filas activas (mismo diálogo compartido, con «Cancelando…»); «Eliminar» queda deshabilitado mientras la fila esté activa; «Ver resultados» sigue disponible; «Descargar» no se toca (pendiente, #27). | Confirmada por el responsable (2026-12-27, chat) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/history/hooks/useExecutions.ts` | Sondeo de filas activas (D-2; mecanismo D-6) con `getGeneration` + `mutate`, recarga completa al cerrar; sin activas, sin sondeo; `remove` igual |
| 2 | `frontend/src/features/history/utils/historyQuery.ts` | `sortRecords`: partición estable activas primero (D-1) al final de `:51-121` |
| 3 | `frontend/src/features/history/types.ts`, `frontend/src/features/history/utils/executionDetail.ts` | `ExecutionRecord.cancelledAt: string \| null` y su mapeo en `toExecutionRecord` (`generation.cancelledAt ?? null`) para «Cancelando…» y el bloqueo de acciones (D-7) |
| 4 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Acción «Cancelar generación» en filas activas (D-7); «Eliminar» deshabilitado con motivo en activas (D-7); subtítulo «Cancelando…» en la celda Estado; props de lote con motivo/hint (D-5) |
| 5 | `frontend/src/features/history/pages/HistoryPage.tsx` | «Eliminar todo» omite activas e informa (D-5); estado de cancelación (`cancelTarget`/`cancelOpen`) y `ConfirmCancelGenerationDialog` con aviso y `reload()` (D-7) |
| 6 | `frontend/src/shared/components/statusConfig.ts` | `STATUS_FILTER_OPTIONS` sin `pending` (D-4); `STATUS_CONFIG`/`STATUS_LABEL` intactos |
| 7 | `frontend/src/features/generation/index.ts` | Exportar `isActiveStatus`, `POLL_INTERVAL_MS`, `ConfirmCancelGenerationDialog` y `CancelOutcome` (precedente `stageDetail`) |
| 8 | `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx` | Prop `generation: Pick<Generation, "id" \| "documentName"> \| null` para aceptar también `ExecutionRecord` (ya los tiene); comportamiento intacto |
| 9 | `frontend/src/features/history/utils/historyQuery.test.ts` | Casos nuevos de partición (activas arriba, orden interno, con búsqueda); actualizar expectativas de `:103-110` si aplica |
| 10 | `frontend/src/features/history/hooks/useExecutions.test.ts` | Sondeo: con activas consulta cada 2 s; sin activas no consulta; actualiza la fila; recarga al terminar; fallo transitorio no cambia el estado |
| 11 | `frontend/src/features/history/utils/executionDetail.test.ts` | `cancelledAt` mapeado; `null` si el backend no lo trae |
| 12 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` | Fila activa: «Cancelar» habilitado, «Cancelando…» deshabilitado con motivo, «Eliminar» deshabilitado con motivo, «Ver resultados» habilitado; hint/motivo de lote |
| 13 | `frontend/src/features/history/pages/HistoryPage.test.tsx` | Flujo de cancelación (diálogo, éxito, «ya no está en curso», error, recarga); «Eliminar todo» con activas; select sin «En espera» (D-4) |
| 14 | `frontend/src/features/history/components/ExecutionFiltersCard.test.tsx` | (D-4) opciones sin «En espera»; elegir «En ejecución» sigue filtrando |
| 15 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | (D-4) el select «Estado» no ofrece «En espera» (filtro compartido) |
| 16 | `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- Backend completo (`backend/**`): F12-03 va en `issue_f12-03`.
- `frontend/src/features/history/pages/TraceabilityPage.tsx` y `features/traceability/**`.
- `frontend/src/features/generation/pages/GenerationsPage.tsx` (salvo nada: el filtro es
  compartido; su uso de `STATUS_FILTER_OPTIONS` no cambia de código),
  `components/GenerationListCard.tsx`, `hooks/useGenerationList.ts`,
  `services/generationService.ts`, `utils/generationListQuery.ts`.
- `frontend/src/shared/components/{DataTable,BulkActions,RowActionButton,StatusChip}.tsx` y
  `shared/hooks/useAsyncData.ts` (se consumen; si algo exigiera cambiarlos, anotarlo en §13 y
  consultar).
- `frontend/src/features/history/services/historyService.ts`: no cambia (D-6 usa
  `generationService.getGeneration`, que ya existe).
- La descarga de Resultados (sigue simulada, #27): «Descargar» no cambia de comportamiento.
- `package.json`/`package-lock.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`.
- Documentos de otros issues (`frontend/docs/issues/*.md`).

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
- `useExecutions.test.ts`: con una fila `in_progress` y `vi.useFakeTimers()` (o espera real
  corta) se llama `getGeneration(id)` cada `POLL_INTERVAL_MS` y la fila se actualiza; sin
  activas no hay llamadas extra; al llegar a estado final se llama una vez a `listExecutions`
  (recarga) y el sondeo se detiene; un error de red transitorio conserva la fila y reintenta;
  `remove()` sigue funcionando.
- `ExecutionHistoryTableCard.test.tsx`: fila activa ⇒ «Cancelar generación» habilitado,
  «Eliminar» deshabilitado con su motivo y «Ver resultados» habilitado; cancelación pedida
  (`cancelledAt` + activa) ⇒ «Cancelar» deshabilitado con motivo «Cancelando…» y subtítulo
  «Cancelando…» en Estado; con selección múltiple ⇒ «Cancelar» y «Ver resultados»
  deshabilitados; fila terminada ⇒ «Cancelar» deshabilitado con motivo; `BulkActions` con
  motivo/hint cuando hay activas seleccionadas; las filas inactivas se comportan como hoy.
- `HistoryPage.test.tsx`: «Eliminar todo» con activas + terminadas seleccionadas llama a
  `deleteExecutions` solo con las terminadas e informa cuántas omitió; si todas son activas,
  el botón queda deshabilitado con motivo; flujo de cancelación: pulsar «Cancelar» abre
  `ConfirmCancelGenerationDialog` con el nombre del documento, confirmar llama a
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
  nuevas (activas/no activas, con/sin sondeo, final/activa, motivo de lote).

### 7.2 Checklist manual (navegador)

Backend local de la rama `issue_f12-03` (stub o real) y SPA (`npm run dev`):

1. Dejar 5 o más generaciones terminadas y lanzar una nueva; ir a «Resultados»: la nueva está
   **primera** con el chip «En ejecución» y la fecha de término en «—».
2. Sin recargar, ver cómo los conteos HU del summary cambian al cerrar P1 (y RF, clústeres y
   CP al cerrar P2, P4 y P6) en la misma fila; al terminar la fila pasa a «Completada» en su
   lugar del orden y con fecha de término y duración.
3. Con la vista en reposo (sin activas), mirar la pestaña Red: ninguna petición durante 30 s.
   Con una activa: una petición cada ~2 s, no la lista completa.
4. Ordenar por «Documento» y por «Duración»: la activa sigue primera; el resto sigue el orden
   pedido. Filtrar por «En ejecución»: solo la activa. El filtro «Estado» ya no ofrece «En
   espera» (en Resultados y en Historial de generaciones).
5. Con una activa en Resultados: «Cancelar generación» habilitado, «Eliminar» deshabilitado
   con su motivo y «Ver resultados» habilitado (abre la ficha con el aviso); «Eliminar todo»
   con activas + terminadas borra solo las terminadas y el aviso dice cuántas activas se
   omitieron; si solo hay activas seleccionadas, queda deshabilitado con motivo.
6. Pulsar «Cancelar generación» en Resultados: se abre el diálogo compartido con el nombre
   del documento; al confirmar sale el aviso, la fila muestra «Cancelando…» (y «Cancelar»
   deshabilitado) y tras el siguiente ciclo pasa a «Cancelada» y deja de sondearse. Una
   fallida muestra «Fallida» y, con F12-03, sus conteos persistidos.
7. Cerrar y volver a abrir la vista con caché: se ve la última lista conocida y se revalida;
   los filtros y el orden elegidos siguen como hoy.
8. Comandos de §7.1 en verde; anotar el tamaño de la carga inicial (perf:check).

### 7.3 Orden de trabajo, commits y handoff

1. La PR de docs de esta rama (`issue_d-23`) mergea este `.md` y el de F12-03 a `main`; el
   implementador crea `issue_f12-03` desde `main` e implementa F12-03 primero, sin esperar su
   revisión (F12-03 §6.3).
2. Después crea `issue_d-23` **desde `issue_f12-03`** (apilada, no desde `main`), implementa
   este issue contra el backend de esa rama, actualiza este `.md` en sitio (cabecera 🟡,
   §10, §13 con la evidencia real) y lo empuja.
3. Dos PRs: F12-03 → `main`; d-23 contra `issue_f12-03` (o rebasada a `main` tras mergear
   F12-03). `git show --stat` de cada rama acotado a su §6: la rama de d-23 no toca backend.
4. El responsable revisa visualmente y cierra (✅); nadie cierra su propio issue. Si la
   revisión de F12-03 pide cambios, se rebasa `issue_d-23` sobre la nueva punta antes de
   seguir.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` e impleméntalo según su
tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-7. Parte de `issue_f12-03` (ya implementada, sin esperar su merge),
haz primero la verificación de estados de §5.6 y anótala en §13.1; al terminar actualiza el
issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los comandos y del
checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1..D-7 están fijadas en §5.7.

## 9. Riesgos

- **Tests con expectativas viejas:** `historyQuery.test.ts:103-110` (orden global de nulos al
  final), `ExecutionHistoryTableCard.test.tsx:131-190,249-300` (`getAllByText('—')` cuenta 6
  celdas; bloqueos solo por selección múltiple), `useExecutions.test.ts:32-90`. Fallan por
  diseño; se actualizan en el mismo commit.
- **Sondeo pesado:** D-6 pide solo la fila activa; si alguien lo cambiara por la lista
  completa cada 2 s, cada ciclo baja 100 generaciones con `llm_runs` (~0,7–1 MB): no hacerlo.
- **Fugas de temporizador:** cancelar el temporizador al desmontar y no programar dos ciclos
  solapados; reutilizar la pausa en pestaña oculta de `useAsyncData` o replicarla.
- **Carrera con eliminar:** el sondeo puede traer una fila que el usuario acaba de borrar; al
  sustituir por id, no resucitar filas (filtrar contra la lista actual o no añadir ids nuevos).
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
- **Cobertura:** al añadir un `useEffect` de sondeo y ramas nuevas, el umbral global puede
  caer; cubrir los caminos de §7.1.
- **Presupuesto:** sin componentes, iconos ni dependencias nuevas; `perf:check` debe quedar
  igual (anotarlo).
- **Confusión «En espera» de etapas:** el chip de etapas no se toca; solo se quita la opción
  del filtro de listas de generaciones (D-4).

## 10. Criterios de cierre

- [ ] En Resultados, una generación activa aparece en las primeras filas de la tabla (antes de
      paginar), con su chip, aunque haya 5+ terminadas y con cualquier orden elegido.
- [ ] Con la vista abierta, la fila activa se actualiza cada 2 s (1 petición ligera por ciclo);
      al terminar se recarga la lista completa una vez y la fila pasa a su estado final con
      fecha de término y conteos; sin activas, 0 peticiones extra.
- [ ] Los conteos HU/RF/CP de la fila activa suben con el `summary` de F12-03; nada se calcula
      desde las etapas en el frontend (D-3).
- [ ] Verificación de estados §5.6 corrida y anotada en §13.1.
- [ ] D-5, D-6 y D-7 cubiertas por sus tests (lote, sondeo y acciones por fila — cancelar,
      eliminar bloqueado, ver habilitado) y comprobadas en la checklist manual.
- [ ] Tests de §7.1 actualizados y nuevos; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [ ] Solo archivos de §6 (`git show --stat` acotado); sin backend, sin dependencias nuevas.
- [ ] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); rama
      `issue_d-23` empujada desde `issue_f12-03`; el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `546dec6` (2026-12-27) |
|---|---|
| Vista Resultados | `frontend/src/features/history/pages/HistoryPage.tsx:20-39,47-54,107-111,175-200` · `app/HistoryRoute.tsx` |
| Carga y sondeo | `frontend/src/features/history/hooks/useExecutions.ts:22-54` · `historyService.ts:14,24-30,36-50` · `generationService.ts:160-166,188-198` · `shared/hooks/useAsyncData.ts:22-43,91-160,171-181` |
| Mapeo y orden | `frontend/src/features/history/utils/executionDetail.ts:5-18` · `historyQuery.ts:36-44,51-121,123-125` · `useHistoryQuery.ts:22-42,78-83` · `history/constants.ts:9-23` |
| Tabla | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:66,82-148,198-239,241-265,272-279,312-323,328-343` |
| Filtros y estados | `frontend/src/features/history/components/ExecutionFiltersCard.tsx:69-82` · `shared/components/statusConfig.ts:12-18,21-24,27-33,36-43` · `generation/services/generationMappers.ts:16-22,33-34,131-136` |
| Regla «una a la vez» y polling existente | `generation/pages/GenerationPage.tsx:48-50,69-83,112` · `generation/hooks/useRecentExecutions.ts:10-24` · `generation/hooks/useExecutionProgress.ts:9-12,36` |
| Historial de generaciones (patrón/precedente) | `generation/pages/GenerationsPage.tsx:155-158,229-244,312` · `generation/components/GenerationListCard.tsx:84-118,121-134,156-169,244-245,335,379-380` · `generation/utils/generationListQuery.ts:22-36` |
| Cancelación reutilizable (D-7) | `generation/components/ConfirmCancelGenerationDialog.tsx:17-30,44-104,111-144` · `generation/pages/GenerationsPage.tsx:136-139,279-316` · `generation/pages/ExecutionPage.tsx:27-28,491` · `history/types.ts:3-19` · `history/utils/executionDetail.ts:5-18` |
| Ficha de Trazabilidad (no se toca) | `frontend/src/features/history/pages/TraceabilityPage.tsx:41-42,102-106,108-121` |
| Backend (solo lectura) | `services/pipeline_runs.py:102-130,164-179,204-214` · `services/generations.py:46-82,173-188` · `services/results.py:22-35` · `repositories/supabase_generations.py:106-141` · `repositories/in_memory.py:153` · `docs/openapi.yaml:1318-1320,1347-1350` |
| Tests de la vista | `history/utils/historyQuery.test.ts:103-110` · `history/hooks/useExecutions.test.ts:32-90` · `history/components/ExecutionHistoryTableCard.test.tsx:131-190,249-300` · `history/pages/HistoryPage.test.tsx:109-486` · `history/components/ExecutionFiltersCard.test.tsx:38-85` · `generation/pages/GenerationsPage.test.tsx:70-165` |
| Componentes compartidos | `shared/components/BulkActions.tsx:14-22,76-77` · `RowActionButton.tsx:7-19,22-38` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` |
| Issue GitHub y backend dependiente | #97 (OPEN) · `backend/docs/prompts_fases/Fase 12/issue_f12-03_summary_publicado_por_etapa.md` (misma rama) |

## 12. Pendientes para la serie (d-24+; NO en este issue)

- Abrir la ficha de Trazabilidad de una generación activa con resultados parciales (hoy avisa
  «Aún no hay resultados…»; el explorador y los 6 GET ya devuelven lo persistido).
- Sondeo del Historial de generaciones (hoy «Actualizar»; d-01-v2 decidió no duplicar el
  sondeo de la vista de ejecución).
- Conteos intra-etapa de P2 y P6 (requiere cambiar la persistencia al vuelo; D-F7-2/D-F7-7).
- Descarga de Resultados: hoy simulada; el comportamiento de «Descargar» se evaluará y
  redactará en otra issue (pedido del responsable, 2026-12-27; ver #27).
- Estado `queued` real con cola de trabajos (semillero de Fase 1 §8: «cola de trabajos con
  worker dedicado»): si llega, la opción «En espera» del filtro vuelve.

## 13. Estado de implementación

Pendiente de implementar (🔲). Quien implementa actualiza este bloque: §13.1 contraste de §2
con el árbol vivo y con la corrida local (incluida la verificación de estados de §5.6), §13.2
output real de los comandos, §13.3 checklist manual y §13.4 cierre.
