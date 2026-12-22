# Issue d-15 — Tablas: «Seleccionar todo», «Descargar todo» y «Eliminar todo» (hasta las filas cargadas)

> **Estado:** 🔲 redactado (2026-12-22; pendiente de implementar)
> **Rama:** este .md vive en `docs/issues-d-15-a-d-18`, empujada a `origin/docs/issues-d-15-a-d-18`
> (base `main` `34b53c8`, 2026-12-22). La implementación parte de esta rama (o de una nueva
> creada desde ella) para que el .md y el código viajen juntos; `main` no se toca.
> **Numeración:** d-15. **NO consume** d-16, d-17 ni d-18 (redactados en esta misma tanda para
> los issues #104, #98 y #108); el siguiente libre es d-19. Comprobado el 2026-12-22 en todas
> las ramas remotas (`git ls-tree --name-only origin/<rama> frontend/docs/issues/`) y en GitHub
> (`gh issue list -R carlos-cas3/GenerateCases --state all`): no existe d-15..d-18.
> Relacionado en GitHub: **#139** (OPEN, «Boton de Eliminar todo, descargar todo y tambien para
> seleccionar todo o deseleccionar todo en las tablas»), sin cuerpo; este issue lo concreta.
> **Prioridad:** media · **Depende de:** nada funcional (reutiliza selección y acciones ya
> existentes; d-13 sustituirá la descarga simulada de Resultados, ver §4) · **Tipo:** frontend
> (UI, estado de selección y tests); sin backend, sin contrato, sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar, con refs verificadas sobre
> `main` `34b53c8` el 2026-12-22. Quien implementa contrasta §2 con el árbol vivo antes de
> tocar; si algo no coincide (p. ej. cambian los topes, las cards o los diálogos), lo anota en
> §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisión del responsable fijada (2026-12-22):** **D-1** «todo» en «Descargar todo» y
> «Eliminar todo» = como máximo **lo cargado en la vista** (100 en Documentos y Resultados; 100
> en Historial de generaciones), nunca todo el backend ni una paginación contra la API.

## 1. Qué hay que hacer (resumen ejecutivo)

En las tres tablas de la SPA —**Documentos**, **Resultados** (`/results`) e **Historial de
generaciones** (`/generations`)— añadir:

1. **Seleccionar todo / Deseleccionar todo** sobre el conjunto filtrado que la vista tiene
   cargado (todas sus páginas, como máximo 100 filas), con el checkbox de cabecera en
   tri-estado y un control visible que diga la acción.
2. Botones explícitos **«Descargar todo (N)»** y **«Eliminar todo (N)»** en cada tarjeta, donde
   `N` es el número de filas filtradas cargadas (D-1); abren los flujos y diálogos ya
   existentes con ese conjunto como destino.

Hoy la selección existe por checkbox, pero: solo Documentos tiene checkbox de cabecera y este
selecciona **la página actual** (`DocumentsTableCard.tsx:155-156,213,216`); Resultados e
Historial de generaciones solo tienen checkbox por fila y una cabecera sin checkbox
(`ExecutionHistoryTableCard.tsx:278-285`; `GenerationListCard.tsx:463-469`); y las acciones en
lote no tienen botón propio: se disparan desde el icono de una fila que ya esté seleccionada
(`getActionTargets` en `frontend/src/features/history/utils/selection.ts:14-19` y `frontend/src/features/documents/utils/selection.ts:7-9`). El resultado
visible de este issue es que el usuario puede hacer la operación masiva sin pasar por el icono
de una fila seleccionada y sin confundir «página» con «todo lo cargado».

No cambia el backend ni el contrato. En Resultados la descarga sigue siendo la simulada actual
(`historyService.ts:37-44`) mientras d-13 esté pendiente: «Descargar todo» allí ejecuta ese
mismo flujo y hereda su nota, no inventa una descarga nueva.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `34b53c8` el 2026-12-22.

### 2.1 Lo que sí existe hoy (común a las tres tablas)

- **Selección por ids derivada de la lista vigente** (no se guardan objetos obsoletos):
  Documentos `DocumentsPage.tsx:90-109`; Resultados `HistoryPage.tsx:27-34`; Historial de
  generaciones `GenerationsPage.tsx:112-123`.
- **Contador y «Limpiar selección»** en la cabecera de la tarjeta cuando hay algo marcado:
  Documentos `DocumentsTableCard.tsx:166-178`; Resultados
  `ExecutionHistoryTableCard.tsx:226-245`; Historial `GenerationListCard.tsx:335-346`.
