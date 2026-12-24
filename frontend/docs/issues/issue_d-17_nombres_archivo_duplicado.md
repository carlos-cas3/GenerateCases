# Issue d-17 — Nombres de archivo: renombrar duplicados con «(X)» antes de subir

> **Estado:** 🔲 redactado (2026-12-22; refrescado contra `main` el 2026-12-23 tras d-19 y d-20;
> pendiente de implementar)
> **Rama:** este .md vive en `docs/issues-d-15-a-d-18`, empujada a `origin/docs/issues-d-15-a-d-18`
> (PR #157). Refresco contra `main` `8810ebc` (2026-12-23), que ya incluye d-19 ✅ (PR #160) y
> d-20 ✅ (PR #162); la rama se actualizó con `merge origin/main`. Una vez mergeada la PR #157 la
> implementación parte de `main` (o de una rama nueva creada desde `main`); si se implementa
> antes del merge, parte de esta rama. `main` no se toca.
> **Numeración:** d-17. **NO consume** d-15, d-16 ni d-2 (redactados en esta misma tanda); d-19
> y d-20 ya están en `main`; el siguiente libre es d-21. Comprobado el 2026-12-23 en todas las
> ramas remotas (`git ls-tree --name-only origin/<rama> frontend/docs/issues/`) y en GitHub
> (`gh issue list -R carlos-cas3/GenerateCases --state all`): d-17 solo está en
> `docs/issues-d-15-a-d-18` y ninguna rama trae su implementación.
> Relacionado en GitHub: **#98** (OPEN, «Resolver el tema de los nombres , si se sube un mismo
> archivo con el mismo nombre entonces se debara colocar (X) número»), sin cuerpo; este issue
> lo concreta.
> **Prioridad:** media-alta (el responsable lo marcó importante) · **Depende de:** nada
> funcional (reutiliza `GET /documents` y `POST /documents` existentes) · **Tipo:** frontend
> (regla de nombre, consulta del listado y tests); sin backend, sin contrato, sin dependencias
> nuevas
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar y reverificada contra `main`
> `8810ebc` el 2026-12-23 (d-19 y d-20 ya integrados). Quien implementa contrasta §2 con el árbol
> vivo antes de tocar; si algo no coincide (p. ej. cambian los servicios de subida o el
> contrato de `/documents`), lo anota en §13 y lo consulta, no lo corrige en silencio. Sin
> sistema de fases (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta
> cabecera.

> **Refresco 2026-12-23:** d-19 y d-20 ya están en `main`; ninguna cita de este issue
> apunta a archivos que tocaron (verificado con `verify_refs.py` y `verify_refs_basenames.py`),
> por lo que §2/§5 no cambian; solo se actualizó la cabecera (base, numeración y rama).

## 1. Qué hay que hacer (resumen ejecutivo)

Si se sube un archivo cuyo **nombre ya existe** entre los documentos subidos, el nuevo
documento debe guardarse con un nombre libre con sufijo numérico antes de la extensión:
`informe.pdf` → `informe (1).pdf`; si `informe (1).pdf` también existe →
`informe (2).pdf`, y así sucesivamente. Si el nombre está libre, se guarda tal cual.

La solución es **en el frontend, antes del `POST /documents`**: la SPA consulta los nombres
existentes (pagina `GET /documents?limit=100&offset=…`), calcula el nombre libre y envía el
`File` renombrado en el mismo `FormData` del campo `file`. El backend ya usa el `filename` del
multipart como nombre almacenado y como nombre visible en todas las vistas (Documentos,
Resultados, pipeline y descargas), así que no hace falta tocar backend ni contrato: el nombre
renombrado queda persistido en `documents.filename` y se ve en toda la aplicación.

Hoy el frontend no consulta nombres ni renombra: `useStartGeneration` manda el `File` tal cual
(`useStartGeneration.ts:120-123`), `documentService.uploadDocument` lo pone en `FormData`
(`generation/services/documentService.ts:18-26`) y el backend registra `file.filename` sin
mirar si existe (`backend/ai_service/services/documents.py:64,83,93`). Resultado: la vista
Documentos puede mostrar dos filas con el mismo nombre y no hay forma de distinguirlas.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `8810ebc` el 2026-12-23 (d-19 y d-20 no tocan los archivos citados).

### 2.1 La subida actual

- El botón «Generar casos de prueba» inicia `useStartGeneration.start` con el `File` elegido
  (`GenerationPage.tsx:25,51-55`; `useStartGeneration.ts:108-123`); primero llama a
  `generationService.uploadDocument(file, signal)`, que delega en
  `documentService.uploadDocument` (`generationService.ts:30-32`).
- `documentService.uploadDocument` crea un `FormData`, añade el archivo bajo el campo `file` y
  hace `POST /documents` (`generation/services/documentService.ts:18-26`); el nombre que viaja
  es el del `File` (`file.name`).
- El backend toma `file.filename` tal cual, calcula la extensión, guarda en Storage bajo
  `{document_id}/{sanitize_filename(filename)}` y registra `filename` en la tabla `documents`
  (`backend/ai_service/services/documents.py:64-65,75-99`;
  `backend/ai_service/clients/storage.py:46-47`;
  `backend/ai_service/repositories/supabase_documents.py:40-60`). No hay comprobación de
  duplicados ni `unique` sobre `filename` en el esquema
  (`backend/supabase/schema.sql:12-20`).
- El nombre visible en todas las vistas es `documents.filename`: la lista de Documentos lo
  devuelve en `GET /documents` (`documentsService.ts:34-44`) y las generaciones lo reciben como
  `document_name` (join del repositorio, `supabase_generations.py:31,60`; DTO
  `generationDto.ts:64`); la descarga usa `record.filename` para `Content-Disposition`
  (`backend/ai_service/api/routes/documents.py:86-100`).
- Cancelar el arranque tras subir borra el documento por id si no llegó a existir generación
  (`useStartGeneration.ts:55-67`); no depende del nombre.

### 2.2 El listado de documentos disponible

- `GET /documents?limit=&offset=` devuelve `items` y `pagination.total`; el contrato admite
  `limit ≤ 100` (`backend/ai_service/api/routes/documents.py:42-49`;
  `documentsService.ts:34-44`). La vista Documentos ya usa `limit=100, offset=0`
  (`useDocuments.ts:28`) pero el servicio acepta `offset`.
- En el frontend, la feature `documents` expone por su índice solo `DocumentsPage` y tipos
  (`frontend/src/features/documents/index.ts:1-7`); `documentsService` es interno de la
  feature. La feature `generation` no importa nada de `documents` hoy (su `services/
  documentService.ts` solo habla con `@/shared/api`).
- No existe ningún helper de nombres únicos en el flujo de subida. Sí existe
  `uniqueEntryNames` para **entradas de un ZIP** (`documents/utils/documentsZip.ts:18-33`), que
  usa sufijos ` (2)`, ` (3)`… dentro del ZIP; es otro contexto (nombres al comprimir, no
  renombrar el documento persistido) y no se toca.

### 2.3 Restricciones del repo que la implementación debe respetar

- **Tests y cobertura:** vitest con umbrales globales 95/90/95/95
  (`frontend/vitest.config.ts:10-29`); CI `Frontend CI/CD` corre `lint`, `build`,
  `perf:check` y `test:coverage` (`.github/workflows/frontend-ci.yml:52-65`).
- **Presupuesto:** 250 kB gzip inicial / 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-34`). No importar desde el índice de otra feature si
  arrastra su página (p. ej. `@/features/documents` reexporta `DocumentsPage`): el helper de
  nombre vive en `shared/utils` y la consulta de nombres en el servicio de `generation`, para
  no engordar el chunk de `/`.
- **Idioma:** textos visibles y mensajes en español; sin errores nuevos en consola.

## 3. Objetivos medibles

1. Existe una función pura `nextAvailableFilename(name, existingNames)` que devuelve el mismo
   nombre si está libre o `stem (k)ext` con el menor `k ≥ 1` libre; compara sin distinguir
   mayúsculas/minúsculas y conserva la extensión.
2. Antes de subir, el frontend obtiene **todos** los nombres existentes paginando
   `GET /documents?limit=100&offset=…` hasta `pagination.total` (con corte si una página viene
   vacía), con el mismo `AbortSignal` de la subida.
3. `generationService.uploadDocument` envía al `POST /documents` un `File` con el nombre libre
   cuando hay colisión (mismo contenido, `name` cambiado y `type`/`lastModified` conservados);
   si no hay colisión, envía el original. El backend registra y muestra el nombre nuevo sin
   cambios.
4. Si la consulta de nombres falla por red o servidor (no por cancelación), la subida sigue
   con el nombre original (no se bloquea la generación); si el usuario cancela, el
   `AbortError` se propaga como hoy.
5. Tests nuevos de la función pura, de la paginación del listado y de la composición en la
   subida; `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde.

## 4. Alcance

**Dentro**

- Helper puro de nombre libre y su test.
- Consulta paginada de nombres (`GET /documents`) antes de subir y composición en
  `generationService.uploadDocument` (o en `useStartGeneration`; ver O-2).
- Renombrado del `File` en cliente (mismo contenido, nuevo `name`), con tests de que el
  `FormData`/post reciben el nombre correcto.
- Manejo de cancelación y de fallo de la consulta (best-effort).
- Textos/avisos solo si se decide mostrarlos (O-3).

**Fuera**

- Backend, `openapi.yaml`, `schema.sql`: no se añade endpoint ni restricción `unique`; la regla
  se aplica en el cliente.
- Deduplicar por **contenido** (checksum) o impedir subir el mismo archivo con otro nombre: la
  regla es por nombre de archivo.
- Renombrar documentos ya existentes en la base o en Storage; solo afecta a subidas nuevas.
- Garantizar unicidad ante dos subidas concurrentes desde pestañas/dispositivos distintos
  (carrera entre consultar y subir; ver §9 y §12).
- Cambiar los nombres de las entradas del ZIP de descarga (`uniqueEntryNames`) ni el nombre
  de los archivos de exportación de generaciones.
- UI nueva en Documentos/Resultados; la regla se ejerce en la subida.

## 5. Diseño

### 5.1 Regla de nombre (helper puro)

`frontend/src/shared/utils/nextAvailableFilename.ts`:

```ts
/**
 * Devuelve `name` si no existe en `existing`; si existe, el menor `stem (k)ext` (k = 1, 2, …)
 * libre. Compara sin distinguir mayúsculas/minúsculas; conserva la extensión tras el último
 * punto y no toca el nombre si no hay colisión.
 */
export function nextAvailableFilename(name: string, existing: Iterable<string>): string
```

- Normalización para comparar: `trim()` y `toLowerCase()` de ambos lados (no quitar acentos ni
  normalizar Unicode: «Acta.pdf» y «acta.pdf» colisionan; «acta.pdf» y «actá.pdf» no).
- `stem`/`ext`: separar en el **último** punto (`"acta.v2.docx"` → stem `"acta.v2"`, ext
  `".docx"`); si no hay punto o es inicial, ext vacía.
- Candidatos: `name`, luego `${stem} (${k})${ext}` con `k = 1, 2, 3…` hasta el primero no
  usado. Ejemplos: `historia.pdf` + {`historia.pdf`} → `historia (1).pdf`;
  + {`historia (1).pdf`} → `historia (2).pdf`; nombre libre → igual; subir `historia (1).pdf`
  cuando existe `historia (1).pdf` → `historia (1) (1).pdf` (el tallo es el nombre completo sin
  extensión; no se reinterpreta el sufijo).
- No se usa el `uniqueEntryNames` del ZIP (sufijo `(2)`): aquí la convención pedida y
  recomendada es empezar en `(1)` (O-1).
- Sin dependencias; testeada con una tabla de casos.

### 5.2 Obtener los nombres existentes (todas las páginas)

En `frontend/src/features/generation/services/documentService.ts` (el servicio que ya usa la
subida; evita importar el índice de `documents` y arrastrar su página):

```ts
async function listDocumentFilenames(signal?: AbortSignal): Promise<string[]>
```

- Itera `GET /documents?limit=100&offset=0,100,200…` con `request` de `@/shared/api` (mismas
  opciones `{ signal }`); por página acumula `items[].filename`; `total = pagination.total`.
- Para cuando `items.length === 0` o `offset >= total`; avanza `offset += items.length` (no
  `+= 100` a ciegas). Si `total` cambia entre páginas, el corte por lista vacía evita bucles.
- El DTO mínimo de esta consulta solo necesita `items[].filename` y `pagination.total`; puede
  reutilizar el tipo `DocumentDto` local que ya existe (`documentService.ts:5-14`).
- Con muchos documentos son varias peticiones secuenciales; el caso normal (≤100) es una sola.
  Mismo `AbortSignal` de la subida (si se cancela, corta).

### 5.3 Composición en la subida

En `frontend/src/features/generation/services/generationService.ts`:

```
uploadDocument(file, signal):
  existing = await documentService.listDocumentFilenames(signal)   // best-effort
  name = nextAvailableFilename(file.name, existing)
  toUpload = name === file.name ? file : new File([file], name, { type: file.type, lastModified: file.lastModified })
  return documentService.uploadDocument(toUpload, signal)
```

- **Fallo del listado:** si la consulta lanza un error que **no** es cancelación
  (`!isAbortError`), se continúa con `existing = []` y se sube el nombre original (no se rompe
  la generación por una consulta auxiliar). Si es `AbortError`, se relanza para que
  `useStartGeneration` siga su rama de cancelación (`useStartGeneration.ts:139-141`).
- **Renombrado del `File`:** `new File([file], newName, { type: file.type, lastModified:
  file.lastModified })` conserva bytes y tipo; el `FormData.append("file", file)` usa el
  `name` del `File`. Si no hay colisión se pasa el `file` original (los tests existentes que
  comparan identidad con el `file` siguen válidos cuando no hay duplicados).
- `documentService.uploadDocument` no cambia (sigue siendo el POST crudo); el hook
  `useStartGeneration` no necesita cambios si la composición va en `generationService`. El
  código de cancelación/limpieza no depende del nombre (borra por id).
- Alternativa (O-2): hacer la composición en `useStartGeneration.start` antes de llamar a
  `generationService.uploadDocument`; mismo comportamiento, tests en otro sitio.

### 5.4 Qué ve el usuario

- Antes de pulsar «Generar casos de prueba», la tarjeta de subida muestra el nombre local del
  archivo elegido (`DocumentUploadCard.tsx:196-203`) sin cambio; el renombrado ocurre al
  enviar. Tras iniciar, la generación y la lista de Documentos muestran el nombre persistido
  (p. ej. `historia (1).pdf`), porque el backend guardó ese `filename`.
- No se requiere Toast para el rename; si se quiere, una nota informativa «Se subió como
  «historia (1).pdf»» encaja en O-3, pero el dato ya se ve en las vistas.

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/shared/utils/nextAvailableFilename.ts` (**NUEVO**) | Función pura `nextAvailableFilename(name, existing)` (§5.1). |
| 2 | `frontend/src/shared/utils/nextAvailableFilename.test.ts` (**NUEVO**) | Casos: libre, una colisión, varias, mayúsculas/minúsculas, extensión tras último punto, sin extensión, nombre con sufijo propio, lista vacía. |
| 3 | `frontend/src/features/generation/services/documentService.ts` | Nueva `listDocumentFilenames(signal)` paginada con `GET /documents` (§5.2); `uploadDocument`/`deleteDocument` sin cambios. |
| 4 | `frontend/src/features/generation/services/documentService.test.ts` | Tests de `listDocumentFilenames`: 1 página; 2+ páginas con offsets 0/100 y corte por `total`; página vacía corta; propaga `AbortError`; usa el `signal`. |
| 5 | `frontend/src/features/generation/services/generationService.ts` | `uploadDocument` compone listado + `nextAvailableFilename` + `File` renombrado y delega el POST (§5.3). |
| 6 | `frontend/src/features/generation/services/generationService.test.ts` | Actualizar el mock de `./documentService` con `listDocumentFilenames`; casos: sin colisión pasa el `File` original; con colisión llama a `uploadDocument` con un `File` de mismo contenido y `name` «(1)»; si el listado falla (error no abort), sube el original; si aborta, propaga el `AbortError` y no sube. |
| 7 | `frontend/src/features/generation/hooks/useStartGeneration.test.ts` | Si se cambia el mock de `generationService` (no debería cambiar su firma) o se añade el caso de cancelación durante el listado: verificar que `uploadDocument` no se llama si se canceló; ajustar solo si aplica. |
| 8 | `frontend/docs/issues/issue_d-17_nombres_archivo_duplicado.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql` (sin `unique` de filename),
  `supabase/**`, workflows, Vercel/Render y README raíz.
- `frontend/package.json` / `package-lock.json` (sin dependencias nuevas), `vite.config.ts`,
  `vitest.config.ts`, `eslint.config.js`.
- `frontend/src/features/documents/**` (lista, filtros, descarga, ZIP): no se modifica
  `uniqueEntryNames` ni la vista; la feature `documents` no se importa desde `generation`
  (evita arrastrar `DocumentsPage` al chunk de `/`).
- `useStartGeneration.ts` (si la composición va en `generationService`, como se recomienda),
  `DocumentUploadCard.tsx`, `GenerationPage.tsx`, `useDocuments.ts`, `documentsService.ts`.
- El contrato y las respuestas de `POST /documents` / `GET /documents`; la limpieza por
  cancelación (d-02) y la descarga del documento original (d-12).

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

- `nextAvailableFilename.test.ts` (puro):
  - libre → igual (`"informe.pdf"` con `[]` o con otros nombres);
  - existente → `"informe (1).pdf"`; existentes el original y `(1)` → `"informe (2).pdf"`;
    hueco intermedio (`informe.pdf`, `informe (2).pdf` existen) → `informe (1).pdf`;
  - extensión tras el último punto: `"acta.v2.docx"` → `"acta.v2 (1).docx"`;
  - nombre sin extensión: `"notas"` → `"notas (1)"`; extensión vacía no añade punto;
  - mayúsculas/minúsculas: existe `"Historia.PDF"`, subir `"historia.pdf"` →
    `"historia (1).pdf"` (conserva el nombre entrado);
  - nombre que ya trae sufijo: existe `"informe (1).pdf"`, subir `"informe (1).pdf"` →
    `"informe (1) (1).pdf"`;
  - no muta la lista de existentes y es determinista.
- `documentService.test.ts`:
  - `listDocumentFilenames` con `request` mockeado: una página (`total=2`, `items` 2) →
    devuelve los 2 nombres y llama a `/documents?limit=100&offset=0`;
  - dos páginas (`total=150`): segunda llamada con `offset=100` y devuelve 150 nombres; si la
    segunda página viene vacía, corta sin bucle;
  - la petición lleva `{ signal }`.
- `generationService.test.ts`:
  - El mock de `./documentService` incluye `listDocumentFilenames` (y `uploadDocument`);
    `beforeEach` lo resetea;
  - sin colisión: `uploadDocument` recibe exactamente el `file` original; con colisión
    (existentes `["informe.pdf"]`, archivo `informe.pdf`): recibe un `File` con `name ===
    "informe (1).pdf"`, mismo `type`, mismo `size` y mismo contenido (comparar texto/bytes);
  - `listDocumentFilenames` lanza error no abort → se sube el `File` original (una llamada a
    `uploadDocument`); lanza `AbortError`/señal abortada → no se llama a `uploadDocument` y se
    propaga el error de cancelación;
  - el `signal` se pasa a listado y a subida.
- `useStartGeneration.test.ts`: la prueba existente deja de asumir que `uploadDocument` recibe
  el mismo objeto si se mockea generación; si solo se mockea `generationService.uploadDocument`
  la firma no cambia; añadir/ajustar el caso de cancelación en vuelo sin regresión.
- Cobertura: mantener los umbrales de `vitest.config.ts:22-27`.

### 7.2 Checklist manual (navegador, backend local o stub)

1. Con la base sin `informe.pdf`, subir un `informe.pdf` → aparece en Documentos como
   `informe.pdf` (sin cambio) y la generación lo referencia con ese nombre.
2. Subir de nuevo un archivo llamado `informe.pdf` (mismo u otro contenido) → en Documentos y
   en la generación/Resultados aparece `informe (1).pdf`; la descarga de Documentos guarda el
   archivo como `informe (1).pdf`.
3. Subir un tercero `informe.pdf` → `informe (2).pdf`; si se borra el `(1)` y se sube otro →
   ocupa `informe (1).pdf` (menor hueco libre).
4. Subir `Historia.PDF` existiendo `historia.pdf` → se guarda `Historia (1).PDF` o el nombre
   con sufijo que corresponda según la comparación insensible; verificar que no se pisan en la
   lista.
5. Subir un archivo con nombre libre (p. ej. `otro.pdf`) → sin sufijo, sin llamadas extra
   visibles al usuario.
6. Cortar la red antes de subir: la consulta de nombres falla, la subida intenta el nombre
   original y el error de red se muestra como hasta ahora (no queda bloqueada la UI).
7. Cancelar durante «Subiendo documento…» (con la consulta de nombres en curso) → mensaje de
   carga cancelada/no se guardó nada, sin documento nuevo en Documentos; reintentar después
   funciona.
8. Un documento con más de 100 documentos en la base: el listado pagina (`offset` avanza) y un
   duplicado lejano también se detecta; comprobar en la pestaña Red que las peticiones son
   `GET /documents?limit=100&offset=0,100,…`.
9. Sin errores de consola; `npm run lint`, `npm run build`, `npm run test`,
   `npm run test:coverage` y `npm run perf:check` en verde; anotar el tamaño de la carga
   inicial.

### 7.3 Orden de trabajo, commits y handoff

1. El implementador parte de `origin/docs/issues-d-15-a-d-18` (donde vive este .md) o de una
   rama nueva creada desde ella; **no trabaja en `main`**.
2. Un commit de implementación con helper, consulta, composición y tests; actualizar este .md
   en sitio (cabecera 🟡, checklist, §13 con evidencia real) en el mismo push.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run test`,
   `npm run test:coverage`, `npm run lint`, `npm run build` y `npm run perf:check`, más el
   resultado del checklist manual §7.2.
4. El responsable revisa (incluido el caso de subir dos veces el mismo nombre) y cierra (✅);
   nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — Sufijo inicial y formato.** Recomendado: ` (1)`, ` (2)`… con un espacio antes del
  paréntesis y antes de la extensión (`informe (1).pdf`), como pide el issue #98 y como
  hacen los navegadores al descargar duplicados. Alternativa: empezar en `(2)` para casar con
  `uniqueEntryNames` del ZIP (`documentsZip.ts:18-33`); no recomendado porque el primer
  duplicado quedaría `(2)` sin haber `(1)`.
- **O-2 — Dónde componer el nombre.** Recomendado: en `generationService.uploadDocument`
  (servicio), dejando `useStartGeneration` intacto; alternativa: en `useStartGeneration.start`
  antes de llamar al servicio. En ambos casos la función pura y la consulta paginada son las
  mismas y los tests equivalentes.
- **O-3 — Aviso visible del renombrado.** Recomendado: no añadir Snackbar; el nombre nuevo se
  ve en Documentos y en la generación. Alternativa: aviso breve «Se subió como «informe
  (1).pdf»» tras crear la generación; requiere propagar el nombre devuelto por el POST
  (`DocumentDto.filename`), que hoy `uploadDocument` descarta (`documentService.ts:22-25`).
- **O-4 — Comparación de nombres.** Recomendado: `trim` + minúsculas (insensible a
  mayúsculas), sin quitar acentos ni normalizar formas Unicode. Alternativa estricta:
  sensible a mayúsculas; peor porque Windows/OneDrive ya tratan `Acta.pdf` y `acta.pdf` como
  iguales y el usuario las vería duplicadas.
- **O-5 — Fallo de la consulta de nombres.** Recomendado: best-effort (subir con nombre
  original si falla el listado, sin bloquear la generación); alternativa estricta: abortar la
  subida si no se pueden leer los nombres (más seguro contra duplicados, peor UX y un fallo de
  red secundario bloquearía generar). Cualquiera que se elija, documentarlo en §13.

## 9. Riesgos

- **Carrera (dos subidas a la vez):** dos pestañas/sesiones consultan los mismos nombres y
  eligen el mismo `(1)` antes de que la otra termine; sin `unique` en backend pueden quedar
  dos `informe (1).pdf`. Mitigación: es un caso raro en la SPA mono-usuario; se documenta y
  la solución garantizada (índice único o renombrado atómico en servidor) queda como pendiente
  de backend en §12. No fingir que la regla cliente es atómica.
- **Listado grande:** si hay cientos/miles de documentos, son varias peticiones secuenciales
  antes de subir; el caso normal es 1. Mitigación: `limit=100`, paginar con `offset` real y
  cancelar con el `signal`; no bloquear si falla.
- **Coste/rendimiento:** la consulta es de metadatos (no descarga blobs); entra en el mismo
  `phase: "uploading"` y no cambia el presupuesto de bundle (helper pequeño en `shared/utils`,
  sin dependencias).
- **Doble extensión / puntos raros:** `a.tar.gz`, nombres con puntos o sin extensión; tests
  de la función pura con último punto; no romper nombres normales.
- **Nombres largos:** añadir ` (N)` alarga el nombre; el backend no impone longitud al
  `filename` (`schema.sql:12-20` text), pero conviene no generar sufijos absurdos (el bucle
  empieza en 1 y para en el primer hueco).
- **Regresión de tests de subida:** `generationService.test.ts` espera
  `uploadDocumentMock` llamado con el mismo `file` (`:48-53`); al añadir el listado y el
  posible renombrado, actualizar el mock y los casos sin perder la verificación de identidad
  cuando no hay colisión.
- **Cobertura:** helper y servicio nuevos necesitan tests para no romper umbrales.

## 10. Criterios de cierre

- [ ] `nextAvailableFilename` puro en `shared/utils` con tests de todos los casos de §7.1;
      libre → igual; colisión → `stem (1).ext`; siguientes → `(2)`, `(3)`…; extensión tras el
      último punto; comparación sin mayúsculas.
- [ ] `listDocumentFilenames` pagina `GET /documents?limit=100&offset=…` hasta `total`, corta
      con página vacía, respeta el `signal` y tiene tests.
- [ ] `generationService.uploadDocument` consulta, renombra el `File` si hay colisión y sube
      con el nombre libre; sin colisión sube el original; fallo no-abort → best-effort con
      nombre original; abort → propaga; tests con `File` renombrado (contenido/tipo iguales,
      `name` nuevo).
- [ ] El nombre persistido se ve en Documentos, Resultados y ejecución (checklist manual §7.2,
      incluido subir dos veces el mismo nombre y el borrado que libera el `(1)`).
- [ ] `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
      `npm run perf:check` verdes, con output real en §13.
- [ ] Sin cambios fuera de §6 (`git show --stat` acotado); backend, contrato y `schema.sql`
      intactos; sin dependencias nuevas; `uniqueEntryNames` del ZIP intacto.
- [ ] Tests de subida existentes actualizados; cobertura sin bajar umbrales.
- [ ] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado, §13 con
      evidencia real, rama/commit empujados; el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `8810ebc` (2026-12-23; d-19 y d-20 no tocan los archivos citados) |
|---|---|
| Subida en frontend | `frontend/src/features/generation/hooks/useStartGeneration.ts:55-67,108-141` · `frontend/src/features/generation/pages/GenerationPage.tsx:25,51-55` · `frontend/src/features/generation/services/generationService.ts:25-32` · `frontend/src/features/generation/services/documentService.ts:5-26` |
| Listado de documentos | `frontend/src/features/documents/services/documentsService.ts:34-44` · `frontend/src/features/documents/hooks/useDocuments.ts:26-31` · `frontend/src/features/documents/index.ts:1-7` · `backend/ai_service/api/routes/documents.py:42-49` |
| Backend de subida y nombre | `backend/ai_service/services/documents.py:62-104` · `backend/ai_service/clients/storage.py:46-47` · `backend/ai_service/repositories/supabase_documents.py:40-60` · `backend/supabase/schema.sql:12-20` |
| Nombre visible en generaciones | `frontend/src/features/generation/services/generationDto.ts:64` · `backend/ai_service/repositories/supabase_generations.py:31,60` |
| Sufijos en ZIP (no se toca) | `frontend/src/features/documents/utils/documentsZip.ts:18-33` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` · `frontend/src/features/generation/services/generationService.test.ts:48-53` · `frontend/src/features/generation/services/documentService.test.ts:21-33` |

## 12. Pendientes para la serie (d-21+; NO en este issue)

- Unicidad garantizada en servidor: índice único o renombrado atómico en `documents.filename`
  (issue de backend aparte) si se quiere cubrir la carrera de dos subidas concurrentes; la
  regla de este issue es cliente y best-effort.
- Añadir la misma regla a cualquier futura vía de subida que no pase por
  `generationService.uploadDocument` (hoy no existe otra; Documentos no sube).
- Unificar la convención de sufijos entre documentos persistidos (`(1)`) y entradas de ZIP
  (`uniqueEntryNames`, `(2)`) si el responsable quiere una sola regla visual.

## 13. Estado de implementación

<!-- Lo llena quien implementa. Cabecera a 🟡, checklist marcado, evidencia real de lint/build/
test/test:coverage/perf:check y rama/commit. Sin implementar: 🔲 redactado el 2026-12-22;
reverificado contra main 8810ebc (d-19 y d-20) el 2026-12-23, sin cambios de contenido. -->

**Estado:** 🔲 pendiente de implementar (reverificado 2026-12-23 contra `main` `8810ebc`; sin
cambios de contenido ni corrida de implementación).

### 13.1 Contraste de §2 con el árbol vivo

<!-- Anotar aquí cualquier diferencia encontrada antes de tocar código. -->

### 13.2 Evidencia de pruebas

<!-- Pegar output real de npm run lint, npm run build, npm run test, npm run test:coverage y
npm run perf:check, y el tamaño de la carga inicial. -->

### 13.3 Prueba manual

<!-- Resultado del checklist §7.2 y observaciones. -->
