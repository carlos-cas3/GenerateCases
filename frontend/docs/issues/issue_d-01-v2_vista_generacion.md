# Issue d-01-v2 — Mejoras de la vista de generación: pipeline depurado, detalle por bloques y acceso con buscador

> **Estado:** ✅ cerrado (2026-12-15; revisión de cierre del agente + revisión manual del responsable). Ver §13.
> **Rama:** `issue_d-01` — d-01 vive en `frontend/docs/issues/` sobre `origin/main` y
> `origin/issue_d-01`; su implementación está solo en `origin/issue_d-01` (`d423124`), aún no
> fusionada a `main`. Este issue se escribe en la rama activa `issue_d-01`; si se abre una rama
> propia para d-01-v2, actualizar este campo. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera; quien implementa actualiza el
> documento en sitio y llena §13. Si el implementador trabaja en otra máquina, commit y push
> ANTES de entregarle el issue.
> **Numeración:** d-01-v2 es la mejora de d-01; NO consume d-02, que queda reservado por la
> rama `issue-innecestext`. Los pendientes de esta serie continúan en d-03+.
> **Prioridad:** alta · **Depende de:** d-01 (implementación en esta rama) · **Tipo:** rediseño
> de UI + navegación (sin backend)
> **Nota de uso:** este issue es también la guía de la información recopilada el 2026-12-13 para
> redactarlo. §2 y las claves de §5.3 no se dan por sentadas: quien implementa debe verificar
> que sigan siendo lo que realmente pasa en el código y en una corrida (fixtures o backend
> local) antes de tocar nada; si algo no coincide, anotarlo en §13 y consultarlo con el
> responsable en vez de corregirlo en silencio.

## 1. Qué hay que hacer (resumen ejecutivo)

Cuatro cambios sobre la vista de generación entregada en d-01, todos de presentación y
navegación (el backend y el contrato no se tocan):

1. **Ocultar P7** del pipeline. «Evaluación de resultados» es todavía un stub sin métricas
   (`p7_evaluation.py`), pero el carril, la banda y el modal la muestran como una etapa más:
   ocupa una columna, cuenta en el total y su detalle solo puede decir que no informa datos.
   Se filtra en un único punto del frontend y el total pasa de 7 a 6.
2. **Quitar las alertas de la vista de ejecución.** El tile rojo de la etapa fallida y la
   banda ya comunican el fallo; el `Alert` de fallo repite «La generación falló en la etapa
   'X'», que es menos informativo que el mensaje propio de la etapa. La reconexión y el error
   de comunicación pasan a un indicador compacto en la cabecera, sin banner.
3. **Rehacer el modal de etapa por bloques y con tamaño fijo.** Hoy vuelca el `runtime_info`
   crudo (12 claves en P1, 14 en P6, 0 en P7) y crece distinto en cada etapa. Se reemplaza por
   un marco de 900×560 px (88dvh en móvil) con bloques: Resumen, Resultados, Advertencias,
   Error, Modelo y Configuración, usando solo la información que expone la API.
4. **Dar acceso propio al pipeline.** Hoy solo se llega por «Ver detalles» de las 3 recientes
   o al iniciar una generación. Se añade la pestaña **Generación** en `/generation` con una
   lista de todas las generaciones, buscador por documento y filtro por estado; cada fila abre
   `/generation/:id`. La pestaña actual de carga (`/`) pasa a llamarse **Nueva generación**.

## 2. Contexto del problema (qué hace hoy el código)

Referencias verificadas en vivo el 2026-12-13 sobre `d423124` (frontend) y sobre el backend del
árbol, sin commits en `ai_service` posteriores a `2a4f163` (`git log 2a4f163..HEAD --
backend/ai_service` vacío). Si el backend se mueve antes de implementar, los números de línea
pueden desplazarse; los archivos son los mismos.

Lo que sigue es el registro de la recolección, no una verdad congelada: antes de implementar,
contrastar cada afirmación con el árbol vivo y con una corrida real (fixtures o backend local).
Si una conducta, una clave de `runtime_info` o una línea de código ya no coincide, no adaptar el
diseño en silencio: anotar la diferencia en §13 y consultarla con el responsable.

### 2.1 P7 se publica y se pinta, pero no produce nada

- El backend la define con `order 7` y `blocking=False`
  (`ai_service/pipeline/catalog.py:25`); en modo real se añade a la corrida un `StubStage`
  (`ai_service/pipeline/stages/__init__.py:33-34,180-183`) cuya implementación no devuelve
  resultado (`ai_service/pipeline/stages/p7_evaluation.py:9-10`). Espera
  `pipeline_stub_delay_seconds` (default 2 s, `config.py:32`; el `.env` local lo pisa a 0).
- Todos los fixtures publican `p7` con `runtime_info: null` y 0 claves. En una corrida real el
  stub termina `completed`; no hay warnings ni `llm_runs`.
- La UI la muestra como una etapa más: el carril recibe las 7
  (`src/features/generation/components/StageRail.tsx:226-262`), `stageProgress` cuenta sobre
  `stages.length` (`src/features/generation/utils/stageProgress.ts:10-15`), la banda dice «de
  7 etapas» (`ExecutionPage.tsx:82-106`) y el skeleton asume 7 columnas
  (`StageRail.tsx:24`).
- El modal de P7 no tiene nada que mostrar: cae en «Esta etapa no informa datos de ejecución.»
  (`StageDetailDialog.tsx:242-246`) y aun así `stageUi.ts:17` le inventa una descripción
  («Calcula métricas de calidad sobre los resultados.») para una etapa que no calcula nada.
- d-01 §4 decía «no arreglar el carril a 6» porque el carril se adapta al `order` del backend.
  Este issue cambia esa decisión a propósito (D-1): P7 es futura y su estado no aporta; el
  carril sigue siendo data-driven para las 6 restantes.

### 2.2 Tres alertas en la vista de ejecución

- `Alert` de reconexión (`ExecutionPage.tsx:199-203`), `Alert` de error de comunicación
  (`:204-217`) y `Alert` de generación fallida (`:218-235`).
- La de fallo usa `generation.errorMessage`, que es exactamente «La generación falló en la
  etapa 'X'.» (`ai_service/pipeline/orchestrator.py:107`; el fixture lo repite en
  `generation-failed-p4.json:243`). Es menos informativa que el mensaje de la etapa
  («El resultado del clustering no es consistente.», `generation-failed-p4.json:193`), que ya
  se ve truncado en el tile rojo (`StageRail.tsx:181-196`) y completo en el modal.
- Los otros dos `Alert` no son estados del pipeline: son problemas de comunicación. Si no hay
  datos (primera carga) son la única vía de reintento; si ya hay datos, solo avisan de que se
  muestra el último estado conocido.