- **Acciones por fila que actúan sobre la selección si la fila está marcada o solo sobre la
  fila si no**: `getActionTargets` (`history/utils/selection.ts:14-19`;
  `documents/utils/selection.ts:7-9`); en Historial la fila hace el mismo cálculo
  (`GenerationListCard.tsx:193-197`). Con 2+ seleccionadas se bloquean las acciones de a una
  («Ver resultados»/«Ver pipeline»).
- **Diálogos que ya aceptan N destinos**: eliminar y descargar en Documentos
  (`ConfirmDeleteDocumentDialog.tsx`, `ConfirmDownloadDocumentsDialog.tsx`), en Resultados
  (`ConfirmDeleteDialog.tsx`, `ConfirmDownloadDialog.tsx`) y en Historial
  (`ConfirmDeleteGenerationDialog.tsx`, `GenerationDownloadDialog.tsx`).

### 2.2 Documentos

- Carga una sola página del backend con `GET /documents?limit=100&offset=0`
  (`useDocuments.ts:28`); el tope es `DOCUMENTS_LIMIT = 100`
  (`documents/constants.ts:4`). Filtra y pagina **en cliente** sobre esos 100
  (`DocumentsPage.tsx:66-82`). Si el backend tiene más de 100, la tarjeta lo avisa
  («Mostrando los primeros N de M…», `DocumentsTableCard.tsx:197-202`).
- El checkbox de cabecera selecciona solo **las filas de la página**:
  `pageSelectedCount`/`allPageSelected` sobre `rows`
  (`DocumentsTableCard.tsx:154-156`), `disabled` sin filas (`:212`) y
  `onTogglePage(rows, !allPageSelected)` (`:213`), con `aria-label="Seleccionar todos los
  documentos de la página"` (`:216`). `togglePage` muta ids (`DocumentsPage.tsx:100-109`).
- **Descargar** con N destinos: ZIP armado en el cliente, secuencial, vía
  `useDocumentDownload` (`useDocumentDownload.ts:30-84`); 1 archivo se baja directo y 2+ pasan
  por confirmación (`DocumentsPage.tsx:134-146`).
- **Eliminar** con N destinos: un `DELETE` por id con `Promise.allSettled`; los 409
  `DOCUMENT_IN_USE` quedan como fallidos y el diálogo los muestra para reintentar
  (`useDocuments.ts:42-70`; `DocumentsPage.tsx:162-190`).
- **No hay** botón «Descargar todo» ni «Eliminar todo»: para descargar/eliminar varios hay que
  marcar filas y pulsar el icono de una fila marcada (`DocumentsTableCard.tsx:278-279,340-376`).

### 2.3 Resultados (`/results`)

- Carga `GET /generations?limit=100` (`historyService.ts:13,18-26`; el contrato admite
  `limit ≤ 100`) y filtra, ordena y pagina en cliente (`useHistoryQuery.ts:22-42`). Expone
  solo `rows` de la página y `totalCount` (filas filtradas totales, `:79-80`), no el arreglo
  filtrado completo.
- La cabecera de la tabla **no tiene checkbox**: solo un texto oculto «Seleccionar para
  descargar o eliminar» (`ExecutionHistoryTableCard.tsx:278-285`); el checkbox está por fila
  (`:406-423`). El contador de selección y «Limpiar selección» están en `:226-245`.
- **Descargar**: `useDownloadExecutions` llama a `historyService.downloadExecutions`, que hoy
  es **simulado** (`historyService.ts:37-44`, `buildMockDownload`; documentado en d-13 §2.1).
  Con 1 destino es directo y con 2+ abre `ConfirmDownloadDialog`
  (`HistoryPage.tsx:67-79`).
- **Eliminar**: `historyService.deleteExecutions` hace `Promise.all` de `DELETE
  /generations/{id}` por id (`historyService.ts:27-34`); si uno falla (p. ej. 409 de una
  generación activa) se rechaza el conjunto y `confirmDelete` muestra un error genérico
  (`HistoryPage.tsx:87-111`). No hay botón de lote en la cabecera; el borrado en lote se
  dispara desde el icono de una fila seleccionada (`ExecutionHistoryTableCard.tsx:540-560`).

### 2.4 Historial de generaciones (`/generations`)

- Carga `GET /generations?limit=100` con `LIST_LIMIT = 100` (`useGenerationList.ts:6-7`);
  filtra y pagina en cliente (`GenerationsPage.tsx:106-110`); un subtítulo visible ya declara
  «Se muestran hasta 100 generaciones…» (`GenerationListCard.tsx:320`).
