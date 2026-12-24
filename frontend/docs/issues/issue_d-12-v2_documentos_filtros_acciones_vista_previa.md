# Issue d-12-v2 — Documentos: filtros arriba, acciones como las otras tablas, vista previa y descarga por fila

> **Estado:** ✅ cerrado (2026-12-24): revisión y prueba del responsable en local conformes
> («funciona como se espera», chat 2026-12-24); revisión de código y prueba offline con mock
> sin bloqueantes el 2026-12-15; detalle en §13. (Redactado e implementado el 2026-12-15.)
> **Rama:** el `.md` y la implementación viven en `main`: la PR #99 desde `issue_d-12-v2`
> (merge `69fe1bd`, 2026-12-15) trajo la implementación de d-12 y esta segunda iteración; la
> rama de este cierre (`docs/cierre-d-12-d-12-v2`) solo actualiza la documentación.
> **Numeración:** d-12-v2 es la segunda iteración de la vista «Documentos» definida en d-12
> (`issue_d-12_vista_documentos.md`). NO consume d-13 ni ningún número nuevo de la serie.
> Comprobado el 2026-12-15 en todas las ramas remotas (`git ls-tree` de cada `origin/*`): no
> existe ningún `issue_d-12-v2`. Relacionados en GitHub: **#46** (OPEN, «Reutilizar documento
> subido con otra configuración»: fuera de alcance) y **#23** (CLOSED, descargas de la interfaz
> anterior: fuera de alcance).
> **Prioridad:** media · **Depende de:** d-12 ✅ (implementación en `issue_d-12`, commits
> `03e77df` backend y `fce876c` frontend, en `main` por PR #99; d-12-v2 partió de esa rama) ·
> **Tipo:** frontend
> (presentación, filtros y lógica de vista; sin backend nuevo ni dependencias nuevas)
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar, con refs verificadas sobre
> `issue_d-12` (`81d1482`) el 2026-12-15. Quien implementa contrasta §2 con el árbol vivo antes
> de tocar; si algo no coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin
> sistema de fases (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta
> cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Seis ajustes sobre la vista «Documentos» entregada en d-12, pedidos por el responsable el
2026-12-15 tras revisarla:

1. **Filtro por tipo de archivo**: Todos / TXT / PDF / DOCX, combinable con el buscador por
   nombre.
2. **Quitar el contador junto al buscador** («N documentos» o «X de N»): la paginación de la
   tabla (`X–Y de N`) es la única fuente del conteo.
3. **Barra de búsqueda y filtros arriba**, en su propia tarjeta encima de la tabla, como en
   Resultados e Historial de generaciones.
4. **Acciones de fila como las otras tablas**: se retiran los botones «Descargar (N)» y
   «Eliminar (N)» de la barra de selección; la acción de una fila marcada actúa sobre toda la
   selección y la de una fila no marcada solo sobre esa fila; la vista previa se bloquea con
   2 o más seleccionados.
5. **Descarga individual con estado solo en la fila activa**: al descargar un archivo, solo su
   icono muestra spinner; mientras dura la descarga, los botones Descargar de las demás filas
   quedan deshabilitados (grises) y no aceptan clic (D-7, pedido del responsable el 2026-12-15).
6. **Vista previa del contenido** en la columna de acciones (icono «Ver»): modal con el texto
   de TXT, el visor nativo para PDF y texto extraído para DOCX (o un mensaje claro si no se
   puede leer), para verificar lo que se va a descargar. Recomendación técnica en §5.5 y O-1.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-12` (`81d1482`) el 2026-12-15.

### 2.1 La vista «Documentos» actual

- `DocumentsTableCard` concentra en un mismo Box, dentro de la tarjeta de la tabla, el
  buscador, el contador y los botones de lote:
  `frontend/src/features/documents/components/DocumentsTableCard.tsx:190-251`.
  - El contador se calcula en `:150-153` y se pinta en `:226-228` («N documentos» sin filtro,
    «X de N» con búsqueda).
  - Con filas seleccionadas aparecen «Descargar (N)» y «Eliminar (N)» en `:229-250`; la
    selección ya muestra «N seleccionado(s)» + «Limpiar selección» en la cabecera de la
    tarjeta (`:159-170`).
  - Las acciones de fila son solo Descargar y Eliminar (`:374-390`) y siempre actúan sobre esa
    fila (`[document]`, `:381` y `:388`), aunque la fila esté marcada.
  - El botón de descarga de cada fila recibe `disabled={isDownloading}` (`:380`), un booleano
    global que se pasa desde `DocumentsPage`
    (`frontend/src/features/documents/pages/DocumentsPage.tsx:206`); al iniciar la descarga de
    un archivo se deshabilitan y re-renderizan los iconos de descarga de todas las filas.
  - La paginación muestra `from–to de count` sobre el total filtrado (`:398-410`); el estado
    vacío de búsqueda vive en `:315-325` («Ningún documento coincide con la búsqueda.» +
    «Limpiar búsqueda»).
- `DocumentsPage` guarda `query`, `page` y `pageSize` (`DocumentsPage.tsx:64-66`), filtra solo
  por nombre normalizado (`:67-70`), resetea la página al cambiar la búsqueda (`:76-79`),
  selecciona por ids (`:82-98`), descarga 1 directo / varios con confirmación y ZIP
  (`:103-137`) y borra con `allSettled`/409 dentro del diálogo (`:140-173`).
- `useDocumentDownload` expone un único `isDownloading` global
  (`frontend/src/features/documents/hooks/useDocumentDownload.ts:30`), con guarda de doble clic
  en la ref `busy` (`:31`, `:37`), descarga secuencial de los targets (`:46-54`) y limpieza en
  `finally` (`:73-77`). El diálogo de descarga múltiple usa ese mismo booleano
  (`DocumentsPage.tsx:225`).
- `documentsService.downloadDocument(id, signal?)` ya existe y devuelve el Blob del archivo
  original (`frontend/src/features/documents/services/documentsService.ts:51-53`), con los
  errores JSON 404/502 traducidos a `ApiError` por `requestBlob`. En el backend,
  `GET /api/v1/documents/{document_id}/download` sirve los bytes originales con su
  `Content-Type` (`backend/ai_service/api/routes/documents.py:73-100`; contrato en
  `backend/docs/openapi.yaml:260-313`). No hay endpoint de vista previa ni de extracción de
  texto expuesto: los extractores (`backend/ai_service/clients/extractor.py:14-23`; DOCX solo
  párrafos en `backend/ai_service/clients/docx_extractor.py:1-7,23-29`) son internos de P1 y
  se cablean en `backend/ai_service/main.py:263-288`.

### 2.2 Patrones de las otras tablas (lo que pide «armonizar»)

- **Filtros arriba, en tarjeta propia**: Resultados usa `ExecutionFiltersCard` en una
  `BaseCard` separada antes de la tabla (`frontend/src/features/history/pages/HistoryPage.tsx:139-169`;
  barra en `frontend/src/features/history/components/ExecutionFiltersCard.tsx:31-107`: campo
  de búsqueda con lupa y limpiar, `TextField select` para el filtro y botón «Limpiar filtros»
  deshabilitado sin filtros activos). Historial de generaciones repite el patrón: card de
  filtros y luego `GenerationListCard`
  (`frontend/src/features/generation/pages/GenerationsPage.tsx:177-255`). Ninguna de las dos
  pone contador de filas junto al buscador.
- **Selección sin botones de lote**: la cabecera de esas tablas solo muestra
  «N seleccionada(s)» + «Limpiar selección»
  (`frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:225-245`;
  `frontend/src/features/generation/components/GenerationListCard.tsx:337-346`).
- **Acciones por fila que heredan la selección**: `getActionTargets(row, selected)` devuelve
  toda la selección si la fila está marcada, o solo la fila si no lo está
  (`frontend/src/features/history/utils/selection.ts:21-26`; mismo criterio en
  `GenerationListCard.tsx:194-197`). Los `aria-label` y tooltips cambian cuando el destino es
  lote (`ExecutionHistoryTableCard.tsx:510-560`; `GenerationListCard.tsx:257-294`).
- **«Ver» es de a una**: «Ver resultados» y «Ver pipeline» usan `VisibilityOutlinedIcon` en
  verde y se deshabilitan con 2 o más seleccionadas, con tooltip «Disponible solo con una
  generación a la vez» (`ExecutionHistoryTableCard.tsx:493-509`;
  `GenerationListCard.tsx:84,247-256`). En la fila activa, un `CircularProgress` de 16 px
  sustituye al icono (patrón de `CancelAction`, `GenerationListCard.tsx:150-154`).
- **Modales**: los diálogos de la app usan `Dialog` con
  `DIALOG_PAPER_SX`/`DIALOG_BACKDROP_SX` (`frontend/src/shared/components/dialogStyles.ts:1-7`);
  el modal de etapa usa `maxWidth="md"`, `fullWidth`, `scroll="paper"` y alto fijo
  `{ xs: "88dvh", sm: 560 }`
  (`frontend/src/features/generation/components/StageDetailDialog.tsx:695-727`), patrón a
  seguir para la vista previa.

## 3. Objetivos medibles

1. La vista tiene una tarjeta de filtros encima de la tabla con buscador por nombre, filtro
   «Tipo» (Todos/TXT/PDF/DOCX) y «Limpiar filtros»; la tabla ya no contiene el buscador.
2. Filtrar por tipo muestra solo las filas de ese tipo; combinado con el buscador aplica AND;
   cambiar cualquier filtro vuelve a la página 1; sin coincidencias aparece el vacío de filtros
   con «Limpiar filtros» que restaura la lista completa.
3. Ya no se muestra «N documentos» ni «X de N» junto al buscador; el conteo visible es el de
   la paginación (`X–Y de N`, donde N es el total filtrado).
4. Al marcar filas no aparecen «Descargar (N)» ni «Eliminar (N)»; solo «N seleccionado(s)» +
   «Limpiar selección». Con 2 o más marcadas, el icono Descargar o Eliminar de una fila
   marcada aplica a toda la selección; el de una fila no marcada aplica solo a esa fila.
5. La vista previa se ofrece como icono «Ver» en la columna de acciones, se deshabilita con 2 o
   más seleccionadas (tooltip explicativo) y abre un modal con el contenido de TXT, PDF o DOCX,
   con estados de carga y error.
6. Al descargar un solo archivo, solo el botón de esa fila muestra spinner; los demás iconos de
   descarga de la columna quedan deshabilitados en gris mientras dura la descarga y la guarda
   de doble clic sigue activa.
7. `npm run lint` y `npm run build` verdes; checklist manual §7 ejecutado (o anotado lo que no
   se pudo ejecutar en navegador) en §13.
8. Sin cambios en backend, contrato ni dependencias; diff acotado a §6.

## 4. Alcance

**Dentro**

- Card de filtros nueva arriba de la tabla con búsqueda por nombre, filtro por tipo
  (`txt`/`pdf`/`docx`) y limpiar filtros.
- Retiro del contador junto al buscador y de los botones «Descargar (N)»/«Eliminar (N)».
- Selección y acciones de fila con la semántica de Resultados/Historial (`getActionTargets`,
  tooltips/aria-label de lote, vista previa bloqueada con 2+ seleccionadas).
- Estado de descarga por fila en `useDocumentDownload` y en la tabla.
- Acción «Ver» / vista previa con modal para TXT, PDF y DOCX (texto), reutilizando
  `GET /documents/{id}/download`.
- Ajustes de props/estados en `DocumentsPage`, `DocumentsTableCard`, constantes, tipos y
  mensajes de la feature; pruebas manuales y build/lint.

**Fuera**

- Backend nuevo o cambios en `openapi.yaml`/`schema.sql`; endpoint de extracción de texto.
- Dependencias nuevas (p. ej. `mammoth`, `docx-preview`); si se quisiera render fiel de DOCX,
  va en issue aparte (ver §12).
- Render fiel de DOCX (tablas, imágenes, estilos, encabezados/pies) o edición del documento
  desde la vista previa.
- Cambiar el contrato de `GET /documents` (búsqueda/filtro/paginación en servidor) o el límite
  de 100 documentos cargados; el filtro es en cliente sobre lo cargado.
- Cambios en la descarga ZIP, en diálogos existentes de descarga/eliminación o en las demás
  vistas (Resultados, Historial, Generación, Trazabilidad).
- Auth/ownership (D-6 de d-12) y cualquier cambio de rutas/navegación.

## 5. Diseño

### 5.1 Barra de búsqueda y filtros arriba (`DocumentFiltersCard`)

- Crear `frontend/src/features/documents/components/DocumentFiltersCard.tsx`, modelado sobre
  `ExecutionFiltersCard` (`frontend/src/features/history/components/ExecutionFiltersCard.tsx:31-107`).
  Props: `filters: DocumentFilters`, `onFiltersChange`, `onClear`, `hasActiveFilters`, `sx?`.
- `DocumentFilters` en `frontend/src/features/documents/types.ts`:
  `{ query: string; type: DocumentFileType | "all" }`; `DEFAULT_DOCUMENT_FILTERS` en
  `constants.ts` (`{ query: "", type: "all" }`).
- Composición (`BaseCard` con `sx={{ height: "auto" }}` + `Box role="search"
  aria-label="Filtros de documentos"` en fila flex con wrap y gap, como las otras cards):
  1. `TextField` de búsqueda `size="small"`, `label="Buscar por nombre del documento"`,
     `placeholder` breve (p. ej. «Ej.: historias_usuario»), icono `SearchRoundedIcon` al
     inicio y botón `IconButton` con `ClearRoundedIcon`/`CloseRoundedIcon` (`aria-label`
     «Limpiar búsqueda») al final cuando `query` no está vacío.
  2. `TextField select` `size="small"`, `label="Tipo"`, valor `filters.type`, opciones «Todos»
     (`all`), «TXT», «PDF», «DOCX»; usar las etiquetas de `FILE_TYPE_LABEL` (`constants.ts`)
     para los tres tipos.
  3. `Button` «Limpiar filtros» con `FilterAltOffOutlinedIcon`, `disabled={!hasActiveFilters}`.
- `DocumentsPage` pinta `DocumentFiltersCard` antes de `DocumentsTableCard`, dentro del mismo
  contenedor con separación vertical que usa Generaciones
  (`frontend/src/features/generation/pages/GenerationsPage.tsx:176-256`; p. ej. `Box` con
  `display:flex; flexDirection:column; gap:3`), y le pasa el estado de filtros.
- Estado en `DocumentsPage`: sustituir `query` por `filters`; `changeFilters` actualiza
  filtros y hace `setPage(0)`; `clearFilters` vuelve a `DEFAULT_DOCUMENT_FILTERS` y `setPage(0)`;
  `hasActiveFilters = filters.query.trim() !== "" || filters.type !== "all"`.
- Filtrado en cliente (sobre los 100 cargados, sin cambiar `GET /documents`):
  `normalize(filters.query)` sobre `filename` (ya existe `normalize` de
  `@/shared/utils/textSearch`, usado en `DocumentsPage.tsx:67-70`) **y**
  `(filters.type === "all" || d.fileType === filters.type)`.
- **Quitar de `DocumentsTableCard`**: el bloque de buscador + contador + botones de lote
  (`DocumentsTableCard.tsx:190-251`) y el cálculo del contador (`:150-153`). La card de
  filtros **no** lleva contador: la paginación es la única indicación de cantidad. Se
  mantiene el aviso `Mostrando los primeros {loadedCount} de {serverTotal} documentos…`
  (`:253-258`) tal cual.
- `DocumentsTableCard` deja de recibir `query`/`onQueryChange` y recibe
  `hasActiveFilters` y `onClearFilters` para el vacío de filtros: cambiar el texto de
  `:315-325` a «No se encontraron documentos con los filtros aplicados.» y el botón a
  «Limpiar filtros» (patrón `ExecutionHistoryTableCard.tsx:369-379` /
  `GenerationListCard.tsx:433-447`), manteniendo el vacío de «Aún no hay documentos subidos.»
  con «Ir a Nueva generación» cuando `loadedCount === 0`. El botón «Limpiar selección» y la
  cuenta de seleccionados de la cabecera (`:159-170`) se quedan.

### 5.2 Filtro por tipo

- Valores: `DocumentFileType` = `"txt" | "pdf" | "docx"` (`types.ts:1`); el filtro admite
  además `"all"`.
- Opciones del select: Todos (`all`), TXT (`txt`), PDF (`pdf`), DOCX (`docx`); la etiqueta
  visible puede salir de `FILE_TYPE_LABEL` (`constants.ts:9-13`) y el orden recomendado es
  Todos, PDF, DOCX, TXT (o el mismo orden de `FILE_TYPE_LABEL`; no es bloqueante).
- Al cambiar el tipo se resetea la página 0; la selección de filas se conserva (como en
  Resultados e Historial). La combinación con el buscador es AND y el estado vacío usa el
  texto de §5.1.
- No se toca el backend: `GET /documents?limit=100&offset=0` sigue devolviendo todos los
  documentos y el filtro se aplica en cliente.

### 5.3 Columna de acciones y selección (paridad con Resultados e Historial)

- **Eliminar los botones de lote** «Descargar (N)»/«Eliminar (N)» de `DocumentsTableCard`
  (`:229-250`). La cabecera de la tarjeta conserva solo `N seleccionado(s)` + «Limpiar
  selección» (`:159-170`), igual que `ExecutionHistoryTableCard.tsx:225-245` y
  `GenerationListCard.tsx:337-346`.
- **Destinos de las acciones de fila**: añadir un helper local
  `getActionTargets(document, selected)` en
  `frontend/src/features/documents/utils/selection.ts` (misma lógica de
  `frontend/src/features/history/utils/selection.ts:21-26`; no importar desde
  `features/history`). En cada fila:
  `const actionTargets = getActionTargets(document, selected)`.
  - Icono Descargar → `onDownloadRequest(actionTargets)`.
  - Icono Eliminar → `onDeleteRequest(actionTargets)`.
  - Tooltips y `aria-label`: con un destino, «Descargar» / «Descargar <filename>» y
    «Eliminar» / «Eliminar <filename>»; con lote, «Descargar N seleccionados» y
    «Eliminar N seleccionados» / `aria-label` «Descargar los N documentos seleccionados» y
    «Eliminar los N documentos seleccionados» (mismo patrón de
    `ExecutionHistoryTableCard.tsx:510-560` y `GenerationListCard.tsx:257-294`).
  - El flujo existente no cambia: 1 destino en Descargar = descarga directa; 2 o más =
    `ConfirmDownloadDocumentsDialog`; Eliminar siempre confirma con
    `ConfirmDeleteDocumentDialog` (que ya muestra cantidad/lista y el 409 dentro del diálogo).
    `DocumentsPage` sigue gestionando `downloadTargets` y `deleteTargets` y la limpieza de la
    selección tras borrar (`DocumentsPage.tsx:103-173`).
- **Acción «Ver» / vista previa** (primera de la columna, patrón «Ver resultados»/«Ver
  pipeline»): `ActionButton` con `VisibilityOutlinedIcon`, `color="success"`, tooltip
  «Vista previa» y `aria-label` `Ver vista previa de ${document.filename}`. Se deshabilita
  cuando `selected.length >= 2` con tooltip «Disponible solo con un documento a la vez»
  (patrón `ExecutionHistoryTableCard.tsx:493-509`; añadir `disabledReason` al `ActionButton`
  local como en `:151-180`). Al pulsarla llama a `onPreviewRequest(document)` (siempre un solo
  documento; no usa `actionTargets`).
- Orden de acciones en la celda: Ver (verde) · Descargar (azul/primary) · Eliminar (rojo).
  Mantener el `role="group"`/`aria-label` de acciones por fila si se añade (patrón
  `ExecutionHistoryTableCard.tsx:484-492`), con el nombre del archivo.

### 5.4 Descarga individual: solo la fila activa muestra estado

- En `useDocumentDownload`, añadir estado de ids activos (p. ej.
  `activeIds: string[]` o `downloadingIds: ReadonlySet<string>`) además del `isDownloading`
  global que usa el diálogo de descarga múltiple:
  - al iniciar `download(targets)`: `activeIds = targets.map((d) => d.id)`;
  - al terminar (en `finally`): limpiar `activeIds` y `isDownloading` como hoy (`:73-77`);
  - conservar la ref `busy` como guarda de doble clic (`:31`, `:37`) y devolver
    `activeIds`/`isDownloading` en el hook (`:80`).
- `DocumentsPage` pasa a `DocumentsTableCard` los ids activos, no el booleano global. En cada
  fila, el `ActionButton` de Descargar:
  - queda deshabilitado mientras haya una descarga en curso (`downloadingIds.length > 0`): la
    fila activa lo está por ser la que descarga y las demás se ven en gris con tooltip «Hay una
    descarga en curso» (D-7), para que el clic no se ignore en silencio;
  - mientras es la activa muestra `<CircularProgress size={16} color="inherit" sx={{ m: "2px" }} />`
    en lugar del `FileDownloadOutlinedIcon` (patrón `GenerationListCard.tsx:150-154`), con
    tooltip «Descargando…» y `aria-label` `Descargando ${document.filename}`;
  - las demás filas conservan su icono normal (no cambian el `aria-label` ni muestran spinner).
- En descarga múltiple (2+ destinos), los ids de los targets son los que muestran spinner
  mientras se arma el ZIP y el resto de filas queda en gris (D-7); el botón del diálogo sigue
  usando `isDownloading` para mostrar «Descargando…» (`ConfirmDownloadDocumentsDialog.tsx`, sin
  cambios).
- El estado de vista previa (si se muestra spinner en el botón Ver) es independiente del de
  descarga; no debe afectar a los iconos de las demás filas.

### 5.5 Vista previa del contenido (`DocumentPreviewDialog`)

- **Disparo**: icono «Ver» de la fila (§5.3) → `DocumentsPage` guarda
  `previewDocument: DocumentRecord | null` y abre `DocumentPreviewDialog` (componente nuevo
  `frontend/src/features/documents/components/DocumentPreviewDialog.tsx`).
- **Datos**: se cargan con `documentsService.downloadDocument(previewDocument.id, signal)`
  (reutiliza `requestBlob`; mismo manejo de errores 404/502 que la descarga, sin endpoint
  nuevo). Abrir el modal dispara la carga; cerrarlo o desmontar la vista aborta con
  `AbortController` y libera los recursos. El hook `useDocumentPreview.ts` (nuevo, o estado
  dentro de `DocumentsPage` si se prefiere) expone `{ status: "loading" | "ready" | "error",
  blob, error, retry }`.
- **Contenido según tipo** (`document.fileType`):
  - **TXT**: `await blob.text()` (UTF-8; `TextDecoder` si hace falta) → `<Box component="pre">`
    con scroll, `whiteSpace: "pre-wrap"`, `wordBreak: "break-word"`, `fontFamily:
    "monospace"`, alto máximo del cuerpo del modal (~60vh). Texto seleccionable.
  - **PDF**: `URL.createObjectURL(blob)` y `<iframe title={`Vista previa de ${filename}`}
    src={url} sx={{ width: "100%", height: "60vh", border: 0 }} />` (visor nativo del
    navegador). Revocar la URL al cerrar, cambiar de documento o desmontar; si el navegador no
    puede mostrar el PDF en iframe, el pie ofrece «Descargar» como salida.
  - **DOCX**: extracción de texto en cliente con `fflate` (ya es dependencia,
    `frontend/package.json:18`; import dinámico como `documentsZip.ts:39`): `unzipSync(new
    Uint8Array(await blob.arrayBuffer()))`, tomar `word/document.xml`, decodificarlo y parsear
    el XML (`DOMParser`); por cada párrafo `w:p` concatenar sus `w:t` y unir párrafos con
    `\n`; mostrar en el mismo `<pre>` que TXT con una nota secundaria «Vista previa de texto
    (sin formato, tablas ni imágenes).» (misma limitación que el extractor de backend,
    `docx_extractor.py:1-7`). Si el ZIP/XML no es válido o falta `word/document.xml`, mostrar
    «No se pudo leer la vista previa de este DOCX. Descárgalo para verlo.» y no romper el
    modal. Alternativas en O-1.
- **Estados y errores**: mientras carga, spinner (`CircularProgress`) con
  «Cargando vista previa…» y `aria-busy`; error dentro del modal con `Alert` y mensaje
  comprensible: 404 → «El documento «X» ya no existe.» (recargar la lista como en la descarga,
  `DocumentsPage.tsx:115`), 502 → «El archivo «X» no está disponible en el almacenamiento.»,
  otros → «No se pudo cargar la vista previa de «X». Inténtalo nuevamente.». Reutilizar
  `downloadErrorMessage` (`frontend/src/features/documents/utils/messages.ts:5-15`) o añadir
  un `previewErrorMessage` equivalente; botón «Reintentar» en el error.
- **Marco**: `Dialog` con `maxWidth="md"`, `fullWidth`, `scroll="paper"` y
  `DIALOG_BACKDROP_SX`/`DIALOG_PAPER_SX`, alto fijo similar a `StageDetailDialog`
  (`StageDetailDialog.tsx:695-727`; p. ej. `height: { xs: "88dvh", sm: 640 }` con `display:
  flex; flexDirection: column`, cuerpo scrolleable). `DialogTitle` con
  `DocumentTypeIcon`, «Vista previa» y el nombre del archivo (truncado con tooltip si es
  largo); línea de metadatos `TIPO · tamaño · fecha` con `formatFileSize`/`formatDateTime`.
  `DialogActions`: «Cerrar» y «Descargar» (O-5; «Descargar» reutiliza la descarga individual
  de esa fila y cierra el modal). Escape/backdrop cierran (MUI); el contenido nunca muestra
  `[object Object]`.
- **Carga y limpieza**: la URL del PDF se revoca en el cleanup del efecto; el
  `AbortController` se aborta al cerrar/cambiar de documento; no cachear blobs entre filas.
  Si el documento se eliminó mientras el modal está abierto, el siguiente intento/descarga
  muestra 404 y recarga la lista.

### 5.6 Decisiones cerradas (responsable, 2026-12-15)

| # | Decisión |
|---|---|
| D-1 | Filtro por tipo de archivo (Todos/TXT/PDF/DOCX) en la barra de filtros. |
| D-2 | Quitar el contador «N documentos»/«X de N» junto al buscador; la paginación es el único conteo visible. |
| D-3 | Acciones de fila como Resultados/Historial: sin botones «Descargar (N)» ni «Eliminar (N)»; la acción de fila hereda la selección si la fila está marcada; vista previa bloqueada con 2+ seleccionadas. |
| D-4 | Buscador y filtros en una tarjeta propia arriba de la tabla, armonizados con las otras vistas. |
| D-5 | Descarga individual: solo el icono de la fila activa muestra spinner; los demás no muestran spinner (su deshabilitado en gris se rige por D-7). |
| D-6 | Añadir acción «Ver»/vista previa en la columna de acciones para revisar el contenido antes de descargar. |
| D-7 | Durante una descarga en curso, los botones Descargar de las demás filas quedan deshabilitados (grises) con tooltip «Hay una descarga en curso»; solo la fila activa muestra spinner. Pedido del responsable el 2026-12-15 tras la revisión de d-12-v2. |

## 6. Archivos que cambian

**Backend**: ninguno. Se reutiliza `GET /api/v1/documents/{document_id}/download`
(`backend/ai_service/api/routes/documents.py:73-100`).

**Frontend**

| Archivo | Cambio |
|---|---|
| `frontend/src/features/documents/components/DocumentFiltersCard.tsx` (nueva) | Card de búsqueda + filtro «Tipo» + «Limpiar filtros» (patrón `ExecutionFiltersCard`). |
| `frontend/src/features/documents/components/DocumentPreviewDialog.tsx` (nueva) | Modal de vista previa TXT/PDF/DOCX con carga, error y pie Cerrar/Descargar. |
| `frontend/src/features/documents/components/DocumentsTableCard.tsx` | Quitar buscador, contador y botones de lote; props de filtros (`hasActiveFilters`/`onClearFilters`); `actionTargets`; acción «Ver» (single-only); descarga con estado por fila; vacío de filtros. |
| `frontend/src/features/documents/pages/DocumentsPage.tsx` | Estado `filters` (query + tipo), `DocumentFiltersCard` arriba, estado de vista previa, handlers de descarga/borrado con selección; pasar ids activos y `onPreviewRequest`. |
| `frontend/src/features/documents/hooks/useDocumentDownload.ts` | `activeIds`/ids en curso por descarga; conservar `isDownloading` y la guarda `busy`. |
| `frontend/src/features/documents/hooks/useDocumentPreview.ts` (nueva, opcional si se separa) | Carga del blob, aborto al cerrar y estado de error/reintento de la vista previa. |
| `frontend/src/features/documents/utils/documentPreview.ts` (nueva, opcional si se separa) | Decodificación de TXT y extracción de párrafos de DOCX con `fflate`. |
| `frontend/src/features/documents/utils/selection.ts` (nueva, opcional si se separa) | `getActionTargets` local (copia del patrón de history; sin importar entre features). |
| `frontend/src/features/documents/utils/messages.ts` | Mensajes de error de vista previa (404/502/genérico) si no se reutiliza `downloadErrorMessage`. |
| `frontend/src/features/documents/constants.ts` | `DEFAULT_DOCUMENT_FILTERS`, opciones de tipo y límite de texto de preview (O-2). |
| `frontend/src/features/documents/types.ts` | `DocumentFilters` y tipos de estado de preview si aplica. |

**No se toca**

- `backend/**` (rutas, servicios, extractores, `openapi.yaml`, `schema.sql`).
- `frontend/src/features/documents/services/documentsService.ts` (se reutilizan
  `listDocuments`, `downloadDocument`, `deleteDocument`),
  `frontend/src/features/documents/utils/documentsZip.ts`,
  `frontend/src/features/documents/components/ConfirmDeleteDocumentDialog.tsx`,
  `frontend/src/features/documents/components/ConfirmDownloadDocumentsDialog.tsx` y
  `frontend/src/features/documents/components/DocumentTypeIcon.tsx`.
- `frontend/src/shared/**` (salvo nada; `BaseCard`, `dialogStyles`, `formatFileSize`,
  `formatDateTime`, `textSearch` se usan tal cual), `frontend/src/features/history/**`,
  `frontend/src/features/generation/**`, `frontend/src/app/**` (rutas/nav sin cambios).
- `frontend/package.json`, `frontend/package-lock.json` y `backend/requirements.txt`: sin
  dependencias nuevas (`fflate` ya está).

## 7. Pruebas

**Frontend** (no hay runner; `package.json` scripts build/lint):

```bash
cd frontend
npm run lint
npm run build
```

**Checklist manual** (backend local con uvicorn en :8000 y `npm run dev`, o el mock de la
revisión; anotar resultados en §13):

1. **Filtros arriba**: la vista muestra una tarjeta de filtros encima de la tabla (misma
   disposición que Resultados/Historial); el buscador ya no está dentro de la tarjeta de la
   tabla; el select «Tipo» ofrece Todos/TXT/PDF/DOCX; «Limpiar filtros» está deshabilitado sin
   filtros y se activa con búsqueda o tipo distinto de Todos.
2. **Filtro por tipo**: elegir PDF deja solo filas PDF y la paginación «X–Y de N» muestra N =
   cantidad de PDF; TXT y DOCX idem; combinado con búsqueda por nombre aplica AND; cambiar tipo
   o búsqueda vuelve a la página 1; sin coincidencias aparece «No se encontraron documentos con
   los filtros aplicados.» + «Limpiar filtros» y limpiar restaura la lista completa.
3. **Sin contador**: no existe «N documentos» ni «X de N» al lado del buscador; el único
   conteo visible es el de la paginación (`X–Y de N`, con y sin filtros); el aviso de
   «Mostrando los primeros N de M documentos…» se mantiene si `total > loadedCount`.
4. **Selección y acciones**: al marcar filas no aparecen «Descargar (N)» ni «Eliminar (N)»;
   solo «N seleccionado(s)» + «Limpiar selección». Con 1 fila marcada, el icono Descargar de
   esa fila descarga directo y el de Eliminar confirma esa fila; con 2 o más marcadas, el
   icono Descargar/Eliminar de una fila marcada abre el diálogo con toda la selección (N
   nombres/listado) y el `aria-label`/tooltip dice «los N documentos seleccionados»; el icono
   de una fila NO marcada actúa solo sobre esa fila aunque haya otras seleccionadas. Probar
   borrado en lote mixto y 409 como en d-12 (el diálogo sigue mostrando el mensaje del backend
   y queda solo el fallido).
5. **Vista previa (single-only)**: el icono «Ver» está primero en la columna de acciones, en
   verde; con 2 o más filas marcadas queda deshabilitado y el tooltip dice «Disponible solo
   con un documento a la vez»; con 0/1 marcada abre el modal:
   - TXT: texto monoespaciado con scroll y texto seleccionable; si supera el tope O-2, aviso
     de vista previa truncada.
   - PDF: se ve en el visor nativo dentro del modal; cerrar y reabrir no deja errores; Escape
     y backdrop cierran.
   - DOCX: muestra el texto extraído de párrafos con la nota de que no incluye formato,
     tablas ni imágenes; un DOCX corrupto/sin `word/document.xml` muestra el mensaje de error
     y no rompe la vista.
   - Error 404/502: el modal queda abierto con la alerta y «Reintentar»; un 404 recarga la
     lista; «Cerrar» funciona.
   - «Descargar» del pie (O-5) descarga el original y cierra; «Cerrar» no descarga.
6. **Descarga individual**: al pulsar Descargar en una fila, SOLO ese icono muestra el spinner
   y queda deshabilitado; mientras dura la descarga, los botones Descargar de las demás filas
   se ven deshabilitados (grises) con tooltip «Hay una descarga en curso» y no aceptan clic
   (D-7); el doble clic no lanza dos peticiones (contar en Network/mock); al terminar vuelve el
   icono y se ve el snackbar de siempre; el 404/502 se comporta como en d-12.
7. **Descarga múltiple/regresión**: con 2+ seleccionadas el ZIP sigue funcionando (diálogo,
   nombres duplicados, fallo parcial O-3); durante el ZIP solo los targets muestran estado y
   el diálogo muestra «Descargando…»; carga/vacío/error+Reintentar, aviso >100, borrado
   204/404/409, navegación `/documents` y topbar sin cambios; sin errores en consola.
8. **Diff**: `git show --stat` de cada commit solo toca archivos de §6; «No se toca» intacto.
9. **Build/lint**: `npm run lint` y `npm run build` verdes; anotar módulos y chunk
   `DocumentsRoute-*.js` en §13.

### 7.1 Orden de trabajo y de commits

- El `.md` de este issue se commitea en `issue_d-12` antes de entregarlo (si no está aún en
  `origin`, commit y push del responsable); el implementador parte de esa rama o de `main` si
  d-12 ya se fusionó.
- Implementación en uno o dos commits de frontend que compilen por sí solos (p. ej. 1:
  filtros/acciones/descarga por fila; 2: vista previa); sin commit de backend. No mezclar con
  cambios ajenos. Si el implementador trabaja en otra máquina: commit y push antes de
  devolver.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — Mecanismo de la vista previa.** Recomendación: **solo frontend** reutilizando
  `GET /documents/{id}/download`: TXT como texto, PDF en `<iframe>` con el visor nativo y DOCX
  con extracción de texto de `word/document.xml` usando `fflate` (ya dependencia, import
  dinámico). Alternativas: (a) no previsualizar DOCX y mostrar «Descárgalo para verlo»;
  (b) añadir una librería de render DOCX (`mammoth`, `docx-preview`) — nueva dependencia,
  cambio de lock/bundle y fuera del alcance de esta iteración; (c) endpoint backend de
  extracción de texto reutilizando los extractores de P1 (`DocumentTextExtractor`) — requiere
  issue/contrato backend aparte. Recomendado: la primera.
- **O-2 — Límite de texto en la vista previa.** Recomendación: mostrar como máximo 200 000
  caracteres en TXT y DOCX (cortar el texto mostrado, no el archivo) y avisar «Vista previa
  truncada a los primeros 200 000 caracteres; descarga el archivo para verlo completo.»;
  alternativa: sin tope (un archivo de 20 MiB en un `<pre>` puede congelar la pestaña).
  Recomendado: aplicar el tope.
- **O-3 — Etiqueta del filtro.** Recomendación: `label="Tipo"` con opciones Todos/TXT/PDF/DOCX
  (coherente con la columna «Tipo» de la tabla); alternativa `label="Formato"`.
- **O-4 — Etiqueta de la acción de vista previa.** Recomendación: icono
  `VisibilityOutlinedIcon` verde, tooltip «Vista previa» y `aria-label` «Ver vista previa de
  <archivo>» (coherente con «Ver resultados»/«Ver pipeline»); alternativa «Ver documento».
- **O-5 — Botón «Descargar» dentro del modal de vista previa.** Recomendación: incluirlo en el
  pie del modal (reutiliza la descarga individual de esa fila y cierra el modal); alternativa:
  solo «Cerrar» y descargar desde la fila.

## 9. Riesgos

- **Memoria/CPU de la vista previa**: archivos de hasta 20 MiB (`config.py`); el PDF en
  `iframe` y el DOCX descomprimido pueden pesar en memoria. Mitigación: abortar al cerrar,
  revocar la object URL, limitar el texto mostrado (O-2) y liberar el blob al cerrar.
- **PDF en iframe en móvil**: algunos navegadores/OS no renderizan PDF embebido; el modal
  debe mantener «Descargar» disponible y no romperse si el iframe queda vacío.
- **DOCX parcial**: la extracción de párrafos no muestra tablas, imágenes, estilos,
  encabezados ni numeración automática (igual que `docx_extractor.py:1-7`); decirlo en la
  nota del modal para no prometer fidelidad. Un DOCX inválido debe caer en el mensaje de error.
- **Codificación de TXT**: asumir UTF-8 con reemplazo de caracteres inválidos; no bloquear la UI
  si el texto es binario o enorme (tope O-2).
- **Regresión de selección**: al mover las acciones a las filas, conservar la limpieza de
  selección tras borrar y el borrado en lote mixto/409 ya probado en d-12; la selección puede
  incluir filas ocultas por el filtro (igual que en las otras tablas), y el tooltip/aria-label
  de lote debe reflejar N.
- **Estado de descarga**: no romper la guarda de doble clic (`busy`) ni el estado del diálogo
  de descarga múltiple (`isDownloading`); limpiar `activeIds` también si la descarga falla o
  se aborta. Si se desmonta la vista, el hook ya aborta (`useDocumentDownload.ts:34`).
- **Sin runner de frontend**: la evidencia es lint + build + checklist manual; anotar en §13
  qué se verificó en navegador y qué solo por código.
- **Filtro en cliente**: solo cubre los primeros 100 documentos ya cargados; el aviso de
  `>100` sigue siendo la única advertencia (no cambia el contrato de `GET /documents`).

## 10. Criterios de cierre

Leyenda: [x] verificado con la evidencia de §13.

- [x] Filtros arriba (búsqueda + Tipo + Limpiar filtros) en card propia; buscador fuera de la
      tarjeta de la tabla; filtro por tipo combinado con nombre (AND), página a 0 y vacío de
      filtros con «Limpiar filtros».
- [x] Contador «N documentos»/«X de N» eliminado; la paginación es el único conteo; aviso de
      `>100` conservado.
- [x] Acciones de fila con `actionTargets`: sin «Descargar (N)»/«Eliminar (N)»; lote desde la
      fila marcada, fila sola si no está marcada; tooltips/aria-labels de lote; «Ver»
      single-only deshabilitado con 2+ seleccionadas.
- [x] Descarga individual: solo la fila activa muestra spinner; demás iconos deshabilitados en
      gris durante la descarga (D-7); guarda de doble clic y estado del diálogo de lote intactos.
- [x] Vista previa TXT/PDF/DOCX (o error claro en DOCX inválido) con modal, estados
      carga/error/reintentar, 404/502, aborto y limpieza de object URL, sin dependencias nuevas.
- [x] `npm run lint` y `npm run build` verdes; checklist manual §7 ejecutado y anotado en §13.
- [x] Diff acotado a §6; «No se toca» intacto (`git show --stat`).
- [x] Cabecera a 🟡 y §13 lleno por quien implementa, con rama/commits entregados para
      revisión (commit y push antes de devolver si trabaja en otra máquina).
- [x] Revisión visual del responsable: vista «Documentos» probada en local y conforme
      (2026-12-24, chat); cierre en §13.

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Vista actual de Documentos (tabla) | `frontend/src/features/documents/components/DocumentsTableCard.tsx:150-153,159-170,190-251,253-258,315-325,374-390,398-410` |
| Página Documentos (estado y flujos) | `frontend/src/features/documents/pages/DocumentsPage.tsx:64-98,103-173,186-228` |
| Hook de descarga | `frontend/src/features/documents/hooks/useDocumentDownload.ts:29-81` |
| Servicio y errores | `frontend/src/features/documents/services/documentsService.ts:34-59`; `frontend/src/features/documents/utils/messages.ts:5-15` |
| Tipos/constantes | `frontend/src/features/documents/types.ts:1-19`; `frontend/src/features/documents/constants.ts:6-13` |
| ZIP / `fflate` | `frontend/src/features/documents/utils/documentsZip.ts:36-46`; `frontend/package.json:18` |
| Endpoint de descarga | `backend/ai_service/api/routes/documents.py:73-100`; `backend/docs/openapi.yaml:260-313` |
| Extractores de texto (referencia, no se tocan) | `backend/ai_service/clients/extractor.py:14-23`; `backend/ai_service/clients/docx_extractor.py:1-7,23-29`; `backend/ai_service/main.py:263-288` |
| Patrón de filtros arriba | `frontend/src/features/history/pages/HistoryPage.tsx:139-169`; `frontend/src/features/history/components/ExecutionFiltersCard.tsx:31-107`; `frontend/src/features/generation/pages/GenerationsPage.tsx:177-255` |
| Selección y acciones por fila | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:225-245,484-560`; `frontend/src/features/history/utils/selection.ts:21-26`; `frontend/src/features/generation/components/GenerationListCard.tsx:84,194-197,247-294,337-346` |
| Diálogos y marco modal | `frontend/src/features/generation/components/StageDetailDialog.tsx:695-727`; `frontend/src/shared/components/dialogStyles.ts:1-7`; `frontend/src/features/documents/components/ConfirmDeleteDocumentDialog.tsx:51-62` |
| Búsqueda normalizada | `frontend/src/shared/utils/textSearch.ts:5-11` |
| Carga de la lista (limit=100) | `frontend/src/features/documents/hooks/useDocuments.ts:26-36`; `frontend/src/features/documents/constants.ts:3-4` |
| Issues relacionados | GitHub #23 (CLOSED), #46 (OPEN) |

## 12. Pendientes para la serie (siguiente número libre; NO en este issue)

- d-12-v2 no consume ningún `d-0X` nuevo; los pendientes de la serie quedan para el siguiente
  número libre.
- Render fiel de DOCX (tablas, imágenes, estilos) o extracción PDF con texto buscable: solo si
  el responsable lo pide; evaluar librería/backend y costo.
- Búsqueda/filtro/paginación en servidor (`q`, `type`, `limit/offset`) si el volumen supera los
  100 documentos cargados; cambio de contrato y tests de backend aparte.
- `generations_count` en `Document` para bloquear el borrado antes de intentarlo (D-3 de d-12
  lo dejó fuera) si se pide.
- Auth/usuarios/JWT/ownership y RLS: pospuesto (D-6 de d-12).

## 13. Estado de implementación

**Fecha:** 2026-12-15 · **Rama:** `issue_d-12-v2` (desde `issue_d-12`, `1ffeec5`) ·
**Commits:** `ada0389` filtros arriba, acciones de fila y descarga por fila · `c4c99da` vista
previa (TXT/PDF/DOCX). Sin commit de backend; cada commit compila por sí solo (lint y build
verdes después de cada uno).

**Decisiones §8 (todas con la recomendación):** O-1 vista previa solo en frontend con
`GET /documents/{id}/download` (TXT como texto, PDF en `<iframe>`, DOCX con texto de
`word/document.xml` vía `fflate` con import dinámico). O-2 tope de 200 000 caracteres en TXT y
DOCX con el aviso «Vista previa truncada a los primeros 200.000 caracteres; descarga el archivo
para verlo completo.». O-3 `label="Tipo"` con Todos/PDF/DOCX/TXT (el orden de
`FILE_TYPE_LABEL`). O-4 `VisibilityOutlinedIcon` verde, tooltip «Vista previa» y `aria-label`
«Ver vista previa de <archivo>». O-5 «Descargar» en el pie del modal (reutiliza la descarga
individual y cierra el modal).

### Contraste de §2 con el árbol vivo (`1ffeec5`)

Coincide con lo descrito: buscador, contador y botones de lote dentro de `DocumentsTableCard`,
acciones de fila siempre sobre `[document]`, `disabled={isDownloading}` global en todas las
filas, filtro solo por nombre en `DocumentsPage`, `isDownloading` único en
`useDocumentDownload` con la guarda `busy`, y `downloadDocument` reutilizable. Sin
discrepancias que consultar.

### Archivos tocados

| Archivo | Commit | Cambio |
|---|---|---|
| `components/DocumentFiltersCard.tsx` (nueva) | `ada0389` | Card con búsqueda (lupa + limpiar), select «Tipo» y «Limpiar filtros» deshabilitado sin filtros; `role="search"`, sin contador. |
| `components/DocumentsTableCard.tsx` | ambos | Fuera buscador, contador y «Descargar (N)»/«Eliminar (N)»; `hasActiveFilters`/`onClearFilters` y vacío «No se encontraron documentos con los filtros aplicados.»; `getActionTargets` por fila con tooltips/aria-labels de lote; `role="group"` por fila; spinner solo en la fila de `downloadingIds`; acción «Ver» con `disabledReason` (`c4c99da`). |
| `pages/DocumentsPage.tsx` | ambos | `filters` (nombre AND tipo), `changeFilters`/`clearFilters` con página 0, card de filtros arriba (`Box` flex column gap 3); `downloadingIds`; estado `previewDocument`/`previewOpen` y `DocumentPreviewDialog` (`c4c99da`). |
| `hooks/useDocumentDownload.ts` | `ada0389` | `activeIds` (ids de la descarga en curso), limpiados en el `finally`; se conservan `isDownloading` (diálogo ZIP) y la guarda `busy`. |
| `utils/selection.ts` (nueva) | `ada0389` | `getActionTargets` e `isMultiSelection` locales (sin importar de `features/history`). |
| `types.ts` · `constants.ts` | ambos | `DocumentTypeFilter`, `DocumentFilters`; `DEFAULT_DOCUMENT_FILTERS`, `FILE_TYPE_FILTER_OPTIONS`, `PREVIEW_TEXT_LIMIT` (`c4c99da`). |
| `components/DocumentPreviewDialog.tsx` (nueva) | `c4c99da` | Modal `md`/`fullWidth`/`scroll="paper"`, alto `{ xs: "88dvh", sm: 640 }`, título con icono, nombre (tooltip) y `TIPO · tamaño · fecha`; carga, error con «Reintentar», cuerpo según tipo; pie Cerrar/Descargar. |
| `hooks/useDocumentPreview.ts` (nueva) | `c4c99da` | Carga con `AbortController`, aborto al cerrar/cambiar de documento, `URL.revokeObjectURL` en el cleanup, `onGone` ante 404, `retry` y `reset` (al terminar la animación de cierre). |
| `utils/documentPreview.ts` (nueva) | `c4c99da` | `readTextPreview` (UTF-8 con reemplazo) y `extractDocxText` (`fflate` dinámico, solo `word/document.xml`, `DOMParser`); tope O-2. |
| `utils/messages.ts` | `c4c99da` | `previewErrorMessage` (404/502/genérico) y el mensaje de DOCX ilegible. |

Todas bajo `frontend/src/features/documents/`. «No se toca» intacto:
`git diff --name-only issue_d-12..HEAD` sobre `backend/`, `frontend/src/shared`, `app`,
`history`, `generation`, `package*.json`, `documentsService.ts`, `documentsZip.ts`, los dos
diálogos `Confirm*` y `DocumentTypeIcon.tsx` → 0 archivos.

### Desviaciones y detalles respecto al diseño

- **API del hook de vista previa**: devuelve `{ state, retry, reset }`, con `state` =
  `loading | ready (content) | error (message, retryable)`, en lugar de `{ status, blob, error,
  retry }`. El blob no sale del hook; se entrega ya procesado (texto o URL del PDF), así la
  revocación queda en un solo sitio.
- **Cada apertura es una carga nueva**: reabrir el mismo documento vuelve a pedirlo (la URL
  anterior ya se revocó al cerrar); no se cachean blobs entre aperturas ni filas.
- **PDF**: el blob se reenvuelve como `application/pdf` antes de crear la URL, para que el
  `iframe` use siempre el visor de PDF y nunca interprete otro contenido.
- **DOCX**: solo los párrafos hijos directos de `w:body`, el mismo alcance que
  `docx.Document().paragraphs` del extractor de backend; el texto de las tablas no aparece
  (coherente con la nota del modal). `w:tab` → tabulación y `w:br`/`w:cr` → salto de línea.
- **DOCX ilegible**: muestra el mensaje de §5.5 sin «Reintentar» (reintentar traería el mismo
  archivo); «Reintentar» sale solo cuando falla la petición (404/502/red).
- **Vacíos de contenido** (no pedidos): «El archivo está vacío.» (TXT) y «El documento no
  tiene texto en sus párrafos.» (DOCX).
- **«Descargar» del pie**: se deshabilita mientras ese documento se descarga.
- **Sin spinner en «Ver»**: la carga se ve dentro del modal (§5.4 lo dejaba como opcional).
- **Descarga en curso y otra fila**: tras la revisión se aplicó D-7: los demás botones Descargar
  quedan deshabilitados (grises) con tooltip «Hay una descarga en curso» mientras
  `downloadingIds.length > 0`; la guarda `busy` del hook se conserva como última red ante el
  doble clic. Ver «Revisión del agente y ajuste posterior».
- **«Ver» con selección oculta por el filtro**: cuenta toda la selección (`selected.length >= 2`),
  igual que Resultados/Historial.
- El aviso `> 100` se dejó tal cual («La búsqueda solo cubre los mostrados.»), como pedía §5.1.

### Frontend — `npm run lint` (sobre `c4c99da`)

```
> generatecases@0.0.0 lint
> eslint .
```

(exit 0, sin avisos ni errores).

### Frontend — `npm run build` (sobre `c4c99da`)

```
> generatecases@0.0.0 build
> tsc -b && vite build

vite v8.3.4 building client environment for production...
transforming...
✓ 834 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.81 kB │ gzip:   0.38 kB
dist/assets/traceability-2lQ3D9LQ.css          17.41 kB │ gzip:   3.67 kB
dist/assets/textSearch-DH7MpOtE.js              0.21 kB │ gzip:   0.18 kB
dist/assets/HistoryRoute-C8QDcZQF.js            0.23 kB │ gzip:   0.19 kB
dist/assets/ExecutionDetailRoute-DnhKZaT_.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-CaIG8114.js          0.32 kB │ gzip:   0.23 kB
dist/assets/saveBlob-Ch_XW-tm.js                0.34 kB │ gzip:   0.26 kB
dist/assets/rolldown-runtime-WkwZ5CU-.js        0.59 kB │ gzip:   0.36 kB
dist/assets/statusConfig-DaxwMeqJ.js            0.71 kB │ gzip:   0.31 kB
dist/assets/useAsyncData-CljwpTTY.js            3.87 kB │ gzip:   1.75 kB
dist/assets/stageProgress-DjZQ1x01.js           8.70 kB │ gzip:   3.63 kB
dist/assets/browser-DJEEF3iU.js                13.20 kB │ gzip:   6.47 kB
dist/assets/GenerationsRoute-C2Sd1EUg.js       14.52 kB │ gzip:   5.38 kB
dist/assets/history-B9tu1XYK.js                21.33 kB │ gzip:   7.24 kB
dist/assets/DocumentsRoute--yArYnQc.js         24.66 kB │ gzip:   8.38 kB
dist/assets/index-lff5udMC.js                  25.78 kB │ gzip:   9.22 kB
dist/assets/generation-DM0nTKVV.js             31.49 kB │ gzip:   9.86 kB
dist/assets/vendor-react-BHoNP8NK.js          312.54 kB │ gzip:  98.70 kB
dist/assets/vendor-mui-BmgHtcmJ.js            369.33 kB │ gzip: 113.76 kB
dist/assets/traceability-DmWeUp_i.js          483.69 kB │ gzip: 153.50 kB

✓ built in 1.76s
```

830 → 834 módulos (las 4 piezas nuevas que entran al grafo). La vista sigue en su chunk lazy
`DocumentsRoute-*.js` (17.30 → 24.66 kB). `fflate` sigue fuera de ese chunk (`browser-*.js`,
9.29 → 13.20 kB por `unzipSync`/`strFromU8`, cargado solo al exportar el ZIP o al previsualizar
un DOCX). Con solo `ada0389`: 831 módulos y `DocumentsRoute` de 18.32 kB, también verde.

### Checklist manual §7 (2026-12-15)

Ejecutado en **Chrome headless** (CDP) contra el `dist` de `c4c99da` servido junto a un mock de
`/api/v1/documents` en el mismo origen. El mock tenía 9 documentos: TXT UTF-8 con tildes, PDF
mínimo válido, DOCX con párrafos/tab/salto y una tabla, DOCX corrupto, DOCX sin
`word/document.xml`, TXT de 250 000 caracteres, TXT con respuesta lenta (2,5 s), PDF con 404 y
TXT con 502; las peticiones se contaron en el mock. Resultado: **38/38 OK**, sin excepciones ni
`console.error`.

1. ✅ Card de filtros antes de la tabla; la tarjeta de la tabla no contiene campo de texto;
   «Tipo» ofrece Todos/PDF/DOCX/TXT; «Limpiar filtros» deshabilitado sin filtros y habilitado con
   tipo ≠ Todos.
2. ✅ PDF → `1–2 de 2` solo PDF; DOCX → `1–3 de 3`; «hist» + DOCX → `1–1 de 1`; «zzz» → «No se
   encontraron documentos con los filtros aplicados.» + «Limpiar filtros», que restaura `1–5 de
   9`, búsqueda vacía y Tipo «Todos»; en la página 2 (`6–9 de 9`), cambiar a TXT → `1–4 de 4`.
3. ✅ Ningún «N documentos»/«X de N» fuera de la paginación. El aviso `> 100` no se probó en este
   mock (total = cargados); el código del aviso no cambió.
4. ✅ Con 2 marcadas: solo «2 seleccionados» + «Limpiar selección», 0 botones «Descargar (N)» /
   «Eliminar (N)»; fila marcada → «Descargar los 2 documentos seleccionados» / «Eliminar los 2
   documentos seleccionados», y sus diálogos listan los 2 (ZIP y eliminar); fila no marcada →
   «Descargar historias.docx» / «Eliminar historias.docx», y el diálogo solo la nombra a ella. El
   borrado mixto/409 no se confirmó en este humo (el flujo de `confirmDelete` y el diálogo no
   cambiaron desde d-12).
5. ✅ «Ver» primero y verde; deshabilitado con 2 marcadas, con tooltip «Disponible solo con un
   documento a la vez». TXT: `<pre>` monoespaciado con el texto exacto (tildes, ñ, tab). Título
   con «Vista previa», nombre y `TXT · 1 KB · fecha`. Escape cierra. DOCX: los 3 párrafos con tab
   y salto, sin el texto de la tabla, con la nota. DOCX corrupto y DOCX sin `document.xml`:
   mensaje de §5.5, sin romper. PDF: `iframe` con URL `blob:` de tipo `application/pdf` y más de
   300 px de alto; tras cerrar, `fetch` de esa URL falla (revocada); reabrir crea otra URL. TXT de
   250 000 caracteres: muestra 200 000 con el aviso y sin la cola. 404: «El documento
   «borrado.pdf» ya no existe.» + «Reintentar» y la lista se vuelve a pedir; «Reintentar» hace
   una petición nueva. 502: «El archivo «caido.txt» no está disponible en el almacenamiento.».
   «Descargar» del pie: 1 petición más y el modal se cierra; «Cerrar» no descarga.
6. ✅ Al descargar `lento.txt` con doble clic: solo esa fila tiene spinner y está deshabilitada
   (`aria-label` «Descargando lento.txt»), las demás no cambian; el mock contó **1** petición.
   Pulsar otra fila durante la descarga no generó petición (guarda `busy`). Al terminar vuelve el
   icono y aparece «Descarga iniciada: lento.txt». (Con el ajuste D-7, las demás filas quedan
   deshabilitadas en gris durante la descarga; ver «Revisión del agente y ajuste posterior».)
7. ✅ (parcial) ZIP de 2 desde el diálogo: se guarda `documentos_2_<fecha>.zip`, el diálogo se
   cierra y solo las filas destino pueden mostrar estado. No se repitieron en este humo los
   nombres duplicados, el fallo parcial O-3, el borrado 204/404/409 ni la topbar (sin cambios en
   `documentsZip.ts`, los diálogos ni `app/`).
8. ✅ Diff acotado a §6 (ver «Archivos tocados»).
9. ✅ Lint y build arriba.

### Revisión del agente y ajuste posterior (2026-12-15)

Revisión de código y prueba offline con mock (dist real de la rama `issue_d-12-v2`, mismo origen,
Chrome headless): sin bloqueantes en §7; único ajuste pedido por el responsable: deshabilitar en
gris los demás botones Descargar mientras hay una descarga en curso (D-7). Implementado en
`DocumentsTableCard.tsx` (`downloadInProgress = downloadingIds.length > 0` +
`disabledReason` «Hay una descarga en curso»). `npm run lint` y `npm run build` verdes
(834 módulos; `DocumentsRoute-BU2tkCHu.js` 24.73 kB, `index-Cjh2xEnX.js` 25.78 kB). Verificado
con el mock: con `lento.txt` en curso todas las filas quedan deshabilitadas (color
`rgba(0, 0, 0, 0.26)`), la activa con spinner («Descargando lento.txt») y las demás con tooltip
«Hay una descarga en curso»; el clic en una deshabilitada no genera petición; al terminar
vuelven a `rgb(52, 89, 184)` y habilitadas; en lote ZIP solo los destinos muestran spinner y el
resto queda en gris. En la revisión offline también se verificaron borrado mixto 204/409 y ZIP
con fallo parcial. Cambios sin commit: quedan en el árbol de `issue_d-12-v2` para la prueba
local del responsable.

### Revisión y cierre (2026-12-24)

El responsable probó la vista «Documentos» en local y confirmó en chat que funciona como se
espera (2026-12-24). La implementación ya estaba en `main` (PR #99, merge `69fe1bd`); el ajuste
D-7 y el arreglo del icono de descarga viajaron en el mismo PR (commit `6d874e9`). Este cierre
es documental: cabecera a ✅ y §10 marcado, sin cambios de código. Límites declarados que no
bloquean: no se recorrió con teclado/lector de pantalla ni en móvil (PDF embebido); los
pendientes de la serie siguen en §12.
