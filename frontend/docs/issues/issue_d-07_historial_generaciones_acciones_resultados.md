# Issue d-07 — Historial de generaciones: acciones, selección, descarga hasta la etapa alcanzada y eliminar como Resultados

> **Estado:** 🔲 redactado (2026-12-14; programación por decidir)
> **Rama:** escrito sobre `issue_d-01` (HEAD `feb0d3f`), junto a d-06 y d-08/d-09; implementar
> en esta misma rama (un solo `git pull` para la serie). La rama no se asume: confirmar con
> `git branch -r --contains <commit>`.
> **Numeración:** d-07 es el siguiente libre tras d-06. Comprobado el 2026-12-14 en todas las
> ramas remotas: no existe d-06…d-09. NO consume d-02 (reservado por `issue-innecestext`).
> **Prioridad:** media-alta · **Depende de:** nada funcional; ejecutar **después de d-06** y
> antes de d-08/d-09 (orden de la serie). · **Tipo:** presentación + acciones de tabla +
> descarga en cliente (sin backend nuevo)
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar (refs verificadas sobre
> `issue_d-01` HEAD `feb0d3f` el 2026-12-14). Al ejecutar d-06 antes, el texto de Resultados
> cambia (sin «compáralas»), pero los archivos de este issue son de `features/generation/**`
> y no se solapan. Quien implementa contrasta §2 con el árbol vivo y anota en §13 cualquier
> diferencia; si algo no coincide, lo consulta, no lo corrige en silencio. Sin sistema de
> fases (convención del frontend, 2026-12-10): el estado vive en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Alinear el **Historial de generaciones** (`/generations`) con lo que ya hace la tabla de
**Resultados** (`/results`) en acciones, selección y descarga, más dos ajustes propios:

1. **Sin botón de descarga aparte.** Desaparece el botón «Descargar (N)» de la barra de
   selección; el icono de Descargar de una fila se comporta como en Resultados: si la fila
   está marcada, descarga toda la selección; si no, solo esa fila (etiqueta/aria
   «Descargar N seleccionadas»).
2. **Multiselección bloquea lo individual.** Al marcar 2 o más filas (en cualquier fila de
   la tabla), el ojo «Ver pipeline» y la X de «Cancelar» se deshabilitan y se ponen grises
   con tooltip, igual que Resultados bloquea «Ver resultados» con multiselección. Cancelar
   sigue siendo por fila y solo en generaciones activas.
3. **Descarga honesta por etapa alcanzada.** El modal de descarga solo ofrece y marca
   «Configuración» + las etapas visibles hasta donde llegó la generación (estado distinto
   de `pending`). Una generación fallida en P4 no muestra P5/P6 marcados; una en cola solo
   Configuración. El ZIP nunca lleva `pN.json` de etapas en espera y
   `manifest.includedSections` lista solo lo que realmente se incluyó. En lote con estados
   distintos: se ofrece la unión y cada carpeta incluye solo hasta su punto.
4. **Agregar Eliminar** en la columna Acciones, con la misma mecánica que Resultados:
   icono de papelera que actúa sobre la selección si la fila está marcada, confirmación,
   `DELETE /generations/{id}`, recarga, aviso y manejo de errores. Deshabilitado para
   generaciones activas.
5. **«N seleccionadas» + «Limpiar selección» en la cabecera**, en el mismo bloque derecho
   que «Actualizar» (recomendación UX en §5.4; el implementador puede afinar el detalle).
   La barra de selección dentro del contenido desaparece.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (HEAD `feb0d3f`) el 2026-12-14.

### 2.1 Historial de generaciones (estado actual)

- **Selección y estado:** `GenerationsPage` guarda `selectedIds` y deriva `selected` con
  `useMemo` (`features/generation/pages/GenerationsPage.tsx:74-82`); conserva la selección
  al cambiar página/filtros. Dueño de `downloadTargets/downloadOpen` y
  `cancelTarget/cancelOpen` y del `notice` (`:83-88`, `:186-206`); pasa las props a
  `GenerationListCard` (`:153-183`).
