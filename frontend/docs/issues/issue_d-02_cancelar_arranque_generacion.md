# Issue d-02 — Cancelar el arranque de una generación («Iniciando generación…»)

> **Estado:** ✅ cerrado (2026-12-15; implementado en la rama `issue_d-02`, commit `2f5bca7`;
> revisado y probado en vivo; redactado 2026-12-13)
> **Rama:** implementado en `issue_d-02` (desde `main`, `aafa4d1`); el documento viaja con la
> rama y no depende de ella.
> **Revisión 2026-12-15:** refs re-verificadas sobre `main` (`e45d5c4`); rótulo visible
> actualizado a «Iniciando generación…» (d-09) y contexto de d-05/F9-05 ya cerrados.
> **Cierre 2026-12-15:** revisión de código y vivos con mock (detalle en §13, «Revisión y
> cierre»); prueba manual del responsable con backend real conforme.
> **Prioridad:** media · **Depende de:** nada · **Tipo:** UX + cancelación de peticiones
> (AbortController) + limpieza del documento subido

## 1. Qué hay que hacer (resumen ejecutivo)

Hoy, al pulsar «Generar casos de prueba», el botón pasa a «Iniciando generación…» y bloquea el
formulario hasta que el backend responde el 202; en esa ventana no hay ninguna salida. Añadir un
control «Cancelar» visible durante toda la ventana que aborte la petición en curso y, cuando el
documento ya se haya subido y no exista ninguna generación para él, lo borre para que no quede
nada guardado. Sin cuenta atrás y sin diálogo: el botón existe mientras la operación está en
vuelo y actúa de inmediato. Cancelar una ejecución del pipeline queda fuera de este issue (d-05,
ya implementado y cerrado).

## 2. Contexto del problema (qué hace hoy el código)

Referencias re-verificadas sobre `main` (`e45d5c4`) el 2026-12-15.

- El arranque son DOS peticiones secuenciales dentro de una sola llamada:
  `POST /documents` (multipart con el archivo completo) y después `POST /generations`
  (`src/features/generation/services/generationService.ts:27-40`).
- La ventana visible es una sola bandera: `isCreating` se enciende al empezar y se apaga en el
  `finally` (`src/features/generation/hooks/useStartGeneration.ts:29,33-52`). Cubre exactamente
  desde el clic hasta el 202; el `onStarted` que pinta el pipeline corre justo antes del
  `finally` (`useStartGeneration.ts:41-48`; cableado en `GenerationPage.tsx:38-43`).
- No hay `AbortSignal` en ese camino: `documentService.uploadDocument` acepta un `signal` y
  nunca se le pasa (`documentService.ts:18`; la llamada en `generationService.ts:28` va sin
  segundo argumento), y el hook no crea ningún `AbortController`
  (`useStartGeneration.ts:33-52`). La infraestructura ya existe: `request`/`uploadFormData`
  aceptan `signal` (`src/shared/api/http.ts:10-14,74-104`) y `isAbortError` está disponible
  (`src/shared/api/ApiError.ts:31-32`).
- Cancelar hoy mostraría un error falso: `startErrorMessage` no distingue un `AbortError` y
  caería en «No se pudo iniciar la generación. Inténtalo nuevamente.»
  (`useStartGeneration.ts:8-22`).
- Durante el envío el formulario entero queda bloqueado: `locked = disabled || isSubmitting`
  (`DocumentUploadCard.tsx:81`) deshabilita picker, reemplazo, borrado del archivo y el switch;
  el botón muestra spinner y el texto «Iniciando generación…» (`DocumentUploadCard.tsx:263-274`).
- El backend ya ofrece las piezas de limpieza: `DELETE /api/v1/documents/{id}` responde 204 y
  borra fila y objeto de Storage (`backend/ai_service/api/routes/documents.py:61-75`;
  `services/documents.py:143-144`), y rechaza con 409 `DOCUMENT_IN_USE` si existe CUALQUIER
  generación, activa o final (`services/documents.py:126-141`; `core/errors.py:26-27`). El
  esquema refuerza lo mismo con `generations.document_id ... on delete restrict`
  (`backend/supabase/schema.sql:27`). El frontend todavía no usa ese DELETE
  (`documentService.ts:1-3`).
