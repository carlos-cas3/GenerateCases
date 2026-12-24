# Issue d-12 — Vista «Documentos»: listar, descargar y eliminar los archivos subidos (backend + frontend)

> **Estado:** ✅ cerrado (2026-12-24): revisión y prueba del responsable en local sobre la
> vista «Documentos», conforme («funciona como se espera», chat 2026-12-24); evidencia en §13.
> Implementado el 2026-12-15 en la rama `issue_d-12` (backend `03e77df`, frontend `fce876c`;
> redactado 2026-12-14).
> **Rama:** el `.md` vive en `main` (integrado por PR #93 desde `issue_d-01`, 2026-12-15); la
> implementación entró a `main` con la PR #99 (`issue_d-12-v2`, que partió de `issue_d-12`;
> merge `69fe1bd`, 2026-12-15). La rama de este cierre (`docs/cierre-d-12-d-12-v2`) solo
> actualiza la documentación.
> **Numeración:** d-12. **NO consume d-11**, reservado en `d-10` §12
> (`issue_d-10_trazabilidad_radial.md:545`) para el issue de limpieza de
> `ExecutionDetailHeader.tsx`, `ExecutionFailureCard.tsx` y `TraceabilityResults.tsx`.
> Comprobado el 2026-12-14 en todas las ramas remotas (`git ls-tree` de cada `origin/*`) y en
> GitHub (`gh issue list`): en ese momento no existía ningún `issue_d-11` ni `issue_d-12`; d-11
> se integró y cerró después (PR #96, 2026-12-15) y este issue no lo consume. Relacionados en
> GitHub: **#23** (CLOSED, «Descarga individual y múltiple de documentos», de la interfaz
> anterior al retiro de Comparación; no cubre esta vista real), **#46** (OPEN, «Reutilizar
> documento subido con otra configuración»: fuera de alcance), **#27** y **#92** (descargas de
> generaciones: fuera de alcance).
> **Prioridad:** alta · **Depende de:** nada funcional; d-10 está ✅ cerrado y no bloquea
> (la ruta `/documents` es nueva y no toca `/results`). El endpoint de descarga que falta se
> añade en este mismo issue (§5.1). · **Tipo:** backend pequeño (endpoint de descarga +
> contrato + tests) + vista nueva de frontend (presentación, cliente HTTP y ruta)
> **Nota de uso:** §2, §5 y §11 son la recolección hecha al redactar; refs **re-verificadas el
> 2026-12-15 sobre `main` (`e45d5c4`)** (redactado el 2026-12-14 sobre `issue_d-01-docs` HEAD
> `6348bff`). Quien implementa contrasta §2 con el árbol
> vivo antes de tocar; si algo no coincide, lo anota en §13 y lo consulta, no lo corrige en
> silencio. Sin sistema de fases en el frontend (convención 2026-12-10): el estado 🔲/🟡/✅
> vive solo en esta cabecera. **Limitación declarada (D-6):** no hay usuarios ni auth;
> `documents` no tiene dueño y el bucket `docs_testgen` es compartido; «mis documentos» = todos
> los documentos de la instancia. El JWT/Supabase Auth está pospuesto por el responsable
> (fuera de este issue).

## 1. Qué hay que hacer (resumen ejecutivo)

Hoy no hay forma desde la interfaz de ver, descargar ni eliminar los documentos subidos: la
vista «Nueva generación» sube el archivo (`POST /documents`) y crea la generación
(`POST /generations`), pero si la creación falla el documento queda registrado sin ninguna
pantalla que lo muestre, y para borrarlo hay que ir a mano a Supabase. El backend ya tiene
`GET /documents` (lista paginada) y `DELETE /documents/{id}` (rechaza con 409 si alguna
generación depende del documento), pero **no** tiene endpoint para descargar el archivo
original de Storage.

Este issue añade ese endpoint en el backend (pequeño, en el mismo issue y la misma rama) y la
vista «Documentos» en `/documents` (cuarto ítem del topbar): listado paginado real con icono
por tipo de archivo, buscador por nombre, descarga individual del archivo original, descarga
múltiple en un ZIP armado en el cliente y eliminación con confirmación que muestra el 409 del
backend dentro del diálogo. Ninguna de las descargas actuales de la app baja el archivo
original: la de Resultados es un `.txt` simulado (§2.3).

## 2. Contexto del problema (qué hace hoy el código)

Refs re-verificadas sobre `main` (`e45d5c4`) el 2026-12-15; d-10, d-01-v4 y d-07-v2 ya están
integrados y los archivos citados siguen en el mismo árbol (líneas comprobadas de nuevo).

### 2.1 Backend existente de documentos

- `POST /api/v1/documents` (multipart `file`): valida extensión (TXT, PDF, DOCX), tamaño
  (≤ 20 MiB, `config.py:39`) y contenido; guarda en el bucket privado `docs_testgen`
  (`config.py:40`, `schema.sql:654-659`) y registra metadatos. La respuesta pública `Document`
  es `{id, filename, file_type, size_bytes, checksum, uploaded_at}` y nunca expone
  `storage_path` (`schemas/documents.py:14-27`, `services/documents.py:31-40`).
- `GET /api/v1/documents?limit=&offset=`: lista paginada (`limit` 1–100, default 20;
  `openapi.yaml:825-843`), orden `uploaded_at` desc (el adaptador Supabase añade `id` desc como
  desempate, `repositories/supabase_documents.py`). Devuelve `{items, pagination{limit, off-
  set, total}}` (`schemas/documents.py:25-27`, `schemas/generations.py:149-152`). No acepta
  `q` ni `sort`.
- `GET /api/v1/documents/{id}`: metadatos; 404 `DOCUMENT_NOT_FOUND`.
- `DELETE /api/v1/documents/{id}`: 204 si ninguna generación depende; 404 si no existe; 409
  `DOCUMENT_IN_USE` si existe CUALQUIER generación (activa o final) — si hay activas informa
  solo esas, y en `details.generation_ids` los ids (máx. 50, `services/documents.py:28,
  120-145`; contrato en `openapi.yaml:218-258`). Borra la fila y purga Storage best-effort
  (`services/documents.py:143-144,157-162`): si Storage falla, responde 204 igual y deja un
  objeto huérfano. La regla viene de `generations.document_id → documents(id) on delete
  restrict` (`schema.sql:27`).
- Rutas en `api/routes/documents.py:13-75`; mapeo de errores en `api/errors.py:27-37,76-81`.
- Modelo sin dueño: `documents` no tiene `user_id` (`schema.sql:12-20`) y la API no tiene
  autenticación; el bucket es privado y compartido. «mis documentos» = todos los documentos de
  la instancia (limitación aceptada, D-6).

### 2.2 Lo que falta en el backend

- **No existe endpoint de descarga.** El puerto `DocumentStorage.download(storage_path)` sí
  existe (`clients/storage.py:25-27`), lo implementa `SupabaseDocumentStorage`
  (`clients/supabase_storage.py:33-37`) y hoy solo lo usa P1 para extraer texto
  (`pipeline/stages/p1_normalize.py:134`). Lanza `StoredDocumentUnavailable`
  (`core/errors.py:146-150`, code `DOCUMENT_UNREADABLE`, mensaje «No se pudo leer el archivo
  del documento.»).
- **Ese error no tiene estado HTTP:** `_STATUS_BY_ERROR` (`api/errors.py:27-37`) no incluye
  `StoredDocumentUnavailable`; sin mapearlo, caería como 500 `INTERNAL_ERROR`
  (`api/errors.py:76-81`).
- **El documento semilla no tiene objeto en Storage** (`tests/test_documents_api.py:151-154`
  lo asume): en datos reales una descarga puede encontrar el objeto ausente; la UI necesita un
  mensaje comprensible.
- **El nombre de Storage no es el nombre original:** la clave es
  `<document_id>/<sanitized_filename>` (`clients/storage.py:34-47`), con el nombre saneado a
  ASCII (`Requisitos_versión_ñ.pdf` → `Requisitos_version_n.pdf`). Cualquier descarga debe
  devolver como nombre el `filename` original del registro.