- Caso borde a cubrir al quitar la alerta de fallo: una generación puede quedar `failed` sin
  ninguna etapa `failed` si el proceso muere antes de que P1 arranque o en la recuperación de
  arranque (`pipeline_runs.py:163-180`; `repositories/supabase_generations.py:276-300`). Ahí la
  banda es el único sitio donde puede aparecer el motivo.

### 2.3 El modal de etapa vuelca el `runtime_info` sin curar

- El contenido actual es título + estado + `summary` + tiempos + `Alert` de error + conteos +
  advertencias + tabla de `llm_runs` + lista clave/valor del `runtime_info`
  (`StageDetailDialog.tsx:143-257`); el `runtime_info` se pinta crudo en `:116-141,238-248`,
  con claves snake_case y mezclando resultados con configuración (`max_retries`,
  `max_stories_per_call`, `max_tokens_per_unit`, `rules_version`, `language`,
  `max_story_chars`, `batch_size`).
- Alturas dispares: P6 tiene 14 claves + hasta una fila de `llm_runs` por unidad; P1, 12
  claves + 3 diccionarios de marcadores; P7, ninguna. Los modales no se parecen entre sí.
- `error_code` llega en el DTO (`generationDto.ts:35`) pero se descarta en el mapper: no está
  en `generationMappers.ts:66-91` ni en `types.ts:28-48`. El código estable del fallo no se ve.
- Qué información existe realmente para el modal:
  - La API solo expone `GET /generations` y `GET /generations/{id}`
    (`ai_service/api/routes/generations.py:25-88`; `events` responde 501). Cada etapa llega con
    `key, name, status, error_message, error_code, warnings, llm_runs, runtime_info,
    started_at, completed_at, order` (`ai_service/services/generations.py:35-70`;
    `schemas/generations.py:96-108`).
  - El schema tiene las tablas de resultados (`user_stories`, `functional_requirements`,
    `clusters`, `cluster_requirements`, `unassigned_requirements`, `test_cases`, `test_steps`,
    `requirement_test_cases`, `generation_metrics`, `metric_findings` —
    `backend/supabase/schema.sql:64-230`), pero **no hay endpoint que las publique**. Por eso
    el modal no puede mostrar listas completas de HU, RF, clústeres o casos: solo agregados y
    los códigos que viajan dentro de `warnings[].details` (p. ej.
    `details.requirement_codes`, `details.units`). Prometer esas listas sería un issue de
    backend aparte.
  - Lo que sí se puede mostrar, por etapa, está en la tabla de §5.3.

### 2.4 El pipeline horizontal solo se alcanza desde las recientes

- `RecentExecutionsCard` muestra 3 ejecuciones (`GenerationPage.tsx:14`) y su «Ver detalles»
  navega a `/generation/:id` (`RecentExecutionsCard.tsx:111-118`). Al iniciar una generación
  se navega automáticamente (d-01 §5.1).
- El «Ver detalles» del Historial va a otra vista: `/history/:id` (`HistoryRoute.tsx:22`), que
  usa el pipeline vertical (`ExecutionDetailPage.tsx:127-132`). Son dos pipelines distintos y
  el horizontal solo es descubrible desde las 3 recientes.
- El topbar no tiene ninguna lista de generaciones (`navigation.tsx:8-27`; rutas en
  `paths.ts:4-10`, `routes.tsx:28-45`, matching en `AppShell.tsx:11-21`).
- El endpoint de listado ya devuelve cada generación **con sus etapas**
  (`services/generations.py:126-141`), así que una lista nueva puede mostrar etapa actual y
  avance sin llamadas extra. En los fixtures, 4 generaciones ocupan 26.919 B (~6,7 KB por
  generación); 100 filas ≈ 670 KB. El historial ya pide 100 (`historyService.ts:13,18-24`).
- El frontend no tiene runner de pruebas (`package.json` sin `test`, 0 archivos `*.test.*`):
  la evidencia es `npm run build` + `npm run lint` + checklist manual, como en d-01.

## 3. Objetivos medibles

1. El carril renderiza **6** etapas y ninguna `p7` en el DOM; la banda dice «de 6 etapas» y el
   porcentaje cierra en 100% al completar. El pipeline vertical de `/history/:id` también
   muestra 6 (efecto deliberado de filtrar en el mapper compartido).
2. `ExecutionPage.tsx` no contiene ningún componente `Alert` (grep = 0). Una generación
   `failed` muestra el motivo en la banda y el tile rojo; una caída sin etapa `failed` muestra
   `generation.errorMessage` en la banda. La primera carga fallida muestra un estado vacío con
   «Reintentar», no un banner.
3. `StageDetailDialog` mide lo mismo para todas las etapas visibles: `width` igual y `height`
   igual en P1, P2 y P6 medidos con `getBoundingClientRect()` a 1366×768 (tolerancia 1 px). El
   contenido de cada bloque hace scroll dentro del panel; la página no scrollea.
4. El modal no muestra JSON crudo en Resultados ni `[object Object]`; muestra `error_code`
   cuando la etapa falló; los valores anidados (`classification_counts`, `cluster_sizes`,
   `benefit_*_counts`) se ven como filas/tabla/chips legibles.
5. Existe `/generation` con una lista de generaciones, buscador por documento (insensible a
   tildes y mayúsculas, prefijo primero) y filtro por estado; cada fila abre
   `/generation/:id` en un clic. F5 en `/generation` y en `/generation/:id` funciona.
6. El topbar tiene 4 ítems: **Nueva generación** (`/`), **Generación** (`/generation`),
   **Historial** (`/history`), **Comparación** (`/comparison`); «Generación» queda activo en
   la lista y en el pipeline, «Nueva generación» solo en `/`.
7. `npm run lint` y `npm run build` verdes; el diff se limita a la tabla de §6 y no toca el
   «No tocar»; el buscador del Historial sigue funcionando igual (misma normalización).

## 4. Alcance

DENTRO:

- Filtro de P7 en `mapStages` y ajuste del skeleton del carril.
- Reemplazo de los 3 `Alert` de `ExecutionPage` por el indicador de cabecera y la línea de
  fallo de la banda.
- Reescritura de `StageDetailDialog` en bloques con marco fijo y `error_code` mapeado.
- Util puro `stageDetail.ts` con el mapa clave → bloque → etiqueta de §5.3.
- Rutas, nav y vista nueva `/generation` con buscador, filtro y lista; wrapper de ruta en
  `src/app`.
- Util compartido de búsqueda (`textSearch.ts`) y adaptación mínima de `historyQuery.ts` para
  re-exportarlo (mismo comportamiento).