- La cabecera **no tiene checkbox** (solo el texto oculto, `GenerationListCard.tsx:463-469`);
  el checkbox está por fila (`:201-206`). Contador y «Limpiar selección» en `:337-346`.
- **Descargar**: ZIP cliente real con la configuración y lo alcanzado por la generación
  (`GenerationDownloadDialog`, `onDownload` en `GenerationsPage.tsx:249-252`).
- **Eliminar**: `deleteGenerations` con `Promise.allSettled` y fallos parciales por 409
  (`GenerationsPage.tsx:69-98,141-160`); la acción de fila se bloquea si el destino incluye una
  generación activa (`deleteBlockedReason`, `GenerationListCard.tsx:160-167,197,284-292`).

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
   vacío) calculado sobre **las filas filtradas cargadas** (todas las páginas, N ≤ 100), y al
   pulsarlo selecciona o deselecciona esos ids; también hay un control visible con texto
   «Seleccionar todo (N)» / «Deseleccionar todo» (o equivalente) que hace lo mismo.
2. Las tres tarjetas muestran botones visibles **«Descargar todo (N)»** y **«Eliminar todo
   (N)»** con `N` = filas filtradas cargadas; si `N = 0` no se muestran o quedan deshabilitados
   con motivo. Al pulsarlos actúan sobre esas N filas por los flujos existentes (diálogo de
   confirmación cuando corresponde, Snackbar de resultado, errores dentro del diálogo).
3. En Documentos y Resultados, con filtros activos, «todo» = lo que queda tras los filtros
   (se ve en la etiqueta N y en el diálogo); sin filtros, las 100 cargadas. En Historial de
   generaciones igual sobre lo filtrado (hasta 100).
4. Los iconos de fila y su comportamiento actual no cambian (siguen actuando sobre la
   selección si la fila está marcada; si no, solo sobre esa fila).
5. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde, con tests nuevos para selección global, botones y destinos.

## 4. Alcance

**Dentro**

- `DocumentsTableCard`/`DocumentsPage`: checkbox de cabecera pasa de «página» a «filtrado
  cargado»; controles y botones de lote; cableado a `requestDownload`/`requestDelete` con
  `filtered` (`DocumentsPage.tsx:70-82`).
- `ExecutionHistoryTableCard`/`HistoryPage`/`useHistoryQuery`: checkbox de cabecera y botones
  de lote; exponer las filas filtradas completas desde `useHistoryQuery`; cableado a
  `requestDownload`/`requestDelete`.
- `GenerationListCard`/`GenerationsPage`: checkbox de cabecera y botones de lote; cableado a
  `onDownload`/`onDelete` con `results` (filtrado cargado, `GenerationsPage.tsx:109`).
- Tests unitarios y de página de las tres vistas; actualización de tests existentes que citan
  el `aria-label` viejo del checkbox de Documentos.
- Textos/aria-labels nuevos en español.

**Fuera**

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
  - Documentos: `filtered` (`DocumentsPage.tsx:70-73`; tope 100).
  - Resultados: el arreglo ordenado/filtrado que hoy se pagina en `useHistoryQuery` (hoy no
    se devuelve; se expone, p. ej. `filteredRows`/`sorted`, `useHistoryQuery.ts:79-80`).
  - Historial de generaciones: `results` (`GenerationsPage.tsx:109`; tope 100).
- **Selección:** sigue siendo una lista de ids derivada de la lista vigente (no se cambia el
  modelo). El checkbox de cabecera y el control «Seleccionar todo / Deseleccionar todo»
  operan sobre `targetRows`:
  - si **todas** las filas de `targetRows` están seleccionadas → quita esos ids de la
    selección (deja intactos los ids seleccionados que queden fuera del filtro actual);
  - si **no** lo están → añade a la selección todos los ids de `targetRows` (sin duplicar).
  - Estados visuales: marcado = todas; indeterminado = algunas (>0 y <N); vacío = ninguna.
  - Con `targetRows` vacío el checkbox queda deshabilitado (`aria-label` coherente) y no hay
    botón de lote activo.
  - «Limpiar selección» se conserva tal cual (vacía toda la selección, también lo que esté
    fuera del filtro).
- **Botones de lote:** «Descargar todo (N)» y «Eliminar todo (N)» actúan sobre `targetRows`
  (no sobre la selección parcial; para una selección parcial se siguen usando los iconos de
  fila marcadas). N es `targetRows.length` y se muestra en el texto del botón y en el
  `aria-label`; los diálogos ya muestran la cantidad/lista de destinos.
