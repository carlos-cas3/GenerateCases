# Issue d-01 — Separar la carga del archivo de la vista de ejecución del pipeline

> **Estado:** 🟡 implementado (2026-12-13; pendiente revisión visual del responsable y checklist §7 contra backend local real — ver §13)
> **Rama:** `diseno-frontend` — los issues del frontend viven en `frontend/docs/issues/`
> y se iteran en esta rama, SIN sistema de fases (decisión del responsable, 2026-12-10:
> «dejarlo aquí simplemente en esta rama [...] e ir iterando»; las fases quedan para el
> backend). Convención local: la cabecera pasa 🔲 → 🟡 (quien implementa) → ✅ (el
> responsable, tras su revisión visual); quien implementa actualiza este documento en
> sitio y llena §13.
> **Prioridad:** alta · **Depende de:** nada · **Tipo:** rediseño de vistas + build

## 1. Qué hay que hacer (resumen ejecutivo)

Hoy `GenerationPage` mezcla en una sola pantalla la carga del archivo, las ejecuciones
recientes y el seguimiento en vivo del pipeline. Separar en dos vistas:

1. «Nueva generación» (`/`): SOLO la carga del documento, con las ejecuciones recientes
   a la derecha; iniciar una generación navega automáticamente a (2).
2. Vista propia de ejecución (ruta nueva `/generation/:executionId`): el pipeline como
   carril horizontal p1→p7 que cabe en UNA pantalla, sin scroll vertical en escritorio,
   presentando mejor la información disponible de la ejecución y de cada etapa.

Además, aligerar el build: hoy TODO el JS sale en un único archivo (chunk) de 761.044
bytes crudos / 235.608 bytes gzip; hay que partirlo por rutas (code-splitting: cada vista
se descarga solo cuando se navega a ella) y separar las librerías (vendor) para caché.

Añadido en la revisión del pipeline pedida por el responsable (2026-12-10, «que sea fiel
a lo del backend»): los datos P1 congelados en los fixtures del contrato están
desactualizados frente al backend post-F10 — `rules_version` v2 (el default ya es v4),
sin las claves de conteos de marcadores que P1 siempre publica, con `max_story_chars`
que nunca fue 2000 y códigos de regla que el backend no define. La revisión completa
está en §5.7; su corrección entra a este issue (fila 14 de §6, objetivo §3.7).

## 2. Contexto del problema (qué hace hoy el código)

Todas las rutas y líneas citadas fueron verificadas en vivo sobre `68f58f6`.

- La página de generación mezcla todo: tres tarjetas SIEMPRE montadas, sin condicional
  de vista — `DocumentUploadCard` + `ExecutionProgressCard` + `RecentExecutionsCard`
  (`src/features/generation/pages/GenerationPage.tsx:119-154`), en un grid de dos
  columnas donde carga y recientes van apiladas a la izquierda y el pipeline ocupa toda
  la columna derecha (`LAYOUTS` en `GenerationPage.tsx:21-47`, activo `uploadRecentLeft`
  en `:49`). El estado del archivo y de la configuración vive en la página
  (`GenerationPage.tsx:56-57`).
- La ejecución seguida se selecciona con el parámetro de query `?g=<uuid>` en la propia
  ruta índice (`src/features/generation/hooks/useActiveGenerationId.ts:6`): `?g=` tiene
  prioridad, y sin él se retoma automáticamente la ejecución activa más reciente con un
  `replace` de la URL (`useActiveGenerationId.ts:22-23,34,48-49,74`); un uuid inválido se
  limpia con un aviso (`:65`); el aviso y el flag de «no hacer fallback» viajan en
  `location.state` (`:29`). NO hay localStorage ni contexto: la URL es el único estado.
- «Ver detalles» de recientes NO navega: hace `setActive` y se queda en la misma página
  (`GenerationPage.tsx:90`, botón en `src/features/generation/components/RecentExecutionsCard.tsx:114-117`).
- El pipeline se consume por polling HTTP cada 2000 ms mientras la generación esté
  activa (`src/features/generation/hooks/useExecutionProgress.ts:9-12`); 404/400
  disparan `onGone` (`useExecutionProgress.ts:19,49`); el polling se detiene al
  desmontar la vista (`src/shared/hooks/useAsyncData.ts:134-135`). El motor de polling
  (`useAsyncData`) lo usan también historial y comparación: no se toca.
- El pipeline se renderiza VERTICAL (lista `<ol>` en columna,
  `src/features/generation/components/ExecutionProgressCard.tsx:426-433`, 450 líneas);
  la card crece y el scroll es el de la página completa. Por etapa muestra: icono de
  estado, título, estado + duración, `summary` textual, y un panel desplegable con
  conteos (`formatStageCounts`), advertencias y error.
- El historial YA tiene una vista de detalle por ejecución (`/history/:executionId`)
  con su propio polling, que consume el contrato público de generation
  (`src/features/history/components/ExecutionDetailPage.tsx:9,63,127` vía
  `ExecutionPipeline`, wrapper de `ExecutionProgressCard` en
  `src/features/generation/components/ExecutionPipeline.tsx:6-39`). Esa vista no se
  toca en este issue.
- Datos que hoy existen y NO se muestran en el seguimiento: `llm_runs` (solo P2 y P6:
  proveedor, modelo, versión de prompt, tokens, intentos, latencia —
  `src/features/generation/services/generationDto.ts:18,37`) se DESCARTA en el mapeo
  (no hay `llmRuns` en `src/features/generation/types.ts` ni referencia en
  `generationMappers.ts`); y el `summary` global de la generación (HU, RF, clústeres,
  casos, unidades fallidas — `generationDto.ts:68`, mapeado en
  `generationMappers.ts:89`) está mapeado pero sin renderizar en la página de
  generación.
- Rutas: única fuente de verdad en `src/app/paths.ts:4-9` (`/`, `/history`,
  `/history/:executionId`, `/comparison`) + helper `historyDetailPath` (`:12-13`);
  árbol en `src/app/routes.tsx:12-20` con catch-all `"*"` al final (`:19`); el nav
  activo se matchea con `end: true` SOLO para `/` (`src/app/AppShell.tsx:15`).
- Build: sin `lazy`/`Suspense`/`import()` en todo `src` — las 4 vistas se importan
  estáticas en `routes.tsx:3-7`; resultado un único chunk `dist/assets/index-*.js` de
  761.044 bytes (235.608 gzip, medido con `gzip -c | wc -c`). Los iconos ya se importan
  por ruta (deep import), así que el peso es MUI core + emotion + react-dom.
- El frontend NO tiene suite de pruebas (0 archivos `*.test.*`; `package.json` sin
  script `test`; Fase 1.5 §6.10 lo dejó para una fase de pruebas propia). La evidencia
  de este issue es build + lint + checklist visual.

## 3. Objetivos medibles

1. `/` no renderiza NADA del pipeline: sin `ExecutionProgressCard`/`ExecutionPipeline`
   en `GenerationPage` (verificable con grep) y sin estado `?g=` ni
   `useActiveGenerationId` en `src`.