FUERA (NO hacerlo aquí; candidatos a d-03+):

- Backend: nuevos endpoints para listar HU/RF/clústeres/casos, o dejar de publicar P7. El
  contrato `GET /generations` no cambia.
- Unificar `/history/:id` con el pipeline horizontal / retirar el pipeline vertical
  (d-01 §12 ya lo tenía como pendiente; aquí solo se declara el efecto de la P7).
- Descarga real de artefactos, borrado o comparación desde la lista nueva.
- Polling de la lista de generaciones. El estado vivo se queda en `/generation/:id`; la lista
  se refresca al montar y con el botón «Actualizar».
- Búsqueda/paginación en servidor (el listado se limita a 100, igual que el Historial).
- Runner de pruebas (Vitest) y cambios en `package.json`.
- Rediseño fino de colores/densidad; el marco fijo y los bloques sí son criterio de este issue.

## 5. Diseño

### 5.1 P7 fuera del pipeline (D-1)

Nuevo `src/features/generation/utils/stageVisibility.ts`:

```ts
/** Etapas que existen en el contrato pero todavía no aportan estado a la UI. */
export const HIDDEN_STAGE_KEYS: ReadonlySet<string> = new Set(['p7']);

/** Quita las etapas ocultas conservando el orden y el tipo. */
export const visibleStages = <T extends { id: string }>(stages: T[]): T[] =>
  stages.filter((stage) => !HIDDEN_STAGE_KEYS.has(stage.id));
```

Aplicarlo en `mapStages` (`generationMappers.ts:93-95`), después de ordenar y mapear:

```ts
export const mapStages = (stages: GenerationStageDto[]): ExecutionStage[] =>
  visibleStages([...stages].sort((a, b) => a.order - b.order).map(mapStage));
```

Consecuencias declaradas:

- `Generation.stages` ya no contiene `p7` en ningún consumidor: carril, banda, modal, pipeline
  vertical del historial y la lista nueva. Es deliberado y consistente.
- `stageProgress` no cambia: recibe 6 y calcula sobre 6.
- `StageRail.tsx:24`: `SKELETON_COLUMNS` pasa de 7 a 6 para que la primera carga no muestre una
  columna de más. Añadir un comentario: «coincide con las etapas visibles; P7 se oculta en
  stageVisibility.ts».
- `stageUi.ts:17` se queda como está (entrada de catálogo sin uso hasta que P7 exista); no se
  borra para no perder la descripción cuando se implemente.
- El backend sigue publicando 7; no se toca. Cuando P7 tenga métricas, se elimina la constante
  y el carril vuelve a 7 sin más cambios (es data-driven).
- Riesgo asumido: si P7 fallara (no bloqueante), su fallo no se vería. Hoy es imposible porque
  es un stub; en modo `stub` con `PIPELINE_STUB_FAIL_AT_STAGE=p7` sí podría, y es un escenario
  de prueba, no de producción.

### 5.2 Vista de ejecución sin alertas (D-2)

`ExecutionPage.tsx`:

1. Se eliminan los tres `Alert` (`:199-235`) y el import de `Alert`.
2. Indicador de conexión en la cabecera, junto al `StatusChip` global:
   - `progress.isReconnecting` → `Chip size="small" variant="outlined" color="warning"` con
     icono `SyncProblemRounded` y texto «Reconectando…»; `Tooltip`: «Se muestra el último
     estado conocido.».
   - `progress.error && generation` → `Chip` `color="error"` «Sin conexión» + `IconButton`
     `RefreshRounded` con `aria-label="Reintentar"` y `Tooltip` con el mensaje de error.
   - Ni un `Alert` ni un `Snackbar` para estos casos.
3. Primera carga fallida (`progress.error && !generation`): estado vacío centrado (mismo
   `Paper` que «Ejecución no disponible»), título «No se pudo cargar la ejecución», el mensaje
   de `progress.error` y un `Button` «Reintentar» que llama a `progress.reload`. No es un
   banner.
4. `ProgressBand` recibe `failedStage` y `onOpenStage` y, solo si
   `generation.status === 'failed'`, pinta bajo la barra:
   - con etapa fallida: `Typography variant="body2" color="error.main"` «Falló en
     «{failedStage.title}»» + `Button size="small"` «Ver detalle» que abre el modal de esa
     etapa con `initialTab="error"`;
   - sin etapa fallida: `generation.errorMessage ?? 'La ejecución falló.'`.
5. El estado «Ejecución no disponible» (404/400) se queda como está: es un estado de página,
   no una alerta.
6. El `Alert` «Hay una ejecución en curso» de `GenerationPage.tsx:58-72` NO se toca: explica
   el botón deshabilitado de la vista de carga y enlaza a la ejecución; no es feedback del
   pipeline.
7. En el modal, el error deja de ser un `Alert` y pasa a ser el bloque «Error» de §5.3.

### 5.3 Modal de etapa por bloques y con tamaño fijo (D-3)

#### 5.3.1 Marco

`StageDetailDialog` conserva `Dialog`, `fullWidth`, `maxWidth="md"` (900 px) y `scroll="paper"`,
pero con alto fijo:

```ts
slotProps={{
  backdrop: { sx: DIALOG_BACKDROP_SX },
  paper: {
    sx: {
      ...DIALOG_PAPER_SX,
      height: { xs: '88dvh', sm: 560 },
      display: 'flex',
      flexDirection: 'column',
    },
  },
}}
```

- `DialogTitle`: posición + título + `StatusChip`, `flexShrink: 0`; subtítulo con el `summary`
  de la etapa en una línea (`body2`, `color="text.secondary"`, `noWrap` con `title`).
- `DialogContent`: `p: 0`, `display: 'flex'`, `flex: 1`, `minHeight: 0`; dentro, dos zonas:
  - navegación de bloques: `Tabs` verticales a `sm+` (ancho 200, `borderRight: 1px solid
    divider`) y horizontales con `variant="scrollable"` en `xs`;
  - panel del bloque: `role="tabpanel"`, `flex: 1`, `minWidth: 0`, `overflowY: 'auto'`,
    `p: { xs: 2, sm: 2.5 }`.
- `DialogActions`: `flexShrink: 0`, solo «Cerrar».
- La orientación se decide con `useMediaQuery(theme.breakpoints.up('sm'))`; `id`/`aria-controls`
  con `useId`; `aria-label="Bloques del detalle de la etapa"`.
- Al abrir: `initialTab` si existe y está visible; si no, `resumen`. Si el polling cambia la
  etapa y el bloque seleccionado desaparece (p. ej. «Error» al dejar de estar `failed`), volver
  a `resumen`. El modal sigue recibiendo la etapa viva; no se cierra solo.

