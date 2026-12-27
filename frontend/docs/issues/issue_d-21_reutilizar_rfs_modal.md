# Issue d-21 — Reutilizar los mismos RF al generar con la configuración opuesta

> **Estado:** ✅ cerrado (2026-12-27): revisión y prueba del responsable en local, conformes; ajuste
> de revisión del 2026-12-27 (D-8, §13.4) y cierre en §13.5. Implementación mergeada en `main` con
> la PR #174 (`5d2ce00`); evidencia en §13.
> **Rama:** este `.md` vive en la rama de docs `analisis/issue-46-reutilizar-rfs` (base
> `origin/main` `b765dad`) y se mergea a `main` antes de implementar. La implementación va en
> una rama `issue_d-21` creada **desde `issue_f12-02`** (rama apilada: F12-02 puede estar aún
> en revisión), no desde `main`. Cuando F12-02 se mergee, `issue_d-21` se rebasa sobre `main`
> y se deja para revisión visual del responsable. Detalle en §7.3.
> **Numeración:** d-21. **NO consume** d-20 (ya en `main`) ni los números anteriores; el
> siguiente libre es d-22. Comprobado el 2026-12-24 en todas las ramas remotas
> (`git ls-tree --name-only origin/<rama> frontend/docs/issues/`) y en GitHub: no existe d-21.
> **Prioridad:** media-alta — cierra el flujo de ablación pedido en GitHub #46 junto con
> F12-02; sin el modal, el usuario no sabe que puede comparar con los mismos RF y el backend
> no recibe `reuse_from_generation_id`.
> **Depende de:** F12-02 (backend) 🔲 — campo `reuse_from_generation_id` en
> `POST /api/v1/generations`, validación y copia de P1/P2. No se puede implementar contra el
> backend real hasta que la rama `issue_f12-02` exista; no se simula el endpoint. El issue de
> backend es `backend/docs/prompts_fases/Fase 12/issue_f12-02_reutilizar_rfs_entre_generaciones.md`.
> **Tipo:** frontend (hash SHA-256 en navegador, detección con listados existentes, modal,
> estados de arranque, servicios y tests); sin cambios backend, sin dependencias nuevas.
> **Relacionado en GitHub:** **#46** (OPEN, «Reutilizar documento subido con otra
> configuración») y su comentario sobre la ablación con los mismos RF.
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar sobre `main` `b765dad` el
> 2026-12-24. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Al pulsar **«Generar casos de prueba»** en Nueva generación, el SPA debe detectar si el
archivo elegido tiene **el mismo contenido** que un documento ya subido y existe una
generación de ese documento con la **configuración opuesta** (con agrupación semántica si el
interruptor está apagado, o sin agrupación si está encendido), P2 completada y al menos 1 RF.
Si existe, mostrar un modal antes de subir o crear la generación:

- **Reutilizar RF** → crea la generación sobre el documento ya registrado (sin `POST
  /documents`) con `reuse_from_generation_id` apuntando a esa generación origen; el backend
  copia P1/P2 y ejecuta solo lo que falta (P3–P6 con agrupación; P5–P6 sin agrupación).
- **Generar todo de nuevo** → crea la generación normal sobre el mismo documento existente,
  sin `reuse_from_generation_id`; P1 y P2 se ejecutan completos y los RF pueden ser distintos.
- **Cancelar** (o Escape/backdrop) → no crea nada.

Si no hay generación de la configuración opuesta pero el documento **sí** tiene una con la
**misma configuración** (P2 completada y al menos 1 RF), el SPA avisa antes de crear con el
modal «Ya existe una generación con esta configuración»: **Generar de nuevo** crea otra
generación sobre el mismo documento (sin `reuse_from_generation_id`, P1 y P2 se ejecutan de
nuevo) y **Cancelar**/Escape/clic fuera no crea nada. Si existen candidatas de ambas
configuraciones, prevalece el modal de reutilización (D-2 y D-8, §5.5).

La identidad es el **contenido del archivo** (SHA-256 de los bytes), no el nombre ni la
extensión: el navegador calcula el hash con Web Crypto y lo compara con el `checksum` que ya
devuelve `GET /documents`. Si no hay coincidencia de contenido o no hay ninguna generación
elegible (ni opuesta ni de la misma configuración), el flujo actual (subir con d-17 y crear)
queda igual. Si el hash o la detección fallan por una
causa no cancelada, no se bloquea la generación: se sigue por el flujo actual.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `b765dad` el 2026-12-24.

### 2.1 El arranque actual siempre sube un documento nuevo

- `GenerationPage` guarda `file` y `semanticGrouping` (por defecto `true`) y en
  `handleSubmit` llama a `generation.start({ file, semanticGrouping })`
  (`frontend/src/features/generation/pages/GenerationPage.tsx:24-54`; pasa `phase`,
  `onSubmit`, `semanticGrouping` a `DocumentUploadCard` en `:103-113`). El botón visible es
  «Generar casos de prueba» (`DocumentUploadCard.tsx:105-110,328-354`).
- `useStartGeneration.start` (`frontend/src/features/generation/hooks/useStartGeneration.ts:108-154`)
  tiene fases `idle | uploading | creating | cancelling` (`:9`): sube el archivo con
  `generationService.uploadDocument` (`:120-123`) y después crea la generación con
  `generationService.createGeneration(documentId, { semanticGrouping }, signal)` (`:127-131`).
  La subida se parte en dos pasos para limpiar el documento si se cancela (`cleanupDocument`,
  `:54-64`; `handleCancelled`, `:89-106`).
- `generationService.uploadDocument` (`frontend/src/features/generation/services/generationService.ts:45-52`)
  consulta los nombres ya subidos con `documentService.listDocumentFilenames` y renombra
  duplicados con `(1)`, `(2)`… (d-17) antes del `POST /documents`; el `File` resultante se
  manda tal cual en `FormData` (`documentService.uploadDocument`,
  `frontend/src/features/generation/services/documentService.ts:48-54`).
- `createGeneration` (`generationService.ts:63-80`) envía solo `{ document_id, configuration:
  { semantic_clustering_enabled } }`; `CreateGenerationRequestDto`
  (`frontend/src/features/generation/services/generationDto.ts:88-93`) no tiene campo de
  reutilización. El backend `POST /generations` tampoco lo acepta todavía (F12-02).
- La generación recién creada no navega: `onStarted` recarga «Generaciones recientes»
  (`GenerationPage.tsx:35-45,51-54`).

### 2.2 Qué datos hay para detectar por contenido

- El backend calcula `checksum = sha256(data).hexdigest()` al subir
  (`backend/ai_service/services/documents.py:74`) y `GET /documents` devuelve por cada
  documento `id`, `filename`, `file_type`, `size_bytes`, `checksum`, `uploaded_at`
  (`backend/ai_service/schemas/documents.py:14-22`; `backend/ai_service/api/routes/documents.py:42-49`).
- En el frontend, `documentService.ts` de la feature generation solo declara `DocumentDto` con
  `id/filename/checksum/...` pero `listDocumentFilenames` descarta todo salvo `filename`
  (`frontend/src/features/generation/services/documentService.ts:8-22,31-45`); pagina con
  `limit=100` hasta `pagination.total`. La vista Documentos tiene su propio
  `frontend/src/features/documents/services/documentsService.ts:1-46` con `checksum`, pero
  no debe importarse desde generation (arrastraría la página y el chunk).
- `GET /generations?document_id=&limit=&offset=` (`generationService.ts:83-94,125-135`)
  devuelve `GenerationDto` con `configuration.semantic_clustering_enabled`, `stages`
  (`status`, `runtime_info`), `summary` y `document_id`
  (`frontend/src/features/generation/services/generationDto.ts:30-75`). El mapeo los expone en
  `Generation`: `semanticGrouping`, `stages` con `runtimeInfo`, `summary`
  (`frontend/src/features/generation/services/generationMappers.ts:70-118`;
  `frontend/src/features/generation/types.ts:28-50,60-83`). P2 escribe
  `runtime_info.requirements_count` (`backend/ai_service/pipeline/stages/p2_requirements.py:134-149`)
  y, si la generación terminó, `summary.requirementsCount` está mapeado
  (`generationMappers.ts:49-57`).