- **Fila y barra de selección (`GenerationListCard.tsx`):**
  - Checkbox por fila (`:145-152`), acciones por fila (`:192-214`): ojo «Ver pipeline»
    (`:193-202`, **nunca deshabilitado**), icono Descargar → `onDownload([generation])`
    (`:203-212`), `CancelAction` (`:213`, definido en `:84-121`: solo deshabilitado por
    `!isActive` o `isCancelling`, sin regla de multiselección).
  - Barra de selección (`:296-326`): «N seleccionada(s)» (`aria-live`), botón «Limpiar
    selección» y botón contenido «Descargar (N)» que abre el modal con `selected`.
  - Cabecera `ListHeader` (`:220-256`): título/descripción a la izquierda y botón
    «Actualizar» (42 px, animado) a la derecha; no muestra nada de la selección.
  - Fila cableada en `:402-411`; texto oculto del encabezado de checkbox «Seleccionar para
    descargar» (`:378`); `aria-busy` y refresco (`:289-294,366-371`) se conservan.
- **Descarga (`GenerationDownloadDialog.tsx` + `generationExport.ts`):**
  - `exportSections(generations)` (`generationExport.ts:16-23`) devuelve **siempre**
    `Configuración` + todas las etapas visibles de `generations[0].stages`, sin mirar su
    estado; el modal pinta todas marcadas por defecto (`GenerationDownloadDialog.tsx:47-53`,
    maestro «Todo» en `:111-123`, confirmar en `:158-165`).
  - `generationFiles(generation, sectionIds)` (`generationExport.ts:68-95`) escribe
    `manifest.json`, `configuracion.json` y un `pN.json` por cada etapa elegida, aunque la
    etapa esté `pending` (sin datos, `runtimeInfo: null`). En un lote, el mismo criterio
    aplica a todas las carpetas.
  - Los estados reales de etapa están en los fixtures: `generation-failed-p4.json` (P1-P3
    completed, P4 failed, P5-P6 pending), `generation-queued.json` (todo pending),
    `generation-running.json` (P1 completed, P2 running, resto pending),
    `generation-completed-no-clustering.json` (P3/P4 skipped, P5/P6 completed).
    `visibleStages` oculta P7 (`utils/stageVisibility.ts:1-6`).
  - Actualmente `useGenerationDownload` re-consulta cada detalle y arma el ZIP
    (`hooks/useGenerationDownload.ts:22-49`); nombres y estructura de ZIP de d-05 no cambian.
- **Eliminar:** no existe acción de borrado en el Historial. El backend sí lo soporta:
  `DELETE /api/v1/generations/{id}` → 204 solo si la generación es final; 409
  `GENERATION_IN_PROGRESS` si está activa (`backend/ai_service/api/routes/generations.py:62-76`;
  `backend/ai_service/repositories/in_memory.py:266-271`;
  `backend/ai_service/repositories/supabase_generations.py:264`;
  `backend/ai_service/core/errors.py:51`). El frontend ya tiene
  `generationService.deleteGeneration(id)` (`features/generation/services/generationService.ts:95-102`),
  hoy sin usar.

### 2.2 El patrón de Resultados que se debe igualar

- Multiselección: `multiSelection = isMultiSelection(selected)` con `selected.length >= 2`
  (`history/utils/selection.ts:12-15`); con ella se bloquean las acciones individuales con
  `singleOnlyReason = "Disponible solo con una ejecución a la vez"`
  (`ExecutionHistoryTableCard.tsx:223-225`). «Ver resultados» queda `disabled={multiSelection}`
  con tooltip (`:514-530`).
- Descargar/Eliminar usan `getActionTargets(record, selected)` (`selection.ts:17-26`): si la
  fila pertenece a la selección → toda la selección; si no → solo la fila. La etiqueta y el
  aria cambian con el número (`ExecutionHistoryTableCard.tsx:548-575` Descargar;
  `:577-601` Eliminar).
- «N seleccionadas» + «Limpiar selección» viven en el `headerAction` de la tarjeta
  (`ExecutionHistoryTableCard.tsx:231-249`), no en una barra dentro del contenido.
- Eliminar: estado y flujo en `HistoryPage.tsx:43-46,89-111,190-198` con
  `ConfirmDeleteDialog.tsx` (título según 1 o N, texto con documento/cantidad, «Esta acción
  no se puede deshacer.», Cancelar/Eliminar (N), «Eliminando…», error dentro del diálogo).

### 2.3 Sin runner de pruebas

`frontend/package.json:6-11` no tiene script `test` ni hay `*.test.*`/`*.spec.*`. Evidencia
= build + lint + checklist manual.

## 3. Objetivos medibles