- **Sin filtros activos:** `targetRows` = las filas cargadas (100 si el backend tiene más;
  todas las que haya si tiene menos).
- **Descarga con 1 sola fila:** se reutiliza el comportamiento actual de cada vista (en
  Documentos/Resultados, descarga directa sin diálogo; en Historial, `GenerationDownloadDialog`
  ya se abre también para 1). El botón puede verse como «Descargar todo (1)» o esconderse y
  dejar el icono de fila; recomiendo mantenerlo visible para no cambiar de golpe la affordance
  (O-2).

### 5.2 Dónde se pintan los controles (recomendación)

- **Checkbox de cabecera** en la primera columna de cada `TableHead`:
  - Documentos: sustituye el actual `Checkbox` de página (`DocumentsTableCard.tsx:206-223`);
    cambia `checked`/`indeterminate` a `targetRows`, `onChange` al manejador global y el
    `aria-label` a «Seleccionar todos los documentos» / «Deseleccionar todos los documentos»
    (deja de decir «de la página»); actualizar sus tests (`DocumentsTableCard.test.tsx:68,132,233-253`).
  - Resultados e Historial: añadir el `Checkbox` en la celda de cabecera que hoy solo tiene el
    texto oculto (`ExecutionHistoryTableCard.tsx:278-285`;
    `GenerationListCard.tsx:463-469`), con `indeterminate` y `disabled` cuando no hay filas o
    está cargando.
- **Botones y control de selección:** en la zona de `headerAction`/`ListHeader` que ya muestra
  «N seleccionados · Limpiar selección» (Documentos `:166-178`; Resultados `:226-245`;
  Historial `:335-346`), o en una barra propia encima de la tabla si el ancho aprieta. Deben
  quedar siempre alcanzables cuando hay filas (`targetRows.length > 0`), no solo cuando ya hay
  selección; el contador de selección sigue apareciendo solo con selección > 0.
  Orden recomendado: `[Seleccionar todo (N) | Deseleccionar todo] [Descargar todo (N)]
  [Eliminar todo (N)]` y, si hay selección, el contador + «Limpiar selección». En móvil
  envuelven en varias líneas sin desbordar (mismo patrón que `ListHeader`, `:311-350`).
- Colores/iconos coherentes con lo existente: Descargar en primario con
  `FileDownloadOutlinedIcon`, Eliminar en error con `DeleteOutlineRoundedIcon`, ambos con
  Tooltip/aria-label; deshabilitados con motivo visible si hay una descarga/borrado en curso.

### 5.3 Cableado por vista

- **Documentos** (`DocumentsPage`): pasar a la card el conjunto `filtered` (o callbacks
  `onToggleAll`, `onDownloadAll`, `onDeleteAll`); `onToggleAll` añade/quita ids de `filtered`
  con la misma lógica de `togglePage` (`:100-109`) pero sobre `filtered`; «Descargar todo»
  llama a `requestDownload(filtered)` (ZIP actual secuencial con hasta 100 archivos,
  `useDocumentDownload.ts:46-80`); «Eliminar todo» llama a `requestDelete(filtered)` (diálogo
  actual; `removeDocuments` ya tolera fallos parciales 409).
- **Resultados** (`HistoryPage`): extender `useHistoryQuery` para devolver las filas filtradas
  ordenadas (p. ej. `filteredRows`), pasar a la card y cablear `requestDownload(filteredRows)`
  y `requestDelete(filteredRows)`. La descarga es hoy el mock (`historyService.ts:37-44`):
  con N destinos abre `ConfirmDownloadDialog` (`HistoryPage.tsx:67-79`) y genera el `.txt`
  simulado; dejarlo así y anotarlo. Para `Eliminar todo` con filas activas, ver O-3.
- **Historial de generaciones** (`GenerationsPage`): usar `results` (`queryGenerations`,
  `:109`) como `targetRows`; «Descargar todo» llama a `onDownload(results)` (abre
  `GenerationDownloadDialog`); «Eliminar todo» llama a `onDelete(results)` → diálogo y
  `deleteGenerations` (allSettled; los 409 de activas se listan como fallos). Si se quiere
  evitar el intento sobre activas, ver O-4.
- **Selección fuera del filtro:** mantener la selección existente al cambiar filtros (ya es
  el comportamiento actual: `DocumentsPage.tsx:64`, `HistoryPage.tsx:26-27`,
  `GenerationsPage.tsx:113-114`); el checkbox de cabecera solo refleja el estado de
  `targetRows`, no borra selección ajena al filtro.

