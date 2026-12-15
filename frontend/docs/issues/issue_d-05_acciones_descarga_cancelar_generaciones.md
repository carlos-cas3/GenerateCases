# Issue d-05 — Acciones en el Historial de generaciones y en el pipeline: descarga por etapas, cancelar, refresco y rutas coherentes

> **Estado:** 🟡 implementado (2026-12-14, `issue_d-01`, sin push); pendiente de revisión visual del responsable. Ver §13.
> **Rama:** escrito sobre `issue_d-01` (HEAD `1038309`; incluye el renombre visible de las
> vistas a «Historial de generaciones» y «Resultados» del 2026-12-14, aún sin commit en el
> árbol al redactar). La rama no se asume: confirmar con `git branch -r --contains <commit>`
> dónde vive la implementación; este issue se escribe junto a d-01/d-03/d-04.
> **Numeración:** d-05 es el siguiente libre tras d-04. NO consume d-02 (issue vivo y aparte:
> «Cancelar el arranque de una generación», sobre la subida; ver §2.1). Comprobado en
> `origin/main`, `origin/issue_d-01` y `origin/issue-innecestext` el 2026-12-14: no existe
> d-05 en ninguna rama remota.
> **Prioridad:** media-alta · **Depende de:** F9-05 del backend (🔲 redactado: estado
> `cancelled`, `cancelled_at` y `POST /generations/{id}/cancel`) **solo para el botón
> «Cancelar» y el estado `cancelled`**. La selección, la descarga en cliente, el refresco,
> las acciones del pipeline, «Ver resultados» y las rutas no dependen de backend nuevo.
> GitHub #27 (abierto: descarga zip del Historial en backend) no se consume aquí; ver §2.4.
> **Tipo:** presentación + acciones de tabla + exportación en cliente (ZIP) + navegación/rutas
> **Nota de uso:** §2, §5 y §11 son la recolección hecha al redactar (refs verificadas sobre
> el árbol vivo el 2026-12-14). Quien implementa contrasta §2 y §5 con el árbol y una corrida
> (fixtures o backend local) antes de tocar código; si algo no coincide, lo anota en §13 y lo
> consulta, no lo corrige en silencio.

## 1. Qué hay que hacer (resumen ejecutivo)

Siete ajustes alrededor del «Historial de generaciones» (`/generation`) y del pipeline
(`/generation/:id`), más la coherencia de rutas:

1. **Acciones por fila en el Historial de generaciones.** La fila suma dos acciones a la
   existente (ojo «Ver pipeline»): **Descargar** y **Cancelar** (X roja). «Cancelar» solo está
   habilitado mientras la generación sigue activa (En espera/En ejecución) y queda gris en
   `completed`/`failed`/`cancelled`. Antes de cancelar se pide confirmación.
2. **Selección múltiple.** Checkboxes como en Resultados; la descarga se puede pedir para una
   fila o para N seleccionadas. El «Cancelar» es por fila (no masivo).
3. **Descarga real (ZIP).** Sin backend nuevo: el navegador arma un `.zip` con la configuración
   y los resultados que publica `GET /generations/{id}`. Un modal pregunta qué se descarga:
   «Todo» (marcado por defecto) o secciones sueltas (Configuración, P1…P6). Funciona igual con
   una o varias generaciones seleccionadas. No incluye listas completas de HU/RF/clústeres/
   casos (no hay endpoint que las publique; ver §2.4).
4. **Refresco visible y cabecera.** La cabecera de la tarjeta queda en dos bloques: título y
   descripción a la izquierda, botón «Actualizar» más grande a la derecha. Al pulsarlo se ve
   una animación de recarga (icono girando + barra indeterminada, filas presentes, `aria-busy`)
   durante la petición y un mínimo perceptible.
5. **Pipeline con las mismas acciones.** En `/generation/:id` se añaden **Descargar** (mismo
   modal, generación precargada), **Cancelar** (misma confirmación y reglas de habilitado) y
   **«Ver resultados»**, que lleva a la ficha de Resultados (`/history/:id`) cuando la
   generación ya terminó (Completada, Fallida o Cancelada).
6. **Estado `cancelled` en el frontend.** Contraparte visual de F9-05: mapeo de `cancelled` y
   `cancelled_at` en generación y etapas, chip «Cancelada», filtro «Canceladas», texto
   «Cancelando…» mientras hay intención de cancelar y la ficha de Resultados mostrando
   resultados parciales de una cancelada.
7. **Rutas coherentes.** `/generations` (Historial de generaciones), `/generations/:id`
   (pipeline), `/results` (Resultados) y `/results/:id` (ficha de resultados), con
   redirecciones desde `/generation*` y `/history*`.

**Nota de dependencia:** el botón «Cancelar» y el estado `cancelled` requieren F9-05
(backend). Hoy no existen ni el endpoint ni el estado (§2.1); el resto del issue puede
implementarse sin esperarlo.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (HEAD `1038309`) y el árbol local del 2026-12-14.

### 2.1 Verificación de d-02 y del botón «Cancelar» del pipeline

- **d-02 no es el botón «Cancelar» del pipeline.** `frontend/docs/issues/issue_d-02_cancelar_arranque_generacion.md`
  cubre únicamente el «Cancelar» de la ventana de arranque («Iniciando ejecución…»): abortar
  la subida y, si no se creó generación, borrar el documento. Su §1 lo dice explícito:
  «Cancelar una ejecución del pipeline queda fuera de este issue» (`:17-18`), y su §4/§12 lo
  repiten (`:90,293-297`). Su D-5 deja la confirmación para la fase del pipeline.
- **La cancelación del pipeline es F9-05 (backend), redactado y sin implementar.**
  `backend/docs/prompts_fases/Fase 9/issue_f9-05_cancelacion_generaciones.md` declara estado
  🔲 (`:3`) y propone `GenerationStatus.CANCELLED` / `StageStatus.CANCELLED`, columna
  `cancelled_at`, `POST /api/v1/generations/{id}/cancel` (202/404/409) y corte cooperativo
  (`:16-21,72-93,142-158,220-237`). Su §3/§4.8 apunta como dueño de la UI al issue d-05 del
  frontend (`:115-116,239-245`, actualizado el 2026-12-14): **esa contraparte es este d-05**.
- **El backend actual no tiene nada de cancelación.** Las rutas son solo `POST /generations`,
  `GET /generations`, `GET /{id}`, `DELETE /{id}` y `/events` (501)
  (`backend/ai_service/api/routes/generations.py:25-88`); `DELETE` responde 409 mientras está
  activa (`:62-76`). Los enums solo tienen cuatro estados de generación y cinco de etapa
  (`backend/ai_service/schemas/generations.py:11-24`), y los `check` de `schema.sql` solo
  admiten esos valores (`backend/supabase/schema.sql:28-29,47-48`). Un grep de `cancelled` /
  `cancel_` en `backend/ai_service`, `schema.sql` y `docs/openapi.yaml` no devuelve nada.
- **El frontend espeja esos cuatro estados cerrados.** `ExecutionStatus` / `StageStatus` en
  `frontend/src/shared/types.ts:2-9`; DTO `ApiGenerationStatus` / `ApiStageStatus` en
  `generationDto.ts:8-9`; `Record` de mapeo en `generationMappers.ts:16-29`; etiquetas y
  filtros en `shared/components/statusConfig.ts:12-40`. Un valor nuevo sin mapeo rompe los
  `Record` (F9-05 §4.8).
- **Semántica única: acción terminal, sin pausa ni reanudación.** F9-05 D-10 la deja fuera de
  alcance (`:332`) y su §3 remite a #57 (`:112`), que es reutilizar P1/P2 de una generación
  anterior en una generación nueva, no reanudar una cancelada. En toda la UI el nombre es
  **«Cancelar»** (estado intermedio «Cancelando…»), nunca «Parar» ni «Detener» (D-9).
- Conclusión: **hoy no existe el botón «Cancelar» del pipeline ni contrato para él**; d-05
  define la UI y declara la dependencia, no se simula el endpoint.

### 2.2 Historial de generaciones (vista actual)

- Página `GenerationsPage`: H1 «Historial de generaciones» y subtítulo
  (`GenerationsPage.tsx:46-55`), tarjeta de filtros y `GenerationListCard`.
- `GenerationListCard` recibe solo `onOpen` como acción (`GenerationListCard.tsx:27-44`); las
  columnas son Documento, Fecha, Estado, Progreso, Clustering + Acciones (`:46,181-193`), y
  la única acción por fila es el ojo con tooltip «Ver pipeline» (`:95-106`). No hay columna
  de checkbox ni selección múltiple. La paginación es 5/10/25/50 (`generationListQuery.ts:14`).
- La lista **no hace polling**: `useGenerationList` carga al montar y con `reload`
  (`useGenerationList.ts:10-24`); `useAsyncData` mantiene los datos anteriores durante la
  recarga (`keepPreviousData: true`, `useAsyncData.ts:183-192`). `isFetching` es `true`
  mientras hay consulta (`useAsyncData.ts:186`).