- `GET /api/v1/generations` admite el filtro `document_id` (`routes/generations.py:39-48`); el
  servicio del frontend no lo usa (`generationService.ts:51-65`). El DTO de la lista ya trae
  `document_id` (`generationDto.ts:63`).
- Cancelar la ejecución del pipeline ya existe y está cerrado: F9-05 (backend, estado
  `cancelled`, `POST /api/v1/generations/{id}/cancel` en `routes/generations.py:79-92`) y d-05
  (frontend). Este issue NO toca ese flujo; `/events` sigue en 501
  (`routes/generations.py:95-104`).

## 3. Objetivos medibles

1. Con la red limitada (DevTools, «Slow 4G») y un PDF de ~20 MB, el control «Cancelar» es
   visible y accionable durante toda la subida; al pulsarlo, el formulario vuelve a `idle` en
   ≤ 1 s y el archivo sigue seleccionado.
2. Ninguna cancelación produce un `Alert` de error: produce un aviso neutro («Carga cancelada»).
3. Si la generación no llegó a crearse, el documento no queda: se observa un `DELETE
   /api/v1/documents/{id}` con 204 en la pestaña Network y un `GET
   /api/v1/generations?document_id=…` previo con lista vacía.
4. Si la generación ya se había creado (carrera), no se borra nada y el aviso lo dice; la
   ejecución aparece en Recientes tras el `reload`.
5. El doble clic no dispara dos arranques (se conserva el guardia `inFlight`) y «Cancelar» dos
   veces no rompe.
6. `npm run build` y `npm run lint` verdes, sin cambios visuales fuera de la tarjeta de carga y
   sin regresiones en las vistas de generación, historial de generaciones y resultados.

## 4. Alcance

**Dentro**

- Fases del arranque en el hook (`idle | uploading | creating`) y `cancel()` con
  `AbortController`.
- Paso del `signal` por `generationService` y `documentService`; separación de
  `startGeneration` en subida y creación para conocer el `documentId` entre ambas.
- Control «Cancelar» en `DocumentUploadCard`, con etiquetas por fase.
- Limpieza best-effort: consulta por `document_id` y `DELETE /documents/{id}`.
- Mensajes y avisos (sin diálogo) y reintento inmediato con el mismo archivo.

**Fuera**

- Cancelar una ejecución del pipeline (ya implementado en d-05 / F9-05, cerrados).
- Barra de progreso real de subida (requiere XHR; `fetch` no expone progreso de request).
- Cuenta atrás, retención de N segundos o cualquier «undo» artificial.
- Timeout de subida y aborto al desmontar la vista (se declaran en §9).
- Purga de documentos huérfanos en el backend, idempotencia/cliente-genera-uuid o cambios de
  contrato.
- Cualquier cambio en `shared/hooks/useAsyncData.ts`, en el polling o en las vistas de historial
  de generaciones y resultados.

## 5. Diseño

### 5.1 Fases del arranque

`useStartGeneration` pasa a exponer `phase: 'idle' | 'uploading' | 'creating' | 'cancelling'`
además de `isCreating` (derivado: `phase !== 'idle' && phase !== 'cancelling'`, o una bandera
aparte para no romper la tarjeta). La fase es la que decide etiqueta y si «Cancelar» está
habilitado:

```
idle ──clic──▶ uploading ──(201 documents)──▶ creating ──(202)──▶ idle + onStarted
                   │                              │
                   └────── Cancelar ──────────────┴──▶ cancelling ──▶ idle
```

- `documentId` vive en un `useRef` del hook y se fija al volver de la subida.
- El `AbortController` también vive en un `useRef`; se crea al iniciar y se descarta en el
  `finally`.
- `cancel()` es idempotente: si ya está en `cancelling`, no hace nada.

