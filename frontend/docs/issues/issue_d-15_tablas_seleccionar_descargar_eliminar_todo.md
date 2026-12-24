# Issue d-15 — Tablas: «Seleccionar todo», «Descargar todo» y «Eliminar todo» (hasta las filas cargadas)

> **Estado:** ✅ implementado y cerrado el 2026-12-23 en la rama `issue_d-15_d-16` (base `main`
> `6c130b4`), PR #163; revisión y prueba del responsable OK. Evidencia en §13 y §13.4/§13.5.
> **Rama:** este .md y la implementación viven en `issue_d-15_d-16`, empujada a
> `origin/issue_d-15_d-16` (PR #163 → `main`); la rama contiene d-16, d-15 y los ajustes de
> revisión. El .md se redactó en `docs/issues-d-15-a-d-18` (PR #157); al mergear #163 queda la
> versión de `main`.
> **Numeración:** d-15. **NO consume** d-16, d-17 ni d-18 (redactados en esta misma tanda para
> los issues #104, #98 y #108); d-19 y d-20 ya están en `main`; el siguiente libre es d-21.
> Comprobado el 2026-12-23 en todas las ramas remotas (`git ls-tree --name-only origin/<rama>
> frontend/docs/issues/`) y en GitHub (`gh issue list -R carlos-cas3/GenerateCases --state all`):
> d-15..d-18 solo están en `docs/issues-d-15-a-d-18` y ninguna rama trae su implementación.
> Relacionado en GitHub: **#139** (OPEN, «Boton de Eliminar todo, descargar todo y tambien para
> seleccionar todo o deseleccionar todo en las tablas»), sin cuerpo; este issue lo concreta.
> **Prioridad:** media · **Depende de:** d-19 ✅ y d-20 ✅ (ya en `main`: selección compartida y
> `DataTable`; ver §5) · **Tipo:** frontend (UI, estado de selección y tests); sin backend, sin
> contrato, sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección refrescada contra `main` `8810ebc` el 2026-12-23
> (incluye d-19 y d-20). Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo
> no coincide (p. ej. cambian los topes, las cards o los diálogos), lo anota en §13 y lo
> consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisión del responsable fijada (2026-12-22):** **D-1** «todo» en «Descargar todo» y
> «Eliminar todo» = como máximo **lo cargado en la vista** (100 en Documentos y Resultados; 100
> en Historial de generaciones), nunca todo el backend ni una paginación contra la API.
> **Decisiones del responsable fijadas (2026-12-23):** **D-2** el único control de selección
> masiva es el checkbox de cabecera de `DataTable` en las tres tablas (selecciona todo lo
> filtrado cargado y permite deseleccionarlo); no se añade botón de texto «Seleccionar todo» ·
> **D-3** los botones «Descargar todo (N)» y «Eliminar todo (N)» usan el mismo estilo del botón
> «Actualizar» de Historial (`Button` `size="medium"` `variant="outlined"`, `startIcon`,
> `minHeight 42`, `px 2.5`), en la zona derecha de la cabecera y de izquierda a derecha.
> **Decisiones adicionales (2026-12-23; revisadas el 2026-12-23):** **D-1 confirmada**: el
> alcance máximo de la selección y de las acciones de lote son las filas cargadas, todas las
> páginas, máximo 100 (sin paginar contra la API) · **D-4** «Eliminar todo» en Historial omite
> las generaciones en curso y elimina las demás; solo se deshabilita si todas están en curso ·
> **D-5** (ajustada en revisión) «Descargar todo (N)» y «Eliminar todo (N)» solo aparecen con 2
> o más filas seleccionadas, con N = seleccionadas, y actúan sobre lo seleccionado (también lo
> seleccionado fuera del filtro); con una operación en curso quedan deshabilitados con Tooltip
> de motivo; con 1 seleccionada no aparecen (el icono de fila ya cubre esa función) · **D-6**
> «Eliminar todo» en Resultados tolera fallos parciales (`allSettled`, «Se eliminaron X de N»,
> lista de fallidas y reintento) · **D-7** con filtros, marcar añade solo lo filtrado sin
> perder lo seleccionado fuera del filtro, desmarcar quita solo lo filtrado y «Limpiar
> selección» vacía todo · **D-8** (revisión) «Limpiar selección» aparece desde 1 seleccionada
> con el mismo estilo outlined de los botones de lote y sin texto de conteo de seleccionadas.
> **Refresco 2026-12-23:** d-19 extrajo la selección y las acciones de fila a `shared/`
> (`useIdSelection`, `selection.ts`, `RowActionButton`) y d-20 migró las tres tablas a la
> `DataTable` compartida, que ya ofrece la columna de selección con checkbox de cabecera
> configurable (`selection.headerCheckbox`). d-15 ya no crea base: configura esas piezas y añade
> los botones de lote y la selección sobre lo filtrado (§5).

## 1. Qué hay que hacer (resumen ejecutivo)

En las tres tablas de la SPA —**Documentos**, **Resultados** (`/results`) e **Historial de
generaciones** (`/generations`)— añadir:

1. **Seleccionar todo / Deseleccionar todo** sobre el conjunto filtrado que la vista tiene
   cargado (todas sus páginas, como máximo 100 filas), con el checkbox de cabecera en
   tri-estado: al pulsarlo marca todo lo filtrado y, al volver a pulsarlo, lo desmarca (D-2).
2. Botones explícitos **«Descargar todo (N)»** y **«Eliminar todo (N)»** en cada tarjeta,
   visibles solo con **2 o más filas seleccionadas** (D-5), donde `N` es el número de
   seleccionadas; actúan sobre lo seleccionado (puede incluir filas fuera del filtro) y abren
   los flujos y diálogos ya existentes con ese conjunto como destino. «Limpiar selección»
   aparece desde 1 seleccionada con el mismo estilo outlined (D-8), sin texto de conteo.

Hoy las tres tablas se pintan con la `DataTable` compartida
(`frontend/src/shared/components/DataTable.tsx`), que ya trae la columna de selección con
checkbox por fila y, si la vista lo configura, checkbox de cabecera tri-estado
(`selection.headerCheckbox`, `DataTable.tsx:36-49,158-178`); sin esa configuración la cabecera
pinta solo el texto oculto «Seleccionar para descargar o eliminar» (`:171-175`). Pero solo
Documentos configura `headerCheckbox`, y este selecciona **la página actual**
(`DocumentsTableCard.tsx:314-320`); Resultados e Historial pasan `selection` sin
`headerCheckbox` (`ExecutionHistoryTableCard.tsx:296-300`; `GenerationListCard.tsx:414-418`).
Las acciones en lote no tienen botón propio: se disparan desde el icono de una fila que ya esté
seleccionada (`getActionTargets`, `frontend/src/shared/utils/selection.ts:22-24`). El resultado
visible de este issue es que el usuario puede hacer la operación masiva sin pasar por el icono
de una fila seleccionada y sin confundir «página» con «todo lo cargado».

No cambia el backend ni el contrato. En Resultados la descarga sigue siendo la simulada actual
(`historyService.ts:37-44`) mientras d-13 esté pendiente: «Descargar todo» allí ejecuta ese
mismo flujo y hereda su nota, no inventa una descarga nueva.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `8810ebc` el 2026-12-23 (con d-19 y d-20 ya integrados).

### 2.1 Lo que sí existe hoy (común a las tres tablas)

- **Selección por ids derivada de la lista vigente** (no se guardan objetos obsoletos): la base
  compartida `useIdSelection` (`frontend/src/shared/hooks/useIdSelection.ts:20-37`) guarda ids
  y deriva `selected`, `isSelected`, `toggle`, `toggleMany(targetIds, select)` (`:12,29-33`) y
  `clear`. La usan Documentos (`DocumentsPage.tsx:92-95`), Resultados
  (`HistoryPage.tsx:29,153-155`) e Historial (`GenerationsPage.tsx:115-116,240-242`).
  `toggleMany` ya está listo para marcar o desmarcar un conjunto de ids.
- **Contador y «Limpiar selección»** en la cabecera de la tarjeta cuando hay algo marcado:
  Documentos `DocumentsTableCard.tsx:264-275`; Resultados
  `ExecutionHistoryTableCard.tsx:244-264`; Historial `GenerationListCard.tsx:231-240` (dentro de
  `ListHeader`, con «Actualizar» siempre el último, `:194-197`).
- **Acciones por fila que actúan sobre la selección si la fila está marcada o solo sobre la
  fila si no**: `getActionTargets` e `isMultiSelection` viven en la base compartida
  (`frontend/src/shared/utils/selection.ts:22-32`) y las usan las tres tarjetas
  (`DocumentsTableCard.tsx:179`; `ExecutionHistoryTableCard.tsx:172`;
  `GenerationListCard.tsx:293`), con el botón compartido `RowActionButton`
  (`frontend/src/shared/components/RowActionButton.tsx:22-42`). Con 2+ seleccionadas se
  bloquean las acciones de a una («Ver resultados»/«Ver pipeline»). Los antiguos
  `documents/utils/selection.ts` y `history/utils/selection.ts` ya no existen (d-19 los borró).
- **Diálogos que ya aceptan N destinos**: eliminar y descargar en Documentos
  (`ConfirmDeleteDocumentDialog.tsx`, `ConfirmDownloadDocumentsDialog.tsx`), en Resultados
  (`ConfirmDeleteDialog.tsx`, `ConfirmDownloadDialog.tsx`) y en Historial
  (`ConfirmDeleteGenerationDialog.tsx`, `GenerationDownloadDialog.tsx`).

### 2.2 Documentos

- Carga una sola página del backend con `GET /documents?limit=100&offset=0`
  (`useDocuments.ts:28`); el tope es `DOCUMENTS_LIMIT = 100` (`documents/constants.ts:4`).
  Filtra y pagina **en cliente** sobre esos 100 (`DocumentsPage.tsx:66-89`: filtros `:67-70`,
  `filtered` `:71-78`, página y `rows` `:80-82`). Si el backend tiene más de 100, la tarjeta lo
  avisa («Mostrando los primeros N de M…», `DocumentsTableCard.tsx:295-300`).
- La tabla es `DataTable` (`DocumentsTableCard.tsx:302-338`) con columnas en `COLUMNS`
  (`:71-122`). El checkbox de cabecera sale de `selection.headerCheckbox` (`:310-321`) y hoy
  selecciona solo **las filas de la página**: `pageSelectedCount`/`allPageSelected` sobre `rows`
  (`:170-172`), `disabled` si carga o no hay filas (`:317`),
  `onTogglePage(rows, !allPageSelected)` (`:318`), con
  `aria-label="Seleccionar todos los documentos de la página"` (`:319`). `togglePage` llama a
  `selection.toggleMany` (`DocumentsPage.tsx:94-95`).
- **Descargar** con N destinos: ZIP armado en el cliente, secuencial, vía `useDocumentDownload`
  (`useDocumentDownload.ts:30-84`); 1 archivo se baja directo y 2+ pasan por confirmación
  (`DocumentsPage.tsx:122-134`).
- **Eliminar** con N destinos: un `DELETE` por id con `Promise.allSettled`; los 409
  `DOCUMENT_IN_USE` quedan como fallidos y el diálogo los muestra para reintentar
  (`useDocuments.ts:42-70`; `DocumentsPage.tsx:150-178`; `selection.toggleMany(deletedIds, false)`
  en `:163`).
- **No hay** botón «Descargar todo» ni «Eliminar todo»: la cabecera de la tarjeta solo muestra
  contador y «Limpiar selección» (`DocumentsTableCard.tsx:264-275`), y para descargar/eliminar
  varios hay que marcar filas y pulsar el icono de una fila marcada (`renderActions`,
  `:178-233`; descarga `:193-219`, eliminación `:220-230`).

### 2.3 Resultados (`/results`)

- Carga `GET /generations?limit=100` (`historyService.ts:13,18-26`; el contrato admite
  `limit ≤ 100`) y filtra, ordena y pagina en cliente (`useHistoryQuery.ts:22-81`). Expone
  solo `rows` de la página y `totalCount` (filas filtradas totales, `:79-80`); el arreglo
  ordenado/filtrado completo es `sorted` dentro del hook (`:28-35`), pero no se devuelve.
- La tabla es `DataTable` (`ExecutionHistoryTableCard.tsx:287-321`) y su `selection` va **sin
  `headerCheckbox`** (`:296-300`): la celda de cabecera de selección pinta el texto oculto
  «Seleccionar para descargar o eliminar» (`DataTable.tsx:158-178`, rama sin `headerCheckbox`
  en `:171-175`). El checkbox por fila lo pinta `DataTable` (`:265-273`). El contador de
  selección y «Limpiar selección» están en `:244-264`.
- **Descargar**: `useDownloadExecutions` llama a `historyService.downloadExecutions`, que hoy
  es **simulado** (`historyService.ts:37-44`, `buildMockDownload`; documentado en d-13 §2.1).
  Con 1 destino es directo y con 2+ abre `ConfirmDownloadDialog` (`HistoryPage.tsx:63-75`).
- **Eliminar**: `historyService.deleteExecutions` hace `Promise.all` de `DELETE
  /generations/{id}` por id (`historyService.ts:27-34`); si uno falla (p. ej. 409 de una
  generación activa) se rechaza el conjunto y `confirmDelete` muestra un error genérico
  (`HistoryPage.tsx:77-100`). No hay botón de lote en la cabecera; el borrado en lote se
  dispara desde el icono de una fila seleccionada (`ExecutionHistoryTableCard.tsx:199-209`).

### 2.4 Historial de generaciones (`/generations`)

- Carga `GET /generations?limit=100` con `LIST_LIMIT = 100` (`useGenerationList.ts:6-7`);
  filtra y pagina en cliente (`GenerationsPage.tsx:110-111`, `queryGenerations` y
  `paginateGenerations`); un subtítulo visible ya declara «Se muestran hasta 100 generaciones…»
  (`GenerationListCard.tsx:213-215`).
- La tabla es `DataTable` (`GenerationListCard.tsx:402-434`) y su `selection` va **sin
  `headerCheckbox`** (`:414-418`): la cabecera pinta el texto oculto (`DataTable.tsx:171-175`) y
  el checkbox por fila lo pinta `DataTable` (`:265-273`). Contador y «Limpiar selección» en
  `ListHeader` (`GenerationListCard.tsx:231-240`).
- **Descargar**: ZIP cliente real con la configuración y lo alcanzado por la generación
  (`GenerationDownloadDialog`, `onDownload` en `GenerationsPage.tsx:244-247`).
- **Eliminar**: `deleteGenerations` con `Promise.allSettled` y fallos parciales por 409
  (`GenerationsPage.tsx:70-81,84-95,136-162`); la acción de fila se bloquea si el destino
  incluye una generación activa (`deleteBlockedReason`, `GenerationListCard.tsx:115-120`, usado
  en `:295,339-340`).

### 2.5 Restricciones del repo que la implementación debe respetar

- **Límite del contrato:** `GET /documents` y `GET /generations` admiten `limit ≤ 100`
  (`backend/ai_service/api/routes/documents.py:42-49`;
  `backend/ai_service/api/routes/generations.py:39-48`); no hay endpoints de lote. Por eso D-1:
  «todo» es lo cargado (≤100), no el total del backend.
- **Tests y cobertura:** vitest con umbrales globales 95/90/95/95
  (`frontend/vitest.config.ts:10-29`); CI `Frontend CI/CD` corre `lint`, `build`,
  `perf:check` y `test:coverage` (`.github/workflows/frontend-ci.yml:52-65`).
- **Presupuesto:** 250 kB gzip inicial / 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-34`). Los botones no añaden librerías; importar iconos
  por ruta, no por barril.
- **Textos en español** y accesibles (`aria-label`, `aria-live` en contadores), como el resto.

## 3. Objetivos medibles

1. Las tres tablas muestran un checkbox de cabecera en tri-estado (marcado / indeterminado /
   vacío) calculado sobre **las filas filtradas cargadas** (todas las páginas, N ≤ 100),
   configurando `selection.headerCheckbox` de `DataTable` (`checked`, `indeterminate`,
   `disabled`, `onChange`, `ariaLabel`); es el único control de selección masiva (D-2) y al
   pulsarlo selecciona o deselecciona esos ids.
2. Las tres tarjetas muestran botones **«Descargar todo (N)»** y **«Eliminar todo (N)»** solo
   cuando hay **2 o más filas seleccionadas**, con `N` = seleccionadas; con una operación en
   curso quedan deshabilitados con Tooltip de motivo y con 1 seleccionada no aparecen (queda el
   icono de fila). Al pulsarlos actúan sobre lo seleccionado por los flujos existentes
   (diálogo de confirmación cuando corresponde, Snackbar de resultado, errores dentro del
   diálogo). «Limpiar selección» aparece desde 1 seleccionada con el mismo estilo outlined y sin
   texto de conteo (D-8).
3. La selección conserva lo marcado fuera del filtro (D-7): marcar la cabecera añade solo lo
   filtrado y desmarcar quita solo lo filtrado. Los botones de lote actúan sobre toda la
   selección (N = seleccionadas), incluidas las filas seleccionadas fuera del filtro; el tope
   sigue siendo lo cargado (≤100).
4. En Resultados, «Eliminar todo» tolera fallos parciales: si unas se borran y otras no, la
   vista lo informa («Se eliminaron X de N»), lista las fallidas y deja reintentarlas (D-6).
5. En Historial, «Eliminar todo» omite las generaciones en curso y elimina las demás,
   informando cuántas se omitieron; con todas en curso el botón queda deshabilitado (D-4).
6. Los iconos de fila y su comportamiento actual no cambian (siguen actuando sobre la
   selección si la fila está marcada; si no, solo sobre esa fila).
7. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde, con tests nuevos para selección global, botones, destinos,
   fallos parciales y omisión de activas.

## 4. Alcance

**Dentro**

- `DocumentsTableCard`/`DocumentsPage`: `selection.headerCheckbox` pasa de «página» a «filtrado
  cargado» (estado sobre `filtered`, D-2); botones de lote y «Limpiar selección» con estilo
  D-3/D-8 (visibles según D-5); la cabecera usa `selected` y cablea
  `requestDownload(selected)`/`requestDelete(selected)`.
- `ExecutionHistoryTableCard`/`HistoryPage`/`useHistoryQuery`: añadir `headerCheckbox` al
  `selection` de `DataTable` y los controles de lote con estilo D-3/D-8; exponer las filas
  filtradas completas desde `useHistoryQuery` para la cabecera; cableado a
  `requestDownload(selected)`/`requestDelete(selected)`; «Eliminar todo» tolera fallos
  parciales (D-6: `historyService.deleteExecutions` y `useExecutions.remove` pasan a
  `allSettled` devolviendo borradas y fallidas, y `confirmDelete` muestra el resultado parcial).
- `GenerationListCard`/`GenerationsPage`: añadir `headerCheckbox` y controles de lote en
  `ListHeader` sobre `selected`; «Descargar todo» llama a `onDownload(selected)`; «Eliminar
  todo» separa activas de terminadas en `selection.selected` y omite las activas (D-4).
- Tests unitarios y de página de las tres vistas; actualizar los tests que citan el
  `aria-label` viejo del checkbox de Documentos:
  `DocumentsTableCard.test.tsx:68,132,233,247,253` y `DocumentsPage.test.tsx:210,442,538`.
- Textos/aria-labels nuevos en español.

**Fuera**

- Tocar la base compartida de d-19/d-20 (`DataTable`, `useIdSelection`, `selection.ts`,
  `RowActionButton`): ya ofrece checkbox de cabecera, selección por ids y botón de fila; d-15
  solo la configura.
- Backend, `openapi.yaml`, `schema.json`/`schema.sql`, endpoints de borrado o descarga en lote
  y paginación contra la API más allá de las 100 filas cargadas (D-1).
- Sustituir la descarga simulada de Resultados: eso es d-13 (§2.1); aquí «Descargar todo» de
  Resultados usa el flujo actual y se anota como tal.
- Cambiar la semántica de los iconos de fila, de la vista previa, de «Ver resultados/pipeline»
  o de los textos internos de los diálogos (salvo el número de elementos que ya muestran).
- Select-all sobre registros que el backend tenga y la vista no haya cargado (más de 100), o
  sobre filas ocultas por una página distinta de la actual sin que entren en el filtro.
- Reordenar columnas, cambiar la paginación (5/10) o añadir atajos de teclado (d-14).

## 5. Diseño

### 5.1 Semántica de «todo» y de los filtros (D-1)

- **Conjunto objetivo (`targetRows`)** de cada tabla = filas que quedan tras aplicar los
  filtros de la vista sobre los datos cargados, en todas las páginas (no solo la visible):
  - Documentos: `filtered` (`DocumentsPage.tsx:71-78`; tope 100). Hoy la card recibe solo la
    página `rows`, `filteredCount` y `loadedCount` (`:198-224`).
  - Resultados: el arreglo ordenado/filtrado que `useHistoryQuery` ya calcula en `sorted`
    (`useHistoryQuery.ts:28-35`) pero no devuelve (solo `rows` y `totalCount`, `:79-80`); se
    expone, p. ej. `filteredRows`.
  - Historial de generaciones: `results` (`GenerationsPage.tsx:110`; tope 100).
- **Selección:** sigue siendo una lista de ids derivada de la lista vigente, ahora con la base
  compartida `useIdSelection` (`frontend/src/shared/hooks/useIdSelection.ts:20-37`; se conserva
  al cambiar filtro o página). El checkbox de cabecera (único control de selección masiva,
  D-2) opera sobre `targetRows` con `selection.toggleMany(targetIds, select)`
  (`useIdSelection.ts:12,29-33`):
  - si **todas** las filas de `targetRows` están seleccionadas → quita esos ids de la
    selección (deja intactos los ids seleccionados que queden fuera del filtro actual);
  - si **no** lo están → añade a la selección todos los ids de `targetRows` (sin duplicar).
  - Estados visuales: marcado = todas; indeterminado = algunas (>0 y <N); vacío = ninguna.
  - Con `targetRows` vacío el checkbox queda deshabilitado; sin selección no hay controles de
    lote ni «Limpiar selección».
  - «Limpiar selección» se conserva tal cual (vacía toda la selección, también lo que esté
    fuera del filtro).
- **Botones de lote:** «Descargar todo (N)» y «Eliminar todo (N)» aparecen solo con 2 o más
  filas seleccionadas (D-5); `N` = `selection.selected.length` y se muestra en el texto del
  botón; actúan sobre toda la selección (también lo seleccionado fuera del filtro actual). Con
  una operación en curso quedan deshabilitados con Tooltip de motivo. Los diálogos ya muestran
  la cantidad/lista de destinos.
- **Sin filtros activos:** `targetRows` (filas cargadas, 100 si el backend tiene más) sigue
  siendo la referencia del checkbox de cabecera; la selección puede marcar todas con él.
- **Con 1 sola fila seleccionada:** no aparecen los botones de lote; se mantiene la ruta actual
  por el icono de fila (en Documentos/Resultados descarga directa sin diálogo; en Historial,
  `GenerationDownloadDialog` se abre también para 1). «Limpiar selección» aparece desde 1
  seleccionada con el estilo outlined de D-8 y sin conteo.

### 5.2 Dónde se pintan los controles (sobre la base compartida)

- **Checkbox de cabecera (D-2):** ya existe en `DataTable` cuando la vista pasa
  `selection.headerCheckbox` (`frontend/src/shared/components/DataTable.tsx:36-49`; render en
  `:158-178`, con la columna de selección añadida en `:215,228`). Las tres vistas lo configuran
  igual (mismo control compartido, sin botón de texto adicional); sin `headerCheckbox` queda el
  texto oculto «Seleccionar para descargar o eliminar» (`:171-175`).
  - Documentos: sustituir el `headerCheckbox` actual, que es de página
    (`DocumentsTableCard.tsx:314-320`), por el global: `checked`/`indeterminate` calculados
    sobre `targetRows` (`filtered`), `onChange` → `onToggleAll`, `disabled` si carga o no hay
    filas, `ariaLabel` que alterna «Seleccionar todos los documentos» / «Deseleccionar todos
    los documentos» (deja de decir «de la página»). Actualizar sus tests:
    `DocumentsTableCard.test.tsx:68,132,233,247,253` y `DocumentsPage.test.tsx:210,442,538`.
  - Resultados: añadir `headerCheckbox` al `selection` (`ExecutionHistoryTableCard.tsx:296-300`)
    con `ariaLabel` «Seleccionar todas las generaciones» / «Deseleccionar todas las
    generaciones», `indeterminate` e `disabled` cuando no hay filas o está cargando.
  - Historial: añadir `headerCheckbox` al `selection` (`GenerationListCard.tsx:414-418`) con el
    mismo par de `ariaLabel` («Seleccionar todas las generaciones» / «Deseleccionar todas las
    generaciones») y los mismos estados.
- **Botones de lote y «Limpiar selección» (D-3, D-5, D-8):** en la zona derecha de la cabecera
  (Documentos, Resultados; en Historial dentro de `ListHeader`, conservando «Actualizar» como
  último botón). Estilo igual al del botón «Actualizar»: `Button` MUI `size="medium"`
  `variant="outlined"`, `startIcon` en Descargar/Eliminar y `sx={{ minHeight: 42, px: 2.5 }}`;
  `FileDownloadOutlinedIcon` (color `primary`), `DeleteOutlineRoundedIcon` (color `error`) y
  «Limpiar selección» con el mismo botón outlined medium, sin texto de conteo ni icono. Orden
  de izquierda a derecha: `[Limpiar selección]` (si hay ≥1 seleccionada), `[Descargar todo
  (N)]`, `[Eliminar todo (N)]` (ambos solo si hay ≥2 seleccionadas) y «Actualizar» al final en
  Historial. En móvil envuelven en varias líneas sin desbordar.
- **Visibilidad y estados (D-5):** los botones de lote no se renderizan con 0 o 1 seleccionada;
  con 2+ aparecen con `N` = seleccionadas. Durante una descarga/borrado en curso quedan
  deshabilitados con Tooltip de motivo («Hay una descarga en curso» / «Hay una eliminación en
  curso»). Excepción de Historial: «Eliminar todo» omite las seleccionadas en curso (D-4) y
  solo se deshabilita si **todas** las seleccionadas están en curso, con Tooltip «Todas las
  generaciones están en curso».

### 5.3 Cableado por vista

- **Documentos** (`DocumentsPage`): usar `selection.toggleMany(filtered.map(d => d.id), select)`
  (`DocumentsPage.tsx:92-95`; `useIdSelection.ts:29-33`) en `onToggleAll` sobre `filtered`
  (sustituye al actual `togglePage` de página); pasar a la card `onToggleAll` y la selección
  (`selected`); los botones de lote de la card llaman a `requestDownload(selected)` (ZIP actual
  secuencial con hasta 100 archivos, `useDocumentDownload.ts:46-80`) y a
  `requestDelete(selected)` (diálogo actual; `removeDocuments` ya tolera fallos parciales 409).
- **Resultados** (`HistoryPage`): extender `useHistoryQuery` para devolver las filas filtradas
  ordenadas (`sorted`, `useHistoryQuery.ts:28-35`, p. ej. como `filteredRows` en el return
  `:68-81`) para el checkbox de cabecera; pasar `onToggleAll` y la selección a la card y
  cablear los botones de lote a `requestDownload(selected)` y `requestDelete(selected)`. La descarga es hoy
  el mock (`historyService.ts:37-44`): con N destinos abre `ConfirmDownloadDialog`
  (`HistoryPage.tsx:63-75`) y genera el `.txt` simulado; dejarlo así y anotarlo. Para
  «Eliminar todo» (D-6): hoy `historyService.deleteExecutions` usa `Promise.all`
  (`historyService.ts:27-34`) y `useExecutions.remove` rechaza todo si uno falla
  (`useExecutions.ts:25-33`); dentro de este issue pasan a `Promise.allSettled` devolviendo las
  borradas y las fallidas, `remove` actualiza la lista solo con las borradas y
  `HistoryPage.confirmDelete` (`:77-100`) muestra el resultado parcial como
  `GenerationsPage` (`deleteGenerations`, `partialDeleteMessage`, `:70-81,84-95`): mensaje «Se
  eliminaron X de N», lista de fallidas y el diálogo las conserva para reintentar; si no hubo
  fallos, cierra y (opcional) confirma como hasta ahora.
- **Historial de generaciones** (`GenerationsPage`): `results` (`GenerationsPage.tsx:110`) sigue
  siendo `targetRows` para el checkbox de cabecera y la paginación; «Descargar todo» llama a
  `onDownload(selected)` (abre `GenerationDownloadDialog`, `:244-247`). «Eliminar todo» (D-4)
  separa las activas de las demás en `selection.selected` con `isActiveStatus` / `isCancelling`
  (`generationMappers.ts:130-136`; activas = en cola o en ejecución, incluida «Cancelando…»):
  las activas se omiten (no se piden borrados por ellas) y se llama a
  `requestDelete(eliminables)` (`:130-134`), diálogo y `deleteGenerations` (`:70-81`, con
  fallos parciales por 409). Si hay mezcla, el Tooltip del botón dice «Se eliminarán las M
  terminadas; se omitirán las A en curso», el diálogo lista solo las M eliminables y, al
  terminar, el Snackbar añade «A en curso no se eliminaron.» (con singular/plural y M según lo
  borrado; p. ej. «9 generaciones eliminadas. 3 en curso no se eliminaron.»). Si todas las
  seleccionadas están en curso, «Eliminar todo» queda deshabilitado con Tooltip «Todas las
  generaciones están en curso». Los iconos de fila conservan su regla actual
  (`deleteBlockedReason`, `GenerationListCard.tsx:115-120`).
- **Selección fuera del filtro:** mantener la selección existente al cambiar filtros (ya es
  el comportamiento actual con `useIdSelection`: `DocumentsPage.tsx:84-95`,
  `HistoryPage.tsx:27-29`, `GenerationsPage.tsx:114-116`); el checkbox de cabecera solo refleja
  el estado de `targetRows`, no borra selección ajena al filtro.

### 5.4 Decisiones cerradas

| D | Decisión | Estado |
|---|---|---|
| D-1 | «Descargar todo» y «Eliminar todo» actúan como máximo sobre lo cargado en la vista: 100 filas en Documentos y Resultados, 100 en Historial de generaciones; no se pagina la API ni se añaden endpoints de lote. | Cerrada (responsable, 2026-12-22) |
| D-2 | El único control de selección masiva es el checkbox de cabecera de `DataTable` en las tres tablas (selecciona todo lo filtrado cargado y permite deseleccionarlo); no se añade botón de texto «Seleccionar todo (N)». | Cerrada (responsable, 2026-12-23) |
| D-3 | Botones «Descargar todo (N)» y «Eliminar todo (N)» con el estilo del botón «Actualizar» de Historial (`size="medium"`, `variant="outlined"`, `startIcon`, `minHeight 42`, `px 2.5`), en la zona derecha de la cabecera y de izquierda a derecha; Descargar en color primario e Eliminar en color error. | Cerrada (responsable, 2026-12-23) |
| D-4 | En Historial, «Eliminar todo» omite las generaciones en curso y elimina las terminadas (informa cuántas se omitieron); solo se deshabilita si todas las filtradas están en curso. | Cerrada (responsable, 2026-12-23) |
| D-5 | «Descargar todo (N)» y «Eliminar todo (N)» solo aparecen con 2 o más filas seleccionadas; N = seleccionadas y actúan sobre lo seleccionado (también fuera del filtro). Con una operación en curso quedan deshabilitados con Tooltip de motivo; con 1 seleccionada no aparecen (el icono de fila ya cubre la función). | Cerrada (responsable, 2026-12-23; ajustada en revisión) |
| D-6 | En Resultados, «Eliminar todo» tolera fallos parciales (`allSettled`, «Se eliminaron X de N», lista de fallidas y reintento en el diálogo). | Cerrada (responsable, 2026-12-23) |
| D-7 | Semántica con filtros: marcar añade solo lo filtrado sin duplicar y sin perder lo marcado fuera del filtro; desmarcar quita solo lo filtrado; «Limpiar selección» vacía todo. | Cerrada (responsable, 2026-12-23) |
| D-8 | «Limpiar selección» aparece desde 1 seleccionada, con el mismo estilo outlined medium que los botones de lote y sin texto de conteo de seleccionadas. | Cerrada (responsable, 2026-12-23; revisión) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/documents/pages/DocumentsPage.tsx` | `onToggleAll` sobre `filtered` con `selection.toggleMany` (`:92-95`); `onToggleAll` y `selected` a la card; botones de lote cableados a `requestDownload(selected)`/`requestDelete(selected)`. |
| 2 | `frontend/src/features/documents/components/DocumentsTableCard.tsx` | `selection.headerCheckbox` global (tri-estado sobre `filtered`, aria nuevo); controles de lote con `BulkActions` sobre `selected` (D-5, D-8); props de estado global (deja de usar `onTogglePage`). Sin botón de texto de selección (D-2). |
| 3 | `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` y `frontend/src/features/documents/pages/DocumentsPage.test.tsx` | Actualizar expectativas del aria-label viejo («de la página» → global: `DocumentsTableCard.test.tsx:68,132,233,247,253`; `DocumentsPage.test.tsx:210,442,538`) y tests de selección/acciones de lote. |
| 4 | `frontend/src/features/history/hooks/useHistoryQuery.ts` | Devolver las filas filtradas/ordenadas completas (`sorted`, `:28-35`, p. ej. `filteredRows`) además de `rows` y `totalCount` (`:68-81`). |
| 5 | `frontend/src/features/history/services/historyService.ts` | D-6: `deleteExecutions` (`:27-34`) pasa de `Promise.all` a `Promise.allSettled` y devuelve las borradas y las fallidas (sin lanzar por un fallo parcial). |
| 6 | `frontend/src/features/history/hooks/useExecutions.ts` | D-6: `remove` (`:25-33`) usa el resultado parcial de `deleteExecutions`: actualiza la lista solo con las borradas y devuelve `{ deletedIds, failures }` para que la página informe y reintente. |
| 7 | `frontend/src/features/history/pages/HistoryPage.tsx` | `onToggleAll` sobre `filteredRows` con `selection.toggleMany`; controles de lote cableados a `requestDownload(selected)`/`requestDelete(selected)`; `confirmDelete` maneja el resultado parcial de D-6 («Se eliminaron X de N», deja las fallidas en el diálogo). |
| 8 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | `headerCheckbox` en `selection`, controles de lote con `BulkActions` sobre `selected` (D-3/D-5/D-8) y textos/aria; mantiene iconos por fila y su `DataTable`. |
| 9 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx`, `frontend/src/features/history/pages/HistoryPage.test.tsx`, `frontend/src/features/history/hooks/useHistoryQuery.test.ts`, `frontend/src/features/history/services/historyService.test.ts` y `frontend/src/features/history/hooks/useExecutions.test.ts` | Tests nuevos de checkbox global, botones, destinos y filtros; ampliar los de `deleteExecutions`/`remove` a fallo parcial (`:59-` de `historyService.test.ts`, `:43-57` de `useExecutions.test.ts`) y el de la página con fallo parcial. |
| 10 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | `onToggleAll` sobre `results` con `selection.toggleMany`; «Descargar todo»/«Eliminar todo» sobre `selection.selected` (`onDownload(selected)`/`requestDelete`), con «Eliminar todo» filtrando las activas con `isActiveStatus` (D-4). |
| 11 | `frontend/src/features/generation/components/GenerationListCard.tsx` | `headerCheckbox` en `selection` y controles de lote con `BulkActions` sobre `selected` (D-3/D-5/D-8) en `ListHeader`; «Eliminar todo» con el Tooltip de D-4 (mezcla o todas en curso); conserva bloqueo por activas (`:115-120`) y acciones de fila (`:291-345`). |
| 12 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` y `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | Tests nuevos de selección global, botones de lote, destinos y D-4 (mezcla activas/terminadas, todas activas, Tooltip y Snackbar). |
| 13 | `frontend/docs/issues/issue_d-15_tablas_seleccionar_descargar_eliminar_todo.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render y README raíz.
- `frontend/package.json` / `package-lock.json` (sin dependencias nuevas),
  `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`.
- La base compartida de d-19/d-20: `frontend/src/shared/components/DataTable.tsx`,
  `frontend/src/shared/hooks/useIdSelection.ts`, `frontend/src/shared/utils/selection.ts` y
  `frontend/src/shared/components/RowActionButton.tsx` (ya traen checkbox de cabecera,
  selección por ids y botón de fila; d-15 solo los configura. Si el implementador cree
  necesario cambiarlos, lo anota en §13 y lo consulta antes).
- Los hooks/servicios de datos (`useDocuments.ts`, `useDocumentDownload.ts`,
  `documentsService.ts`, `useDownloadExecutions.ts`, `useGenerationList.ts`,
  `generationService.ts`): solo se consumen. Cambios permitidos en `history/**`: exponer las
  filas filtradas en `useHistoryQuery.ts` (fila 4), la tolerancia a fallos parciales de D-6 en
  `historyService.ts` y `useExecutions.ts` (filas 5-6) y el manejo parcial en `HistoryPage`.
  En particular no se toca la descarga simulada de Resultados (`buildMockDownload`) ni los
  endpoints.
- Los iconos de fila, sus textos, `getActionTargets`, los diálogos existentes y sus textos
  (salvo los `N` que ya muestran), la vista previa, el pipeline, Trazabilidad, d-14 (atajos) y
  las rutas/paths.
- Los topes `DOCUMENTS_LIMIT=100` / `LIST_LIMIT=100`: no se suben ni se pagina la API.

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

- **Documentos** (`DocumentsTableCard.test.tsx`, `DocumentsPage.test.tsx`):
  - Con 2 páginas de filas filtradas (p. ej. 12 documentos, pageSize 5): el checkbox de
    cabecera está vacío; al pulsarlo selecciona los 12 (no solo los 5 de la página) y con
    2+ seleccionadas aparecen «Descargar todo (12)» y «Limpiar selección» (sin texto de
    conteo); vuelve a pulsarlo y quedan 0 (sin controles de lote); estado indeterminado con
    selección parcial; sin filas, cargando o con error queda deshabilitado y sin selección no
    hay controles de lote.
  - Con filtro por nombre/tipo activo, marcar el checkbox de cabecera selecciona solo las
    filas filtradas cargadas; los ids seleccionados antes fuera del filtro no se pierden
    (coherente con la sección 5.1); `aria-label` ya no dice «de la página».
  - Con 1 seleccionada solo aparece «Limpiar selección» (estilo outlined medium, sin conteo) y
    no aparecen los botones de lote; la fila mantiene su icono de descarga directa.
  - «Descargar todo (N)» con N ≥ 2 seleccionadas abre `ConfirmDownloadDocumentsDialog` con
    esos N destinos y confirma llamando a la descarga.
  - «Eliminar todo (N)» con N ≥ 2 seleccionadas abre `ConfirmDeleteDocumentDialog` con N
    destinos; confirmar llama a `removeDocuments` con los ids seleccionados (mock de
    servicio) y el Snackbar muestra el resultado; un 409 parcial mantiene el diálogo con los
    fallidos.
  - Durante una operación en curso los botones de lote quedan deshabilitados con Tooltip de
    motivo. Los iconos de fila siguen actuando sobre la selección (test existente de
    destinos).
- **Resultados** (`ExecutionHistoryTableCard.test.tsx`, `HistoryPage.test.tsx`,
  `useHistoryQuery.test.ts`):
  - `useHistoryQuery` devuelve las filas filtradas completas (todas las páginas) además de la
    página.
  - Checkbox de cabecera tri-estado con 2 páginas y filtros; seleccionar todo marca todos los
    ids filtrados; deseleccionar deja intactos los ids fuera del filtro.
  - Con 2+ seleccionadas aparecen «Descargar todo (N)» y «Eliminar todo (N)» y actúan sobre
    lo seleccionado (aunque venga de fuera del filtro); con 1 seleccionada solo aparece
    «Limpiar selección» y la fila mantiene su icono de descarga directa; sin selección no hay
    controles de lote.
  - «Descargar todo (N)» abre `ConfirmDownloadDialog` y llama a la descarga con lo
    seleccionado (el servicio sigue siendo el mock).
  - «Eliminar todo (N)» abre `ConfirmDeleteDialog` con N destinos y llama a `remove` con esos
    ids; con fallo parcial (D-6): `historyService.deleteExecutions`/`useExecutions.remove` no
    rechazan el conjunto, el diálogo queda con las fallidas y muestra «Se eliminaron X de N»
    más el detalle, y se puede reintentar; si todo va bien, cierra.
  - `historyService.deleteExecutions` y `useExecutions.remove` (D-6): con una fallida y una
    borrada no lanzan, devuelven/actualizan solo las borradas y listan las fallidas
    (`historyService.test.ts`, `useExecutions.test.ts`).
- **Historial de generaciones** (`GenerationListCard.test.tsx`, `GenerationsPage.test.tsx`):
  - Checkbox de cabecera sobre `results` filtrado (no solo `rows`), con estados y textos.
  - Con 1 seleccionada solo aparece «Limpiar selección»; con 2+ seleccionadas aparecen
    «Descargar todo (N)» y «Eliminar todo (N)» y actúan sobre lo seleccionado.
  - «Descargar todo (N)» llama a `onDownload(selected)` (abre `GenerationDownloadDialog`).
  - «Eliminar todo (N)» (D-4): con M terminadas y A activas seleccionadas llama a
    `requestDelete` solo con las M (no intenta las activas), el diálogo lista M, el Tooltip
    avisa «Se eliminarán las M terminadas; se omitirán las A en curso» y el Snackbar añade
    «A en curso no se eliminaron.»; con todas activas seleccionadas el botón queda
    deshabilitado con Tooltip «Todas las generaciones están en curso»; si falla alguna de las
    M, el diálogo las conserva para reintentar (mismo camino que `deleteGenerations`).
  - Los iconos por fila y el bloqueo con activas siguen como antes (`deleteBlockedReason`).
- **Cobertura:** los archivos tocados deben mantener los umbrales de `vitest.config.ts:22-27`
  (hoy 95/90/95/95). `DataTable.test.tsx:112-160` ya cubre `headerCheckbox` (checked,
  indeterminate, disabled, onChange, aria); no hace falta duplicar esos tests en las cards,
  solo comprobar que cada vista lo configura bien.

### 7.2 Checklist manual (navegador)

1. Documentos con > 10 documentos: sin selección no hay controles de lote; al marcar 1 solo
   aparece «Limpiar selección»; el checkbox de cabecera selecciona todos los cargados (todas
   las páginas) y con 2+ aparecen «Descargar todo (N)»/«Eliminar todo (N)» con N = seleccionadas;
   pulsarlo otra vez deselecciona; con selección parcial se ve indeterminado.
2. Documentos: filtrar por nombre/tipo, comprobar que el checkbox de cabecera marca las
   filtradas y que los botones de lote toman N = seleccionadas (incluidas las seleccionadas
   fuera del filtro). «Eliminar todo» con un documento con generaciones muestra el 409 en el
   diálogo y conserva el resto.
3. Resultados: checkbox de cabecera y botones de lote con filtros de estado/texto/clustering;
   «Descargar todo» con 2+ seleccionadas abre el diálogo de descarga (simulada); con 1
   seleccionada no aparece y se usa el icono de la fila; «Eliminar todo» pide confirmación y
   borra los seleccionados; con una generación activa entre lo seleccionado se produce fallo
   parcial y se muestra «Se eliminaron X de N» con las fallidas en el diálogo para reintentar
   (D-6).
4. Historial de generaciones: checkbox de cabecera sobre lo filtrado; «Descargar todo» con 2+
   seleccionadas abre el diálogo y descarga el ZIP; «Eliminar todo» con mezcla de terminadas y
   activas elimina solo las terminadas y avisa cuántas en curso se omitieron; con todas activas
   el botón queda deshabilitado con su Tooltip (D-4); los iconos de fila mantienen su
   comportamiento.
5. En las tres vistas: «Limpiar selección» (outlined, sin conteo) aparece desde 1 seleccionada
   y limpia todo; cambiar de página o filtro conserva la selección fuera del filtro; con lista
   vacía o error los controles no rompen; móvil 390 px sin desbordes; consola sin errores.
6. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; anotar el tamaño de la carga inicial.

### 7.3 Orden de trabajo, commits y handoff

1. El implementador parte de `main` (cuando la PR #157 esté mergeada; incluye d-19 y d-20) o
   de una rama nueva creada desde `main`. Si la PR #157 aún no está mergeada, parte de
   `origin/docs/issues-d-15-a-d-18`; **no trabaja en `main`**.
2. Un commit de implementación (o sub-commits que compilen por vista: Documentos, Resultados,
   Historial) con código y tests; actualizar este .md en sitio (cabecera 🟡, checklist, §13 con
   evidencia real) en el mismo push.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run test`,
   `npm run test:coverage`, `npm run lint`, `npm run build` y `npm run perf:check`, más el
   resultado del checklist manual §7.2.
4. El responsable revisa visualmente y cierra (✅); nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

Sin decisiones abiertas: todas quedaron fijadas en §5.4 (D-1 a D-7, responsable, 2026-12-22 y
2026-12-23). Cualquier cambio posterior se anota aquí como O-x nueva antes de implementar.

## 9. Riesgos

- **«Todo» mal entendido como el total del backend:** el usuario puede pensar que Eliminar
  todo borra los C > 100 documentos; la etiqueta con N y el aviso existente «Mostrando los
  primeros N de M…» (`DocumentsTableCard.tsx:295-300`) y el subtítulo de Historial
  (`GenerationListCard.tsx:213-215`) lo acotan; documentar en §13 y no añadir una paginación
  silenciosa. Para Resultados no hay hoy aviso de >100: si el backend tiene más de 100
  generaciones, N será 100; añadir el mismo aviso en Resultados queda para otro issue.
- **Acción destructiva masiva accidental:** «Eliminar todo (N)» aparece solo con 2+
  seleccionadas y apunta a esas N (pueden incluir seleccionadas fuera del filtro). Mitigación:
  confirmación existente con cantidad y lista (diálogos), etiqueta con N, y no reutilizar el
  botón como borrado sin diálogo. No convertir «Limpiar selección» en eliminar.
- **Descarga de 100 archivos en Documentos:** 100 `GET` secuenciales + ZIP en cliente (hoy
  `useDocumentDownload` ya secuencia y arma el ZIP); puede tardar y fallar a medias; se
  mantiene el resultado actual (ZIP con los que llegaron + aviso de fallidos) y la guarda de
  doble clic. No paralelizar sin cambiar el hook (fuera de alcance).
- **Resultados sigue simulado:** «Descargar todo» allí generará el `.txt` mock hasta d-13; no
  confundirlo con una descarga real; anotar en §13 y en la UI si el texto actual ya lo aclara.
- **Fallos parciales al eliminar:** cubiertos por D-6 (Resultados: `allSettled`, «Se
  eliminaron X de N» y reintento) y D-4 (Historial: se omiten las activas); tests de ambos y
  comprobar que no se marca como eliminado lo que falló.
- **Omitir activas en Historial (D-4):** si no se filtra bien (`isActiveStatus`/`isCancelling`,
  `generationMappers.ts:130-136`), se intentaría borrar activas y llegarían 409; el diálogo
  debe listar solo las M eliminables y no prometer N; probar mezcla y «todas en curso».
- **Selección fuera de filtro:** si el usuario selecciona filas en un filtro, cambia a otro y
  desmarca el checkbox de cabecera, solo se quitan las del filtro actual (recomendado);
  explicar en tests para no confundirlo con «Limpiar selección».
- **Cobertura y presupuesto:** los botones/iconos nuevos no deben introducir imports pesados
  ni bajar los umbrales; `npm run perf:check` tras el build.

## 10. Criterios de cierre

- [x] Checkbox de cabecera tri-estado global (filas filtradas cargadas, todas las páginas) en
      Documentos, Resultados e Historial de generaciones, configurado con
      `selection.headerCheckbox` de `DataTable` (sin tocar `shared/`; único control de
      selección masiva, D-2), con texto/aria en español y estados accesibles; Documentos deja
      de decir «de la página». Marcar añade todo lo filtrado sin duplicar y desmarcar quita
      solo lo filtrado (lo seleccionado fuera del filtro no se pierde); «Limpiar selección»
      sigue vaciando todo (§5.1).
- [x] Botones «Descargar todo (N)» y «Eliminar todo (N)» solo con 2+ seleccionadas (D-5),
      con el estilo del botón «Actualizar» y a la derecha de la cabecera (D-3); actúan sobre
      lo seleccionado con N = seleccionadas, con diálogo/confirmación y Snackbar/errores de
      los flujos existentes; deshabilitados con motivo durante una operación en curso.
- [x] «Limpiar selección» visible desde 1 seleccionada, con el mismo estilo outlined medium
      (D-8), sin texto de conteo; limpia toda la selección y oculta los controles de lote.
- [x] Documentos: «Descargar todo» usa `useDocumentDownload` (ZIP cliente); «Eliminar todo»
      usa `removeDocuments` (allSettled, 409 visibles). Resultados: descarga por el flujo
      simulado actual; «Eliminar todo» tolera fallos parciales (D-6). Historial: descarga real;
      «Eliminar todo» omite las activas y borra las terminadas, con aviso de las omitidas y
      deshabilitado solo si todas están en curso (D-4).
- [x] Los iconos de fila, la selección por fila, los bloqueos con activas y los textos de los
      diálogos no regresionan (tests existentes en verde).
- [x] Tests nuevos/actualizados de las tres vistas; `npm run lint`, `npm run build`,
      `npm run test`, `npm run test:coverage` y `npm run perf:check` verdes, con output real en
      §13.
- [x] Sin cambios fuera de §6 (`git show --stat` acotado); sin dependencias nuevas; backend y
      contrato intactos; sin errores de consola.
- [x] Checklist manual §7.2 corrido y anotado en §13, incluido el tamaño de la carga inicial.
- [x] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado, §13 con
      evidencia real, rama/commit empujados; el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `8810ebc` (2026-12-23, con d-19 y d-20) |
|---|---|
| Documentos: carga y tope | `frontend/src/features/documents/constants.ts:4-7` · `frontend/src/features/documents/hooks/useDocuments.ts:26-31,42-70` · `frontend/src/features/documents/pages/DocumentsPage.tsx:62-89,92-95` |
| Documentos: selección y acciones | `frontend/src/features/documents/pages/DocumentsPage.tsx:92-95,122-178,198-224` · `frontend/src/features/documents/components/DocumentsTableCard.tsx:71-122,170-176,178-233,264-275,295-300,310-321` · `frontend/src/shared/hooks/useIdSelection.ts:20-37` · `frontend/src/shared/utils/selection.ts:22-32` · `frontend/src/shared/components/DataTable.tsx:36-49,158-178` |
| Documentos: descarga y diálogos | `frontend/src/features/documents/hooks/useDocumentDownload.ts:30-84` · `frontend/src/features/documents/components/ConfirmDeleteDocumentDialog.tsx` · `frontend/src/features/documents/components/ConfirmDownloadDocumentsDialog.tsx` |
| Resultados: carga, filtros y tope | `frontend/src/features/history/services/historyService.ts:13,18-26,27-34` · `frontend/src/features/history/hooks/useHistoryQuery.ts:22-81` · `frontend/src/features/history/hooks/useExecutions.ts:25-33` · `frontend/src/features/history/pages/HistoryPage.tsx:25-29,77-100,142-164` |
| Resultados: tabla y acciones | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:74-130,171-212,244-264,287-321` · `frontend/src/shared/utils/selection.ts:22-32` · `frontend/src/shared/components/RowActionButton.tsx:22-42` · `frontend/src/features/history/services/historyService.ts:27-44` |
| Resultados: descarga simulada | `frontend/src/features/history/services/historyService.ts:37-44` · `frontend/src/features/history/hooks/useDownloadExecutions.ts` · `frontend/docs/issues/issue_d-13_descarga_resultados_hu_rf_cp.md:62-86` |
| Historial de generaciones | `frontend/src/features/generation/hooks/useGenerationList.ts:6-7` · `frontend/src/features/generation/pages/GenerationsPage.tsx:70-81,84-95,103-116,130-162,228-260` · `frontend/src/features/generation/components/GenerationListCard.tsx:115-120,198-261,291-345,402-434` · `frontend/src/features/generation/services/generationMappers.ts:130-136` |
| Base compartida (d-19/d-20) | `frontend/src/shared/components/DataTable.tsx:36-49,113-156,158-178,215` · `frontend/src/shared/hooks/useIdSelection.ts:12,20-37` · `frontend/src/shared/utils/selection.ts:1-32` · `frontend/src/shared/components/RowActionButton.tsx:22-42` · `frontend/src/shared/components/DataTable.test.tsx:112-160` |
| Límite del contrato | `backend/ai_service/api/routes/documents.py:42-49` · `backend/ai_service/api/routes/generations.py:39-48` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` · `frontend/src/features/documents/pages/DocumentsPage.test.tsx` · `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` · `frontend/src/features/history/pages/HistoryPage.test.tsx` · `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` · `frontend/src/features/history/hooks/useHistoryQuery.test.ts` · `frontend/src/features/generation/pages/GenerationsPage.test.tsx` · `frontend/src/features/generation/components/GenerationListCard.test.tsx` · `frontend/src/shared/components/DataTable.test.tsx` |

## 12. Pendientes para la serie (d-21+; NO en este issue)

- Endpoints de borrado/descarga en lote o paginación real del backend si algún día se decide
  cubrir más de las 100 filas cargadas (D-1 lo deja fuera; requeriría issue de backend).
- Descarga real de resultados en `Resultados` (d-13) una vez decidida la variante del banco.
- Extender la misma columna de duración (d-16) y las vistas previas locales (d-18) a otras
  vistas si el responsable lo pide.

## 13. Estado de implementación

**Estado:** ✅ cerrado el 2026-12-23 en la rama `issue_d-15_d-16` (base `main` `6c130b4`, PR #163)
tras revisión y prueba del responsable.

### 13.1 Contraste de §2 con el árbol vivo

- `6c130b4` solo añade los .md de la serie sobre `8810ebc`: las referencias de §2 coinciden. d-15 va
  encima de d-16, en un commit aparte; el único archivo de producción compartido es
  `ExecutionHistoryTableCard.tsx`.
- **«Todo» son las filas filtradas ya cargadas**, 100 como máximo por vista, no el total del servidor.
- **Resultados sigue simulado:** «Descargar todo» usa la descarga de prueba actual hasta d-13.
- **404 al eliminar en Resultados:** cuenta como eliminada, igual que ya hacía Historial: ya no existe.
- **Detalle del fallo parcial en Resultados:** va en una sola frase, no en lista, porque
  `ConfirmDeleteDialog` no respeta saltos de línea y está en «No se toca».
- **«Descargar todo» en Historial** no tiene estado «en curso»: la descarga ocurre dentro de su diálogo
  modal, que ya tapa la tabla.
- Cargando o con error el checkbox de cabecera queda deshabilitado; sin selección no hay
  controles de lote ni «Limpiar selección».
- Tests existentes ajustados: los que citaban «de la página» y los que contaban todos los checkboxes.
- **Excepción a §6 y §10, autorizada antes de hacerla:** se añade `shared/components/BulkActions.tsx` con
  su test. La primera versión repetía los botones y la cabecera en las tres tarjetas y SonarCloud
  rechazó la PR #163 por duplicación (10.5 %, máximo 3 %). Las piezas de d-19 y d-20 no se tocaron.
- **Ajustes pedidos en revisión (responsable, 2026-12-23; commits `5140ca7` y `4b989f0`, ver
  §13.4):** D-5 reescrita (botones de lote solo con 2+ seleccionadas, N = seleccionadas y
  actúan sobre lo seleccionado), D-8 nueva («Limpiar selección» mismo estilo outlined, sin
  texto de conteo, desde 1 seleccionada) y vacío de Documentos sin el botón «Ir a Nueva
  generación». Sin dependencias nuevas ni otros cambios fuera de §6/§10.

### 13.2 Evidencia de pruebas

Windows 11, **Node 24.24.0** portátil (la CI usa Node 24; con el 22.12 instalado en el equipo los
tests no arrancan, tampoco en `main`). Tests con pocos workers por la memoria del equipo (8 GB).

**Carga inicial:** la de «TOTAL inicial» en `perf:check`, abajo. Los tests incluyen los de d-16 y los 8
de `BulkActions`.

`npm run lint`

```text
> generatecases@0.0.0 lint
> eslint .

exit 0
```

`npm run build`

```text
> generatecases@0.0.0 build
> tsc -b && vite build

vite v8.4.4 building client environment for production...
transforming...
✓ 857 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.65 kB │ gzip:   0.34 kB
dist/assets/traceability-Cev67ez4.css          17.57 kB │ gzip:   3.68 kB
dist/assets/HistoryRoute-BbAVQsA-.js            0.22 kB │ gzip:   0.18 kB
dist/assets/ExecutionDetailRoute-DH7Oj340.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-Dp09EZ9E.js          0.32 kB │ gzip:   0.24 kB
dist/assets/saveBlob-Ch_XW-tm.js                0.34 kB │ gzip:   0.26 kB
dist/assets/rolldown-runtime-Dl_DZoUm.js        0.59 kB │ gzip:   0.35 kB
dist/assets/SettingsRoute-CDK73tQT.js           2.24 kB │ gzip:   1.16 kB
dist/assets/RowActionButton-hiYB6Hyf.js         5.38 kB │ gzip:   2.35 kB
dist/assets/stageProgress-BvnWTu4b.js           8.53 kB │ gzip:   3.63 kB
dist/assets/browser-BYE00aQ2.js                13.20 kB │ gzip:   6.46 kB
dist/assets/GenerationsRoute-YUiKzDmD.js       13.52 kB │ gzip:   5.23 kB
dist/assets/history-DKxQUTMm.js                20.06 kB │ gzip:   7.24 kB
dist/assets/DocumentsRoute-BXd1HXyj.js         22.54 kB │ gzip:   7.98 kB
dist/assets/generation-BlM2XVQB.js             31.09 kB │ gzip:   9.87 kB
dist/assets/index-fr5ddU9S.js                  34.19 kB │ gzip:  12.47 kB
dist/assets/vendor-react-CX7guKTK.js          310.39 kB │ gzip:  97.81 kB
dist/assets/vendor-mui-B0BvvpIP.js            373.55 kB │ gzip: 115.82 kB
dist/assets/traceability-BrwNbdPR.js          481.74 kB │ gzip: 152.76 kB

✓ built in 889ms
exit 0
```

`npm run test -- --maxWorkers=3`

```text
> generatecases@0.0.0 test
> vitest run --maxWorkers=3


 RUN  v5.1.2 …/frontend


 Test Files  76 passed (76)
      Tests  676 passed (676)
   Start at  21:51:06
   Duration  101.65s (environment 39%, tests 33%, import 17%, setup 9%, transform 2%)

Environment  jsdom was created 76 times · 109.97s total, 39% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

exit 0
```

`npm run test:coverage -- --maxWorkers=3`

```text
> generatecases@0.0.0 test:coverage
> vitest run --coverage --maxWorkers=3


 RUN  v5.1.2 …/frontend
      Coverage enabled with v8


 Test Files  76 passed (76)
      Tests  676 passed (676)
   Start at  21:52:52
   Duration  112.64s (tests 36%, environment 36%, import 16%, setup 9%, worker 2%, transform 1%)

Environment  jsdom was created 76 times · 108.93s total, 36% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   98.73 |    96.59 |   98.81 |   99.26 |
 app               |   98.75 |    95.83 |   97.43 |   98.52 |
  App.tsx          |       0 |      100 |       0 |       0 | 6
  AppShell.tsx     |     100 |    93.75 |     100 |     100 | 64
 app/providers     |   97.01 |      100 |   94.11 |   96.55 |
  AppProviders.tsx |       0 |      100 |       0 |       0 | 9
  theme.ts         |       0 |      100 |     100 |       0 | 8
 components/layout |   73.68 |    94.44 |      60 |   73.68 |
  AppLayout.tsx    |   73.68 |    94.44 |      60 |   73.68 | ...02,177-195,212
 ...ocuments/hooks |   95.93 |    89.83 |   95.45 |   97.11 |
  ...ntDownload.ts |     100 |    91.66 |     100 |     100 | 78
  ...entPreview.ts |   91.52 |     87.5 |    90.9 |   93.75 | 76-77,95
 ...ocuments/pages |   99.01 |    95.65 |     100 |     100 |
  ...mentsPage.tsx |   99.01 |    95.65 |     100 |     100 | 157,259
 ...ocuments/utils |     100 |       96 |     100 |     100 |
  ...entPreview.ts |     100 |       95 |     100 |     100 | 34
  messages.ts      |     100 |    95.83 |     100 |     100 | 36
 ...ion/components |   99.67 |    98.43 |   99.18 |     100 |
  ...ploadCard.tsx |     100 |    98.75 |     100 |     100 | 58
  ...ailDialog.tsx |   99.01 |    94.84 |   97.77 |     100 | ...95-226,238,647
 ...neration/hooks |   99.25 |     94.2 |     100 |     100 |
  ...onProgress.ts |     100 |    93.75 |     100 |     100 | 28
  ...Generation.ts |   98.85 |    93.18 |     100 |     100 | 44,94,126
 ...neration/pages |   99.51 |    97.29 |     100 |     100 |
  ...utionPage.tsx |     100 |    98.96 |     100 |     100 | 506
  ...ationPage.tsx |   94.44 |       90 |     100 |     100 | 52
  ...tionsPage.tsx |     100 |    95.12 |     100 |     100 | 90-91
 ...ory/components |   89.04 |    88.63 |    92.5 |    90.9 |
  ...ltersCard.tsx |     100 |       75 |     100 |     100 | 32
  ...dFileName.tsx |   38.46 |    18.18 |      25 |   45.45 | 34-42
 .../history/hooks |     100 |    83.33 |     100 |     100 |
  useExecutions.ts |     100 |       50 |     100 |     100 | 41
  ...storyQuery.ts |     100 |       75 |     100 |     100 | 57
 .../history/pages |   98.61 |    97.61 |     100 |   98.57 |
  HistoryPage.tsx  |   98.46 |    95.83 |     100 |   98.41 | 25
 .../history/utils |     100 |    97.18 |     100 |     100 |
  historyQuery.ts  |     100 |    95.74 |     100 |     100 | 71-72
 ...ity/components |      99 |    96.89 |     100 |     100 |
  GraphView.tsx    |   98.15 |    93.44 |     100 |     100 | ...28,358,416-426
  ...yExplorer.tsx |   98.68 |    93.33 |     100 |     100 | 140-147,163,194
 ...ability/layout |   97.19 |    93.61 |     100 |     100 |
  radial.ts        |   97.19 |    93.61 |     100 |     100 | 161-180,188
 ...ility/services |   99.26 |    94.76 |     100 |   99.55 |
  ...ilityGraph.ts |    98.8 |     93.6 |     100 |   99.24 | 37
  ...lityMapper.ts |     100 |    96.66 |     100 |     100 | 194,242
 shared/api        |   98.85 |    95.31 |     100 |     100 |
  http.ts          |   98.52 |    94.82 |     100 |     100 | 11-15,32
 shared/components |   98.27 |    93.27 |     100 |     100 |
  BaseCard.tsx     |     100 |    94.11 |     100 |     100 | 90
  BulkActions.tsx  |     100 |    94.11 |     100 |     100 | 100
  CardHeader.tsx   |   66.66 |    66.66 |     100 |     100 | 27-39,57
  StatusChip.tsx   |     100 |    83.33 |     100 |     100 | 37
 shared/hooks      |     100 |    98.59 |     100 |     100 |
  useAsyncData.ts  |     100 |    98.59 |     100 |     100 | 176
-------------------|---------|----------|---------|---------|-------------------

=============================== Coverage summary ===============================
Statements   : 98.73% ( 2966/3004 )
Branches     : 96.59% ( 2214/2292 )
Functions    : 98.81% ( 919/930 )
Lines        : 99.26% ( 2576/2595 )
================================================================================
exit 0
```

`npm run perf:check`

```text
> generatecases@0.0.0 perf:check
> node scripts/perf-budget.mjs


Carga inicial de «/» (●) y chunks diferidos — kB

  archivo                                     crudo     gzip   brotli
  traceability-BrwNbdPR.js                    470.5    147.8    125.1
● vendor-mui-B0BvvpIP.js                      364.8    112.1     93.1
● vendor-react-CX7guKTK.js                    303.1     94.3     81.9
● index-fr5ddU9S.js                            33.4     12.1     10.9
  generation-BlM2XVQB.js                       30.4      9.6      8.7
  DocumentsRoute-BXd1HXyj.js                     22      7.8        7
  history-DKxQUTMm.js                          19.6        7      6.3
  browser-BYE00aQ2.js                          12.9      6.3      5.7
  GenerationsRoute-YUiKzDmD.js                 13.2      5.1      4.6
  traceability-Cev67ez4.css                    17.2      3.6      3.1
  stageProgress-BvnWTu4b.js                     8.3      3.5      3.2
  RowActionButton-hiYB6Hyf.js                   5.3      2.3        2
  SettingsRoute-CDK73tQT.js                     2.2      1.1        1
● rolldown-runtime-Dl_DZoUm.js                  0.6      0.3      0.3
  saveBlob-Ch_XW-tm.js                          0.3      0.3      0.2
  ExecutionRoute-Dp09EZ9E.js                    0.3      0.2      0.2
  ExecutionDetailRoute-DH7Oj340.js              0.3      0.2      0.2
  HistoryRoute-BbAVQsA-.js                      0.2      0.2      0.2

TOTAL inicial: 4 archivos JS, 701.9 kB crudo / 218.9 kB gzip / 186.2 kB brotli  (sin CSS bloqueante: los estilos los inyecta Emotion desde el JS)
Chunk diferido más pesado: traceability-BrwNbdPR.js — 147.8 kB gzip (se descarga solo al entrar a su ruta)

Presupuesto: inicial ≤ 250 kB gzip · chunk lazy ≤ 200 kB gzip

Dentro del presupuesto.
exit 0
```

### 13.3 Prueba manual

El checklist §7.2 se corrió **automatizado, no a mano**: Chrome headless sobre el build de la rama
con una **API simulada**, no contra el backend real. Queda para el responsable una pasada a mano.

Con 12 documentos y 12 generaciones (8 terminadas y 4 en curso):

1. **Checkbox de cabecera (las tres vistas):** vacío → 12 de las 3 páginas → indeterminado con 11 → 0. Se
   conserva al cambiar de página y «Limpiar selección» vacía todo. ✔
2. **Documentos:** con filtro suma a lo marcado fuera. «Descargar todo (4)» pide exactamente 4 archivos;
   «Eliminar todo (4)» con un 409 borra 3 y deja el fallido en el diálogo. ✔
3. **Resultados:** 12 abre el diálogo y 1 descarga directo. «Eliminar todo (12)» con 4 en curso muestra «Se
   eliminaron 8 de 12…» con las fallidas; el reintento elimina las 4. ✔
4. **Historial:** tooltip «Se eliminarán las 8 terminadas; se omitirán las 4 en curso», solo 8 `DELETE` y
   aviso final. Con todas en curso, deshabilitado con su motivo. ✔
5. **Vacío, error y carga:** botones deshabilitados con motivo en las tres vistas. ✔
6. **390 px:** botones dentro de la pantalla y sin desborde de página (Resultados desbordaba 37 px en `main`;
   ya no). Consola sin errores. ✔

Tras extraer `BulkActions` se repitió todo, y la cabecera quedó idéntica (posición, tamaño y colores) a 1280
y 390 px.

No se probó con 100 filas reales ni la descarga real del ZIP de Historial (solo que abre su diálogo).

### 13.4 Ajustes de revisión y evidencia final

**Ajuste 1 (commit `5140ca7`, 2026-12-23): acciones de lote solo con selección múltiple**
- **D-5 reescrita:** «Descargar todo (N)» y «Eliminar todo (N)» solo aparecen con 2 o más filas
  seleccionadas; N = seleccionadas y actúan sobre lo seleccionado (incluido lo seleccionado
  fuera del filtro actual). Con una operación en curso quedan deshabilitados con Tooltip de
  motivo; con 1 seleccionada no aparecen (el icono de fila ya cumple la descarga/borrado).
- **D-8 nueva:** «Limpiar selección» aparece desde 1 seleccionada, con el mismo estilo outlined
  medium que los botones de lote (minHeight 42, px 2.5), sin texto de conteo.
- `BulkActions` pasa a recibir solo `selectedCount` y los handlers; se elimina el texto del
  contador de seleccionadas y las ramas N = 0/N = 1 de los botones. Los cables de las tres
  vistas actúan sobre `selected`; en Historial «Eliminar todo» filtra activas de
  `selection.selected` (D-4). Tests ajustados y ampliados en las tres tarjetas/páginas y en
  `BulkActions.test.tsx`.

**Ajuste 2 (commit `4b989f0`, 2026-12-23): vacío de Documentos sin «Ir a Nueva generación»**
- Con `loadedCount === 0` la vista muestra solo «Aún no hay documentos subidos.»; se retira el
  botón y la prop `onCreateGeneration` de `DocumentsPage`/`DocumentsTableCard`, su export en
  `documents/index.ts` y la navegación en `DocumentsRoute`. Tests de vacío actualizados en
  `DocumentsTableCard.test.tsx`, `DocumentsPage.test.tsx` y `routes.test.tsx`.

§13.2 y §13.3 quedan como evidencia histórica del commit del implementador (`88d506c`) y
describen la versión anterior (botones siempre visibles con N = filtradas y contador de
seleccionadas; vacío con botón), superada por D-5/D-8 y el ajuste 2.

**Archivos tocados por los ajustes:** `frontend/src/shared/components/BulkActions.tsx` y su
test; `DocumentsTableCard.tsx`/`DocumentsTableCard.test.tsx`/`DocumentsPage.tsx`/
`DocumentsPage.test.tsx`/`documents/index.ts`; `DocumentsRoute.tsx` y `routes.test.tsx`;
`GenerationListCard.tsx`/`GenerationListCard.test.tsx`/`GenerationsPage.tsx`/
`GenerationsPage.test.tsx`; `ExecutionHistoryTableCard.tsx`/`ExecutionHistoryTableCard.test.tsx`/
`HistoryPage.test.tsx`; y este .md. Sin dependencias nuevas.

**Evidencia final tras mergear `origin/main` (`6f28515`, con d-17 y d-18) en la rama para
resolver el conflicto trivial de `documents/index.ts` (copia fuera de OneDrive, Node 24.22.1):**

- `npm run lint` → exit 0.
- `npm run build` → exit 0; `tsc -b && vite build`, 861 módulos. Hashes finales:
  `DocumentsRoute-J717vUSa.js` 19.11 kB (6.85 gzip), `GenerationsRoute-DMFYs9-k.js` 13.40 kB
  (5.18 gzip), `history-B69d1FxB.js` 19.98 kB (7.21 gzip), `index-D9xdHeGu.js` 40.93 kB
  (14.73 gzip), `RowActionButton-CF4o3juw.js` 5.21 kB (2.26 gzip).
- `npm run test -- --maxWorkers=3` → 79 archivos, **715/715 tests** en verde.
- `npm run test:coverage -- --maxWorkers=3` → 79 archivos, 715/715; global 98.76 stmts ·
  96.67 branch · 98.83 funcs · 99.28 lines; `BulkActions.tsx` 100/93.33/100/100.
- `npm run perf:check` → TOTAL inicial 4 archivos JS, 708.5 kB crudo / **220.9 kB gzip** /
  188.2 kB brotli; chunk diferido más pesado 147.8 kB gzip; dentro del presupuesto.
- La corrida previa al merge (76 archivos, 672/672, 218.9 kB gzip) quedó en el commit
  `4ab8062`; el merge trae las pruebas nuevas de d-17/d-18 (79 archivos, 715 tests).
- `verify_refs.py` y `verify_refs_basenames.py` sobre este .md → exit 0 (32 refs únicas, 60
  rangos/líneas; 54 citas de basename resueltas).

### 13.5 Revisión y cierre

- Revisión del agente (PR #163): diff de los commits `08e5b86`, `fac5146`, `88d506c`, `5140ca7`
  y `4b989f0` contra §6 y el «No se toca»; excepción autorizada de `BulkActions` (§13.1); refs
  verdes; lint, build, tests, cobertura y presupuesto reproducidos; sin cambios de backend ni
  contrato.
- Prueba del responsable (2026-12-23): probó la selección y «Eliminar todo» y funcionó como
  esperaba; pidió retirar el botón «Ir a Nueva generación» del vacío de Documentos (aplicado en
  `4b989f0`). Dio OK para cerrar.
- Estado: ✅ cerrado. Queda pendiente solo el merge de la PR #163, que hace el responsable; al
  mergear se cierran #139 y #104.