- **CORS** (`main.py:370-376`): `allow_methods=[GET, POST, DELETE]`, `allow_headers=
  [Content-Type]` y **sin `expose_headers`**: el frontend cross-origin (Vercel → Render) no
  puede leer `Content-Disposition`. Salida elegida (O-1): usar el `filename` del listado como
  nombre de guardado; no hace falta tocar CORS.
- **Contrato:** `docs/openapi.yaml` documenta los 4 endpoints (`openapi.yaml:136-258`) pero no
  hay operación de descarga ni el code `DOCUMENT_UNREADABLE` en la lista de ejemplos de
  `ErrorDetail.code` (`openapi.yaml:952-975`). `tests/test_contract.py` valida respuestas
  contra el YAML (`tests/test_contract.py:1-27`) y `tests/test_contracts.py` carga el mismo
  SPEC: sin actualizarlo, la suite queda roja.

### 2.3 Frontend actual

- `documentService` solo tiene `uploadDocument` (`features/generation/services/
  documentService.ts:1-25`); su comentario dice que listar y borrar no tienen UI todavía. No
  existe ninguna llamada a `GET /documents`, `DELETE /documents` ni descarga de documentos.
- `generationService.startGeneration` sube primero y crea la generación después; si la
  creación falla, **el documento queda registrado y no hay rollback**
  (`generationService.ts:22-40`). `useStartGeneration.ts` no limpia el documento. Esos
  documentos huérfanos son justo los que hoy solo se pueden borrar desde la base de datos.
- `shared/api/http.ts` solo maneja JSON (`send` en :50-71, `request` en :74-87,
  `uploadFormData` en :93-104; el 204 devuelve `undefined` en :59). No hay helper para bajar
  binarios. `shared/utils/saveBlob.ts:1-13` sí existe y se usa en el resto de la app.
- `GET /documents` devuelve el DTO con `snake_case`; el tipo `DocumentDto` ya está en
  `documentService.ts:7-14`.
- Rutas y nav: `app/paths.ts:4-10` (`ROUTES` como única fuente), `app/lazyRoutes.tsx:9-23` +
  `app/routes.tsx:29-56` (lazy por vista), `app/navigation.tsx:8-27` (3 ítems: Nueva
  generación, Historial de generaciones, Resultados), `AppShell.tsx:11-16` marca activo con
  `matchPath`, comodín → `/`. El wrapper `app/HistoryRoute.tsx:9-13` es el patrón para que la
  feature no conozca rutas.
- Patrones reutilizables de Resultados: `HistoryPage.tsx:23-103` (estados, selección por ids,
  diálogos y snackbar en :189-206), `ExecutionHistoryTableCard.tsx:33-65,140-180` (props,
  tabla, `ActionButton` con Tooltip `describeChild`), `ConfirmDeleteDialog.tsx:25-113`,
  `ConfirmDownloadDialog.tsx`, `useDownloadExecutions.ts:15-54` (guarda de doble clic con ref),
  `features/history/constants.ts:10,26`, `TruncatedFileName.tsx:18` y
  `shared/utils/formatDateTime.ts:1-10` (es-PE). En generation: `DocumentUploadCard.tsx:18-19,
  43-59,130-138` (extensiones aceptadas, `validateFile`, `formatSize` local y no exportado,
  `accept=".pdf,.docx,.txt"`).