### 5.2 Cancelar

1. `controller.abort()` — `fetch` rechaza de inmediato con `AbortError` en el cliente.
2. El `catch` del hook distingue `isAbortError(e)` y NO escribe error: fija un aviso neutro y
   vuelve a `idle`. El `finally` ya libera `inFlight` (`useStartGeneration.ts:46-49`).
3. Si hay `documentId`, se dispara la limpieza de §5.3 sin bloquear la UI (el formulario ya está
   desbloqueado).

### 5.3 Limpieza del documento (tres ramas)

Al cancelar con `documentId` conocido:

1. `GET /api/v1/generations?document_id=<id>&limit=1`.
2. Lista vacía → `DELETE /api/v1/documents/<id>`.
   - 204 → aviso «Cancelada. No se guardó nada».
   - 409 `DOCUMENT_IN_USE` → tratar como rama 3 (la generación existía y el `GET` la vio vacía
     por la carrera del insert).
   - Cualquier otro error → aviso «Cancelada, pero no se pudo limpiar el documento».
3. Lista con una generación → no borrar; aviso «La ejecución ya se había registrado y continúa
   en el servidor; aparecerá en Recientes» y `recent.reload()`. No se sigue automáticamente
   (D-2).

Por qué esta forma y no `DELETE` directo: el 409 no dice qué generación es, y la consulta previa
sí; y el `restrict` de la FK garantiza que la carrera nunca deja un documento borrado con una
generación viva (`schema.sql:27`). Si el `GET` y el `DELETE` se cruzan con el insert en vuelo,
el resultado es siempre uno de los dos estados válidos: nada guardado o generación viva.

Si el abort cae durante la subida (sin `documentId`), no hay nada que borrar desde el cliente;
si el servidor alcanzó a completar la escritura, queda un documento huérfano invisible (§9).

### 5.4 Mensajes y estados visuales

- Botón «Cancelar» rojo (`variant="outlined" color="error"`), junto al botón principal, visible
  solo en `uploading` y `creating`. En `cancelling` pasa a «Cancelando…», deshabilitado.
- El botón principal queda deshabilitado con el texto de fase: «Subiendo documento…» y
  «Creando ejecución…». Hoy dice «Iniciando generación…» para las dos
  (`DocumentUploadCard.tsx:272`); el cambio es informativo, no funcional.
- Sin cuenta atrás: la ventana real es 1-2 s con un TXT y decenas de segundos con un PDF de
  20 MB (piso fijo de round trips + bytes). Un temporizador fijo mentiría en los dos extremos
  (D-1).
- Avisos: `Alert severity="info"` para «Carga cancelada» y para «No se guardó nada»;
  `severity="warning"` para la rama 3. El aviso se descarta al iniciar otro arranque.

### 5.5 Reintento

El archivo permanece seleccionado y el formulario desbloqueado; el siguiente clic vuelve a
subir el mismo archivo. No hay deduplicación por checksum en el backend (cada subida genera un
`uuid` nuevo, `services/documents.py:73`), así que no hay nada que reutilizar ni que limpiar.

### 5.6 Accesibilidad

- `aria-label="Cancelar la generación en curso"` en el botón; `aria-busy` en la tarjeta
  mientras `phase !== 'idle'`.
- El foco no debe perderse al desaparecer el botón: se deja en el botón principal (o en el
  contenedor de la tarjeta si el principal está deshabilitado).

### 5.7 Decisiones cerradas

- **D-1 — Sin cuenta atrás ni retención.** Decisión del responsable (2026-12-13): el control
  actúa de inmediato; la ventana se observa, no se mide. Copiar el patrón de «deshacer envío»
  costaría N segundos a todos para proteger un error de 1-2 s.
- **D-2 — No auto-seguir tras la rama 3.** Cancelar y acabar siguiendo la ejecución se
  contradicen; se avisa y se ofrece verla en Recientes.
