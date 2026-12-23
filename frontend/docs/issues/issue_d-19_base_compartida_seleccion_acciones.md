# Issue d-19 — Base compartida de selección y acciones de fila para las tres tablas

> **Estado:** 🔲 redactado (2026-12-22; pendiente de implementar)
> **Rama:** este .md vive en `docs/issue-d-19`, empujada a `origin/docs/issue-d-19`
> (base `main` `34b53c8`, 2026-12-22). El .md se mergea primero a `main`; la implementación
> parte de `origin/main` en rama nueva (o de esta rama si el PR aún no está mergeado).
> **Numeración:** d-19. **NO consume** d-15, d-16, d-17 ni d-18 (redactados en la rama
> `docs/issues-d-15-a-d-18`, PR #157, pendientes de implementar); el siguiente libre es d-20.
> Comprobado el 2026-12-22 en todas las ramas remotas (`git ls-tree --name-only
> origin/<rama> frontend/docs/issues/`): no existe d-19.
> **Prioridad:** alta — es la base que d-15 necesita; si no existe, d-15 copiaría una cuarta
> vez la lógica de selección en tres vistas. **Depende de:** nada funcional · **Tipo:**
> frontend (refactor sin cambio visible: utilidades, hook y componente compartidos +
> migración de las tres vistas); sin backend, sin contrato, sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar, con refs verificadas sobre
> `main` `34b53c8` el 2026-12-22. Quien implementa contrasta §2 con el árbol vivo antes de
> tocar; si algo no coincide (p. ej. cambian textos, aria-labels o tooltips), lo anota en §13
> y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Relacionado:** GitHub #139 / issue d-15 (`docs/issues-d-15-a-d-18`), que construirá
> «Seleccionar todo», «Descargar todo» y «Eliminar todo» sobre esta base. Encargo del
> responsable (2026-12-22): extraer primero la mecánica que las tres tablas repiten para que
> cada vista conserve su rol y d-15 no la triplique.

## 1. Qué hay que hacer (resumen ejecutivo)

Las tres tablas de gestión de la SPA —**Documentos** (`/documents`), **Resultados**
(`/results`) e **Historial de generaciones** (`/generations`)— son tres features separadas,
con rol y columnas propias, y **no** comparten componente de tabla: cada tarjeta arma su
`Table` de MUI por su cuenta. Pero las tres **copian a mano la misma mecánica de
interacción**, que es la que este issue extrae a `shared/`:

1. **Selección por ids**: estado `selectedIds` en la página + `selected` derivado de la
   lista vigente + alternar una fila + marcar/desmarcar un grupo + vaciar; la regla «la
   acción de fila afecta a toda la selección si la fila está marcada, y si no solo a esa
   fila» (`getActionTargets`) y «con 2+ seleccionados se bloquean las acciones de a una»
   (`isMultiSelection`).
2. **Botón de acción de fila**: `IconButton small` con `Tooltip describeChild` y `<span>`
   (para que el tooltip se vea también deshabilitado), `aria-label` propio, color por
   intención y `disabled` con motivo. Hoy existen tres copias casi idénticas
   (`ActionButton` en Documentos y Resultados, `RowAction` en Historial).

La entrega es **refactor sin cambio observable**: tres piezas nuevas en `shared/`
(`utils/selection.ts`, `hooks/useIdSelection.ts`, `components/RowActionButton.tsx`), la
migración de las tres páginas y las tres tarjetas a ellas, y la eliminación de las copias.
**No** se fusionan las vistas, **no** se crea un `DataTable` genérico y **no** se tocan
columnas, filtros, orden, paginación, diálogos ni acciones propias de cada rol. Textos,
`aria-label`, tooltips, colores, DOM y estados quedan idénticos (los tests actuales son la
red). Con esto, d-15 añade «seleccionar todo / descargar todo / eliminar todo» usando el
hook común en lugar de triplicar la lógica.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `34b53c8` el 2026-12-22.

### 2.1 Lo que hay hoy en `shared/` (y lo que no)

- `shared/components/` solo tiene `BaseCard`, `CardHeader`, `StatusChip`/`StatusIcon`,
  `BackButton` y `dialogStyles`. `shared/hooks/` solo tiene `useAsyncData`. `shared/utils/`
  tiene `delay`, `formatDateTime`, `formatFileSize`, `listKeys`, `saveBlob` y `textSearch`.
- **No existe** componente de tabla, hook de selección ni helper de selección compartido.
  Cada tarjeta construye su propia tabla (`TableContainer`/`Table`/`TableHead`/`TableBody`,
  esqueleto, estado vacío y `TablePagination`) y cada página mantiene su propio estado de
  selección.
- Tamaño de las tres tarjetas actuales: `DocumentsTableCard.tsx` 406 líneas,
  `ExecutionHistoryTableCard.tsx` 620 e `GenerationListCard.tsx` 527.
- Lo que sí es compartido hoy: la carcasa `BaseCard`/`CardHeader`, `StatusChip` +
  `statusConfig` (etiquetas de estado), `useAsyncData`, `textSearch` (`normalize`/ranking),
  `formatDateTime`, `placeholderKeys` y `dialogStyles`.

### 2.2 La mecánica duplicada (tres copias de lo mismo)

**(a) Botón de acción de fila**

- `frontend/src/features/documents/components/DocumentsTableCard.tsx:79-103` define
  `ActionButton` (props `label`, `ariaLabel`, `icon`, `onClick`, `disabled`,
  `disabledReason`, `color`) y lo usa en `:331-377` (Vista previa, Descargar, Eliminar).
- `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:141-181` define
  otro `ActionButton` con las mismas props y el mismo render; lo usa en `:495-562` (Ver
  resultados, Descargar, Eliminar).
- `frontend/src/features/generation/components/GenerationListCard.tsx:94-120` define
  `RowAction` (props `title`, `ariaLabel`, `color`, `disabled`, `onClick`, `children`); lo
  usa en `:143-155` (dentro de `CancelAction`) y `:248-294` (Ver pipeline, Descargar,
  Eliminar).
- Los tres rinden el mismo DOM: `Tooltip describeChild` (title = motivo si está deshabilitado
  y viene, si no la etiqueta) → `<span>` → `<IconButton size="small" color aria-label
  disabled onClick>` con el icono. Iconos en juego: `VisibilityOutlinedIcon`,
  `FileDownloadOutlinedIcon`, `DeleteOutlineRoundedIcon`, `CloseRoundedIcon` y
  `CircularProgress` (estados de descarga/cancelación en curso).

**(b) Funciones de selección**

- `frontend/src/features/documents/utils/selection.ts:1-13`: `getActionTargets` (`:8-10`) e
  `isMultiSelection` (`:13`), con comentario que remite a Resultados e Historial.
- `frontend/src/features/history/utils/selection.ts:1-26`: `toggleId` (`:4-6`),
  `isMultiSelection` (`:12-14`) y `getActionTargets` (`:21-26`).
- En Historial el mismo criterio está escrito inline en
  `frontend/src/features/generation/components/GenerationListCard.tsx:192-195`:
  `isSelected`, `multiSelection = selected.length >= 2` y
  `actionTargets = isSelected ? selected : [generation]`.
- Tests ligados a esas funciones: `frontend/src/features/documents/utils/selection.test.ts:1-28`
  y el bloque `selection del historial` de
  `frontend/src/features/history/utils/historyMisc.test.ts:48-63`.

**(c) Estado de selección en las tres páginas**

- `frontend/src/features/documents/pages/DocumentsPage.tsx:91-107`: `selectedIds`,
  `selected` derivado (`documents.filter`), `toggleSelect(document)` y
  `togglePage(pageRows, select)` (añade/quita los ids de la página); props a la tarjeta en
  `:224-227` (`selected`, `onToggleSelect`, `onTogglePage`, `onClearSelection`).
- `frontend/src/features/history/pages/HistoryPage.tsx:29-33` y `:156-160`: `selectedIds`,
  `selected` derivado (`records.filter`), `onToggleSelect` con `toggleId` (import en `:15`)
  y `onClearSelection`.
- `frontend/src/features/generation/pages/GenerationsPage.tsx:115-121` y `:245-247`:
  `selectedIds`, `selected` derivado (`generations.filter`), `toggleSelect(id)` y
  `onClearSelection`.
- Regla común documentada en los tres sitios: la selección se guarda por ids y se deriva de
  la lista vigente (si un registro desaparece o se actualiza, la selección no queda
  obsoleta) y **se conserva al cambiar de filtro o de página**.

**(d) Pruebas que dependen de los textos y del DOM actuales**

- `frontend/src/features/documents/components/DocumentsTableCard.test.tsx`,
  `frontend/src/features/documents/pages/DocumentsPage.test.tsx`,
  `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx`,
  `frontend/src/features/history/pages/HistoryPage.test.tsx`,
  `frontend/src/features/generation/components/GenerationListCard.test.tsx` y
  `frontend/src/features/generation/pages/GenerationsPage.test.tsx` buscan botones y
  checkboxes por rol y nombre accesible, y varios comprueban tooltips y estados
  deshabilitados. Son la red de seguridad del refactor: no se editan sus expectativas.

### 2.3 Qué NO es igual entre las tres tablas (por qué no se fusionan)

El responsable lo intuyó bien: se parecen en la mecánica, pero **cambian las columnas, las
acciones y el rol de cada ventana** (y también filtros, orden y paginación). La tabla lo
resume; nada de esto se mueve en d-19.

| Aspecto | Documentos | Resultados | Historial de generaciones |
|---|---|---|---|
| Ruta · H1 | `/documents` · «Documentos» | `/results` · «Resultados» | `/generations` · «Historial de generaciones» |
| Rol de la ventana | catálogo de archivos originales | consulta de resultados por generación | seguimiento operativo del pipeline |
| Fuente → registro | `useDocuments` → `GET /documents?limit=100` → `DocumentRecord` | `useExecutions` → `historyService.listExecutions` → `GET /generations?limit=100` → `ExecutionRecord` | `useGenerationList` → `GET /generations?limit=100` → `Generation` (con etapas) |
| Columnas (tras checkbox y antes de Acciones) | Documento, Tipo, Tamaño, Subido | Documento, Fecha de término, Estado, HU, RF, CP, Clustering | Documento, Fecha, Estado, Progreso, Clustering |
| Filtros | `DocumentFiltersCard`: texto y tipo | `ExecutionFiltersCard`: texto, estado y clustering | inline en `GenerationsPage`: texto y estado |
| Orden | no tiene | por columna: Documento, Fecha de término, HU, RF, CP (`useHistoryQuery`) | solo recientes primero (`queryGenerations`) |
| Paginación (cliente) | 5 / 10 | 5 / 10 | 5 / 10 / 25 / 50 + botón Refrescar |
| Selección hoy | por fila + checkbox de cabecera que marca **solo la página actual** | solo por fila (cabecera con texto oculto) | solo por fila (cabecera con texto oculto) |
| Acciones por fila | Vista previa, Descargar, Eliminar | Ver resultados, Descargar, Eliminar | Ver pipeline, Descargar, Cancelar, Eliminar |
| Diálogos | `ConfirmDownloadDocumentsDialog`, `ConfirmDeleteDocumentDialog`, `DocumentPreviewDialog` | `ConfirmDownloadDialog`, `ConfirmDeleteDialog` | `GenerationDownloadDialog`, `ConfirmDeleteGenerationDialog`, `ConfirmCancelGenerationDialog` |
| Detalle que abre | vista previa en diálogo | `/results/:id` (Trazabilidad) | `/generations/:id` (pipeline) |
| Se bloquea con 2+ seleccionados | Vista previa | Ver resultados | Ver pipeline y Cancelar |

Refs de la tabla: rutas en `frontend/src/app/paths.ts:4-12`; columnas de Documentos en
`DocumentsTableCard.tsx:221-229`; columnas y orden de Resultados en
`ExecutionHistoryTableCard.tsx:76-102,296-322` y `useHistoryQuery.ts:22-42`; columnas,
progreso y botones de Historial en `GenerationListCard.tsx:69-70,222-235,463-479`; filtros
en `DocumentFiltersCard.tsx`, `ExecutionFiltersCard.tsx` y `GenerationsPage.tsx:186-231`;
paginaciones en `frontend/src/features/documents/constants.ts:6`,
`frontend/src/features/history/constants.ts:10` y
`frontend/src/features/generation/utils/generationListQuery.ts:14`; selección actual de
cabecera/columna en `DocumentsTableCard.tsx:206-223`, `ExecutionHistoryTableCard.tsx:278-285,406-423`
y `GenerationListCard.tsx:201-206,465-469`.

### 2.4 Restricciones del repo que la implementación debe respetar

- **Tests y cobertura:** vitest con umbrales globales 95/90/95/95 en
  `frontend/vitest.config.ts:10-29`; la CI `Frontend CI/CD` corre `lint`, `build`,
  `perf:check` y `test:coverage` (`.github/workflows/frontend-ci.yml:52-65`). Los archivos
  nuevos compartidos necesitan tests propios para no bajar el umbral.
- **Presupuesto:** 250 kB gzip inicial / 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-34`). Este refactor no debe mover el presupuesto
  (solo mueve imports entre módulos ya incluidos en esas vistas).
- **Sin dependencias nuevas** (`frontend/package.json:6-15,27-47`): el kit usa React y MUI
  que ya están.
- **Textos en español** y accesibles: se conservan `aria-label`, tooltips, contadores y
  textos de estado tal cual; cualquier diferencia es un bug de la migración.
- Alias `@/` para imports desde `frontend/src` (convención de todos los features).

## 3. Objetivos medibles

1. `frontend/src/shared/utils/selection.ts` exporta y documenta `toggleId`, `toggleMany`,
   `getActionTargets` e `isMultiSelection` con la semántica de §5.1; no quedan copias en
   features: se eliminan `frontend/src/features/documents/utils/selection.ts` y
   `frontend/src/features/history/utils/selection.ts`, y desaparece el criterio inline de
   `GenerationListCard.tsx:192-195`.
2. `frontend/src/shared/hooks/useIdSelection.ts` es el único estado de selección de las
   tres páginas: ninguna guarda ya su propio `selectedIds` ni vuelve a derivar `selected`
   con `items.filter(...)`; se conserva el comportamiento (por ids, derivada de la lista
   vigente, persistente a filtros y página, `clear` vacía todo).
3. `frontend/src/shared/components/RowActionButton.tsx` sustituye a los tres botones
   privados en sus 10 usos de fila (3 en Documentos, 3 en Resultados, 4 en Historial
   incluyendo Cancelar); se eliminan `ActionButton` y `RowAction` locales y el DOM
   resultante (span + IconButton + Tooltip), textos, `aria-label`, colores, estados
   deshabilitados y tooltips son idénticos a los actuales en todos los estados.
4. Refactor sin cambio funcional ni visual: la suite existente pasa **sin cambiar
   expectativas** de textos, roles ni aria (solo imports y el traslado de tests a
   `shared/`); consola sin errores; sin cambios de CSS/tema.
5. Tests unitarios nuevos para las tres piezas compartidas (casos en §7.1); `npm run lint`,
   `npm run build`, `npm run test`, `npm run test:coverage` y `npm run perf:check` en verde
   con los umbrales actuales intactos; sin dependencias nuevas; diff acotado a §6.
6. Checklist manual §7.2 corrido sobre las tres vistas: selección, contador, «Limpiar
   selección», acciones de fila, bloqueo de acciones de a una y tooltips iguales a antes.

## 4. Alcance

**Dentro**

- Nuevas piezas compartidas y sus tests:
  `frontend/src/shared/utils/selection.ts`, `frontend/src/shared/hooks/useIdSelection.ts` y
  `frontend/src/shared/components/RowActionButton.tsx` (+ sus `.test`).
- Migración de las tres páginas al hook y de las tres tarjetas al botón y a los helpers
  compartidos; borrado de las dos `selection.ts` de feature y traslado de sus tests.
- Ajuste mínimo de imports en los tests existentes que importen los helpers movidos o los
  helpers privados (sin tocar expectativas de DOM, texto ni aria).

**Fuera**

- Fusionar las tres vistas, crear un `DataTable` genérico o mover columnas/filtros/orden/
  paginación a `shared/`.
- Funcionalidad nueva: «Seleccionar todo», «Descargar todo (N)» y «Eliminar todo (N)» son
  d-15; columna de duración es d-16; renombrado de duplicados es d-17; vista previa previa a
  subir es d-18. En d-19 no se añade ningún botón, texto ni control visible.
- Extraer los diálogos de confirmación/descarga (6 archivos), el cascarón de tabla
  (esqueleto, estado vacío, `TablePagination`), las tarjetas de filtro ni las constantes de
  tamaño de página (§5.4); si se decide después, va en otro issue (§12).
- Cambiar servicios, hooks de datos, backend, contrato (`openapi.yaml`),
  `supabase/**`, workflows, configuración de Vercel/Render o `package.json`.
- Cambiar la semántica de selección: seguirán siendo checkboxes por fila y la cabecera de
  Documentos seguirá marcando solo la página en este issue (d-15 la cambia a «filtrado
  cargado» usando el hook).

## 5. Diseño

### 5.1 `frontend/src/shared/utils/selection.ts` (funciones puras)

```ts
/** Agrega o quita un id; devuelve un array nuevo (no muta). */
export function toggleId(ids: readonly string[], id: string): string[];

/** Marca o desmarca varios ids a la vez; devuelve un array nuevo, sin duplicados. */
export function toggleMany(
    ids: readonly string[],
    targetIds: readonly string[],
    select: boolean,
): string[];

/** A qué registros afecta una acción de fila: a toda la selección si la fila está en
 *  ella; si no, solo a la fila. */
export function getActionTargets<T extends { id: string }>(row: T, selected: T[]): T[];

/** Acciones que solo admiten un registro (vista previa, ver resultados, ver pipeline):
 *  se bloquean con 2 o más seleccionados. */
export function isMultiSelection(selected: readonly unknown[]): boolean;
```

Semántica exacta a conservar:

- `toggleId`: si el id está, lo elimina (todas sus apariciones); si no, lo agrega al final.
  Es el cuerpo actual de `history/utils/selection.ts:4-6`.
- `toggleMany(ids, targetIds, true)`: agrega al final los `targetIds` que no estén ya, sin
  duplicar (si `targetIds` repite un id, entra una vez). Con `false`: elimina de `ids`
  todos los `targetIds`. Es la lógica que hoy vive inline en `DocumentsPage.tsx:100-107`
  (`togglePage`); d-15 la usará para seleccionar/deseleccionar todo lo filtrado.
- `getActionTargets`: si `selected` contiene un registro con el mismo `id` que `row`,
  devuelve **la misma referencia** `selected`; si no, `[row]`. (Mismo cuerpo que
  `documents/utils/selection.ts:8-10` e `history/utils/selection.ts:21-26`; conservar la
  identidad evita cambios de comportamiento en memos y comparaciones.)
- `isMultiSelection`: `selected.length >= 2`. (Mismo cuerpo que ambos `selection.ts`.)

### 5.2 `frontend/src/shared/hooks/useIdSelection.ts` (estado de selección)

```ts
export interface IdSelection<T extends { id: string }> {
    /** Ids seleccionados, en orden de selección; se conservan aunque el registro salga de items. */
    selectedIds: readonly string[];
    /** Registros de la lista vigente que están seleccionados (en el orden de items). */
    selected: T[];
    isSelected: (id: string) => boolean;
    toggle: (id: string) => void;
    toggleMany: (targetIds: readonly string[], select: boolean) => void;
    clear: () => void;
}

export function useIdSelection<T extends { id: string }>(items: readonly T[]): IdSelection<T>;
```

Comportamiento:

- Estado interno `selectedIds` inicial `[]`; `toggle` = `toggleId`; `toggleMany` =
  `toggleMany`; `clear` = vaciar `selectedIds`. No se persiste (se reinicia al desmontar),
  igual que hoy.
- `selected` se deriva con `useMemo`:
  `items.filter((item) => selectedIds.includes(item.id))` con deps `[items, selectedIds]`.
  Mismo resultado que hoy en `DocumentsPage.tsx:92-95`, `HistoryPage.tsx:30-33` y
  `GenerationsPage.tsx:116-119`: respeta el orden de `items`, devuelve las mismas
  referencias de los registros, y un id que ya no está en `items` no aparece en `selected`
  (permanece en `selectedIds` hasta `clear`, como hoy).
- `isSelected(id)` = `selectedIds.includes(id)`; devolver callbacks estables
  (`useCallback` con `setSelectedIds` funcional) para no invalidar props de las tarjetas.

Migración de las tres páginas (mismo comportamiento y mismos props de tarjeta):

- **DocumentsPage**: reemplazar `:91-107` por `const selection = useIdSelection(documents)`;
  `toggleSelect` → `(document) => selection.toggle(document.id)`; `togglePage` →
  `(pageRows, select) => selection.toggleMany(pageRows.map((r) => r.id), select)`; props
  `selected={selection.selected}`, `onToggleSelect`, `onTogglePage`,
  `onClearSelection={selection.clear}` (`:224-227`).
- **HistoryPage**: reemplazar `:29-33` y el cableado `:156-160` por
  `const selection = useIdSelection(records)`; `onToggleSelect={(record) =>
  selection.toggle(record.id)}`; `selected={selection.selected}`;
  `onClearSelection={selection.clear}`; eliminar el import de `toggleId` (`:15`).
- **GenerationsPage**: reemplazar `:115-121` por
  `const selection = useIdSelection(generations)`; `toggleSelect={(id) =>
  selection.toggle(id)}`; props `:245-247` igual que hoy.

### 5.3 `frontend/src/shared/components/RowActionButton.tsx`

```ts
export type RowActionColor = "default" | "primary" | "success" | "error";

export interface RowActionButtonProps {
    /** Texto del tooltip cuando está habilitado (describe la acción). */
    label: string;
    /** Nombre accesible del botón (incluye el archivo/registro). */
    ariaLabel: string;
    icon: ReactNode;
    onClick: () => void;
    disabled?: boolean;
    /** Motivo que muestra el tooltip cuando está deshabilitado. */
    disabledReason?: string;
    color?: RowActionColor;
}
```

Render **idéntico** al `ActionButton` actual (`DocumentsTableCard.tsx:91-103`), para que
todo el DOM y la accesibilidad no cambien:

```tsx
<Tooltip title={disabled && disabledReason ? disabledReason : label} describeChild>
    {/* El <span> permite mostrar el tooltip aunque el botón esté deshabilitado. */}
    <span>
        <IconButton size="small" color={color} aria-label={ariaLabel} disabled={disabled} onClick={onClick}>
            {icon}
        </IconButton>
    </span>
</Tooltip>
```

- No se cambia el `<span>` ni `describeChild`: los tests de tooltips con el botón
  deshabilitado dependen de ellos.
- Migración de usos (mismos valores; solo en Historial hay que traducir `title` a
  `label` + `disabledReason` sin alterar el texto resultante en ningún estado):
  - **Documentos** (`:331-377`) y **Resultados** (`:495-562`): mismas props que hoy; se
    sustituye el nombre del componente y se borra la copia local.
  - **Historial** (`:143-155,248-294`): `RowAction` pasa a `RowActionButton` con `icon` en
    lugar de `children`.
    - Ver pipeline: `label="Ver pipeline"`, `disabled={multiSelection}`,
      `disabledReason={SINGLE_ONLY_REASON}`.
    - Descargar: `label={isBatch ? `Descargar ${actionTargets.length} seleccionadas` :
      "Descargar configuración y resultados"}` (sin `disabled`).
    - Eliminar: `label={isDeleting ? "Eliminando…" : isBatch ? `Eliminar
      ${actionTargets.length} seleccionadas` : "Eliminar"}`,
      `disabled={deleteBlocked !== undefined || isDeleting}`,
      `disabledReason={deleteBlocked}`.
    - Cancelar (`CancelAction`): `label="Cancelar generación"`,
      `disabled={!isActive || cancelling || multiSelection}`,
      `disabledReason={cancelling ? "Cancelando…" : multiSelection ? SINGLE_ONLY_REASON :
      !isActive ? "Solo disponible mientras la generación está en curso" : undefined}`; el
      icono sigue siendo `CircularProgress size={16}` mientras `cancelling` y
      `CloseRoundedIcon` si no.
  - Cualquier mapeo que produzca exactamente los mismos tooltips por estado es válido; la
    red son los tests actuales y el checklist manual.
- En las tarjetas se cambia el import de selección local (`../utils/selection`) a
  `@/shared/utils/selection`; en `GenerationListCard` el criterio inline (`:192-195`) pasa a
  `multiSelection = isMultiSelection(selected)` y
  `actionTargets = getActionTargets(generation, selected)` (mismo resultado y orden).
- `CancelAction` permanece en `GenerationListCard` como helper local de la vista; solo llama
  al botón compartido.

### 5.4 Lo que queda fuera del kit (y por qué)

Estas piezas también se repiten entre vistas, pero **no** entran en d-19 porque no son
necesarias para d-15 y su unificación amplía el riesgo y los textos/estructuras a revisar:

- **Cascarón de tabla** por vista (`BaseCard` + `Table` + esqueleto + estado vacío +
  `TablePagination`): las columnas, el `colSpan`, los textos de vacío y el `count` difieren;
  se queda como está.
- **Diálogos** (`ConfirmDelete*`/`ConfirmDownload*` × 3; en los cuatro comparados —borrado
  × 3 y descarga Documentos vs Resultados— hay 38–60 % de líneas en bloques idénticos de
  ≥3 líneas): cada uno resume ítems distinto (nombres/cantidad/tamaño),
  maneja errores distintos (409 con detalle, `partialDeleteMessage`) y uno exporta ZIP;
  siguen por feature.
- **Tarjetas de filtro** (`DocumentFiltersCard`, `ExecutionFiltersCard` y la de Historial
  inline en `GenerationsPage.tsx:186-231`): campos distintos.
- **Constantes de tamaño de página**: `[5,10]` duplicado en
  `frontend/src/features/documents/constants.ts:6` y
  `frontend/src/features/history/constants.ts:10`, e Historial con `[5,10,25,50]` en
  `frontend/src/features/generation/utils/generationListQuery.ts:14`; cada vista mantiene la
  suya.

Se documentan en §12 como candidatos si el responsable quiere otra pasada de deduplicación.

### 5.5 Decisiones cerradas

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se extrae solo la mecánica de selección y el botón de acción de fila; las tres vistas no se fusionan ni se crea un `DataTable` genérico: columnas, filtros, orden, paginación, diálogos y acciones propias quedan en cada feature. | Cerrada (encargo del responsable, 2026-12-22) |
| D-2 | Refactor sin cambio observable: mismos textos, `aria-label`, tooltips, colores, estados y DOM; los tests existentes no cambian de expectativas (solo imports/ubicación). | Cerrada |
| D-3 | `toggleMany` e `isSelected` entran desde ya en el kit porque Documentos ya hace añadir/quitar ids de página (`DocumentsPage.tsx:100-107`) y d-15 los usará para seleccionar todo lo filtrado; no es código especulativo. | Cerrada |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/shared/utils/selection.ts` | Nuevo: `toggleId`, `toggleMany`, `getActionTargets`, `isMultiSelection` (§5.1). |
| 2 | `frontend/src/shared/utils/selection.test.ts` | Nuevo: tests de los cuatro helpers (incluye los casos hoy en `frontend/src/features/documents/utils/selection.test.ts:1-28` y `frontend/src/features/history/utils/historyMisc.test.ts:48-63`, más `toggleMany`). |
| 3 | `frontend/src/shared/hooks/useIdSelection.ts` | Nuevo: hook de selección por ids (§5.2). |
| 4 | `frontend/src/shared/hooks/useIdSelection.test.ts` | Nuevo: tests de hook (`renderHook`). |
| 5 | `frontend/src/shared/components/RowActionButton.tsx` | Nuevo: botón de acción de fila (§5.3). |
| 6 | `frontend/src/shared/components/RowActionButton.test.tsx` | Nuevo: tests del componente. |
| 7 | `frontend/src/features/documents/pages/DocumentsPage.tsx` | `useIdSelection` en `:91-107`; `togglePage` vía `selection.toggleMany`; `onClearSelection={selection.clear}` (`:224-227`). |
| 8 | `frontend/src/features/documents/components/DocumentsTableCard.tsx` | Borrar `ActionButton` local (`:79-103`); usar `RowActionButton` en `:331-377`; importar helpers de `@/shared/utils/selection` (hoy `:32`). |
| 9 | `frontend/src/features/documents/utils/selection.ts` | Eliminar (movido a `shared/utils/selection.ts`). |
| 10 | `frontend/src/features/documents/utils/selection.test.ts` | Eliminar (sus casos pasan a `shared/utils/selection.test.ts`). |
| 11 | `frontend/src/features/history/pages/HistoryPage.tsx` | `useIdSelection(records)` en `:29-33` y `:156-160`; quitar import de `toggleId` (`:15`). |
| 12 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Borrar `ActionButton` local (`:141-181`); usar `RowActionButton` en `:495-562`; helpers desde `@/shared/utils/selection` (hoy `:31`). |
| 13 | `frontend/src/features/history/utils/selection.ts` | Eliminar (movido a `shared/utils/selection.ts`). |
| 14 | `frontend/src/features/history/utils/historyMisc.test.ts` | Quitar el bloque `selection del historial` (`:48-63`) y sus imports (`:6`); el resto se conserva. |
| 15 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | `useIdSelection(generations)` en `:115-121`; props `:245-247` iguales. |
| 16 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Borrar `RowAction` local (`:94-120`); usar `RowActionButton` en `:143-155,248-294`; criterio inline `:192-195` → `getActionTargets`/`isMultiSelection`; `CancelAction` se conserva y solo usa el botón compartido. |
| 17 | `frontend/docs/issues/issue_d-19_base_compartida_seleccion_acciones.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render, README raíz y README del frontend.
- `frontend/package.json` / `package-lock.json` (sin dependencias nuevas),
  `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `tsconfig*.json`.
- Los seis diálogos de confirmación/descarga, `DocumentPreviewDialog`,
  `ConfirmCancelGenerationDialog` ni sus textos; las tarjetas de filtro; el esqueleto, los
  estados vacíos y la `TablePagination` de cada tabla; el tema/estilos globales.
- Columnas, filtros, orden, paginación, tamaños de página, bloqueos y acciones propias de
  cada vista (`Ver resultados`, `Ver pipeline`, `Cancelar`, `Vista previa`, etc.).
- Hooks y servicios de datos (`useDocuments.ts`, `useExecutions.ts`, `useHistoryQuery.ts`,
  `useGenerationList.ts`, `useDownloadExecutions.ts`, `useDocumentDownload.ts`,
  `historyService.ts`, `generationService.ts`, `documentsService.ts`,
  `generationListQuery.ts`).
- `StatusChip`/`statusConfig`, `BaseCard`, `CardHeader`, `useAsyncData`, `textSearch`,
  `formatDateTime`, `placeholderKeys`, `dialogStyles` y rutas (`app/**`).
- Cualquier funcionalidad de d-15/d-16/d-17/d-18 (no se añaden botones, columnas ni
  controles nuevos).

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

Casos mínimos de los tests nuevos:

- **`shared/utils/selection.test.ts`** (lógica pura):
  - `toggleId` agrega al final, quita si existe y no muta el array original.
  - `toggleMany(ids, ['a','b'], true)` agrega solo los ausentes sin duplicar
    (p. ej. `['x'] + ['a','b'] → ['x','a','b']`, `['a'] + ['a','b'] → ['a','b']`), y
    `false` elimina solo esos ids; array vacío; no muta entradas.
  - `getActionTargets(row, [row, otro])` devuelve la selección completa y
    `getActionTargets(row, [otro])` / `(row, [])` devuelve solo `[row]`; comparar con
    `toEqual` y comprobar que devuelve la misma referencia de `selected` cuando aplica.
  - `isMultiSelection`: `[]`/`[1]` → `false`; `[a,b]` → `true`.
- **`shared/hooks/useIdSelection.test.ts`** (`renderHook`):
  - arranca vacío (`selectedIds` `[]`, `selected` `[]`, `isSelected` false);
  - `toggle('a')` la marca y `selected` devuelve el registro de `items` (misma
    referencia); segundo `toggle('a')` la quita;
  - `selected` sigue el orden de `items`, y si un registro desaparece de `items` (p. ej.
    tras eliminar) deja de salir en `selected` aunque su id siga en `selectedIds`;
  - `toggleMany(['a','b'], true)` agrega sin duplicar y `toggleMany(['a','b'], false)` quita
    solo esos; `clear()` vacía todo;
  - `isSelected` y las callbacks no cambian de identidad entre renders si el estado no
    cambia.
- **`shared/components/RowActionButton.test.tsx`**:
  - pinta un `button` con nombre accesible `ariaLabel` y el icono dentro; el click llama a
    `onClick`;
  - deshabilitado: no dispara `onClick`; conserva el `<span>` envolvente y el tooltip
    muestra `disabledReason` al pasar el puntero (o `label` si no hay motivo);
  - habilitado: el tooltip muestra `label`; `color` se refleja en el botón.
- **Existentes sin tocar expectativas** (la red del "sin cambio observable"):
  `DocumentsTableCard.test.tsx`, `DocumentsPage.test.tsx`,
  `ExecutionHistoryTableCard.test.tsx`, `HistoryPage.test.tsx`,
  `GenerationListCard.test.tsx`, `GenerationsPage.test.tsx`, `useHistoryQuery.test.ts`,
  `shared/utils/sharedUtils.test.ts`, `shared/hooks/useAsyncData.test.ts`. Solo se admite
  cambiar imports/rutas de los tests movidos.
- **Cobertura:** los umbrales de `frontend/vitest.config.ts:22-27` (95/90/95/95) quedan
  intactos; los tres archivos nuevos quedan cubiertos por sus tests y la eliminación de
  utils de feature no reduce la cobertura global.

### 7.2 Checklist manual (navegador)

1. **Documentos** (`/documents`): marcar filas, ver contador y «Limpiar selección»; el
   checkbox de cabecera sigue marcando las filas de la página; con una sola fila marcada,
   los iconos de su fila actúan sobre la fila; con 2+ filas marcadas, el icono de una fila
   marcada actúa sobre toda la selección y «Vista previa» queda deshabilitada con su
   tooltip; descargar/eliminar
   muestran los mismos diálogos y textos de siempre.
2. **Resultados** (`/results`): selección por fila, contador, «Limpiar selección»; «Ver
   resultados» habilitado con 1 y deshabilitado con motivo con 2+; Descargar/Eliminar con
   los mismos textos y diálogos; cambiar filtro/página conserva la selección.
3. **Historial de generaciones** (`/generations`): selección por fila y «Limpiar selección»;
   «Ver pipeline» bloqueado con 2+; «Cancelar» habilitado solo en activas; «Eliminar»
   deshabilitado con motivo si hay una activa; Descargar/ZIP y textos de tooltip iguales a
   antes; el botón Refrescar y la paginación 5/10/25/50 no cambian.
4. En las tres vistas: estados vacío/cargando/error idénticos; consola sin errores; 390 px
   sin desbordes nuevos.
5. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; anotar el tamaño de la carga inicial (no debe subir).

### 7.3 Orden de trabajo, commits y handoff

1. La implementación parte de `origin/main` (o de `origin/docs/issue-d-19` si este PR aún
   no está mergeado); **no** se trabaja en `main`.
2. Un commit de implementación (o sub-commits que compilen: primero shared + tests, luego
   migración de las tres vistas; el .md no se mezcla con el código si ya está en main).
   Actualizar este .md en sitio en el mismo push que la implementación: cabecera 🟡,
   checklist de §10 marcado y §13 con la evidencia real.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run lint`,
   `npm run build`, `npm run test`, `npm run test:coverage` y `npm run perf:check`, más el
   resultado del checklist §7.2.
4. El responsable revisa y cierra (✅); nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — Ubicación exacta de las piezas compartidas.** Recomendado:
  `shared/utils/selection.ts`, `shared/hooks/useIdSelection.ts` y
  `shared/components/RowActionButton.tsx`, con un `.test` junto a cada archivo y el import
  `@/shared/...`. Alternativa: agruparlas en una carpeta `shared/table/`; el repo no tiene
  esa convención y habría que corregir todas las citas.
- **O-2 — Exponer `selectedIds` en el hook.** Recomendado: sí (solo lectura), porque el
  contador/estado de las tarjetas y d-15 necesitan saber qué ids están marcados; alternativa
  mínima: exponer solo `selected`/`isSelected` y añadir `selectedIds` después. Si se elige
  la alternativa, no cambia nada del resto de §5.
- **O-3 — ¿`CancelAction` migra al botón compartido?** Recomendado: sí (es uno de los 4 usos
  de Historial y evita dos botones distintos); alternativa: dejarlo con `RowAction` local y
  duplicar el botón compartido, lo que no se recomienda.

## 9. Riesgos

- **Cambio silencioso de textos/aria/tooltips:** es el riesgo principal; la mitigación son
  los tests existentes (que buscan por rol y nombre y comprueban tooltips), el mapeo exacto
  de §5.3 y el checklist manual §7.2. No se renombra ningún texto.
- **Referencias e identidad de los arreglos:** `getActionTargets` debe devolver la misma
  referencia `selected` cuando la fila está marcada y `toggleId`/`toggleMany` no deben mutar;
  si se clona o se cambia el orden, pueden cambiar memos o comparaciones. Cubrir con tests.
- **Duplicados en `toggleMany`:** al marcar un grupo que solapa la selección no deben entrar
  ids repetidos; `toggleMany(ids, target, false)` debe quitar todas las apariciones.
  Tests explícitos.
- **Inestabilidad de callbacks del hook:** si las callbacks se recrean cada render, los
  `useEffect` de las tarjetas que las usan como dependencia podrían dispararse; usar
  `useCallback` con `setSelectedIds` funcional y `useMemo` con deps `[items, selectedIds]`.
- **Hooks/tests movidos:** borrar `selection.ts` de feature y el bloque de
  `historyMisc.test.ts` deja imports colgando si no se actualiza todo; los tests de
  Documentos/Resultados que importaban helpers deben apuntar a `@/shared/utils/selection`.
- **Cobertura:** los archivos nuevos deben traer tests propios (umbral global 95/90/95/95);
  no se baja ningún umbral ni se excluye nada de `vitest.config.ts`.
- **Tooltip en deshabilitado:** si se omite el `<span>` o `describeChild`, MUI deja de
  mostrar el tooltip con el botón deshabilitado y los tests existentes que lo comprueban
  fallarán; conservar la estructura exacta de §5.3.
- **Reuso de la rama/refs:** si d-15/d-16 se implementaran antes que este issue (no debe
  pasar por prioridad), cambiarían líneas de las tarjetas citadas; en ese caso, re-verificar
  refs antes de tocar. Este issue va primero.
- **Alcance:** no colar funcionalidad de d-15 ni tocar diálogos, filtros o paginación; un
  diff fuera de §6 se rechaza.

## 10. Criterios de cierre

- [ ] `frontend/src/shared/utils/selection.ts` con `toggleId`, `toggleMany`,
      `getActionTargets` e `isMultiSelection` + tests; sin copias en features (borrados
      `documents/utils/selection.ts` y `history/utils/selection.ts`, sin imports residuales,
      criterio inline de Historial reemplazado).
- [ ] `frontend/src/shared/hooks/useIdSelection.ts` usado por DocumentsPage, HistoryPage y
      GenerationsPage; ninguna página guarda su propio `selectedIds` ni re-deriva
      `selected`.
- [ ] `frontend/src/shared/components/RowActionButton.tsx` usado en las tres tarjetas (los
      10 usos de fila); `ActionButton`/`RowAction` privados eliminados.
- [ ] Sin cambio observable: texto, `aria-label`, tooltip, color, estados y DOM idénticos;
      tests existentes en verde sin editar expectativas (solo imports/traslado de tests).
- [ ] Tests nuevos de las tres piezas compartidas; `npm run lint`, `npm run build`,
      `npm run test`, `npm run test:coverage` y `npm run perf:check` verdes con el output real
      en §13; umbrales de cobertura intactos.
- [ ] Sin dependencias nuevas ni cambios fuera de §6 (`git show --stat` acotado); backend,
      contrato, diálogos, filtros, columnas, orden y paginación intactos.
- [ ] Checklist manual §7.2 corrido y anotado en §13.
- [ ] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist marcado, §13
      con evidencia real, rama/commit empujados); el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Refs verificadas sobre `main` `34b53c8` (2026-12-22) |
|---|---|
| Botón de acción de fila: Documentos | `frontend/src/features/documents/components/DocumentsTableCard.tsx:79-103,331-377` |
| Botón de acción de fila: Resultados | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:141-181,495-562` |
| Botón de acción de fila: Historial | `frontend/src/features/generation/components/GenerationListCard.tsx:94-120,143-155,248-294` |
| Helpers de selección actuales + tests | `frontend/src/features/documents/utils/selection.ts:1-13` · `frontend/src/features/history/utils/selection.ts:1-26` · `frontend/src/features/documents/utils/selection.test.ts:1-28` · `frontend/src/features/history/utils/historyMisc.test.ts:48-63` |
| Criterio inline en Historial | `frontend/src/features/generation/components/GenerationListCard.tsx:192-197` |
| Estado de selección en páginas | `frontend/src/features/documents/pages/DocumentsPage.tsx:91-107,224-227` · `frontend/src/features/history/pages/HistoryPage.tsx:29-33,156-160` · `frontend/src/features/generation/pages/GenerationsPage.tsx:115-121,245-247` |
| Rutas de las tres vistas | `frontend/src/app/paths.ts:4-12` |
| Documentos: columnas, carga, filtros y paginación | `frontend/src/features/documents/components/DocumentsTableCard.tsx:206-230` · `frontend/src/features/documents/hooks/useDocuments.ts:26-31` · `frontend/src/features/documents/constants.ts:6` |
| Resultados: columnas, orden y paginación | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:76-102,296-322` · `frontend/src/features/history/hooks/useHistoryQuery.ts:22-42` · `frontend/src/features/history/constants.ts:10` |
| Historial: columnas, progreso, filtros y paginación | `frontend/src/features/generation/components/GenerationListCard.tsx:69-70,222-235,463-479` · `frontend/src/features/generation/pages/GenerationsPage.tsx:186-231` · `frontend/src/features/generation/utils/generationListQuery.ts:14` |
| Infra compartida existente | `frontend/src/shared/components/BaseCard.tsx` · `frontend/src/shared/hooks/useAsyncData.ts` · `frontend/src/shared/utils/textSearch.ts` · `frontend/src/shared/components/StatusChip.tsx` |
| Tests, cobertura, CI y presupuesto | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` · `frontend/package.json:6-15` |

## 12. Pendientes para la serie (d-20+; NO en este issue)

- Extraer los diálogos de confirmación/descarga (6), el cascarón de tabla (esqueleto,
  estado vacío, paginación) y las tarjetas de filtro si el responsable lo decide tras ver
  este issue.
- d-15 (redactado en `docs/issues-d-15-a-d-18`, PR #157) usará `useIdSelection` y el
  botón compartido para «Seleccionar todo», «Descargar todo (N)» y «Eliminar todo (N)»;
  cuando d-19 esté en `main`, refrescar d-15..d-18 contra ese árbol (refs, §5/§6, cabecera
  «Depende de d-19 ✅») antes de pasarlos al implementador.
- Columna de duración en Resultados (d-16), renombrado de duplicados (d-17) y vista previa
  al subir el documento (d-18) siguen su curso; no dependen de este issue.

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