#### 5.3.2 Bloques

| Bloque | Cuándo aparece | Contenido |
|---|---|---|
| Resumen | siempre | `StatusChip`, duración, inicio, fin, «Etapa N de 6», descripción (`stageUi`) |
| Resultados | siempre | métricas y distribuciones de la tabla de §5.3.3; estado vacío según estado |
| Advertencias (n) | siempre | `warnings` con `code`, `message` y `details` legibles; vacío = «Sin advertencias.» |
| Error | solo `status === 'failed'` | `error_message` completo + `error_code` como «Código: …» (monospace); si no hay código, se omite |
| Modelo | P2, P3, P4 y P6 | P2/P6: totales + tabla de `llm_runs`; P3/P4: `embedding_model` |
| Configuración | siempre | claves de configuración con etiqueta humana; `Accordion` «Ver JSON de runtime_info» cerrado por defecto |

Los bloques sin datos propios siguen existiendo con un estado vacío corto (no se ocultan
bloques comunes), así el marco y la navegación son estables entre etapas.

#### 5.3.3 Mapa por etapa (claves reales del `runtime_info`)

Fuente de las claves: `p1_normalize.py:110-121`, `p2_requirements.py:123-134`,
`p3_embeddings.py:117-125`, `p4_clustering.py:115-122`, `p5_context.py:118-128`,
`p6_generation.py:141-157`. No inventar claves ni métricas.

| Etapa | Resultados | Modelo | Configuración | Advertencias (códigos) |
|---|---|---|---|---|
| P1 | Bloques detectados (`blocks_found`) · HU identificadas (`stories_identified`) · Fragmentos sin resolver (`stories_unresolved`) · Válidas / con advertencias / inválidas (`valid_count` / `warning_count` / `invalid_count`) · Fuerza del beneficio (`benefit_strength_counts`: none / weak / strong) · Marcadores de beneficio (`benefit_marker_counts`: para / para que / con el fin de) · Marcadores descartados (`discarded_marker_counts`) | — | Versión de reglas (`rules_version`) · Idioma (`language`) · Máx. caracteres por HU (`max_story_chars`) | `UNRESOLVED_FRAGMENTS` · `STORIES_WITH_WARNINGS` |
| P2 | HU procesadas (`stories_processed`) · RF extraídos (`requirements_count`) · Clasificación (`classification_counts`: candidata_funcional / requiere_aclaracion / no_aplicable) · Lotes (`batches`) · Reintentos usados (`retries_used`) | `provider` · `model` · `prompt_version` + tabla `llm_runs` | HU por lote (`max_stories_per_call`) · Reintentos máximos (`max_retries`) | `NO_PROCESSABLE_STORIES` · `NON_FUNCTIONAL_DISCARDED` · `NO_REQUIREMENTS_EXTRACTED` · `BATCH_RETRIED` · `CANDIDATE_WITHOUT_REQUIREMENTS` |
| P3 | RF vectorizados (`requirements_count`) · Lotes (`batches`) · Reintentos usados (`retries_used`) | `embedding_model`: provider, model_name, model_version, dimension, normalized, input_template | Tamaño de lote (`batch_size`) · Reintentos máximos (`max_retries`) | — (bloque con «Sin advertencias.») |
| P4 | RF agrupados (`requirements_count`) · Clústeres (`clusters`) · RF sin clúster (`unassigned`) · Tamaño por clúster (`cluster_sizes`: nombre → RF) | `algorithm_info`: name, metric, params, embedding_model | — | `INSUFFICIENT_REQUIREMENTS` · `UNASSIGNED_REQUIREMENTS` |
| P5 | Unidades de contexto (`units`) · RF cubiertos (`requirements_covered`) · RF sin clúster (`unassigned_requirements`, solo `by_cluster`) · Unidades sobre el límite (`units_exceeding_limit`) | — | Estrategia (`strategy`) · Versión de instrucciones (`instructions_version`) · Máx. tokens por unidad (`max_tokens_per_unit`) | `UNASSIGNED_REQUIREMENTS` · `UNIT_EXCEEDS_TOKEN_LIMIT` |
| P6 | Casos generados (`test_cases_count`) · Unidades (`units`) · Unidades con casos (`units_succeeded`) · Unidades fallidas (`units_failed`) · RF sin casos (`uncovered_requirements`) · Reintentos usados (`retries_used`) | `provider` · `model` · `prompt_version` + tabla `llm_runs` | Estrategia (`strategy`) · Reintentos máximos (`max_retries`) · Umbral de fallo (`failure_threshold`) · Multiplicador de casos (`max_cases_multiplier`) · Tope absoluto de casos (`max_cases_absolute`) | `UNIT_GENERATION_FAILED` · `CASES_TRUNCATED` · `REQUIREMENT_CODES_FILTERED` · `BATCH_RETRIED` · `UNCOVERED_REQUIREMENTS` |

Reglas de render:

- Métricas: filas «etiqueta — valor» en una cuadrícula de 2 columnas a `sm+` (1 en `xs`); las
  distribuciones añaden porcentaje sobre el denominador de la etapa cuando existe
  (`classification_counts` sobre `stories_processed`; `benefit_strength_counts` sobre
  `stories_identified`); si el denominador es 0 o falta, solo el conteo.
- `cluster_sizes`: tabla «Clúster | RF» con una barra `LinearProgress` normalizada al máximo
  (sin librerías nuevas).
- `units_exceeding_limit`: chips con los `unit_id`.
- `details` de advertencias: primitivos en línea; arrays de primitivos como chips; arrays de
  objetos como tabla pequeña (p. ej. unidades); objetos como lista clave/valor. Nada de JSON
  crudo fuera del `Accordion` de Configuración.
- Estados vacíos: `pending`/`running` → «La etapa aún no publica resultados.»; P4 `skipped` →
  «Se ejecutó sin agrupación semántica.»; `completed` sin claves → «Esta etapa no publica
  métricas.».
- `llm_runs`: totales arriba (llamadas, tokens de entrada/salida, latencia media, suma de
  intentos) y tabla con Unidad, Proveedor, Modelo, Prompt, Tokens entrada, Tokens salida,
  Intentos y Latencia; `TableContainer` con `maxHeight` y scroll interno. En P2 puede haber
  una fila por lote y en P6 una por unidad.
- El bloque Modelo de P3/P4 muestra `embedding_model` como clave/valor (incluye `params` de
  `algorithm_info` como sub-lista).
- La etiqueta de una clave desconocida cae al nombre crudo en monospace, para que una clave
  nueva del backend no desaparezca del modal.