### 5.4 Decisiones cerradas

| D | Decisión | Estado |
|---|---|---|
| D-1 | «Descargar todo» y «Eliminar todo» actúan como máximo sobre lo cargado en la vista: 100 filas en Documentos y Resultados, 100 en Historial de generaciones; no se pagina la API ni se añaden endpoints de lote. | Cerrada (responsable, 2026-12-22) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/documents/pages/DocumentsPage.tsx` | `toggleAll` sobre `filtered`; callbacks/`targetRows` a la card; cableado de Descargar/Eliminar todo a los handlers actuales (`:100-109,134-190`). |
| 2 | `frontend/src/features/documents/components/DocumentsTableCard.tsx` | Checkbox de cabecera global (tri-estado, texto/aria nuevo), botones «Seleccionar todo/Deseleccionar todo», «Descargar todo (N)», «Eliminar todo (N)»; tests de props. |
| 3 | `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` y `frontend/src/features/documents/pages/DocumentsPage.test.tsx` | Actualizar expectativas del checkbox («de la página» → global) y tests de selección/acciones de lote. |
| 4 | `frontend/src/features/history/hooks/useHistoryQuery.ts` | Devolver las filas filtradas/ordenadas completas (p. ej. `filteredRows`) además de `rows` y `totalCount` (`:68-81`). |
| 5 | `frontend/src/features/history/pages/HistoryPage.tsx` | Cablear selección global y botones de lote a `requestDownload`/`requestDelete` con las filas filtradas; `toggleAll` sobre ids. |
| 6 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Checkbox de cabecera, botones de lote y textos/aria; mantiene iconos por fila (`:276-324,388-570`). |
| 7 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx`, `frontend/src/features/history/pages/HistoryPage.test.tsx` y `frontend/src/features/history/hooks/useHistoryQuery.test.ts` | Tests nuevos de checkbox global, botones, destinos y filtros. |
| 8 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | `toggleAll` sobre `results`; cableado de «Descargar todo»/«Eliminar todo» a `onDownload`/`requestDelete` (`:109-160,233-257`). |
| 9 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Checkbox de cabecera y botones de lote en `ListHeader`/`TableHead`; conserva bloqueo por activas y acciones de fila (`:160-167,335-350,463-479`). |
| 10 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` y `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | Tests nuevos de selección global, botones de lote y destinos. |
| 11 | `frontend/docs/issues/issue_d-15_tablas_seleccionar_descargar_eliminar_todo.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render y README raíz.
- `frontend/package.json` / `package-lock.json` (sin dependencias nuevas),
  `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`.
- Los hooks/servicios de datos (`useDocuments.ts`, `useDocumentDownload.ts`,
  `documentsService.ts`, `historyService.ts`, `useExecutions.ts`, `useDownloadExecutions.ts`,
  `useGenerationList.ts`, `generationService.ts`): solo se consumen; el único cambio de hook es
  exponer las filas filtradas en `useHistoryQuery.ts` (fila 4). En particular no se toca la
  descarga simulada de Resultados (`buildMockDownload`) ni los endpoints.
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
    cabecera está vacío; al pulsarlo selecciona los 12 (no solo los 5 de la página) y el
    contador dice 12; vuelve a pulsarlo y quedan 0; estado indeterminado con selección
    parcial; sin filas o cargando queda deshabilitado.
  - Con filtro por nombre/tipo activo, «Seleccionar todo» selecciona solo las filas filtradas
    cargadas; los ids seleccionados antes fuera del filtro no se pierden (coherente con la
    sección 5.1); `aria-label` ya no dice «de la página».
  - «Descargar todo (N)» con N ≥ 2 abre `ConfirmDownloadDocumentsDialog` con esos N destinos y
    confirma llamando a la descarga; con N = 1 sigue la ruta directa; con `N = 0` no aparece
    (o está deshabilitado sin acción).
  - «Eliminar todo (N)» abre `ConfirmDeleteDocumentDialog` con N destinos; confirmar llama a
    `removeDocuments` con los ids filtrados (mock de servicio) y el Snackbar muestra el
    resultado; un 409 parcial mantiene el diálogo con los fallidos.
  - Los iconos de fila siguen actuando sobre la selección (test existente de destinos).
- **Resultados** (`ExecutionHistoryTableCard.test.tsx`, `HistoryPage.test.tsx`,
  `useHistoryQuery.test.ts`):
  - `useHistoryQuery` devuelve las filas filtradas completas (todas las páginas) además de la
    página.
  - Checkbox de cabecera tri-estado con 2 páginas y filtros; seleccionar todo marca todos los
    ids filtrados; deseleccionar deja intactos los ids fuera del filtro.
  - «Descargar todo (N)» con N ≥ 2 abre `ConfirmDownloadDialog` y llama a la descarga con
    todos los ids filtrados (el servicio sigue siendo el mock); con 1 es directo.
  - «Eliminar todo (N)» abre `ConfirmDeleteDialog` con N destinos y llama a `remove` con esos
    ids; ver O-3 para el caso de fallo parcial.
- **Historial de generaciones** (`GenerationListCard.test.tsx`, `GenerationsPage.test.tsx`):
  - Checkbox de cabecera sobre `results` filtrado (no solo `rows`), con estados y textos.
  - «Descargar todo (N)» llama a `onDownload` con las N generaciones filtradas (abre
    `GenerationDownloadDialog`); «Eliminar todo (N)» llama a `requestDelete` con esas N; con
    activas se aplica la regla de O-4 (bloqueo o fallos parciales) y se prueba lo decidido.
  - Los iconos por fila y el bloqueo con activas siguen como antes.
- **Cobertura:** los archivos nuevos/tocados deben mantener los umbrales de
  `vitest.config.ts:22-27` (hoy 95/90/95/95).

### 7.2 Checklist manual (navegador)

1. Documentos con > 10 documentos: el checkbox de cabecera selecciona todos los cargados
   (todas las páginas) y el contador coincide; pulsarlo otra vez deselecciona; con selección
   parcial se ve indeterminado.
2. Documentos: filtrar por nombre/tipo, comprobar que «Seleccionar todo» marca las filtradas y
   que «Descargar todo (N)»/«Eliminar todo (N)» muestran N = filtradas; sin filtros, N = lo
   cargado (100 si los hay). «Eliminar todo» con un documento con generaciones muestra el 409
   en el diálogo y conserva el resto.
3. Resultados: checkbox de cabecera y botones de lote con filtros de estado/texto/clustering;
   «Descargar todo» con N ≥ 2 abre el diálogo de descarga (simulada) y con N = 1 descarga
   directa; «Eliminar todo» pide confirmación y borra los seleccionados; anotar el
   comportamiento con generaciones activas (O-3).
4. Historial de generaciones: checkbox de cabecera sobre lo filtrado; «Descargar todo» abre
   el diálogo y descarga el ZIP; «Eliminar todo» con activas según O-4; los iconos de fila
   mantienen su comportamiento.
5. En las tres vistas: «Limpiar selección» limpia todo; cambiar de página o filtro conserva la
   selección fuera del filtro; con lista vacía o error los controles no rompen; móvil 390 px
   sin desbordes; consola sin errores.
6. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; anotar el tamaño de la carga inicial.

### 7.3 Orden de trabajo, commits y handoff

1. El implementador parte de `origin/docs/issues-d-15-a-d-18` (donde vive este .md) o de una
   rama nueva creada desde ella; **no trabaja en `main`**.
2. Un commit de implementación (o sub-commits que compilen por vista: Documentos, Resultados,
   Historial) con código y tests; actualizar este .md en sitio (cabecera 🟡, checklist, §13 con
   evidencia real) en el mismo push.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run test`,
   `npm run test:coverage`, `npm run lint`, `npm run build` y `npm run perf:check`, más el
   resultado del checklist manual §7.2.