- Hoy «Actualizar» solo se deshabilita; no hay animación: botón `size="small"`
  (`GenerationListCard.tsx:133-143`, ~31 px de alto en vivo), sin spinner ni barra; la tabla
  marca `aria-busy` únicamente con `isLoading` de la primera carga (`:182`), no con
  `isFetching`.
- La cabecera por defecto de `BaseCard` ya usa dos bloques: `CardHeader` con `display:flex`,
  `justifyContent:space-between`, `flexWrap:wrap` (`CardHeader.tsx:29-66`); texto a la
  izquierda (`:42-62`) y acción a la derecha (`:63-65`). En vivo el DOM del botón «Actualizar»
  cuelga de `Box css-1nhueke` (ese `CardHeader`) y el botón queda a la derecha a 749 px, pero
  es pequeño y, al envolver por ancho, puede caer a la izquierda. El pedido del responsable
  es fijar la división en dos bloques con el botón más grande y a la derecha (§5.3).

### 2.3 Vista de seguimiento del pipeline (vista actual)

- `ExecutionPage` tiene flecha de volver (`ExecutionPage.tsx:116-124`), título/estado y
  duración (`:271-316`), banda de progreso (`ProgressBand`, `:157-204`), carril `StageRail`
  y `StageDetailDialog` (`:326-339`). **No tiene acciones** de descarga, cancelación ni enlace
  a la ficha de Resultados.
- Estados sin generación: «no disponible» (`:231-246`) y error de primera carga (`:248-266`).
- Ruta actual `/generation/:executionId` (`paths.ts:9-10`); el botón de volver navega a
  `ROUTES.generationList` (`ExecutionRoute.tsx:15`). La ficha de Resultados vive en
  `/history/:executionId` (`paths.ts:6-7`), fuera de la feature de generación.

### 2.4 Qué datos existen para descargar y qué no

- `GET /api/v1/generations/{id}` (`backend/ai_service/api/routes/generations.py:51-59`)
  devuelve `Generation`: `configuration` (`semantic_clustering_enabled`, `method_type`;
  `generationDto.ts:44-47,66`), `stages` con `status`, `error_message`, `error_code`,
  `warnings`, `llm_runs`, `runtime_info`, `started_at`, `completed_at` (`:30-42`), `summary`
  (solo al completar; `:53-59,68`), `error_message` y marcas de tiempo (`:61-73`).
- `mapGeneration` descarta hoy `method_type`: solo expone `semanticGrouping`
  (`generationMappers.ts:99-113`). Para exportar «configuración» completa hay que mapear
  `method_type` (o el objeto `configuration`).
- Etapas visibles: `p1…p6`; `p7` está oculta en el mapper compartido (`HIDDEN_STAGE_KEYS`,
  `stageVisibility.ts:1-8`; `mapStages`, `generationMappers.ts:95-97`) y no trae
  `runtime_info` (es stub). `runtime_info` por etapa (verificado en
  `__fixtures__/generation-completed-clustering.json`): P1 12 claves (configuración +
  conteos/distribuciones), P2 10 (modelo, configuración, conteos, clasificación), P3 6
  (modelo de embeddings, lotes), P4 5 (`cluster_sizes`, clústeres, sin asignar), P5 7
  (unidades, requisitos cubiertos), P6 14 (modelo, configuración, unidades, casos,
  no cubiertos). Los `warnings` traen `code`, `message` y `details`; los `llm_runs` solo en
  P2/P6.
- **No hay endpoint de listas de artefactos.** Las tablas `user_stories`,
  `functional_requirements`, `clusters`, `test_cases`… existen en `backend/supabase/schema.sql:64-230`,
  y `backend/docs/openapi.yaml:455-560+` documenta `/user-stories`, `/requirements`,
  `/clusters`, `/test-cases`, etc., pero no hay handlers en
  `backend/ai_service/api/routes/` (solo `documents.py`, `generations.py`, `health.py`); en
  el backend local del 2026-12-14 esas rutas responden 404. `GET /events` sigue en 501
  (`generations.py:79-88`). Una descarga con las listas completas sería un issue de backend.
- La descarga del Historial (Resultados) sigue **simulada**: arma un `.txt` con los datos
  visibles (`frontend/src/features/history/services/historyService.ts:33-45`;
  `mocks/downloadMocks.ts`). GitHub #27 («Backend - Descargar múltiples historial de
  ejecuciones zip») está abierto; no se consume aquí.
- `frontend/package.json:12-20` no tiene librería de ZIP; `saveBlob` ya existe
  (`shared/utils/saveBlob.ts`).
- La lista `GET /generations?limit≤100` trae cada generación con sus etapas completas; se
  puede exportar con `GET /generations/{id}` para obtener el detalle fresco de cada id
  seleccionado.

### 2.5 Impacto del estado `cancelled` (contraparte F9-05)

Además de los tipos/Records de §2.1, un `cancelled` sin tratar rompe o deja incompletos:

- `shared/components/statusConfig.ts:12-40` (etiquetas, `STATUS_LABEL`, filtro compartido);
  `StatusChip` usa `STAGE_STATUS_CONFIG` (`StatusChip.tsx:17-20`); `StatusIcon` tiene `switch`
  con `completed/failed/skipped/in_progress/default` (`StatusIcon.tsx:14-40`).
- `stageDetail.ts:413-427` (`emptyStageText` no tiene caso `cancelled`);
  `stageProgress.ts:4` (`isFinalStage` solo completed/skipped).
- `TraceabilityPage.tsx:36-37`: `isFinished` solo admite `completed` o `failed`; el aviso
  «Aún no hay resultados» saldría para una cancelada con resultados parciales.
- `ExecutionDetailHeader.tsx:13-18` (`completionText` no distingue cancelada).
- `HistoryFiltersCard`/`GenerationsPage` filtran con `STATUS_FILTER_OPTIONS` compartido
  (`statusConfig.ts:34-40`): agregar `Canceladas` allí actualiza ambas listas.
- `isActiveStatus` (`generationMappers.ts:125-127`) ya solo considera `pending`/`in_progress`;
  `cancelled` es terminal y detiene el polling de `useExecutionProgress` sin tocarlo.

### 2.6 Rutas actuales y desajuste con los nombres

- `paths.ts:4-11`: `generation` `/` (Nueva generación), `generationList` `/generation`,
  `executionDetail` `/generation/:executionId`, `history` `/history`, `historyDetail`
  `/history/:executionId`, `comparison` `/comparison`. Helpers `historyDetailPath` y
  `executionDetailPath` (`:13-19`).
- Los nombres visibles ya cambiaron (`navigation.tsx:16-27`: «Historial de generaciones» y
  «Resultados»), pero las URLs siguen `/generation` y `/history`: no concuerdan con lo que el
  usuario lee en el menú ni con el contenido (el detalle «Trazabilidad» vive bajo
  `/history/:id`).
- `AppShell` resalta el ítem por `matchPath` y trata `/` como coincidencia exacta
  (`AppShell.tsx:11-17`); `routes.tsx:29-45` monta las rutas y redirige `*` a `/`. No hay
  redirecciones desde URLs viejas.

### 2.7 Sin runner de pruebas

`package.json:6-11` no tiene script `test` y no hay `*.test.*`/`*.spec.*` en el frontend. La
evidencia es build + lint + checklist manual (y smoke test con los servicios levantados si
aplican).

## 3. Objetivos medibles

1. En `/generations` cada fila tiene checkbox de selección y tres acciones: Ver pipeline
   (ojo actual), Descargar y Cancelar. La cabecera de la tarjeta queda en dos bloques
   (título/descripción a la izquierda; «Actualizar» a la derecha) y el botón «Actualizar»
   mide ≥ 40 px de alto con icono + texto.
2. La selección múltiple funciona como en Resultados (por id, se conserva al cambiar página o
   filtros): muestra «N seleccionadas», «Limpiar selección» y un botón «Descargar (N)»; con
   una sola fila se descarga desde su acción de fila.
3. Pulsar Descargar (fila o selección) abre el modal de secciones: «Todo» marcado por
   defecto, más Configuración y P1…P6 con sus nombres; confirmar se deshabilita sin ninguna
   sección; se listan las generaciones destino (hasta 5 + «y N más…»).
4. Confirmar genera y descarga un `.zip` válido con una carpeta por generación y solo las
   secciones elegidas (manifiesto + configuración si se marcó + `pN.json` si se marcó), con
   los datos de `GET /generations/{id}`; los valores ausentes se exportan como `null`/vacío,
   nunca inventados; funciona igual con 1 o N generaciones; un fallo de red muestra error y no
   dispara archivo parcial.
5. Pulsar «Actualizar» muestra recarga visible (icono girando, barra indeterminada / estado
   `aria-busy` en la tabla, filas todavía visibles); dura el tiempo de la petición y al menos
   ~400 ms si la respuesta fue más rápida; el botón queda deshabilitado durante ese estado;
   no aparece en la carga inicial.
6. En `/generations/:executionId` hay acciones Descargar (mismo modal, generación
   precargada), Cancelar y «Ver resultados»; «Ver resultados» se ve solo cuando la generación
   terminó (Completada, Fallida o Cancelada) y navega a `/results/:executionId`; en estados
   activos no se muestra.