2. Existe la ruta `/generation/:executionId`; una recarga directa (F5) de esa URL
   muestra la ejecución; un id inválido muestra un estado controlado, sin crash.
3. Sin scroll vertical en la vista de ejecución en escritorio (viewport ≥ 1200 px de
   ancho): `document.documentElement.scrollHeight <= window.innerHeight` === `true`
   a 1366×768 y a 1920×1080, con 7 etapas y con la etapa fallida desplegada en dialog.
4. El chunk inicial NO crece: ≤ 761.044 bytes crudos / 235.608 gzip, y las vistas de
   historial, comparación y la nueva de ejecución cargan en chunks separados que solo
   se descargan al navegar a ellas. §13 incluye la tabla antes/después
   (`ls -la dist/assets` + `gzip -c <chunk> | wc -c`).
5. `git diff` no toca `src/features/history/**`, `src/shared/hooks/useAsyncData.ts`,
   ni `ExecutionPipeline.tsx`/`ExecutionProgressCard.tsx` (los consume historial).
6. `npm run build` (incluye `tsc -b`) y `npm run lint` verdes.
7. Fixtures p1/p2 fieles al backend vigente: `rules_version` `"v4"`, las 3 claves de
   conteos de marcadores presentes en cada `runtime_info` de p1, `max_story_chars`
   `5000`, y códigos de regla SOLO del conjunto real (`MISSING_BENEFIT`,
   `P1_FIELD_SUSPECT`, `STORY_TOO_LONG`) — verificable con grep sobre `__fixtures__/`
   (detalle y refs en §5.7).

## 4. Alcance

DENTRO: las dos vistas nuevas (§5), la ruta `/generation/:executionId` con su matching
de nav, el mapeo aditivo de `llm_runs`, el render del `summary` global, el guard
«una generación a la vez» recalculado, el partimiento del bundle (lazy + vendor), y la
corrección de fidelidad p1/p2 de los fixtures del contrato (§5.7, fila 14 de §6).

FUERA (candidatos para issues siguientes de la serie d-XX, NO hacerlos aquí):

- Unificar la vista de detalle de historial (`/history/:executionId`) con la nueva
  vista de ejecución (hoy conviven dos pipelines: el vertical para historial y el
  carril horizontal para la vista en vivo).
- Descarga real de artefactos (hoy simulada; sin endpoint en el backend).
- Límite de 100 ejecuciones del listado (`historyService.ts:13`).
- P7 sigue siendo stub sin métricas. Precisión (verificado en backend, 2026-12-10):
  el pipeline SÍ ejecuta P7 en cada generación — «Evaluación de resultados», order 7,
  `blocking=False` por D-33 (`ai_service/pipeline/catalog.py:18-26`), implementación
  «Fase 1: stub simulado» (`ai_service/pipeline/stages/p7_evaluation.py`) — así que
  TODA ejecución publica 7 etapas aunque el trabajo real termine en P6. El carril
  muestra las 7 tal cual llegan, SIN inventar métricas para p7
  (`stageRuntimeInfo.ts:1-4`: aún no tiene `runtime_info`); y como el diseño ordena
  por `order` sin asumir el conteo (`generationMappers.ts:76-78`), si P7 algún día
  desaparece o se aplaza, el carril se adapta solo. No «arreglar» el carril a 6.
- Incorporar un runner de pruebas (Vitest) al frontend.
- Cambios en el backend y en el contrato DTO (este issue solo CONSUME lo que ya publica).

## 5. Diseño

### 5.1 Vista «Nueva generación» (`/`)

```
+----------------------------------------------------+----------------------+
|  Nueva generación                                  | Ejecuciones recientes|
|  (carga un documento y configura la ejecución)    | (3 últimas)          |
|  +----------------------------------------------+ | doc-a.pdf · [chip]  |
|  |  DocumentUploadCard (SIN cambios internos)   | |  hace 2 min          |
|  |  dropzone · selector de archivo              | |  [Ver detalles]     |
|  |  agrupación semántica · Iniciar generación   | | doc-b.pdf · [chip]  |
|  +----------------------------------------------+ |  ...                 |
|  (mientras haya una ejecución activa: botón      | |                      |
|   deshabilitado + Alert «hay una ejecución en   | |                      |
|   curso — Ver ejecución» con enlace a la ruta)  | |                      |
+----------------------------------------------------+----------------------+
```

- Grid responsive: `xs:12/12` apiladas · `md+`: carga con 7 columnas y recientes con 5
  (gap 3 = 24 px, múltiplos del grid de 8 px de MUI; sin librerías nuevas).
- `DocumentUploadCard` y `RecentExecutionsCard` NO cambian: sus contratos de props se
  mantienen; solo cambian los handlers que pasa la página
  (`onViewDetails` pasa de `setActive` a `navigate`).
- Guard «una generación a la vez» (hoy `submitDisabled` depende del polling en vivo,
  `GenerationPage.tsx:128`): se recalcula desde recientes — el botón queda
  deshabilitado mientras ALGUNA de las recientes esté `queued/running`
  (`isActiveStatus`), con un Alert arriba del grid con enlace «Ver ejecución» a la
  ruta de esa ejecución. Para que el estado no quede congelado, `useRecentExecutions`
  refresca con `refreshInterval: 2000` SOLO mientras alguna esté activa (mismo patrón
  de `useAsyncData` que usa `useExecutionProgress.ts:36`; intervalo `undefined` cuando
  no hay activas — cero polling en reposo).
- Al completar `start()` (POST exitoso), `handleStarted` navega automáticamente a
  `executionDetailPath(started.id)` (hoy hace `setActive` + recarga de recientes,
  `GenerationPage.tsx:65-71` — se reemplaza por `navigate`).
- El `?g=` y `useActiveGenerationId` SE RETIRAN: la selección de ejecución pasa a ser
  la RUTA (deep-link: la URL `/generation/<uuid>` se puede recargar, compartir y
  marcar). Se elimina `src/features/generation/hooks/useActiveGenerationId.ts` (su
  único consumidor es `GenerationPage.tsx:60`; no está en el `index.ts` público —
  verificar con grep antes de borrar). El aviso de «ejecución no disponible» (hoy
  `active.notice` en el Alert de `GenerationPage.tsx:105-109`) pasa a la vista de
  ejecución como estado local (§5.2).

### 5.2 Vista propia de ejecución (`/generation/:executionId`)

```
+---------------------------------------------------------------------------+
| <-  doc.pdf · Ejecución · [chip estado global] · duración total 02:14      |  header
+---------------------------------------------------------------------------+
| [=====>                            ] 3 completadas · 1 omitida · de 7 ·43%| banda
| (al llegar a completed) HU 12 · RF 45 · clústeres 6 · casos 38 · fallidas 1| resumen
+---------------------------------------------------------------------------+
| [p1 ok] -> [p2 **] -> [p3 o] -> [p4 o] -> [p5 o] -> [p6 o] -> [p7 o]       | carril
|  tarjeta compacta por etapa:                                              | horizontal
|  icono de estado · pN + título · chip de estado · duración                | (7 cols a
|  conteos legibles (formatStageCounts) · badge de advertencias             |  lg+; 4+3
|  clic en una etapa = Dialog con el detalle completo                       |  a md; 1
+---------------------------------------------------------------------------+  a xs)
```