- **D-3 — Consultar y luego borrar.** Ver §5.3.
- **D-4 — La limpieza no bloquea la UI.** El desbloqueo ocurre al abortar; la consulta y el
  borrado corren después y solo afectan al aviso.
- **D-5 — Sin diálogo de confirmación** en esta fase: es barata y reversible (el archivo sigue
  seleccionado). La confirmación es para la fase de pipeline (d-05).

## 6. Archivos que cambian

| Archivo | Cambio |
|---|---|
| `src/features/generation/hooks/useStartGeneration.ts` | `phase`, `AbortController`, `cancel()`, manejo de `AbortError`, disparo de la limpieza; conserva `inFlight` |
| `src/features/generation/services/generationService.ts` | `startGeneration` se parte en `uploadDocument` (delega) y `createGeneration(documentId, cfg, signal)`; nuevo `listByDocument(documentId, signal)`; se documenta la limpieza al cancelar |
| `src/features/generation/services/documentService.ts` | `uploadDocument(file, signal)` pasa el signal; nuevo `deleteDocument(id, signal)` |
| `src/features/generation/components/DocumentUploadCard.tsx` | botón «Cancelar»/«Cancelando…», prop `onCancel`, `phase` en lugar de `isSubmitting` para las etiquetas (mantener compatibilidad si otro llamador usa `isSubmitting`) |
| `src/features/generation/pages/GenerationPage.tsx` | cablear `onCancel`, pasar `phase`, mostrar avisos y `recent.reload()` en la rama 3 |

**No se toca**

- `src/shared/api/http.ts` (ya soporta `signal` y `DELETE`; `RequestOptions.method` incluye
  `"DELETE"` en `http.ts:11`).
- `src/shared/hooks/useAsyncData.ts`, `useExecutionProgress.ts`, `useRecentExecutions.ts`.
- `src/features/history/**`, `src/features/traceability/**`, `src/app/**`.
- Backend: nada (la limpieza usa endpoints existentes).

## 7. Pruebas

No hay runner en el frontend: la verificación es build + lint + checklist manual.

```bash
cd frontend
npm run build      # tsc -b && vite build
npm run lint       # eslint .
```

Manual (DevTools → Network, throttling «Slow 4G» para hacer visible la ventana):

1. TXT de 50 KB: clic → «Cancelar» aparece un instante y desaparece; no se puede pulsar.
   Comportamiento correcto (la ventana ya terminó).
2. PDF de ~20 MB: clic → «Cancelar» visible; pulsarlo durante la subida → formulario libre en
   ≤ 1 s, aviso «Carga cancelada», sin `POST /generations` en Network.
3. Con la generación ya creada (simular red lenta en el segundo POST): cancelar → aviso
   «La ejecución ya se había registrado…», sin `DELETE /documents`, y la ejecución aparece en
   Recientes tras `reload`.
4. Rama limpia: cancelar tras completarse la subida → `GET /generations?document_id=…` vacío y
   `DELETE /documents/{id}` 204; repetir el clic con el mismo archivo funciona.
5. Doble clic rápido en «Generar»: un solo `POST /documents`.
6. Cancelar dos veces seguidas: sin errores en consola, un solo `DELETE` (o ninguno).
7. Servidor caído (`VITE_API_URL` a un host inválido): cancelar no produce `Alert` de error y
   el mensaje de red no aparece.
8. Revisar que el historial de generaciones, los resultados y el detalle siguen igual (sin
   `console.error`, sin avisos nuevos).

## 8. Decisiones abiertas

Ninguna bloqueante. Quedan como preferencia de implementación, con recomendación:

- **O-1 — ¿El aviso vive en la tarjeta o en la página?** Recomendado: en la página, junto a la
  alerta de generación en curso (`GenerationPage.tsx:66-80`), para un solo lugar de avisos.
- **O-2 — ¿`phase` sustituye a `isSubmitting` en la tarjeta o conviven?** Recomendado: `phase`
  como prop nueva y `isSubmitting` derivado dentro de la tarjeta, sin tocar otros usos.