4. El responsable revisa visualmente y cierra (✅); nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — Ubicación exacta de los controles.** Recomendado: checkbox global en la cabecera de
  la tabla y botones de lote en la misma fila de cabecera de la tarjeta donde ya vive «Limpiar
  selección» (envuelven en móvil). Alternativa: una barra de selección fija encima de la tabla
  que solo aparece con filas; más protagonismo pero ocupa alto y duplica controles.
- **O-2 — Etiqueta de los botones y N.** Recomendado: «Seleccionar todo (N)» / «Deseleccionar
  todo» (el segundo sin N o con N), «Descargar todo (N)» y «Eliminar todo (N)», siempre
  visibles con filas; deshabilitados con Tooltip cuando no aplican (descarga en curso, borrado
  en curso, 0 filas). Con N = 1 se mantiene la ruta actual de cada vista (directa en
  Documentos/Resultados; diálogo en Historial). Alternativa: ocultar los botones con N = 0 o
  con selección vacía; peor descubrimiento.
- **O-3 — Fallos parciales al «Eliminar todo» en Resultados.** Hoy `deleteExecutions` usa
  `Promise.all` y `confirmDelete` un error genérico (`historyService.ts:27-34`;
  `HistoryPage.tsx:87-111`): si hay una generación activa entre las 100, el lote falla entero
  aunque el backend haya borrado algunas. Recomendado: dentro de este issue pasar a
  `allSettled` y listar fallos como `GenerationsPage` (`deleteGenerations`,
  `partialDeleteMessage`, `:69-98`), mostrando «N de M eliminadas» y dejando reintentar las
  fallidas; alternativa mínima: dejar el flujo actual y documentar el riesgo.