Presupuesto vertical a 1366×768 (el implementador lo verifica con el criterio §3.3):
topbar 56 px (`AppLayout.tsx:36`) + padding de página `py: {xs:3, md:5}` (40 px,
misma convención que las 3 páginas actuales: `GenerationPage.tsx:95`,
`HistoryPage.tsx:114`, `ExecutionDetailPage.tsx:68`) + header ~64 + banda ~56 + carril
~420 ≈ 636 px < 768. El ancho útil a `lg+` con `Container maxWidth="xl"` permite 7
columnas de ~160-190 px c/u.

- Header: botón «volver» a `/`, nombre del documento, `StatusChip` global, duración.
- Banda de resumen: la `LinearProgress` con «N completadas · M omitidas · de T · %»
  (patrón actual de `ExecutionProgressCard.tsx:384-425`) y, cuando la generación llega
  a `completed`, chips del `summary` global ya mapeado
  (`GenerationSummary`: HU, RF, clústeres, casos, unidades fallidas —
  `generationMappers.ts:89`): CIERRA el pendiente «summary mapeado pero sin mostrar».
  Si la generación falla: Alert de fallo con `errorMessage` (patrón actual
  `ExecutionProgressCard.tsx:379-383`).
- Carril: UNA fila de 7 columnas a `lg+` (≥ 1200 px); a `md` envuelve en 2 filas (4+3);
  a `xs/sm` una columna de tarjetas compactas (el scroll vertical es aceptable SOLO
  ahí). Etapa activa resaltada (borde/color de `primary`); fallida en `error`;
  omitida en tono apagado con chip «omitida». Conectores entre columnas (icono
  ChevronRight o línea divisoria), NO svg custom.
- El detalle por etapa va en Dialog (superposición centrada), NO en expansión inline:
  es lo que garantiza que el carril no crezca en altura. Contenido del dialog: título
  y `summary` de la etapa (`stageUi.ts:11-17`), estado + duración, conteos completos
  (`formatStageCounts`, `stageRuntimeInfo.ts:92`), lista de advertencias, error de la
  etapa, `runtime_info` cruda legible y — nuevo — `llm_runs` cuando exista (p2/p6:
  proveedor, modelo, versión de prompt, tokens de entrada/salida, intentos, latencia).
  El estado fallido puede abrir el dialog automáticamente al montar (a decidir en
  implementación, siempre reversible); la etapa activa NO lo abre sola.
- Polling: reutilizar `useExecutionProgress(executionId, onGone)` SIN cambios de
  contrato (id desde el parámetro de ruta; `onGone` setea estado local «no disponible»
  con botón volver, en vez del `active.clear` actual). Skeleton mientras carga
  (patrón actual de 4 skeletons, `ExecutionProgressCard.tsx:284-302`, adaptado a la
  forma del carril).
- Componentes NUEVOS en `src/features/generation/`: `pages/ExecutionPage.tsx`
  (orquesta: useParams + useExecutionProgress + header + banda + carril + dialog),
  `components/StageRail.tsx` (el carril responsive) y
  `components/StageDetailDialog.tsx` (el detalle por etapa). `ExecutionProgressCard`
  NO se modifica ni se reusa aquí: sigue vivo para historial (§2).

### 5.3 Enrutamiento y navegación

- `src/app/paths.ts`: + `executionDetail: "/generation/:executionId"` en `ROUTES` y +
  helper `executionDetailPath(executionId)` (espejo de `historyDetailPath`,
  `paths.ts:12-13`). `ROUTES` sigue siendo la única fuente de verdad (`paths.ts:3`).
- `src/app/routes.tsx`: nueva hija `{ path: ROUTES.executionDetail, element: ... }`
  ANTES del catch-all (que sigue último, `routes.tsx:19`). Sin colisión con
  `/history/:executionId` (prefijos literales distintos).
- `src/app/AppShell.tsx`: el item «Nueva generación» hoy solo matchea `/` con `end: true`
  (`AppShell.tsx:15`) y quedaría sin luz en `/generation/x`: añadir el match adicional
  `{ path: "/generation", end: false }` para ese item (los demás items no cambian).

### 5.4 Mapeo aditivo de datos

- `generationMappers.ts` `mapStage`: conservar `llm_runs` (hoy descartado) como
  `llmRuns?: LlmRun[]` en el tipo de etapa (`src/features/generation/types.ts`),
  opcional para no romper a los consumidores actuales. El DTO ya lo publica
  (`generationDto.ts:18,37`). Nada más del contrato cambia: el orden por `order`
  (`generationMappers.ts:76-78`) y los catálogos `stageUi`/`stageRuntimeInfo`
  (claves 1:1 con el backend) se respetan tal cual.

### 5.5 Build ligero

- Code-splitting por ruta en `routes.tsx`: `React.lazy` + `Suspense` (fallback:
  skeleton centrado o `LinearProgress`; mantenerlo sin parpadeos) para
  `HistoryRoute`, `ExecutionDetailRoute`, `ComparisonPage` y la nueva `ExecutionPage`.
  `GenerationPage` queda eager (es la ruta índice, siempre necesaria al abrir `/`).