- `error_code` se añade a `ExecutionStage` como `errorCode?: string` y se mapea en `mapStage`
  (`dto.error_code ?? undefined`).

El implementador puede construir los bloques en `utils/stageDetail.ts` como funciones puras
que devuelven estructuras ya listas para pintar; el diálogo no debe contener el mapa de claves.

### 5.4 Pestaña Generación con lista y buscador (D-4)

#### 5.4.1 Rutas y navegación

- `src/app/paths.ts`: añadir `generationList: "/generation"` a `ROUTES` (se conservan
  `generation: "/"` y `executionDetail: "/generation/:executionId"`). No hace falta helper
  para la lista (es estática).
- `src/app/routes.tsx`: añadir
  `{ path: ROUTES.generationList, element: withSuspense(<GenerationsRoute />) }` antes de la
  ruta de detalle; el catch-all `*` sigue último.
- `src/app/lazyRoutes.tsx`: añadir
  `GenerationsRoute = lazy(() => import("./GenerationsRoute").then((m) => ({ default: m.GenerationsRoute })))`.
- `src/app/GenerationsRoute.tsx` (NUEVO): `useNavigate` + `<GenerationsPage
  onOpenExecution={(id) => navigate(executionDetailPath(id))} />`; import directo de la página
  (no del barrel, misma razón que `GenerationRoute.tsx:2-4`).
- `src/features/generation/pages/GenerationsPage.tsx` recibe `onOpenExecution: (id: string) =>
  void`; la feature no conoce el router.
- `src/app/navigation.tsx` queda con 4 ítems:
  1. «Nueva generación» → `/` (`AutoAwesomeOutlinedIcon`, el actual).
  2. «Generación» → `/generation` (`ViewTimelineRoundedIcon`).
  3. «Historial» → `/history` (`HistoryRoundedIcon`).
  4. «Comparación» → `/comparison` (`CompareArrowsRoundedIcon`).
- `src/app/AppShell.tsx`: quitar el caso especial de `:18-20` y dejar
  `{ path: item.href, end: item.href === ROUTES.generation }`. Con el ítem nuevo,
  `/generation` (end: false) ilumina la lista y el detalle; `/` (end: true) solo la carga.
  Verificar que el `find` no devuelve el ítem de `/` en `/generation/*`.

#### 5.4.2 Datos y lista

- Hook nuevo `useGenerationList` (`hooks/useGenerationList.ts`) sobre
  `generationService.listGenerations(LIST_LIMIT)` (ya existe, `generationService.ts:67-81`),
  con `useAsyncData`, `initialData: []`, `keepPreviousData: true`, `cacheKey:
  "generation-list"` y `errorMessage: "No se pudo cargar la lista de generaciones."`.
  `LIST_LIMIT = 100` (el backend pagina con `limit ≤ 100`, `routes/generations.py:42`).
- Sin polling: se carga al montar y con el botón «Actualizar» (`reload`). El estado vivo se
  sigue en `/generation/:id`; no duplicar el polling de 2 s (riesgo de d-01 §9).
- Columnas de la tabla (ancho mínimo 900; scroll horizontal en `xs`, como el historial):

  | Columna | Contenido |
  |---|---|
  | Documento | nombre con `noWrap` + `title` (no importar `TruncatedFileName` de historial) |
  | Fecha | `formatDateTime(createdAt)` |
  | Estado | `StatusChip` con el estado global |
  | Etapa actual | `running`: primera etapa `in_progress` como «P6 · Generación…» (sin `in_progress`: «Iniciando…»); `failed`: etapa fallida; `queued`: «En cola»; `completed`: «—» |
  | Avance | `stageProgress(visibleStages(g.stages))` → `LinearProgress` pequeño + «N/6» |
  | Clustering | `Chip` «Sí»/«No» con `Tooltip` «Agrupación semántica» |
  | Acciones | `IconButton` «Ver pipeline» (icono `VisibilityOutlined` o `ViewTimeline`) con `aria-label` que incluye el documento y la fecha |

- Fila clicable solo mediante la acción (no hacer toda la fila `button` para no anidar
  controles); el nombre del documento no es enlace.
- Buscador: `TextField` «Buscar por documento» con icono de búsqueda; normalización sin tildes
  ni mayúsculas y ranking prefijo → parcial (la misma lógica del Historial). Filtro por estado:
  Todas / En espera / En ejecución / Completadas / Fallidas. Botón «Limpiar filtros» cuando
  haya algo activo; botón «Actualizar» siempre visible.
- Orden: relevancia (si hay búsqueda) y luego `createdAt` descendente; sin orden por columnas.
  Paginación en cliente con 10/25/50 por página (reinicar a la primera página al cambiar
  búsqueda, filtro o tamaño).
- Estados: carga con filas skeleton; vacío sin datos «Aún no hay generaciones.»; vacío con
  filtros «No se encontraron generaciones con los filtros aplicados.» + «Limpiar filtros»;
  error de carga como estado compacto con «Reintentar» (sin `Alert`).
- Pie/tarjeta: «Se muestran hasta 100 generaciones, de la más reciente a la más antigua.»

#### 5.4.3 Búsqueda compartida

- Nuevo `src/shared/utils/textSearch.ts` con `MATCH_RANK`, `getMatchRank` y `normalize`,
  movidos tal cual desde `src/features/history/utils/historyQuery.ts:4-5,14-29`.
- `historyQuery.ts` importa y re-exporta `MATCH_RANK`/`getMatchRank` para conservar su API
  pública; `filterRecords` y `sortRecords` no cambian de comportamiento. No es un refactor
  cosmético: se hace para que la lista nueva no dependa de la feature de historial (la
  dirección de dependencia ya va de historial a generación).
- Verificar el buscador del Historial tras el cambio (tildes, prefijo, paginación).

### 5.5 Decisiones cerradas (responsable, 2026-12-13)

- **D-1 — P7 no se muestra.** Se filtra en `visibleStages`/`mapStages`, con una constante
  única y reversible; el total de la banda pasa a 6; el backend sigue publicando 7. Efecto
  deliberado: el pipeline vertical de `/history/:id` también deja de mostrar P7.
- **D-2 — Sin alertas en la vista de ejecución.** El fallo se comunica con el tile rojo, la
  línea de la banda y el bloque Error del modal. La conexión se comunica con un indicador
  compacto en la cabecera y un estado vacío con reintento en la primera carga. Se mantiene el
  Alert de «ejecución en curso» de la vista de carga (no es del pipeline).