- **O-4 — «Eliminar todo» en Historial de generaciones con activas.** Recomendado: reutilizar
  `deleteBlockedReason` (`GenerationListCard.tsx:160-167`): si algún destino filtrado está
  activo, deshabilitar «Eliminar todo» con motivo «Incluye generaciones en curso» (igual que
  el icono de fila), en vez de lanzar N deletes y fallar en esas filas. Alternativa: dejar que
  `deleteGenerations` (allSettled) las reporte como fallos parciales.
- **O-5 — Mostrar el estado indeterminado y el conteo en el control de texto.** Recomendado:
  el texto del botón alterna según el estado («Seleccionar todo (N)» → «Deseleccionar todo»)
  y el checkbox de cabecera usa `indeterminate` de MUI; mantener `aria-live="polite"` en el
  contador de selección existente. Sin cambios de estilo del tema.

## 9. Riesgos

- **«Todo» mal entendido como el total del backend:** el usuario puede pensar que Eliminar
  todo borra los C > 100 documentos; la etiqueta con N y el aviso existente «Mostrando los
  primeros N de M…» (`DocumentsTableCard.tsx:197-202`) y el subtítulo de Historial
  (`GenerationListCard.tsx:320`) lo acotan; documentar en §13 y no añadir una paginación
  silenciosa. Para Resultados no hay hoy aviso de >100: si el backend tiene más de 100
  generaciones, N será 100; añadir el mismo aviso o un texto en el diálogo es O-5/O-2.
- **Acción destructiva masiva accidental:** «Eliminar todo (N)» con filtros vacíos apunta a
  100 filas. Mitigación: confirmación existente con cantidad y lista (diálogos), etiqueta con
  N, y no reutilizar el botón como borrado sin diálogo. No convertir «Limpiar selección» en
  eliminar.
- **Descarga de 100 archivos en Documentos:** 100 `GET` secuenciales + ZIP en cliente (hoy
  `useDocumentDownload` ya secuencia y arma el ZIP); puede tardar y fallar a medias; se
  mantiene el resultado actual (ZIP con los que llegaron + aviso de fallidos) y la guarda de
  doble clic. No paralelizar sin cambiar el hook (fuera de alcance).
- **Resultados sigue simulado:** «Descargar todo» allí generará el `.txt` mock hasta d-13; no
  confundirlo con una descarga real; anotar en §13 y en la UI si el texto actual ya lo aclara.
- **Fallos parciales al eliminar:** ver O-3/O-4; si no se adopta la mejora, al menos cubrir
  con tests que el error se muestra y que no se marca como eliminado lo que falló.
- **Selección fuera de filtro:** si el usuario selecciona filas en un filtro, cambia a otro y
  pulsa «Deseleccionar todo», solo se quitan las del filtro actual (recomendado); explicar en
  tests para no confundirlo con «Limpiar selección».
- **Cobertura y presupuesto:** los botones/iconos nuevos no deben introducir imports pesados
  ni bajar los umbrales; `npm run perf:check` tras el build.

## 10. Criterios de cierre

- [ ] Checkbox de cabecera tri-estado global (filas filtradas cargadas, todas las páginas) en
      Documentos, Resultados e Historial de generaciones, con texto/aria en español y estados
      accesibles; Documentos deja de decir «de la página».
- [ ] Control visible «Seleccionar todo (N) / Deseleccionar todo» en las tres tablas, con la
      semántica de §5.1 (no borra selección ajena al filtro; «Limpiar selección» sigue
      vaciando todo).
- [ ] Botones «Descargar todo (N)» y «Eliminar todo (N)» en las tres tablas; actúan sobre las
      N filas filtradas cargadas (D-1), con diálogo/confirmación y Snackbar/errores de los
      flujos existentes; deshabilitados con motivo cuando no aplican.
- [ ] Documentos: «Descargar todo» usa `useDocumentDownload` (ZIP cliente); «Eliminar todo»
      usa `removeDocuments` (allSettled, 409 visibles). Resultados: descarga por el flujo
      simulado actual; eliminación con O-3 decidido. Historial: descarga real y eliminación
      con O-4 decidido.