- `vite.config.ts`: `build.rollupOptions.output.manualChunks` separando
  `vendor-react` (react, react-dom, react-router-dom) y `vendor-mui`
  (@mui/material, @mui/icons-material, @emotion/*). NO reduce los bytes totales,
  pero aísla lo que casi nunca cambia (caché de navegador estable entre desplegues
  de la SPA en Vercel) y paraleliza la descarga.
- Sin dependencias nuevas: nada de librerías de diagramas, steppers externos ni
  visualizadores de bundle (el peso se mide con `ls` + `gzip`, §3.4).

### 5.6 Decisiones (cerradas por delegación del responsable)

El responsable delegó el diseño («la parte del diseño se puede iterar, hazlo como
mejor pienses») y confirmó el hogar del issue (esta rama, sin fases). Con eso:

- **D-1 — La ruta es el estado:** `/generation/:executionId` reemplaza a `?g=` +
  `useActiveGenerationId`; se retiran archivo y mecanismo. Riesgo asumido: se pierde el
  «auto-retomo» al cargar `/` (hoy retomaba la activa más reciente,
  `useActiveGenerationId.ts:33-37`); se compensa con recientes refrescando mientras
  haya una activa (§5.1) y con el enlace directo desde el Alert.
- **D-2 — Al iniciar, se navega:** `handleStarted` → `navigate(executionDetailPath(id))`.
- **D-3 — Horizontal sin scroll a `lg+`:** carril de 7 columnas; envuelto (4+3) a `md`;
  columna única en `xs/sm`; detalle por etapa en Dialog, nunca en expansión inline.
- **D-4 — Guard «una generación a la vez» desde recientes:** deshabilita el submit
  mientras alguna reciente esté activa, con Alert + enlace a la ejecución en curso.
- **D-5 — `llm_runs` y `summary` se muestran:** mapeo aditivo de `llmRuns` (p2/p6) y
  chips del `summary` global al completar (cierra dos pendientes de la sesión previa).
- **D-6 — Historial intacto:** `/history` y `/history/:id` no se tocan;
  `ExecutionProgressCard`/`ExecutionPipeline` siguen siendo el pipeline del historial.
- **D-7 — Build:** lazy por rutas + `manualChunks` de vendor; meta: chunk inicial
  ≤ 761.044 B crudos / 235.608 B gzip y chunks async para las demás vistas.
- **D-8 — Sin librerías nuevas:** todo con MUI actual, tema vigente
  (`src/app/providers/theme.ts:11-20`), espaciado en múltiplos de 8 px, mismas
  convenciones de las páginas existentes (`Container maxWidth="xl"`, `py {xs:3,md:5}`,
  `BaseCard`/`CardHeader` para las tarjetas del carril si conviene).

### 5.7 Fidelidad p1/p2 de los datos del pipeline (revisión del responsable, 2026-12-10)

El responsable pidió verificar que la información del pipeline congelada en el frontend
sea fiel al backend vigente («no estoy 100 % si está bien» — la escribió él mismo en
`68f58f6`). Revisión hecha contra el código del backend en `2a4f163` (mismo árbol de
código que `68f58f6`). Resultado: los catálogos, el tipado del DTO y los datos p2 SÍ son
fieles; lo desactualizado son los datos p1 de los fixtures. Los fixtures no se consumen
en runtime (no hay modo mock: `generationService.ts` no los referencia) — son el
registro congelado del contrato que `generationDto.ts:4` cita como fuente de
verificación, y desactualizados envenenan la próxima verificación y cualquier captura
derivada de ellos.

Ya fiel (verificado en vivo, NO requiere cambio):

- `stageUi.ts:11-12` — resúmenes p1/p2 consistentes con los nombres del catálogo
  (`backend/ai_service/pipeline/catalog.py:19-20`).
- `stageRuntimeInfo.ts:20,24,26,28` (p1) y `:36,38,40` (p2) — TODAS las claves que lee
  existen en el `runtime_info` real (`p1_normalize.py:115-119`,
  `p2_requirements.py:129-132`).
- `generationDto.ts` — espejo exacto de `backend/ai_service/schemas/generations.py:70-108`
  (`StageWarning`, `LlmRun` solo p2/p6, `GenerationStage` campo a campo).
- Datos p2 de los fixtures — completos y actuales: `prompt_version: "v1"` = default
  vigente (`config.py:77`), `classification_counts`, `retries_used`, forma de `llm_runs`
  con `unit_id`, códigos de advertencia `NON_FUNCTIONAL_DISCARDED` /
  `CANDIDATE_WITHOUT_REQUIREMENTS` (`p2_requirements.py:271,294`), y
  `method_type: "llm_pipeline"` = default del servidor (`config.py:36`).
- Códigos de advertencia p1 a nivel de etapa: `UNRESOLVED_FRAGMENTS` y
  `STORIES_WITH_WARNINGS` con sus mensajes exactos (`p1_normalize.py:258,267`).

NO actual / inventado en `__fixtures__/` (los 5 archivos con etapas, 6 bloques p1) —
corregir:

1. `"rules_version": "v2"` en los 6 bloques p1 — el default vigente es `v4`
   (`config.py:71`; flip por F10-03 D-2, rollback `v3`; `v2` es «el default previo a
   F10-01» según el comentario de `config.py:70`).
2. Falta SIEMPRE una de las 3 claves que P1 publica desde el issue v3
   (`p1_normalize.py:120` + `:320-337`): `benefit_marker_counts`,
   `benefit_strength_counts`, `discarded_marker_counts`. Con v4 deben llevar conteos
   plausibles; regla de consistencia: `benefit_strength_counts` suma
   `stories_identified` de ese bloque (cada HU cuenta una vez, como `none` si no tiene
   marcador).
3. `"max_story_chars": 2000` — el default del backend es `5000` (`config.py:74`) y lo
   fue desde siempre (ya era 5000 en `537b82b` «Fase4-inicio»); 2000 nunca fue un valor
   del backend.
4. Códigos de regla inventados dentro de `STORIES_WITH_WARNINGS.details`:
   `MISSING_ROLE` (HU-004) y `BENEFIT_MARKER_WEAK` (HU-011) no existen en el backend ni
   existieron (`git log -S` solo encuentra `68f58f6`, el commit frontend que los
   introdujo). Los reales son `MISSING_BENEFIT` (`p1_normalize.py:207`),
   `P1_FIELD_SUSPECT` (`:56`, advertencia nueva de F10-03 D-4) y `STORY_TOO_LONG`
   (`:229`). El `MISSING_BENEFIT` de HU-017 sí es real; reponer los otros dos con
   códigos reales (que al menos uno sea `P1_FIELD_SUSPECT`, así la advertencia vigente
   aparece en la simulación).

Barrido adicional de p3–p7 (misma sesión, mismo método): TODOS fieles, sin corrección —
p3/p4/p6 calzan clave a clave con `p3_embeddings.py`, `p4_clustering.py` y
`p6_generation.py`; p5 fiel incl. el detalle de que `unassigned_requirements` solo
existe con `by_cluster` (`p5_context.py:118-127`) y el fixture sin clustering
correctamente lo omite; los tipos compuestos también calzan (`units_exceeding_limit`
lista de ids, `cluster_sizes`/`algorithm_info` dicts); p7 con `runtime_info: null` =
stub vigente; y la forma de `llm_runs` de p6 es idéntica a la de p2 (con `unit_id`).

Consecuencia para la vista nueva: el dialog de etapa (§5.2) recibirá `runtime_info` con
valores anidados (dicts de conteos: marcadores, `classification_counts`) y
`warnings.details` con dicts — renderizar legibles (JSON formateado), nunca
`[object Object]` (bullets de §7).

Vigencia: el backend p2 sigue en movimiento — F10-06 (anclaje del beneficio) está 🔲
redactado (`Fase 10/fase10.md`, fila F10-06) — pero es trabajo de prompt/criterios, no
del contrato de claves. Si al implementar, las líneas citadas arriba se movieron,
re-verificar contra el backend vigente y anotar la desviación en §13.

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `src/app/paths.ts` | + `executionDetail` en `ROUTES` y + `executionDetailPath()` |
| 2 | `src/app/routes.tsx` | + hija `/generation/:executionId`; imports `lazy` + `Suspense` |
| 3 | `src/app/AppShell.tsx` | match de nav para `/generation/*` (item «Nueva generación») |
| 4 | `src/features/generation/pages/GenerationPage.tsx` | reescritura: solo carga + recientes; `navigate` en inicio y «Ver detalles»; guard desde recientes; polling ligero de recientes; retiro de `?g=` |
| 5 | `src/features/generation/pages/ExecutionPage.tsx` | NUEVO: vista de ejecución (header + banda + carril + dialog) |
| 6 | `src/features/generation/components/StageRail.tsx` | NUEVO: carril horizontal responsive |
| 7 | `src/features/generation/components/StageDetailDialog.tsx` | NUEVO: detalle por etapa (conteos, advertencias, error, llm_runs) |
| 8 | `src/features/generation/hooks/useActiveGenerationId.ts` | SE ELIMINA (D-1; único consumidor: `GenerationPage.tsx:60`) |
| 9 | `src/features/generation/index.ts` | + export `ExecutionPage`; nada se renombra ni se quita |
| 10 | `src/features/generation/types.ts` | + `llmRuns?: LlmRun[]` en el tipo de etapa (opcional) |
| 11 | `src/features/generation/services/generationMappers.ts` | `mapStage` conserva `llm_runs` → `llmRuns` |
| 12 | `vite.config.ts` | + `build.rollupOptions.output.manualChunks` (vendor-react / vendor-mui) |
| 13 | `src/features/generation/hooks/useRecentExecutions.ts` | + `refreshInterval` condicional mientras haya una activa (si el hook hoy vive en otro archivo, implementarlo donde esté; NO duplicar la llamada a `/generations`) |
| 14 | `src/features/generation/__fixtures__/generation-{running,completed-clustering,completed-no-clustering,failed-p4,list}.json` | p1 fiel al backend vigente (§5.7): `rules_version` v2→v4, + las 3 claves de conteos de marcadores, `max_story_chars` 2000→5000, códigos de regla solo reales (`P1_FIELD_SUSPECT` incluido) |

NOTA sobre #13: `useRecentExecutions` no está en la lista de archivos verificados;
localizarlo con grep antes de editarlo y aplicar ahí el refresco condicional. Si
resulta ser parte de `GenerationPage`, el cambio va en #4 y esta fila se marca
«sin cambio, resuelto en #4» en §13.

NO SE TOCA («No tocar» — romper cualquiera de estos invalida la entrega):

- `src/features/history/**` completo (incluidos `ExecutionDetailPage.tsx:9,63,127`,
  `historyService.ts:13` y el límite 100).
- `src/shared/hooks/useAsyncData.ts` — motor de polling/caché/reintentos de TODA la
  app (`useAsyncData.ts:134-135`).
- `src/features/generation/components/ExecutionPipeline.tsx` y
  `ExecutionProgressCard.tsx` — los consume historial vía `index.ts`.
- `src/features/generation/components/DocumentUploadCard.tsx` y
  `RecentExecutionsCard.tsx` — contratos de props intactos (solo cambian los handlers
  que pasa la página).
- `src/features/generation/utils/stageUi.ts` y `stageRuntimeInfo.ts` (catálogos 1:1
  con el backend), `generationService.ts`, `generationDto.ts`, `src/shared/api/http.ts`,
  `src/app/providers/theme.ts`, `src/components/layout/AppLayout.tsx`,
  `src/features/comparison/**`, `src/features/metrics/**`.
- `package.json` (cero dependencias nuevas), `.env`, `.env.example`.

## 7. Pruebas

No hay suite automatizada en el frontend (§2); la evidencia es build + lint + el
checklist manual con el backend local corriendo (cualquier modo de etapas sirve:
`stub` alcanza para ver estados y transiciones).

1. `npm run lint` verde. 2. `npm run build` verde (incluye `tsc -b`) y en §13 la tabla
de chunks: por archivo `ls -la dist/assets` y gzip con `gzip -c <archivo> | wc -c`.
3. Checklist manual:
   - `/` muestra SOLO carga + recientes; ninguna tarjeta de pipeline.
   - Iniciar una generación navega solo a `/generation/:id`; el botón queda
     deshabilitado mientras esa ejecución siga activa y el Alert enlaza a ella.
   - Sin scroll vertical en la vista de ejecución: en devtools
     `document.documentElement.scrollHeight <= window.innerHeight` → `true` a
     1366×768 y a 1920×1080 (criterio §3.3).
   - El carril avanza sin recargar (polling); al volver a `/`, recientes refleja el
     estado final; recientes se refresca solo mientras haya una activa.
   - «Ver detalles» de recientes navega a `/generation/:id`; F5 en esa URL funciona;
     un id inválido muestra estado controlado y botón volver.
   - Dialog de etapa: conteos, advertencias, error; p2/p6 muestran `llm_runs`
     (proveedor, modelo, tokens, latencia); p7 vacío sin inventar métricas.
   - Historial intacto: `/history` y `/history/:id` se ven como hoy; el topbar ilumina
     «Nueva generación» en `/` y en `/generation/:id`, «Historial» en `/history/:id`.
   - En la pestaña Network, los chunks de historial/comparación se descargan solo al
     navegar a esas vistas.
   - Fidelidad p1/p2 re-verificada contra el backend al momento de implementar, con las
     citas de §5.7 (el backend puede haberse movido: F10-06 u otro issue de F10); toda
     desviación se anota en §13.
   - El dialog de etapa renderiza valores anidados de `runtime_info` (dicts de conteos
     de marcadores de p1, `classification_counts` de p2) y `warnings.details` legibles
     (JSON formateado), sin `[object Object]` — visible con los fixtures corregidos
     (fila 14 de §6) o contra el backend local.

## 8. Decisiones abiertas

Ninguna: D-1…D-8 (§5.6) quedaron cerradas con la delegación del responsable
(2026-12-10). El estilo fino (colores exactos, densidad del carril) es explícitamente
iterable: ajustes visuales van en issues siguientes de la serie d-XX, sin reabrir este.

## 9. Riesgos

- **Matching de nav** (`AppShell.tsx:15`): sin el fix de §5.3, `/generation/x` deja el
  topbar sin item activo. El fix está especificado; no tocar los demás items.
- **Contrato público de `index.ts`** (6 exports; history consume `ExecutionPipeline`,
  `useExecutionProgress`, `generationService`, `Generation`): solo se AÑADE
  `ExecutionPage`; renombrar o quitar rompe historial.
- **Pérdida del auto-retomo** (D-1): mitigada por el polling de recientes y el Alert
  con enlace; si el responsable la extraña, el fallback viejo se puede revivir como
  redirect en `ExecutionPage` — anotado, no implementarlo preventivamente.
- **Polling en dos vistas**: al navegar de la ejecución a `/`, el polling de la
  ejecución se detiene (desmonte) y el de recientes toma el relevo; no dejar DOS
  pollings activos simultáneos sobre la misma generación.
- **`tsc` estricto**: `llmRuns` opcional puede obligar a guards en el dialog; el DTO
  ya tipa `LlmRunDto` (`generationDto.ts:18`).
- **Suspense**: el fallback debe ser un skeleton breve, no un flash de layout; la ruta
  índice queda eager para que la primera carga no cambie de feel.
- **Grid MUI**: las tarjetas del carril necesitan `minWidth: 0` para no inflarse con
  textos largos (`BaseCard` ya lo aplica, `BaseCard.tsx:55-69`).

## 10. Criterios de cierre

- [x] Objetivos §3 (1-7) verificados; tabla de chunks antes/después pegada en §13.
- [ ] Checklist §7 corrido completo con backend local (corrido con un mock local de los
      fixtures, NO con el backend: ver §13.6).
- [x] Diff acotado a la tabla §6 + 5 archivos de `src/app` justificados en §13.7; cero
      cambios en el «No tocar» (revisado con `git status`/`git diff --stat`).
- [x] Cabecera a 🟡 y §13 lleno con output real de build/lint (quien implementa).
- [ ] Revisión visual del responsable a 1366×768 y en su pantalla; él pasa a ✅.

## 11. Referencias

| Ref | Qué respalda |
|---|---|
| `GenerationPage.tsx:21-47,49,56-61,65-71,90,95,105-109,119-154,128,133,143,153` | estado actual de la vista mezclada (verificado en vivo) |
| `useActiveGenerationId.ts:6,22-23,29,34,48-49,65,74` | mecanismo `?g=` que se retira (D-1) |
| `useExecutionProgress.ts:9-12,19,36,49` | polling 2 s y `onGone` que se reutilizan sin cambios |
| `useAsyncData.ts:134-135` | cleanup del polling (no tocar) |
| `ExecutionProgressCard.tsx:284-302,379-383,384-425,426-433` | patrones verticales actuales (skeleton, alerta, barra, `<ol>`) |
| `ExecutionPipeline.tsx:6-39` + `ExecutionDetailPage.tsx:9,63,127` | contrato que consume historial (no tocar) |
| `generationDto.ts:18,37,68` + `generationMappers.ts:60,76-78,89` + `types.ts:18-19,55` | `llm_runs` hoy descartado y `summary` sin mostrar (D-5) |
| `paths.ts:3-13`, `routes.tsx:12-20,24`, `AppShell.tsx:15` | enrutamiento y matching de nav |
| `AppLayout.tsx:36,231`, `theme.ts:11-20` | presupuesto vertical y lenguaje visual |
| Build medido | 1 chunk 761.044 B crudos / 235.608 B gzip (`gzip -c dist/assets/index-*.js \| wc -c`, 2026-12-10, `68f58f6`) |
| Backend p1/p2 (§5.7, verificado 2026-12-10 en `2a4f163`) | `ai_service/pipeline/catalog.py:19-20` · `ai_service/config.py:36,70-77` · `ai_service/pipeline/stages/p1_normalize.py:56,110-121,207,216,229,258,267,320-337` · `ai_service/pipeline/stages/p2_requirements.py:91,122-134,271,278,284,294` · `ai_service/schemas/generations.py:70-108` · `Fase 10/fase10.md` filas F10-03 y F10-06 |
| GitHub | issues #10-#23 (frontend, cerradas, previas a este sistema) consultadas: nada duplica este alcance |

## 12. Pendientes para la serie (d-02+; NO en este issue)

- Unificar el pipeline del historial con el carril horizontal (o migrar
  `/history/:id` a la misma vista).
- Descarga real de artefactos (requiere endpoint backend).
- Vitest para las vistas (o al menos para mappers/hooks).
- La jerarquía del detalle fallido (pendiente de la revisión visual de la sesión del
  2026-12-10). La revisión p1/p2 pedida por el responsable esa misma sesión ya se hizo y
  su corrección entró a ESTE issue (§5.7): los textos de `stageUi.ts` resultaron fieles;
  lo desactualizado era el dato congelado en los fixtures (corrección = fila 14 de §6).

## 13. Estado de implementación

### 13.1 Resumen

Implementado el 2026-12-13 en la rama `issue_d-01` (base `d1f960e`, que incluye `5c12f67`).
Sin commit todavía: el cambio queda en el árbol de trabajo para revisión del responsable.

- `/` («Generación de casos de prueba»): solo `DocumentUploadCard` (7 col) +
  `RecentExecutionsCard` (5 col) a `md+`, apiladas en `xs`. Guard D-4 desde recientes con
  Alert «Hay una ejecución en curso — Ver ejecución». Iniciar o «Ver detalles» navegan a
  `/generation/:id`.
- `/generation/:executionId`: header (volver, documento, fecha, agrupación, duración total,
  chip global) + banda (`LinearProgress` «N completadas · M omitidas · de T etapas · %» y, al
  completar, chips del `summary`: HU, RF, clústeres o «Sin agrupación semántica», casos,
  unidades fallidas) + carril `StageRail` (7 col a `lg+`, 4+3 a `md`, 1 col en `xs/sm`,
  conectores `ChevronRight` solo a `lg+`) + `StageDetailDialog` (conteos, advertencias con
  `code` y `details` como JSON formateado, error, tabla de `llm_runs`, `runtime_info` como
  lista clave/valor con anidados en JSON). Id inválido (400) o inexistente (404) →
  «Ejecución no disponible» + botón volver.
- Fixtures p1 corregidos (§5.7) y bundle partido por rutas + vendor.

### 13.2 Archivos tocados

| # §6 | Archivo | Estado |
|---|---|---|
| 1 | `src/app/paths.ts` | + `executionDetail` y `executionDetailPath()` |
| 2 | `src/app/routes.tsx` | + hija `/generation/:executionId`; `Suspense` (fallback: `LinearProgress` fija de 2 px arriba, sin mover el layout); índice eager. Los `lazy()` viven en `src/app/lazyRoutes.tsx` (ver 13.7) |
| 3 | `src/app/AppShell.tsx` | match extra `{ path: "/generation", end: false }` solo para el item `/` |
| 4 | `src/features/generation/pages/GenerationPage.tsx` | reescrita (sin `LAYOUTS`, sin pipeline, sin `?g=`) |
| 5 | `src/features/generation/pages/ExecutionPage.tsx` | NUEVO |
| 6 | `src/features/generation/components/StageRail.tsx` | NUEVO |
| 7 | `src/features/generation/components/StageDetailDialog.tsx` | NUEVO |
| 8 | `src/features/generation/hooks/useActiveGenerationId.ts` | ELIMINADO (`git rm`; grep previo: único consumidor `GenerationPage.tsx`, no estaba en `index.ts`) |
| 9 | `src/features/generation/index.ts` | + `ExecutionPage`/`ExecutionPageProps` y `GenerationPageProps`; nada renombrado ni quitado |
| 10 | `src/features/generation/types.ts` | + `LlmRun`, + `llmRuns?` en `ExecutionStage`, + `details?` en `ExecutionStageWarning` (ver 13.7) |
| 11 | `src/features/generation/services/generationMappers.ts` | `mapStage` conserva `llm_runs` → `llmRuns` y `warnings[].details` |
| 12 | `vite.config.ts` | `build.rolldownOptions.output.codeSplitting.groups` `vendor-react` / `vendor-mui` (ver 13.7) |
| 13 | `src/features/generation/hooks/useRecentExecutions.ts` | existía en esa ruta; + `refreshInterval` función: `POLL_INTERVAL_MS` (2000) solo si alguna reciente está activa, `undefined` si no |
| 14 | `__fixtures__/generation-{running,completed-clustering,completed-no-clustering,failed-p4,list}.json` | p1 corregido (13.5) |
| — | `src/app/GenerationRoute.tsx`, `src/app/ExecutionRoute.tsx`, `src/app/lazyRoutes.tsx` | NUEVOS fuera de §6 (13.7) |
| — | `src/app/HistoryRoute.tsx`, `src/app/providers/AppProviders.tsx` | 1 import cada uno, fuera de §6 (13.7) |

«No tocar»: `git status` sobre `src/features/history/**`, `useAsyncData.ts`,
`ExecutionPipeline.tsx`, `ExecutionProgressCard.tsx`, `DocumentUploadCard.tsx`,
`RecentExecutionsCard.tsx`, `utils/stageUi.ts`, `utils/stageRuntimeInfo.ts`,
`generationService.ts`, `generationDto.ts`, `src/shared/api/**`, `theme.ts`,
`src/components/**`, `src/features/comparison/**`, `src/features/metrics/**`,
`package.json`, `package-lock.json`, `.env`, `.env.example` → sin cambios.

### 13.3 `npm run lint` (output real)

```
> generatecases@0.0.0 lint
> eslint .

LINT_EXIT=0
```

### 13.4 `npm run build` (output real) y tabla de chunks

```
> generatecases@0.0.0 build
> tsc -b && vite build

vite v8.3.4 building client environment for production...
transforming...
✓ 810 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                   0.65 kB │ gzip:   0.35 kB
dist/assets/ExecutionRoute-BsCjDd74.js            0.28 kB │ gzip:   0.22 kB
dist/assets/useComparisonSelection-D7hH428_.js    0.31 kB │ gzip:   0.23 kB
dist/assets/ExecutionDetailRoute-DlNTIReZ.js      0.32 kB │ gzip:   0.24 kB
dist/assets/HistoryRoute-B2UfXtzq.js              0.35 kB │ gzip:   0.25 kB
dist/assets/rolldown-runtime-WkwZ5CU-.js          0.59 kB │ gzip:   0.36 kB
dist/assets/comparison-MkeqL-sJ.js               19.77 kB │ gzip:   6.46 kB
dist/assets/generation-CMg9ywJI.js               20.34 kB │ gzip:   6.17 kB
dist/assets/history-CKFLjdFe.js                  24.05 kB │ gzip:   7.98 kB
dist/assets/index-gnnX6qCO.js                    25.53 kB │ gzip:   9.57 kB
dist/assets/vendor-react-BHoNP8NK.js            312.54 kB │ gzip:  98.70 kB
dist/assets/vendor-mui-B5WnZaF1.js              372.73 kB │ gzip: 115.61 kB

✓ built in 1.38s
BUILD_EXIT=0
```

(El aviso «Some chunks are larger than 500 kB» del build anterior ya no aparece.)

Bytes medidos con `ls -la dist/assets` (crudos) y `gzip -c <archivo> | wc -c`:

| Chunk | Cuándo se descarga | Crudo (B) | gzip (B) |
|---|---|---:|---:|
| **ANTES** `index-tPj_EwdO.js` (re-medido hoy sobre `d1f960e`) | siempre | 761.044 | 235.608 |
| `index-gnnX6qCO.js` (app + `/` + shared) | inicial | 25.538 | 9.555 |
| `vendor-react-BHoNP8NK.js` | inicial (modulepreload) | 312.541 | 97.626 |
| `vendor-mui-B5WnZaF1.js` | inicial (modulepreload) | 372.738 | 114.295 |
| `rolldown-runtime-WkwZ5CU-.js` | inicial (modulepreload) | 599 | 397 |
| **Total inicial DESPUÉS** | | **711.416** | **221.873** |
| `ExecutionRoute-BsCjDd74.js` | al abrir `/generation/:id` | 288 | 246 |
| `generation-CMg9ywJI.js` (vista de ejecución + pipeline vertical) | `/generation/:id` o `/history/:id` | 20.342 | 6.210 |
| `HistoryRoute-B2UfXtzq.js` | `/history` | 351 | 283 |
| `ExecutionDetailRoute-DlNTIReZ.js` | `/history/:id` | 327 | 277 |
| `history-CKFLjdFe.js` | `/history` o `/history/:id` | 24.057 | 8.011 |
| `useComparisonSelection-D7hH428_.js` | `/history` | 313 | 271 |
| `comparison-MkeqL-sJ.js` | `/comparison` | 19.770 | 6.537 |

Objetivo §3.4 cumplido: inicial 711.416 B (−6,5 %) / 221.873 B gzip (−5,8 %), ambos bajo
761.044 / 235.608; historial, comparación y la vista de ejecución en chunks async. Nota: los
vendor llevan TODO lo de MUI/React que usa cualquier vista (D-7 los quiere para caché), por
eso el inicial no baja más; el código propio inicial pasó de estar mezclado a 25,5 kB.

### 13.5 Fidelidad p1/p2 (§5.7) — re-verificada contra el backend del árbol actual

Backend sin commits en `backend/ai_service` posteriores a `2a4f163`
(`git log 2a4f163..HEAD -- backend/ai_service` vacío). Citas de §5.7 vigentes con estos
desplazamientos menores: `runtime_info` de P1 en `p1_normalize.py:110-121` (claves
`:111-119`, `**_marker_counts(output)` en `:120`), `_marker_counts` en `:320-337`,
`P1_FIELD_SUSPECT` `:56`, `MISSING_BENEFIT` `:207`, `STORY_TOO_LONG` `:229`,
`UNRESOLVED_FRAGMENTS` `:258`, `STORIES_WITH_WARNINGS` `:267`; `config.py:71` (v4), `:74`
(5000), `:77` (p2 prompt v1), `:36` (`llm_pipeline`). Vocabulario de marcadores tomado de
`p1_statement.py:69-84` (etiquetas `para que`/`con el fin de` = strong, `para` = weak).

Cambios aplicados (script sobre JSON, mismo formato 2 espacios + CRLF):

1. `rules_version` `v2`→`v4` y `max_story_chars` `2000`→`5000` en los **7** bloques p1 (§5.7
   decía 6: `generation-list.json` tiene 3 con `runtime_info`, + 4 archivos con 1).
2. + `benefit_marker_counts`, `benefit_strength_counts`, `discarded_marker_counts` al final
   del `runtime_info` (orden del backend). Bloques de 28 HU: strengths
   `{none:1, strong:19, weak:8}` (=28; el `none` es HU-017 con `MISSING_BENEFIT`), marcadores
   `{"con el fin de":3, "para":8, "para que":16}` (=27 = strong+weak), descartados
   `{"para":2}`. Bloque de 22 HU (no-clustering): `{strong:16, weak:6}` (=22),
   `{"con el fin de":2, "para":6, "para que":14}`, `{"para":1}`.
3. `STORIES_WITH_WARNINGS.details`: HU-004 `MISSING_ROLE`→`P1_FIELD_SUSPECT`, HU-011
   `BENEFIT_MARKER_WEAK`→`STORY_TOO_LONG`; HU-017 `MISSING_BENEFIT` intacto.

Grep de verificación (§3.7): 7× `"rules_version": "v4"`, 7× `"max_story_chars": 5000`, 7× cada
clave de conteos; códigos de regla presentes solo `MISSING_BENEFIT`, `P1_FIELD_SUSPECT`,
`STORY_TOO_LONG` (6 c/u); 0× `MISSING_ROLE` / `BENEFIT_MARKER_WEAK` / `"v2"` en p1.

Hallazgos adicionales NO corregidos (fuera de los 4 puntos de §5.7; decide el responsable,
candidatos a d-02):

- `invalid_count: 1` en los bloques de 28 HU: P1 nunca produce HU `invalid` hoy
  (`p1_normalize.py:246`: solo `VALID` o `VALID_WITH_WARNINGS`); fiel sería `0` (y
  `valid_count` 25).
- `blocks_found: 31` con 28 identificadas + 2 no resueltas: `blocks_found` es `len(blocks)`,
  cada bloque termina en HU o en fragmento (`p1_normalize.py:160-165`) y el preámbulo cuenta
  como fragmento pero no como bloque (`:159`), así que cuadraría 29 o 30, nunca 31.
- `generation-completed-no-clustering.json`: `warning_count: 2` y `stories_unresolved: 1`
  pero `warnings: []`; el backend emitiría `UNRESOLVED_FRAGMENTS` y `STORIES_WITH_WARNINGS`.
- (Fiel, sin cambio) los `"prompt_version": "v2"` que quedan en los fixtures son de P6 y
  coinciden con `p6_prompt_version` default `v2` (`config.py:112`).

### 13.6 Checklist §7

Corrido el 2026-12-13 con `vite preview` del build + **un mock local de solo lectura** que
sirve los fixtures corregidos (`/api/v1/generations` y `/generations/{id}`; 400/404 desde
`error-*.json`), medido con Chrome headless vía DevTools Protocol. **No** se usó el backend
local: el `backend/.env` del repo apunta al Supabase real y levantarlo habría escrito
generaciones en la base compartida (y, con `PIPELINE_STAGES=real`, llamado al LLM). Por eso
falta el paso «iniciar una generación» real; queda para la revisión del responsable.

| Ítem | Resultado |
|---|---|
| lint / build | ✅ (13.3, 13.4) |
| `/` sin tarjeta de pipeline | ✅ grep: 0 `ExecutionProgressCard`/`ExecutionPipeline` en `GenerationPage.tsx`; 0 `useActiveGenerationId`/`?g=` en `src`; captura OK |
| Iniciar → navega a `/generation/:id` | ⏳ código (`handleStarted` → `onOpenExecution`) — sin POST real (ver arriba) |
| Guard + Alert con ejecución activa | ✅ mock con una `running`: Alert «Hay una ejecución en curso…», botón deshabilitado, «Ver ejecución» → `/generation/1111…` |
| Sin scroll vertical | ✅ `scrollHeight <= innerHeight` `true` (768/768 y 1080/1080) a 1366×768 y 1920×1080 en running, failed, failed **con dialog abierto**, completed y completed sin clustering |
| Polling | ✅ recientes: 3 GET en 4,5 s con una activa y **0** sin activas; en la vista de ejecución 0 GET de listado y 2 GET del id en 4,5 s (un solo polling a la vez) |
| «Ver detalles» → `/generation/:id`; F5 | ✅ navega; recarga directa muestra la ejecución |
| Id inválido / inexistente | ✅ `/generation/no-es-uuid` → «El enlace de la ejecución no es válido.»; uuid desconocido → «La ejecución ya no existe.»; ambos con botón volver, sin crash |
| Dialog de etapa | ✅ P1 conteos + 2 advertencias con `details` en JSON (incl. `P1_FIELD_SUSPECT`); P2 y P6 con tabla `llm_runs`; P7 «Esta etapa no informa datos de ejecución.» (sin métricas inventadas); 0× `[object Object]` en P1/P2/P6/P7 |
| Nav activo | ✅ «Generación» en `/` y `/generation/:id`; «Historial» en `/history` y `/history/:id` |
| Network | ✅ en `/` solo `index`, `rolldown-runtime`, `vendor-react`, `vendor-mui`; `ExecutionRoute`+`generation` al abrir la ejecución; `HistoryRoute`+`history`+`useComparisonSelection` al ir a Historial; `comparison` al ir a Comparación |
| Historial «se ve como hoy» | ⏳ código intacto (No tocar) y chunk carga; falta el vistazo visual del responsable |
| Fidelidad p1/p2 re-verificada | ✅ 13.5 |

### 13.7 Desviaciones respecto al diseño

1. **Wrappers de ruta en `src/app`** (`GenerationRoute.tsx`, `ExecutionRoute.tsx`): §5.2 pedía
   `useParams` dentro de `ExecutionPage`. Se siguió la convención vigente
   (`ExecutionDetailRoute.tsx`: «la feature no conoce el router»): las páginas reciben
   `executionId`/`onBack` y `onOpenExecution` por props, y la app resuelve rutas con
   `executionDetailPath`. Así ninguna feature importa de `@/app`.
2. **`lazyRoutes.tsx` aparte**: con los `lazy()` dentro de `routes.tsx`, `eslint` falla
   (`react-refresh/only-export-components`, 4 errores) porque ese archivo también exporta
   `routes`/`router`.
3. **Imports directos en vez del barrel** (`AppProviders.tsx`, `HistoryRoute.tsx`,
   `GenerationRoute.tsx`): el barrel de comparison re-exporta `ComparisonPage` y al importarse
   estático (por el provider) arrastraba comparación + historial + métricas al chunk inicial
   (Rolldown avisaba `INEFFECTIVE_DYNAMIC_IMPORT`); lo mismo el barrel de generation con
   `ExecutionPage`. Sin tocar los barrels («No tocar» de comparison), se importan desde la app
   los módulos concretos. Pendiente d-XX: separar en comparison una entrada pública
   «selección» para volver al import por barrel.
4. **`codeSplitting.groups` en vez de `manualChunks`**: el proyecto usa Vite 8 (Rolldown),
   donde `output.manualChunks` está `@deprecated` («use `output.codeSplitting`») y
   `build.rollupOptions` es alias de `build.rolldownOptions`. Mismo resultado pedido
   (`vendor-react`: react, react-dom, react-router(-dom), scheduler; `vendor-mui`: @mui/*,
   @emotion/*).
5. **`details?` en `ExecutionStageWarning`** (types + mapper, aditivo/opcional): necesario para
   el bullet de §7 (`warnings.details` legibles); §6 fila 10 solo nombraba `llmRuns`.
6. **Dialog de la etapa fallida**: no se abre solo al montar (§5.2 lo dejaba a decidir);
   el Alert de fallo trae «Ver etapa fallida», que lo abre. Reversible.
7. **Título de `/`**: se conserva «Generación de casos de prueba»; «Nueva generación» ya es el
   título de `DocumentUploadCard` y repetirlo duplicaba el encabezado.