- **D-3 — Modal de tamaño fijo y por bloques.** 900×560 px en `sm+`, 88dvh en `xs`; bloques
  Resumen, Resultados, Advertencias, Error, Modelo y Configuración; solo datos que expone la
  API; `error_code` visible; JSON crudo solo en el `Accordion`.
- **D-4 — Pestaña Generación en `/generation`.** Lista con buscador y filtro de estado; fila
  abre el pipeline; `/` pasa a «Nueva generación»; el Historial no se toca (solo la
  re-exportación de §5.4.3).

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `src/features/generation/utils/stageVisibility.ts` | NUEVO: `HIDDEN_STAGE_KEYS` + `visibleStages` |
| 2 | `src/features/generation/services/generationMappers.ts` | `mapStages` aplica `visibleStages`; `mapStage` mapea `errorCode` |
| 3 | `src/features/generation/types.ts` | + `errorCode?: string` en `ExecutionStage` |
| 4 | `src/features/generation/components/StageRail.tsx` | `SKELETON_COLUMNS` 7 → 6 + comentario |
| 5 | `src/features/generation/pages/ExecutionPage.tsx` | quita los 3 `Alert`; indicador de conexión; línea de fallo en la banda; `initialTab` del modal |
| 6 | `src/features/generation/components/StageDetailDialog.tsx` | reescritura: marco fijo, tabs y bloques; error sin `Alert` |
| 7 | `src/features/generation/utils/stageDetail.ts` | NUEVO: mapa clave → bloque → etiqueta y constructores puros |
| 8 | `src/features/generation/pages/GenerationsPage.tsx` | NUEVO: lista + buscador + filtro + paginación |
| 9 | `src/features/generation/components/GenerationListCard.tsx` | NUEVO: tabla, estados y paginación |
| 10 | `src/features/generation/hooks/useGenerationList.ts` | NUEVO: carga de 100, sin polling |
| 11 | `src/features/generation/utils/generationListQuery.ts` | NUEVO: filtro, ranking, orden y paginación en cliente; etapa actual y avance |
| 12 | `src/shared/utils/textSearch.ts` | NUEVO: `MATCH_RANK`, `getMatchRank`, `normalize` (movidos) |
| 13 | `src/features/history/utils/historyQuery.ts` | importa y re-exporta de `textSearch.ts`; misma lógica |
| 14 | `src/app/paths.ts` | + `generationList: "/generation"` |
| 15 | `src/app/routes.tsx` | + ruta de la lista antes del detalle |
| 16 | `src/app/lazyRoutes.tsx` | + `GenerationsRoute` lazy |
| 17 | `src/app/GenerationsRoute.tsx` | NUEVO: wrapper de ruta con `onOpenExecution` |
| 18 | `src/app/navigation.tsx` | 4 ítems: «Nueva generación», «Generación», «Historial», «Comparación» |
| 19 | `src/app/AppShell.tsx` | quita el caso especial; `end: item.href === "/"` |

NO SE TOCA («No tocar»; romper cualquiera invalida la entrega):

- `src/features/generation/components/ExecutionProgressCard.tsx` y `ExecutionPipeline.tsx`
  (pipeline vertical del historial; el filtro de P7 llega por el mapper, no editando estos).
- `src/features/generation/components/DocumentUploadCard.tsx` y `RecentExecutionsCard.tsx`
  (contratos de props intactos).
- `src/features/generation/utils/stageUi.ts` y `stageRuntimeInfo.ts` (catálogos 1:1 con el
  backend; el modal nuevo usa `stageDetail.ts`, no los reescribe).
- `src/features/generation/services/generationService.ts` y `generationDto.ts` (el contrato
  ya tiene `error_code` y `listGenerations`; no se añaden métodos).
- `src/features/history/**` completo, salvo la fila 13 de §6 (solo import/re-export).
- `src/shared/hooks/useAsyncData.ts`, `src/shared/api/**`, `src/app/providers/theme.ts`,
  `src/components/layout/AppLayout.tsx`, `src/features/comparison/**`,
  `src/features/metrics/**`.
- `package.json`, `package-lock.json`, `.env`, `.env.example`, fixtures de `__fixtures__/`.
- Backend completo (`backend/**`).

## 7. Pruebas

No hay runner en el frontend (§2). La evidencia es build + lint + checklist manual. Para el
manual, usar el backend local o un mock de solo lectura que sirva los fixtures (como en d-01
§13.6); **no** levantar el backend con `PIPELINE_STAGES=real` si el `.env` apunta al Supabase
real.

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual:

1. **P7 fuera:** `/generation/:id` renderiza 6 tiles (`ol > li`) y la banda dice «de 6
   etapas»; no hay texto «Evaluación de resultados» ni `p7` en el DOM; al completar, 6/6 y
   100%. En `/history/:id`, el pipeline vertical también muestra 6 (efecto D-1).
2. **Sin alertas:** grep `Alert` en `ExecutionPage.tsx` = 0. Una generación fallida (fixture
   `generation-failed-p4.json`) muestra el tile P4 en rojo, «Falló en «Clustering semántico»»
   y «Ver detalle» en la banda, sin banner; el modal abre en el bloque Error.
3. **Caso sin etapa fallida:** con un fixture temporal o mock, una generación `failed` sin
   etapas `failed` muestra `generation.errorMessage` en la banda (no desaparece el motivo).
4. **Conexión:** cortar el mock mientras se muestra una ejecución → chip «Sin conexión» +
   reintentar; primera carga sin datos → estado vacío «No se pudo cargar la ejecución» con
   «Reintentar»; ningún `Alert`.
5. **Modal igual para todas:** abrir P1, P2 y P6; medir el `paper` con
   `getBoundingClientRect()`: mismo `width` (±1 px) y mismo `height` (±1 px) a 1366×768. El
   contenido de cada bloque scrollea dentro del panel; la página no scrollea.
6. **Bloques:** P1 muestra fuerza/marcadores y `STORIES_WITH_WARNINGS.details` legibles; P2
   muestra clasificación con porcentajes y la tabla de `llm_runs`; P4 muestra la tabla de
   `cluster_sizes`; P5 muestra `units_exceeding_limit` como chips; P6 muestra casos/unidades
   fallidas y `llm_runs`; P3 muestra `embedding_model`. Cero `[object Object]`, cero JSON crudo
   en Resultados (solo en el `Accordion` de Configuración).
7. **Error:** una etapa fallida muestra el mensaje completo y «Código: CLUSTERING_FAILED»; una
   etapa sin código no muestra la línea.
8. **Pestaña nueva:** `/generation` carga la lista; el buscador «reserv» encuentra
   «Reservas…» (sin tilde, prefijo primero); el filtro «Completadas» reduce la tabla; la
   paginación cambia de página y se reinicia al filtrar; «Ver pipeline» navega a
   `/generation/:id`; F5 en `/generation` y en `/generation/:id` funciona.