- [ ] Los iconos de fila, la selección por fila, los bloqueos con activas y los textos de los
      diálogos no regresionan (tests existentes en verde).
- [ ] Tests nuevos/actualizados de las tres vistas; `npm run lint`, `npm run build`,
      `npm run test`, `npm run test:coverage` y `npm run perf:check` verdes, con output real en
      §13.
- [ ] Sin cambios fuera de §6 (`git show --stat` acotado); sin dependencias nuevas; backend y
      contrato intactos; sin errores de consola.
- [ ] Checklist manual §7.2 corrido y anotado en §13, incluido el tamaño de la carga inicial.
- [ ] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado, §13 con
      evidencia real, rama/commit empujados; el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `34b53c8` (2026-12-22) |
|---|---|
| Documentos: carga y tope | `frontend/src/features/documents/constants.ts:4-7` · `frontend/src/features/documents/hooks/useDocuments.ts:26-31,42-70` · `frontend/src/features/documents/pages/DocumentsPage.tsx:62-82,90-109` |
| Documentos: selección y acciones | `frontend/src/features/documents/pages/DocumentsPage.tsx:100-109,134-190` · `frontend/src/features/documents/components/DocumentsTableCard.tsx:154-178,206-223,278-279,340-376` · `frontend/src/features/documents/utils/selection.ts:7-9` |
| Documentos: descarga y diálogos | `frontend/src/features/documents/hooks/useDocumentDownload.ts:30-84` · `frontend/src/features/documents/components/ConfirmDeleteDocumentDialog.tsx` · `frontend/src/features/documents/components/ConfirmDownloadDocumentsDialog.tsx` |
| Resultados: carga, filtros y tope | `frontend/src/features/history/services/historyService.ts:13,18-26` · `frontend/src/features/history/hooks/useHistoryQuery.ts:22-42,68-81` · `frontend/src/features/history/pages/HistoryPage.tsx:23-34` |
| Resultados: tabla y acciones | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:76,226-245,276-285,388-423,485-570` · `frontend/src/features/history/utils/selection.ts:14-19` · `frontend/src/features/history/services/historyService.ts:27-44` |
| Resultados: descarga simulada | `frontend/src/features/history/services/historyService.ts:37-44` · `frontend/src/features/history/hooks/useDownloadExecutions.ts` · `frontend/docs/issues/issue_d-13_descarga_resultados_hu_rf_cp.md:62-86` |
| Historial de generaciones | `frontend/src/features/generation/hooks/useGenerationList.ts:6-7` · `frontend/src/features/generation/pages/GenerationsPage.tsx:69-98,102-160,233-265` · `frontend/src/features/generation/components/GenerationListCard.tsx:160-167,193-197,201-206,335-350,463-479` |
| Límite del contrato | `backend/ai_service/api/routes/documents.py:42-49` · `backend/ai_service/api/routes/generations.py:39-48` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` · `frontend/src/features/documents/pages/DocumentsPage.test.tsx` · `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` · `frontend/src/features/history/pages/HistoryPage.test.tsx` · `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` · `frontend/src/features/generation/pages/GenerationsPage.test.tsx` · `frontend/src/features/generation/components/GenerationListCard.test.tsx` |

## 12. Pendientes para la serie (d-19+; NO en este issue)

- Endpoints de borrado/descarga en lote o paginación real del backend si algún día se decide
  cubrir más de las 100 filas cargadas (D-1 lo deja fuera; requeriría issue de backend).
- Descarga real de resultados en `Resultados` (d-13) una vez decidida la variante del banco.
- Extender la misma columna de duración (d-16) y las vistas previas locales (d-18) a otras
  vistas si el responsable lo pide.

## 13. Estado de implementación

<!-- Lo llena quien implementa. Cabecera a 🟡, checklist marcado, evidencia real de lint/build/
test/test:coverage/perf:check y rama/commit. Sin implementar: 🔲 redactado el 2026-12-22. -->

**Estado:** 🔲 pendiente de implementar.

### 13.1 Contraste de §2 con el árbol vivo

<!-- Anotar aquí cualquier diferencia encontrada antes de tocar código. -->

### 13.2 Evidencia de pruebas

<!-- Pegar output real de npm run lint, npm run build, npm run test, npm run test:coverage y
npm run perf:check, y el tamaño de la carga inicial. -->

### 13.3 Prueba manual

<!-- Resultado del checklist §7.2 y observaciones. -->
