# Issue d-20 — DataTable compartida: cascarón de tabla con columnas y acciones configurables

> **Estado:** ✅ cerrado (2026-12-23): revisión conforme y prueba manual del responsable en
> local sobre la rama. Evidencia en §13.
> **Rama:** este .md vive en `main` (PR #159 y refresco #161); la implementación vive en
> `issue_d-20`, empujada a `origin/issue_d-20` (base `main` `da80884`, PR #162). Al mergear,
> main recibe código, tests y este .md cerrado.
> **Numeración:** d-20. **NO consume** d-15, d-16, d-17 ni d-18 (rama `docs/issues-d-15-a-d-18`,
> PR #157) ni d-19 (ya mergeado ✅, PR #160); el siguiente libre es d-21. Comprobado
> el 2026-12-22 en todas las ramas remotas (`git ls-tree --name-only origin/<rama>
> frontend/docs/issues/`): no existe d-20.
> **Prioridad:** alta tras d-19 — deja el cascarón de tabla resuelto una vez para que d-15
> (seleccionar/descargar/eliminar todo) y d-16 (columna Duración) se implementen como
> configuración de columnas y no reescriban otra vez las tres tarjetas.
> **Depende de:** d-19 ✅ (mergeado en `main`, PR #160): `useIdSelection`, los helpers de
> selección y `RowActionButton` ya están en `shared/`. Prerrequisito cumplido; ya se puede
> implementar.
> **Tipo:** frontend (refactor sin cambio visible: componente `DataTable<T>` compartido +
> migración de las tres tarjetas); sin backend, sin contrato, sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `main` `2670ec8` el
> 2026-12-23, ya con d-19 mergeado (refs re-ancladas a las líneas actuales). Quien implementa
> contrasta §2 con el árbol vivo antes de tocar; si algo no coincide (p. ej. cambian los
> textos o los aria-label), lo anota en §13 y lo consulta, no lo corrige en silencio. Sin
> sistema de fases (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en
> esta cabecera.
> **Relacionado:** d-19 (✅ base de selección y botón de fila, PR #160) y d-15 / GitHub #139
> (seleccionar todo, descargar todo, eliminar todo), que se apoyarán en esta tabla. Decisión
> del responsable (2026-12-22): la tabla genérica va en un issue aparte, después de d-19.

## 1. Qué hay que hacer (resumen ejecutivo)

Las tres tablas de gestión de la SPA —**Documentos**, **Resultados** e **Historial de
generaciones**— repiten hoy el mismo **cascarón**: `TableContainer` + `<Table>` +
`<TableHead>` con la columna de checkbox y la de Acciones + `<TableBody>` con esqueleto de
carga, fila de estado vacío y filas (checkbox + celdas + grupo de acciones) +
`TablePagination`. Cada tarjeta lo escribe entero por su cuenta porque las **columnas, las
acciones, los filtros, el orden y la paginación** son distintos en cada vista (§2.2).

Este issue crea `frontend/src/shared/components/DataTable.tsx`: un componente de tabla
`DataTable<T, K>` que concentra ese cascarón y recibe por props lo que cada vista decide:

- **columnas**: `{ key, header, cell(row), align?, headerSx?, cellSx?, sortKey?,
  headerTooltip? }` (`cell` es una función de render: ahí cada vista pone su chip, su barra
  de progreso, su icono, etc.);
- **selección**: `selected`, `onToggle(row)`, `getLabel(row)` y, si la vista la usa, la
  configuración del checkbox de cabecera (Documentos); si no, el texto oculto «Seleccionar
  para descargar o eliminar» (Resultados e Historial);
- **acciones por fila**: `render(row)` y `ariaLabel?(row)` (si se da, envuelve el grupo en
  `role="group" aria-label=…`, como hoy Documentos y Resultados);
- **orden** opcional (`sortKey` por columna + `sort`/`onChange`), **estados**
  (`isLoading`, `skeletonRows`, `empty`), **paginación** opcional, `ariaLabel`,
  `ariaBusy`, `minWidth`, `containerSx` y `sx`.

Las tres tarjetas pasan a ser configuración de esa tabla. Se conservan en cada vista su
`BaseCard`/cabecera (`headerAction` o `ListHeader`), filtros, alertas de error, contador de
selección, diálogos y datos; y **no cambia nada observable**: mismos textos, `aria-label`,
roles, tooltips, orden y alineación de columnas, estilos de cabecera/celda y estados. Las
piezas de selección y el botón de fila vienen de d-19. La suite de tests actual (38 tests
de tarjeta y 59 de página, §7.1) es la red de seguridad y debe pasar sin editar
expectativas; se añaden tests propios de `DataTable`. Con esto, añadir una columna (d-16) o
un control de cabecera (d-15) será tocar solo la configuración de esa vista.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `2670ec8` el 2026-12-23 (tras mergear d-19).

### 2.1 El cascarón que hoy se escribe tres veces

- **Documentos** (`frontend/src/features/documents/components/DocumentsTableCard.tsx`, 380
  líneas):
  - `TableContainer`/`Table` en `:178-179` (`size="medium"`, `aria-label="Documentos"`,
    `minWidth: 760`), cabecera en `:180-205` con checkbox de cabecera (`:181-194`) y columnas
    Documento, Tipo, Tamaño, Subido y Acciones (`:195-203`).
  - Esqueleto en `:207-219` (`placeholderKeys(pageSize, "document-row")`, `aria-busy`,
    `Skeleton` de 24 px en la primera celda y «80 %» en el resto), estados vacíos en
    `:221-247` usando el `EmptyState` privado de `:79-101` (icono, texto y acción opcional
    dentro de `<TableRow><TableCell colSpan={COLUMN_COUNT} sx={{ border: 0 }}>`), filas en
    `:249-356` y `TablePagination` en `:361-373` (`[5,10]`, «Filas por página»,
    `${from}–${to} de ${count}`).
  - Checkbox de fila en `:257-265`; grupo de acciones en `:299-352`
    (`role="group" aria-label="Acciones de …"`, `inline-flex`, `gap: 0.5`).
- **Resultados** (`frontend/src/features/history/components/ExecutionHistoryTableCard.tsx`,
  577 líneas):
  - `SortableHeader` privado en `:103-136` (`TableCell` con `align` según `numeric`,
  - `sortDirection`, `TableSortLabel` y `Tooltip` si hay `description`) y `SORTABLE` en
    `:77-101`.
  - `TableContainer`/`Table` en `:227-232` (`aria-label="Generaciones"`,
  - `minWidth: 960`), cabecera en `:233-281` con texto oculto «Seleccionar para descargar o
    eliminar» (`:235-242`), columnas ordenables Documento/Fecha/HU/RF/CP y fijas
    Estado/Clustering/Acciones.
  - Esqueleto en `:283-304` (mismo patrón `pageSize`, 24 px / «80 %»), vacío dentro de la
    tabla en `:306-342` (icono `SearchOffOutlinedIcon`, texto según filtros y botón «Limpiar
    filtros»), filas en `:345-524`, checkbox de fila en `:363-380`, grupo de acciones en
    `:442-520`.
  - `TablePagination` en `:529-561`: `[5,10]`, `showFirstButton`, `showLastButton`,
    `getItemAriaLabel` («Primera página», «Página anterior», «Página siguiente», «Última
    página») y `sx` con borde superior.
- **Historial de generaciones**
  (`frontend/src/features/generation/components/GenerationListCard.tsx`, 500 líneas):
  - `COLUMNS` / `COLUMN_COUNT` / `SKELETON_ROWS = 5` en `:69-71`; `GenerationRow` privado en
    `:155-271` (checkbox en `:175-181`, celdas y acciones en `:183-268`); `ListHeader`
    privado en `:277-340`.
  - Error y vacío **fuera** de la tabla, en una caja `role="status"` en `:390-423`
    (`CloudOffRoundedIcon`/`SearchOffOutlinedIcon`, texto y botón Reintentar/Limpiar
    filtros).
  - `TableContainer`/`Table` en `:425-435` (`aria-label="Generaciones"`, `aria-busy`,
    `minWidth: 980`; contenedor con `opacity` y `pointerEvents` mientras `isRefreshing`),
    cabecera en `:436-452` (texto oculto `:438-442` y columnas Documento, Fecha, Estado,
    Progreso, Clustering, Acciones), esqueleto en `:453-477` (5 filas, `Skeleton` «80 %» en
    todas las celdas), filas en `:464-476` y `TablePagination` en `:480-495` (`[5,10,25,50]`
    y `getItemAriaLabel` propia).
- Además, cada tarjeta repite el markup de celda de checkbox/fila y el `<Box
  role="group">` de acciones; y el estado de selección y los botones ya salen de d-19
  (`useIdSelection`, `RowActionButton`), no se duplican más.

### 2.2 Lo que NO es igual (matriz de configuración)

Esto es lo que `DataTable` debe dejar pasar por props/slots; **nada de esto se unifica**:

| Capacidad | Documentos | Resultados | Historial de generaciones |
|---|---|---|---|
| `ariaLabel` / ancho mínimo | «Documentos» · 760 | «Generaciones» · 960 | «Generaciones» · 980 |
| Columnas (sin checkbox ni Acciones) | Documento (icono de tipo + tooltip + nombre), Tipo (chip), Tamaño (dcha., `tabular-nums`), Subido | Documento (truncado), Fecha de término (tooltip con fecha de subida), Estado (chip), HU, RF, CP (dchas., `tabular-nums`), Clustering (chip) | Documento (negrita, no-wrap), Fecha, Estado (chip), Progreso (barra + %), Clustering (chip con tooltip) |
| Cabeceras ordenables | no | Documento, Fecha de término, HU, RF, CP (`TableSortLabel` + tooltip en las siglas) | no |
| Header checkbox | sí: página actual (`checked`, `indeterminate`, `disabled` si carga o sin filas, `aria-label` «Seleccionar todos los documentos de la página») | no: texto oculto «Seleccionar para descargar o eliminar» | no: mismo texto oculto |
| `aria-label` checkbox de fila | `Seleccionar ${filename}` | `Seleccionar ${documentName}, ${con/sin} clustering` | `Seleccionar ${documentName}, ${fecha}` |
| Acciones por fila | Vista previa, Descargar, Eliminar; grupo `Acciones de ${filename}` | Ver resultados, Descargar, Eliminar; grupo `Acciones de ${rowLabel}` | Ver pipeline, Descargar, Cancelar, Eliminar; **sin** grupo `role="group"` (hoy tampoco) |
| Celda de acciones | `align="right"`, `whiteSpace: nowrap` | `align="right"` | `align="right"`, `whiteSpace: nowrap` |
| Estado de carga | esqueleto con `pageSize` filas | esqueleto con `pageSize` filas | esqueleto con **5** filas (`SKELETON_ROWS`) |
| Estado vacío | dentro de la tabla: 2 casos (sin documentos → «Ir a Nueva generación»; sin coincidencias → «Limpiar filtros») | dentro de la tabla: texto según filtros + «Limpiar filtros» | **fuera** de la tabla (caja `role="status"`); la tarjeta no pinta tabla si está vacía o hay error |
| Error de carga | `Alert` con Reintentar en la tarjeta (no es tabla) | igual | caja `role="status"` con Reintentar |
| Paginación | solo si `!isLoading && filteredCount > 0`; `[5,10]`; sin first/last | solo si `totalCount > 0`; `[5,10]`; first/last + `getItemAriaLabel` + borde superior | solo si `!isLoading`; `[5,10,25,50]`; `getItemAriaLabel` next/prev |
| `aria-busy` en la tabla | no | no | `isLoading \|\| isRefreshing` |
| Estilos del contenedor | `overflowX: auto` | `overflowX: auto` | `overflowX: auto` + `transition: opacity .15s`, `opacity: .6` y `pointerEvents: none` si `isRefreshing` |

### 2.3 Restricciones del repo que la implementación debe respetar

- **Tests y cobertura:** vitest con umbrales globales 95/90/95/95 en
  `frontend/vitest.config.ts:10-29`; CI `Frontend CI/CD` corre `lint`, `build`,
  `perf:check` y `test:coverage` (`.github/workflows/frontend-ci.yml:52-65`). `DataTable`
  tiene muchas ramas (checkbox, orden, esqueleto, vacío, acciones, paginación): su test debe
  cubrirlas todas.
- **Presupuesto:** 250 kB gzip inicial / 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-34`): el refactor mueve código ya incluido en las
  vistas, no debe mover el presupuesto.
- **Sin dependencias nuevas** (`frontend/package.json:6-15,27-47`).
- **Textos en español** y accesibles: el DOM y los aria-label son parte del contrato; los
  tests existentes de las tarjetas y páginas los comprueban por rol y nombre.
- **d-19 ya está en `main`:** `useIdSelection`, `shared/utils/selection.ts` y
  `RowActionButton` están implementados y mergeados (✅, PR #160); se consumen tal cual
  (`frontend/docs/issues/issue_d-19_base_compartida_seleccion_acciones.md` §5).

## 3. Objetivos medibles

1. Existe `frontend/src/shared/components/DataTable.tsx` con el contrato de §5.1 y su test;
   ninguna de las tres tarjetas contiene ya `<Table>`, `<TableHead>`, `<TableBody>`,
   `<TablePagination>`, `TableSortLabel`, esqueleto `Skeleton`, el `EmptyState` de fila ni el
   markup del checkbox de fila/cabecera: solo configuran columnas, selección, acciones,
   estados y paginación.
2. Las tres tarjetas usan `DataTable`; `ExecutionHistoryTableCard` ya no tiene `SortableHeader`
   ni `SORTABLE` locales; `GenerationListCard` ya no tiene `GenerationRow`; `DocumentsTableCard`
   ya no tiene `EmptyState` local.
3. Se conservan exactamente: textos, `aria-label`, roles, tooltips, orden y alineación de
   columnas, estilos de cabecera/celda, ordenación de Resultados, checkbox de cabecera de
   Documentos, estados de carga/vacío/error y configuración de la paginación (rangos,
   opciones, first/last, aria y borde). Solo se admiten las normalizaciones de §5.4.
4. Añadir una columna (p. ej. Duración en Resultados, d-16) o un control de cabecera (d-15)
   se hace editando solo la configuración de esa vista; el cascarón no se copia.
5. Los 38 tests de tarjeta y 59 de página existentes pasan **sin editar expectativas**
   (solo se admite actualizar imports si algún test importa un helper movido); los tests
   nuevos de `DataTable` cubren sus ramas; `npm run lint`, `npm run build`, `npm run test`,
   `npm run test:coverage` y `npm run perf:check` en verde; umbrales y presupuesto intactos;
   sin dependencias nuevas; diff acotado a §6.

## 4. Alcance

**Dentro**

- `frontend/src/shared/components/DataTable.tsx` (componente y tipos de §5.1) y su test
  `DataTable.test.tsx`.
- Migración de `DocumentsTableCard.tsx`, `ExecutionHistoryTableCard.tsx` y
  `GenerationListCard.tsx` a `DataTable`; borrado de los helpers privados que absorbe la
  tabla (`EmptyState` de Documentos, `SortableHeader`/`SORTABLE` de Resultados,
  `GenerationRow` de Historial).
- Ajustes mínimos de imports en los tests existentes, solo si hiciera falta (sin tocar
  expectativas).

**Fuera**

- Funcionalidad nueva: «Seleccionar todo», «Descargar todo (N)» y «Eliminar todo (N)» son
  d-15; la columna Duración es d-16; nombres duplicados d-17; vista previa al subir d-18. En
  d-20 no se añade ningún botón, texto, columna ni control visible.
- Cambiar la selección: se consume la de d-19 (`useIdSelection`) tal cual; el checkbox de
  cabecera de Documentos sigue marcando solo la página actual (d-15 lo cambiará a filtrado
  usando props de `DataTable`).
- Unificar `BaseCard` y cabeceras (`headerAction`, `ListHeader`), el contador de selección,
  las alertas de error, los diálogos (6) ni las tarjetas de filtro; los servicios y hooks de
  datos; la lógica de filtrado/orden (`useHistoryQuery`, `generationListQuery`).
- Cambiar columnas, textos, tooltips, aria, estilos visuales, rutas o el tema.
- Tocar `shared/hooks/useIdSelection.ts`, `shared/components/RowActionButton.tsx` ni
  `shared/utils/selection.ts` (son de d-19; solo se consumen).

## 5. Diseño

### 5.1 Contrato de `frontend/src/shared/components/DataTable.tsx`

```ts
import type { ReactNode } from "react";
import type { SxProps, Theme } from "@mui/material/styles";

export type DataTableSortDirection = "asc" | "desc";

export interface DataTableColumn<T, K extends string = string> {
    /** id estable para las keys de React */
    key: string;
    /** Contenido de la cabecera (texto o nodo) */
    header: ReactNode;
    /** Render de la celda para una fila */
    cell: (row: T) => ReactNode;
    /** Alineación de cabecera y celda (por defecto izquierda) */
    align?: "left" | "right";
    headerSx?: SxProps<Theme>;
    cellSx?: SxProps<Theme>;
    /** Si la tabla recibe `sort` y esta columna tiene sortKey, la cabecera es ordenable */
    sortKey?: K;
    /** Tooltip de la cabecera (p. ej. descripción de HU/RF/CP) */
    headerTooltip?: string;
}

export interface DataTableSelection<T extends { id: string }> {
    selected: T[];
    onToggle: (row: T) => void;
    /** Texto del aria-label del checkbox de cada fila */
    getLabel: (row: T) => string;
    /** Si existe, checkbox de cabecera; si no, texto oculto «Seleccionar para descargar o eliminar» */
    headerCheckbox?: {
        checked: boolean;
        indeterminate?: boolean;
        disabled?: boolean;
        onChange: () => void;
        ariaLabel: string;
    };
}

export interface DataTableActions<T> {
    render: (row: T) => ReactNode;
    /** Si existe, envuelve las acciones en <Box role="group" aria-label={...}> */
    ariaLabel?: (row: T) => string;
}

export interface DataTablePagination {
    count: number;
    page: number;
    pageSize: number;
    rowsPerPageOptions: readonly number[];
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    showFirstButton?: boolean;
    showLastButton?: boolean;
    getItemAriaLabel?: (type: "first" | "previous" | "next" | "last") => string;
    sx?: SxProps<Theme>;
}

export interface DataTableSort<K extends string> {
    key: K;
    direction: DataTableSortDirection;
}

export interface DataTableProps<T extends { id: string }, K extends string = string> {
    /** Nombre accesible de la tabla: «Documentos» | «Generaciones» */
    ariaLabel: string;
    rows: T[];
    columns: DataTableColumn<T, K>[];
    /** Ancho mínimo del Table (760 | 960 | 980) */
    minWidth?: number;
    isLoading?: boolean;
    /** Filas de esqueleto mientras carga (Documentos/Resultados: pageSize; Historial: 5) */
    skeletonRows?: number;
    /** Contenido de la fila vacía (se envuelve en TableRow/TableCell colSpan con border 0).
     *  Sin prop, no se pinta fila vacía (Historial vacía fuera de la tabla). */
    empty?: ReactNode;
    selection?: DataTableSelection<T>;
    actions?: DataTableActions<T>;
    /** Habilita cabeceras ordenables en las columnas con sortKey */
    sort?: { state: DataTableSort<K>; onChange: (key: K) => void };
    /** Sin prop, no se pinta TablePagination (la tarjeta decide cuándo pasarla) */
    pagination?: DataTablePagination;
    ariaBusy?: boolean;
    containerSx?: SxProps<Theme>;
    sx?: SxProps<Theme>;
}

export function DataTable<T extends { id: string }, K extends string = string>(
    props: DataTableProps<T, K>,
): ReactNode;
```

### 5.2 DOM que debe producir (para no cambiar accesibilidad ni textos)

- `<TableContainer sx={[{ overflowX: "auto" }, containerSx]}>` →
  `<Table size="medium" aria-label={ariaLabel} aria-busy={ariaBusy} sx={[{ minWidth }, sx]}>`.
- `TableHead` → una `TableRow` con:
  - celda `padding="checkbox"`: el `Checkbox` de `selection.headerCheckbox` con
    `slotProps={{ input: { "aria-label": ariaLabel } }}` o, si no hay, el
    `<Box component="span" sx={visuallyHidden}>Seleccionar para descargar o eliminar</Box>`
    (mismo texto en Resultados e Historial).
  - una `<TableCell>` por columna: `align` de la columna, `sx` = `fontWeight: 600` +
    `headerSx`; si `sort` está y la columna tiene `sortKey`, replica `SortableHeader`
    (`TableCell align={align} sortDirection={active ? direction : false} sx={{ whiteSpace:
    "nowrap", fontWeight: 600 }}` + `<TableSortLabel active direction onClick>` y
    `<Tooltip title={headerTooltip}>` si existe; inactiva usa dirección `"asc"`).
  - si hay `actions`, celda `align="right"` con `<TableCell sx={{ fontWeight: 600 }}>Acciones`.
- `TableBody`:
  - `isLoading`: `skeletonRows ?? 5` filas `TableRow` con `aria-busy="true"` y tantas
    `TableCell` como columnas tiene la tabla (checkbox + columnas + acciones; ese total es
    también el `colSpan` de la fila vacía); `Skeleton` de `24` px en la columna 0 y «80 %»
    en el resto.
  - `!isLoading && rows.length === 0 && empty`: `TableRow` con `TableCell colSpan={colSpan}
    sx={{ border: 0 }}` y el nodo `empty`.
  - filas: `TableRow key={row.id} hover selected={isSelected}` (derivado de
    `selection?.selected` por id), celda checkbox (`Checkbox` con `checked`, `onChange →
    onToggle(row)` y `slotProps.input["aria-label"] = getLabel(row)`), una `TableCell` por
    columna (`align`, `cellSx`, `cell(row)`) y, si hay `actions`, celda `align="right"` con
    `whiteSpace: "nowrap"` que envuelve el `render(row)` en
    `<Box role="group" aria-label={ariaLabel(row)} sx={{ display: "inline-flex", gap: 0.5 }}>`
    solo si se pasó `actions.ariaLabel`.
- `pagination`, si existe: `TablePagination component="div"` con `count`, `page`,
  `rowsPerPage`, `rowsPerPageOptions`, `onPageChange`, `onRowsPerPageChange`,
  `labelRowsPerPage="Filas por página"`,
  `labelDisplayedRows={({from,to,count}) => `${from}–${to} de ${count}`}` y, opcionalmente,
  `showFirstButton`, `showLastButton`, `getItemAriaLabel` y `sx` tal cual.
- Los IDs de claves de los `map` pueden cambiar (no se exponen); los textos y atributos
  accesibles no.

### 5.3 Configuración por vista (lo que cada tarjeta le pasa a `DataTable`)

**Documentos** (`DocumentsTableCard`)

- `ariaLabel="Documentos"`, `minWidth={760}`, `isLoading`, `skeletonRows={pageSize}`.
- `columns`:
  - Documento: `cell` = `Box` con `DocumentTypeIcon` + `Tooltip` + `Typography` actual
    (`DocumentsTableCard.tsx:266-284`); `cellSx={{ maxWidth: 360 }}`.
  - Tipo: `cell` = `Chip` `outlined` con `FILE_TYPE_LABEL[fileType]` (`:285-292`).
  - Tamaño: `align="right"`, `cellSx={{ whiteSpace: "nowrap", ...numericCell }}`, `cell` =
    `formatFileSize(sizeBytes)`.
  - Subido: `headerSx={{ whiteSpace: "nowrap" }}`, `cellSx={{ whiteSpace: "nowrap" }}`,
    `cell` = `formatDateTime(uploadedAt)`.
- `selection`: `selected`, `onToggle = onToggleSelect`, `getLabel = (d) =>
  \`Seleccionar ${d.filename}\`` y `headerCheckbox` con `checked: allPageSelected`,
  `indeterminate: pageSelectedCount > 0 && !allPageSelected`,
  `disabled: isLoading || rows.length === 0`,
  `onChange: () => onTogglePage(rows, !allPageSelected)`,
  `ariaLabel: "Seleccionar todos los documentos de la página"` (mismos valores que
  `:181-194`).
- `actions`: los mismos 3 `RowActionButton` de hoy (Vista previa, Descargar, Eliminar; props
  y textos idénticos a `:305-351`), `ariaLabel = (d) => \`Acciones de ${d.filename}\``.
- `empty`: el contenido del `EmptyState` actual según el caso (sin documentos cargados →
  icono `FolderOpenOutlinedIcon` + «Aún no hay documentos subidos.» + botón «Ir a Nueva
  generación» si `onCreateGeneration`; con `loadedCount>0` y `filteredCount===0` → icono
  `SearchOffOutlinedIcon` + «No se encontraron documentos con los filtros aplicados.» +
  «Limpiar filtros» si `hasActiveFilters`) (`:221-247`).
- `pagination` solo si `!isLoading && filteredCount > 0`: `count={filteredCount}`, `page`,
  `pageSize`, `rowsPerPageOptions={PAGE_SIZE_OPTIONS}`, `onPageChange`, `onPageSizeChange`
  (`:361-373`), sin extras.
- Fuera de `DataTable`: `BaseCard`, `headerAction` del contador/«Limpiar selección», la
  `Alert` de error y la de «Mostrando los primeros…» (`:155-176`), y los handlers.

**Resultados** (`ExecutionHistoryTableCard`)

- `ariaLabel="Generaciones"`, `minWidth={960}`, `isLoading`, `skeletonRows={pageSize}`.
- `columns`:
  - Documento: `sortKey="documentName"`, `cell = <TruncatedFileName name={documentName} />`,
    `cellSx={{ minWidth: 240, maxWidth: 320 }}` (`:382-393`).
  - Fecha de término: `sortKey="completedAt"`, `cellSx={{ whiteSpace: "nowrap" }}`, `cell` =
    `Tooltip title="Subida el …" describeChild` + `span` con `formatDateTime(completedAt)` o
    «—» (`:394-411`).
  - Estado: `cell = <StatusChip status={...} />`.
  - HU / RF / CP: `align="right"`, `cellSx={numericCell}`, `sortKey="huCount" |
    "rfCount" | "cpCount"`, `headerTooltip="Historias de usuario" | "Requisitos
    funcionales" | "Casos de prueba"` y `cell = count(…)` (`:417-434`).
  - Clustering: `cell = <ClusteringChip enabled={...} />` (`:435-441`).
- `sort`: `state = { key: sort.key, direction: sort.direction }` y `onChange = (k) =>
  onSortChange(k as SortKey)`; las columnas sin `sortKey` (Estado, Clustering) no son
  ordenables. `SortableHeader` y `SORTABLE` desaparecen.
- `selection`: `selected`, `onToggle = onToggleSelect`, `getLabel = (r) =>
  \`Seleccionar ${r.documentName}, ${r.clustering ? "con" : "sin"} clustering\``; sin
  `headerCheckbox` (sale el texto oculto).
- `actions`: los 3 `RowActionButton` actuales (`:452-519`) con
  `ariaLabel = (r) => \`Acciones de ${rowLabel}\`` donde
  `rowLabel = \`${documentName} (${clustering ? "con" : "sin"} clustering)\`` (`:355`).
- `empty`: la caja actual (`:312-340`) con `SearchOffOutlinedIcon`, texto
  `hasActiveFilters ? "No se encontraron generaciones con los filtros aplicados." : "Aún no
  hay generaciones registradas."` y botón «Limpiar filtros» si hay filtros.
- `pagination` solo si `totalCount > 0`: `count={totalCount}`, `rowsPerPageOptions`, además
  `showFirstButton`, `showLastButton`, `getItemAriaLabel` con las 4 etiquetas actuales y
  `sx={{ borderTop: "1px solid", borderColor: "divider" }}` (`:529-561`).
- Fuera de `DataTable`: `BaseCard`, título/descripción/`headerAction`, `Alert` de error
  (`:207-224`), `ClusteringChip`, `count` y handlers.

**Historial de generaciones** (`GenerationListCard`)

- `ariaLabel="Generaciones"`, `minWidth={980}`, `isLoading`, `skeletonRows={5}`,
  `ariaBusy={isLoading || isRefreshing}`, `containerSx={{ transition: "opacity .15s",
  ...(isRefreshing && { opacity: 0.6, pointerEvents: "none" }) }}` (`:425-435`).
- `columns`: Documento (`Typography noWrap fontWeight 600`), Fecha (`formatDateTime`),
  Estado (`StatusChip`), Progreso (`Box` con `LinearProgress determinate` +
  `aria-label={\`Progreso de ${documentName}\`}` + `%`, `:197-210`), Clustering (`Tooltip`
  «Agrupación semántica» + `Chip Sí/No`, `:211-221`).
- `selection`: `selected`, `onToggle = (g) => onToggleSelect(g.id)`, `getLabel = (g) =>
  \`Seleccionar ${g.documentName}, ${formatDateTime(g.createdAt)}\``; sin
  `headerCheckbox` (texto oculto).
- `actions`: `render` calcula lo mismo que hoy `GenerationRow`
  (`actionTargets = getActionTargets(g, selected)`, `isBatch`, `deleteBlocked =
  deleteBlockedReason(actionTargets)`, `multiSelection = isMultiSelection(selected)`) y
  devuelve Ver pipeline, Descargar, `CancelAction` y Eliminar con los mismos textos, iconos
  y estados (`CancelAction` y `deleteBlockedReason` se conservan en el archivo); **sin**
  `ariaLabel` (hoy no hay grupo `role="group"`).
- Sin `empty`: la tarjeta conserva la rama actual `errorMessage || isEmpty` que pinta la
  caja `role="status"` fuera de la tabla (`:390-423`); en el `else` pinta `DataTable` +
  paginación.
- `pagination` solo si `!isLoading`: `count={totalCount}`, `rowsPerPageOptions =
  LIST_PAGE_SIZES`, `getItemAriaLabel = (t) => t === "next" ? "Ir a la página siguiente" :
  "Ir a la página anterior"` (`:480-495`).
- Fuera de `DataTable`: `BaseCard`, `ListHeader` (título, subtítulo, contador, «Limpiar
  selección», «Actualizar»), la barra `LinearProgress` de refresco (`:383-388`), la rama de
  error/vacío y los handlers. `GenerationRow` desaparece.

### 5.4 Normalizaciones pequeñas admitidas (anotar en §13)

Son las únicas diferencias de DOM/estilo tolerables; no hay cambios visibles fuera de estos
puntos:

1. `Table size="medium"` explícito en las tres (Historial antes lo omitía; es el valor por
   defecto de MUI).
2. Filas de esqueleto: `aria-busy="true"` en la `TableRow` y `Skeleton` de 24 px en la
   columna 0 con «80 %» en el resto. Documentos y Resultados ya lo hacían; en Historial la
   primera celda del esqueleto pasa de «80 %» a 24 px y las filas ganan `aria-busy` (solo
   durante la carga; el `aria-busy` de `Table` se conserva).
3. Celda de acciones: `whiteSpace: "nowrap"` en las tres (Documentos e Historial ya lo
   tenían; en Resultados se añade, sin cambio de layout esperado).
4. `TableContainer` con `overflowX: "auto"` en las tres (el contenedor de Historial ya lo
   aplica por defecto).

Cualquier otra diferencia de texto, aria, orden de columnas o estructura es un bug: se
corrige el componente, no la expectativa del test.

### 5.5 Lo que sigue viviendo en cada tarjeta (fuera del cascarón)

`BaseCard` y su cabecera (título, descripción, `headerAction` o `ListHeader`), el contador
de selección («N seleccionado(s)»/«seleccionada(s)» + «Limpiar selección»), el botón
«Actualizar» y su barra, los filtros y sus tarjetas, las alertas de error y la rama de
vacío de Historial, los diálogos, el cálculo de acciones por fila (`getActionTargets`,
`deleteBlockedReason`, `CancelAction`) y los handlers. `DataTable` no sabe de dominio: solo
recibe nodos y funciones.

### 5.6 Decisiones cerradas

| D | Decisión | Estado |
|---|---|---|
| D-1 | La tabla genérica es un componente presentacional `DataTable<T, K>` en `shared/components`; no incluye `BaseCard`, filtros, alertas de error ni diálogos; cada vista conserva su rol y configura columnas y acciones. | Cerrada (encargo del responsable, 2026-12-22) |
| D-2 | Refactor sin cambio observable: mismos textos, aria-label, roles, tooltips, columnas, estilos y estados; la suite existente no se edita; solo se admiten las normalizaciones de §5.4. | Cerrada |
| D-3 | `DataTable` no conoce tipos de dominio: `cell`, `actions.render` y `empty` son nodos/funciones; la fila se identifica por `id: string` y la clave de orden es un genérico `K extends string`. | Cerrada |
| D-4 | Se extrae solo el cascarón de tabla; los diálogos (6), las tarjetas de filtro y las cabeceras de tarjeta siguen en cada feature (§12). | Cerrada |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/shared/components/DataTable.tsx` | Nuevo: componente y tipos de §5.1 (cabecera ordenable, checkbox de cabecera/fila, esqueleto, fila vacía, celda de acciones, paginación). |
| 2 | `frontend/src/shared/components/DataTable.test.tsx` | Nuevo: tests de §7.1. |
| 3 | `frontend/src/features/documents/components/DocumentsTableCard.tsx` | Migrar a `DataTable`: tabla `:178-205`, esqueleto `:207-219`, vacíos `:221-247`, filas `:249-356` y paginación `:361-373`; borrar `EmptyState` local (`:79-101`); conservar `BaseCard`, `headerAction`, alertas y handlers. |
| 4 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Migrar a `DataTable` (`:227-561`): columnas con `sortKey`/`headerTooltip`, `sort`, `empty`, paginación con first/last; borrar `SortableHeader`, `SORTABLE` y el `visuallyHidden` si queda sin uso; conservar `BaseCard`, `headerAction`, `Alert`, `ClusteringChip`, `count` y handlers. |
| 5 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Migrar a `DataTable` (`:425-495`): columnas, selección y acciones; borrar `GenerationRow` y `SKELETON_ROWS` si quedan sin uso; conservar `ListHeader`, barra de refresco, rama `errorMessage \|\| isEmpty` (`:390-423`), `deleteBlockedReason` y `CancelAction`. |
| 6 | `frontend/docs/issues/issue_d-20_datatable_compartida.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render, README raíz y README del frontend.
- `frontend/package.json` / `package-lock.json` (sin dependencias nuevas),
  `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `tsconfig*.json`.
- `frontend/src/shared/hooks/useIdSelection.ts`,
  `frontend/src/shared/components/RowActionButton.tsx` y
  `frontend/src/shared/utils/selection.ts` (de d-19): solo se consumen.
- Los seis diálogos de confirmación/descarga, `DocumentPreviewDialog`,
  `ConfirmCancelGenerationDialog` ni sus textos; las tarjetas de filtro
  (`DocumentFiltersCard`, `ExecutionFiltersCard` y la de Historial en `GenerationsPage`);
  `BaseCard`/`CardHeader`/`StatusChip`/`statusConfig`; `ListHeader`; `headerAction` y el
  contador de selección; las alertas de error; el tema.
- Columnas, filtros, orden, textos, tooltips, aria-label, paginación (rangos/opciones),
  acciones por fila y handlers propios de cada vista; `useHistoryQuery.ts`,
  `generationListQuery.ts`, `useDocuments.ts`, `useExecutions.ts`,
  `useGenerationList.ts`, `useDownloadExecutions.ts`, `useManualRefresh` y servicios.
- Los tests existentes de tarjetas, páginas y hooks **sin cambios de expectativas** (si
  alguno importara un helper movido, solo cambia el import).
- Cualquier funcionalidad de d-15/d-16/d-17/d-18: no se añaden botones, columnas ni
  controles.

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

**Red de seguridad existente — no se edita** (debe pasar tal cual; 38 tests de tarjeta +
59 de página):

- `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` (17 tests:
  cabeceras, esqueleto, error, vacíos, filas, selección de página, acciones, descarga en
  curso, paginación).
- `frontend/src/features/documents/pages/DocumentsPage.test.tsx` (30 tests).
- `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` (9 tests:
  esqueleto con `aria-busy`, error, vacíos, filas con estados/conteos/orden, selección y
  bloqueo de «Ver resultados», descargas bloqueadas, paginación).
- `frontend/src/features/history/pages/HistoryPage.test.tsx` (12 tests).
- `frontend/src/features/generation/components/GenerationListCard.test.tsx` (12 tests:
  esqueleto, error, vacíos, filas con estado/progreso/cancelación, Actualizar, selección y
  bloqueos, acciones, borrado en curso, paginación, columnas y cabecera).
- `frontend/src/features/generation/pages/GenerationsPage.test.tsx` (17 tests).

**Tests nuevos de `DataTable.test.tsx`** (cubren todas las ramas para el umbral):

- Cabecera: pinta los `header` de las columnas en orden y la celda «Acciones» al final si hay
  `actions`; `align` se aplica a cabecera y celdas; `headerSx`/`cellSx` se aplican.
- Selección: con `selection.headerCheckbox` pinta el checkbox de cabecera con su
  `aria-label`, `checked`, `indeterminate`, `disabled` y llama `onChange`; sin él pinta el
  texto oculto «Seleccionar para descargar o eliminar». Cada fila pinta su checkbox con
  `aria-label = getLabel(row)`, marca la fila (`selected`) y llama `onToggle(row)`.
- Acciones: pinta `actions.render(row)` por fila; con `ariaLabel` lo envuelve en un grupo
  con ese nombre accesible; sin `ariaLabel` no pinta el grupo.
- Orden: con `sort`, las columnas con `sortKey` pintan `TableSortLabel`, reflejan la
  dirección activa y llaman `onChange(key)`; las columnas sin `sortKey` no son ordenables;
  `headerTooltip` aparece como tooltip.
- Estados: `isLoading` pinta `skeletonRows` (o 5 por defecto) filas de esqueleto con
  `aria-busy` y no pinta filas; sin `isLoading` y `rows=[]` con `empty` pinta la fila vacía
  con `colSpan` = columnas + checkbox + acciones y `border: 0`; sin `empty` no pinta fila.
- Paginación: sin `pagination` no se pinta; con ella, `count`, página, rango
  «from–to de count», «Filas por página», `rowsPerPageOptions`, `getItemAriaLabel`,
  `showFirstButton`/`showLastButton` y `sx` se reflejan y los cambios llaman a los
  handlers.
- Atributos de tabla: `aria-label`, `aria-busy` y `minWidth` en el `Table`; `containerSx`
  aplicado al `TableContainer`.
- `row.id` como key y `row` pasado intacto a `cell`/`render`/`getLabel`/`onToggle`.

**Cobertura:** umbrales de `frontend/vitest.config.ts:22-27` (95/90/95/95) intactos; los
tests de `DataTable` deben cubrir sus ramas y las tarjetas migradas conservan la cobertura
que ya tenían.

### 7.2 Checklist manual (navegador)

1. **Documentos** (`/documents`): mismas columnas, orden y textos; checkbox de cabecera
   (marca/desmarca la página, indeterminado, deshabilitado cargando o sin filas); checkbox
   por fila con su aria; acciones Vista previa/Descargar/Eliminar con sus tooltips y
   bloqueos; esqueleto; vacío sin documentos («Ir a Nueva generación» si aplica) y vacío con
   filtro («Limpiar filtros»); paginación 5/10 y rango.
2. **Resultados** (`/results`): mismas columnas y anchos; ordenar por Documento, Fecha,
   HU, RF y CP (flecha activa, orden correcto, clic alterna dirección); tooltip de HU/RF/CP;
   Ver resultados bloqueado con 2+; Descargar/Eliminar con sus textos; vacío con y sin
   filtros; paginación con first/last y su aria; borde superior.
3. **Historial de generaciones** (`/generations`): columnas y progreso; Ver
   pipeline/Cancelar/Descargar/Eliminar con sus tooltips; Actualizar (spinner, opacidad,
   bloqueo); error y vacío en su caja de siempre; paginación 5/10/25/50; «Actualizando…».
4. En las tres: sin errores de consola; 390 px sin desbordes nuevos; el esqueleto se ve como
   antes (única diferencia admitida: primera celda del esqueleto en Historial).
5. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; anotar el tamaño de la carga inicial (no debe subir).

### 7.3 Orden de trabajo, commits y handoff

1. La implementación parte de `origin/main` con d-19 ya mergeado y este .md refrescado
   mergeado; rama nueva `issue_d-20`; **no** se trabaja en `main`.
2. Commits que compilen: primero `DataTable` + sus tests, luego la migración de las tres
   tarjetas. Actualizar este .md en sitio en el mismo push que la implementación: cabecera
   🟡, checklist de §10 marcado y §13 con la evidencia real.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run lint`,
   `npm run build`, `npm run test`, `npm run test:coverage` y `npm run perf:check`, más el
   resultado del checklist §7.2 y las normalizaciones de §5.4 observadas.
4. El responsable revisa y cierra (✅); nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — Etiquetas fijas de la paginación.** Recomendado: dejar dentro de `DataTable`
  `labelRowsPerPage="Filas por página"` y
  `labelDisplayedRows={({from,to,count}) => `${from}–${to} de ${count}`}`, iguales en las
  tres vistas; si alguna vez una vista necesita otra cosa, se añade un prop. Alternativa:
  pasarlas siempre por props (más ruido sin ganancia).
- **O-2 — `skeletonRows` por defecto.** Recomendado: `skeletonRows ?? 5` (Historial no lo
  pasa; Documentos y Resultados pasan `pageSize`). Alternativa: hacerlo obligatorio con
  `isLoading`; no aporta.
- **O-3 — Ubicación de `DataTable`.** Recomendado:
  `frontend/src/shared/components/DataTable.tsx` (junto a `BaseCard`/`RowActionButton`), con
  sus subpartes como funciones privadas del archivo o en `DataTable/` si crece; no crear
  una feature nueva.

## 9. Riesgos

- **Cambio silencioso de DOM/aria/textos:** es el riesgo principal. Los 6 archivos de tests
  existentes (97 tests) buscan por rol, nombre y tooltip; cualquier diferencia los rompe.
  No se editan expectativas: se corrige el componente.
- **Dependencia de d-19:** ya está resuelta (d-19 ✅ en `main`, PR #160): `useIdSelection`,
  `shared/utils/selection.ts` y `RowActionButton` existen y se consumen sin reimplementar el
  kit dentro de las tarjetas.
- **Líneas desplazadas:** las refs de §2 ya están re-ancladas sobre `main` `2670ec8` (tras
  d-19); si otra rama toca las tarjetas antes, localizar por símbolo (`SortableHeader`,
  `GenerationRow`, `EmptyState`, etc.) y re-verificar en el árbol vivo.
- **Orden de columnas y `colSpan`:** el checkbox es la columna 0 y Acciones la última; el
  `colSpan` de esqueleto/vacío debe contar ambas cuando existan. Un `colSpan` corto rompe el
  layout y los tests de vacío/esqueleto.
- **Cabeceras ordenables:** conservar `TableCell` + `TableSortLabel` + `Tooltip` y la
  dirección inactiva `"asc"` (como `SortableHeader`); no cambiar `sortDirection` ni la
  transición active/direction; el orden real lo sigue haciendo `useHistoryQuery`.
- **Checkbox de cabecera de Documentos:** sus props (`checked`, `indeterminate`, `disabled`,
  `aria-label`, `onChange`) deben salir exactamente como hoy; se pasa el objeto ya calculado
  desde la tarjeta.
- **Resultados vs Historial en paginación:** Resultados usa first/last, las 4 etiquetas y
  borde superior; Historial usa `[5,10,25,50]` y etiquetas next/prev. Es configuración, no
  comportamiento a normalizar.
- **Historial:** la rama `errorMessage || isEmpty` (caja `role="status"` fuera de la tabla) y
  el `aria-busy` / opacidad de refresco se conservan en la tarjeta; no forzar la tabla vacía
  dentro de `DataTable` para esa vista.
- **Cobertura:** `DataTable` con muchas ramas; sin tests de todas ellas el umbral global cae.
  No tocar `vitest.config.ts`.
- **Presupuesto:** mover JSX a `shared` no añade dependencias ni chunks; ejecutar
  `perf:check` y comparar la carga inicial.
- **Alcance:** no colar d-15/d-16 (botones, checkbox global, columna Duración) ni tocar
  diálogos, filtros o cabeceras. Un diff fuera de §6 se rechaza.

## 10. Criterios de cierre

- [x] `frontend/src/shared/components/DataTable.tsx` con el contrato de §5.1 y su test;
      `TableContainer`/`Table`/`TableHead`/`TableBody`/`TablePagination`/`TableSortLabel`/
      esqueleto/checkbox de fila ya no se escriben en ninguna de las tres tarjetas.
- [x] Las tres tarjetas configuran columnas, selección, acciones, orden (solo Resultados),
      estados y paginación; `SortableHeader`/`SORTABLE`, `EmptyState` y `GenerationRow`
      locales eliminados.
- [x] Sin cambio observable salvo §5.4: textos, aria-label, roles, tooltips, columnas,
      estilos y estados idénticos; los 97 tests existentes de tarjetas y páginas pasan sin
      editar expectativas (solo imports, si aplica).
- [x] Tests nuevos de `DataTable` cubren cabecera, selección (con/sin checkbox de cabecera),
      acciones (con/sin grupo), orden, esqueleto, vacío, paginación y atributos de tabla.
- [x] `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
      `npm run perf:check` verdes con output real en §13; umbrales intactos; sin dependencias
      nuevas; `git show --stat` acotado a §6.
- [x] Backend, contrato, diálogos, filtros, cabeceras, selección (d-19) y hooks de datos
      intactos; checklist manual §7.2 corrido y anotado en §13.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist marcado, §13
      con evidencia real, rama/commit empujados); el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Refs verificadas sobre `main` `2670ec8` (2026-12-23, tras d-19) |
|---|---|
| Documentos: tabla, esqueleto, vacíos, filas y paginación | `frontend/src/features/documents/components/DocumentsTableCard.tsx:79-101,178-205,207-219,221-247,249-356,361-373` |
| Documentos: celdas, checkbox y acciones | `frontend/src/features/documents/components/DocumentsTableCard.tsx:257-265,266-298,299-352` |
| Resultados: SortableHeader, columnas y tabla | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:77-101,103-136,233-281` |
| Resultados: esqueleto, vacío, filas, checkbox, acciones y paginación | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:283-304,306-342,345-524,363-380,442-520,529-561` |
| Historial: columnas, GenerationRow, tabla y paginación | `frontend/src/features/generation/components/GenerationListCard.tsx:69-71,155-271,425-452,453-477,480-495` |
| Historial: rama de error/vacío y cabecera | `frontend/src/features/generation/components/GenerationListCard.tsx:390-423,277-340` |
| Contrato d-19 (✅ mergeado, PR #160) | `frontend/docs/issues/issue_d-19_base_compartida_seleccion_acciones.md` §5 |
| Tests existentes (red de seguridad) | `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` · `frontend/src/features/documents/pages/DocumentsPage.test.tsx` · `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` · `frontend/src/features/history/pages/HistoryPage.test.tsx` · `frontend/src/features/generation/components/GenerationListCard.test.tsx` · `frontend/src/features/generation/pages/GenerationsPage.test.tsx` |
| Infra compartida ya existente | `frontend/src/shared/components/BaseCard.tsx` · `frontend/src/shared/utils/listKeys.ts` · `frontend/src/shared/hooks/useAsyncData.ts` |
| Cobertura, CI y presupuesto | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` · `frontend/package.json:6-15` |

## 12. Pendientes para la serie (d-21+; NO en este issue)

- Unificar los diálogos de confirmación/descarga (6 archivos) y las tarjetas de filtro, si el
  responsable lo decide tras ver este issue (candidatos que d-19 §5.4 ya dejó fuera).
- Cuando d-20 esté en `main`, refrescar d-15 y d-16 (rama `docs/issues-d-15-a-d-18`, PR
  #157) contra ese árbol: d-15 pasará a declarar la cabecera checkbox global y los botones
  de lote en la configuración de `DataTable`; d-16 será añadir la columna Duración a
  `columns` de Resultados y su `cell`.
- d-17 (nombres duplicados) y d-18 (vista previa al subir) no dependen de d-20.
- Si hiciera falta una tabla 100 % declarativa con filtros/paginación de servidor, sería
  otro issue (hoy el tope es 100 filas cargadas en cliente, D-1 de d-15).

## 13. Estado de implementación

**Estado:** ✅ cerrado el 2026-12-23. Implementación en la rama `issue_d-20` (base `main`
`da80884`), en dos commits: `DataTable` con sus tests (`9cf22f8`) y la migración de las tres
tarjetas junto con este .md (`c7f4c8d`); revisión y prueba manual del responsable en local
conformes; evidencia abajo y en «Revisión y cierre».

### 13.1 Contraste de §2 con el árbol vivo

- Entre `2670ec8` (refs de §2) y `da80884` (base de la rama) solo cambia este .md: las líneas,
  textos, `aria-label` y tooltips citados coinciden. Nada que consultar.
- O-1, O-2 y O-3 se resolvieron según lo recomendado. Contrato de §5.1 sin cambios.
- **Caso no descrito en §5.3 (Documentos):** la tarjeta decidía el vacío con `loadedCount` y
  `filteredCount`, no con `rows`. Para conservarlo, no pasa `empty` si hay coincidencias pero la
  página actual no trae filas.
- **Tooltip en cabecera no ordenable:** el contrato lo permite y ninguna vista lo usa; se resolvió
  envolviendo el texto en un `<span>` y tiene test.
- Los tests existentes no se tocaron, ni siquiera los imports. Sin dependencias nuevas ni cambios
  fuera de §6.

### 13.2 Evidencia de pruebas

Windows 11, **Node 24.24.0** (la CI usa Node 24). El Node instalado en el equipo es 22.12.0 y con él
los tests no arrancan, tampoco en la base: `undici` (dependencia de jsdom) exige ≥ 22.19 y jsdom
≥ 22.22.2. Se usó un Node 24 portátil, sin cambiar la instalación ni el repo.

Los tests se corrieron con `--maxWorkers=3`, como en d-19, por la memoria del equipo (8 GB, menos de
1 GB libre). Los 97 tests de la red de seguridad se pasaron también en la base, antes de tocar nada:
97/97. La suite sube de 597 a 619 tests: los 22 nuevos son de `DataTable.test.tsx`.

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
✓ 855 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.65 kB │ gzip:   0.35 kB
dist/assets/traceability-Cev67ez4.css          17.57 kB │ gzip:   3.68 kB
dist/assets/HistoryRoute-B6H27qX5.js            0.22 kB │ gzip:   0.18 kB
dist/assets/ExecutionDetailRoute-C43cFexW.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-BJNreFpo.js          0.32 kB │ gzip:   0.24 kB
dist/assets/saveBlob-Ch_XW-tm.js                0.34 kB │ gzip:   0.26 kB
dist/assets/rolldown-runtime-Dl_DZoUm.js        0.59 kB │ gzip:   0.35 kB
dist/assets/SettingsRoute-XwGGLGTg.js           2.24 kB │ gzip:   1.16 kB
dist/assets/RowActionButton-CX2ptqIJ.js         4.14 kB │ gzip:   1.88 kB
dist/assets/stageProgress-W4B3LSVC.js           8.53 kB │ gzip:   3.63 kB
dist/assets/GenerationsRoute-lpT_6gBp.js       12.58 kB │ gzip:   4.86 kB
dist/assets/browser-BYE00aQ2.js                13.20 kB │ gzip:   6.46 kB
dist/assets/history-Br4lgd7Y.js                18.29 kB │ gzip:   6.57 kB
dist/assets/DocumentsRoute-ChqrTRz6.js         22.51 kB │ gzip:   7.95 kB
dist/assets/generation-L7SslCj1.js             31.09 kB │ gzip:   9.87 kB
dist/assets/index-l2HWVi6P.js                  34.19 kB │ gzip:  12.46 kB
dist/assets/vendor-react-CX7guKTK.js          310.39 kB │ gzip:  97.81 kB
dist/assets/vendor-mui-B0BvvpIP.js            373.55 kB │ gzip: 115.82 kB
dist/assets/traceability-FhUtOIUn.js          481.74 kB │ gzip: 152.76 kB

✓ built in 2.26s
exit 0
```

`npm run test -- --maxWorkers=3`

```text
> generatecases@0.0.0 test
> vitest run --maxWorkers=3


 RUN  v5.1.2 …/GenerateCases/frontend


 Test Files  73 passed (73)
      Tests  619 passed (619)
   Start at  17:44:51
   Duration  91.37s (environment 41%, tests 30%, import 17%, setup 9%, transform 2%)

Environment  jsdom was created 73 times · 103.36s total, 41% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

exit 0
```

`npm run test:coverage -- --maxWorkers=3`

```text
> generatecases@0.0.0 test:coverage
> vitest run --coverage --maxWorkers=3


 RUN  v5.1.2 …/GenerateCases/frontend
      Coverage enabled with v8


 Test Files  73 passed (73)
      Tests  619 passed (619)
   Start at  17:52:08
   Duration  204.65s (environment 38%, tests 33%, import 17%, setup 10%, worker 1%, transform 1%)

Environment  jsdom was created 73 times · 209.41s total, 38% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   98.69 |    96.56 |   98.77 |   99.28 |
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
  ...mentsPage.tsx |   99.01 |    95.65 |     100 |     100 | 157,257
 ...ocuments/utils |     100 |       96 |     100 |     100 |
  ...entPreview.ts |     100 |       95 |     100 |     100 | 34
  messages.ts      |     100 |    95.83 |     100 |     100 | 36
 ...ion/components |   99.65 |    98.37 |   99.13 |     100 |
  ...ploadCard.tsx |     100 |    98.75 |     100 |     100 | 58
  ...ailDialog.tsx |   99.01 |    94.84 |   97.77 |     100 | ...95-226,238,647
 ...neration/hooks |   99.25 |     94.2 |     100 |     100 |
  ...onProgress.ts |     100 |    93.75 |     100 |     100 | 28
  ...Generation.ts |   98.85 |    93.18 |     100 |     100 | 44,94,126
 ...neration/pages |   99.48 |     97.2 |     100 |     100 |
  ...utionPage.tsx |     100 |    98.96 |     100 |     100 | 506
  ...ationPage.tsx |   94.44 |       90 |     100 |     100 | 52
  ...tionsPage.tsx |     100 |    94.44 |     100 |     100 | 89-90
 ...ory/components |    87.3 |    87.34 |   91.17 |   89.65 |
  ...ltersCard.tsx |     100 |       75 |     100 |     100 | 32
  ...dFileName.tsx |   38.46 |    18.18 |      25 |   45.45 | 34-42
 .../history/hooks |     100 |       90 |     100 |     100 |
  ...storyQuery.ts |     100 |       75 |     100 |     100 | 57
 .../history/utils |   97.61 |       95 |     100 |     100 |
  historyQuery.ts  |   97.22 |    93.47 |     100 |     100 | 36,70-71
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
 shared/components |   98.18 |    93.13 |     100 |     100 |
  BaseCard.tsx     |     100 |    94.11 |     100 |     100 | 90
  CardHeader.tsx   |   66.66 |    66.66 |     100 |     100 | 27-39,57
  StatusChip.tsx   |     100 |    83.33 |     100 |     100 | 37
 shared/hooks      |     100 |    98.59 |     100 |     100 |
  useAsyncData.ts  |     100 |    98.59 |     100 |     100 | 176
-------------------|---------|----------|---------|---------|-------------------

=============================== Coverage summary ===============================
Statements   : 98.69% ( 2885/2923 )
Branches     : 96.56% ( 2138/2214 )
Functions    : 98.77% ( 885/896 )
Lines        : 99.28% ( 2507/2525 )
================================================================================
exit 0
```

`npm run perf:check`

```text
> generatecases@0.0.0 perf:check
> node scripts/perf-budget.mjs


Carga inicial de «/» (●) y chunks diferidos — kB

  archivo                                     crudo     gzip   brotli
  traceability-FhUtOIUn.js                    470.5    147.8    125.2
● vendor-mui-B0BvvpIP.js                      364.8    112.1     93.1
● vendor-react-CX7guKTK.js                    303.1     94.3     81.9
● index-l2HWVi6P.js                            33.4     12.1     10.9
  generation-L7SslCj1.js                       30.4      9.6      8.7
  DocumentsRoute-ChqrTRz6.js                     22      7.7        7
  history-Br4lgd7Y.js                          17.9      6.4      5.8
  browser-BYE00aQ2.js                          12.9      6.3      5.7
  GenerationsRoute-lpT_6gBp.js                 12.3      4.7      4.3
  traceability-Cev67ez4.css                    17.2      3.6      3.1
  stageProgress-W4B3LSVC.js                     8.3      3.5      3.2
  RowActionButton-CX2ptqIJ.js                     4      1.8      1.6
  SettingsRoute-XwGGLGTg.js                     2.2      1.1        1
● rolldown-runtime-Dl_DZoUm.js                  0.6      0.3      0.3
  saveBlob-Ch_XW-tm.js                          0.3      0.3      0.2
  ExecutionRoute-BJNreFpo.js                    0.3      0.2      0.2
  ExecutionDetailRoute-C43cFexW.js              0.3      0.2      0.2
  HistoryRoute-B6H27qX5.js                      0.2      0.2      0.1

TOTAL inicial: 4 archivos JS, 701.9 kB crudo / 218.9 kB gzip / 186.2 kB brotli  (sin CSS bloqueante: los estilos los inyecta Emotion desde el JS)
Chunk diferido más pesado: traceability-FhUtOIUn.js — 147.8 kB gzip (se descarga solo al entrar a su ruta)

Presupuesto: inicial ≤ 250 kB gzip · chunk lazy ≤ 200 kB gzip

Dentro del presupuesto.
exit 0
```

**Carga inicial:** 218.9 kB gzip, igual que en la base. `DataTable` viaja en el chunk diferido que ya
compartían las tres vistas (`RowActionButton-*.js`, de 0.6 a 1.8 kB gzip); los de las tres vistas
bajan: Documentos 8.0 → 7.7, Resultados 6.8 → 6.4 e Historial 5.1 → 4.7 kB.

**Normalizaciones de §5.4 observadas** (comparación de §13.3):

1. `size="medium"` explícito: sin efecto en el DOM.
2. Esqueleto de Historial: primera celda de 24 px y `aria-busy` en las filas. Efecto lateral, solo
   durante la carga: la columna del checkbox mide 56 px en vez de 48 y las demás se reajustan 1-2 px.
3. `white-space: nowrap` en la celda de acciones de Resultados: sin cambio de posición ni tamaño.
4. `overflow-x: auto` en el contenedor de Historial: sin efecto, ya lo aplicaba MUI.

### 13.3 Prueba manual

El checklist §7.2 se corrió **automatizado, no a mano**: Chrome headless contra dos builds, el de la
base y el de esta rama, con una **API simulada** (12 documentos y 12 generaciones en distintos
estados), no contra el backend real. En cada paso se compararon, elemento a elemento, etiqueta,
atributos, texto, posición, tamaño y estilos calculados, además del texto de los tooltips.

**Resultado: 70 capturas. 47 idénticas; 22 de Resultados difieren solo en la normalización 3; 1
(Historial cargando) solo en la 2. 0 errores o avisos en consola en ambos builds** (sin contar el
500 provocado para ver el estado de error).

1. **Documentos:** cabecera que marca y desmarca la página, indeterminada y deshabilitada cargando o
   sin filas; tooltips y bloqueos con 0, 1 y 2 seleccionados; esqueleto, error, los dos vacíos y
   «Limpiar filtros»; paginación 5/10; descarga en curso; diálogos de descarga y borrado en lote. ✔
2. **Resultados:** orden por las cinco columnas en ambos sentidos; tooltips de HU/RF/CP; «Ver
   resultados» bloqueado con 2; vacío con y sin filtros; primera/última página, sus etiquetas y el
   borde superior; diálogos en lote. ✔
3. **Historial de generaciones:** progreso, «Cancelando…» y acciones con sus tooltips; error y vacío
   en su caja; paginación 5/10/25/50; «Actualizando…» con opacidad y bloqueo; diálogos en lote. ✔
4. **390 px:** sin desbordes nuevos. Resultados e Historial ya desbordaban en la base y miden lo
   mismo ahora (412 px de contenido para 375 px útiles); no se toca aquí.

**No se recorrió en el navegador:** abrir la vista previa, abrir el diálogo de cancelar ni confirmar
borrados. Los handlers son los mismos y los cubren los tests de página existentes. Queda para el
responsable una pasada a mano contra el backend real.

### 13.4 Revisión y cierre

**Revisión (2026-12-23):** sobre la rama `issue_d-20` (`c7f4c8d`), en worktree temporal fuera de
OneDrive con Node 24.22.1 (la CI usa Node 24).

- `git diff main...origin/issue_d-20 --stat`: 6 archivos, exactamente la tabla de §6; nada del «No
  se toca»; sin dependencias nuevas (`package.json`/`package-lock.json` intactos).
- `npm run lint` OK; `npm run build` OK (855 módulos; mismos chunks y hashes que §13.2);
  `npm run test -- --maxWorkers=3`: 73 archivos / 619 tests verdes; `npm run test:coverage --
  --maxWorkers=3`: 98.69 / 96.61 / 98.77 / 99.28 (umbrales 95/90/95/95 intactos; única diferencia
  con §13.2: +0,05 pp en ramas por la corrida, una rama de `shared/api/http.ts`, archivo no
  tocado); `npm run perf:check`: 218.9 kB gzip inicial, igual que la base.
- Código: mismo DOM, textos, `aria-label`, roles, tooltips, colSpan (6/9/7), checkbox de cabecera,
  vacíos, orden y paginación; solo las normalizaciones de §5.4. En las tarjetas no quedan
  `Table*`, `Checkbox`, `Skeleton`, `EmptyState`, `SortableHeader`/`SORTABLE` ni `GenerationRow`.
- Sin cambios en tests existentes, archivos de d-19, contrato ni configuración.

**Prueba manual:** el responsable recorrió en local el checklist §7.2 sobre la rama `issue_d-20`
(backend local en 127.0.0.1:8000 y SPA en 127.0.0.1:5173) y lo dio por conforme (2026-12-23).
PR #162 abierto; queda su merge.