- **Las descargas actuales no bajan el archivo original:**
  - Resultados (tabla): `useDownloadExecutions` → `historyService.downloadExecutions`
    (`features/history/services/historyService.ts:33-45`) → `buildMockDownload`
    (`features/history/mocks/downloadMocks.ts:18-29`): un `.txt` **simulado** con metadatos
    («# Archivo simulado (el backend real devolverá el documento)»); no hay endpoint de
    exportación.
  - Historial de generaciones / detalle: `GenerationDownloadDialog` → `useGenerationDownload`
    → re-GET `GET /generations/{id}` → `buildGenerationsZip` (`generationExport.ts:141-146`,
    `fflate` con import dinámico): ZIP cliente con JSON de configuración y por etapa.
  - Ninguna baja los bytes del TXT/PDF/DOCX subido: la vista Documentos sería la primera
    descarga real de la app.
- Vocabulario (d-09): «documento» = archivo; «generación» = resultados; evitar «ejecución»
  visible. Sin runner de tests en el frontend (`package.json:6-11`): verificación =
  lint + build + checklist manual.

## 3. Objetivos medibles

1. `GET /api/v1/documents/{id}/download` responde 200 con los bytes exactos del objeto en
   Storage, `Content-Type` según `CONTENT_TYPE_BY_EXTENSION`, `Content-Length` y
   `Content-Disposition: attachment` con el nombre original (fallback ASCII + `filename*=
   UTF-8''…`); 404 `DOCUMENT_NOT_FOUND` si no existe el registro; 502 `DOCUMENT_UNREADABLE` si
   Storage falla; todo cubierto por tests.
2. `backend/docs/openapi.yaml` documenta el endpoint y `DOCUMENT_UNREADABLE`; la suite completa
   de pytest (incluidos `tests/test_contract.py` y `tests/test_contracts.py`) queda verde.
3. El topbar muestra un cuarto ítem «Documentos» que lleva a `/documents` (ruta lazy) y se
   marca activo; el comodín sigue redirigiendo a `/` y las URLs viejas no cambian.
4. La vista lista los documentos reales de `GET /documents?limit=100&offset=0` (más recientes
   primero) con icono por tipo, nombre con extensión, tipo, tamaño legible y fecha de subida;
   con estados de carga, vacío (con botón a Nueva generación) y error con reintento.
5. El buscador por nombre filtra en cliente sobre lo cargado y el contador refleja el
   resultado («X de N»); si `pagination.total > 100` se avisa que se muestran los primeros 100.
6. La descarga de una fila guarda el archivo original con su nombre; con selección múltiple se
   confirma y se guarda un ZIP con todos los elegidos (nombres duplicados desambiguados);
   errores de descarga visibles y sin doble envío por doble clic.
7. Eliminar (fila o selección) pide confirmación; 204 quita la fila y limpia la selección; 409
   mantiene el diálogo abierto mostrando el mensaje del backend; 404 se trata como ya
   eliminado; en lote se informa de los que fallaron.
8. `npm run lint` y `npm run build` verdes; checklist manual §7 ejecutado y anotado en §13.

## 4. Alcance

**Dentro**

- Backend: `GET /api/v1/documents/{id}/download`, mapeo `StoredDocumentUnavailable` → 502,
  `openapi.yaml`, tests de `test_documents_api.py`.
- Frontend: helper binario en `shared/api/http.ts`, nueva feature `features/documents/`
  (servicio, hooks, página, tabla, icono por tipo, diálogos), wiring de ruta/nav, buscador por
  nombre, descarga individual y múltiple en ZIP, eliminación individual/masiva con 409 visible,
  estados y accesibilidad, snackbar de avisos.

**Fuera**

- Auth, usuarios, JWT/Supabase Auth, ownership, RLS (pospuesto por el responsable, D-6).
- Subir documentos desde esta vista (sigue en «Nueva generación»).
- Vista previa, miniaturas o render de PDF/DOCX: solo icono por tipo.
- Reutilizar un documento para una nueva generación (GitHub #46).
- Cambiar la descarga simulada de Resultados, la descarga ZIP de generaciones ni los endpoints
  de exportación (#27, #92, d-07-v2).
- Ampliar el contrato de `Document` (`generations_count`) o añadir `q`/`sort` a `GET
  /documents`.
- Papelera, restaurar o deshacer borrados.
- Limpieza de componentes muertos d-11 (reservado en d-10 §12).
- Tocar `supabase/schema.sql` (sin DDL).

## 5. Diseño

### 5.1 Backend — endpoint de descarga

| Campo | Valor |
|---|---|
| Método y ruta | `GET /api/v1/documents/{document_id}/download` |
| `operation_id` | `downloadDocument` |
| Parámetro | `document_id` uuid (`$ref: DocumentId`, ya existe) |
| 200 | cuerpo binario (`application/pdf`, `text/plain`, docx) con schema `{type: string, format: binary}`; headers `Content-Disposition` (attachment) y `Content-Length` |
| 400 | `VALIDATION_ERROR` (uuid inválido, ya lo produce FastAPI) |
| 404 | `DOCUMENT_NOT_FOUND` (`$ref` a la respuesta `DocumentNotFound` existente) |
| 502 | `DOCUMENT_UNREADABLE` (nuevo; schema `Error` con ejemplo) |
| 500 | `INTERNAL_ERROR` |

Pasos:

1. `DocumentsService.download(document_id: UUID) -> tuple[DocumentRecord, bytes]`:
   `record = await self._documents.get_by_id(document_id)`; si `None` → `DocumentNotFound()`;
   `data = await self._storage.download(record.storage_path)`; devolver `(record, data)`. No
   capturar `StoredDocumentUnavailable`: sube tal cual al handler global.
2. Ruta en `api/routes/documents.py`:
   `async def download_document(document_id: UUID, service: Service) -> Response`, con
   `operation_id="downloadDocument"` y las respuestas de la tabla. Respuesta:
   `Response(content=data, media_type=CONTENT_TYPE_BY_EXTENSION[record.file_type],
   headers={"Content-Disposition": _content_disposition(record.filename),
   "Content-Length": str(len(data))})`.
   `Response` de Starlette (ya importado en el archivo) sirve: cada archivo pesa ≤ 20 MiB.
3. `_content_disposition(filename: str) -> str` (helper local de la ruta):
   - original codificado: `quote(filename, safe="")` → `filename*=UTF-8''<encoded>`;
   - fallback ASCII: `sanitize_filename(filename)` (`clients/storage.py:34-43` deja solo
     `[A-Za-z0-9._-]`, sin comillas ni barras) → `filename="<fallback>"`;
   - resultado: `attachment; filename="<fallback>"; filename*=UTF-8''<encoded>`.
   - **Todo el header debe ser ASCII:** Starlette codifica headers en latin-1; un nombre con
     caracteres fuera de latin-1 crudo en el header lanzaría `UnicodeEncodeError` (ver §9).
   - Ejemplo: `Requisitos_versión_ñ.pdf` →
     `attachment; filename="Requisitos_version_n.pdf"; filename*=UTF-8''Requisitos_versi%C3%B3n_%C3%B1.pdf`
   - Usar siempre `record.filename`, nunca el basename de `record.storage_path` (está saneado).
4. Mapeo de error: añadir `StoredDocumentUnavailable: 502` a `_STATUS_BY_ERROR`
   (`api/errors.py:27-37`). El handler existente (`api/errors.py:76-81`) ya serializa
   `{error:{code,message,details}}` con `code = "DOCUMENT_UNREADABLE"` y el mensaje por
   defecto de `core/errors.py:146-150`. No hace falta tocar `core/errors.py`.
5. `openapi.yaml`: añadir el path nuevo tras el bloque `/api/v1/documents/{document_id}`
   (alrededor de la línea 258, antes de `/api/v1/generations` en :260), con `200` binario y
   `headers` documentados, `404: $ref: DocumentNotFound` y `502` con `Error` + ejemplo
   (patrón de `DocumentNotFound` en :910-917). Añadir `DOCUMENT_UNREADABLE` a la lista
   `examples` de `ErrorDetail.code` (:952-975).
6. Sin dependencias nuevas (stdlib `urllib.parse.quote` y `sanitize_filename`, ya existentes).
   Sin cambios en `repositories/**`, `clients/storage.py`, `clients/supabase_storage.py` ni
   `schema.sql`.
7. CORS: no se toca `main.py` (O-1); el frontend guarda con el `filename` de la fila.

### 5.2 Frontend — helper binario y acceso a datos

- `shared/api/http.ts`: añadir `requestBlob(path: string, { signal }?: { signal?:
  AbortSignal }): Promise<Blob>`:
  - construye la URL igual que `send` (`API_BASE_URL + API_PREFIX + path`), `GET`,
    `headers: { Accept: "*/*" }`;
  - error de red → `ApiError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.")`;
    `AbortError` se relanza sin envolver;
  - si `!response.ok`: leer con `readJson(response)` y lanzar `toApiError(response.status,
    payload)` (el backend responde JSON en 400/404/502 aunque se pida un archivo);
  - si `response.ok`: `return response.blob()`.
  Exportarlo en `shared/api/index.ts`. No usar `<a href>` directo al backend: no permitiría
  manejar 404/502 ni mostrar el error.
- Nueva feature `frontend/src/features/documents/` (no meter la vista en `features/history` ni
  en `generation`; el `documentService.uploadDocument` de generation queda intacto):
  - `types.ts`: `DocumentRecord` camelCase (`id`, `filename`, `fileType: "txt" | "pdf" |
    "docx"`, `sizeBytes`, `checksum`, `uploadedAt`), mapeado desde el DTO snake_case (hay
    `DocumentDto` en `features/generation/services/documentService.ts:7-14`; se puede duplicar
    el DTO en la feature o exportarlo desde `features/generation`).
  - `services/documentsService.ts`:
    - `listDocuments(limit, offset, signal?)` → `GET /documents?limit=&offset=` →
      `{ items: DocumentRecord[]; total: number }` (de `pagination.total`);
    - `downloadDocument(id, signal?)` → `requestBlob(`/documents/${encodeURIComponent(id)}/
      download`, { signal })`;
    - `deleteDocument(id)` → `request<void>(`/documents/${encodeURIComponent(id)}`,
      { method: "DELETE" })` (`http.ts:59` ya trata el 204 como `undefined`).
  - `index.ts` con la API pública de la feature (patrón `features/history/index.ts`).
- Reutilizar `saveBlob` (`shared/utils/saveBlob.ts:1-13`) y `formatDateTime`
  (`shared/utils/formatDateTime.ts:1-10`). Para el nombre recortado en la celda, resolver con
  `Tooltip` + `text-overflow: ellipsis` local de la feature (no importar `TruncatedFileName`
  desde `features/history`); `formatSize` puede extraerse (O-2) o copiarse local.

### 5.3 Frontend — ruta, navegación y composición

- `app/paths.ts`: `documents: "/documents"` dentro de `ROUTES` (no tocar `LEGACY_ROUTES`;
  URL nueva, sin redirección).
- `app/navigation.tsx`: cuarto ítem `{ key: "documents", label: "Documentos", href:
  ROUTES.documents, icon: <DescriptionOutlinedIcon fontSize="small" /> }` después de
  «Resultados» (el icono exacto es del implementador).
- `app/lazyRoutes.tsx`: `DocumentsRoute` lazy; `app/DocumentsRoute.tsx` (nuevo): wrapper que
  navega con `useNavigate` y pasa `onCreateGeneration={() => navigate(ROUTES.generation)}` a
  `DocumentsPage` (patrón `HistoryRoute.tsx:9-13`). La feature no conoce rutas.
- `app/routes.tsx`: hija `{ path: ROUTES.documents, element: withSuspense(<DocumentsRoute />)
  }` antes de las rutas legacy y del comodín. `AppShell.tsx:11-16` ya marca activo; no se
  toca.

### 5.4 Frontend — vista, tabla y estados

- Cabecera: H1 «Documentos» + subtítulo de una línea.
- Una sola `BaseCard` (`shared/components/BaseCard.tsx:33`):
  - barra superior: buscador por nombre (campo controlado con `aria-label`) y contador
    («N documentos» o «X de N» con filtro); con selección activa, botones «Descargar (N)» y
    «Eliminar (N)».
  - tabla con columnas: checkbox (seleccionar todos los de la página; estado indeterminado) ·
    Documento (icono por tipo + nombre con extensión, tooltip del nombre completo) · Tipo
    (Chip PDF/DOCX/TXT) · Tamaño (`48 KB`, `1.2 MB`, patrón `DocumentUploadCard.tsx:56-59`) ·
    Subido (`formatDateTime`) · Acciones (descargar, eliminar).
  - icono por tipo con `Record<DocumentRecord["fileType"], ReactNode>` cerrado: `pdf` →
    `PictureAsPdfOutlined`, `docx` → `DescriptionOutlined`, `txt` → `ArticleOutlined` (el
    implementador puede elegir iconos MUI equivalentes; no hay miniaturas).
  - acciones de fila con el patrón `ActionButton` de `ExecutionHistoryTableCard.tsx:140-180`
    (`IconButton` + `Tooltip describeChild` + `aria-label` con el nombre del archivo).
  - pie: `TablePagination` (tamaños `[5, 10]` como `history/constants.ts:10`, u O-5).
- Datos (`hooks/useDocuments.ts`): una sola llamada `GET /documents?limit=100&offset=0`
  (orden del backend, `uploaded_at` desc); `AbortController` al desmontar; recarga tras
  eliminar. Búsqueda en cliente (normalizar minúsculas/acentos; ver
  `shared/utils/textSearch.ts`, el buscador de Resultados). Paginación en cliente sobre el
  resultado filtrado. Si `total > items.length`, aviso discreto «Mostrando los primeros 100 de
  N documentos».
- Estados: carga (skeleton/indicador), error con «Reintentar», vacío con icono + «Aún no hay
  documentos subidos» + botón «Ir a Nueva generación» (`onCreateGeneration`), vacío de
  búsqueda («Ningún documento coincide con la búsqueda», con limpiar).
- Accesibilidad: checkbox con `aria-label` («Seleccionar <name>»), botones con nombre
  accesible que incluye el archivo, avisos en `Snackbar` (patrón `HistoryPage.tsx:189-206`).

### 5.5 Descarga individual y ZIP

- Fila: `downloadDocument(id)` → `saveBlob(blob, filename)`; sin diálogo. Guarda contra doble
  clic con ref + estado (`isDownloading`, patrón `useDownloadExecutions.ts:15-54`, sin
  cooldown obligatorio). Error → snackbar: 404 «El documento ya no existe» (+ recargar lista);
  502 `DOCUMENT_UNREADABLE` «El archivo no está disponible en el almacenamiento»; resto «No se
  pudo descargar “<name>”. Inténtalo nuevamente.».
- Selección múltiple (botón «Descargar (N)»): diálogo de confirmación (patrón
  `ConfirmDownloadDialog` de history: 1 → descarga directa sin diálogo; N → confirmar) →
  bajar cada archivo con `downloadDocument` (secuencial, con `AbortController`) → `const {
  zipSync } = await import("fflate")` (import dinámico como `generationExport.ts:142`) →
  `zipSync` con `{ [nombre]: new Uint8Array(await blob.arrayBuffer()) }` → `saveBlob(zip,
  nombreZip)`.
- Nombre del ZIP: `documentos_<n>_<YYYYMMDD-HHmm>.zip` (mismo patrón que `zipFileName` en
  `generationExport.ts:82-86`; helper local de la feature).
- Nombres duplicados dentro del ZIP: desambiguar antes de insertar la clave (`nombre.txt`,
  `nombre (2).txt`, `nombre (3).txt`; insertar antes de la extensión).
- Fallo parcial: según O-3 (recomendación: ZIP con los exitosos + aviso por snackbar con los
  fallidos; si fallan todos, no guardar y mostrar error).
- Botones/iconos de descarga deshabilitados mientras `isDownloading`.

### 5.6 Eliminar y 409

- `requestDelete(targets)` abre el diálogo (adaptación de `ConfirmDeleteDialog.tsx:25-113`
  para documentos: 1 → nombre; N → cantidad; «Esta acción no se puede deshacer»; error dentro
  del diálogo; spinner en el botón).
- Al confirmar: `Promise.allSettled` de `deleteDocument(id)` (nunca `Promise.all`: un 409 no
  debe impedir borrar el resto):
  - `fulfilled` → eliminado;
  - rechazado con 404 (`ApiError` code `DOCUMENT_NOT_FOUND`) → tratar como ya eliminado;
  - rechazado con 409 (`ApiError` code `DOCUMENT_IN_USE`) → no eliminado; mostrar el
    `message` del backend («El documento tiene generaciones activas y no puede eliminarse.» o
    «…tiene generaciones asociadas…»); opcionalmente usar `details.generation_ids`.
- Todos OK → cerrar diálogo, recargar lista, quitar los ids de la selección, snackbar
  («Documento eliminado» / «N documentos eliminados»).
- Con fallos → recargar lista; dejar el diálogo abierto con el error (mensaje del backend si
  hay un 409; si hay varios fallidos, resumen «K de N no se pudieron eliminar» + detalle) y
  añadir la línea de ayuda «Para eliminar un documento con generaciones, elimina primero sus
  generaciones en Resultados.»; conservar en `deleteTargets` solo los fallidos para reintento.
- Un 409 no se resuelve reintentando: el usuario debe borrar las generaciones antes.

### 5.7 Decisiones cerradas (responsable, 2026-12-14)

| # | Decisión |
|---|---|
| D-1 | Backend incluido en el mismo issue que el frontend (en la misma rama nueva desde `main`), en commit propio; no se abre issue de backend aparte «por ahora» (aligerar; sin ir dividiendo ramas). |
| D-2 | Descarga individual directa y descarga múltiple en ZIP armado en el cliente con `fflate` (ya es dependencia). |
| D-3 | 409 al eliminar: se intenta el borrado y se muestra el mensaje del backend dentro del diálogo; NO se amplía el contrato con `generations_count` para bloquear de antemano. |
| D-4 | Buscador por nombre incluido (filtro en cliente sobre lo cargado, `limit=100`). |
| D-5 | Numeración: d-12 (d-11 queda reservado para la limpieza de d-10 §12). |
| D-6 | Sin auth/JWT (pospuesto): «mis documentos» = todos los documentos de la instancia; se declara como limitación; no se inventan usuarios ni ownership. |

## 6. Archivos que cambian

**Backend**

| Archivo | Cambio |
|---|---|
| `backend/ai_service/services/documents.py` | + `download(document_id)` (registro + bytes desde Storage) |
| `backend/ai_service/api/routes/documents.py` | + ruta `GET /{document_id}/download` + helper `_content_disposition` |
| `backend/ai_service/api/errors.py` | + `StoredDocumentUnavailable: 502` en `_STATUS_BY_ERROR` |
| `backend/docs/openapi.yaml` | + path de descarga (200 binario, 404, 502) + `DOCUMENT_UNREADABLE` en `ErrorDetail.code` examples |
| `backend/tests/test_documents_api.py` | + tests de descarga (§7) |

**Frontend**

| Archivo | Cambio |
|---|---|
| `frontend/src/shared/api/http.ts` | + `requestBlob` |
| `frontend/src/shared/api/index.ts` | + export de `requestBlob` |
| `frontend/src/features/documents/` (nueva) | `index.ts`, `types.ts`, `services/documentsService.ts`, `hooks/useDocuments.ts`, `hooks/useDocumentDownload.ts`, `pages/DocumentsPage.tsx`, `components/DocumentsTableCard.tsx`, `components/DocumentTypeIcon.tsx`, `components/ConfirmDeleteDocumentDialog.tsx`, `components/ConfirmDownloadDocumentsDialog.tsx`, `utils/documentsZip.ts` (si se separa) |
| `frontend/src/app/paths.ts` | + `ROUTES.documents` |
| `frontend/src/app/navigation.tsx` | + ítem «Documentos» |
| `frontend/src/app/lazyRoutes.tsx` | + `DocumentsRoute` lazy |
| `frontend/src/app/DocumentsRoute.tsx` | nuevo wrapper (navegación) |
| `frontend/src/app/routes.tsx` | + hija `/documents` |
| (opcional, O-2) `frontend/src/shared/utils/formatFileSize.ts` + `DocumentUploadCard.tsx` | extraer `formatSize` compartido |

**No se toca**

- `backend/supabase/schema.sql` (sin DDL), `backend/ai_service/repositories/**`,
  `backend/ai_service/services/generations.py`, `backend/ai_service/api/routes/generations.py`,
  `backend/ai_service/pipeline/**`, `backend/ai_service/clients/storage.py`,
  `backend/ai_service/clients/supabase_storage.py`, `backend/ai_service/core/errors.py`,
  `backend/ai_service/main.py` (CORS; ver O-1), `backend/docs/openapi.yaml` fuera de lo listado.
- `frontend/src/features/history/**` (no tocar la descarga simulada, sus diálogos ni su tabla;
  la vista nueva replica patrones con componentes propios),
  `frontend/src/features/generation/**` (salvo `DocumentUploadCard.tsx` si se adopta O-2; el
  upload y `generationService` quedan igual), `frontend/src/shared/utils/saveBlob.ts`,
  `formatDateTime.ts`, `textSearch.ts`, `frontend/src/app/LegacyRedirects.tsx`.
- Sin dependencias nuevas (`fflate` ya está en `frontend/package.json:17`; MUI y router ya
  están).

## 7. Pruebas

**Backend** (desde `backend/`, con `venv/Scripts/python.exe -m pytest`):

1. Descarga 200 de un documento subido: bytes idénticos a los subidos; `Content-Type`
   correcto para `txt`, `pdf` y `docx` (3 casos); `Content-Length` = `len(bytes)`.
2. `Content-Disposition`: empieza por `attachment`; `filename*` presente y percent-encoded;
   nombre con acentos/espacios (`Requisitos_versión_ñ.pdf`) no rompe el header (todo ASCII) y
   el fallback es el saneado; nombre simple (`historias.txt`) sale intacto.
3. 404 `DOCUMENT_NOT_FOUND` con uuid inexistente; 400 `VALIDATION_ERROR` con uuid inválido.
4. 502 `DOCUMENT_UNREADABLE` cuando Storage falla: (a) documento semilla sin objeto
   (`DOCUMENT_ID`, ver `tests/test_documents_api.py:151-154`), (b) `monkeypatch` a
   `FakeDocumentStorage.download` que lanza `StoredDocumentUnavailable`; comprobar el envelope
   `{error:{code,message,details}}`.
5. Regresión: los tests existentes de upload/lista/get/delete/409 siguen verdes.
6. Contrato: `tests/test_contract.py` y `tests/test_contracts.py` verdes con el YAML
   actualizado.
7. Suite completa: `venv/Scripts/python.exe -m pytest -q` (anotar el conteo real en §13).

```
cd backend
venv/Scripts/python.exe -m pytest tests/test_documents_api.py tests/test_contract.py tests/test_contracts.py -q
venv/Scripts/python.exe -m pytest -q
```

**Frontend** (no hay runner; `package.json:6-11`):

```
cd frontend
npm run lint
npm run build
```

**Checklist manual** (backend local con uvicorn en :8000 y `npm run dev`, o contra el
despliegue; anotar resultados en §13):

1. Topbar: «Documentos» es el 4.º ítem; clic → `/documents`; recargar la URL directa
   funciona; ítem activo; `/no-existe` sigue redirigiendo a `/`.
2. Listado real: aparecen documentos del backend ordenados por fecha desc; subir uno TXT, uno
   PDF y uno DOCX y comprobar icono por tipo, nombre, tipo, tamaño y fecha; contador correcto.
3. Buscador: escribir parte del nombre filtra al instante; sin coincidencias muestra el vacío
   de búsqueda; limpiar restaura; con `total > 100` (si se puede simular) aparece el aviso.
4. Vacío: con lista vacía se ve el estado y «Ir a Nueva generación» navega a `/`.
5. Descarga individual: se guarda el archivo original con el MISMO contenido (comparar
   sha256) y su nombre; probar un nombre con acentos/espacios (`Requisitos_versión_ñ.pdf`).
6. Descarga múltiple: seleccionar 2+ → «Descargar (N)» → confirmar → se guarda
   `documentos_<n>_<fecha>.zip` con los originales; con dos documentos del mismo nombre,
   dentro del ZIP no se pisan (`nombre.txt`, `nombre (2).txt`).
7. Fallo de descarga: documento sin objeto en Storage (semilla) → mensaje comprensible; lote
   con uno fallido → comportamiento según O-3.
8. Eliminar sin generaciones: confirmar → 204 en Network → la fila desaparece, la selección se
   limpia, snackbar de éxito; el objeto sale del bucket.
9. Eliminar con generaciones: documento con una generación (activa o terminada) → confirmar →
   409 en Network → el diálogo sigue abierto con el mensaje del backend; la fila NO
   desaparece; se ve la ayuda de Resultados.
10. Eliminar en lote mixto: 2 sin generaciones + 1 con generaciones → se borran los 2; se
    informa del fallido y queda solo ese como objetivo; la lista recargada coincide.
11. Doble clic en descargar/eliminar: no lanza dos peticiones; botones deshabilitados mientras
    hay operación.
12. Carga/error: backend apagado o red cortada → estado de error con «Reintentar»; al volver,
    recarga y lista.
13. Accesibilidad básica: checkboxes y botones con nombre accesible que incluye el archivo;
    tooltips visibles; tabulador recorre buscador, tabla y acciones.
14. `git show --stat` de cada commit: solo archivos de §6; «No se toca» intacto.

### 7.1 Orden de trabajo y de commits

- Si el `.md` de este issue sigue sin commitear al empezar: primer commit solo de docs (no
  mezclarlo con la implementación).
- Commit de backend: endpoint + mapeo de error + `openapi.yaml` + tests; suite completa verde.
- Commit de frontend: helper binario + feature `documents` + wiring de ruta/nav; lint y build
  verdes.
- Cada commit compila y pasa sus pruebas por sí solo; backend y frontend no se mezclan en el
  mismo commit. Si el implementador trabaja en otra máquina: commit y push antes de devolver.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — CORS `expose_headers`:** no añadir; la UI usa el `filename` de la fila como nombre
  de guardado (el header `Content-Disposition` igual viaja y lo usan navegador/curl). Añadir
  `expose_headers=["Content-Disposition"]` en `main.py:370-376` solo si se quisiera leer el
  nombre del header desde JS. Recomendación: no tocar `main.py`.
- **O-2 — `formatSize` compartido:** hoy es local en `DocumentUploadCard.tsx:56-59`.
  Recomendación: extraerlo a `shared/utils/formatFileSize.ts` y reutilizarlo (diff pequeño, sin
  cambio de comportamiento); alternativa: copia local en `features/documents`.
- **O-3 — fallo parcial en descarga múltiple:** recomendación: guardar el ZIP con los que sí
  llegaron y avisar por snackbar cuáles fallaron (si fallan todos, error y no guardar);
  alternativa estricta: abortar todo sin guardar.
- **O-4 — slug de la ruta:** `/documents` (recomendado, coherente con `/generations` y
  `/results`); alternativa `/documentos`.
- **O-5 — tamaño de página de la tabla:** `[5, 10]` como `history/constants.ts:10`
  (recomendado) o `[10, 25, 50]`. El backend no pagina en esta vista (`limit=100` y paginación
  en cliente).

## 9. Riesgos

- **Header latin-1 (Starlette):** un `filename` con caracteres fuera de latin-1 (emoji, CJK)
  puesto crudo en `Content-Disposition` lanzaría `UnicodeEncodeError` → 500. Por eso el header
  se arma solo ASCII (`quote(..., safe="")` en `filename*` + fallback saneado); el test con
  nombre acentuado lo cubre.
- **Error de Storage sin mapear:** si se olvida `StoredDocumentUnavailable: 502`, descargar un
  documento sin objeto daría 500 `INTERNAL_ERROR`; lo cubre el test §7.4.
- **Contrato:** sin actualizar `openapi.yaml`, `test_contract.py` / `test_contracts.py` quedan
  rojos; actualizarlo en el mismo commit del backend.
- **Memoria del ZIP:** se traen a memoria los archivos seleccionados (≤ 20 MiB cada uno); con
  los 100 documentos y todos grandes el navegador podría sufrir. Con archivos de tesis es
  despreciable; no añadir streaming en este issue; si molesta, limitar la selección (§12).
- **Paginación y búsqueda:** al pedir `limit=100` y paginar en cliente no hay corrimiento por
  altas dentro de la página; con > 100 documentos el buscador solo ve los primeros 100 (se
  avisa; backend `q` queda como pendiente).
- **Nombres duplicados:** la clave es `id` (keys de React por `id`); en el ZIP desambiguar; en
  el diálogo de eliminar por nombre puede haber ambigüedad (añadir tamaño/fecha si hace falta).
- **Desambiguación de nombres del ZIP — límite conocido (anotado 2026-12-16):**
  `uniqueEntryNames` (`frontend/src/features/documents/utils/documentsZip.ts:19`) sufija con
  ` (n)` antes de la última extensión y da por usado el nombre elegido, sin reservar los
  sufijos frente a nombres originales. Si un documento ya se llamaba como el sufijo que
  tocaría (`a.txt`, `a.txt`, `a (2).txt`), el tercero queda `a (2) (2).txt` en vez de
  `a (3).txt` (se ve en la prueba con Node de §13, salida `nombre (2) (2).txt`). El ZIP sigue
  siendo válido —los nombres son únicos— y la descarga funciona; es un defecto de nombre
  visible al descomprimir, pendiente de corregir en issue aparte (§12).
- **Carreras:** 404 al borrar (otra pestaña ya lo borró) se trata como eliminado; 409 al
  borrar (se creó una generación entre listar y borrar) se muestra el mensaje.
- **Purga best-effort:** si Storage falla tras borrar la fila, el objeto queda huérfano (204);
  comportamiento existente aceptado (`services/documents.py:157-162`).
- **Sin runner de frontend:** la evidencia es lint + build + checklist manual; no hay tests
  automáticos de la vista.
- **Seguridad:** sin auth (D-6); bucket compartido y `/docs` expuesto en Render; aceptado para
  la tesis; este issue no añade exposición nueva (misma que `GET`/`DELETE` actuales).
- **Mapa cerrado de iconos:** `Record<DocumentRecord["fileType"], …>` obliga a cubrir `txt`,
  `pdf` y `docx`; si el backend añadiera un cuarto tipo habría que tocar backend (`FileType`
  es `Literal`) y frontend; TypeScript lo exige en compilación.

## 10. Criterios de cierre

Leyenda: [x] verificado con la evidencia de §13. Lo que no se pudo verificar en navegador queda
sin marcar o con la nota correspondiente.

- [x] Objetivos §3 (1-8) verificados; evidencia real en §13. _1-2 por pytest + humo HTTP; 3-7 por
      build/lint, revisión de código, humo HTTP y prueba del ZIP con Node; 8: lint/build y
      checklist manual con mock en navegador en la revisión (ver §13)._
- [x] Backend: tests nuevos + suite completa verdes; salida real de pytest en §13.
- [x] `openapi.yaml` con el path de descarga y `DOCUMENT_UNREADABLE`; tests de contrato
      verdes.
- [x] Frontend: `npm run lint` y `npm run build` verdes; salida en §13.
- [x] Checklist manual §7 ejecutado (incl. 409, lote mixto, ZIP con duplicados, archivo con
      acentos, fallo de descarga). _Verificado en la revisión (§13): UI (1-4, 6, 7, 10-13) en
      navegador con el dist real y un mock de la API en el mismo origen; 404/409/lote mixto/ZIP
      con duplicados y acentos por mock + Node; la parte HTTP (5, 8, 9, 404/400/502) por pytest
      y humo del implementador; 13 por aria-labels y revisión de código, el recorrido con tabulador
      queda para la revisión visual. La prueba contra el backend real queda en la revisión visual
      del responsable._
- [x] Diff acotado a §6; «No se toca» intacto (`git show --stat`).
- [x] Commits separados según §7.1 (docs base si aplica, backend, frontend).
- [x] Cabecera a 🟡 y §13 lleno por quien implementa, con el commit/rama entregado para
      revisión (si trabaja en otra máquina, commit y push antes de devolver).
- [x] Revisión visual del responsable: vista «Documentos» probada en local y conforme
      (2026-12-24, chat); cierre en §13.

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Rutas y contrato HTTP de documentos | `backend/ai_service/api/routes/documents.py:13-75`; `backend/docs/openapi.yaml:136-258` |
| Reglas de borrado (409) | `backend/ai_service/services/documents.py:120-145`; `backend/ai_service/core/errors.py:21-28`; `backend/supabase/schema.sql:12-28` |
| Schemas Document / DocumentList / Pagination | `backend/ai_service/schemas/documents.py:14-27`; `backend/ai_service/schemas/generations.py:149-152`; `backend/docs/openapi.yaml:1029-1053` |
| Metadatos → Storage | `backend/ai_service/clients/storage.py:8-12,25-47`; `backend/ai_service/clients/supabase_storage.py:24-40` |
| Documento sin objeto en Storage / fake de tests | `backend/tests/test_documents_api.py:151-154`; `backend/tests/factories.py:49-69` |
| Error de Storage sin estado HTTP | `backend/ai_service/core/errors.py:146-150`; `backend/ai_service/api/errors.py:27-37,76-81` |
| CORS y prefijo `/api/v1` | `backend/ai_service/main.py:54,370-376` |
| Bucket privado y límite de tamaño | `backend/supabase/schema.sql:654-659`; `backend/ai_service/config.py:38-40` |
| OpenAPI: respuestas y ErrorDetail | `backend/docs/openapi.yaml:881-918,952-975` |
| Tests de contrato | `backend/tests/test_contract.py:1-27`; `backend/tests/test_contracts.py:1-18` |
| Cliente HTTP actual | `frontend/src/shared/api/http.ts:50-104`; `frontend/src/shared/api/index.ts:1-5` |
| Subida de documentos y DTO | `frontend/src/features/generation/services/documentService.ts:1-25`; `generationService.ts:22-40`; `hooks/useStartGeneration.ts`; `components/DocumentUploadCard.tsx:18-19,43-59,130-138` |
| Rutas y navegación | `frontend/src/app/paths.ts:4-10`; `navigation.tsx:8-27`; `routes.tsx:29-56`; `lazyRoutes.tsx:9-23`; `AppShell.tsx:11-16`; `HistoryRoute.tsx:9-13` |
| Patrones de tabla, diálogos y avisos | `frontend/src/features/history/pages/HistoryPage.tsx:23-103,189-206`; `components/ExecutionHistoryTableCard.tsx:33-65,140-180`; `components/ConfirmDeleteDialog.tsx:25-113`; `components/ConfirmDownloadDialog.tsx`; `hooks/useDownloadExecutions.ts:15-54` |
| Descargas existentes (no son el original) | `frontend/src/features/history/services/historyService.ts:33-45`; `mocks/downloadMocks.ts:18-29`; `features/generation/utils/generationExport.ts:65-80,141-146`; `hooks/useGenerationDownload.ts` |
| Utilidades reutilizables | `frontend/src/shared/utils/saveBlob.ts:1-13`; `shared/utils/formatDateTime.ts:1-10`; `features/history/constants.ts:10,26` |
| Sin runner de frontend | `frontend/package.json:6-11` |
| Issues relacionados | GitHub #23 (CLOSED), #46 (OPEN), #27 (OPEN), #92 (OPEN) |
| Numeración (d-11 reservado) | `frontend/docs/issues/issue_d-10_trazabilidad_radial.md:545` |

## 12. Pendientes para la serie (d-13+; NO en este issue)

- d-11 (limpieza de componentes muertos tras d-10) ya está integrado y cerrado (PR #96,
  2026-12-15); este issue no lo consume.
- Auth/usuarios/JWT/Supabase Auth + ownership y RLS: pospuesto (D-6); si se retoma, va en
  issue propio y afecta también a generaciones.
- Reutilizar un documento subido para una nueva generación (GitHub #46).
- `q`/`sort` en `GET /documents` y `generations_count` en `Document` si el volumen (> 100) o
  el bloqueo preventivo del borrado lo justifican: cambio de contrato, issue aparte.
- Descargas de generaciones reales en backend (GitHub #27/#92; `d-07-v2` está ✅ cerrado): sin
  relación con este issue.
- Vista previa/miniaturas de PDF/DOCX si se pide.
- Limitar o trocear la selección múltiple si el ZIP en memoria se vuelve pesado.
- Corregir la desambiguación de nombres dentro del ZIP cuando un nombre original ya ocupa el
  sufijo que tocaría (`a.txt`, `a.txt`, `a (2).txt` → hoy `a (2) (2).txt`; debería ser
  `a (3).txt`). Límite documentado en §9; no bloquea la descarga (nombres únicos).

## 13. Estado de implementación

**Fecha:** 2026-12-15 · **Rama:** `issue_d-12` (desde `origin/main`, `aafa4d1`) ·
**Commits:** `03e77df` backend (endpoint + error + `openapi.yaml` + tests) · `fce876c` frontend
(helper binario + feature `documents` + ruta/nav) · el commit siguiente actualiza este documento.
El `.md` ya estaba en `main`, así que no hizo falta commit de docs base (§7.1).

**Decisiones §8 (todas con la recomendación):** O-1 no se toca `main.py`/CORS (se guarda con el
`filename` de la fila) · O-2 `formatSize` extraído a `shared/utils/formatFileSize.ts` y usado
por `DocumentUploadCard` · O-3 ZIP con los que llegaron + aviso de los fallidos; si fallan
todos, error y no se guarda nada · O-4 `/documents` · O-5 tamaños `[5, 10]` (por defecto 5,
como Resultados).

### Contraste de §2 con el árbol vivo (`aafa4d1`)

Sin diferencias de comportamiento. Solo cambian números de línea en `api/errors.py`:
`_STATUS_BY_ERROR` está en `:28-39` (§2.2/§5.1 dicen `:27-37`) y el handler en `:78-83` (dicen
`:76-81`). El resto de refs (rutas, servicio, fake de Storage, seed sin objeto, `openapi.yaml`,
`ErrorDetail.code`, `formatSize`, rutas y nav) coincide.

### Archivos tocados

`git show --stat 03e77df` (backend):

```
 backend/ai_service/api/errors.py           |  3 +
 backend/ai_service/api/routes/documents.py | 42 ++++++++++++++
 backend/ai_service/services/documents.py   | 10 +++-
 backend/docs/openapi.yaml                  | 56 +++++++++++++++++++
 backend/tests/test_documents_api.py        | 89 ++++++++++++++++++++++++++++++
 5 files changed, 199 insertions(+), 1 deletion(-)
```

`git show --stat fce876c` (frontend):

```
 frontend/src/app/DocumentsRoute.tsx                |  13 +
 frontend/src/app/lazyRoutes.tsx                    |   4 +
 frontend/src/app/navigation.tsx                    |   7 +
 frontend/src/app/paths.ts                          |   1 +
 frontend/src/app/routes.tsx                        |   2 +
 .../components/ConfirmDeleteDocumentDialog.tsx     | 149 ++++++++
 .../components/ConfirmDownloadDocumentsDialog.tsx  | 104 +++++
 .../documents/components/DocumentTypeIcon.tsx      |  17 +
 .../documents/components/DocumentsTableCard.tsx    | 417 +++++++++++++++++++++
 frontend/src/features/documents/constants.ts       |  13 +
 .../documents/hooks/useDocumentDownload.ts         |  81 ++++
 .../src/features/documents/hooks/useDocuments.ts   |  80 ++++
 frontend/src/features/documents/index.ts           |   7 +
 .../src/features/documents/pages/DocumentsPage.tsx | 244 ++++++++++++
 .../documents/services/documentsService.ts         |  59 +++
 frontend/src/features/documents/types.ts           |  19 +
 .../src/features/documents/utils/documentsZip.ts   |  46 +++
 frontend/src/features/documents/utils/messages.ts  |  28 ++
 .../generation/components/DocumentUploadCard.tsx   |   8 +-
 frontend/src/shared/api/http.ts                    |  31 ++
 frontend/src/shared/api/index.ts                   |   2 +-
 frontend/src/shared/utils/formatFileSize.ts        |   5 +
 22 files changed, 1330 insertions(+), 7 deletions(-)
```

«No se toca» intacto: sin cambios en `schema.sql`, `repositories/**`, `services/generations.py`,
`routes/generations.py`, `pipeline/**`, `clients/storage.py`, `clients/supabase_storage.py`,
`core/errors.py`, `main.py`, `features/history/**`, `features/generation/**` salvo
`DocumentUploadCard.tsx` (O-2), `saveBlob.ts`, `formatDateTime.ts`, `textSearch.ts`,
`LegacyRedirects.tsx`; sin dependencias nuevas (`fflate` con import dinámico).

### Desviaciones y detalles respecto al diseño

- **Archivos extra dentro de `features/documents/`** (carpeta nueva de §6): `constants.ts`
  (`DOCUMENTS_LIMIT`, tamaños de página, etiquetas de tipo) y `utils/messages.ts` (mensajes de
  descarga/borrado). `utils/documentsZip.ts` se separó como §6 permitía.
- **DTO duplicado** en `documentsService.ts` (opción de §5.2) para no ampliar la API pública de
  `features/generation`.
- **Acciones de fila** actúan solo sobre esa fila; las acciones sobre la selección van en la
  barra («Descargar (N)» / «Eliminar (N)»). «Descargar (1)» con un solo seleccionado descarga
  directo, sin diálogo.
- **ZIP:** la deduplicación de nombres ignora mayúsculas (`Nombre.TXT` → `Nombre (3).TXT` si ya
  hay `nombre.txt` y `nombre (2).txt`) para que no se pisen al descomprimir en Windows; las
  barras del nombre se cambian por `_`. El diálogo de descarga múltiple muestra el tamaño total.
- **Borrado:** si algunos se eliminan y otros no, se quitan de la selección los eliminados, la
  lista se actualiza al instante (`mutate`) y se revalida (`reload`); el diálogo queda con los
  fallidos y, si hubo algún 409, con la ayuda de Resultados.
- **Descarga:** un 404 en cualquier descarga recarga la lista. Al salir de la vista se aborta la
  descarga en curso.
- **Backend:** el `200` de la ruta declara en FastAPI los tres `Content-Type`; `/openapi.json`
  expone `downloadDocument` con `200, 400, 404, 422, 500, 502` (el 422 lo añade FastAPI a todas
  las rutas con parámetros, como en las existentes; la API real responde 400).

### Backend — pytest

`venv/Scripts/python.exe -m pytest tests/test_documents_api.py tests/test_contract.py tests/test_contracts.py -q`:

```
.................................................................        [100%]
209 passed in 5.67s
```

Suite completa `venv/Scripts/python.exe -m pytest -q`:

```
........................................................................ [ 57%]
........................................................................ [ 66%]
........................................................................ [ 74%]
........................................................................ [ 82%]
........................................................................ [ 91%]
........................................................................ [ 99%]
.....                                                                    [100%]
869 passed, 15 deselected in 76.26s (0:01:16)
```

(Los 15 deseleccionados son las capas gated de integración que `pytest.ini` excluye por defecto,
D-F8-2; no se tocaron.) Tests nuevos en `test_documents_api.py` (9 casos en 6 funciones): bytes y
`Content-Type`/`Content-Length` para txt/pdf/docx; `Content-Disposition` simple; nombres con
acentos y con emoji (ASCII, fallback saneado, `filename*` decodifica al original); 404/400; 502
con el seed sin objeto y con `download` del fake parcheado para lanzar
`StoredDocumentUnavailable` (envelope `{error:{code,message,details}}`).

### Frontend — `npm run lint`

```
> generatecases@0.0.0 lint
> eslint .
```

(exit 0, sin avisos ni errores).

### Frontend — `npm run build`

```
> generatecases@0.0.0 build
> tsc -b && vite build

vite v8.3.4 building client environment for production...
transforming...
✓ 830 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.81 kB │ gzip:   0.39 kB
dist/assets/traceability-2lQ3D9LQ.css          17.41 kB │ gzip:   3.67 kB
dist/assets/textSearch-DH7MpOtE.js              0.21 kB │ gzip:   0.18 kB
dist/assets/HistoryRoute-CTA-bgMp.js            0.23 kB │ gzip:   0.19 kB
dist/assets/ExecutionDetailRoute-JtcijlMK.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-DG9mjj4_.js          0.32 kB │ gzip:   0.24 kB
dist/assets/saveBlob-Ch_XW-tm.js                0.34 kB │ gzip:   0.26 kB
dist/assets/rolldown-runtime-WkwZ5CU-.js        0.59 kB │ gzip:   0.36 kB
dist/assets/statusConfig-DaxwMeqJ.js            0.71 kB │ gzip:   0.31 kB
dist/assets/useAsyncData-CljwpTTY.js            3.87 kB │ gzip:   1.75 kB
dist/assets/stageProgress-EUfuGZV-.js           8.70 kB │ gzip:   3.64 kB
dist/assets/browser-COvFJyPI.js                 9.29 kB │ gzip:   4.66 kB
dist/assets/GenerationsRoute-EdB4uKrQ.js       14.53 kB │ gzip:   5.38 kB
dist/assets/DocumentsRoute-CQiWRcGu.js         17.30 kB │ gzip:   6.07 kB
dist/assets/history-CePcHSNC.js                21.34 kB │ gzip:   7.22 kB
dist/assets/index-C7R_RM8b.js                  23.34 kB │ gzip:   8.42 kB
dist/assets/generation-BZAgxO0t.js             31.49 kB │ gzip:   9.86 kB
dist/assets/vendor-react-BHoNP8NK.js          312.54 kB │ gzip:  98.70 kB
dist/assets/vendor-mui-Du1tyybC.js            369.65 kB │ gzip: 113.85 kB
dist/assets/traceability-DFwG4G7D.js          483.69 kB │ gzip: 153.50 kB

✓ built in 1.43s
```

La vista sale en su propio chunk lazy (`DocumentsRoute-*.js`, ~17 KB); `fflate` sigue fuera del
chunk de la vista por el import dinámico.

### Verificación fuera del navegador (2026-12-15)

**Humo HTTP** contra el backend real de la rama arrancado en memoria (uvicorn con los mismos
repositorios en memoria y el Storage falso de la suite, puerto 8765):

- Subida de `Requisitos_versión_ñ.pdf` (≈300 KB binario) → descarga `200`,
  `content-type: application/pdf`, `content-length: 300009`,
  `content-disposition: attachment; filename="Requisitos_version_n.pdf"; filename*=UTF-8''Requisitos_versi%C3%B3n_%C3%B1.pdf`;
  sha256 del original y del descargado idénticos (`ba57058a39429987…`).
- uuid inexistente → `404`; `no-uuid` → `400 VALIDATION_ERROR`.
- Documento con una generación (`POST /generations` 202) → `DELETE` `409 DOCUMENT_IN_USE`
  con «El documento tiene generaciones asociadas y no puede eliminarse.» y `generation_ids`.
- Documento sin generaciones → `DELETE` `204`; la descarga posterior da `404`.

**ZIP** (`utils/documentsZip.ts` ejecutado con Node 22 y el `fflate` del proyecto):
`uniqueEntryNames(["nombre.txt","nombre.txt","Nombre.TXT","nombre (2).txt","a/b\\c.pdf","sin_ext","sin_ext",".env"])`
→ `nombre.txt, nombre (2).txt, Nombre (3).TXT, nombre (2) (2).txt, a_bc.pdf, sin_ext, sin_ext (2), .env`
(el regex `/[\\/]+/g` colapsa separadores consecutivos en un solo `_`);
`documentsZipName(3, 2026-12-15 09:05)` → `documentos_3_20261215-0905.zip`; un ZIP con dos
`Requisitos_versión_ñ.pdf` se descomprime como `Requisitos_versión_ñ.pdf` y
`Requisitos_versión_ñ (2).pdf` con su contenido respectivo.

### Revisión en sesión nueva (2026-12-15)

Re-ejecutado en la rama `issue_d-12` (`a8b0270`), sin tocar el código:

- Backend: `venv/Scripts/python.exe -m pytest tests/test_documents_api.py tests/test_contract.py
  tests/test_contracts.py -q` → `209 passed`; suite completa `venv/Scripts/python.exe -m pytest
  -q` → `869 passed, 15 deselected`. Coincide con lo declarado arriba.
- Frontend: `npm run lint` sin errores; `npm run build` con 830 módulos y los mismos chunks
  (incluido `DocumentsRoute-CQiWRcGu.js`, 17.30 kB).
- Diff acotado a §6; «No se toca» intacto salvo `DocumentUploadCard.tsx` por O-2; sin cambios en
  `package.json` ni dependencias nuevas.
- Checklist manual §7 (ítems 1-4, 6, 7, 10-13) verificado en navegador con el `dist` real y un
  mock de la API en el mismo origen, sin tocar Supabase: 4.º ítem «Documentos» y activo;
  `/documents` directa y `/no-existe` → `/`; listado con iconos, tipo, tamaño y fecha; buscador
  («1 de 8», vacío y limpiar); paginación 1–5 / 6–8; vacío con «Ir a Nueva generación» → `/`;
  descarga individual 200 y 502 con mensaje comprensible; descarga múltiple con diálogo y ZIP
  `documentos_2_AAAA...zip`; eliminar 204; 404 tratado como ya eliminado; 409 con el mensaje
  del backend y la ayuda de Resultados dentro del diálogo; lote mixto (2 borrados de 3, queda
  solo el bloqueado); doble clic = una sola petición; error + «Reintentar»; aviso de total
  `> 100` («5 de 150»). El recorrido con tabulador (ítem 13) no se automatizó: queda para la
  revisión visual.
- ZIP con duplicados/acentos re-verificado con Node: mismos nombres que arriba (corregido
  `a_bc.pdf`).

### Integración con main

La rama nace de `aafa4d1`; `origin/main` ya está en `cd67e9b` (PR #95 d-02 y PR #96 d-11).
`git merge-tree HEAD origin/main` reporta conflicto en
`frontend/src/features/generation/components/DocumentUploadCard.tsx`: `main` lo reescribió para
el arranque cancelable (d-02) y esta rama solo añadió `formatFileSize` (O-2). Resolución:
conservar la versión de `main`, mantener `import { formatFileSize }` y reemplazar `formatSize`
por `formatFileSize` en la línea del tamaño; luego repetir `npm run lint` y `npm run build`.
d-11 no rompe nada que use la vista `documents` (retiró `DifferenceValue` y `metricFormat`, sin
consumidores en la feature).

**Hecho (2026-12-15).** `git merge origin/main` (`cd67e9b`) sobre `7f806cb`: el único conflicto
fue el bloque de imports de `DocumentUploadCard.tsx` (el resto se fusionó solo). Se conservó la
versión de `main` (d-02) con `import { formatFileSize } from '@/shared/utils/formatFileSize';`
junto a `BaseCard` y `formatFileSize(file.size)` en la línea del tamaño. `git diff origin/main`
sobre ese archivo queda en el import, la línea del tamaño y la eliminación del `formatSize` local.

`npm run lint` sobre el árbol fusionado:

```
> generatecases@0.0.0 lint
> eslint .
```

(exit 0, sin avisos ni errores).

`npm run build` sobre el árbol fusionado (exit 0):

```
✓ 830 modules transformed.
dist/assets/HistoryRoute-Bw6RNPln.js            0.23 kB │ gzip:   0.19 kB
dist/assets/ExecutionDetailRoute-BYi18H2A.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-DvkkLQzi.js          0.32 kB │ gzip:   0.23 kB
dist/assets/stageProgress-BOOAHrnY.js           8.70 kB │ gzip:   3.64 kB
dist/assets/GenerationsRoute-CocnIqXk.js       14.53 kB │ gzip:   5.37 kB
dist/assets/DocumentsRoute-G4Qp3qbj.js         17.30 kB │ gzip:   6.07 kB
dist/assets/history-CxsOwWBZ.js                21.34 kB │ gzip:   7.22 kB
dist/assets/index-zSlmuNtJ.js                  25.78 kB │ gzip:   9.22 kB
dist/assets/generation-Dp870Nlr.js             31.49 kB │ gzip:   9.86 kB
✓ built in 3.20s
```

(Extracto: el resto de los assets sale con el mismo nombre y tamaño que en el build de arriba.)

Siguen siendo 830 módulos, pero el chunk de la vista se llama `DocumentsRoute-G4Qp3qbj.js` en lugar
de `DocumentsRoute-CQiWRcGu.js`. Se comprobó que el contenido es el mismo: se reconstruyó `7f806cb`
en un worktree aparte (vuelve a dar `CQiWRcGu`) y se compararon los dos chunks. La única línea
distinta es el import de `./index-C7R_RM8b.js` → `./index-zSlmuNtJ.js`; `index` creció
(23.34 → 25.78 kB) por d-02. El código de la vista no cambia; solo cambia el hash que hereda.
### Revisión y cierre (2026-12-24)

El responsable probó la vista «Documentos» en local y confirmó en chat que funciona como se
espera (2026-12-24). La implementación ya estaba en `main` (PR #99, desde `issue_d-12-v2`); la
segunda iteración de la vista es d-12-v2 (✅). Este cierre es documental: cabecera a ✅, §10
marcado y sin cambios de código. Los límites conocidos siguen en §9 y los pendientes de la
serie en §12 (desambiguación de nombres en el ZIP, `q`/`sort` en `GET /documents`, auth/RLS);
ninguno bloquea el cierre. La rama de cierre solo toca este `.md` y el de d-12-v2.