- `formatDateTime` (`frontend/src/shared/utils/formatDateTime.ts:1-10`) y los estilos de modal
  compartidos (`frontend/src/shared/components/dialogStyles.ts:1-7`) ya se usan en
  `GenerationDownloadDialog` (`frontend/src/features/generation/components/GenerationDownloadDialog.tsx:208-225`);
  el modal nuevo debe seguir ese patrón MUI `Dialog` + `DialogTitle`/`Content`/`Actions`, sin
  `Chip` ni colores propios.

### 2.3 Restricciones del repo que la implementación debe respetar

- **Tests y cobertura:** vitest con umbrales globales 95/90/95/95
  (`frontend/vitest.config.ts:10-29`); la CI `Frontend CI/CD` corre `lint`, `build`,
  `perf:check` y `test:coverage` (`.github/workflows/frontend-ci.yml:52-65`). Los archivos
  nuevos llevan tests para no bajar el umbral.
- **Presupuesto:** 250 kB gzip inicial y 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-35`). La ruta `/` (`GenerationPage`) ya está en la
  carga inicial (`frontend/src/app/routes.tsx:37`; `GenerationRoute.tsx:1-10`); el modal no
  debe arrastrar `features/documents` ni librerías nuevas; se importa directo (sin barrel).
- **Sin dependencias nuevas:** el hash usa `crypto.subtle.digest("SHA-256", …)` nativo. En
  contextos no seguros donde `crypto.subtle` no exista, el helper devuelve `null` y se sigue
  el flujo actual (fallback).
- **Idioma y accesibilidad:** textos visibles en español; diálogo MUI con `aria-labelledby`,
  foco gestionado por MUI; `aria-busy` del formulario ya lo maneja `DocumentUploadCard`
  (`:172`); no añadir errores de consola.
- **No simular el endpoint:** `reuse_from_generation_id` solo se envía cuando el backend de
  F12-02 está disponible (rama `issue_f12-02`); no hay mock de `POST /generations` en el
  flujo real.

### 2.4 Comportamiento de d-17 que se conserva

- El renombrado de nombres duplicados antes de subir (`generationService.ts:45-52`) sigue
  vigente en el camino de respaldo (sin candidata o fallo de detección). Cuando hay candidata
  y el usuario acepta o rechaza, **no se sube** documento nuevo: se usa el `documentId` de la
  generación origen (mismo contenido); el nombre visible es el del documento ya registrado.

## 3. Objetivos medibles

1. `sha256Hex(file): Promise<string | null>` devuelve el SHA-256 hex en minúsculas de los bytes
   del archivo (64 caracteres) usando `crypto.subtle.digest`; devuelve `null` si Web Crypto no
   está disponible o falla la lectura; no mira nombre ni extensión. Un archivo renombrado con
   los mismos bytes da el mismo hash; bytes distintos dan hash distinto.
2. `selectReuseCandidate(generations, desiredSemanticGrouping)` (función pura) devuelve la
   generación elegible más reciente (`createdAt` mayor) con:
   `semanticGrouping !== desiredSemanticGrouping`, etapa `p2` en estado `completed` y conteo de
   RF > 0 (`summary.requirementsCount`, o si no hay summary, `p2.runtimeInfo.requirements_count`).
   Ignora misma configuración, P2 pendiente/en ejecución/fallida/cancelada, 0 RF y
   generaciones sin etapa P2; si no hay ninguna devuelve `null`. No muta la entrada.
   `isDuplicateCandidate` / `selectDuplicateCandidate` aplican la misma regla con
   `semanticGrouping === desiredSemanticGrouping` (misma configuración): la más reciente con P2
   `completed` y ≥1 RF, o `null`.
3. `documentService.listDocumentRefs(signal)` pagina `GET /documents?limit=100&offset=…` hasta
   `pagination.total` y devuelve `{ id, filename, checksum }[]` de todos los documentos (corta
   si una página viene vacía), pasando el `signal`. `listDocumentFilenames` sigue existiendo
   con el mismo contrato y tests (deriva de refs o mantiene su paginación).
4. `generationService.findReuseOffer(file, semanticGrouping, signal)`:
   - calcula el hash; si es `null` devuelve `null` sin más peticiones;
   - busca documentos con `checksum === hash`; si no hay, devuelve `null` sin pedir
     generaciones;
   - para los documentos coincidentes pagina `GET /generations?document_id=…&limit=100&offset=…`
     y elige primero candidata con `selectReuseCandidate` (configuración opuesta) y, si no hay,
     con `selectDuplicateCandidate` (misma configuración);
   - devuelve un `ReuseOffer` con `kind` (`"reuse"` si es la opuesta, `"duplicate"` si es la
     misma), `sourceGenerationId`, `sourceDocumentId` (el `documentId` de la candidata),
     `sourceCreatedAt`, `sourceSemanticGrouping`, `requirementsCount` y `documentName`; o `null`
     si no hay ninguna.
   - los errores no abortados se propagan para que el hook haga fallback; los `AbortError` se
     propagan para cancelar.
5. `createGeneration(documentId, configuration, signal?, reuseFromGenerationId?)` envía
   `reuse_from_generation_id` **solo** cuando se pasa; sin él el cuerpo es idéntico al actual.
6. En el hook/página, si hay oferta:
   - no se llama a `uploadDocument`/`POST /documents` ni a `createGeneration` hasta que el
     usuario decida;
   - la fase muestra «Comprobando documento…» mientras se busca y el formulario queda
     bloqueado; con la oferta se abre el modal;
   - **Reutilizar RF** envía un único `POST /generations` con el `document_id` de la oferta,
     `configuration.semantic_clustering_enabled` deseado y `reuse_from_generation_id` =
     `sourceGenerationId`;
   - **Generar todo de nuevo** envía un único `POST /generations` con el mismo `document_id` y
     configuración deseados, **sin** `reuse_from_generation_id`;
   - con oferta `duplicate` (misma configuración) el modal solo ofrece **Cancelar** y **Generar de
     nuevo**: confirmar envía un único `POST /generations` con el `document_id` de la oferta y la
     configuración deseada, **sin** `reuse_from_generation_id` (aceptar nunca lo envía con
     `kind: "duplicate"`); Cancelar no crea nada;
   - **Cancelar**/Escape/backdrop aborta sin crear generación ni subir nada; se vuelve a `idle`
     y se puede reintentar; el doble clic sigue bloqueado por `inFlight`.
7. Fallbacks: si `sha256Hex` devuelve `null`, si `GET /documents` falla (no abortado), si la
   búsqueda de generaciones falla (no abortada) o no hay oferta, se ejecuta el flujo actual
   (subida con d-17 + creación sin reutilización) y no se muestra modal. Un fallo de
   `POST /generations` con `REUSE_SOURCE_NOT_FOUND` o `REUSE_SOURCE_INVALID` muestra un mensaje
   específico y permite reintentar sin reutilizar; `DOCUMENT_NOT_FOUND` conserva su mensaje.
8. Cancelación sobre documento existente: si se cancela mientras se está creando sobre un
   documento que ya existía (oferta aceptada o rechazada), **no** se llama a
   `DELETE /documents/{id}`. Se comprueba si apareció una generación nueva para ese documento:
   si apareció, se muestra el aviso existente «La ejecución ya se había registrado…» y se
   llama a `onRegisteredAfterCancel`; si no apareció, «Cancelada. No se guardó nada.»; si no
   se puede comprobar, aviso de advertencia y se recarga recientes.
9. Modal accesible: título «Reutilizar los RF de una generación anterior» con oferta `reuse`,
   cuerpo con nombre del documento, configuración de la generación origen («con agrupación
   semántica» / «sin agrupación semántica»), fecha formateada y número de RF; botones exactos
   «Cancelar», «Generar todo de nuevo» y «Reutilizar RF». Con oferta `duplicate` el título es «Ya
   existe una generación con esta configuración», la segunda frase dice que al generar de nuevo
   P1 y P2 se ejecutan otra vez y los RF pueden ser distintos, y los botones exactos son
   «Cancelar» y «Generar de nuevo» (sin «Reutilizar RF»). En ambos: Escape y clic en backdrop
   equivalen a Cancelar; foco inicial en «Cancelar»; `aria-labelledby` apunta al título. No se
   renderiza si no hay oferta.
10. Tests, lint, build, cobertura y presupuesto verdes; los tests existentes de generación
    pasan sin romper d-17 (solo se ajustan mocks donde aparezca el nuevo servicio/llamada).

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/utils/fileChecksum.ts` (nuevo) y
  `frontend/src/features/generation/utils/reuseCandidate.ts` (nuevo).