7. Cancelar: botón rojo con X visible en la fila y en la cabecera del pipeline; habilitado
   solo con la generación activa (`pending`/`in_progress`) y gris/deshabilitado en
   `completed`/`failed`/`cancelled`; al pulsarlo pide confirmación; confirmar llama a
   `POST /api/v1/generations/{id}/cancel`; 202 → se ve «Cancelando…» mientras siga activa con
   `cancelled_at`; al cerrar el pipeline queda el chip «Cancelada» y el botón gris; 409, 404 o
   error de red muestran aviso y refrescan la vista sin romperla.
8. Con F9-05 desplegado: `cancelled` se mapea sin romper los `Record`; chip «Cancelada» en
   generación/etapa «Cancelada» y filtro «Canceladas» en ambas listas; `isActiveStatus` sigue
   false y el polling se detiene; `/results/:id` muestra los resultados parciales de una
   cancelada (o la nota de resumen ausente) sin tratarla como fallo.
9. Rutas: `/generations`, `/generations/:executionId`, `/results`, `/results/:executionId`
   (más `/` y `/comparison`); `/generation*` y `/history*` redirigen con `replace` a su
   equivalente; todos los enlaces internos salen de `paths.ts`; F5/directo funcionan y el
   ítem activo del topbar es el correcto; los botones «Volver» caen en las listas nuevas.
10. El chunk inicial no crece por la librería ZIP (import dinámico; se descarga al exportar);
    tabla de chunks antes/después en §13.
11. `npm run lint` y `npm run build` verdes; el diff se limita a §6 y no toca el «No se toca».

## 4. Alcance

**Dentro**

- `GenerationsPage` y `GenerationListCard`: selección por checkbox, acciones por fila
  (ver pipeline/descargar/cancelar), barra de selección con «Descargar (N)», cabecera en dos
  bloques con «Actualizar» más grande y la animación de recarga.
- Diálogos nuevos: selector de secciones de descarga (reutilizable por lista y pipeline) y
  confirmación de cancelación; hook/módulo de descarga ZIP (fetch de detalles + armado +
  `saveBlob`).
- `generationService`: `cancelGeneration(id)` (POST); reutilizar `getGeneration(id)` para la
  exportación; DTO/mapper/tipos para `cancelled`, `cancelledAt` y `methodType`/configuración.
- `ExecutionPage`: acciones de cabecera (Descargar, Cancelar, Ver resultados) y navegación a
  la ficha de Resultados.
- `shared/types.ts`, `statusConfig.ts`, `StatusIcon.tsx`: estado `cancelled`, etiquetas
  («Cancelada»/«Canceladas») y un icono coherente.
- `stageDetail.ts` (`emptyStageText` para cancelada) y `TraceabilityPage`/`ExecutionDetailHeader`
  para que la ficha acepte `cancelled` y parciales.
- Rutas y redirecciones en `app/` (`paths.ts`, `routes.tsx`, componentes de redirección).

**Fuera (NO hacerlo aquí)**

- Implementar F9-05 en el backend (su issue) ni cambiar el contrato; d-05 solo consume el
  endpoint/estado cuando existan.
