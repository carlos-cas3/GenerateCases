# Issue d-18 — Nueva generación: vista previa local del documento antes de subirlo

> **Estado:** ✅ cerrado (2026-12-23): revisión conforme y prueba manual del responsable en
> local sobre la rama. Evidencia en §13.
> **Rama:** este .md vive en `main` (redactado en la PR #157); la implementación vive en
> `issue_d-18`, empujada a `origin/issue_d-18` (base `main` `6c130b4`, PR #165). Al mergear,
> main recibe código, tests y este .md cerrado.
> **Numeración:** d-18. **NO consume** d-15, d-16 ni d-17 (redactados en esta misma tanda); d-19
> y d-20 ya están en `main`; el siguiente libre es d-21. Comprobado el 2026-12-23 en todas las
> ramas remotas (`git ls-tree --name-only origin/<rama> frontend/docs/issues/`) y en GitHub
> (`gh issue list -R carlos-cas3/GenerateCases --state all`): d-18 está en `main` (este .md) y
> su implementación en `issue_d-18` (PR #165).
> Relacionado en GitHub: **#108** (OPEN, «Agregar vista previa al momento de subir el documento
> al cargar el archivo»), sin cuerpo; este issue lo concreta.
> **Prioridad:** media · **Depende de:** nada funcional (reutiliza la extracción de texto y las
> reglas de vista previa que ya usa Documentos, sin red) · **Tipo:** frontend (botón + diálogo
> de vista previa local + tests); sin backend, sin contrato, sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar y reverificada contra `main`
> `8810ebc` el 2026-12-23 (d-19 y d-20 ya integrados). Quien implementa contrasta §2 con el árbol
> vivo antes de tocar; si algo no coincide (p. ej. cambia `DocumentUploadCard` o el diálogo de
> Documentos), lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisión del responsable fijada (2026-12-23):** **D-1** la vista previa local se ve igual
> que la vista previa de la acción «Ver vista previa» de la tabla de Documentos
> (`DocumentPreviewDialog`): mismo modal, cabecera, cuerpo y estilos, compartiendo `PreviewBody`
> en vez de duplicarlo; solo cambian la cabecera (sin fecha de subida) y el pie (solo «Cerrar»).

> **Refresco 2026-12-23:** d-19 y d-20 ya están en `main`; ninguna cita de este issue
> apunta a archivos que tocaron (verificado con `verify_refs.py` y `verify_refs_basenames.py`),
> por lo que §2/§5 no cambian; solo se actualizó la cabecera (base, numeración y rama).

## 1. Qué hay que hacer (resumen ejecutivo)

En la tarjeta de **Nueva generación** (`/`), cuando el usuario ya eligió un archivo y antes de
pulsar «Generar casos de prueba», ofrecer una **vista previa local** del contenido del archivo:
un botón «Vista previa» en la caja del archivo seleccionado abre un diálogo modal con el mismo
diseño que la vista previa que ya abre la acción «Ver vista previa» de la tabla de **Documentos**
(`DocumentPreviewDialog`: mismo modal, cabecera, cuerpo y estilos; §5.1, D-1) y las mismas
reglas de contenido:

- **TXT**: texto plano leído en el navegador (hasta 200 000 caracteres, con aviso de truncado).
- **PDF**: visor nativo en un `iframe` alimentado con una URL de objeto del `File` local.
- **DOCX**: texto de los párrafos extraído en el navegador (sin formato, tablas ni imágenes),
  descomprimiendo solo `word/document.xml` con `fflate` (import dinámico, ya usado por
  Documentos).

Todo ocurre **en cliente**: no se sube nada, no hay petición de red y no se toca el backend.
El diálogo solo tiene «Cerrar» (no hay botón de descarga: el archivo ya está en el equipo del
usuario). Si la vista previa falla (p. ej. DOCX corrupto), el error se muestra dentro del
diálogo y **no bloquea** el botón «Generar casos de prueba»: la validación del archivo ya
ocurrió al seleccionarlo.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `8810ebc` el 2026-12-23 (d-19 y d-20 no tocan los archivos citados).

### 2.1 La subida en Nueva generación

- `GenerationPage` guarda el archivo elegido en `file` (`:25`), lo pasa a `DocumentUploadCard`
  (`:103-110`) y al pulsar «Generar casos de prueba» llama a
  `generation.start({ file, semanticGrouping })` (`:51-55`).
- `DocumentUploadCard` (`generation/components/DocumentUploadCard.tsx`) es controlado: recibe
  `file`/`onFileChange` (`:28-56`); valida extensión (pdf/docx/txt), tamaño > 0 y máximo 20 MB
  en `validateFile` (`:61-68`); al aceptar llama `onFileChange(candidate)` (`:125-130`); al
  eliminar llama `onFileChange(null)` (`:150-153`). Cuando hay archivo, pinta una caja con
  icono, nombre, «EXT · tamaño» y dos `IconButton`: «Reemplazar archivo» y «Eliminar archivo»
  (`:186-219`). **No hay ningún botón de vista previa.**
- Al enviar, `useStartGeneration` sube con `generationService.uploadDocument(file, signal)`
  (`useStartGeneration.ts:120-123`) y luego crea la generación; nada de esto debe cambiar.

### 2.2 La vista previa que ya existe en Documentos (reutilizable en su lógica)

- `DocumentPreviewDialog` (`documents/components/DocumentPreviewDialog.tsx:22-199`) es el modal
  de vista previa de un documento **ya subido**: recibe `DocumentRecord` y usa
  `useDocumentPreview(document, open, onDocumentGone)` (`:136`); pinta cabecera con
  `DocumentTypeIcon`, tipo, tamaño y fecha (`:156-176`), cuerpo con `PreviewBody` (`:37-125`) y
  pie con «Cerrar» y «Descargar» (`:180-195`).
- `useDocumentPreview` (`documents/hooks/useDocumentPreview.ts:8-26,58-98`) está acoplado a la
  API: descarga el blob con `documentsService.downloadDocument(id)` y crea/revoca la URL del
  PDF; para TXT/DOCX llama a `readTextPreview(blob)` / `extractDocxText(blob)` (`:84`). Maneja
  `AbortError`, 404 (`onGone`) y estados `loading | ready | error` (`:8-18`).
- La **extracción es pura sobre `Blob`** y sirve tal cual para un `File` local:
  - `readTextPreview(blob)` (`documents/utils/documentPreview.ts:26-29`) usa `blob.text()` y
    trunca a `PREVIEW_TEXT_LIMIT = 200_000` (`documents/constants.ts:27`).
  - `extractDocxText(blob)` (`documentPreview.ts:46-60`) descomprime
    `word/document.xml` con `fflate` (import dinámico), parsea con `DOMParser` y devuelve el
    texto de los párrafos; lanza `DocxPreviewError` (`:10-15`) si el ZIP/XML no es válido.
  - `PreviewBody` (`DocumentPreviewDialog.tsx:37-125`) decide: `iframe` para PDF (`:72-84`,
    `title="Vista previa de <filename>"`), `<pre>` para texto (`:88-123`,
    `aria-label="Contenido de <filename>"`), aviso de extracción (`:86-90`), aviso de truncado
    (`:91-94`, constante `TRUNCATED_NOTICE` en `:35`) y estados vacío/cargando/error.
  - Mensajes: `DOCX_PREVIEW_UNREADABLE` en `documents/utils/messages.ts:43` (dice «Descárgalo
    para verlo», pensado para Documentos; para el flujo local conviene un texto adaptado, §5).
- `DocumentPreviewDialog` y `useDocumentPreview` no se pueden usar tal cual para un `File`
  local: esperan un `DocumentRecord` con `id` y hacen red. Pero sus piezas puras y su
  presentación sí se reutilizan (§5).

### 2.3 Restricciones del repo que la implementación debe respetar

- **Tests y cobertura:** vitest con umbrales globales 95/90/95/95
  (`frontend/vitest.config.ts:10-29`); CI `Frontend CI/CD` corre `lint`, `build`,
  `perf:check` y `test:coverage` (`.github/workflows/frontend-ci.yml:52-65`). El extractor de
  DOCX/TXT ya tiene tests (`documents/utils/documentPreview.test.ts:1-72`).
- **Presupuesto de rendimiento:** 250 kB gzip inicial / 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-34`); `fflate` se carga con import dinámico al abrir
  la vista previa (`documentPreview.ts:47`), no en el chunk de la vista. No añadir librerías
  de render de DOCX/PDF.
- **ESLint:** `react-refresh/only-export-components` (`frontend/eslint.config.js:11-20`):
  lógica pura en `.ts`, componentes en `.tsx`.
- **Idioma:** textos visibles, `aria-label` y mensajes en español, como el resto; teclado
  operativo (botón accesible, diálogo MUI con Escape/backdrop/Cerrar).

## 3. Objetivos medibles

1. Con un archivo válido seleccionado en `DocumentUploadCard`, hay un control «Vista previa»
   visible y accesible (botón con Tooltip/`aria-label` «Ver vista previa de <nombre>»); con
   `locked` (subiendo/creando/deshabilitado) queda deshabilitado; sin archivo no aparece.
2. Al pulsarlo se abre un diálogo modal con título «Vista previa», nombre del archivo, tipo y
   tamaño, y el contenido local:
   - TXT: texto (con aviso de vista previa de texto y truncado a 200 000 caracteres);
   - PDF: `iframe` con `title="Vista previa de <nombre>"` y URL de objeto del archivo,
     revocada al cerrar/cambiar/desmontar;
   - DOCX: texto extraído de párrafos con la nota «sin formato, tablas ni imágenes»;
   - errores (DOCX ilegible, etc.): mensaje dentro del diálogo, sin prometer descarga y sin
     deshabilitar «Generar casos de prueba».
3. Abrir la vista previa **no hace ninguna petición de red** ni sube el archivo (test con
   `fetch`/servicios mockeados que verifica que no se llaman).
4. El diálogo se cierra con «Cerrar», Escape y clic fuera; si se quita o reemplaza el archivo
   con el diálogo abierto, se cierra sin errores; no quedan object URLs sin revocar.
5. Tests nuevos de hook/diálogo/botón y `npm run lint`, `npm run build`, `npm run test`,
   `npm run test:coverage` y `npm run perf:check` en verde.

## 4. Alcance

**Dentro**

- Botón «Vista previa» en la caja del archivo seleccionado de `DocumentUploadCard` y estado
  local de apertura/cierre del diálogo.
- Nuevo hook de vista previa local sobre `File` (TXT/PDF/DOCX, estados, limpieza de URL).
- Nuevo diálogo de vista previa local con el mismo diseño que `DocumentPreviewDialog` (D-1):
  reutiliza su cuerpo de presentación (`PreviewBody`, extraído y compartido); cabecera con
  nombre/tipo/tamaño (sin fecha de subida); pie solo «Cerrar».
- Textos de error/adaptación del aviso de truncado para el flujo local si aplica.
- Tests: hook local, diálogo, botón en la tarjeta, extracción (ya existe, ampliar si se toca).

**Fuera**

- Backend, `openapi.yaml`, `schema.yaml`/`schema.sql`, endpoints de vista previa.
- Vista previa de documentos ya subidos en Documentos (ya existe, d-12-v2): no se cambia su
  comportamiento, salvo el refactor interno necesario para compartir `PreviewBody`.
- Subir el archivo antes de tiempo, validación en servidor, edición del documento, miniaturas
  o render con formato del DOCX/PDF (se mantiene el extractor actual).
- Vista previa en otras vistas o para la lista de recientes; d-14 (atajos), d-15 (lotes),
  d-16 (duración) y d-17 (nombres duplicados).
- Auto-abrir la vista previa al seleccionar el archivo (recomendación O-1: mediante botón).

## 5. Diseño

### 5.1 Piezas nuevas y reutilización

- **Tipos de estado de vista previa** (`PreviewState`/`PreviewContent`) hoy viven en
  `documents/hooks/useDocumentPreview.ts:8-18`; para compartirlos sin acoplar al hook de red,
  moverlos a un módulo propio de la feature `documents` (p. ej.
  `documents/utils/previewTypes.ts` o `documents/types.ts`) y reexportarlos desde donde haga
  falta; `useDocumentPreview` y el nuevo hook los importan.
- **`PreviewBody` compartido (D-1)**: extraer la función interna de
  `DocumentPreviewDialog.tsx:37-125` a `documents/components/PreviewBody.tsx` (**NUEVO**), con
  props `state`, `filename`, `onRetry?` (Documentos lo usa; el flujo local no ofrece reintento,
  O-4) y `truncatedNotice?` (Documentos conserva su texto; el flujo local usa el aviso adaptado,
  §5.3). `DocumentPreviewDialog` y el nuevo `LocalFilePreviewDialog` lo consumen; es la vía
  fijada para que ambos modales se vean y comporten igual. No exportar desde el índice de la
  feature si solo lo usan componentes internos.
- **`useLocalFilePreview(file: File | null, open: boolean)`** (nuevo, en
  `documents/hooks/useLocalFilePreview.ts` o `generation/hooks/`; recomendado en `documents`
  junto a las utilidades de preview):
  - Estado inicial `loading`; cuando `open && file`:
    - tipo por extensión del nombre (`getExtension`/`file.name.split('.').pop()`), igual que
      la validación de `DocumentUploadCard.tsx:57-68` (solo txt/pdf/docx llegan aquí);
    - TXT: `readTextPreview(file)`; DOCX: `extractDocxText(file)` (ambos aceptan `Blob`; un
      `File` es un `Blob`); errores: `DocxPreviewError` → mensaje local (p. ej. «No se pudo
      leer la vista previa de este DOCX. Puedes generarlo igualmente.»), otros → mensaje
      genérico;
    - PDF: `const url = URL.createObjectURL(new Blob([file], { type: "application/pdf" }))`
      (forzar el tipo para que el visor del navegador trate siempre PDF, como hace
      `useDocumentPreview.ts:72-77`); guardar para revocar.
  - Guardas de cancelación/limpieza: un flag `cancelled` en el efecto evita `setState` tras
    cerrar/cambiar de archivo; el cleanup revoca la URL del PDF; una nueva apertura o un
    archivo distinto recoloca el estado en `loading` y vuelve a extraer.
  - No usa red ni `AbortController` de fetch; no hay `onGone`.
- **`LocalFilePreviewDialog`** (nuevo, `documents/components/LocalFilePreviewDialog.tsx`):
  props `{ open: boolean; file: File | null; onClose: () => void }`; si `!open || !file` no
  pinta diálogo. Mismo layout y estilos que `DocumentPreviewDialog.tsx:139-199` (D-1): mismo
  `Dialog` (`fullWidth`, `maxWidth="md"`, `scroll="paper"`, `DIALOG_PAPER_SX`/`DIALOG_BACKDROP_SX`
  de `shared/components/dialogStyles`), misma cabecera con `DocumentTypeIcon` y `Tooltip` del
  nombre, mismo `DialogContent` con `PreviewBody`; solo cambian la cabecera (sin fecha de
  subida) y el pie (solo «Cerrar»):
  - `Dialog` `fullWidth` `maxWidth="md"` `scroll="paper"` `aria-labelledby`;
  - cabecera: overline «Vista previa», nombre del archivo (truncado con Tooltip), y
    `TIPOS · tamaño` (p. ej. «PDF · 1.2 MB»); no hay fecha de subida porque aún no existe;
  - `DialogContent` con `PreviewBody` y el estado del hook local;
  - `DialogActions` con un único botón «Cerrar» (sin «Descargar»).
  - Importes de iconos por ruta (no por barril) para no engordar el chunk.

### 5.2 Disparador en `DocumentUploadCard`

- En la caja del archivo (`DocumentUploadCard.tsx:186-219`), antes de «Reemplazar» y
  «Eliminar», añadir un `IconButton` con `VisibilityOutlinedIcon`, `aria-label={`Ver vista
  previa de ${file.name}`}`, Tooltip «Vista previa», `disabled={locked}`, `onClick` que abre
  el diálogo. Mantener el orden y los tamaños de los iconos existentes; en móvil (390 px) el
  nombre cede espacio con `noWrap` como hoy.
- Estado `previewOpen` dentro de `DocumentUploadCard` (autocontenido; alternativa O-2:
  elevarlo a `GenerationPage`). `useEffect` que lo cierra cuando `file` pasa a `null` o cambia
  de archivo; `handleRemove` lo cierra; si se empieza a enviar (`locked`), no se puede abrir
  (el botón queda deshabilitado; si ya estaba abierto, el usuario lo cierra o se cierra al
  iniciar si se decide).
- El diálogo se monta una vez en la tarjeta con `file={file}` y `open={previewOpen}`.
- Accesibilidad: el botón es enfocable por teclado; al cerrar MUI devuelve el foco al
  disparador; el diálogo atrapa foco y Escape/backdrop llaman a `onClose`.

### 5.3 Textos y estados

- Título del diálogo: «Vista previa»; aria `aria-labelledby`; nombre completo en `title` del
  `Tooltip`.
- Cargando: «Cargando vista previa…» con `aria-busy` (reutilizar el estado de `PreviewBody`).
- DOCX: nota «Vista previa de texto (sin formato, tablas ni imágenes).» (la misma de
  `PreviewBody`).
- Truncado: aviso de `PREVIEW_TEXT_LIMIT` parametrizado con `truncatedNotice?` de
  `PreviewBody` (D-1): Documentos conserva su texto («Vista previa truncada a los primeros
  200 000 caracteres; descarga el archivo para verlo completo.») y el flujo local usa «Vista
  previa truncada a los primeros 200 000 caracteres; el archivo completo está en tu equipo.».
- Error de DOCX local: no decir «Descárgalo»; usar mensaje propio del flujo local (p. ej. «No
  se pudo leer la vista previa de este DOCX. Puedes generar los casos igualmente.»).
- Archivo de texto vacío: el validador ya rechaza tamaño 0 (`validateFile`,
  `DocumentUploadCard.tsx:61-68`); si el contenido es solo espacios, `PreviewBody` muestra su
  estado vacío existente.

### 5.4 Nada de red

- La apertura de la vista previa no llama a `documentsService`, `documentService` ni
  `generationService`; no hay `fetch` (los tests lo verifican con mocks que fallan si se
  invocan). El archivo solo se envía al pulsar «Generar casos de prueba» por el flujo actual.

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/documents/utils/previewTypes.ts` (**NUEVO**; o en `types.ts`) | Mover `PreviewState`/`PreviewContent` desde `hooks/useDocumentPreview.ts:8-18` para compartirlos. |
| 2 | `frontend/src/features/documents/hooks/useDocumentPreview.ts` | Importar los tipos movidos; comportamiento sin cambios (`:25-98`). |
| 3 | `frontend/src/features/documents/components/PreviewBody.tsx` (**NUEVO**) | Extraer `PreviewBody` de `DocumentPreviewDialog.tsx:37-125`; props `state`, `filename`, `onRetry?`, `truncatedNotice?`; sin lógica de red. |
| 4 | `frontend/src/features/documents/components/DocumentPreviewDialog.tsx` | Usar `PreviewBody` compartido y los tipos movidos; sin cambios de UI. |
| 5 | `frontend/src/features/documents/hooks/useLocalFilePreview.ts` (**NUEVO**) | Hook local sobre `File` (§5.1): TXT/PDF/DOCX, estados, limpieza de object URL, sin red. |
| 6 | `frontend/src/features/documents/components/LocalFilePreviewDialog.tsx` (**NUEVO**) | Diálogo modal de vista previa local (§5.1): cabecera nombre/tipo/tamaño, `PreviewBody`, solo «Cerrar». |
| 7 | `frontend/src/features/documents/index.ts` | Exportar `LocalFilePreviewDialog` (y su prop type) para que `generation` lo use por el índice público. |
| 8 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | Botón «Vista previa» en la caja del archivo (`:186-219`), estado `previewOpen`, montaje del diálogo, cierre al quitar/cambiar archivo. |
| 9 | `frontend/src/features/generation/components/DocumentUploadCard.test.tsx` | Con archivo: botón visible; clic abre diálogo con contenido; deshabilitado si `locked`; quitar archivo cierra; no se llama a red/servicios al previsualizar. |
| 10 | `frontend/src/features/documents/hooks/useLocalFilePreview.test.ts` y `frontend/src/features/documents/components/LocalFilePreviewDialog.test.tsx` (**NUEVOS**) | Tests del hook (TXT/PDF/DOCX/error/cierre/revocación) y del diálogo (cabecera, cuerpo, cerrar/escape, sin descarga). |
| 11 | `frontend/src/features/documents/components/DocumentPreviewDialog.test.tsx` | Ajustar imports si los tipos/PreviewBody se mueven; los casos existentes deben seguir verdes. |
| 12 | `frontend/docs/issues/issue_d-18_vista_previa_subida_documento.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render y README raíz.
- `frontend/package.json` / `package-lock.json` (sin dependencias nuevas), `vite.config.ts`,
  `vitest.config.ts`, `eslint.config.js`.
- La lógica de subida/creación/cancelación (`useStartGeneration.ts`, `generationService.ts`,
  `documentService.ts`), `GenerationPage.tsx` (salvo O-2 si se elige), `documentsService.ts`,
  la vista Documentos y su `DocumentPreviewDialog` en comportamiento.
- La extracción TXT/DOCX (`documents/utils/documentPreview.ts`) y sus reglas de truncado: se
  reutiliza tal cual; si se toca para exportar algo, sin cambiar comportamiento.
- d-13, d-14, d-15, d-16, d-17 y la lista de recientes.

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

- `useLocalFilePreview.test.ts`:
  - cerrado (`open=false`) o `file=null` → no extrae nada y queda `loading`;
  - TXT: `file = new File(['hola'], 'a.txt', { type: 'text/plain' })` → `ready` con
    `{kind:'text', text:'hola', truncated:false, extracted:false}`; texto largo marca
    `truncated` y corta a `PREVIEW_TEXT_LIMIT`;
  - DOCX: con un DOCX mínimo generado con `fflate` (mismo patrón que
    `documents/utils/documentPreview.test.ts:4-16`) → texto extraído y `extracted: true`;
    DOCX inválido → estado `error` con el mensaje local, sin lanzar;
  - PDF: mockear `URL.createObjectURL`/`URL.revokeObjectURL` (jsdom no los implementa) →
    devuelve `{kind:'pdf', url}` con una URL; al cerrar/desmontar se llama a
    `revokeObjectURL` con esa URL; cambiar de archivo estando abierto revoca la anterior y
    vuelve a cargar la nueva;
  - no llama a `fetch` ni a servicios (no hay imports de red en el hook).
- `LocalFilePreviewDialog.test.tsx`:
  - `open=false` o `file=null` → sin `role="dialog"`;
  - abierto con TXT → «Vista previa», nombre del archivo, «TXT · <tamaño>», texto visible;
  - PDF → `iframe` con `title="Vista previa de <nombre>"` y `src` la URL del hook (mock);
  - DOCX con estado `extracted: true` → nota «Vista previa de texto (sin formato, tablas ni
    imágenes).»; estado vacío/truncado/error muestra sus avisos; no existe botón «Descargar»;
  - «Cerrar», Escape y clic en el backdrop llaman a `onClose` (usar `onClose` de MUI como en
    `DocumentPreviewDialog.test.tsx`).
- `DocumentUploadCard.test.tsx` (ampliar):
  - Sin archivo no aparece «Ver vista previa de…»; con archivo sí, y al pulsarlo se abre el
    diálogo con el nombre del archivo; cerrar vuelve a la tarjeta;
  - Con `phase="uploading"` o `disabled`, el botón está deshabilitado;
  - Pulsar «Eliminar archivo» con el diálogo abierto lo cierra;
  - Previsualizar no llama ni a `onSubmit` ni a `onFileChange`, y no hay petición de red
    (los servicios mockeados no se invocan; el hook local no los importa).
- `DocumentPreviewDialog.test.tsx`: los tests actuales (cabecera, error reintentable, PDF,
  texto, botón Descargar) siguen pasando tras mover tipos/`PreviewBody`.
- Cobertura: mantener `vitest.config.ts:22-27`; `npm run perf:check` tras el build.

### 7.2 Checklist manual (navegador)

1. En Nueva generación, elegir un TXT: aparece el botón de vista previa; al pulsarlo se abre
   el modal con el texto y el botón «Cerrar» (sin «Descargar»). Cerrar con Escape, clic fuera
   y botón.
2. Elegir un PDF de varias páginas: la vista previa muestra el visor nativo con el contenido
   correcto; al cerrar y reabrir no quedan errores ni URLs de objeto acumuladas (pestaña
   Memoria/consola limpia).
3. Elegir un DOCX: se ve el texto extraído con la nota de «sin formato, tablas ni imágenes»;
   un DOCX corrupto (renombrar un .txt a .docx si pasa la validación) muestra el error dentro
   del diálogo y «Generar casos de prueba» sigue habilitado.
4. Mientras sube/crea (`Subiendo documento…`/`Creando ejecución…`), el botón de vista previa
   queda deshabilitado y no se puede abrir; si se elimina o reemplaza el archivo con el modal
   abierto, este se cierra sin errores.
5. La apertura no dispara ninguna petición en la pestaña Red (ni `GET` ni `POST`); recién al
   pulsar «Generar casos de prueba» se hace el `POST /documents` de siempre.
6. En móvil (390 px) el botón nuevo cabe junto a Reemplazar/Eliminar y el modal no desborda;
   teclado: Tab llega al botón, Enter/Espacio abre, Escape cierra y el foco vuelve al botón.
7. La vista previa de Documentos (`/documents`) sigue funcionando exactamente igual que antes
   (refactor sin regresión); `npm run lint`, `npm run build`, `npm run test`,
   `npm run test:coverage` y `npm run perf:check` en verde; anotar el tamaño de la carga
   inicial.

### 7.3 Orden de trabajo, commits y handoff

1. El implementador parte de `origin/docs/issues-d-15-a-d-18` (donde vive este .md) o de una
   rama nueva creada desde ella; **no trabaja en `main`**.
2. Commits que compilen: (a) refactor de tipos/`PreviewBody` y hook/diálogo local con sus
   tests; (b) botón en `DocumentUploadCard` y tests; actualizar este .md en sitio (cabecera
   🟡, checklist, §13 con evidencia real) en el mismo push.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run test`,
   `npm run test:coverage`, `npm run lint`, `npm run build` y `npm run perf:check`, más el
   resultado del checklist manual §7.2.
4. El responsable revisa visualmente (TXT, PDF, DOCX y error) y cierra (✅); nadie cierra su
   propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — ¿Botón o apertura automática al elegir archivo?** Recomendado: botón «Vista
  previa» en la caja del archivo (el usuario decide cuándo verla; no interrumpe al reemplazar
  ni al arrastrar). Alternativa: abrir el diálogo automáticamente al seleccionar un archivo
  válido; más intrusivo y molesto en el flujo normal.
- **O-2 — Dónde vive el estado del diálogo.** Recomendado: dentro de `DocumentUploadCard`
  (autocontenido, no cambia la API del componente; el padre sigue controlando `file`).
  Alternativa: elevar `previewOpen` a `GenerationPage`; más props sin beneficio claro.
- **O-3 — Ubicación del hook/componente local.** Recomendado: en la feature `documents`
  (dueña de la lógica de preview) exportando solo `LocalFilePreviewDialog` por su índice para
  `generation`; alternativa: ponerlo en `generation` importando utilidades de `documents` por
  su índice. Ambas válidas; vigilar el chunk con `perf:check`.
- **O-4 — Reintento en error local.** Recomendado: no ofrecer «Reintentar» (un DOCX ilegible
  local no se arregla reintentando; el usuario puede reemplazar el archivo o generarlo
  igual); si se comparte `PreviewBody` con `onRetry` opcional, pasar `undefined`.
- **O-5 — ¿Vista previa de qué tipos?** Recomendado: los tres aceptados (TXT, PDF, DOCX) con
  las mismas reglas que Documentos; si el tiempo aprieta, no recortar DOCX (es el caso donde
  más ayuda revisar el texto antes de generar).

## 9. Riesgos

- **Duplicación/divergencia con Documentos:** copiar `PreviewBody` en vez de compartirlo haría
  que dos vistas muestren reglas distintas; mitigación: D-1 (se comparte `PreviewBody`) y tests
  existentes de `DocumentPreviewDialog` en verde tras el refactor.
- **Fuga de object URLs:** cada apertura de PDF crea una URL; si no se revoca al cerrar,
  cambiar de archivo o desmontar, se acumula memoria. Mitigación: cleanup del efecto de
  `useLocalFilePreview` con `URL.revokeObjectURL`, test de revocación.
- **PDF sin tipo MIME:** un `.pdf` local puede llegar con `file.type === ""`; si se pasa tal
  cual a `URL.createObjectURL`, el `iframe` podría no renderizarlo como PDF. Mitigación:
  forzar `new Blob([file], { type: "application/pdf" })` como hace
  `useDocumentPreview.ts:72-77`.
- **jsdom y `URL.createObjectURL`:** no existe en jsdom; los tests del hook deben mockear
  `URL.createObjectURL`/`revokeObjectURL`.
- **DOCX grande o costoso:** 20 MB máx. y descompresión en el hilo principal con `fflate`
  (import dinámico, ya usado al previsualizar en Documentos); misma carga que hoy; no añade
  riesgo nuevo más allá de aceptar el mismo coste al abrir antes de subir.
- **Perf/bundle:** los componentes nuevos entran al chunk de la ruta `/` (Nueva generación) y
  el diálogo/`fflate` se importan dinámicamente donde aplique; importar iconos por ruta y
  ejecutar `perf:check`.
- **Error de vista previa bloqueando la generación:** el botón de generar no depende del
  estado del preview; el error vive solo en el diálogo; test explícito de que `onSubmit` sigue
  disponible.
- **Foco y Escape:** el diálogo MUI atrapa foco y cierra con Escape; verificar que al
  cerrarlo el foco vuelva al botón «Vista previa» y no al body.

## 10. Criterios de cierre

- [x] Botón «Vista previa» en la caja del archivo seleccionado de `DocumentUploadCard`, con
      aria/Tooltip en español, deshabilitado con `locked`; sin archivo no aparece.
- [x] Diálogo modal «Vista previa» local con nombre, tipo y tamaño; TXT con texto/truncado;
      PDF en `iframe` desde object URL revocada; DOCX con texto extraído y nota; estados de
      carga/vacío/error; solo «Cerrar» (sin «Descargar»).
- [x] Nada de red al previsualizar; `onSubmit`/`onFileChange` intactos; error de preview no
      bloquea «Generar casos de prueba».
- [x] Cierre con Cerrar/Escape/backdrop; al quitar/reemplazar el archivo o desmontar se
      cierra y se revoca la URL; sin `setState` tras desmontar.
- [x] `DocumentPreviewDialog` de Documentos sigue pasando sus tests y se comporta igual tras
      compartir tipos/`PreviewBody`.
- [x] Tests nuevos de hook, diálogo y tarjeta; `npm run lint`, `npm run build`,
      `npm run test`, `npm run test:coverage` y `npm run perf:check` verdes, con output real en
      §13.
- [x] Sin cambios fuera de §6 (`git show --stat` acotado); backend/contrato intactos; sin
      dependencias nuevas; sin errores de consola.
- [x] Checklist manual §7.2 corrido (TXT, PDF, DOCX, error y móvil) y anotado en §13.
- [x] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado, §13 con
      evidencia real, rama/commit empujados; el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `8810ebc` (2026-12-23; d-19 y d-20 no tocan los archivos citados) |
|---|---|
| Tarjeta de subida y archivo | `frontend/src/features/generation/components/DocumentUploadCard.tsx:28-68,123-153,186-219` · `frontend/src/features/generation/pages/GenerationPage.tsx:25,51-55,103-110` |
| Subida (no se toca) | `frontend/src/features/generation/hooks/useStartGeneration.ts:108-141` · `frontend/src/features/generation/services/generationService.ts:25-32` · `frontend/src/features/generation/services/documentService.ts:18-26` |
| Vista previa actual de Documentos | `frontend/src/features/documents/components/DocumentPreviewDialog.tsx:22-35,37-125,127-199` · `frontend/src/features/documents/hooks/useDocumentPreview.ts:8-26,58-98` |
| Extracción TXT/DOCX y límites | `frontend/src/features/documents/utils/documentPreview.ts:1-60` · `frontend/src/features/documents/constants.ts:27` · `frontend/src/features/documents/utils/messages.ts:43` |
| Tests existentes de preview | `frontend/src/features/documents/utils/documentPreview.test.ts:1-72` · `frontend/src/features/documents/components/DocumentPreviewDialog.test.tsx` · `frontend/src/features/documents/hooks/useDocumentPreview.test.ts` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` · `frontend/eslint.config.js:11-20` · `frontend/src/features/generation/components/DocumentUploadCard.test.tsx` |

## 12. Pendientes para la serie (d-21+; NO en este issue)

- Vista previa de los archivos elegidos en otras vistas si en el futuro hay otra zona de
  subida (hoy solo existe en Nueva generación).
- Render con formato real de DOCX (tablas/negritas) o miniaturas de PDF: exigiría librería
  pesada y no se pide.
- Cachear extracciones por archivo (hash/tamaño) si la vista previa se reutiliza muchas veces
  en la misma sesión; hoy es una extracción por apertura.

## 13. Estado de implementación

**Estado:** 🟡 implementado el 2026-12-23 en la rama `issue_d-18` (base `main` `6c130b4`).
Pendiente de revisión y cierre del responsable.

### 13.1 Contraste de §2 con el árbol vivo

- `6c130b4` solo añade los .md de la serie sobre `8810ebc`: las referencias de §2 coinciden.
- **O-1 a O-5** resueltas según lo recomendado: botón, estado en la tarjeta, hook y diálogo en `documents`,
  sin «Reintentar» y los tres tipos.
- **Diferencia con §6 (fila 7), a revisar:** `LocalFilePreviewDialog` se exporta en el índice, pero
  `DocumentUploadCard` lo importa por su ruta directa. Por el índice, la vista Documentos completa
  entraba en la carga inicial (226.8 kB gzip frente a 220.6). Es el mismo criterio que ya aplica
  `GenerationRoute.tsx`.
- **Cierre al quitar o cambiar el archivo:** se deriva de comparar el archivo abierto con el actual, en
  lugar del `useEffect` que sugería §5.2; el comportamiento es el pedido.
- `useDocumentPreview` reexporta los tipos movidos, así que los tests existentes no cambian.
- Sin dependencias nuevas ni cambios fuera de §6.

### 13.2 Evidencia de pruebas

Windows 11, **Node 24.24.0** portátil (la CI usa Node 24; con el 22.12 instalado en el equipo los
tests no arrancan, tampoco en `main`). Tests con pocos workers por la memoria del equipo (8 GB).

**Carga inicial:** 220.6 kB gzip, 1.7 más que `main` (218.9); presupuesto 250.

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
✓ 858 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.65 kB │ gzip:   0.34 kB
dist/assets/traceability-Cev67ez4.css          17.57 kB │ gzip:   3.68 kB
dist/assets/HistoryRoute-ByhlnUb1.js            0.22 kB │ gzip:   0.18 kB
dist/assets/saveBlob-d0EUiTui.js                0.22 kB │ gzip:   0.19 kB
dist/assets/ExecutionDetailRoute-Cx3JTEC1.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-B-6vlRe6.js          0.32 kB │ gzip:   0.24 kB
dist/assets/rolldown-runtime-Dl_DZoUm.js        0.59 kB │ gzip:   0.35 kB
dist/assets/SettingsRoute-lBWst_vT.js           2.24 kB │ gzip:   1.17 kB
dist/assets/RowActionButton-UsT0Qlx1.js         4.14 kB │ gzip:   1.88 kB
dist/assets/stageProgress-Bc91vuS6.js           8.54 kB │ gzip:   3.65 kB
dist/assets/GenerationsRoute-D65eUerU.js       12.54 kB │ gzip:   4.85 kB
dist/assets/browser-BYE00aQ2.js                13.20 kB │ gzip:   6.46 kB
dist/assets/history-aIjlDLc6.js                18.29 kB │ gzip:   6.59 kB
dist/assets/DocumentsRoute-EZW7X0zS.js         19.39 kB │ gzip:   6.91 kB
dist/assets/generation-DSX136s6.js             31.05 kB │ gzip:   9.85 kB
dist/assets/index-B_4geLTD.js                  40.22 kB │ gzip:  14.43 kB
dist/assets/vendor-react-CX7guKTK.js          310.39 kB │ gzip:  97.81 kB
dist/assets/vendor-mui-D8Y-HPxg.js            373.55 kB │ gzip: 115.64 kB
dist/assets/traceability-Cp39VwDW.js          481.74 kB │ gzip: 152.75 kB

✓ built in 874ms
exit 0
```

`npm run test -- --maxWorkers=1`

```text
> generatecases@0.0.0 test
> vitest run --maxWorkers=1


 RUN  v5.1.2 …/frontend


 Test Files  75 passed (75)
      Tests  641 passed (641)
   Start at  21:22:45
   Duration  256.05s (environment 42%, tests 31%, import 16%, setup 10%, transform 1%)

Environment  jsdom was created 75 times · 98.73s total, 42% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

exit 0
```

`npm run test:coverage -- --maxWorkers=1`

```text
> generatecases@0.0.0 test:coverage
> vitest run --coverage --maxWorkers=1


 RUN  v5.1.2 …/frontend
      Coverage enabled with v8


 Test Files  75 passed (75)
      Tests  641 passed (641)
   Start at  21:27:05
   Duration  295.39s (environment 36%, tests 33%, import 19%, setup 10%, worker 2%, transform 1%)

Environment  jsdom was created 75 times · 94.74s total, 36% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   98.72 |    96.62 |   98.78 |   99.29 |
 app               |   98.75 |    95.83 |   97.43 |   98.52 |
  App.tsx          |       0 |      100 |       0 |       0 | 6
  AppShell.tsx     |     100 |    93.75 |     100 |     100 | 64
 app/providers     |   97.01 |      100 |   94.11 |   96.55 |
  AppProviders.tsx |       0 |      100 |       0 |       0 | 9
  theme.ts         |       0 |      100 |     100 |       0 | 8
 components/layout |   73.68 |    94.44 |      60 |   73.68 |
  AppLayout.tsx    |   73.68 |    94.44 |      60 |   73.68 | ...02,177-195,212
 ...ocuments/hooks |   96.89 |     93.4 |   96.66 |   97.76 |
  ...ntDownload.ts |     100 |    91.66 |     100 |     100 | 78
  ...entPreview.ts |   91.52 |     87.5 |    90.9 |   93.75 | 69-70,88
 ...ocuments/pages |   99.01 |    95.65 |     100 |     100 |
  ...mentsPage.tsx |   99.01 |    95.65 |     100 |     100 | 157,257
 ...ocuments/utils |     100 |       96 |     100 |     100 |
  ...entPreview.ts |     100 |       95 |     100 |     100 | 34
  messages.ts      |     100 |    95.83 |     100 |     100 | 36
 ...ion/components |   99.66 |    98.38 |   99.14 |     100 |
  ...ploadCard.tsx |     100 |    98.78 |     100 |     100 | 62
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
Statements   : 98.72% ( 2932/2970 )
Branches     : 96.62% ( 2178/2254 )
Functions    : 98.78% ( 896/907 )
Lines        : 99.29% ( 2546/2564 )
================================================================================
exit 0
```

`npm run perf:check`

```text
> generatecases@0.0.0 perf:check
> node scripts/perf-budget.mjs


Carga inicial de «/» (●) y chunks diferidos — kB

  archivo                                     crudo     gzip   brotli
  traceability-Cp39VwDW.js                    470.5    147.8    125.2
● vendor-mui-D8Y-HPxg.js                      364.8      112     93.2
● vendor-react-CX7guKTK.js                    303.1     94.3     81.9
● index-B_4geLTD.js                            39.3       14     12.6
  generation-DSX136s6.js                       30.3      9.6      8.7
  DocumentsRoute-EZW7X0zS.js                   18.9      6.7        6
  history-aIjlDLc6.js                          17.9      6.4      5.8
  browser-BYE00aQ2.js                          12.9      6.3      5.7
  GenerationsRoute-D65eUerU.js                 12.3      4.7      4.3
  traceability-Cev67ez4.css                    17.2      3.6      3.1
  stageProgress-Bc91vuS6.js                     8.3      3.6      3.2
  RowActionButton-UsT0Qlx1.js                     4      1.8      1.6
  SettingsRoute-lBWst_vT.js                     2.2      1.1        1
● rolldown-runtime-Dl_DZoUm.js                  0.6      0.3      0.3
  ExecutionRoute-B-6vlRe6.js                    0.3      0.2      0.2
  ExecutionDetailRoute-Cx3JTEC1.js              0.3      0.2      0.2
  saveBlob-d0EUiTui.js                          0.2      0.2      0.1
  HistoryRoute-ByhlnUb1.js                      0.2      0.2      0.2

TOTAL inicial: 4 archivos JS, 707.8 kB crudo / 220.6 kB gzip / 187.9 kB brotli  (sin CSS bloqueante: los estilos los inyecta Emotion desde el JS)
Chunk diferido más pesado: traceability-Cp39VwDW.js — 147.8 kB gzip (se descarga solo al entrar a su ruta)

Presupuesto: inicial ≤ 250 kB gzip · chunk lazy ≤ 200 kB gzip

Dentro del presupuesto.
exit 0
```

### 13.3 Prueba manual

El checklist §7.2 se corrió **automatizado, no a mano**: Chrome headless sobre el build de la rama
con una **API simulada**, no contra el backend real. Queda para el responsable una pasada a mano.

1. **TXT:** nombre, «TXT · 1 KB» y texto; solo «Cerrar». Cierra con botón, Escape y clic fuera. Con más de
   200 000 caracteres muestra el aviso de truncado local. ✔
2. **PDF:** `iframe` con URL `blob:` de tipo `application/pdf`; dos aperturas, dos URL creadas y dos
   revocadas. El visor nativo muestra las dos páginas del PDF de prueba. ✔
3. **DOCX:** texto extraído con su nota. Uno corrupto muestra el error y «Generar casos de prueba» sigue
   habilitado. ✔
4. **Subiendo:** botón deshabilitado. Reemplazar el archivo con el modal abierto lo cierra. ✔
5. **Red:** abrir no hace ninguna petición; el primer `POST /documents` sale al generar. ✔
6. **390 px y teclado:** sin desbordes; Enter abre, Escape cierra y el foco vuelve al botón. ✔
7. **Documentos:** el diálogo de vista previa es idéntico al de `main` en PDF, DOCX y TXT. Consola sin
   errores. ✔

### 13.4 Revisión y cierre

**Revisión (2026-12-23):** rama `issue_d-18` (`36491db`, base `main` `6c130b4`), en copia fuera de
OneDrive con Node 24.22.1 (la CI usa Node 24).

- `git show --stat e0cfcbb`/`36491db`: 11 archivos de código + este .md, exactamente la tabla de
  §6 (la fila 11 condicional no hizo falta); «No se toca» con diff vacío (backend,
  `openapi.yaml`, `schema.sql`, `supabase/**`, workflows, `vercel.json`, README raíz,
  `package.json`/lock, configs de Vite/vitest/ESLint, `useStartGeneration.ts`, servicios de
  subida, `GenerationPage.tsx`, `documentPreview.ts` y la vista Documentos); sin dependencias
  nuevas.
- `npm run lint` OK; `npm run build` OK (858 módulos; mismos chunks y hashes que §13.2);
  `npm run test -- --maxWorkers=3`: 75 archivos / 641 tests verdes; `npm run test:coverage --
  --maxWorkers=3`: 98.72 / 96.67 / 98.78 / 99.29 (umbrales 95/90/95/95 intactos); `npm run
  perf:check`: 220.6 kB gzip inicial (presupuesto 250). 100 % de líneas en los archivos tocados
  (`DocumentUploadCard.tsx` 64/64, `PreviewBody.tsx` 9/9, `LocalFilePreviewDialog.tsx` 4/4,
  `useLocalFilePreview.ts` 30/30, `DocumentPreviewDialog.tsx` 5/5).
- Código y conducta cotejados con §5: `PreviewBody` compartido con `onRetry?`/`truncatedNotice?`;
  `DocumentPreviewDialog` sin cambio de UI; `useLocalFilePreview` sin red, revoca la URL del PDF
  al cambiar/cerrar/desmontar y descarta lecturas en curso; `DocumentUploadCard` con botón
  `Ver vista previa de <nombre>` (`disabled={locked}`), cierre al quitar o reemplazar el archivo.
- Desviación con §6 aceptada por el responsable en la revisión (2026-12-23): la tarjeta importa
  `LocalFilePreviewDialog` por ruta directa en vez de por el índice de `documents` (mismo
  criterio que `GenerationRoute.tsx`); por el índice, la vista Documentos completa entraba en la
  carga inicial (226.8 kB gzip frente a 220.6). El diálogo sigue exportado en el índice.
- Pasada manual del responsable (2026-12-23) sobre la rama en local: subió un documento de cada
  tipo (TXT, PDF y DOCX) y los tres cargaron bien en la vista previa. El resto del checklist
  §7.2 (DOCX corrupto, bloqueo al subir, 390 px, teclado y red) quedó cubierto por la prueba
  automatizada de §13.3.
- Nota de citas: las referencias de §2.2, §5.1 y §11 a `DocumentPreviewDialog.tsx` (`:37-125`,
  `:127-199`, `:139-199`) describen el árbol previo al refactor (`main` `8810ebc`); tras
  extraer `PreviewBody`, ese archivo tiene 107 líneas y `PreviewBody` vive en
  `PreviewBody.tsx:21-108`. La conducta descrita no cambia.

**Cierre:** el responsable dio su OK a la revisión y a la pasada manual de los tres tipos el
2026-12-23 tras probar en local sobre la rama `issue_d-18`. PR #165 abierto; queda su merge a
`main` (que dispara el deploy del SPA).