1. En `/generations` no existe el botón «Descargar (N)» ni la barra de selección del
   contenido. Con selección, un clic en el icono Descargar de una fila **seleccionada**
   abre el modal de descarga con todas las seleccionadas (etiqueta/aria «Descargar N
   seleccionadas» / «Descargar las N generaciones seleccionadas»); si la fila no está
   seleccionada, solo con esa generación.
2. Con 2 o más filas marcadas, el ojo «Ver pipeline» y la X «Cancelar» quedan deshabilitados
   y grises en todas las filas, con tooltip que lo explica (p. ej. «Disponible solo con una
   generación a la vez»); al quedar 1 o 0 marcadas vuelven a su regla normal. Cancelar sigue
   habilitado solo en generaciones activas (`pending`/`in_progress` y sin `cancelledAt`).
3. El modal de descarga solo ofrece y marca secciones alcanzadas: Configuración + etapas
   visibles con estado distinto de `pending` (en ejecución, completada, omitida, fallida o
   cancelada). Ejemplos verificables: fallida en P4 → Configuración + P1…P4 (no P5/P6);
   en cola → solo Configuración; en ejecución → hasta la etapa actual inclusive; completada
   sin clustering → P1…P6 (P3/P4 omitidas dentro). «Todo» marca solo lo ofrecido y el
   confirmar se deshabilita sin secciones.
4. El ZIP nunca contiene `pN.json` de etapas `pending`; `manifest.includedSections` refleja
   exactamente los archivos escritos. En un lote con estados distintos se ofrece la unión
   de secciones disponibles y cada carpeta incluye solo hasta su propia etapa alcanzada;
   el modal lo advierte en una línea.
5. Eliminar existe en la columna Acciones del Historial de generaciones como en Resultados:
   icono de papelera; con selección actúa sobre toda la selección (etiqueta/aria «Eliminar
   N seleccionadas»); deshabilitado y gris si el objetivo está activo (`pending`/`in_progress`)
   o si el conjunto seleccionado incluye alguna activa (tooltip explicativo). Al pulsar pide
   confirmación en un diálogo (1 documento o N, aviso «Esta acción no se puede deshacer.»,
   Cancelar / Eliminar (N), estado «Eliminando…», error dentro del diálogo). Confirmar → un
   `DELETE /generations/{id}` (204) por objetivo; recarga la lista; quita de la selección
   los ids eliminados; aviso de éxito. 409/404/red → mensaje honesto y la vista no se rompe;
   si en un lote unas se borran y otras fallan, se informa y se conservan las fallidas.
6. «N seleccionadas» y «Limpiar selección» se muestran en la cabecera de la tarjeta, en el
   mismo bloque derecho que «Actualizar», sin añadir una fila nueva de contenido; en anchos
   estrechos bajan de línea manteniéndose alineados a la derecha. «Actualizar» conserva su
   tamaño (≥ 40 px), animación y estado deshabilitado.
7. `npm run lint` y `npm run build` verdes; el diff se limita a §6 y no toca el «No se toca».

## 4. Alcance

**Dentro**

- `features/generation/components/GenerationListCard.tsx`: cabecera con selección, quitar
  barra de selección, `multiSelection` para ojo/cancelar, acción Descargar sobre
  `actionTargets`, nueva acción Eliminar con su habilitado.
- `features/generation/pages/GenerationsPage.tsx`: estado y flujo de eliminación (targets,
  diálogo, borrado, recarga, selección, avisos); adaptar props si cambian.
- `features/generation/components/ConfirmDeleteGenerationDialog.tsx` (NUEVO) o reutilización
  generalizada del diálogo de Resultados (O-2).
- `features/generation/components/GenerationDownloadDialog.tsx` y
  `features/generation/utils/generationExport.ts`: secciones alcanzadas, unión en lote,
  filtrado por generación y manifiesto real.
- `features/generation/services/generationService.ts`: reutilizar `deleteGeneration` (sin
  cambio de contrato).
- `features/generation/hooks/useGenerationDownload.ts`: solo si necesita propagar las
  secciones disponibles (el armado del ZIP no cambia).

**Fuera (NO hacerlo aquí)**

- Backend, `docs/openapi.yaml`, `backend/**`, `.env`, fixtures.
- La vista de Resultados (`features/history/**`) y la comparación (d-06).
- Añadir polling a la lista (sigue manual; §12 de d-05).
- Renombrar el vocabulario «ejecución/generación» (d-09) o tocar la ficha de resultados
  (d-08).