- `frontend/src/features/generation/services/documentService.ts` (listado con checksum;
  mantener `listDocumentFilenames`), `generationService.ts` (búsqueda de oferta, listado
  paginado por documento, campo opcional en `createGeneration`), `generationDto.ts`.
- `frontend/src/features/generation/hooks/useStartGeneration.ts` (fases de comprobación y
  espera de decisión, oferta, aceptar/rechazar/cancelar, cancelación segura sobre documento
  existente, mensajes de error nuevos).
- `frontend/src/features/generation/components/ReuseRequirementsDialog.tsx` (nuevo; dos
  variantes según `offer.kind`: reutilizar o aviso de misma configuración),
  `DocumentUploadCard.tsx` (etiquetas/spinner de las fases nuevas), `GenerationPage.tsx`
  (render del modal y conexión con el hook).
- Tests nuevos/ampliados de §7.1.

**Fuera**

- Backend, `openapi.yaml`, `schema.sql`, endpoint de detección o cambios en
  `POST /generations` (son F12-02).
- Subir o no el documento cuando no hay candidata: se mantiene el flujo actual de d-17; no se
  reutiliza el documento existente si no hay modal (solo se evita la subida cuando hay oferta:
  reutilización o aviso de misma configuración).
- Comparar texto extraído entre formatos distintos (PDF vs DOCX vs TXT); la identidad es el
  archivo byte a byte.
- Cambios en `features/documents/**` (no importar su barrel ni su servicio), en la vista de
  Documentos, en Resultados/Historial/Trazabilidad, en la descarga o en el pipeline.
- Cambios en el renombrado d-17 (`nextAvailableFilename.ts`, `generationService.uploadDocument`),
  en la validación de archivos de `DocumentUploadCard` (`validateFile`) o en el límite de
  20 MB.
- Polling, SSE o navegación tras crear: sigue igual (`onStarted` refresca recientes).

## 5. Diseño

### 5.1 Utilidades puras

- `frontend/src/features/generation/utils/fileChecksum.ts`:

  `export async function sha256Hex(file: File): Promise<string | null>`

  Comprueba `globalThis.crypto?.subtle?.digest`; si no existe devuelve `null`. Lee
  `await file.arrayBuffer()`, calcula `digest("SHA-256", buffer)`, convierte el `Uint8Array` a
  hex minúsculas (`[...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("")`).
  Si `file.arrayBuffer()` o el digest lanzan, devuelve `null` (el hook hace fallback). No usa
  el nombre ni la extensión; un archivo renombrado con los mismos bytes tiene el mismo hash.
  (Prueba conocida: SHA-256 de `"hola"` = `b221d9dbb083a7f33428d7c2a3c3198ae925614d70210e28716ccaa7cd4ddb79`.)

- `frontend/src/features/generation/utils/reuseCandidate.ts`:

  ```ts
  export type OfferKind = "reuse" | "duplicate";

  export interface ReuseOffer {
    kind: OfferKind;
    sourceGenerationId: string;
    sourceDocumentId: string;
    sourceCreatedAt: string | Date;
    sourceSemanticGrouping: boolean;
    requirementsCount: number;
    documentName: string;
    knownGenerationIds: string[];
  }

  export function requirementsCount(generation: Generation): number;
  export function isReuseCandidate(generation: Generation, desiredSemanticGrouping: boolean): boolean;
  export function selectReuseCandidate(generations: Generation[], desiredSemanticGrouping: boolean): Generation | null;
  export function isDuplicateCandidate(generation: Generation, desiredSemanticGrouping: boolean): boolean;
  export function selectDuplicateCandidate(generations: Generation[], desiredSemanticGrouping: boolean): Generation | null;
  ```

  `requirementsCount` usa `generation.summary?.requirementsCount` si existe; si no, lee
  `generation.stages.find(s => s.id === "p2")?.runtimeInfo?.requirements_count` con
  `typeof === "number"` y finito; si no hay, `0`. `isReuseCandidate`: `semanticGrouping !==
  desired`, etapa P2 con `status === "completed"`, `requirementsCount > 0`;
  `isDuplicateCandidate`: la misma regla con `semanticGrouping === desired` (D-8). Los
  selectores ordenan por `new Date(createdAt).getTime()` descendente y devuelven la primera
  elegible (empate: orden de entrada estable; no mutan la lista). No usan `requirementsCount`
  de generaciones sin P2 completada. La UI llama con `desiredSemanticGrouping = semanticGrouping`
  actual.

### 5.2 Servicios

- `frontend/src/features/generation/services/documentService.ts`:
  - Añadir `DocumentRef = Pick<DocumentDto, "id" | "filename" | "checksum">` (o interfaz
    equivalente) y `listDocumentRefs(signal?: AbortSignal): Promise<DocumentRef[]>` con el
    mismo bucle de paginación que `listDocumentFilenames` (`:31-45`): `GET
    /documents?limit=100&offset=<n>`, corta si `items.length === 0` o
    `refs.length >= pagination.total`, pasa `signal`.
  - `listDocumentFilenames` puede implementarse como `(await listDocumentRefs(signal)).map(r
    => r.filename)` o conservar su implementación; sus tests actuales deben seguir pasando
    (una/dos páginas, corte en vacía, `signal`).
  - No cambiar `uploadDocument`/`deleteDocument`.
- `frontend/src/features/generation/services/generationService.ts`:
  - `createGeneration(documentId, configuration, signal?, reuseFromGenerationId?)`: construye
    el cuerpo actual y añade `reuse_from_generation_id: reuseFromGenerationId` solo si viene.
  - Añadir helper paginado (p. ej. `listGenerationsForDocument(documentId, signal?)`) que
    recorra `GET /generations?document_id=…&limit=100&offset=…` hasta `pagination.total`
    (mismo patrón que `listDocumentRefs`); `listByDocument` existente (`:83-94`, usado por la
    limpieza) no cambia su firma/comportamiento.
  - `findReuseOffer(file, semanticGrouping, signal)`: según §3.4. Para documentos con el
    mismo checksum, consultar sus generaciones (puede haber más de un documento legado con
    ese contenido); recolectar y llamar `selectReuseCandidate` (opuesta) y, si devuelve `null`,
    `selectDuplicateCandidate` (misma configuración); `kind = "reuse" | "duplicate"` según cuál
    la eligió (D-8); construir la oferta con los datos de la candidata; `sourceDocumentId = candidate.documentId`,
    `sourceGenerationId = candidate.id`, `sourceCreatedAt = candidate.createdAt`,
    `sourceSemanticGrouping = candidate.semanticGrouping`,
    `requirementsCount = requirementsCount(candidate)`, `documentName = candidate.documentName`.
    Propagar `AbortError`; cualquier otro error se deja subir para el fallback del hook.
  - `generationDto.ts`: `CreateGenerationRequestDto` añade
    `reuse_from_generation_id?: string`.
- No crear un servicio nuevo de documentos ni importar `@/features/documents`.

### 5.3 Hook `useStartGeneration`