- Descargar listas completas de HU/RF/clústeres/casos ni la descarga real del Historial
  (#27 en backend); la descarga simulada de Resultados no se toca.
- Añadir polling a la lista de generaciones (sigue manual).
- Cancelar desde Resultados o cancelación masiva por selección.
- Cambiar la descarga simulada de Resultados ni unificarla con este ZIP (pendiente §12).
- Tocar el flujo de subida/arranque de d-02 (`GenerationPage.tsx`,
  `DocumentUploadCard.tsx`, `useStartGeneration.ts`, `useRecentExecutions.ts`).
- Renombrar carpetas/features internas (`features/history`, `features/generation`) ni tipos
  de dominio; solo URLs/rutas visibles y helpers de `app/`.
- Backend completo, `docs/openapi.yaml`, fixtures de `__fixtures__/`, `.env`.

## 5. Diseño

### 5.1 Acciones y selección en el Historial de generaciones

- Columnas: checkbox (padding checkbox) + Documento, Fecha, Estado, Progreso, Clustering,
  Acciones. El checkbox sigue el patrón de `ExecutionHistoryTableCard.tsx:425-442` (MUI
  `Checkbox`, `aria-label` con documento y fecha, fila `selected`).
- La selección vive en `GenerationsPage` como `selectedIds: string[]` sobre los ids cargados,
  igual que `HistoryPage` conserva selección al cambiar página/filtros; se deriva `selected`
  con `useMemo` para no quedar obsoleta. Al cambiar filtros/página no se limpia; «Limpiar
  selección» la vacía.
- Acciones por fila (`GenerationRow`):
  - **Ver pipeline**: el ojo actual (`VisibilityOutlinedIcon`, `color="success"`, tooltip
    «Ver pipeline») sin cambios.
  - **Descargar**: `IconButton` con `FileDownloadOutlinedIcon` (o `DownloadRoundedIcon`),
    tooltip «Descargar configuración y resultados», `aria-label` con documento y fecha; abre
    el modal de §5.2 con `[generation]` (si la fila está dentro de una selección mayor, la
    descarga de fila es solo esa fila; la selección se descarga con el botón «Descargar (N)»).
  - **Cancelar**: `IconButton` con `CloseRoundedIcon` (o `CancelOutlinedIcon`), `color="error"`,
    tooltip «Cancelar generación», `aria-label` con documento y fecha. `disabled` cuando
    `!isActiveStatus(generation.status)` (queda gris, mismo tamaño); tooltip en ese caso:
    «Solo disponible mientras la generación está en curso». Si está activa y ya tiene
    `cancelledAt`, se muestra un `CircularProgress size={16}` en el botón, `disabled` y
    tooltip «Cancelando…». Al pulsarlo abre el diálogo de confirmación (§5.4).
- Con `selected.length > 0`, entre la cabecera y la tabla se muestra una barra compacta:
  «N seleccionada(s)» (`aria-live="polite"`), botón «Limpiar selección» y botón
  «Descargar (N)» con icono de descarga, que abre el modal de §5.2 con los objetos
  `Generation` seleccionados. «Actualizar» permanece en la cabecera.
- `GenerationsPage` es dueña de los estados de los diálogos (`downloadTargets: Generation[]`,
  `cancelTarget: Generation | null`), de la llamada al servicio de cancelación y de los
  avisos (`Snackbar`/`Alert` de éxito/error). Tras un 202 de cancelación, la página llama
  `reload()`; la lista no hace polling, así que «Cancelando…» permanece hasta que el usuario
  pulse «Actualizar» o vuelva a entrar (documentado en §9).

### 5.2 Descarga en cliente (ZIP) y modal de secciones

- **Fuente de datos:** para cada id a exportar, `generationService.getGeneration(id, signal)`
  (detalle fresco; no confiar en la fila cacheada). Si falla cualquiera, se cancela la
  descarga completa y se muestra «No se pudo preparar la descarga. Inténtalo nuevamente.» sin
  guardar archivo.
- **Secciones ofrecidas:** `config` (Configuración de la generación) y las etapas visibles
  `p1…p6` (títulos de las etapas del `Generation` seleccionado; catálogo compartido; P7 no se
  ofrece porque está oculta y no trae resultados, §2.4). El modal (`GenerationDownloadDialog`,
  reutilizado en lista y pipeline) muestra:
  - Resumen de destinos: número y lista de documentos (máx. 5 + «y N más…»), como
    `ConfirmDownloadDialog` de Resultados.
  - Checkbox maestro **«Todo»** (marcado por defecto; `indeterminate` si hay selección
    parcial). Al desmarcarlo se desmarcan todas; al marcar cualquier sección se recalcula.
  - Checkboxes: `Configuración de la generación` y `P1 — <título>`, …, `P6 — <título>`.
  - Botón primario `Descargar ZIP` deshabilitado si no hay secciones o mientras se prepara;
    durante el trabajo muestra `CircularProgress` y «Preparando ZIP…», impide cerrar el
    diálogo y, si falla, muestra un `Alert` dentro sin cerrar. Botón secundario «Cancelar»
    deshabilitado mientras se prepara.
- **Estructura del ZIP** (una carpeta por generación, aunque haya una sola):
  ```
  generacion_<slug-documento>_<id8>.zip           (una generación)
  generaciones_<n>_<YYYYMMDD-HHmm>.zip            (varias)
    <slug-documento>_<id8>/
      manifest.json
      configuracion.json        (si se marcó Configuración)
      p1.json … p6.json         (solo las etapas marcadas)
  ```
  `<slug-documento>` sin extensión y saneado (sin acentos, espacios ni caracteres de ruta),
  `<id8>` = primeros 8 caracteres del uuid. Los nombres recomendados quedan en §8 (O-4).
- **Contenido JSON** (UTF-8, indentado 2; claves del modelo de UI, camelCase):
  - `manifest.json`: `{ id, documentName, status, createdAt, startedAt, completedAt,
    cancelledAt, errorMessage, summary, includedSections }` (los ausentes como `null`;
    `includedSections` = ids de secciones efectivamente exportadas).
  - `configuracion.json`: `{ semanticClusteringEnabled, methodType }` (requiere mapear
    `method_type` en `Generation`, §2.4).
  - `pN.json`: `{ key, title, status, startedAt, completedAt, durationLabel, errorMessage,
    errorCode, warnings, llmRuns, runtimeInfo }` tal como los tiene el modelo `ExecutionStage`
    (con `null` donde no haya dato; no inventar métricas).
- **Armado del ZIP:** añadir una dependencia ligera (recomendado `fflate`, §8 O-1) y cargarla
  con `import()` dinámico dentro de la función de descarga para que no entre en el chunk
  inicial; actualizar `package.json` y `package-lock.json`. Guardar con `saveBlob` de
  `shared/utils/saveBlob.ts`. Estado/hook (`useGenerationDownload` o similar) con
  `isDownloading`, guarda contra doble clic y `DownloadResult` como
  `useDownloadExecutions.ts:14-66`; sin retardo artificial (`delay` no se usa).
- **Límite honesto:** el ZIP contiene configuración, resumen y agregados por etapa
  (`runtime_info`, `warnings`, `llm_runs`, tiempos, errores) que ya publica la API; no
  contiene listas de HU/RF/clústeres/casos porque la API no las expone (§2.4, #27).

### 5.3 Refresco: cabecera y animación

- **Cabecera en dos bloques:** título + descripción en un `Box` izquierdo (`flex: 1 1 auto`,
  `minWidth: 0`) y el botón «Actualizar» en un `Box` derecho (`flexShrink: 0`, `ml: "auto"`,
  alineado al borde derecho) dentro de la misma fila; en anchos estrechos el botón puede bajar
  de línea, pero queda alineado a la derecha. Puede hacerse con `headerAction` de `BaseCard`
  (ya dos hijos en `CardHeader.tsx:42-65`) o con `header` propio de la tarjeta; si se toca
  `CardHeader` compartido, verificar que las demás tarjetas no cambian.
- **Botón más grande:** `size="medium"`, `variant="outlined"`, `startIcon={<RefreshRoundedIcon />}`,
  `sx` con altura mínima 40 px y padding horizontal cómodo; texto «Actualizar» (o
  «Actualizando…» durante la recarga) y `disabled` mientras el estado de refresco está activo.
- **Animación de recarga (solo tras pulsar «Actualizar», no en la carga inicial):**
  - Icono del botón girando con `@keyframes` (rotación continua) mientras dura el estado;
    respetar `@media (prefers-reduced-motion: reduce)` desactivando el giro (queda la barra).
  - `LinearProgress` indeterminada (altura 2–3 px) como primera línea del contenido de la
    tarjeta, encima de la tabla, con `aria-label="Actualizando generaciones"`.
  - Tabla con `aria-busy={isLoading || isRefreshing}` y atenuación ligera (`opacity: 0.6`,
    `pointer-events: none` mientras refresca); las filas actuales se mantienen (no se vuelve a
    esqueleto: `isLoading` es false porque `keepPreviousData` conserva datos).
  - Duración: el estado empieza al pulsar y termina cuando acaba la petición (`isFetching`
    falso) **y** pasaron al menos ~400 ms desde el clic, para que se perciba también con
    respuestas rápidas del backend local; no se añade espera si la petición tarda más.
    Implementación sugerida: estado local en `GenerationsPage` con temporizador y limpieza al
    desmontar; `reload()` del hook `useGenerationList`.
- **Carga inicial:** sigue con el esqueleto actual (`isLoading`) y `aria-busy` en la tabla;
  el indicador nuevo es solo para el refresco manual.

### 5.4 Pipeline: mismas acciones y «Ver resultados»

- En `ExecutionPage`, cuando hay `generation`, añadir a la cabecera (cluster derecho, con
  `flexWrap` para móvil) el grupo de acciones:
  - **Ver resultados**: `Button` (outlined o tono primario, con icono p. ej.
    `AssessmentOutlinedIcon`) visible solo si `generation.status` es `completed`, `failed` o
    `cancelled`; navega a `resultDetailPath(generation.id)` (ruta de §5.6). Con estado activo
    no se renderiza (la ficha mostraría «Aún no hay resultados»).
  - **Descargar**: `Button`/`IconButton` con icono de descarga, tooltip «Descargar
    configuración y resultados»; abre `GenerationDownloadDialog` con `[generation]`
    (disponible en cualquier estado; en activo exporta lo que haya).
  - **Cancelar**: `Button` `color="error"` `variant="outlined"` con icono X/`Cancel`, texto
    «Cancelar», `disabled` si la generación no está activa (gris, sigue visible); si está
    activa con `cancelledAt`, muestra `CircularProgress` y «Cancelando…» deshabilitado. Al
    pulsarlo abre el diálogo de confirmación.
- **Diálogo de confirmación** (`ConfirmCancelGenerationDialog`, compartido lista/pipeline):
  título «¿Cancelar esta generación?», texto con documento y aviso: «Se detendrá el pipeline al
  terminar la etapa o llamada en curso; se conservarán los resultados ya generados y la
  generación quedará como Cancelada.»; acciones «Volver» (autoFocus) y «Cancelar generación»
  (contenida `color="error"`, `CircularProgress` mientras `isCancelling`). Siguiendo d-02
  D-5, la confirmación es de esta fase. El error de la petición se muestra dentro del diálogo
  o en un `Snackbar` de la vista, sin cerrar si se quiere reintentar.
- Al confirmar: `generationService.cancelGeneration(id)`; 202 → cerrar diálogo y
  `progress.reload()` (y en lista `reload()`); 409 `GENERATION_NOT_ACTIVE` o 404 → mensaje
  «La generación ya no está en ejecución.» y refrescar; error de red → «No se pudo cancelar.
  Inténtalo nuevamente.» y estado intacto.
- En los estados «no disponible» o error de primera carga (`ExecutionPage.tsx:231-266`) no se
  muestran acciones.
- `useExecutionProgress` no cambia: sigue sondeando cada 2 s mientras `isActiveStatus`
  (`generationMappers.ts:125-127`); al llegar a `cancelled` deja de sondear.

### 5.5 Estado `cancelled` (contraparte frontend de F9-05)

- **Tipos y contrato:** `shared/types.ts` añade `"cancelled"` a `ExecutionStatus` (y por
  tanto a `StageStatus`); `generationDto.ts` añade `'cancelled'` a `ApiGenerationStatus` y
  `ApiStageStatus` y `cancelled_at: string | null` a `GenerationDto`;
  `generationMappers.ts` añade `cancelled` a ambos `Record` y mapea `cancelledAt` en
  `Generation` (y `configuration`/`methodType` según §5.2); `Generation`
  (`features/generation/types.ts:69-79`) gana `cancelledAt?: string` y `methodType`/config.
- **Servicio:** nuevo `generationService.cancelGeneration(id, signal?)`:
  `POST /generations/${id}/cancel` (sin cuerpo), respuesta 202 `GenerationDto`; devolver
  `mapGeneration(dto)` o void; las `ApiError` ya traen `code` (`GENERATION_NOT_ACTIVE`,
  `GENERATION_NOT_FOUND`).
- **Vocabulario (opción A extendida):**
  - `statusConfig.ts`: `STATUS_CONFIG.cancelled = { label: 'Cancelada', tone: 'neutral' }`
    (se propaga a `STAGE_STATUS_CONFIG` por el spread de `:20-23`); `STATUS_LABEL.cancelled`;
    `STATUS_FILTER_OPTIONS` añade `{ value: 'cancelled', label: 'Canceladas' }` al final. El
    filtro aparece en ambas listas porque ambas usan las opciones compartidas.
  - `StatusIcon.tsx`: caso `cancelled` con icono propio (p. ej. `CancelOutlinedIcon` o
    `BlockRoundedIcon`), tono neutro.
  - `stageDetail.ts` `emptyStageText`: caso `cancelled` → «La etapa se canceló antes de
    publicar resultados.» (o texto equivalente; usarlo también en la ficha).
- **Vistas:**
  - Lista de generaciones: chip automático «Cancelada»; barra de progreso en gris
    (`color="inherit"` o neutro) cuando `status === "cancelled"` (no azul de "en curso");
    botón Cancelar gris. Si `status` activo y `cancelledAt`, mostrar «Cancelando…» junto al
    chip o en el botón (misma regla que §5.1/§5.4).
  - `ExecutionPage`: al pasar a `cancelled`, el chip global dice «Cancelada», el carril marca
    la etapa en curso como cancelada (si F9-05 la marca) y las pendientes conservan su texto;
    «Ver resultados» ya está visible; botón Cancelar gris; sin banda de error (`failed` no es
    el caso).
  - Ficha de Resultados: `TraceabilityPage.isFinished` pasa a
    `completed | failed | cancelled`; una cancelada muestra `TraceabilityResults` (con
    `summary` parcial si F9-05 lo escribió; si es null, las tarjetas «—» con la nota «La
    ejecución no publicó resumen.»); `ExecutionDetailHeader.completionText` muestra
    «Cancelada el …» cuando `status === 'cancelled'` (con `cancelledAt ?? completedAt`), en
    vez de «Terminada el …»; no se pinta `ExecutionFailureCard` (solo `failed`).
  - Resultados (lista): el chip y el filtro «Canceladas» salen de la fuente compartida; la
    comparación/descarga simulada heredan `HISTORY_STATUS_LABEL` (alias de `STATUS_LABEL`),
    sin cambios propios.
- **Orden de despliegue:** el mapeo de `cancelled` debe estar desplegado antes de que alguna
  generación pueda quedar `cancelled` en un entorno con usuarios (F9-05 §4.8). Desplegar
  F9-05 (backend) y d-05 (frontend) de forma coordinada; si el backend aún no tiene
  `/cancel`, no simular el endpoint: la verificación en vivo de esa parte se hace con la
  rama de F9-05.

### 5.6 Rutas coherentes

- Renombrar las URLs para que concuerden con los nombres visibles, manteniendo el estilo
  inglés actual (`/comparison`):

  | Vista | URL actual | URL nueva |
  |---|---|---|
  | Nueva generación | `/` | `/` (sin cambio) |
  | Historial de generaciones | `/generation` | `/generations` |
  | Pipeline (seguimiento) | `/generation/:executionId` | `/generations/:executionId` |
  | Resultados | `/history` | `/results` |
  | Ficha de resultados | `/history/:executionId` | `/results/:executionId` |
  | Comparación | `/comparison` | `/comparison` |

- `paths.ts`: actualizar `ROUTES` y los helpers (`resultsPath`/`resultDetailPath` y
  `executionDetailPath`, o nombres equivalentes) para que ninguna vista escriba strings de
  ruta; actualizar los imports en `routes.tsx`, `navigation.tsx`, `AppShell.tsx` (usa
  `ROUTES`), `GenerationRoute.tsx`, `GenerationsRoute.tsx`, `ExecutionRoute.tsx`,
  `HistoryRoute.tsx`, `ExecutionDetailRoute.tsx`, `ExecutionPage.tsx` y `TraceabilityPage.tsx`.
- **Redirecciones:** añadir rutas que redirijan con `<Navigate replace>` de `/generation` →
  `/generations`, `/generation/:executionId` → `/generations/:executionId` (resolviendo el
  param), `/history` → `/results` y `/history/:executionId` → `/results/:executionId`, antes
  del wildcard `*` (`routes.tsx:43-44`). Un componente `LegacyExecutionRedirect` /
  `LegacyResultRedirect` que lea `useParams` y preserve el id.
- `AppShell`: con los `href` nuevos, `matchPath` ilumina «Historial de generaciones» en
  `/generations` y `/generations/:id`, y «Resultados» en `/results` y `/results/:id`; `/`
  sigue exacto (`AppShell.tsx:11-17`). Verificar no romper el caso especial de `/`.
- Botones «Volver»: el del pipeline (`ExecutionPage`) apunta a `ROUTES.generationList`
  (`/generations`); el de la ficha (`TraceabilityPage`) a `ROUTES.results` (`/results`).
- No se cambian nombres de archivos/features internas (`features/history` sigue llamándose
  así) ni el texto de las etiquetas de navegación (ya son «Historial de generaciones» y
  «Resultados»).
- Verificar en el despliegue que el fallback de SPA sirve las URLs nuevas (el `vercel.json`
  actual solo deshabilita deploy por git; comprobar en el proyecto Vercel si hace falta
  rewrite comodín, igual que ya necesitan las rutas actuales).

### 5.7 Decisiones cerradas (responsable, 2026-12-14)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Acciones por fila en el Historial de generaciones: Ver pipeline (existente), Descargar y Cancelar; checkbox de selección múltiple para descargar 1 o N; el cancelar es por fila | Cerrada |
| D-2 | «Cancelar» (X roja) habilitado solo mientras la generación está activa (`pending`/`in_progress`, lo que F9-05 permite cancelar) y gris/deshabilitado en estados finales; confirmación antes de cancelar el pipeline | Cerrada |
| D-3 | Descarga real en cliente en formato ZIP con la configuración y los resultados publicados por `GET /generations/{id}`; modal con «Todo» o partes (Configuración + P1…P6); sirve para una o varias; sin backend nuevo y sin listas de artefactos (§2.4) | Cerrada |
| D-4 | Tarjeta del Historial de generaciones con cabecera en dos bloques (texto izquierda, «Actualizar» más grande a la derecha) y animación visible al actualizar manteniendo las filas | Cerrada |
| D-5 | En el pipeline (`/generations/:id`) mismas acciones (Descargar, Cancelar) y «Ver resultados» hacia la ficha de Resultados cuando la generación terminó (Completada/Fallida/Cancelada) | Cerrada |
| D-6 | Rutas coherentes con los nombres: `/generations`, `/generations/:executionId`, `/results`, `/results/:executionId`, con redirecciones desde `/generation*` y `/history*` | Cerrada |
| D-7 | El estado `cancelled` de F9-05 se integra en el frontend con la opción A extendida: chip «Cancelada», filtro «Canceladas», etapa «Cancelada», tono neutro; despliegue coordinado con F9-05 | Cerrada |
| D-8 | d-02 (cancelar subida) y #27 (descarga zip backend) quedan fuera: no se toca la subida ni la descarga simulada de Resultados | Cerrada |
| D-9 | Nombre único «Cancelar» (estado intermedio «Cancelando…»), nunca «Parar» ni «Detener»: la acción es terminal, sin pausa ni reanudación (F9-05 D-10; #57 es reutilizar P1/P2 en otra generación, no reanudar) | Cerrada |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/package.json`, `package-lock.json` | Dependencia ZIP (`fflate` recomendada, §8 O-1); import dinámico |
| 2 | `frontend/src/app/paths.ts` | URLs nuevas (`/generations*`, `/results*`) y helpers |
| 3 | `frontend/src/app/routes.tsx` | Montaje con `ROUTES` nuevos y rutas de redirección |
| 4 | `frontend/src/app/GenerationRoute.tsx`, `GenerationsRoute.tsx`, `ExecutionRoute.tsx`, `HistoryRoute.tsx`, `ExecutionDetailRoute.tsx` | Navegación con helpers nuevos; redirecciones de params |
| 5 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Checkboxes, columna de acciones (ojo/descargar/cancelar), barra de selección, cabecera en dos bloques, botón Actualizar grande y animación de refresco; props nuevas |
| 6 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Estado de selección, dueño de diálogos/avisos, wiring de descarga/cancelación, retardo visual de refresco |
| 7 | `frontend/src/features/generation/components/GenerationDownloadDialog.tsx` | NUEVO: modal de secciones (Todo / Configuración / P1…P6), lista de destinos, estados de preparación/error |
| 8 | `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx` | NUEVO: confirmación de cancelación (compartido lista/pipeline) |
| 9 | `frontend/src/features/generation/hooks/useGenerationDownload.ts` | NUEVO: orquestación de descarga (fetch de detalles, ZIP, `saveBlob`, busy/errores) |
| 10 | `frontend/src/features/generation/utils/generationExport.ts` | NUEVO: construcción de secciones/JSON y del ZIP (funciones puras, testeables a mano) |
| 11 | `frontend/src/features/generation/services/generationService.ts` | `cancelGeneration(id, signal?)`; reutilizar `getGeneration` |
| 12 | `frontend/src/features/generation/services/generationDto.ts` | `'cancelled'` en ambos enums, `cancelled_at`, `method_type` (si falta en el tipo de export) |
| 13 | `frontend/src/features/generation/services/generationMappers.ts` | Mapeo de `cancelled`, `cancelledAt`, `methodType`/configuración; no tocar `isActiveStatus` |
| 14 | `frontend/src/features/generation/types.ts` | `cancelledAt?: string`; configuración/methodType |
| 15 | `frontend/src/features/generation/pages/ExecutionPage.tsx` | Acciones de cabecera (Descargar, Cancelar, Ver resultados), diálogo de cancelación, navegación a Resultados |
| 16 | `frontend/src/features/generation/utils/stageDetail.ts` | `emptyStageText` caso `cancelled` |
| 17 | `frontend/src/shared/types.ts` | `ExecutionStatus` con `"cancelled"` |
| 18 | `frontend/src/shared/components/statusConfig.ts` | `cancelled` en `STATUS_CONFIG`/`STATUS_LABEL`/`STATUS_FILTER_OPTIONS` |
| 19 | `frontend/src/shared/components/StatusIcon.tsx` | Icono para `cancelled` |
| 20 | `frontend/src/features/history/pages/TraceabilityPage.tsx` | `isFinished` incluye `cancelled`; navegación con helper nuevo |
| 21 | `frontend/src/features/history/components/ExecutionDetailHeader.tsx` | `completionText` «Cancelada el …» |
| 22 | `frontend/src/app/navigation.tsx`, `AppShell.tsx` | Solo si cambian las claves de `ROUTES`; las etiquetas visibles ya están |

**No se toca**

- Backend completo (`backend/**`), `docs/openapi.yaml`, `backend/docs/**` (F9-05 es otro
  issue).
- `frontend/src/features/generation/pages/GenerationPage.tsx`,
  `components/DocumentUploadCard.tsx`, `hooks/useStartGeneration.ts`,
  `hooks/useRecentExecutions.ts` y `services/documentService.ts` (flujo de d-02).
- `frontend/src/features/history/services/historyService.ts`,
  `mocks/downloadMocks.ts` y la descarga simulada de Resultados (#27).
- `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` más allá de lo
  que hereda de `statusConfig`/filtros compartidos (cambios de estado `cancelled` llegan por
  la fuente común; no reescribir su selección/acciones).
- `frontend/src/features/comparison/**`, `frontend/src/features/metrics/**`.
- `frontend/src/shared/hooks/useAsyncData.ts`, `useExecutionProgress.ts`,
  `shared/api/**`, `shared/utils/saveBlob.ts` (se reutilizan tal cual).
- `frontend/src/features/generation/utils/stageDetail.ts` salvo `emptyStageText`;
  `stageVisibility.ts`; fixtures de `__fixtures__/`; `.env`.

## 7. Pruebas

No hay runner en el frontend: evidencia = build + lint + checklist manual (y smoke test con
backend/frontend locales si están levantados).

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual (con red del navegador visible y, para cancelar, backend con F9-05):

1. **Cabecera:** en `/generations`, la tarjeta muestra título/descripción a la izquierda y el
   botón «Actualizar» más grande a la derecha (≥ 40 px); en móvil/estrecho baja de línea pero
   queda a la derecha.
2. **Refresco:** pulsar «Actualizar» → icono girando + barra indeterminada + tabla atenuada
   con `aria-busy`, filas visibles, botón deshabilitado; dura lo que la petición (mínimo
   ~400 ms); al terminar desaparece. No aparece en la carga inicial.
3. **Selección:** marcar 1 y varias filas → «N seleccionadas», «Limpiar selección» y
   «Descargar (N)»; cambiar página/filtros conserva la selección; limpiar la vacía.
4. **Modal descarga:** con 1 fila o con N seleccionadas, el botón descargar abre el mismo
   modal; «Todo» marcado por defecto; desmarcar Todo desmarca secciones; marcar una sección
   recalcula el maestro; confirmar deshabilitado sin secciones; lista de destinos truncada a 5
   + «y N más…».
5. **ZIP:** confirmar con Todo → se descarga `generacion_...zip` o `generaciones_...zip`;
   abrir el ZIP (Explorador/7-Zip) → una carpeta por generación con `manifest.json`,
   `configuracion.json` y `p1.json`…`p6.json`; revisar que `configuracion.json` lleva
   clustering y `method_type`, y que los `pN.json` llevan estado/tiempos/errores/warnings/
   llmRuns/runtimeInfo tal como se ven en la UI; con `runtime_info` null se exporta `null`
   (no se inventan métricas).
6. **Subconjunto:** desmarcar Todo y marcar solo P4 + Configuración → el ZIP solo trae
   `manifest.json`, `configuracion.json` y `p4.json`; con otro conjunto (p. ej. solo P2) los
   archivos incluidos coinciden con lo marcado.
7. **Descarga en lote:** seleccionar 2+ generaciones de distinto documento → un solo ZIP con
   una carpeta por generación; los nombres no colisionan; si se corta la red antes de
   confirmar, aparece el error y no se descarga archivo.
8. **Cancelar en la lista:** fila con estado final → X visible pero gris/deshabilitada y
   tooltip explicativo; fila activa (`En espera`/`En ejecución`) → X roja habilitada; al
   pulsarla pide confirmación; cancelar el diálogo no hace nada; confirmar envía
   `POST /api/v1/generations/{id}/cancel` (202), la vista recarga y la fila muestra
   «Cancelando…»/spinner mientras sigue activa; al actualizar tras el cierre del pipeline se
   ve «Cancelada» y la X gris.
9. **Cancelar en el pipeline:** en `/generations/:id` de una ejecución activa,
   «Cancelar» abre la misma confirmación; al confirmar se ve «Cancelando…» y el polling
   continúa hasta «Cancelada»; en una ejecución terminada el botón está gris; en estado
   «no disponible» no hay acciones. Simular error (backend sin endpoint o red cortada) →
   aviso y la vista no se rompe.
10. **Ver resultados:** en `/generations/:id` de una Completada y de una Fallida aparece
    «Ver resultados» y navega a `/results/:id`; en una En ejecución/En espera no aparece; en
    una Cancelada con resultados parciales sí aparece y la ficha muestra el resumen parcial o
    la nota de «no publicó resumen», sin tarjeta de fallo.
11. **Estados `cancelled`:** en Resultados y en Historial de generaciones el filtro incluye
    «Canceladas»; los chips dicen «Cancelada»; una etapa cancelada dice «Cancelada» y su
    detalle no rompe; no quedan `Record` sin mapear (tsc lo garantiza) ni errores de consola.
12. **Rutas:** visitar `/generations`, `/generations/:id`, `/results`, `/results/:id` directo
    y con F5; `/generation`, `/generation/:id`, `/history`, `/history/:id` redirigen a su
    equivalente conservando el id; el ítem activo del topbar es el correcto en lista y
    detalle; «Volver» caen en `/generations` / `/results`; ningún enlace interno apunta ya a
    `/generation*` o `/history*` (grep).
13. **Regresión:** Resultados (tabla, filtros, comparar, descargar simulado, eliminar),
    búsqueda de `/results/:id`, pipeline (carril, modal de etapa), portada `/` y comparación
    siguen funcionando sin errores de consola.
14. **Build:** `npm run lint` y `npm run build` verdes; tabla de chunks en §13 (chunk inicial
    sin la librería ZIP; no hay chunks nuevos de peso salvo el de exportación si lo hay).

### 7.1 Orden de trabajo y de commits (importante para la revisión)

El diff de la revisión se compara contra §6 y contra el «No se toca»; mezclar el renombre de
vistas y los documentos con la implementación hace ilegible esa comparación. Orden:

1. **Commit base (antes de implementar d-05):** renombre visible a «Historial de
   generaciones» / «Resultados» (navigation, GenerationsPage, ExecutionPage, HistoryPage,
   TraceabilityPage, ExecutionFiltersCard, ExecutionHistoryTableCard, useExecutions) + este
   issue d-05 + los ajustes de puntero/vocabulario en F9-05 y d-02. Si el árbol ya está
   limpio con todo esto commiteado, este paso no se repite. Mensaje sugerido:
   `docs+ui: renombre vistas y issue d-05`.
2. **Si el mismo implementador hace backend:** F9-05 en su propio commit (schema, openapi,
   schemas, endpoint, orquestador, tests) con su suite verde; no mezclarlo con el frontend.
3. **Frontend d-05 en commit propio (o sub-commits que todos compilen):** orden interno
   sugerido — (a) tipos/mapeo `cancelled` + `statusConfig`/`StatusIcon`/`emptyStageText`;
   (b) rutas y redirecciones; (c) exportación/ZIP + modal; (d) lista (selección, acciones,
   cabecera, refresco); (e) `ExecutionPage` (acciones y «Ver resultados») y
   `TraceabilityPage` (`cancelled`); (f) actualización de este issue (§13 y checklist).
4. **Si F9-05 no está en el árbol:** la parte de cancelación no se simula; se entrega el
   resto y en §13 se declara la brecha con los puntos del checklist sin marcar.

Despliegue: nunca exponer el endpoint de F9-05 con un SPA viejo (un `cancelled` sin mapear
rompe los `Record`); el mapeo de d-05 debe llegar primero o en la misma ventana que el
backend. En desarrollo local, F9-05 antes que la parte de cancelación de d-05.

## 8. Decisiones abiertas (preferencias no bloqueantes, con recomendación)

- **O-1 — Librería ZIP.** Recomendado: `fflate` con `import()` dinámico (pequeña, sin
  dependencias, API simple); alternativa `jszip`. Si el responsable prefiere no añadir
  dependencias, decirlo antes: exigiría un ZIP propio o esperar a #27 (backend).
- **O-2 — Duración mínima del indicador de refresco.** Recomendado: ~400 ms desde el clic
  cuando la respuesta sea más rápida; si el responsable prefiere estrictamente el tiempo real
  de la petición, quitarlo en una línea.
- **O-3 — Nombre de la ficha `/results/:id`.** Hoy el H1 es «Trazabilidad»
  (`TRACEABILITY_LABEL`, provisional en `history/constants.ts:8`). Recomendado: cambiarlo a
  «Resultado de la ejecución» para concordar con la ruta `/results/:id` y la acción «Ver
  resultados»; el cambio es la constante + H1. Si no se decide ahora, queda como pendiente
  §12.
- **O-4 — Nombres de archivo/carpeta del ZIP.** Recomendado el patrón de §5.2
  (`generacion_<slug>_<id8>.zip`, `generaciones_<n>_<fecha>.zip`, carpeta
  `<slug>_<id8>/`); el implementador puede ajustarlo manteniendo estabilidad, legibilidad y
  saneamiento de nombres.
- **O-5 — Generaciones con estados distintos en un mismo lote.** Recomendado: las secciones
  marcadas se aplican a todas; cada carpeta refleja el estado real de su generación (no se
  omiten silenciosamente etapas sin datos: su `pN.json` sale con su estado y `runtimeInfo`
  null).

## 9. Riesgos

- **F9-05 aún no existe en el backend.** El botón Cancelar no puede probarse contra el
  backend actual (404/409); no simular el endpoint. El mapeo de `cancelled` debe entrar
  antes o junto con la activación del endpoint (F9-05 §4.8): un estado desconocido rompe los
  `Record` de estado y `isActiveStatus`. Coordinar despliegue backend/frontend.
- **Descarga sin listas de artefactos.** El ZIP solo contiene lo que publica
  `GET /generations/{id}` (agregados, warnings, llm_runs, configuración, summary); las listas
  de HU/RF/clústeres/casos y la descarga real del Historial siguen pendientes de backend
  (#27/endpoints de resultados). Decirlo así en §13; no prometer lo que no trae.
- **Dependencia ZIP en el bundle.** Debe importarse dinámicamente; si se importa estático, el
  chunk inicial/vendor crece. Actualizar `package-lock.json` y verificar tabla de chunks.
- **Datos viejos o incompletos.** En el backend local hay generaciones completadas con
  `summary: null` y `runtime_info` null en varias etapas (datos de prueba antiguos): el ZIP y
  la ficha deben mostrar `null`/nota, no inventar métricas. Las filas de la lista pueden ser
  algo antiguas: la exportación re-consulta `GET /{id}` antes de armar el ZIP.
- **La lista no hace polling.** Tras un 202 de cancelación, «Cancelando…» no cambiará solo a
  «Cancelada» hasta «Actualizar» o reentrar (el pipeline sí encuesta cada 2 s). Es el
  comportamiento esperado por diseño actual; si se pide refresco automático de activas, va a
  §12.
- **P7 oculta.** La descarga ofrece solo P1..P6 (etapas visibles, sin `runtime_info` en P7).
  Si P7 se vuelve visible/real más adelante, actualizar el catálogo del modal.
- **Redirecciones y rutas viejas.** `${id}` en la ruta vieja debe resolverse con
  `useParams` antes de navegar; el wildcard `*` (`routes.tsx:43-44`) no debe tapar las
  redirecciones. F5/directo en el hosting SPA: verificar el fallback de Vercel para las rutas
  nuevas (el `vercel.json` no define rewrites; las rutas actuales ya son directas).
- **Duplicación de estado «Cancelando…».** Se deriva de `status activo && cancelledAt`; no
  crear un estado local que sobreviva al refresco/reload. Tras 202, recargar y confiar en el
  backend.
- **`method_type` descartado por el mapper.** Si no se añade a `Generation`, la configuración
  exportada saldría incompleta; agregarlo en DTO/mapper/tipo y verificarlo en el ZIP.
- **Refresco percibido en local.** Con backend local la petición puede durar <100 ms: sin el
  mínimo de O-2 la animación sería invisible; con O-2 el botón queda deshabilitado ese
  instante (no confundir con doble clic).

## 10. Criterios de cierre

- [x] Objetivos §3 (1-11) verificados; evidencia en §13.
- [x] `npm run lint` y `npm run build` verdes; tabla de chunks en §13 (inicial sin la lib ZIP).
- [x] Diff acotado a §6 salvo las desviaciones declaradas en §13.5; «No se toca» intacto (`git status` y `git diff --stat`).
- [x] Checklist §7 corrido (con backend local; para cancelar, F9-05 o la brecha declarada en
      §13 sin marcar ese punto como verificado). F9-05 estaba disponible (backend en memoria); los puntos 7 y 13 solo en parte, ver §13.4.
- [x] Cabecera a 🟡 y §13 lleno (quien implementa), con el commit/rama entregado para
      revisión (si trabaja en otra máquina, commit y push antes de devolver). Commits en `issue_d-01`, **sin push**.
- [ ] Revisión visual del responsable; solo él pasa a ✅ (nadie cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| d-02 (cancelar arranque, no el pipeline) | `frontend/docs/issues/issue_d-02_cancelar_arranque_generacion.md:17-18,90,293-297` |
| F9-05 (cancelación backend) | `backend/docs/prompts_fases/Fase 9/issue_f9-05_cancelacion_generaciones.md:3,16-21,72-93,115-116,142-158,220-245` |
| Backend sin cancelación | `backend/ai_service/api/routes/generations.py:25-88` · `backend/ai_service/schemas/generations.py:11-24` · `backend/supabase/schema.sql:28-29,47-48` · `backend/docs/openapi.yaml:1009-1012` |
| Lista de generaciones | `frontend/src/features/generation/pages/GenerationsPage.tsx:46-55` · `GenerationListCard.tsx:27-46,95-106,129-144,181-235` · `CardHeader.tsx:29-66` · `useGenerationList.ts:10-24` · `useAsyncData.ts:183-192` |
| Pipeline actual | `frontend/src/features/generation/pages/ExecutionPage.tsx:116-124,157-204,271-339` · `app/ExecutionRoute.tsx:15` |
| Datos exportables | `frontend/src/features/generation/services/generationDto.ts:30-47,61-73` · `generationMappers.ts:67-113` · `utils/stageVisibility.ts:1-8` · `__fixtures__/generation-completed-clustering.json` · `backend/ai_service/api/routes/generations.py:51-59` |
| Artefactos no publicados | `backend/supabase/schema.sql:64-230` · `backend/docs/openapi.yaml:455-560+` (documentado, sin handler) · probe local 404 (2026-12-14) |
| Descarga actual simulada / #27 | `frontend/src/features/history/services/historyService.ts:33-45` · `mocks/downloadMocks.ts` · `frontend/package.json:6-20` · `shared/utils/saveBlob.ts` |
| `cancelled` en el frontend | `frontend/src/shared/types.ts:2-9` · `generationDto.ts:8-9` · `generationMappers.ts:16-29,125-127` · `statusConfig.ts:12-40` · `StatusChip.tsx:17-20` · `StatusIcon.tsx:14-40` · `stageDetail.ts:413-427` · `stageProgress.ts:4` · `TraceabilityPage.tsx:36-37` · `ExecutionDetailHeader.tsx:13-18` |
| Rutas y navegación | `frontend/src/app/paths.ts:4-19` · `navigation.tsx:9-34` · `routes.tsx:29-45` · `AppShell.tsx:11-17` · `HistoryRoute.tsx:22` |
| Sin runner | `frontend/package.json:6-11` (sin `test`) · sin `*.test.*`/`*.spec.*` |

## 12. Pendientes para la serie (d-06+; NO en este issue)

- **Unificar la descarga de Resultados** con este ZIP cuando exista el endpoint real de
  exportación (#27, abierto) o cuando el responsable decida extender el ZIP a las columnas
  del Historial; hoy Resultados sigue simulada.
- **Polling ligero de la lista** solo para generaciones activas (2 s, mezclando por id) si se
  quiere ver «Cancelando…» → «Cancelada» sin pulsar Actualizar; hoy la lista es manual.
- **Cancelación masiva** de seleccionadas, si se pide.
- **P7 en la descarga** cuando deje de ser stub/visible.
- **«Editar» del Historial (Resultados)** sigue sin handler (hallazgo de d-03 §2.4): decidir
  conectarlo o retirarlo.
- **Nombre definitivo de la ficha `/results/:id`** si no se aprueba O-3 (hoy «Trazabilidad»,
  `TRACEABILITY_LABEL`).

## 13. Estado de implementación

**2026-12-14 — implementado en `issue_d-01` (sin push), pendiente de revisión del responsable.**

### 13.1 Commits (sobre `18e9952`)

| Paso §7.1 | Commit | Contenido |
|---|---|---|
| 1. Base | — (no se repite) | El árbol estaba limpio: renombre de vistas, este issue y los ajustes de F9-05/d-02 ya estaban en `c6766fe` + `18e9952`. |
| 2. Backend | `b858ee2` feat(backend): F9-05 | Cancelación cooperativa, `POST /generations/{id}/cancel`, DDL, OpenAPI y tests. Detalle en el §11 de F9-05. |
| 3a | `d19a72b` | Estado `cancelled`: tipos, DTO, mapeo (`methodType`, `cancelledAt`, helper `isCancelling`), `statusConfig`, `StatusIcon`, `emptyStageText`, `cancelGeneration`. |
| 3b | `fda454a` | Rutas `/generations*` y `/results*`, `LegacyRedirects` con `replace`, navegación y O-3. |
| 3c | `d676f2c` | `fflate` con import dinámico, `generationExport.ts`, `useGenerationDownload`, diálogos de descarga y de cancelación. |
| 3d | `d30eacd` | Lista: checkbox, barra de selección, acciones de fila, cabecera en dos bloques, refresco visible. |
| 3e | `12d82f7` | `ExecutionPage` (Ver resultados, Descargar y Cancelar), `ExecutionRoute`, ficha `cancelled` y ajuste de radio en la barra de selección. |
| 3f | este commit | §10 y §13 de este issue. |

Cada sub-commit compila (`tsc -b` y lint verdes antes de cada uno).

### 13.2 Build y lint (salida real)

`npm run lint` → `eslint .` sin avisos ni errores. `npm run build` → `✓ 852 modules transformed`,
`✓ built in 1.69s` (antes: 842 módulos).

| Chunk | Antes kB / gzip | Después kB / gzip |
|---|---|---|
| **index (inicial)** | 26.46 / 9.85 | 27.51 / 10.06 |
| vendor-mui | 397.07 / 122.95 | 399.93 / 123.69 |
| vendor-react | 312.54 / 98.70 | 312.54 / 98.70 |
| generation | 28.20 / 8.78 | 29.98 / 9.31 |
| history | 28.11 / 9.06 | 28.09 / 9.02 |
| comparison | 19.77 / 6.46 | 19.77 / 6.47 |
| GenerationsRoute | 6.37 / 2.61 | 10.66 / 4.04 |
| stageProgress | 0.20 / 0.15 | 7.89 / 3.34 |
| **browser (fflate, nuevo)** | — | 9.29 / 4.66 |
| ExecutionRoute | 0.29 / 0.22 | 0.32 / 0.24 |
| resto (runtime, textSearch, ExecutionDetailRoute, HistoryRoute, useComparisonSelection) | sin cambio | sin cambio |

- La librería ZIP está solo en `browser-*.js`. Se carga con `import("./browser-….js")` desde el
  chunk compartido. Ni `dist/index.html` ni `index-*.js` la referencian (grep). El +1.05 kB
  del inicial viene de rutas, redirecciones y vocabulario, no de fflate.
- Rolldown llama `stageProgress` al chunk compartido entre la lista y el pipeline (diálogos,
  exportación, mapeo). Por eso pasa de 0.20 a 7.89 kB: es un nombre de chunk, no crecimiento
  de `stageProgress.ts`.

### 13.3 Cómo se verificó

Backend real (`create_app`) con repositorios **en memoria** y etapas stub de 4 s
(`pipeline_stages="stub"`). No se tocó Supabase. Se sembraron 9 generaciones desde
`__fixtures__`: completadas con y sin clustering, fallida en P4, dos canceladas (una con
resumen parcial y otra sin resumen) y relleno para paginar. Vite en local con el proxy `/api`.
Chrome se manejó con playwright-core desde un script fuera del repo. Los ZIP se abrieron con
`unzipSync` de fflate y se compararon con `GET /generations/{id}`. No se abrieron con el
Explorador ni con 7-Zip. Los únicos errores de consola fueron los 404/409/400/`ERR_FAILED`
provocados a propósito.

### 13.4 Checklist §7

- [x] 1. Cabecera: dos bloques; «Actualizar» de 42 px, alineado a la derecha también a 380 px de ancho (captura).
- [x] 2. Refresco: barra, `aria-busy=true`, filas visibles (5), tabla con `pointer-events:none`, botón deshabilitado con «Actualizando…» e icono girando (0.8 s). Duró 693 ms con respuesta inmediata y 2028 ms con la petición retrasada 1.5 s. No aparece en la carga inicial. Con `prefers-reduced-motion` no hay animación.
- [x] 3. Selección: 1 y varias filas; se conserva al cambiar de página y al filtrar; «Limpiar selección» la vacía.
- [x] 4. Modal: «Todo» marcado con 8 casillas; desmarcar Todo deshabilita confirmar; marcar P4 deja el maestro indeterminado; con 7 destinos muestra «y 2 más…».
- [x] 5. ZIP con Todo: `generacion_historias-de-nandu-version-2_<id8>.zip` (nombre con «Ñ», tildes y guion largo saneado) con `manifest`, `configuracion` y `p1`…`p6`. `configuracion.json` = `{semanticClusteringEnabled, methodType}`. `runtimeInfo` de P6 idéntico al de la API. `cancelledAt: null`. Comprobado con fflate, no con el Explorador ni 7-Zip.
- [x] 6. Subconjunto Configuración + P4 → solo `configuracion.json`, `manifest.json` y `p4.json`.
- [~] 7. Lote: 3 generaciones de documentos distintos → `generaciones_3_<fecha>.zip` con 3 carpetas × 8 archivos. Red cortada (todas las peticiones de detalle abortadas) → error en el diálogo y ningún archivo. Esto último se probó con 1 destino, no con un lote. No se probó un lote con dos documentos del mismo nombre (la carpeta se distingue por `<id8>`).
- [x] 8. Cancelar en la lista: X gris en final con su tooltip; X roja en activa; «Volver» no envía nada; error de red → alerta en el diálogo, que sigue abierto; confirmar → `POST …/cancel` (202), aviso, «Cancelando…» y X deshabilitada; tras «Actualizar» → «Cancelada» y X gris.
- [x] 9. Cancelar en el pipeline: «Cancelando…» sin volver al esqueleto; el polling sigue hasta «Cancelada» y luego no hay más peticiones (3 s sin tráfico); botón gris. 409 y 404 simulados → aviso «La generación ya no está en ejecución.». Estado «no disponible» → sin acciones.
- [x] 10. «Ver resultados»: no aparece en una activa; navega a `/results/:id` desde una completada, una fallida y una cancelada. Ficha cancelada: «Cancelada el …», resumen parcial, etapas en espera, sin tarjeta de fallo. La cancelada sin resumen muestra «La ejecución no publicó resumen.».
- [x] 11. Filtro «Canceladas» en `/generations` y `/results`; chips y etapa «Cancelada»; el detalle de una etapa cancelada abre bien.
- [x] 12. Rutas: `/generation`, `/generation/:id`, `/history`, `/history/:id` y una desconocida redirigen y conservan el id; F5 se mantiene; el ítem activo del topbar es el correcto; los dos «Volver» caen en las listas nuevas. El grep de `'/history` y `'/generation` fuera de `paths.ts`/`LegacyRedirects` no da resultados.
- [~] 13. Regresión: Resultados (tabla, descarga simulada, eliminar una cancelada, «Ver resultados» de fila); portada («Ver detalles» y «Generar casos de prueba» → «Ver ejecución»); pipeline y modal de etapa; `/comparison` abre. En «Comparar» solo se comprobó que el botón aparece al seleccionar, no la navegación; el buscador de la ficha `/results/:id` no se probó aparte.
- [x] 14. Lint y build verdes; tabla en §13.2.

### 13.5 Desviaciones respecto a §6 (todas consultables)

- **Archivos fuera de la tabla §6:**
  - `app/LegacyRedirects.tsx` (nuevo): redirecciones con parámetro, sacadas de `routes.tsx`.
  - `history/types.ts` y `history/utils/executionDetail.ts`: añaden `cancelledAt` a la ficha para poder mostrar «Cancelada el …» (§5.5).
  - `history/constants.ts`: O-3.
- **Los diálogos llaman al servicio:**
  - `ConfirmCancelGenerationDialog` hace el `POST` y devuelve `{severity, message}`.
  - `GenerationDownloadDialog` contiene `useGenerationDownload`.

  Las páginas solo abren, cierran y recargan, y no se duplica la lógica entre lista y pipeline.
- **Helper `isCancelling(generation)`** en `generationMappers.ts`: estado activo + `cancelledAt` presente. `isActiveStatus` no cambia.
- **Pipeline:** como `useAsyncData` (no se toca) vacía los datos en `reload()`, `ExecutionPage` conserva la última generación para no volver al esqueleto al recargar tras cancelar.
- **Lista:** «Actualizar» (animado) y «Reintentar» (recarga simple tras error) son handlers separados. La recarga tras cancelar no anima.
- **O-1…O-5 adoptados con su recomendación.** O-3: H1 «Resultado de la ejecución».
- **«No se toca»:** intacto según `git diff 18e9952 --stat`.

### 13.6 Pendiente / riesgos para desplegar

- **DDL de F9-05 sin aplicar en Supabase** (manual). Hasta aplicarlo, `/cancel` responde 500 y el resto del servicio funciona. Orden de despliegue (§7.1): primero este frontend o los dos en la misma ventana, después el backend.
- No se corrieron los tests de integración contra Supabase real (solo la suite: `799 passed, 15 deselected`).
- El fallback SPA de Vercel para las rutas nuevas y las redirecciones con F5 en producción no se verificó; solo en Vite local.
- **Límites del ZIP:**
  - Pide en paralelo el detalle de todas las seleccionadas (hasta 100) y arma el ZIP en memoria del navegador.
  - Si falla una, no se descarga nada.
  - Solo contiene resumen y datos agregados por etapa; no incluye HU, RF, clústeres ni casos, que no tienen endpoint (§2.4).
- La lista no sondea: «Cancelando…» pasa a «Cancelada» al pulsar «Actualizar» o volver a entrar (§12).
