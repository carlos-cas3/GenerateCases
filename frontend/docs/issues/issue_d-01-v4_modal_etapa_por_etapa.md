# Issue d-01-v4 — Detalle de etapa: bloques propios por etapa, sección «Parámetros» y JSON aislado

> **Estado:** ✅ cerrado (2026-12-15; revisión de cierre del agente + revisión manual del responsable). Ver §13.
> **Rama:** la documentación vive en `issue_d-01-docs` (provisional, empujada a
> `origin/issue_d-01-docs`; el responsable la fusionará en `issue_d-01`). El commit base
> `6348bff` trae las cabeceras ✅ de d-06…d-09, este issue y d-07-v2; `0d474b4` añade d-12.
> El código de esta rama es idéntico al de `issue_d-01` (`501fbfe`). Implementar sobre
> `issue_d-01-docs` (o una rama que la incluya) con el commit de implementación encima; el
> commit base de documentación ya existe, no se rehace (§7.1).
> **Numeración:** d-01-v4 es la cuarta iteración de la vista de generación (`/generations/:id`
> y su modal de etapa). NO consume d-11 (reservado en `d-10` §12 para la limpieza de
> componentes huérfanos) ni d-12 (vista Documentos, redactado en esta misma rama).
> Comprobado el 2026-12-14 en todas las ramas remotas: no existe d-01-v4. Los pendientes de
> esta iteración van a d-13+ o al número que asigne el responsable.
> **Prioridad:** media · **Depende de:** d-01-v2 (define el modal por bloques y el marco fijo;
> su D-3 se ajusta aquí en lo relativo a bloques) y d-09 (vocabulario, ya cerrado). No depende
> de backend: usa solo `runtime_info`, `warnings`, `llm_runs` y `error_code` que ya viajan en
> `GenerationStage`.
> **Tipo:** presentación (sin backend, sin contrato, sin lógica de datos nueva)
> **Nota de uso:** §2 y el mapa de claves de §5.2 son la recolección hecha al redactar (refs
> verificadas sobre la base `501fbfe`, código idéntico al de esta rama, el 2026-12-14).
> Quien implementa contrasta §2
> y ese mapa con el árbol vivo y con una corrida (fixtures o backend local) antes de tocar;
> si algo no coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema
> de fases (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Reorganizar el contenido del **modal de etapa** (`StageDetailDialog`) para que cada etapa
muestre solo lo que de verdad publica, sin datos repetidos y con un lugar único para cada
valor. La API y el contrato no cambian; todo sale de las claves que ya existen en
`runtime_info`, `warnings`, `llm_runs` y `error_code`.

1. **Marco fijo (se ratifica):** el diálogo mide lo mismo (900×560 en `sm+`, 88dvh en `xs`)
   en todas las etapas y en todos los bloques; si un bloque no cabe (p. ej. el JSON), hace
   scroll solo el panel interior. No cambia el tamaño según la sección.
2. **Resumen depurado:** se mantiene la rejilla de siempre (`MetricGrid`: dos pares
   etiqueta/valor por fila, separados); se quita «Posición» (el título ya numera la etapa:
   «1. …») y se deja **Estado y Duración** en la primera fila, **Inicio y Fin** en la
   segunda. La descripción de la etapa ya no se repite dentro de Resumen (está en la
   cabecera) y no hay bloque «Datos clave».
3. **Sección nueva «Parámetros»** en todas las etapas (P1…P6): los valores legibles con los
   que corrió la etapa que hoy están arriba del JSON en Configuración, más los
   hiperparámetros de P4 (que hoy viven dentro de Modelo). Regla única: **Modelo** = qué
   modelo o algoritmo es (+ llamadas en P2/P6); **Parámetros** = con qué valores corrió;
   **Resultados** = qué produjo; **Configuración** = solo el JSON de `runtime_info`.
4. **Modelo** (P2, P3, P4 y P6) conserva lo que ya muestra, con dos ajustes: en P2/P6 la
   tabla de llamadas pasa a un desplegable «Ver detalle por lote / por unidad» sin columnas
   repetidas (Proveedor/Modelo/Prompt ya están en el bloque; filas «Lote 1…N» en P2); en P4
   Modelo queda en Algoritmo y Métrica, sus hiperparámetros pasan a Parámetros y no se
   repite `embedding_model` (es el de P3).
5. **Configuración = solo el JSON** de `runtime_info` (sin la lista de campos encima ni
   «Otros datos» aparte).
6. **Resultados:** sin cambios en métricas y distribuciones, salvo dos remates: en P4
   «Tamaño por clúster» se muestra solo con números (sin barra); en P2 la clasificación de
   las HU añade un desplegable «¿Qué significa cada categoría?» con las definiciones de
   `candidata_funcional`, `requiere_aclaracion` y `no_aplicable`.
7. **Advertencias (n)** y **Error** (solo si la etapa falló) se quedan como están hoy.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre la base `501fbfe` (código idéntico en `issue_d-01` y `issue_d-01-docs`) el 2026-12-14.

### 2.1 Estructura actual del modal

- `StageDetailDialog.tsx:689-721`: `Dialog` `maxWidth="md"` (900 px), `scroll="paper"` y
  `slotProps.paper.sx` con `height: { xs: "88dvh", sm: 560 }` (`:705`); el panel interior
  tiene `overflowY: "auto"` (`:663-679`). El marco fijo ya es decisión de d-01-v2 (D-3) y
  este issue lo conserva.
- Bloques de hoy (`utils/stageDetail.ts:282-292`): Resumen, Resultados, Advertencias (n),
  Error (solo `failed`), Modelo (si el spec tiene `model`: P2, P3, P4 y P6) y Configuración.
  El orden y la navegación por `Tabs` están en `StageDetailDialog.tsx:637-662`.
- Cabecera del diálogo: «{posición}. {título}» + chip de estado + descripción de la etapa
  (`StageDetailDialog.tsx:613-625`). La descripción sale de `stageUi.ts:10-18`.

### 2.2 Lo que se ve hoy en Resumen

- `SummaryBlock` (`StageDetailDialog.tsx:274-302`) pinta la descripción (`:286-290`, la
  misma que ya está en la cabecera) y un `MetricGrid` con Estado, Posición («Etapa N de 6»,
  `:294`), Inicio, Fin y Duración (`:295-297`).
- `MetricGrid` (`:227-270`) usa `gridTemplateColumns: { xs: "minmax(0,1fr)", sm:
  "repeat(2, minmax(0,1fr))" }` (`:234`): dos pares por fila (4 columnas visuales), con
  separador inferior por par. La propuesta conserva esa rejilla; solo cambia el contenido
  (Estado + Duración / Inicio + Fin) y desaparece Posición y la descripción duplicada.

### 2.3 Qué publica cada etapa y dónde se muestra hoy

Las claves salen de los productores del backend (no se inventan):

| Etapa | `runtime_info` (n) | Productor | Hoy en el modal |
|---|---|---|---|
| P1 | 12 | `stages/p1_normalize.py:110-124` | Resultados: 6 métricas + 3 distribuciones; Configuración: reglas, idioma, máx. caracteres |
| P2 | 10 + `llm_runs` | `stages/p2_requirements.py:134-149` | Resultados: 4 métricas + clasificación; Modelo: proveedor/modelo/prompt + totales + tabla de 4 lotes; Configuración: HU por lote, reintentos |
| P3 | 6 | `stages/p3_embeddings.py:120-127` | Resultados: 3 métricas; Modelo: `embedding_model`; Configuración: tamaño de lote, reintentos |
| P4 | 5 | `stages/p4_clustering.py:116-122` | Resultados: 3 métricas + tabla con barras de `cluster_sizes`; Modelo: `algorithm_info` (algoritmo, métrica, **parámetros**, `embedding_model`); Configuración: vacía |
| P5 | 7 (6 si no es `by_cluster`) | `stages/p5_context.py:118-128` | Resultados: 3 métricas + unidades sobre el límite; Configuración: estrategia, versión de instrucciones, máx. tokens |
| P6 | 14 + `llm_runs` | `stages/p6_generation.py:149-170` | Resultados: 6 métricas; Modelo: proveedor/modelo/prompt + totales + tabla de 5 unidades; Configuración: estrategia, reintentos, umbral, multiplicador, tope |

- **Repetición de la descripción:** `StageDetailDialog.tsx:620-624` (cabecera) y
  `:286-290` (inicio de Resumen).
- **Posición redundante:** `:294` frente al título «{posición}. {título}» de `:616`.
- **Modelo de P2/P6:** `ModelBlock` (`:475-518`) pinta identidad + totales + tabla
  `LlmRunsTable` (`:438-473`) con columnas Unidad, **Proveedor, Modelo, Prompt**, Tokens
  entrada, Tokens salida, Intentos y Latencia (`:442-466`); Proveedor/Modelo/Prompt se
  repiten en cada fila y en P2 la columna «Unidad» sale «—» porque `unit_id` llega `null`
  (`features/generation/services/generationMappers.ts:58-67`). En P2 los `llm_runs` son por
  lote (4) y en P6 por unidad (5).
- **P4:** `stageDetail.ts:147-163` declara `cluster_sizes` como `kind: "bars"` (`:152-159`)
  y `StageDetailDialog.tsx:336-371` lo pinta con tabla + `LinearProgress` decorativo. El
  mismo `stageDetail.ts:161` mete `algorithm_info` completo en Modelo, incluidos
  `algorithm_info.params` (`min_cluster_size`, `min_samples`) y `embedding_model` (idéntico
  al de P3). `p4_clustering.py:93-95` arma `algorithm_info` con
  `name, metric, params, embedding_model`; `params` es el diccionario de hiperparámetros.
- **Configuración:** `ConfigBlock` (`StageDetailDialog.tsx:520-563`) pinta los campos
  conocidos (`stageConfig`, `stageDetail.ts:371-388`), una sección «Otros datos» para
  claves no catalogadas y un `Accordion` «Ver JSON de runtime_info» (`:537-560`). Con el
  nuevo reparto, el contenido legible se va a Modelo/Parámetros y **en Configuración queda
  solo el JSON**.
- **P2 clasificación:** `stageResults` (`stageDetail.ts:117-137` y `:295-353`) ya pinta
  `classification_counts` con etiquetas humanas; no hay explicación de qué significa cada
  categoría. Las definiciones están en el prompt de P2
  (`backend/ai_service/pipeline/prompts/texts/p2_requirements.md:16-22`): candidata
  funcional, requiere aclaración y no aplicable.
- **Claves no catalogadas:** hoy van a «Otros datos» en Configuración
  (`stageDetail.ts:384-387`). Con Configuración solo-JSON, siguen visibles en el JSON; no
  hacen falta en los bloques legibles.
- **Muestras reales para probar:** `features/generation/__fixtures__/` trae generaciones
  completadas (con y sin clustering), fallida en P4, en cola y en ejecución; el modal se
  abre desde la banda de etapas de `ExecutionPage` («Ver detalle de la etapa N»).

## 3. Objetivos medibles

1. El diálogo mide 900×560 px en `sm+` y 88dvh en `xs` en **todas** las etapas P1–P6 y en
   todos sus bloques (incluido el JSON); si el contenido no cabe, el scroll es solo del
   panel interior y la altura exterior no cambia (medir en cada bloque).
2. Resumen muestra 4 pares en la rejilla (`MetricGrid`) con este orden: Estado, Duración,
   Inicio, Fin; sin «Posición», sin descripción repetida y sin «Datos clave».
3. «Parámetros» existe en las 6 etapas y muestra exactamente el contenido de §5.3 (P4:
   `min_cluster_size` y `min_samples`); en P4 el bloque Modelo ya no contiene ningún campo
   llamado «Parámetros» ni `embedding_model`.
4. Modelo: P2/P6 = identidad (Proveedor, Modelo, Versión del prompt) + totales de
   llamadas + desplegable con una fila por lote/unidad y columnas Lote/Unidad, Tokens
   entrada, Tokens salida, Intentos, Latencia (sin columnas Proveedor/Modelo/Prompt); en P2
   las filas se rotulan «Lote 1…N». P3 = `embedding_model` como hoy. P4 = Algoritmo y
   Métrica.
5. Configuración contiene únicamente el JSON de `runtime_info` (sin campos encima ni
   «Otros datos»); con `runtime_info` nulo muestra el texto de vacío de siempre.
6. Resultados: P4 «Tamaño por clúster» se muestra solo con números (clúster y RF, sin
   barra ni `LinearProgress`); P2 muestra el desplegable «¿Qué significa cada categoría?»
   con las tres definiciones.
7. Todas las claves de `runtime_info` de P1–P6 quedan en un único bloque legible según el
   mapa de §5.2 (ninguna clave legible fuera del JSON queda sin lugar ni repetida); no
   aparecen «undefined», «NaN», «[object Object]» ni JSON crudo fuera de Configuración.
8. `npm run lint` y `npm run build` verdes.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/components/StageDetailDialog.tsx` (Resumen, bloques,
  Modelo/Parámetros/Configuración, Resultados de P4 y P2).
- `frontend/src/features/generation/utils/stageDetail.ts` (catálogo de bloques, specs y
  funciones puras del contenido).
- Este issue (`frontend/docs/issues/issue_d-01-v4_modal_etapa_por_etapa.md`).

**Fuera**

- Backend, contrato (`openapi.yaml`), endpoints, `GenerationStage` y fixtures.
- `ExecutionPage` en todo lo que no sea pasar las props ya existentes al modal; el botón
  «Ver detalle» y la apertura en Error/otro bloque no cambian de comportamiento.
- Cualquier otra vista (Historial, Resultados, ficha de trazabilidad, portada). El modal de
  descarga es de d-07-v2 (issue hermano).
- El texto de la descripción de cada etapa (`stageUi.ts`) y las etiquetas de estado.

## 5. Diseño

### 5.1 Marco y orden de bloques

- Se ratifica el marco fijo de d-01-v2: `Dialog` `maxWidth="md"`, `height: { xs: "88dvh",
  sm: 560 }`, `display: "flex"`, `flexDirection: "column"`, header y acciones
  `flexShrink: 0`, `DialogContent` con `flex: 1; minHeight: 0`, panel con `overflowY:
  "auto"`. Si alguna sección crece, scrollea el panel, nunca el diálogo.
- Orden de bloques (los que no aplican no se montan; los que existen sin datos conservan el
  texto de vacío de `emptyStageText`):
  1. Resumen (todas)
  2. Resultados (todas)
  3. Advertencias (n) (todas)
  4. Error (solo si `status === "failed"`)
  5. Modelo (P2, P3, P4, P6)
  6. Parámetros (todas: P1…P6)
  7. Configuración (todas)
- Etiquetas de los bloques: «Resumen», «Resultados», «Advertencias (n)», «Error», «Modelo»,
  «Parámetros», «Configuración». Se mantiene el nombre «Modelo» para P2/P3/P4/P6 (aunque en
  P4 sea el algoritmo) para no variar la navegación entre etapas.

### 5.2 Mapa de claves `runtime_info` → bloque (recolección; verificar en vivo)

| Etapa | Modelo | Parámetros | Resultados |
|---|---|---|---|
| P1 | — | `rules_version`, `language`, `max_story_chars` | `blocks_found`, `stories_identified`, `stories_unresolved`, `valid_count`, `warning_count`, `invalid_count`, `benefit_strength_counts`, `benefit_marker_counts`, `discarded_marker_counts` |
| P2 | `provider`, `model`, `prompt_version` (+ `llm_runs`) | `max_stories_per_call`, `max_retries` | `stories_processed`, `requirements_count`, `batches`, `retries_used`, `classification_counts` |
| P3 | `embedding_model` | `batch_size`, `max_retries` | `requirements_count`, `batches`, `retries_used` |
| P4 | `algorithm_info.name`, `algorithm_info.metric` | `algorithm_info.params` (`min_cluster_size`, `min_samples`) | `requirements_count`, `clusters`, `unassigned`, `cluster_sizes` |
| P5 | — | `strategy`, `instructions_version`, `max_tokens_per_unit` | `units`, `requirements_covered`, `unassigned_requirements`, `units_exceeding_limit` |
| P6 | `provider`, `model`, `prompt_version` (+ `llm_runs`) | `strategy`, `max_retries`, `failure_threshold`, `max_cases_multiplier`, `max_cases_absolute` | `units`, `units_succeeded`, `units_failed`, `test_cases_count`, `retries_used`, `uncovered_requirements` |

- `algorithm_info.embedding_model` (P4) no se muestra en ningún bloque legible: es el mismo
  objeto que `embedding_model` de P3 y ya se ve en Modelo de P3; queda en el JSON de P4.
- Claves futuras no catalogadas: no se pintan en bloques legibles; siguen en el JSON.
- `unassigned_requirements` de P5 solo existe con estrategia `by_cluster`; si falta, no se
  pinta esa fila (nada de «—» inventado).

### 5.3 Contenido por bloque

**Resumen** (`SummaryBlock`)

- Quitar la descripción del cuerpo (sigue en la cabecera) y quitar «Posición».
- `MetricGrid` con este orden exacto: `Estado` (StatusChip), `Duración`
  (`durationLabel ?? "—"`), `Inicio`, `Fin` (fechas con `formatDateTime`). Sin más filas.
- `SummaryBlock` deja de recibir `position`/`total`; el título del diálogo sigue usando la
  posición.

**Resultados** (`ResultsBlock` / `stageResults`)

- Se mantienen las métricas y distribuciones actuales de P1, P2, P3, P5 y P6 tal cual
  (etiquetas de `stageDetail.ts:93-200`).
- P2: debajo de «Clasificación de las HU», un desplegable cerrado por defecto («¿Qué
  significa cada categoría?») con estas definiciones (texto del prompt de P2; es ayuda
  estática del frontend, no viene de la API):
  - **Candidata funcional:** la HU describe una funcionalidad del sistema y produce uno o
    más RF.
  - **Requiere aclaración:** la HU es funcional pero ambigua o incompleta; se listan las
    aclaraciones y solo se extraen RF si hay información suficiente y explícita.
  - **No aplicable:** la HU no es un requisito funcional (requisito no funcional,
    restricción del sistema, fuera de alcance o no es una historia de usuario); no genera
    RF.
- P4: «Tamaño por clúster» sin barras: tabla o lista numérica «Clúster | RF» (p. ej. tabla
  simple con dos columnas, sin `LinearProgress` ni columna decorativa). El dato
  `cluster_sizes` no cambia; si está vacío se conserva «No se formó ningún clúster.».
  Retirar el `kind: "bars"` de `cluster_sizes` y el render de barras si queda sin uso
  (limpiar imports/estilos muertos; `npm run lint` debe quedar verde).

**Advertencias (n) y Error**

- Sin cambios: lista con icono, mensaje, código y `details`; vacío = «Sin advertencias.».
  Error = `errorMessage` + `Código: {errorCode}`; solo existe el bloque si la etapa falló.

**Modelo** (`ModelBlock`)

- P2/P6: arriba la identidad en lista etiqueta/valor (`Proveedor`, `Modelo`, `Versión del
  prompt`); debajo «Llamadas al modelo» con los totales actuales (`Llamadas`, `Intentos`,
  `Tokens de entrada`, `Tokens de salida`, `Latencia media`) y, dentro de un desplegable
  cerrado por defecto («Ver detalle por lote» en P2 / «Ver detalle por unidad» en P6), la
  tabla de llamadas con columnas: Lote/Unidad, Tokens entrada, Tokens salida, Intentos,
  Latencia. En P2, si `unitId` está vacío, la primera columna muestra «Lote 1…N» en el
  orden de `llm_runs`; en P6 usa `unitId` (o «Unidad N» si falta).
- P3: igual que hoy (grupo «Modelo de embeddings» con proveedor, modelo, versión,
  dimensión, normalizado y plantilla de entrada; los `undefined`/nulos como «—»).
- P4: grupo «Algoritmo de agrupación» con **Algoritmo** (`algorithm_info.name`) y
  **Métrica** (`algorithm_info.metric`). Sin campo «Parámetros» (van a la pestaña
  Parámetros) y sin `embedding_model`. Puede añadirse una nota corta en texto secundario:
  «Los hiperparámetros están en Parámetros; el modelo de embeddings es el mismo de P3 y
  no se repite aquí.».

**Parámetros** (nuevo; función pura p. ej. `stageParameters(stage)` en `stageDetail.ts`)

- Lista etiqueta/valor con `fieldList`/equivalente actual, sin claves crudas salvo que no
  haya etiqueta. Contenido exacto por etapa:

| Etapa | Campos (etiqueta visible ← clave) |
|---|---|
| P1 | Versión de reglas ← `rules_version` · Idioma ← `language` · Máx. caracteres por HU ← `max_story_chars` |
| P2 | HU por lote ← `max_stories_per_call` · Reintentos máximos ← `max_retries` |
| P3 | Tamaño de lote ← `batch_size` · Reintentos máximos ← `max_retries` |
| P4 | Tamaño mínimo de clúster ← `algorithm_info.params.min_cluster_size` · Mínimo de muestras ← `algorithm_info.params.min_samples` (cualquier otra clave de `params` se muestra con su nombre crudo) |
| P5 | Estrategia ← `strategy` (values: `by_cluster` = «Por clúster», `by_user_story` = «Por historia de usuario») · Versión de instrucciones ← `instructions_version` · Máx. tokens por unidad ← `max_tokens_per_unit` |
| P6 | Estrategia ← `strategy` · Reintentos máximos ← `max_retries` · Umbral de fallo ← `failure_threshold` · Multiplicador de casos ← `max_cases_multiplier` · Tope absoluto de casos ← `max_cases_absolute` |

- Números con `formatNumber` (separador de miles es-PE), igual que hoy; booleanos «Sí/No».
- `strategy` usa el mapa de valores existente (`VALUE_LABELS` en `stageDetail.ts:234-236`).
- Si falta `runtime_info` o la etapa está pendiente/omitida/fallida sin datos: texto de
  vacío de `emptyStageText`.

**Configuración** (`ConfigBlock`)

- Único contenido: el JSON de `stage.runtimeInfo` con sangría de 2, en monoespaciado y con
  ajuste de línea (`whiteSpace: pre-wrap`, `overflowWrap: anywhere`), dentro del panel que
  ya scrollea. Sin lista de campos conocidos, sin «Otros datos» y sin acordeón de por medio
  (visible directamente al abrir el bloque; alternativa en §8 O-1).
- Si no hay `runtimeInfo`: texto de vacío de siempre.

### 5.4 Decisiones cerradas (responsable, 2026-12-14)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Marco fijo de 900×560 (`sm+`) / 88dvh (`xs`) en todas las etapas y bloques; scroll interno solo del panel. | Cerrada (ratifica D-3 de d-01-v2) |
| D-2 | Resumen con la rejilla de siempre (dos pares por fila): Estado + Duración en la primera fila, Inicio + Fin en la segunda; sin «Posición», sin descripción repetida y sin «Datos clave». | Cerrada (responsable) |
| D-3 | Sección nueva «Parámetros» en todas las etapas con los valores legibles de §5.3; cada clave vive en un solo bloque legible. | Cerrada (responsable) |
| D-4 | Modelo = identidad del modelo/algoritmo (+ llamadas en P2/P6). En P2/P6 el detalle de llamadas va en desplegable sin columnas repetidas; en P4 Modelo queda en Algoritmo y Métrica, los hiperparámetros pasan a Parámetros y no se repite `embedding_model`. | Cerrada (responsable) |
| D-5 | Configuración = solo el JSON de `runtime_info`; nada de campos encima ni «Otros datos». | Cerrada (responsable) |
| D-6 | P4 «Tamaño por clúster» solo en números, sin gráfico de barras. | Cerrada (responsable) |
| D-7 | P2 Resultados añade el desplegable «¿Qué significa cada categoría?» con las definiciones de las tres clasificaciones. | Cerrada (responsable) |
| D-8 | Advertencias y Error no cambian; no se añaden bloques nuevos fuera de Parámetros. | Cerrada (responsable) |
| D-9 | El estilo visual fino (tipografía, colores, iconos, posición exacta de detalles) queda a criterio del implementador; el contenido y los rótulos de este issue son el mínimo obligatorio. | Cerrada (responsable) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/StageDetailDialog.tsx` | Resumen sin descripción/Posición y con 4 pares; bloques y render de Parámetros; ModelBlock P4 y tabla de llamadas plegada; ConfigBlock solo JSON; Resultados P4 sin barras y P2 con desplegable de definiciones; limpiar imports/estilos muertos |
| 2 | `frontend/src/features/generation/utils/stageDetail.ts` | Specs y funciones puras: parámetros por etapa (incluido P4 desde `algorithm_info.params`), P4 sin `embedding_model` en Modelo y sin `bars` en `cluster_sizes`, tipos asociados; mantener el resto de resultados |
| 3 | `frontend/docs/issues/issue_d-01-v4_modal_etapa_por_etapa.md` | Este issue: cabecera a 🟡 y §13 al implementar |

**No se toca**

- `backend/**`, `backend/docs/**`, `.env`, fixtures de `frontend/src/features/generation/__fixtures__/`.
- `ExecutionPage.tsx` (salvo nada: ya pasa `position`, `total`, `stage` y `initialTab` al
  modal), `stageUi.ts`, `stageRuntimeInfo.ts`, `stageProgress.ts`, `stageVisibility.ts`.
- `GenerationDownloadDialog.tsx`, `generationExport.ts` (son de d-07-v2), `history/**`,
  `app/**`, `shared/**`.
- Los issues d-01…d-09 (no se reabren; d-01-v2 sigue su curso y este issue es iteración
  posterior).

## 7. Pruebas

No hay runner en el frontend: evidencia = build + lint + checklist manual.

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual (fixtures `generation-completed-clustering.json` y
`generation-failed-p4.json`, o backend local):

1. **Tamaño fijo:** abrir cada etapa P1–P6 y recorrer todos sus bloques a 1366×768 y a
   390×800; el diálogo mide 900×560 (o 88dvh en móvil) en todos; solo scrollea el panel
   (comprobarlo en el JSON de P6/P1 y en Advertencias con detalles largos).
2. **Resumen:** dos pares por fila; primera fila Estado | Duración, segunda Inicio | Fin;
   sin «Posición», sin descripción debajo de la cabecera, sin «Datos clave».
3. **P1:** pestañas Resumen, Resultados, Advertencias (2), Parámetros, Configuración;
   Parámetros = v4, es, 5,000; Resultados con los 6 conteos y las 3 distribuciones; sin
   pestaña Modelo.
4. **P2:** Modelo = proveedor/modelo/prompt + totales + «Ver detalle por lote» con 4 filas
   (Lote 1…4, tokens, intentos, latencia) y sin columnas Proveedor/Modelo/Prompt;
   Parámetros = HU por lote 8, Reintentos máximos 1; Resultados con el desplegable de las
   tres categorías.
5. **P3:** Modelo = Modelo de embeddings (con versión «—» si es nula); Parámetros = lote 16,
   reintentos 2.
6. **P4:** Modelo = Algoritmo hdbscan + Métrica euclidean (sin campo Parámetros ni
   embedding_model); Parámetros = Tamaño mínimo de clúster 2, Mínimo de muestras 1;
   Resultados = «Tamaño por clúster» numérico, sin barras (0 `LinearProgress` en el bloque).
7. **P5:** pestañas sin Modelo; Parámetros = Por clúster, v1, 8,000; Resultados = 5
   unidades, 38 cubiertos, 3 sin clúster, chips vacíos con su texto.
8. **P6:** Modelo = proveedor/modelo/prompt + totales + «Ver detalle por unidad» con 5
   filas U-001…U-005; Parámetros = 5 campos (§5.3); Configuración = JSON.
9. **Configuración (todas):** solo JSON de `runtime_info`; sin campos encima ni «Otros
   datos»; en P1 y P4 también.
10. **Estados no completados:** con `generation-failed-p4.json` la etapa P4 muestra Error
    (mensaje + Código: CLUSTERING_FAILED) y las demás conservan sus bloques; en cola
    (`generation-queued.json`) los bloques muestran el texto de vacío; sin agrupación
    (`generation-completed-no-clustering.json`) P3/P4 omitidas con «Se ejecutó sin
    agrupación semántica.». En ningún bloque aparecen «undefined», «NaN», «[object
    Object]» ni JSON fuera de Configuración.
11. **Regresión:** «Ver detalle» desde la banda sigue abriendo el bloque correcto (Error si
    falló), teclado (flechas entre tabs, Escape), polling en ejecución, y las demás vistas
    de la app sin cambios.
12. **Build:** `npm run lint` y `npm run build` verdes; anotar en §13 módulos y chunks
    reales (el modal vive en `generation-*.js`).

### 7.1 Orden de trabajo y de commits

1. **Documentación ya commiteada en esta rama:** `6348bff` (cabeceras ✅ de d-06…d-09,
   este issue y d-07-v2) y `0d474b4` (d-12, de otra pasada). No crear otro commit base ni
   tocar esos .md, salvo este issue al pasar a 🟡 y llenar §13.
2. **Implementación d-01-v4 en commit propio** (o sub-commits que compilen), encima de
   `0d474b4`. `git show --stat` debe poder compararse contra §6/«No se toca».
3. **d-07-v2 va en commit aparte** (toca `GenerationDownloadDialog.tsx` y
   `generationExport.ts`; no se solapa con este issue). El orden entre ambos es indiferente,
   pero no se mezclan.

## 8. Decisiones abiertas

- **O-1 — Cómo mostrar el JSON en Configuración.** Recomendado: visible directamente en el
  panel (es el único contenido del bloque y un acordeón cerrado deja la pestaña vacía a la
  vista); alternativa: conservar el `Accordion` «Ver JSON de runtime_info». Anotar en §13.
- **O-2 — Etiquetas de hiperparámetros de P4.** Recomendado: «Tamaño mínimo de clúster» y
  «Mínimo de muestras» (claves crudas solo en el JSON); alternativa: mostrar la clave cruda
  `min_cluster_size`/`min_samples`. No bloqueante.
- **O-3 — Desplegables de detalle plegados por defecto.** Recomendado: cerrados (el
  resumen de totales ya está visible); el usuario los abre cuando quiere el detalle por
  lote/unidad o las definiciones de P2.
- **O-4 — Claves futuras no catalogadas.** Recomendado: no pintarlas en bloques legibles
  (siguen en el JSON); alternativa: añadirlas a Parámetros bajo «Otros datos».

## 9. Riesgos

- **Perder el modelo de embeddings en P4:** se omite en Modelo de P4 porque es idéntico al
  de P3; si en una corrida futura P4 y P3 difirieran, habría que revisarlo. Mitigación: la
  nota de P4 remite a P3 y el JSON de P4 lo conserva completo.
- **Doble mantenimiento del catálogo:** `stageDetail.ts` ya es la única fuente de
  etiquetas; añadir `stageParameters`/specs ahí y no repartir etiquetas por el diálogo
  (como indica la cabecera del archivo, `stageDetail.ts:1-5`).
- **Cambiar el marco al tocar bloques:** el tamaño fijo depende de las clases del `Dialog`
  y del panel (`StageDetailDialog.tsx:626-679`, `:693-710`); verificarlo tras añadir
  Parámetros y el JSON sin acordeón.
- **Claves que faltan en corridas antiguas:** usar la presencia (`clave in info`) y los
  valores `undefined`/`null` con los textos de vacío ya existentes; no inventar ceros.
- **Rail de pruebas:** no hay runner; el checklist manual y el build son la única evidencia.
- **Confusión con d-01-v2:** su D-3 decía que los bloques sin datos siguen existiendo; este
  issue añade «Parámetros» en todas y mueve contenido de P4; no se reabre d-01-v2, se cita
  aquí la iteración.

## 10. Criterios de cierre

- [ ] Objetivos §3 (1-8) verificados; evidencia en §13.
- [ ] `npm run lint` y `npm run build` verdes; salida real y chunks en §13.
- [ ] Diff acotado a §6; «No se toca» intacto (`git show --stat`).
- [ ] Checklist §7 corrido (1366×768 y 390×800; P1–P6 y estados no completados).
- [ ] Cabecera a 🟡 y §13 lleno (quien implementa), con el commit/rama entregado para
      revisión (si trabaja en otra máquina, commit y push antes de devolver).
- [ ] Revisión visual del responsable; solo él pasa a ✅ (nadie cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Modal y marco fijo | `features/generation/components/StageDetailDialog.tsx:689-721` (`:705` altura) · `:613-625` cabecera · `:637-679` tabs y panel |
| Resumen y rejilla | `StageDetailDialog.tsx:227-270` (`:234` 2 pares/fila) · `:274-302` (`:286-290` descripción, `:294` Posición, `:297` Duración) |
| Bloques actuales | `features/generation/utils/stageDetail.ts:282-292` · `StageDetailDialog.tsx:385-389,391-418,420-436,475-518,520-563` |
| Resultados por etapa | `stageDetail.ts:93-200` · `:295-353` (P4 `bars` en `:147-163` y `:326-339`) |
| Modelo/llamadas | `StageDetailDialog.tsx:438-473` (tabla y columnas) · `:475-518` · `stageDetail.ts:356-368` |
| Configuración actual | `StageDetailDialog.tsx:520-563` · `stageDetail.ts:371-388` |
| Productores backend | `p1_normalize.py:110-124` · `p2_requirements.py:134-149` · `p3_embeddings.py:120-127` · `p4_clustering.py:93-95,116-122` · `p5_context.py:118-128` · `p6_generation.py:149-170` |
| Definiciones P2 | `pipeline/prompts/texts/p2_requirements.md:16-22` |
| Vacíos y etiquetas | `stageDetail.ts:234-236,413-428` · `stageUi.ts:10-18` |
| Fixtures de prueba | `features/generation/__fixtures__/generation-completed-clustering.json`, `generation-failed-p4.json`, `generation-queued.json`, `generation-completed-no-clustering.json` |
| Sin runner | `frontend/package.json:6-11` |

## 12. Pendientes para la serie (d-13+; NO en este issue)

- P7 «Evaluación de resultados» sigue siendo stub: cuando publique métricas reales habrá que
  retirar el filtro de `stageVisibility.ts` y añadir su bloque de resultados; fuera de este
  issue.
- Listas completas de HU/RF/clústeres/casos y su trazabilidad necesitan endpoint nuevo
  (issue de backend aparte); este issue no los promete.
- Cualquier mejora de estilo fino del modal (iconos, densidad, animaciones) que el
  responsable quiera después va al siguiente número libre que él asigne.

## 13. Estado de implementación

<!-- Lo llena quien implementa: cabecera a 🟡, checklist marcado, evidencia real
(build/lint, checklist §7) y desviaciones. Sin implementar: 🔲 redactado el 2026-12-14. -->

**Estado:** 🟡 implementado el 2026-12-14 sobre `issue_d-01-docs` (encima de `abd6a2b`), en
commit propio `feat(frontend): d-01-v4 …`. Falta la revisión visual del responsable (§10).

### 13.1 Contraste de §2 con el árbol vivo

- Refs de §2 y §11 coinciden con el árbol (`StageDetailDialog.tsx`, `stageDetail.ts`,
  fixtures). El mapa de claves de §5.2 coincide con `generation-completed-clustering.json`.
- **No previsto en §2:** `stageModel` y el tipo de sección `"bars"` de `stageDetail.ts`
  también los usa la ficha de `/results`
  (`features/history/components/TraceabilityResults.tsx:49-70,239-268`, exportados en
  `features/generation/index.ts`). `history/**` está en «No se toca», así que:
  - `stageModel` conserva su salida completa (P4 con `params` y `embedding_model`) para la
    ficha; el modal usa una función nueva, `stageModelDetail`, que aplica el recorte de P4
    (`modelOmit` en el spec). Las dos comparten `modelGroups`.
  - La sección de resultados de `cluster_sizes` mantiene el nombre de tipo `kind: "bars"`
    (la ficha hace `switch` sobre él), pero ya no lleva `ratio` ni se pinta con barras; en
    el catálogo el spec pasa a `kind: "counts"`. Si el responsable prefiere renombrar
    también el tipo público, requiere una línea en `TraceabilityResults.tsx` (fuera de
    este issue).

### 13.2 Qué se hizo (por objetivo §3)

1. **Marco fijo:** sin cambios en `Dialog`/panel (900×560 `sm+`, 88dvh `xs`, scroll solo
   del panel). Los bloques nuevos (Parámetros, JSON sin acordeón) viven dentro del panel.
2. **Resumen:** `MetricGrid` con Estado, Duración, Inicio, Fin; sin descripción ni
   «Posición». `SummaryBlock` ya no recibe `position`/`total`. La prop `total` del diálogo
   se conserva (ExecutionPage no se toca) pero el contenido no la desestructura.
3. **Parámetros:** bloque `parametros` en todas las etapas (después de Modelo, antes de
   Configuración); función pura `stageParameters` con `params` por spec. P4 lee
   `algorithm_info.params` (`paramsPath`) y muestra con su nombre crudo cualquier clave
   extra de `params`. Sin `runtime_info` → `emptyStageText`; con `runtime_info` y sin
   campos → «Esta etapa no publica parámetros.».
4. **Modelo:** P2/P6 identidad + totales + desplegable cerrado «Ver detalle por lote» /
   «Ver detalle por unidad» (`llmRunsDetail`), columnas Lote/Unidad, Tokens entrada,
   Tokens salida, Intentos, Latencia; P2 rotula «Lote 1…N» cuando `unitId` falta, P6 usa
   `unitId` (o «Unidad N»). P3 igual. P4 = Algoritmo y Métrica + nota corta de §5.3.
5. **Configuración:** solo `<pre>` con `JSON.stringify(runtimeInfo, null, 2)`; se
   eliminan `stageConfig`, la lista de campos y «Otros datos».
6. **Resultados:** P4 «Tamaño por clúster» como tabla Clúster | RF sin `LinearProgress`
   (import retirado); P2 añade «¿Qué significa cada categoría?» (cerrado) con las tres
   definiciones, declaradas en el spec de P2 (`help`) para no repartir textos por el diálogo.
7. **Claves:** cada clave de §5.2 en un solo bloque legible (comprobado por script, §13.3);
   `algorithm_info.embedding_model` solo en el JSON de P4.
8. Lint y build verdes (§13.4).

Decisiones abiertas: **O-1** JSON visible directamente (recomendado). **O-2** etiquetas
«Tamaño mínimo de clúster» / «Mínimo de muestras». **O-3** desplegables cerrados por
defecto. **O-4** claves no catalogadas solo en el JSON (en P4, las claves extra de
`algorithm_info.params` sí se muestran con su nombre crudo, como pide §5.3).

### 13.3 Evidencia del contenido (funciones puras sobre los fixtures)

Script ad hoc fuera del repo (Node 22 `--experimental-strip-types` sobre una copia de
`stageDetail.ts`, mapeando el DTO como `generationMappers.ts`):

| Etapa (`completed-clustering`) | Bloques | Parámetros | Modelo / llamadas |
|---|---|---|---|
| P1 | Resumen, Resultados, Advertencias (2), Parámetros, Configuración | v4 · es · 5,000 | — |
| P2 | … Advertencias (2), Modelo, Parámetros, Configuración | 8 · 1 | Proveedor/Modelo/Versión del prompt; «Ver detalle por lote»: Lote 1…4 |
| P3 | … Advertencias (0), Modelo, Parámetros, Configuración | 16 · 2 | Modelo de embeddings (6 campos) |
| P4 | … Advertencias (0), Modelo, Parámetros, Configuración | 2 · 1 | Algoritmo, Métrica (+ nota); tabla Clúster/RF sin barras |
| P5 | … Advertencias (1), Parámetros, Configuración | Por clúster · v1 · 8,000 | — |
| P6 | … Advertencias (1), Modelo, Parámetros, Configuración | Por clúster · 1 · 0 · 3 · 50 | «Ver detalle por unidad»: U-001…U-005 |

- P2 Resultados: clasificación con `help` (3 definiciones).
- `generation-failed-p4.json`: P4 con bloques Resumen, Resultados, Advertencias (0),
  Error, Modelo, Parámetros, Configuración; Parámetros/Modelo/Resultados vacíos → texto de
  vacío. En cola: todos vacíos. Sin agrupación: P3/P4 `skipped` sin parámetros (texto
  «Se ejecutó sin agrupación semántica.»); P5/P6 «Por historia de usuario».
- `stageModel` (ficha `/results`) para P4 sigue devolviendo Algoritmo, Métrica,
  Parámetros, Modelo de embeddings: la ficha no cambia.

### 13.4 Build y lint (salida real, 2026-12-14)

```
> eslint .                      (sin errores ni avisos)
> tsc -b && vite build
✓ 797 modules transformed.
dist/assets/history-1VuwBQgQ.js                20.25 kB │ gzip:   6.85 kB
dist/assets/generation-0PV7b-bh.js             31.41 kB │ gzip:   9.81 kB
dist/assets/vendor-react-BHoNP8NK.js          312.54 kB │ gzip:  98.70 kB
dist/assets/vendor-mui-BvjtOUOh.js            368.39 kB │ gzip: 113.40 kB
✓ built in 782ms
```

### 13.5 Checklist §7

- [x] 2–9 contenido por etapa: verificado sobre las funciones puras con los fixtures (§13.3).
- [x] 10 estados no completados (fallida en P4, en cola, sin agrupación): bloques y vacíos
      correctos en las funciones puras.
- [x] 12 lint + build verdes.
- [ ] 1 tamaño fijo a 1366×768 y 390×800, y 11 regresión (teclado, polling, «Ver detalle»
      abre Error): **no corridos en navegador** en esta sesión; el marco y `ExecutionPage`
      no se tocaron. Quedan para la revisión visual del responsable.

### 13.6 Diff

`git show --stat` del commit de implementación: solo
`frontend/src/features/generation/components/StageDetailDialog.tsx`,
`frontend/src/features/generation/utils/stageDetail.ts` y este issue. «No se toca» intacto
(`history/**`, `ExecutionPage.tsx`, fixtures, backend, d-07-v2).