- Ampliar `StartPhase` a `"idle" | "checking" | "awaiting_reuse" | "uploading" |
  "creating" | "cancelling"` (`useStartGeneration.ts:9`). `isCreating` (o el estado que use
  `GenerationPage`/`DocumentUploadCard`) debe considerar `checking`/`awaiting_reuse` como
  arranque en curso para bloquear el formulario y el doble envío; `DocumentUploadCard` añade
  `PHASE_LABELS` para `checking: "Comprobando documento…"` y `awaiting_reuse: "Esperando
  decisión…"` (`DocumentUploadCard.tsx:27-30,105-110`), y `showSpinner` incluye `checking`.
- Estado nuevo `reuseOffer: ReuseOffer | null` y acciones `acceptReuse()`, `rejectReuse()`,
  `cancelReuse()` (o nombres equivalentes; el hook devuelve `reuseOffer`, `acceptReuse`,
  `rejectReuse`). `start(input)`:
  1. Guardas actuales (`inFlight`, abort controller, `attemptRef`) y reset de
     error/notice/oferta.
  2. `setPhase("checking")`; `offer = await generationService.findReuseOffer(file,
     input.semanticGrouping, controller.signal)`.
     - Si `AbortError`/señal abortada: cancelar sin tocar nada (`NOTICE_NOTHING_SAVED`).
     - Si otro error: `offer = null` (fallback silencioso, como en d-17 con nombres).
  3. Si hay oferta: guardar en ref/estado (incluyendo `knownGenerationIds` del documento
     origen si se quiere para la cancelación; ver abajo), `setReuseOffer(offer)`,
     `setPhase("awaiting_reuse")`, mantener `inFlight=true` y `controllerRef` vivo; esperar
     a `acceptReuse`/`rejectReuse`/`cancel`. `start` puede resolver `null` mientras espera.
  4. Si no hay oferta: continuar con el flujo actual: `generationService.uploadDocument(file,
     signal)` (d-17) → `setPhase("creating")` → `createGeneration(documentId,
     { semanticGrouping }, signal)` sin reutilización; `onStarted`, cleanup y errores como
     hoy (`:120-151`).
- `acceptReuse()`: si no hay oferta o no se está en `awaiting_reuse`, no hace nada. Toma la
  oferta, limpia `reuseOffer`, `setPhase("creating")`, marca que el documento destino es
  **preexistente** (no se subió en este arranque) y llama a
  `createGeneration(offer.sourceDocumentId, { semanticGrouping }, signal,
  offer.sourceGenerationId)` **solo si `offer.kind === "reuse"`**; con una oferta `duplicate`
  nunca envía `reuse_from_generation_id` (D-8). En éxito: `onStarted?.(generation)` y limpieza
  final (`inFlight=false`, controller null, idle). En error: mapear con `startErrorMessage`,
  limpiar igual; el usuario puede reintentar (si vuelve a pulsar, se repite la detección; si
  quiere evitar el modal puede rechazar). `rejectReuse()` es «Generar todo de nuevo» (reuse) o
  «Generar de nuevo» (duplicate): hace lo mismo **sin** `reuse_from_generation_id` y sobre
  `offer.sourceDocumentId`.
- `cancel()`:
  - En `checking`/`awaiting_reuse`: abortar, limpiar oferta y refs, `setPhase("idle")`,
    `setNotice(NOTICE_NOTHING_SAVED)` (nada se subió ni se creó).
  - En `uploading`/`creating` con documento **subido en este arranque** (flujo actual):
    comportamiento actual (`cleanupDocument`, `:54-64,89-106`), sin cambios.
  - En `creating` con documento **preexistente** (aceptó o rechazó): abortar; **no** llamar a
    `documentService.deleteDocument`. Guardar el conjunto de ids de generaciones conocido para
    ese documento antes de crear (el listado de `findReuseOffer` ya lo trae; si se prefiere,
    `knownGenerationIds` se guarda en un ref al construir la oferta). Tras abortar, consultar
    las generaciones del documento con una petición nueva sin `signal`:
    - si aparece un `id` que no estaba en `knownGenerationIds` → nueva generación registrada:
      mostrar `NOTICE_ALREADY_REGISTERED` («La ejecución ya se había registrado y continúa en
      el servidor; aparecerá en Recientes.») y llamar a `onRegisteredAfterCancel?.()`;
    - si no aparece ninguno → `NOTICE_NOTHING_SAVED` («Cancelada. No se guardó nada.»);
    - si la comprobación falla → aviso de advertencia «Cancelada, pero no se pudo confirmar
      si la generación se registró.» y llamar a `onRegisteredAfterCancel?.()` para recargar
      recientes (definir el texto exacto como constante en el hook).
  - El `finally` actual (`:146-151`) sigue limpiando `inFlight`, controller, ref y fase; no
    resetear `reuseOffer` si el modal está abierto (se limpia al decidir o cancelar).
- `startErrorMessage` (`:33-47`): añadir códigos del backend:
  `REUSE_SOURCE_NOT_FOUND` / `REUSE_SOURCE_INVALID` → «No se pudo reutilizar los RF de la
  generación anterior. Inténtalo de nuevo sin reutilizar.»; los demás mensajes de `:34-46`
  se conservan. No mostrar detalles técnicos.
- `GenerationPage`: usa `generation.reuseOffer` para renderizar
  `<ReuseRequirementsDialog open={!!generation.reuseOffer} offer={generation.reuseOffer}
  onAccept={generation.acceptReuse} onReject={generation.rejectReuse}
  onCancel={generation.cancelReuse} />`; pasa `phase` como hoy y mantiene alertas/notice. El
  modal se monta en la página (no dentro de `DocumentUploadCard`).

### 5.4 Modal `ReuseRequirementsDialog.tsx`

- Componente nuevo en `frontend/src/features/generation/components/ReuseRequirementsDialog.tsx`:
  props `{ open: boolean; offer: ReuseOffer | null; onAccept: () => void; onReject: () => void;
  onCancel: () => void }`.
- MUI `Dialog` con `open={open && offer !== null}`, `onClose={onCancel}`,
  `aria-labelledby={titleId}`, `maxWidth="sm"`, `fullWidth`, `slotProps={{ backdrop: { sx:
  DIALOG_BACKDROP_SX }, paper: { sx: DIALOG_PAPER_SX } }}` (mismo patrón que
  `GenerationDownloadDialog.tsx:208-225`). Título con `DialogTitle id={titleId}`:
  «Reutilizar los RF de una generación anterior».
- Cuerpo (`DialogContent`): texto en español con:
  - nombre del documento (`offer.documentName`),
  - configuración de la generación origen: `offer.sourceSemanticGrouping ? "con agrupación
    semántica" : "sin agrupación semántica"`,
  - fecha formateada con `formatDateTime(offer.sourceCreatedAt)`,
  - conteo `offer.requirementsCount` RF,
  - explicación en dos frases: reutilizarlos mantiene exactamente los mismos RF para comparar
    configuraciones; generar todo de nuevo vuelve a extraerlos y pueden ser distintos.
  Ejemplo de contenido (el implementador puede pulir redacción sin cambiar los datos):
  «Ya existe una generación de «<documento>» con <configuración> del <fecha> con <N> RF. Si
  reutilizas esos RF, la generación nueva usará exactamente los mismos requisitos funcionales
  para que la comparación entre configuraciones sea válida. Si generas todo de nuevo, los RF
  se extraerán otra vez y pueden ser distintos.»
- `DialogActions`: tres `Button`: «Cancelar» (`color="inherit"`, `autoFocus`, `onClick=
  onCancel`), «Generar todo de nuevo» (`variant="outlined"`, `onClick=onReject`),
  «Reutilizar RF» (`variant="contained"`, `onClick=onAccept`). Orden visual: Cancelar,
  Generar todo de nuevo, Reutilizar RF. Mientras no hay decisión no hay estado busy; al
  pulsar, la página pasa a `creating` y cierra el modal. No cerrar por backdrop/Escape con
  acción distinta de `onCancel`.