- Cambiar el contenido del ZIP (solo resumen y agregados; sin HU/RF/clústeres/casos, #27)
  ni los nombres de archivo/carpeta de d-05.
- La descarga simulada de Resultados y la subida/arranque (d-02).

## 5. Diseño

### 5.1 Selección y acciones por fila

- La selección sigue viviendo en `GenerationsPage` (`selectedIds` → `selected`), se conserva
  al cambiar página/filtros y se limpia con «Limpiar selección».
- En `GenerationListCard` calcular `const multiSelection = selected.length >= 2;`.
- **Orden de acciones por fila:** Ver pipeline (ojo, `color="success"`) · Descargar
  (`FileDownloadOutlinedIcon`, `color="primary"`) · Cancelar (X, `color="error"`) · Eliminar
  (`DeleteOutlineRoundedIcon`, `color="error"`). La papelera va al final.
- **Descargar:** `const actionTargets = selected.some(({ id }) => id === generation.id) ? selected : [generation];`
  (mismo criterio que `getActionTargets` de Resultados; puede reutilizarse el helper o
  duplicarse local). `onClick` llama `onDownload(actionTargets)`. Tooltip/etiqueta/aria:
  - 1 destino: tooltip «Descargar configuración y resultados», aria actual
    «Descargar configuración y resultados de <documento, fecha>».
  - >1: etiqueta/tooltip «Descargar N seleccionadas» y aria «Descargar las N generaciones
    seleccionadas» (coherente con Resultados, con «generaciones»).
  - Nunca se deshabilita por multiselección.
- **Ver pipeline (ojo):** `disabled={multiSelection}`; tooltip «Disponible solo con una
  generación a la vez» cuando está bloqueado (si no, «Ver pipeline»); `aria-label` actual
  «Ver pipeline de <documento, fecha>».
- **Cancelar (`CancelAction`):** `disabled={!isActive || cancelling || multiSelection}`.
  Prioridad del tooltip: `cancelling` → «Cancelando…»; `multiSelection` → «Disponible solo
  con una generación a la vez»; `!isActive` → «Solo disponible mientras la generación está
  en curso»; si no → «Cancelar generación». El spinner de `cancelling` se conserva cuando
  aplica; `aria-label` actual «Cancelar/ando la generación de <documento, fecha>».
- La barra de selección del contenido (`GenerationListCard.tsx:296-326`) se elimina; ver
  §5.4 para dónde pasa el conteo y «Limpiar selección».

### 5.2 Descarga: secciones hasta la etapa alcanzada

- **Regla:** para una generación, las secciones disponibles son `Configuración` más sus
  etapas visibles (`visibleStages`, P1…P6) con `status !== "pending"`. Como las etapas
  corren en orden, equivale a «hasta donde llegó»: incluye la etapa actual si está
  `in_progress`, la fallida, la cancelada y las `skipped` intermedias (p. ej. clustering
  desactivado); deja fuera las `pending` posteriores. Una generación en cola (todas
  `pending`) solo ofrece Configuración.
- **Helper en `generationExport.ts`:** p. ej. `reachedStages(generation)` y
  `exportSections(generations)` que devuelva la **unión ordenada** de secciones disponibles
  de los destinos: primero `CONFIG_SECTION` y luego las etapas visibles presentes en al
  menos un destino con estado distinto de `pending`, en el orden de las etapas.
- **Modal (`GenerationDownloadDialog`):** pinta solo esas secciones; «Todo» marcado por
  defecto sobre las disponibles; desmarcar Todo desmarca todo; marcar/desmarcar recalcula el
  maestro (indeterminado con selección parcial); confirmar deshabilitado sin secciones. La
  lista de destinos (hasta 5 + «y N más…») y los estados «Preparando ZIP…»/error no cambian.
  Añadir una línea de ayuda (caption) que diga que solo se ofrecen las etapas hasta donde
  llegó cada generación y que las etapas en espera quedan fuera del ZIP.
- **Armado (`generationFiles`):** escribir `manifest.json` siempre; `configuracion.json` si
  se marcó Configuración; por cada etapa elegida, escribir `pN.json` **solo si** la etapa
  existe en esa generación y su estado es distinto de `pending`. Las etapas alcanzadas con
  datos ausentes siguen exportando `null` (no se inventan métricas, como hoy).
  `manifest.includedSections` se calcula con las secciones realmente escritas en esa
  carpeta (config + etapas incluidas).
- **Lote con estados distintos:** el modal ofrece la unión de §5.2; al armar, cada carpeta
  aplica su propio corte (p. ej. si se marcan P5/P6 por una completada, la fallida en P4 no
  las incluye y su manifiesto tampoco las declara). Los nombres de ZIP
  (`generacion_<slug>_<id8>.zip`, `generaciones_<n>_<YYYYMMDD-HHmm>.zip`) y la estructura
  de una carpeta por generación no cambian.

### 5.3 Eliminar

- **Acción por fila:** icono `DeleteOutlineRoundedIcon`, `color="error"`, al final de
  Acciones. Objetivo = `actionTargets` (selección si la fila está marcada; si no, la fila).
  Etiqueta/aria: 1 → «Eliminar» / «Eliminar la generación de <documento, fecha>»; >1 →
  «Eliminar N seleccionadas» / «Eliminar las N generaciones seleccionadas».
- **Habilitado:** deshabilitado y gris si algún objetivo tiene `isActiveStatus(status)`
  (`pending`/`in_progress`, incluida una generación «Cancelando…» que aún sigue activa) o
  si hay un borrado en curso. Tooltip recomendado: «Solo disponible cuando la generación ha
  terminado» (un objetivo activo) o «Incluye generaciones en curso» (lote con alguna activa);
  O-3.
- **Diálogo (`ConfirmDeleteGenerationDialog`, nuevo en `generation/components/`):** mismo
  patrón visual y de estados que `history/components/ConfirmDeleteDialog.tsx`:
  - Título con icono de advertencia: «Eliminar generación» / «Eliminar generaciones».
  - Texto: 1 → «¿Deseas eliminar la generación del documento «<documento>»?»; N →
    «¿Deseas eliminar N generaciones seleccionadas?»; siempre «Esta acción no se puede
    deshacer.».
  - Acciones: «Cancelar» (`autoFocus`) y «Eliminar»/«Eliminar (N)» contenido `color="error"`;
    mientras borra, «Eliminando…» con `CircularProgress` y ambos botones deshabilitados
    (`onClose` bloqueado).
  - Error de la petición: `Alert` dentro del diálogo; no se cierra.
- **Flujo en `GenerationsPage`:** estado `deleteTargets`, `deleteOpen`, `isDeleting`,
  `deleteError` (análogo a `HistoryPage.tsx:43-46,89-111`). Al confirmar:
  - Llamar `generationService.deleteGeneration(id)` por objetivo y recopilar resultado por
    id (secuencial o `Promise.allSettled`; no `Promise.all` que aborte el resto).
  - Recargar la lista (`reload()`) y quitar de `selectedIds` los ids eliminados con éxito.
  - Si todos fueron bien: cerrar el diálogo y mostrar aviso de éxito en el `Snackbar` ya
    existente («Generación eliminada.» / «N generaciones eliminadas.»).
  - Si alguno falla: dejar el diálogo abierto con `Alert` dentro que indique cuántas/ cuáles
    fallaron (por documento) y el motivo legible; actualizar `deleteTargets` a los fallidos
    para permitir reintentar; los eliminados ya no estarán en la lista tras `reload()`. Un
    404 en un objetivo se puede tratar como ya eliminado (recargar y contarlo como hecho);
    un 409 (carrera: empezó a ejecutarse) se reporta como error legible («La generación
    sigue en curso y no se puede eliminar.»).
  - «Cancelar»/backdrop/Esc no cierran mientras `isDeleting`; al cerrar sin borrar no se
    cambia nada.

### 5.4 Cabecera: conteo y «Limpiar selección» junto a «Actualizar»

- `ListHeader` recibe `selectedCount` y `onClearSelection` (además de lo actual). El `Box`
  derecho (`flexShrink: 0`, `ml: "auto"`) pasa a `display: flex`, `flexWrap: wrap`,
  `alignItems: center`, `justifyContent: flex-end`, `gap: 1.5` y contiene, en orden:
  1. Cuando `selectedCount > 0`: `Typography variant="body2" color="text.secondary"
     aria-live="polite"` con «N seleccionada» / «N seleccionadas».
  2. Cuando `selectedCount > 0`: `Button size="small"` «Limpiar selección».
  3. El botón «Actualizar» actual (mismo tamaño ≥ 40/42 px, icono girando, texto
     «Actualizando…» y deshabilitado mientras refresca), **siempre el último a la derecha**.
- Se elimina la barra de selección del contenido; no se reserva alto para ella. El espacio
  reservado de 3 px de la barra de refresco (`GenerationListCard.tsx:289-294`) se conserva.
- En anchos estrechos los controles pueden bajar de línea pero el bloque sigue alineado a
  la derecha; el título/descripción mantiene `flex: 1 1 14rem, minWidth: 0`. No debe
  moverse la tabla ni provocar salto visible al marcar la primera fila más allá del alto
  normal de la cabecera (recomendación UX; el implementador puede ajustar tamaño/orden y
  anotarlo en §13, O-1).

### 5.5 Decisiones cerradas (responsable, 2026-12-14)

| D | Decisión | Estado |
|---|---|---|
| D-1 | En el Historial de generaciones no hay botón de descarga aparte: se comporta como Resultados (el icono de Descargar de la fila actúa sobre la selección si la fila está marcada; si no, solo esa fila). | Cerrada (responsable) |
| D-2 | Con más de una fila marcada, el ojo y Cancelar se deshabilitan y se ponen grises (con tooltip); Cancelar sigue siendo por fila y solo en activas. | Cerrada (responsable) |
| D-3 | El modal de descarga solo ofrece/marca secciones hasta la etapa alcanzada de cada generación (Configuración + etapas visibles con estado distinto de `pending`); nunca incluye `pN.json` de etapas en espera. En lote: unión de disponibles y cada carpeta solo hasta su punto. | Cerrada (responsable) |
| D-4 | Se agrega Eliminar en el Historial de generaciones con la mecánica de Resultados (acción por fila que actúa sobre la selección, confirmación, borrado en lote, avisos). | Cerrada (responsable) |
| D-5 | «N seleccionadas» y «Limpiar selección» pasan a la cabecera de la tarjeta, junto a «Actualizar» (mismo bloque derecho); desaparece la barra de selección. | Cerrada (responsable) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Cabecera con conteo + Limpiar + Actualizar; quitar barra de selección; `multiSelection` en ojo y Cancelar; Descargar sobre `actionTargets`; nueva acción Eliminar con su habilitado |
| 2 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Estado y flujo de eliminación (targets, diálogo, borrado, recarga, selección, avisos); adaptar props de cabecera/acciones |
| 3 | `frontend/src/features/generation/components/ConfirmDeleteGenerationDialog.tsx` | **NUEVO**: confirmación de borrado (1/N, ocupado, error dentro) — o diálogo compartido si se adopta O-2 |
| 4 | `frontend/src/features/generation/components/GenerationDownloadDialog.tsx` | Secciones alcanzadas; maestro Todo sobre lo disponible; caption de etapas en espera |
| 5 | `frontend/src/features/generation/utils/generationExport.ts` | Regla de etapas alcanzadas (`status !== "pending"`), unión en lote, filtrado por generación, `manifest.includedSections` real |
| 6 | `frontend/src/features/generation/services/generationService.ts` | Reutilizar `deleteGeneration` (sin cambio de contrato; solo si hace falta tipado) |
| 7 | `frontend/src/features/generation/hooks/useGenerationDownload.ts` | Solo si necesita propagar las secciones disponibles; armado del ZIP sin cambios |

**No se toca**

- `backend/**`, `backend/docs/openapi.yaml`, `.env`, fixtures de `__fixtures__/`.
- `frontend/src/features/history/**` (Resultados y su descarga simulada) ni
  `frontend/src/features/comparison/**` (d-06 lo borra).
- `stageVisibility.ts`, `useAsyncData.ts`, `useExecutionProgress.ts`, `saveBlob.ts`,
  `stageDetail.ts`, `stageProgress.ts`.
- Nombres/estructura del ZIP y límite de 100 en paralelo (d-05 ya documentado).
- Subida/arranque (`GenerationPage`, `DocumentUploadCard`, `useStartGeneration`,
  `useRecentExecutions`, `documentService`).

## 7. Pruebas

No hay runner en el frontend: evidencia = build + lint + checklist manual con backend real
local (o repos en memoria, como en d-05; no hace falta Supabase).

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual:

1. **Cabecera:** con 0 seleccionadas se ve solo «Actualizar»; al marcar 1 o varias aparece
   «N seleccionada(s)» + «Limpiar selección» en el mismo bloque derecho, antes de
   «Actualizar»; «Limpiar selección» vacía la selección; a 380 px el bloque envuelve pero
   sigue a la derecha; no existe la barra de selección ni el botón «Descargar (N)».
2. **Multiselección:** marcar 2 filas → el ojo y Cancelar quedan grises/deshabilitados en
   todas las filas (tooltip explicativo); el icono Descargar sigue activo y anuncia «Descargar
   2 seleccionadas»; destildar hasta 1 → el ojo vuelve a habilitarse y Cancelar solo en la
   activa; con 1 fila no seleccionada, Descargar abre el modal solo con esa generación.
3. **Descarga por fila/selección:** fila seleccionada dentro de un lote → modal con todos los
   destinos; fila no seleccionada → solo esa; ZIP de lote con nombre
   `generaciones_<n>_<fecha>.zip` y una carpeta por generación.
4. **Modal por estado:** generación completada → Configuración + P1…P6; fallida en P4 →
   Configuración + P1…P4 (no P5/P6); cancelada a mitad → hasta la etapa cancelada/alcanzada;
   en cola → solo Configuración; en ejecución → hasta la etapa actual; completada sin
   clustering → P1…P6 (P3/P4 omitidas incluidas). En cada ZIP abierto: no hay `pN.json` de
   etapas en espera; `manifest.includedSections` coincide con los archivos presentes; los
   `runtimeInfo` de etapas alcanzadas siguen siendo los de la API (null donde no hay dato).
5. **Lote con estados distintos:** seleccionar una completada y una fallida en P2 → el modal
   ofrece la unión (Configuración + P1…P6) y muestra la línea de ayuda; el ZIP trae P3…P6
   solo en la carpeta de la completada; el manifiesto de la fallida refleja solo lo suyo.
6. **Eliminar:** fila terminada → papelera activa; fila activa → deshabilitada y gris con
   tooltip; selección con una activa → papelera deshabilitada con tooltip; «Eliminar» con 1
   fila pide confirmación con el nombre; con N muestra cantidad; «Cancelar» no hace nada;
   confirmar → `DELETE` 204 por objetivo, la lista recarga, la fila desaparece, la selección
   se limpia de los ids borrados y sale Snackbar de éxito; error de red simulado → Alert
   dentro del diálogo y sigue abierto; borrar una generación `cancelled` funciona; borrar
   una recién pasada a «En ejecución» (409) muestra el aviso legible.
7. **Regresión:** refresco visible (barra, `aria-busy`, filas, botón deshabilitado),
   paginación 5/10/25/50, filtros, selección que persiste al cambiar página/filtro, Cancelar
   (confirmación + «Cancelando…»), Ver pipeline, y `npm run lint`/`npm run build` verdes.

### 7.1 Orden de trabajo y de commits

1. **Commit base de documentación** (si los .md de la serie aún no están commiteados).
2. **d-06** ya implementado en su commit (borra comparación; no toca `features/generation`).
3. **Implementación d-07 en commit propio** (o sub-commits que compilen) — sin backend.
4. Después d-08 y d-09, en ese orden.

## 8. Decisiones abiertas

- **O-1 — Detalle UX de la cabecera.** Recomendado: `[N seleccionadas] [Limpiar selección]
  [Actualizar]` con `gap: 1.5`, conteo en `body2 text.secondary` y «Limpiar selección»
  `size="small"` en variante texto; «Actualizar» siempre al extremo derecho. El
  implementador puede ajustar tamaños/orden por UX y debe anotarlo en §13.
- **O-2 — Diálogo de borrado.** Recomendado: nuevo `ConfirmDeleteGenerationDialog.tsx` en
  `features/generation/components/` tipado con `Generation[]` (no acopla `history` a
  `generation`); alternativa: generalizar `ConfirmDeleteDialog` de Resultados a
  `shared/components` — si se elige, verificar que Resultados no cambia ni en texto ni en
  comportamiento.
- **O-3 — Textos de tooltip de acciones bloqueadas.** Recomendado: «Disponible solo con una
  generación a la vez» (ojo/cancelar con 2+), «Solo disponible cuando la generación ha
  terminado» (eliminar una activa) y «Incluye generaciones en curso» (eliminar un lote con
  activa). No bloqueante.
- **O-4 — Lote con estados mixtos.** Recomendado: unión de secciones disponibles con tope
  por carpeta (§5.2); alternativa: intersección (solo lo que todas pueden exportar). Se
  adopta la unión salvo indicación del responsable.

## 9. Riesgos

- **Borrado irreversible y parcial:** el `DELETE` es por generación y no hay endpoint
  transaccional; un lote puede quedar a medias. El flujo debe recargar y reportar con
  honestidad (ver §5.3); no mostrar éxito si alguna falló.
- **Carrera con el pipeline:** una generación `pending` puede pasar a `in_progress` entre la
  validación de la UI y el `DELETE` → 409; manejar el mensaje y refrescar.
- **«Cancelando…» sigue activa:** hasta que el pipeline cierre, `status` es activo con
  `cancelledAt`; Eliminar debe seguir deshabilitado con el tooltip de activa.
- **Expectativas de la descarga de d-05:** el ZIP cambia para generaciones parciales (ahora
  omite etapas en espera y `includedSections` es real). Es el comportamiento pedido; anotar
  en §13 la diferencia respecto a d-05 §13.4 punto 5 para que la revisión no lo tome como
  regresión.
- **Selección tras recargar:** `selected` se deriva de `generations`; los ids eliminados o
  filtrados desaparecen solos. Al borrar, limpiar `selectedIds` de los eliminados para no
  resucitar la selección si la lista los vuelve a traer.
- **Choque con d-09:** d-09 ajusta textos visibles en archivos de generación/historial;
  ejecutar después para no mezclar diffs.

## 10. Criterios de cierre

- [ ] Objetivos §3 (1-7) verificados; evidencia en §13.
- [ ] `npm run lint` y `npm run build` verdes; salida real en §13.
- [ ] Diff acotado a §6; «No se toca» intacto (`git show --stat` / `git diff --stat`).
- [ ] Checklist §7 corrido (descarga por estado y lote, eliminar con éxito y error,
      multiselección, cabecera); ZIP abierto y comparado con la API.
- [ ] Cabecera a 🟡 y §13 lleno (quien implementa), con el commit/rama entregado para
      revisión (si trabaja en otra máquina, commit y push antes de devolver).
- [ ] Revisión visual del responsable; solo él pasa a ✅.

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Historial (lista y selección) | `generation/pages/GenerationsPage.tsx:74-88,153-183,186-206` · `generation/components/GenerationListCard.tsx:84-121,145-152,192-214,220-256,289-294,296-326,363-433` |
| Descarga actual | `generation/components/GenerationDownloadDialog.tsx:47-53,111-123,142-165` · `generation/utils/generationExport.ts:16-23,68-95,98-104` · `generation/hooks/useGenerationDownload.ts:22-49` · `generation/utils/stageVisibility.ts:1-6` |
| Estados de etapa (fixtures) | `generation/__fixtures__/generation-failed-p4.json` · `generation-queued.json` · `generation-running.json` · `generation-completed-no-clustering.json` |
| Patrón Resultados | `history/components/ExecutionHistoryTableCard.tsx:223-225,231-249,514-601` · `history/utils/selection.ts:12-26` · `history/pages/HistoryPage.tsx:43-46,89-111,190-198` · `history/components/ConfirmDeleteDialog.tsx` |
| Borrado backend | `backend/ai_service/api/routes/generations.py:62-76` · `backend/ai_service/core/errors.py:51` · `backend/ai_service/repositories/in_memory.py:266-271` · `backend/ai_service/repositories/supabase_generations.py:264` · `generation/services/generationService.ts:95-102` |
| Sin runner | `frontend/package.json:6-11` |

## 12. Pendientes para la serie (d-08+; NO en este issue)

- d-08: Resultados sin «Editar», ficha «Trazabilidad de los resultados» en blanco, volver
  unificado.
- d-09: vocabulario «generación» vs «ejecución».
- Polling ligero de la lista y cancelación masiva siguen en §12 de d-05.
- Descarga real de Resultados unificada con este ZIP: #27 / issue de backend futuro.

## 13. Estado de implementación

_(La añade quien implemente al terminar: fecha, archivos tocados, salida real de `npm run
build` y `npm run lint`, checklist de §7 marcado y cualquier desviación o brecha respecto al
diseño.)_