9. **Nav:** «Nueva generación» activo solo en `/`; «Generación» en `/generation` y
   `/generation/:id`; «Historial» en `/history` y `/history/:id`; «Comparación» en
   `/comparison`.
10. **Historial intacto:** el buscador de `/history` sigue filtrando por nombre con tildes y
    prefijo; no hay cambios visuales en la tabla ni en el detalle.
11. **Red:** en `/` no se descarga el chunk de la lista; al abrir `/generation` se descarga
    su chunk; la lista no hace polling (0 GET en reposo) y hace 1 GET al montar y 1 por
    «Actualizar». La vista de ejecución sigue con su polling de 2 s.
12. **Build:** `npm run build` verde y tabla de chunks en §13 antes/después (el inicial de `/`
    no debe crecer de forma apreciable; la lista es un chunk async).
13. **Verificación de la guía:** antes de implementar, contrastar §2 y el mapa de §5.3 con el
    árbol vivo y una corrida (fixtures o backend local); anotar en §13 cualquier diferencia
    (línea movida, clave nueva, conducta distinta) y resolverla con el responsable antes de
    cambiar el diseño.

## 8. Decisiones abiertas

Ninguna: D-1…D-4 quedaron cerradas por el responsable el 2026-12-13 (§5.5). El ajuste fino
visual (colores, densidad de la lista, textos) es iterable en d-03, pero el marco fijo del
modal, los bloques y el filtro de P7 son criterios de este issue.

## 9. Riesgos

- **P7 oculta un fallo no bloqueante:** hoy imposible (stub), pero en modo `stub` con
  `PIPELINE_STUB_FAIL_AT_STAGE=p7` se ocultaría. Aceptado por D-1; se anota para cuando P7 se
  implemente.
- **Filtro en el mapper compartido:** el pipeline vertical del historial cambia a 6 sin editar
  su componente. Es el efecto buscado; si el responsable prefiere que el historial siga en 7,
  habría que mover el filtro a `ExecutionPage`/lista y duplicar la regla (no recomendado).
- **Quitar la alerta de fallo:** si la banda no cubre el caso sin etapa `failed`, el usuario
  pierde el motivo. El checklist §7.3 lo verifica con un mock; no confiar solo en el fixture
  P4.
- **Alto fijo del modal en pantallas bajas:** 560 px + título + acciones + márgenes debe caber
  a 1366×768; en `xs`, 88dvh con tabs horizontales. Si un texto largo desborda, el scroll es
  interno, nunca de página.
- **Mover la normalización de búsqueda:** `historyQuery.ts` cambia de fuente; el buscador del
  historial debe seguir igual (tildes, prefijo, ranking). Verificación manual §7.10.
- **Carga de la lista:** 100 generaciones con etapas ≈ 670 KB en los fixtures; una sola vez
  por visita, sin polling. Si el volumen crece, hace falta búsqueda/paginación en backend
  (d-03+).
- **Nav de 4 ítems:** el `end` de `/` y el prefijo de `/generation` deben quedar bien; el
  error clásico es que `/generation/*` ilumine «Nueva generación». Probar los 4 estados.
- **MUI Tabs verticales:** accesibilidad y teclado; usar `id`/`aria-controls` y probar Tab,
  flechas y Escape (cierre del `Dialog`).
- **`error_code` nuevo:** campo opcional; no afecta a los consumidores actuales. Verificar que
  `tsc -b` no se queje en `generationMappers.ts`.

## 10. Criterios de cierre

- [x] Objetivos §3 (1-7) verificados; evidencia en §13.
- [x] Grep de `Alert` en `ExecutionPage.tsx` = 0; grep de `p7` en la UI renderizada = 0;
      carril y banda en 6.
- [x] Medición del modal (P1/P2/P6) con números en §13; capturas si el responsable las pide.
- [x] Buscador y filtro de `/generation` probados con los fixtures; nav activo en las 4
      rutas; F5 en lista y detalle.
- [x] Buscador del Historial re-verificado tras mover `textSearch.ts`.
- [x] `npm run lint` y `npm run build` verdes; tabla de chunks en §13.
- [x] Diff acotado a la tabla §6 + cero cambios en el «No tocar» (revisar con `git status` y
      `git diff --stat`).
- [ ] Cabecera a 🟡 y §13 lleno (quien implementa). El responsable revisa visualmente y pasa a
      ✅; nadie cierra su propio issue.
- [x] Verificación de la guía (§7.13): §2 y §5.3 contrastados con el árbol vivo; las
      desviaciones quedan anotadas en §13.

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| P7 en el backend | `ai_service/pipeline/catalog.py:18-26` · `ai_service/pipeline/stages/p7_evaluation.py:1-10` · `ai_service/pipeline/stages/__init__.py:33-34,180-183` · `ai_service/config.py:29-32` |
| P7 en la UI | `StageRail.tsx:24,226-262` · `stageProgress.ts:10-15` · `stageUi.ts:17` · `StageDetailDialog.tsx:242-246` |
| Alertas actuales | `ExecutionPage.tsx:199-235` · `StageRail.tsx:181-196` · `orchestrator.py:107` · `pipeline_runs.py:47-50,163-180` · `repositories/supabase_generations.py:276-300` · `generation-failed-p4.json:193,243` |
| Modal actual | `StageDetailDialog.tsx:116-141,143-257,190-194,196-204,206-230,232-236,238-248` · `types.ts:28-48` · `generationDto.ts:30-42` · `generationMappers.ts:66-91` |
| Datos disponibles | `api/routes/generations.py:25-88` · `services/generations.py:35-70,126-141` · `schemas/generations.py:94-108` · `backend/supabase/schema.sql:64-86,91-99,118-125,130-140,146-152,157-169,174-184,189-202,207-230` |
| `runtime_info` por etapa | `p1_normalize.py:110-121` · `p2_requirements.py:123-134` · `p3_embeddings.py:117-125` · `p4_clustering.py:115-122` · `p5_context.py:118-128` · `p6_generation.py:141-157` |
| Códigos de advertencia | `p1_normalize.py:258,267` · `p2_requirements.py:91,271,278,284,294` · `p4_clustering.py:190-204` · `p5_context.py:240-256` · `p6_generation.py:329-381` |
| Acceso actual | `GenerationPage.tsx:14,58-72,92-99` · `RecentExecutionsCard.tsx:111-118` · `HistoryRoute.tsx:22` · `ExecutionDetailPage.tsx:127-132` · `navigation.tsx:8-27` · `paths.ts:4-10` · `routes.tsx:28-45` · `AppShell.tsx:11-21` |
| Listado | `generationService.ts:67-81` · `historyService.ts:13,18-24` · `useAsyncData.ts:4-5,36-42,103` |
| Búsqueda | `historyQuery.ts:4-5,14-29,39-56` |
| Fixtures | `generation-list.json` (4 items, 26.919 B, 7 etapas cada uno) · `generation-failed-p4.json` · `generation-completed-clustering.json` |