- **O-3 — Texto del aviso neutro.** Recomendado: «Carga cancelada.» / «Cancelada. No se guardó
  nada.» (breves, sin prometer nada sobre tokens).

## 9. Riesgos

- **Huérfano al abortar la subida.** Si el cuerpo ya llegó y el corte cae mientras el backend
  escribe en Storage, el documento queda registrado y el cliente no lo sabe. Hoy es invisible (no
  hay UI de documentos; la añade d-12, aún 🔲) y el borrado manual posterior existe; se declara
  como límite conocido.
- **Carrera del insert.** Resuelta por el `restrict` y por la rama 3; se prueba en el caso 3.
- **Doble limpieza.** `cancel()` idempotente y `inFlight`; el segundo clic no debe emitir otro
  `DELETE`.
- **Desmontaje a mitad de envío.** Navegar fuera de la vista durante `uploading` no se trata
  aquí: la petición sigue y la generación aparecerá en Recientes (comportamiento actual). Si el
  responsable lo quiere, va como pendiente de la serie (§12).
- **Sin timeout de subida.** `fetch` no tiene timeout; una subida colgada deja la UI bloqueada
  hasta que el navegador corta. Este issue no lo arregla, pero «Cancelar» es la salida manual
  (motivo adicional para el control).
- **Base integrada.** d-01, d-01-v2/v3, d-05 y d-09 ya están en `main`; este issue parte de ese
  árbol (refs verificadas el 2026-12-15 sobre `e45d5c4`).

## 10. Criterios de cierre

Leyenda: [x] verificado; la evidencia de navegador es la prueba en vivo con mock offline (§13,
«Revisión y cierre») y la prueba manual del responsable con backend real.

- [x] `npm run build` y `npm run lint` verdes (re-ejecutados en la revisión: 812 módulos y misma
      tabla de chunks que §13).
- [x] «Cancelar» visible en `uploading` y `creating`; actuando de inmediato. _(vivo: aparece en «Subiendo documento…» / «Creando ejecución…»; el formulario se libera en ~55 ms)_
- [x] Cancelar durante la subida: sin `POST /generations`, formulario desbloqueado, archivo
      conservado, aviso neutro. _(vivo: log del mock solo con `POST /documents`; aviso «Carga cancelada.»; sin Alert de error)_
- [x] Rama limpia: `GET` por `document_id` vacío + `DELETE /documents` 204. _(vivo: aviso «Cancelada. No se guardó nada.»; orden GET→DELETE en el log)_
- [x] Rama 3: sin `DELETE`, aviso de ejecución registrada y fila en Recientes. _(vivo con mock; incluye el fallback 409 `DOCUMENT_IN_USE`)_
- [x] Sin `Alert` de error por `AbortError`. _(vivo con mock)_
- [x] Doble clic y doble cancelación sin efectos duplicados. _(vivo: un solo `POST /documents`; una sola limpieza)_
- [x] Historial de generaciones, resultados, detalle y polling intactos (no se tocaron sus
      archivos; build verde).
- [x] §13 con fecha, archivos tocados, salida real de build/lint y cierre de la revisión.

## 11. Referencias

| Tema | Referencia |
|---|---|
| Arranque en dos peticiones | `frontend/src/features/generation/services/generationService.ts:27-40` |
| Hook del arranque | `frontend/src/features/generation/hooks/useStartGeneration.ts:8-55` |
| Cliente HTTP con `signal` | `frontend/src/shared/api/http.ts:10-14,74-104`; `ApiError.ts:31-32` |
| Tarjeta de carga y botón | `frontend/src/features/generation/components/DocumentUploadCard.tsx:81,263-274` |
| Cableado en la página | `frontend/src/features/generation/pages/GenerationPage.tsx:38-43,66-80,90-99` |
| `POST /documents` / `DELETE /documents` | `backend/ai_service/api/routes/documents.py:24-37,61-75` |
| Reglas de borrado y 409 | `backend/ai_service/services/documents.py:126-141`; `core/errors.py:26-27` |
| FK restrict | `backend/supabase/schema.sql:27` |
| Filtro `document_id` | `backend/ai_service/api/routes/generations.py:39-48` |
| Cancelación del pipeline (fuera de alcance) | `backend/docs/prompts_fases/Fase 9/issue_f9-05_cancelacion_generaciones.md` |