- No añadir iconos ni colores de estado; seguir el estilo de los diálogos existentes.
- **Variante por `offer.kind` (ajuste de revisión 2026-12-27, D-8):** con `kind: "duplicate"` el
  `DialogTitle` es «Ya existe una generación con esta configuración», la segunda frase del cuerpo
  pasa a «Si generas de nuevo, P1 y P2 se ejecutan otra vez y los RF pueden ser distintos de los
  de la generación anterior.» y `DialogActions` muestra solo «Cancelar» y «Generar de nuevo»
  (`variant="contained"`, `onClick=onReject`), sin «Generar todo de nuevo» ni «Reutilizar RF».
  Los datos (documento, configuración, fecha, RF), `aria-labelledby`, Escape/backdrop y foco
  inicial en Cancelar son iguales.

### 5.5 Decisiones cerradas

| D | Decisión | Estado |
|---|---|---|
| D-1 | La identidad del documento es el contenido byte a byte: SHA-256 del archivo en el navegador contra `checksum` de `GET /documents`; nombre y extensión no deciden; formatos distintos con el mismo texto no se comparan. | Cerrada (responsable, 2026-12-24) |
| D-2 | Se ofrece reutilizar solo si hay una generación del mismo contenido con configuración **opuesta**, P2 `completed` y ≥1 RF; entre varias, la más reciente. | Ajustada en revisión (responsable, 2026-12-27): la misma regla sigue para la oferta de reutilización; el aviso de misma configuración se rige por D-8 y, si hay ambas, prevalece la de reutilización |
| D-3 | Solo se evita la subida cuando hay candidata y se muestra el modal; sin candidata o con fallo de detección se mantiene el flujo actual de subida con renombrado d-17. | Cerrada (diseño, 2026-12-24) |
| D-4 | Modal con tres acciones exactas: «Reutilizar RF», «Generar todo de nuevo» y «Cancelar»; Escape/backdrop = Cancelar; Cancelar no crea nada ni sube nada. | Cerrada (responsable, 2026-12-24) |
| D-5 | Rechazar crea la generación normal sobre el documento existente (`sourceDocumentId`), sin volver a subir; aceptar envía `reuse_from_generation_id`. | Cerrada (responsable, 2026-12-24) |
| D-6 | Un fallo de hash, listado o búsqueda de candidata no bloquea la generación: se sigue el flujo actual. Un error del backend al reutilizar se muestra con mensaje propio y se puede reintentar. | Cerrada (diseño, 2026-12-24) |
| D-7 | d-21 se implementa en rama `issue_d-21` apilada sobre `issue_f12-02`; no se simula el endpoint y las dos ramas se dejan para revisión sin esperar el merge de F12-02. | Cerrada (responsable, 2026-12-24) |
| D-8 | Si no hay candidata de configuración opuesta pero el mismo contenido tiene una generación con la **misma configuración**, P2 `completed` y ≥1 RF, el SPA avisa antes de crear con el modal «Ya existe una generación con esta configuración» («Cancelar» / «Generar de nuevo»); confirmar crea sobre el documento existente sin `reuse_from_generation_id` (P1 y P2 se ejecutan otra vez). Si hay candidatas de ambas configuraciones, prevalece el modal de reutilización. | Cerrada (responsable, 2026-12-27, ajuste en revisión) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/utils/fileChecksum.ts` | **NUEVO**: `sha256Hex(file)` con Web Crypto y fallback `null` |
| 2 | `frontend/src/features/generation/utils/reuseCandidate.ts` | **NUEVO**: `ReuseOffer`, `requirementsCount`, `isReuseCandidate`, `selectReuseCandidate` |
| 3 | `frontend/src/features/generation/services/documentService.ts` | `listDocumentRefs` paginado con `id/filename/checksum`; conservar `listDocumentFilenames` |
| 4 | `frontend/src/features/generation/services/generationService.ts` | `findReuseOffer`, listado paginado de generaciones por documento, `reuse_from_generation_id` opcional en `createGeneration` |
| 5 | `frontend/src/features/generation/services/generationDto.ts` | `CreateGenerationRequestDto.reuse_from_generation_id?: string` |
| 6 | `frontend/src/features/generation/hooks/useStartGeneration.ts` | Fases `checking`/`awaiting_reuse`, oferta, aceptar/rechazar/cancelar, cancelación sin borrar documento preexistente, mensajes de error nuevos |
| 7 | `frontend/src/features/generation/components/ReuseRequirementsDialog.tsx` | **NUEVO**: modal de decisión con textos y botones exactos |
| 8 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | Etiquetas/spinner de `checking` y `awaiting_reuse`; sin cambios de validación ni de d-17 |
| 9 | `frontend/src/features/generation/pages/GenerationPage.tsx` | Renderiza `ReuseRequirementsDialog` conectado al hook |
| 10 | `frontend/src/features/generation/utils/fileChecksum.test.ts` | **NUEVO**: casos de §7.1 |
| 11 | `frontend/src/features/generation/utils/reuseCandidate.test.ts` | **NUEVO**: selector y conteo |
| 12 | `frontend/src/features/generation/components/ReuseRequirementsDialog.test.tsx` | **NUEVO**: contenido, botones, accesibilidad, cierre |
| 13 | `frontend/src/features/generation/services/documentService.test.ts` | Casos de `listDocumentRefs` (páginas, signal, checksum) |
| 14 | `frontend/src/features/generation/services/generationService.test.ts` | Casos de `findReuseOffer`, listado por documento y campo opcional |
| 15 | `frontend/src/features/generation/hooks/useStartGeneration.test.ts` | Fases, aceptar/rechazar/cancelar, fallback, cancelación segura |
| 16 | `frontend/src/features/generation/components/DocumentUploadCard.test.tsx` | Nuevas etiquetas de fase si se añaden |
| 17 | `frontend/src/features/generation/pages/GenerationPage.test.tsx` | Modal visible con oferta y callbacks |
| 18 | `frontend/docs/issues/issue_d-21_reutilizar_rfs_modal.md` | Este issue: cabecera a 🟡 y §13 al implementar |

**No se toca**

- `backend/**` (incluidos `openapi.yaml`, `schema.sql`, `routes/`, `services/`); la parte
  backend es F12-02 y se implementa en su rama.
- `frontend/src/features/documents/**` (no importar su barrel ni su servicio; el listado de
  documentos se hace con el servicio propio de generation).
- `frontend/src/shared/**` (salvo usar `formatDateTime` y `dialogStyles` ya existentes),
  `frontend/src/app/**`, `frontend/src/app/routes.tsx`.
- `frontend/src/features/generation/components/GenerationDownloadDialog.tsx`,
  `StageDetailDialog.tsx`, `GenerationListCard.tsx`, `RecentExecutionsCard.tsx`,
  `ConfirmCancelGenerationDialog.tsx`, `ConfirmDeleteGenerationDialog.tsx` y los diálogos de
  otras features.
- `frontend/src/features/generation/utils/generationExport.ts`, `stageDetail.ts`,
  `stageRuntimeInfo.ts`, `stageUi.ts`, `stageProgress.ts`, `stageVisibility.ts`,
  `generationListQuery.ts`; `services/documentService.uploadDocument`/`deleteDocument`,
  `services/generationService.uploadDocument`/`cancelGeneration`/`deleteGeneration`;
  `shared/utils/nextAvailableFilename.ts` (d-17).
- `frontend/package.json` (sin dependencias nuevas), `vite.config.ts`, `vitest.config.ts`,
  `scripts/perf-budget.mjs`; fixtures y mocs existentes salvo añadir los necesarios en tests.
- Tests existentes con expectativas de textos/roles que no cambian; si un mock debe incluir
  `findReuseOffer`/`listDocumentRefs`, se amplía sin quitar aserciones.

## 7. Pruebas

### 7.1 Automáticas (vitest + CI)

Comandos (desde `frontend/`):

```bash
npm run lint
npm run build
npm run test
npm run test:coverage
npm run perf:check
```

Casos que deben cubrir los tests nuevos o ampliados:

- `fileChecksum.test.ts`: `sha256Hex` devuelve 64 hex minúsculas para `new File(["hola"],
  "a.txt")`; mismo contenido con otro nombre/extensión da el mismo hash; contenido distinto da
  hash distinto; si `crypto.subtle` no está (stub ausente) devuelve `null`; si
  `arrayBuffer`/digest lanza, devuelve `null`; no lee el nombre.
- `reuseCandidate.test.ts`:
  - candidata válida con configuración opuesta, P2 `completed` y `summary.requirementsCount=3`
    → elegida; con `summary` ausente pero `p2.runtimeInfo.requirements_count=2` → elegida;
  - misma configuración, P2 `pending`/`running`/`failed`/`cancelled`/`skipped` o sin P2,
    `requirementsCount=0` → nunca elegida;
  - varias elegibles → la de `createdAt` más reciente; empate estable; lista vacía → `null`;
    no muta la lista; `requirementsCount` prioriza summary y cae a runtime_info;
  - `isReuseCandidate` es coherente con `selectReuseCandidate`.
- `documentService.test.ts`: una página (`total=2`) devuelve 2 refs con
  `id/filename/checksum`; dos páginas (`total=150`) hace `offset=100` y devuelve 150; página
  vacía corta; pasa `{ signal }`; los tests de `listDocumentFilenames` siguen verdes.
- `generationService.test.ts`:
  - `createGeneration` sin quinto argumento no incluye `reuse_from_generation_id`; con
    `reuseFromGenerationId="g-1"` lo incluye exactamente y conserva `configuration`;
  - `findReuseOffer` con hash mockeado y `documentService.listDocumentRefs` mockeado: sin
    checksum coincidente devuelve `null` sin pedir generaciones; con coincidencia página
    `GET /generations?document_id=…&limit=100&offset=0` (y offset siguiente si total>100) y
    devuelve la oferta con los campos de la candidata (documentId, generationId, fecha,
    configuración opuesta, conteo, documentName); si no hay elegible `null`; varios
    documentos con el mismo checksum elige la candidata más reciente; error no abort se
    propaga; `AbortError` se propaga; `listByDocument` no cambia.
- `useStartGeneration.test.ts`:
  - con oferta: `start` no llama a `uploadDocument` ni a `createGeneration`; pasa a
    `awaiting_reuse` y expone la oferta; `acceptReuse` llama una vez a `createGeneration` con
    el `documentId` de la oferta, la configuración actual y el `sourceGenerationId`; `onStarted`
    se llama con la generación;
  - `rejectReuse` llama a `createGeneration` con el `documentId` de la oferta y sin
    reutilización; no llama a `uploadDocument`;
  - cancelar en `checking`/`awaiting_reuse`: aborta, no llama a `uploadDocument`, `createGeneration`
    ni `deleteDocument`, vuelve a `idle` con aviso de nada guardado; un segundo `start`
    funciona;
  - `findReuseOffer` lanza error no abort → fallback: llama a `uploadDocument` y
    `createGeneration` sin reutilización; devuelve `null` → igual; `AbortError` durante
    `checking` → cancelación sin subida; doble envío ignorado durante `checking` y
    `awaiting_reuse`;
  - cancelar durante `creating` sobre documento preexistente: **no** llama a
    `deleteDocument`; si la consulta posterior muestra un id nuevo → aviso «La ejecución ya se
    había registrado…» y `onRegisteredAfterCancel`; si no hay id nuevo → «Cancelada. No se
    guardó nada.»; si la consulta falla → aviso de no poder confirmar y recarga;
  - errores `REUSE_SOURCE_NOT_FOUND` y `REUSE_SOURCE_INVALID` mapean al mensaje específico; el
    flujo de subida/cancelación existente sigue verde.
- `ReuseRequirementsDialog.test.tsx`: con `open` y oferta muestra título, documento, frase
  «con agrupación semántica»/«sin agrupación semántica», fecha formateada y conteo; botones
  exactos «Cancelar», «Generar todo de nuevo», «Reutilizar RF»; clic en cada uno llama a su
  callback; Escape y backdrop llaman a `onCancel`; `aria-labelledby` apunta al título; cerrado
  o `offer=null` no renderiza contenido; foco inicial en Cancelar.
- (Ajuste 2026-12-27, D-8) `reuseCandidate.test.ts`: `isDuplicateCandidate`/`selectDuplicateCandidate`
  aceptan la misma configuración con P2 `completed` y ≥1 RF, descartan la opuesta, la P2 no
  completada y 0 RF, eligen la más reciente con empate estable y no mutan la lista.
- (Ajuste 2026-12-27, D-8) `generationService.test.ts`: sin candidata opuesta `findReuseOffer`
  devuelve `kind: "duplicate"` con los datos de la generación de la misma configuración; con
  ambas devuelve `kind: "reuse"` con la opuesta. `useStartGeneration.test.ts`: con oferta
  `duplicate`, `rejectReuse` crea sobre el documento existente sin `reuse_from_generation_id`,
  `acceptReuse` tampoco lo envía y cancelar no guarda nada. `ReuseRequirementsDialog.test.tsx`:
  título, cuerpo y botones «Cancelar»/«Generar de nuevo», foco inicial y Escape.
- `GenerationPage.test.tsx`: con `reuseOffer` en el hook se renderiza el diálogo; aceptar,
  rechazar y cancelar delegan en el hook; sin oferta no aparece; tests existentes siguen.
- `DocumentUploadCard.test.tsx`: si se añaden `checking`/`awaiting_reuse`, las etiquetas
  «Comprobando documento…» / «Esperando decisión…» y el bloqueo del formulario; tests
  existentes de d-17/d-18 sin cambios de expectativas.
- Cobertura: mantener umbrales de `vitest.config.ts:22-27`; `perf:check` dentro de
  `frontend/scripts/perf-budget.mjs:31-35`.

### 7.2 Checklist manual (navegador, backend local desde `issue_f12-02`)

1. Con un documento D y una generación G1 **con** agrupación semántica completada (P2 con ≥1
   RF), elegir el mismo archivo (mismos bytes) y apagar el interruptor; pulsar «Generar casos
   de prueba»: aparece «Comprobando documento…», luego el modal con «con agrupación
   semántica», fecha y número de RF. Aceptar: no se sube documento nuevo, se crea una sola
   generación sobre el mismo documento; en su detalle P1/P2 `completed` (sin llamadas LLM en
   P2), P3/P4 `skipped`, P5/P6 `completed`; los códigos/descripciones de RF coinciden con G1;
   en Documentos no aparece ninguna fila nueva.
2. Con G1 **sin** agrupación y la nueva **con** agrupación: aceptar → P3/P4/P5/P6 `completed`,
   P5 con `by_cluster`, mismos RF que G1.
3. Misma situación, pulsar «Generar todo de nuevo»: se crea la generación nueva sobre el mismo
   documento sin reutilización; P1/P2 se ejecutan con LLM (`llm_runs` de P2 no vacío) y los RF
   pueden ser distintos; no se sube documento nuevo.
4. Pulsar «Cancelar», Escape o clic en backdrop: no se crea generación, no se sube documento,
   se vuelve a poder pulsar «Generar casos de prueba».
5. Renombrar una copia del mismo archivo (mismos bytes, otro nombre): el hash coincide, se
   ofrece el modal y se usa el documento existente (nombre del documento original); no se
   duplica. Si el contenido cambia aunque el nombre sea el mismo: no hay modal y se aplica el
   flujo actual de subida con renombrado `(1)` de d-17.
6. Generación previa con configuración opuesta pero P2 fallida/cancelada o 0 RF: no hay modal;
   se sigue el flujo actual de subida.
7. Cancelar mientras se crea sobre el documento existente: el documento no se borra; si la
   generación llegó a registrarse en el servidor, aparece el aviso de «ya se había registrado»
   y se refrescan las recientes; si no, «Cancelada. No se guardó nada.».
8. Simular fallo de la comprobación (p. ej. cortar la red antes de pulsar o stub en devtools):
   la generación sigue el flujo normal de subida; no queda bloqueada la UI.
9. Regresión: subir un archivo nuevo sin generaciones previas se comporta como antes (subida,
   d-17, creación, recientes); sin errores de consola; modal usable a 1366×768 y 390×800.
10. (Ajuste 2026-12-27, D-8) Mismo archivo con la misma configuración y sin generación de la
    opuesta: aparece «Ya existe una generación con esta configuración» con fecha y RF; «Cancelar»
    no crea nada; «Generar de nuevo» crea sobre el documento existente sin subir otro ni enviar
    `reuse_from_generation_id` (P1/P2 con LLM). Con ambas candidatas sale el modal de reutilizar.
11. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
    `npm run perf:check` verdes; anotar tamaños de la carga inicial y del chunk afectado.

### 7.3 Orden de trabajo, commits y handoff (encadenado con F12-02)

Decidido por el responsable el 2026-12-24: el implementador desarrolla F12-02 y d-21 seguidos,
sin esperar la revisión de la primera, en dos ramas separadas y apiladas.

1. **Rama backend `issue_f12-02`** desde `origin/main` (con esta documentación ya mergeada):
   implementa F12-02, actualiza su `.md` y la fila de `fase12.md` a 🟡 con evidencia, commitea y
   empuja. La deja para revisión; **no espera** a que se mergee.
2. **Rama frontend `issue_d-21`** creada desde `issue_f12-02` (no desde `main`): implementa
   esta issue contra el backend de la rama `issue_f12-02` (levantar el backend local desde esa
   rama; no mockear el endpoint), actualiza este `.md` en sitio (cabecera 🟡, checklist, §13
   con evidencia real) y la empuja para revisión. En su `git diff issue_f12-02..issue_d-21`
   solo deben aparecer archivos de §6 de esta issue; no toca backend.
3. El responsable revisa y mergea primero el PR de F12-02. Después `issue_d-21` se rebasa sobre
   `main` actualizado (o el PR de d-21 se re-apunta a `main`), se revisa visualmente y se
   mergea. Si F12-02 pide cambios en revisión, se aplican en `issue_f12-02` y se rebasa
   `issue_d-21` sobre la nueva punta.
4. Handoff frontend: «Revisa
   `frontend/docs/issues/issue_d-21_reutilizar_rfs_modal.md` e impleméntalo según la tabla §6
   y las pruebas §7. Depende de F12-02 en la rama `issue_f12-02`: crea `issue_d-21` desde esa
   rama, actualiza este `.md` a 🟡 con evidencia real y deja la rama para revisión. No esperes
   el merge de F12-02 para continuar; no toques backend ni simules el endpoint.»
5. El PR/merge final de cierre referencia `Closes #46` (si F12-02 ya se mergeó sin cerrarlo,
   se cierra en el de d-21 o con comentario que enlace ambos commits/PRs).

## 8. Decisiones abiertas

Ninguna pendiente: las decisiones D-1 a D-8 están cerradas en §5.5. Cualquier diferencia que
encuentre quien implementa contra el árbol vivo se anota en §13 y se consulta antes de
cambiarla.

## 9. Riesgos

- **Contexto seguro para Web Crypto.** `crypto.subtle` solo existe en HTTPS o localhost; en un
  origen HTTP inseguro `sha256Hex` devuelve `null` y no se ofrece el modal (la generación sigue
  funcionando por el flujo actual). Vercel y Vite local cumplen; cubrir el fallback en tests.
- **Memoria/tiempo del hash.** Leer hasta 20 MB con `arrayBuffer` y hashear es rápido pero puede
  notarse en móviles; se muestra «Comprobando documento…» y se hace una vez por envío. No
  bloquear la UI con bucles síncronos pesados.
- **Listado de documentos/generaciones grande.** `GET /documents` se pagina de 100 en 100
  (igual que d-17); `GET /generations?document_id=` también. Si hay muchos documentos con el
  mismo checksum o muchas generaciones, se hacen varias peticiones; usar `signal` y cortar si
  se aborta. El orden de `GET /generations` es `created_at` descendente; no asumir que la
  primera página contiene siempre la candidata sin revisar todas las páginas si hace falta.
- **Carrera entre detección y creación.** La candidata puede desaparecer o cambiar entre el
  modal y el `POST /generations` (borrado/otro usuario): el backend responde
  `REUSE_SOURCE_NOT_FOUND`/`REUSE_SOURCE_INVALID`; se muestra el mensaje específico y el
  usuario reintenta (el modal puede volver a salir si la candidata sigue; si no, flujo normal).
- **Cancelación sobre documento preexistente.** Si se tratara como subida normal, se intentaría
  borrar un documento con generaciones y el backend respondería `409 DOCUMENT_IN_USE`, mostrando
  un aviso equivocado. La rama de §5.3 evita el `DELETE` y compara ids; cubrirlo con tests.
- **No reutilizar si no hay candidata.** Queda un documento duplicado por cada subida sin
  candidata (comportamiento actual de d-17); no forma parte de esta issue. Si se quiere evitar,
  será una issue posterior.
- **Dependencia del backend.** Si se implementa antes de que exista `issue_f12-02`, el campo
  extra en el JSON haría que el backend actual responda `400 VALIDATION_ERROR` (`extra=forbid`);
  por eso la rama `issue_d-21` nace de `issue_f12-02` y no se simula el endpoint.
- **Presupuesto del bundle.** `GenerationPage` está en la carga inicial; el modal importa
  componentes MUI ya usados en otros diálogos y no debe arrastrar `features/documents` ni
  iconos adicionales innecesarios. Verificar `npm run perf:check`.
- **Cobertura.** Ramas de fallback (`null` de hash, errores de listado, sin candidata) y de
  cancelación deben tener tests o bajará el umbral global de `vitest.config.ts:22-27`.

## 10. Criterios de cierre

- [x] Objetivos §3 (1–10) verificados; evidencia en §13.
- [x] `ReuseRequirementsDialog.tsx` con textos, botones exactos, accesibilidad y Escape/backdrop.
- [x] `useStartGeneration` cubre oferta, aceptar, rechazar, cancelar en todas las fases y
      cancelación sin `DELETE` sobre documento preexistente.
- [x] Servicios/utilities nuevos con tests; fallback a flujo actual sin candidata/errores.
- [x] `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
      `npm run perf:check` verdes; output real y chunks anotados en §13.
- [x] Diff acotado a §6; «No se toca» intacto (`git show --stat` / diff contra
      `issue_f12-02`); sin cambios backend.
- [x] Checklist manual §7.2 con aceptar/rechazar/cancelar, ambas direcciones de configuración
      y casos de mismo nombre/contenido distinto.
- [x] Cabecera a 🟡 y §13 lleno (quien implementa), con la rama `issue_d-21` apilada sobre
      `issue_f12-02` empujada y dejada para revisión; el responsable revisa visualmente y pasa
      a ✅ (nadie cierra su propio issue).
- [x] El PR/merge de cierre enlaza GitHub #46 (`Closes #46`).
- [x] (Ajuste 2026-12-27, D-8) Aviso de misma configuración: selector, servicio, hook y modal con
      tests y prueba en vivo en la rama local (§13.4).

## 11. Referencias

| Tema | Archivo:línea |
|---|---|
| Página de nueva generación | `frontend/src/features/generation/pages/GenerationPage.tsx:24-125` |
| Tarjeta de subida, fases y botón | `frontend/src/features/generation/components/DocumentUploadCard.tsx:27-59,102-110,296-354` |
| Hook de arranque/cancelación | `frontend/src/features/generation/hooks/useStartGeneration.ts:9,17-47,54-64,89-168` |
| Servicio de subida y generación | `frontend/src/features/generation/services/generationService.ts:17-52,63-94,125-155` |
| Servicio de documentos de generation | `frontend/src/features/generation/services/documentService.ts:8-65` |
| DTO y mapeo de generación | `frontend/src/features/generation/services/generationDto.ts:30-93`; `frontend/src/features/generation/services/generationMappers.ts:49-118` |
| Tipos UI de etapa/generación | `frontend/src/features/generation/types.ts:28-50,60-83` |
| Runtime info de P1/P2 (claves de conteo) | `frontend/src/features/generation/utils/stageRuntimeInfo.ts:22-54,92-95` |
| Fecha y estilos de diálogo | `frontend/src/shared/utils/formatDateTime.ts:1-10`; `frontend/src/shared/components/dialogStyles.ts:1-7` |
| Patrón de modal existente | `frontend/src/features/generation/components/GenerationDownloadDialog.tsx:208-225` |
| Contrato de documentos (checksum) | `backend/ai_service/schemas/documents.py:14-22`; `backend/ai_service/api/routes/documents.py:42-49` |
| Contrato de generaciones y P2 | `backend/ai_service/schemas/generations.py:43-70`; `backend/ai_service/pipeline/stages/p2_requirements.py:134-149` |
| Issue backend dependiente | `backend/docs/prompts_fases/Fase 12/issue_f12-02_reutilizar_rfs_entre_generaciones.md` (implementación en rama `issue_f12-02`) |
| Tests y presupuesto | `frontend/vitest.config.ts:10-29`; `frontend/scripts/perf-budget.mjs:31-35`; `.github/workflows/frontend-ci.yml:52-65` |

## 12. Pendientes para la serie (d-22+; NO en este issue)

- Endpoint backend de búsqueda de candidatas por `checksum` si el listado del SPA se vuelve
  pesado con muchos documentos/generaciones; hoy basta con `GET /documents` y
  `GET /generations` paginados.
- Reutilizar el documento existente también cuando no hay generación candidata (evitar el
  duplicado por nombre/contenido sin modal); hoy solo se evita la subida cuando hay oferta.
- Comparar contenido equivalente entre formatos (mismo texto en PDF/DOCX/TXT) por texto
  extraído normalizado; fuera de alcance.
- Vista comparativa de dos generaciones por código de RF; eso puede ir en un issue posterior
  de Resultados cuando exista la exportación/consulta de F12/F13.
- Seleccionar un documento ya subido desde la vista Documentos sin volver a elegir archivo.

## 13. Estado de implementación

**✅ cerrado (2026-12-27).** Rama `issue_d-21` desde `issue_f12-02`, sin cambios en backend;
mergeada en `main` con la PR #174 (`5d2ce00`).

### 13.1 Contraste y decisiones de implementación

El árbol coincide con §2. Dos detalles que §5 dejaba abiertos:

- `ReuseOffer` incluye `knownGenerationIds`. Si se cancela la creación, se compara con la generación más
  reciente del documento (`listByDocument`) para saber si la nueva llegó a registrarse.
- `start` espera la decisión del modal dentro de la misma llamada; aceptar y rechazar resuelven esa espera.

### 13.2 Evidencia de pruebas

Con Node 24.24.0: la versión instalada en el equipo (22.12) es anterior a la que exige `jsdom` y con ella
la suite no arranca, tampoco en `main`.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 82 passed (82) · Tests 760 passed (760)
npm run test:coverage   Test Files 82 passed (82) · Tests 760 passed (760)
                        All files: Statements 98.8 % · Branches 96.78 % · Functions 98.86 % · Lines 99.3 %
npm run perf:check      inicial 222.2 kB gzip (≤ 250) · chunk más pesado 147.8 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Build de producción en Chrome contra el backend real de `issue_f12-02` con base local. El endpoint no se
simuló. Sí se sustituyeron el modelo, por uno de prueba que redacta RF distintos en cada llamada, y el
almacenamiento de archivos, por una carpeta. La reutilización con un modelo real está en §11.3 de F12-02.

| # | Resultado |
|---|---|
| 1 | ✔ Con → sin: «Comprobando documento…», modal con los datos, un solo `POST /generations` con `reuse_from_generation_id`, sin documento nuevo; P2 sin llamadas al LLM, P3/P4 `skipped`, mismos RF |
| 2 | ✔ Sin → con: P3 a P6 `completed`, P5 `by_cluster`, mismos RF |
| 3 | ✔ «Generar todo de nuevo»: mismo documento, P2 con LLM y RF distintos |
| 4 | ✔ «Cancelar», Escape y clic fuera: no crea ni sube nada |
| 5 | ✔ Copia renombrada: modal con el nombre original. Mismo nombre y otro contenido: sin modal y con «(1)» |
| 6 | ✔ Origen con P2 fallida: sin modal, subida normal |
| 7 | ✔ Cancelar al crear: los dos avisos correctos y ningún `DELETE` |
| 8 | ✔ Con la comprobación cortada: subida normal |
| 9 | ✔ Archivo nuevo como siempre, consola limpia, modal usable a 1366×768 y 390×800 |
| 10 | ✔ Comandos en verde (§13.2) |

Cancelar una generación mientras P2 procesa su último lote deja P2 `completed` con sus RF. En ese caso el
modal sí se ofrece, conforme a D-2.

### 13.4 Revisión del agente y ajuste posterior (2026-12-27)

Pedido del responsable en la revisión visual: cuando el mismo documento ya tenía una generación con la
**misma configuración** y no había ninguna de la opuesta, el SPA no avisaba nada y creaba otra generación
en silencio; debía pedir confirmación («¿seguro de volver a generar el mismo documento?»). Queda aplicado
en un commit sobre `issue_d-21` empujado al remoto para revisión; el ✅ sigue en manos del responsable.

- Decisión nueva D-8 en §5.5; D-2 marcada como «ajustada en revisión» (sigue rigiendo la oferta de
  reutilización y fija que, si hay candidatas de ambas configuraciones, prevalece la de reutilización).
- Código: `reuseCandidate.ts` (`OfferKind`, `kind` en `ReuseOffer`, `isDuplicateCandidate`,
  `selectDuplicateCandidate`), `generationService.ts` (`findReuseOffer` devuelve `kind: "reuse"` o
  `"duplicate"`), `ReuseRequirementsDialog.tsx` (título, cuerpo y botones según `kind`),
  `useStartGeneration.ts` (solo envía `reuse_from_generation_id` con `kind === "reuse"`).
- Tests nuevos en `reuseCandidate.test.ts`, `generationService.test.ts`,
  `ReuseRequirementsDialog.test.tsx` y `useStartGeneration.test.ts` (fixtures con `kind`).

Verificación (árbol de trabajo exportado fuera de OneDrive, Node 24.22.1, 2026-12-27):

```text
npm run lint            exit 0
npm run build           exit 0 (index-VbynvsAI.js 45.82 kB; generation-BjSd3hs2.js 31.05 kB)
npm run test            82 archivos, 774 passed (760 + 14 nuevos)
npm run test:coverage   Statements 98.8 % · Branches 96.76 % · Functions 98.87 % · Lines 99.3 %
npm run perf:check      inicial 222.3 kB gzip (≤ 250) · chunk mayor 147.8 kB gzip (≤ 200)
```

Prueba en vivo (Vite 5173 + backend local de `issue_d-21`, doc `cc4af7e1…` con una generación previa de
agrupación y sin candidata opuesta): al subir el mismo archivo con la misma configuración sale «Ya existe
una generación con esta configuración» con fecha y «1 RF»; «Generar de nuevo» crea `6002ff38…` sobre el
mismo documento con P2 ejecutada con LLM (`batches=1`, sin `reused`). Sin cambios en el flujo de
reutilización: con candidata opuesta sigue saliendo el modal de tres botones y «Cancelar» no crea nada.

### 13.5 Revisión y cierre (2026-12-27)

El responsable revisó y probó el flujo en local; de esa revisión salió el aviso de duplicado (D-8,
§13.4) y, tras aplicarlo y verificarlo, la PR #174 se mergeó en `main` el 2026-12-27 (`5d2ce00`).
Este cierre es documental: cabecera a ✅ y §13; sin cambios de código. Los pendientes de la serie
siguen en §12 y no bloquean el cierre.