## 12. Pendientes para la serie (d-03+; NO en este issue)

- Unificar `/history/:id` con la vista de pipeline (retirar el pipeline vertical y su
  `ExecutionDetailPage`), que ya era pendiente de d-01 §12. Aquí solo se asume el efecto de
  P7 en esa vista.
- Endpoints de resultados en el backend (`user_stories`, `functional_requirements`, `clusters`,
  `test_cases`) para que el modal pueda mostrar listas completas, no solo agregados.
- Refresco vivo de la lista de generaciones o búsqueda/paginación en servidor si supera las
  100 recientes.
- Eliminar `HIDDEN_STAGE_KEYS` cuando P7 (evaluación de resultados) tenga métricas reales.
- Ajuste visual fino del modal y de la lista (colores, densidad, iconografía) tras la revisión
  del responsable.
- El pendiente de d-01 sobre la jerarquía del detalle fallido queda resuelto por el bloque
  Error de este issue; cerrarlo junto con este issue (d-01-v2).

## 13. Estado de implementación

🟡 Implementado el 2026-12-13 en `issue_d-01`; pendiente de la revisión visual del responsable.
Los 19 archivos de §6 cambiaron y ninguno más del código; «No tocar» intacto.

### 13.1 Verificación de la guía (§7.13)

§2 y las claves de §5.3 se contrastaron con el código del backend (sin commits en `ai_service`
desde `2a4f163`) y con los fixtures. Coinciden, salvo:

- **P3 sí emite una advertencia.** §5.3.3 dice «—», pero `p3_embeddings.py` publica
  `BATCH_RETRIED` (`details.retries`) cuando hubo reintentos. No cambia el diseño: el bloque
  Advertencias pinta cualquier código. **A confirmar por el responsable.**
- **P3/P4 pueden omitirse por otra causa.** Si P2 no extrae RF, `skip_remaining` omite las
  etapas siguientes aunque la agrupación esté activa. «Se ejecutó sin agrupación semántica.» se
  muestra solo si la generación corrió sin ella (P3 y P4); en otro caso, «La etapa se omitió en
  esta ejecución.».
- **Fixture distinto del backend:** `CASES_TRUNCATED.details.units` es `{"U-003": 9}` en el
  fixture y `{"U-003": {received, max_cases}}` en `p6_generation.py`. El modal pinta ambas
  formas; el fixture no se tocó.

### 13.2 Decisiones de implementación

- Las claves de `runtime_info` sin catalogar aparecen en Configuración, bajo «Otros datos».
- Los valores anidados (objetos y tablas) van debajo de su etiqueta, a todo el ancho: en dos
  columnas, los `details` de P6 quedaban ilegibles.
- Una etapa `failed` sin datos dice «La etapa falló antes de publicar resultados.» (§5.3.3 no
  definía ese caso).
- «Reconectando…» también aparece durante la primera carga, entonces sin el tooltip de «último
  estado conocido».
- Al pulsar «Reintentar» tras «Sin conexión» se ve el skeleton hasta que responde el servidor:
  es el comportamiento previo de `useAsyncData` (No tocar).
- La flecha «volver» de `/generation/:id` sigue llevando a `/`: el issue no pide cambiarla.

### 13.3 Lint y build

`npm run lint`: sin errores ni avisos. `npm run build` (`tsc -b && vite build`): verde, 843
módulos.

| Chunk | Antes (kB / gzip) | Después (kB / gzip) |
|---|---|---|
| `index` (inicial) | 25,53 / 9,57 | 26,04 / 9,72 |
| `vendor-react` (inicial) | 312,54 / 98,70 | 312,54 / 98,70 |
| `vendor-mui` (inicial) | 372,73 / 115,61 | 397,08 / 122,95 |
| `generation` (async) | 20,34 / 6,17 | 33,60 / 10,01 |
| `GenerationsRoute` (async) | — | 7,00 / 2,85 |
| `history` (async) | 24,05 / 7,98 | 23,92 / 7,92 |
| `comparison` (async) | 19,77 / 6,46 | 19,77 / 6,46 |

La carga de `/` crece ~7,5 kB gzip (~3 %), casi todo en `vendor-mui`: `Tabs` y `Accordion` entran
en ese chunk compartido por la configuración de `vite.config.ts` (fuera de §6).

### 13.4 Checklist §7

Ejecutado con Chrome automatizado a 1366×768 sobre la build de producción y un mock de solo
lectura con los fixtures (28 generaciones; variantes añadidas en memoria). No se probó contra el
backend local ni se lanzó una generación real.

| # | Resultado |
|---|---|
| 1 P7 fuera | ✅ 6 tiles, «de 6 etapas», 100 %; sin P7 en el DOM; `/history/:id` también en 6 |
| 2 Sin alertas | ✅ grep `Alert` = 0; banda + «Ver detalle» abre en Error |
| 3 Sin etapa fallida | ✅ el motivo aparece en la banda |
| 4 Conexión | ✅ «Reconectando…» → «Sin conexión» con datos conservados; estado vacío en la primera carga; ambos reintentos recuperan |
| 5 Tamaño del modal | ✅ 900×560 en P1–P6 y en todos sus bloques; a 390×800, 704 px (88dvh) |
| 6 Bloques | ✅ P1–P6 revisados; sin `[object Object]` ni JSON fuera del `Accordion` |
| 7 Error | ✅ mensaje y «Código: CLUSTERING_FAILED»; la etapa fallida sin código no se probó |
| 8 Pestaña nueva | ✅ «reserv» → «Reservás…» y luego «Mis reservas»; filtro, paginación, navegación y recarga (filtro probado con «Fallidas») |
| 9 Nav | ✅ 4 ítems; activo correcto en `/`, `/generation`, `/generation/:id`, `/history`, `/history/:id` y `/comparison` |
| 10 Historial | ✅ buscador con tildes y prefijo |
| 11 Red | ✅ `/` no descarga el chunk de la lista; 0 GET en reposo, 1 por «Actualizar»; polling de 2 s en ejecución |
| 12 Build | ✅ §13.3 |
| 13 Guía | ✅ §13.1 |

Teclado: flechas entre bloques y Escape para cerrar, verificados. Sin errores de consola (salvo
los de red provocados).