## 12. Pendientes para la serie (d-05+; NO en este issue)

- **d-05 — «Cancelar» en la vista de ejecución:** ya implementado y cerrado ✅ (junto con F9-05);
  no forma parte de este issue.
- **Progreso real de subida** con XHR en `shared/api` (hoy `fetch`, `http.ts:53`).
- **Timeout de subida / aborto al desmontar** y su aviso correspondiente.
- **Purga de documentos huérfanos** en backend (job o endpoint administrativo), solo si el
  volumen de huérfanos lo justifica.

## 13. Estado de implementación

**Fecha:** 2026-12-15 · **Rama:** `issue_d-02` (desde `origin/main`, `aafa4d1`) ·
**Commit de código:** `2f5bca7` (este documento se actualiza en el commit siguiente).

### Archivos tocados

| Archivo | Cambio |
|---|---|
| `src/features/generation/hooks/useStartGeneration.ts` | `phase` (`idle/uploading/creating/cancelling`), `AbortController` y `documentId` en `useRef`, `cancel()` idempotente, `AbortError` → aviso neutro (`notice`) en vez de `error`, limpieza §5.3 en segundo plano (`cleanupDocument`), `dismissNotice`; conserva `inFlight` e `isCreating` (derivado) |
| `src/features/generation/services/generationService.ts` | `startGeneration` → `uploadDocument` (delega) + `createGeneration(documentId, cfg, signal)`; nuevo `listByDocument(documentId, signal)` (`limit=1`); tipo `GenerationStartConfig`; documentada la limpieza |
| `src/features/generation/services/documentService.ts` | `deleteDocument(id, signal)` (el `signal` de `uploadDocument` ya existía y ahora se pasa) |
| `src/features/generation/components/DocumentUploadCard.tsx` | props `phase` y `onCancel`; `isSubmitting` derivado de `phase` si se pasa (compatibilidad); etiquetas «Subiendo documento…»/«Creando ejecución…»; botón «Cancelar»/«Cancelando…» (`outlined`, `error`, `aria-label`); `aria-busy`; foco al principal o al contenedor |
| `src/features/generation/pages/GenerationPage.tsx` | cablea `phase`/`onCancel`; `Alert` del aviso (info/warning, descartable) junto a la alerta de generación en curso; `refreshRecent` también en la rama 3 |

«No se toca» respetado: sin cambios en `shared/**`, `history/**`, `traceability/**`, `app/**` ni
backend.

### Decisiones abiertas aplicadas (§8, con la recomendación)

- **O-1:** el aviso vive en la página, justo debajo de la alerta de generación en curso.
- **O-2:** `phase` es prop nueva; `isSubmitting` se mantiene y solo se usa si no llega `phase`.
- **O-3:** «Carga cancelada.» / «Cancelada. No se guardó nada.»; rama 3: «La ejecución ya se
  había registrado y continúa en el servidor; aparecerá en Recientes.» (warning); fallo de
  limpieza: «Cancelada, pero no se pudo limpiar el documento.» (warning).

### Desviaciones y detalles respecto al diseño

- Mientras la limpieza corre, el aviso muestra «Carga cancelada.» y luego se sustituye por el
  resultado de la rama; si se inicia otro arranque antes, el resultado de la limpieza antigua se
  descarta (contador de intentos) y no pisa el aviso nuevo.
- Si el 202 llega a la vez que «Cancelar» (la promesa resuelve con el `signal` ya abortado), se
  trata como cancelación: no se llama a `onStarted` y la limpieza cae en la rama 3 (no se sigue,
  D-2).
- En `cancelling` el botón principal vuelve a «Generar casos de prueba» deshabilitado (sin
  spinner); dura lo que tarda en propagarse el `AbortError` (inmediato).
- Sin cambios funcionales para llamadores que solo pasen `isSubmitting` (siguen viendo
  «Iniciando generación…»).

### Verificación

`npm run build` (en `frontend/`):

```
> tsc -b && vite build

vite v8.3.4 building client environment for production...
transforming...
✓ 812 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.65 kB │ gzip:   0.35 kB
dist/assets/traceability-2lQ3D9LQ.css          17.41 kB │ gzip:   3.67 kB
dist/assets/textSearch-DH7MpOtE.js              0.21 kB │ gzip:   0.18 kB
dist/assets/HistoryRoute-Dg-Oc9vc.js            0.23 kB │ gzip:   0.19 kB
dist/assets/ExecutionDetailRoute-CcdAodFC.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-CIPtozns.js          0.32 kB │ gzip:   0.24 kB
dist/assets/rolldown-runtime-WkwZ5CU-.js        0.59 kB │ gzip:   0.36 kB
dist/assets/stageProgress-BBG55kBx.js           8.93 kB │ gzip:   3.77 kB
dist/assets/browser-COvFJyPI.js                 9.29 kB │ gzip:   4.66 kB
dist/assets/GenerationsRoute-Bavqd-pY.js       14.41 kB │ gzip:   5.33 kB
dist/assets/history-eXd75fof.js                21.22 kB │ gzip:   7.21 kB
dist/assets/index-CwTSGM0C.js                  29.28 kB │ gzip:  10.60 kB
dist/assets/generation-BUn6Mpd2.js             31.41 kB │ gzip:   9.82 kB
dist/assets/vendor-react-BHoNP8NK.js          312.54 kB │ gzip:  98.70 kB
dist/assets/vendor-mui-BewO5n4g.js            368.62 kB │ gzip: 113.50 kB
dist/assets/traceability-DIaJnQPV.js          483.65 kB │ gzip: 153.48 kB

✓ built in 2.75s
```

`npm run lint`:

```
> generatecases@0.0.0 lint
> eslint .
```

(sin avisos ni errores).

**Pendiente para la revisión:** la checklist manual de §7 (DevTools, «Slow 4G», PDF ~20 MB,
rama 3 con el segundo POST ralentizado, servidor caído) no se ejecutó en esta sesión: no hubo
navegador ni backend levantados. Los criterios de §10 marcados como «código» se verificaron por
lectura del flujo, no en red real.

### Revisión y cierre (2026-12-15)

- **Alcance:** `git show --stat` de `2f5bca7` = los 5 archivos de §6; «No se toca» intacto; los
  dos commits de docs solo tocan este issue. Rama `issue_d-02` empujada en `279b8fe`, base
  `aafa4d1` (merge-base con `main`).
- **Build y lint:** re-ejecutados en la revisión; verdes, con 812 módulos y la misma tabla de
  chunks declarada arriba.
- **Vivo con mock offline** (`dist` + servidor Node en el mismo origen, puerto 4311; sin tocar
  backend ni Supabase): «Cancelar» visible en `uploading`/`creating` con `aria-busy="true"`;
  cancelar en subida libera el formulario en ~55 ms con «Carga cancelada.», sin Alert de error,
  archivo conservado y foco en el botón principal, log solo con `POST /documents`; cancelar en
  creación emite `GET …?document_id=…` vacío → `DELETE /documents/{id}` 204 → «Cancelada. No se
  guardó nada.»; rama 3 (generación ya registrada) muestra el aviso `warning`, no borra y
  recarga Recientes; el 409 `DOCUMENT_IN_USE` cae en la rama 3; doble clic en «Generar» = un
  solo `POST /documents`; doble «Cancelar» = una sola limpieza.
- **Manual del responsable** (Vite 5173 + backend local): confirmó en vivo que la cancelación
  funciona; da el visto bueno para el PR.
- **Límites declarados, sin documentación nueva:** huérfano si el abort cae con la escritura ya
  hecha en el servidor (§9) y pendientes de la serie (§12).
