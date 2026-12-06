# Fallos silenciosos en la calibración (trampas a vigilar)

> **Estado:** 🟡 guía de apoyo. Complementa a [`guia_calibracion.md`](guia_calibracion.md):
> esa dice **cómo y en qué orden** calibrar; esta lista los modos en que un sondeo o una
> iteración **parecen salir bien pero el resultado no vale** (o fallan sin mensaje de error
> claro). Cada trampa indica síntoma visible, por qué es silenciosa, cómo detectarla y cómo
> corregirla.
> **Documentos fuente:** `ai_service/config.py` (parámetros y validadores),
> `ai_service/pipeline/stages/` (avisos y umbrales), `guia_calibracion.md` (metodología),
> `.env` actual del entorno de desarrollo.

---

## 1. Qué se considera "fallo silencioso"

Un fallo silencioso es aquel que **no aborta la generación** (o aborta con un mensaje que no
apunta a la causa real) y que, si no se inspecciona activamente, contamina la bitácora con
conclusiones falsas. La regla general del pipeline: los estados `completed` **no garantizan
calidad**; la evidencia está en `runtime_info`, los avisos (`warnings`) y los conteos del
`summary` — no en el estado final.

---

## 2. Trampas de entorno y proceso

### T1 — Editar `.env` sin reiniciar el backend

| | |
|---|---|
| **Síntoma** | El sondeo "corre" pero los resultados no cambian (o cambian sin sentido). |
| **Por qué es silencioso** | `get_settings()` usa `lru_cache`: la configuración se carga **una sola vez por proceso**. El backend sigue con los valores del arranque y no falla por nada. |
| **Detección** | Comparar el parámetro sondeado con lo que persistió la etapa en su `runtime_info` (cada etapa registra su configuración efectiva). |
| **Corrección** | Reiniciar el backend tras **cada** edición de `.env` (paso 2 de la guía). Nunca confiar en que el valor nuevo "ya aplica". |

### T2 — Dejar `PIPELINE_STAGES=stub` activo

| | |
|---|---|
| **Síntoma** | Todas las etapas pasan instantáneamente con resultados "perfectos". |
| **Por qué es silencioso** | El modo stub simula P1–P7 sin LLM ni datos reales: no hay error, y el `summary` parcial existe. Una fila de bitácora grabada así es irrecuperable. |
| **Detección** | Duración ~`pipeline_stub_delay_seconds` por etapa (con `0`, ni eso); ausencia total de `llm_runs` y de contenido real en los RF. |
| **Corrección** | Arrancar los sondeos con `PIPELINE_STAGES=real` (paso 2 de la guía) y verificar que `runtime_info` del LLM trae `provider`/`model` reales. |

### T3 — Olvidar `PIPELINE_STOP_AFTER_STAGE` activo (o al revés)

| | |
|---|---|
| **Síntoma (ida)** | Corrida "completa" con `test_cases_count=0`: parece fallo de P6 cuando solo estaba detenida tras `pN`. |
| **Síntoma (vuelta)** | Sondeo caro: se quiere `stop_after=p2` y quedó vacío → se paga también P4–P6. |
| **Por qué es silencioso** | Las etapas tras el tope quedan `skipped` y la generación `completed` — es diseño correcto del pipeline, no un error visible. |
| **Detección** | Revisar el estado de **todas** las etapas de la corrida antes de interpretar el `summary`. `skipped` masivo tras `pN` = tope activo. |
| **Corrección** | Dejar `PIPELINE_STOP_AFTER_STAGE=` vacío para iteraciones completas (§6 de la guía); ponerlo explícito para sondeos. |

### T4 — Sondear P4 con `semantic_clustering_enabled=false`

| | |
|---|---|
| **Síntoma** | `stop_after=p4` pero P3 y P4 quedan `skipped`; no hay clusters que inspeccionar. |
| **Por qué es silencioso** | La guía (§4, paso 4) sugiere `by_user_story` para los sondeos de P1–P5, pero P3 y P4 se **omiten por completo** cuando el clustering está deshabilitado (solo P5–P6 ignoran la estrategia). Los parámetros `P4_*` ni se ejecutan. |
| **Detección** | Estado `skipped` de P3/P4 en la corrida; `clusters_count` ausente. |
| **Corrección** | Sondeos de P3/P4 exigen `semantic_clustering_enabled=true`. La estrategia solo "no importa" para P1, P2 y P5. |

### T5 — Calibrar contra el proyecto Supabase real

| | |
|---|---|
| **Síntoma** | Generaciones de prueba mezcladas con datos reales; conteos del `summary` contaminados. |
| **Por qué es silencioso** | El pipeline funciona idéntico contra cualquiera de los dos proyectos; nada falla. |
| **Detección** | Revisar a qué `SUPABASE_URL` apunta el `.env` antes de empezar la tanda. |
| **Corrección** | Usar el proyecto de pruebas recomendado por la guía (§3, decisión 1); si ya ocurrió, limpiar con `delete_generation_if_final`. |

---

## 3. Trampas del LLM (P2 y P6)

### T6 — `LLM_NUM_CTX` insuficiente → JSON truncado

| | |
|---|---|
| **Síntoma** | `LLM_INVALID_OUTPUT` repetido; lotes de P2 o unidades de P6 que agotan reintentos. |
| **Por qué es silencioso** | El error dice "salida inválida", no "prompt demasiado largo". Sin `LLM_NUM_CTX` explícito, Ollama usa 4096 **aunque el modelo admita más**: el recorte es interno. |
| **Detección** | El raw logueado (hasta `RAW_LOG_LIMIT`=2000 chars) termina abruptamente a mitad de JSON. Más probable al subir `P2_MAX_STORIES_PER_CALL`. |
| **Corrección** | `LLM_NUM_CTX=16384` (o el máximo del modelo); revisar antes de subir el tamaño de lote. La guía ya lo señala como "causa más frecuente". |

### T7 — `LLM_THINK=true` devora el contexto

| | |
|---|---|
| **Síntoma** | Truncados intermitentes aunque el prompt parezca pequeño. |
| **Por qué es silencioso** | El razonamiento interno consume ventana antes de emitir el JSON; el tamaño del prompt visible no lo refleja. |
| **Detección** | Comparar corridas con `think` on/off; inspeccionar latencias anormalmente largas. |
| **Corrección** | Mantener `LLM_THINK=false` para P2/P6 (contrato JSON estricto). |

### T8 — `LLM_TIMEOUT_SECONDS` bajo con modelo local

| | |
|---|---|
| **Síntoma** | Fallos `LLM_UNAVAILABLE` "aleatorios": unas corridas pasan, otras no. |
| **Por qué es silencioso** | Parece inestabilidad del modelo (o mala suerte) cuando es un timeout de red abortando inferencias legítimas y lentas. Con reintentos, además, cada reintento consume otros 60 s de espera inútil. |
| **Detección** | Latencias de `llm_runs` cercanas al timeout configurado; fallos concentrados en lotes/unidades grandes. |
| **Corrección** | Con Ollama local, un valor alto (`900` en el `.env` de desarrollo). No aparece en la guía: es parámetro operativo. |

### T9 — Reintentos inmediatos sobre un LLM local lento

| | |
|---|---|
| **Síntoma** | El reintento 1 falla igual que el intento 0 (misma causa), y se agota el presupuesto. |
| **Por qué es silencioso** | El backoff es lineal y corto (`retry_delay_seconds=1.0`, hardcodeado en P2/P3/P6): 1 s, 2 s… El modelo local no ha terminado de descargar/purgar el contexto anterior. |
| **Detección** | `BATCH_RETRIED`/`retries_used` en avisos con error idéntico en cada intento. |
| **Corrección** | No es calibrable vía `.env` (valor fijo en código). Si se vuelve cuello de botella, exponerlo como setting o subirlo en código. Mientras tanto, prefieren corregirse la causa raíz (T6/T7/T8) antes que confiar en reintentos. |

### T10 — `P2_MAX_RETRIES=0` (estado actual del `.env` de desarrollo)

| | |
|---|---|
| **Síntoma** | P2 falla la generación entera ante el **primer** JSON inválido del modelo 4B local. |
| **Por qué es silencioso** | No es que "no hay fallos": es que cualquier fallo es fatal. Puede llevar a concluir erróneamente que "los parámetros no funcionan" cuando solo faltaba margen de reintento. |
| **Detección** | `failed` en P2 con un único intento registrado en `llm_runs`. |
| **Corrección** | Restaurar `P2_MAX_RETRIES=2` (default) para el modelo local pequeño; sondear su valor real en `bitacora/p2.md`. |

---

## 4. Trampas de P3/P4 (la parte más engañosa)

### T11 — Clustering "exitoso" con cero clusters → P6 vacío y `completed`

| | |
|---|---|
| **Síntoma** | Generación `completed`, pero `clusters_count=0` y `test_cases_count=0`. |
| **Por qué es silencioso** | Es el fallo silencioso **mayor**: si HDBSCAN marca todo como ruido (o hay menos RF que `P4_MIN_CLUSTER_SIZE`), P4 termina `completed` con aviso `INSUFFICIENT_REQUIREMENTS`; P5 construye **cero unidades** (`by_cluster`: una unidad por cluster); P6 procesa cero unidades y el umbral `failed/total` **no se dispara con total=0**. Todo verde, resultado vacío. |
| **Detección** | Siempre mirar: `summary.clusters_count`, el aviso `INSUFFICIENT_REQUIREMENTS`/`UNASSIGNED_REQUIREMENTS` y `requirements_count` — nunca solo el estado final. |
| **Corrección** | Sondear `P4_MIN_CLUSTER_SIZE`/`P4_MIN_SAMPLES` (Etapa 3 de la guía, la más iterativa) y usar un documento con suficientes RF (§3, decisión 3: con ≤3 RF todo es ruido). |

### T12 — `P4_MIN_SAMPLES` alto en documentos pequeños

| | |
|---|---|
| **Síntoma** | Pocos clusters "muy limpios" y gran parte de los RF como ruido — parece un buen resultado. |
| **Por qué es silencioso** | Cada RF marcado como ruido **no genera casos de prueba** (D-36) y no produce error alguno: solo el aviso `UNASSIGNED_REQUIREMENTS`. Una cobertura del 40% puede leerse como "calibración exitosa". |
| **Detección** | Contar RF en `unassigned` vs. en clusters y calcular el % de cobertura efectiva; no conformarse con "clusters coherentes". |
| **Corrección** | Bajar `P4_MIN_SAMPLES` hacia el piso; aceptar el trade-off ruido vs. clusters espurios explícitamente en la bitácora. |

### T13 — `P3_INPUT_TEMPLATE` con `{code}` degrada los clusters sin error

| | |
|---|---|
| **Síntoma** | Clusters que agrupan por numeración ("RF-001 con RF-002") o separaciones peores. |
| **Por qué es silencioso** | El validador solo exige que la plantilla use `{description}`; añadir `{code}` es legal pero mete un identificador arbitrario como semántica. No hay aviso: solo clusters peores. |
| **Detección** | Inspección cualitativa de la composición de cada cluster (Etapa 3 de la guía). |
| **Corrección** | Mantener `{description}` solo (default). Cambiarlo exige re-sondear P4 completo: **no es comparable con filas anteriores**. |

### T14 — Cambiar `EMBEDDINGS_MODEL` o `P4_METRIC` entre filas de bitácora

| | |
|---|---|
| **Síntoma** | La bitácora de P4 parece mostrar que "ningún valor funciona". |
| **Por qué es silencioso** | Cada cambio de modelo de embeddings cambia dimensiones y geometría: los `P4_*` óptimos de un modelo no valen para otro. Ningún error lo avisa. |
| **Detección** | La columna modelo del `runtime_info.embedding_model` de P3/P4. |
| **Corrección** | Fijar `EMBEDDINGS_MODEL` (y `P3_INPUT_TEMPLATE`, `P3_NORMALIZE=true`) durante toda la calibración de P4; si se cambia, reiniciar el grid desde cero. |

---

## 5. Trampas de P5/P6

### T15 — `P6_FAILURE_THRESHOLD > 0` esconde unidades fallidas

| | |
|---|---|
| **Síntoma** | Generación `completed` con menos casos de lo esperado. |
| **Por qué es silencioso** | Con `0.0` (default) cualquier unidad fallida tumba todo (ruido visible). Al subirlo para "hacerlo más tolerante", las unidades fallidas quedan como aviso `UNIT_GENERATION_FAILED` y sus RF pasan a `UNCOVERED_REQUIREMENTS` — cobertura recortada sin estado de error. |
| **Detección** | `summary.test_cases_failed_units` y el aviso `UNCOVERED_REQUIREMENTS` en cada corrida completa. |
| **Corrección** | Elegir el umbral mirando el % de RF que se acepta perder; documentarlo en la bitácora de P6. |

### T16 — `CASES_TRUNCATED` y `REQUIREMENT_CODES_FILTERED` sesgan la lectura

| | |
|---|---|
| **Síntoma** | "El modelo genera pocos casos" o "hay casos sueltos sin RF". |
| **Por qué es silencioso** | El tope `min(P6_MAX_CASES_MULTIPLIER×RF, P6_MAX_CASES_ABSOLUTE)` trunca **antes** de validar, y los enlaces a RF no objetivo se filtran (un caso que se queda sin RF se descarta). El conteo final no es la intención del modelo sino el post-proceso. |
| **Detección** | Avisos `CASES_TRUNCATED` (con recibidos vs. tope) y `REQUIREMENT_CODES_FILTERED` (con casos descartados). |
| **Corrección** | Si el truncado es frecuente, sondear `P6_MAX_CASES_MULTIPLIER`/`ABSOLUTE`; si el filtrado es frecuente, el problema es del prompt/modelo (enlaces erróneos), no del tope. |

### T17 — La heurística de tokens de P5 (caracteres/4) desalineada del modelo real

| | |
|---|---|
| **Síntoma** | Unidades que "cabían" fallan en P6 con `LLM_CONTEXT_LENGTH` (no reintenta: la unidad muere), o unidades muy pequeñas que desperdician contexto. |
| **Por qué es silencioso** | `CHARS_PER_TOKEN=4` es un estimado fijo en código (`p5_context.py`); `P5_MAX_TOKENS_PER_UNIT` solo **marca** unidades (`UNIT_EXCEEDS_TOKEN_LIMIT`), no las parte ni las descarta. Si el aviso se ignora, el fallo aparece después, en P6, con un error que no menciona P5. |
| **Detección** | Comparar `token_estimate` de P5 contra los tokens reales de `llm_runs` de P6 (paso que la guía pide en su Etapa 4). |
| **Corrección** | Ajustar `P5_MAX_TOKENS_PER_UNIT` al tokenizador real del modelo; recordar que una unidad con `exceeds_limit=true` **sí llega igual** a P6. |

### T18 — Confundir `UNIT_EXCEEDS_TOKEN_LIMIT` con exclusión

| | |
|---|---|
| **Síntoma** | Se asume que las unidades marcadas "no se procesan" y se interpretan los conteos sin ellas. |
| **Por qué es silencioso** | El diseño (D-F6-6) es deliberado: la marca es solo señal. P6 procesa **todas** las unidades, marquen o no el límite. |
| **Detección** | Nº de unidades de P5 == nº de unidades procesadas en `runtime_info` de P6. |
| **Corrección** | Leer el aviso como "revisar antes de P6", no como "descartada". |

---

## 6. Parámetros operativos ausentes de la guía

Valores que afectan si las corridas **fallan o no** (no la calidad), y que no aparecen en
[`guia_calibracion.md`](guia_calibracion.md). Dejarlos fijados desde el inicio:

| Variable | Default | Recomendado para Ollama local | Motivo |
|---|---|---|---|
| `LLM_TIMEOUT_SECONDS` | 60 | **900** | Evita abortos espurios de inferencias lentas (T8). |
| `P2_MAX_RETRIES` | 2 | **≥2** | Margen ante JSON inválido de un modelo pequeño (T10). |
| `P3_MAX_RETRIES` | 2 | 2 | Fallos transitorios del proveedor de embeddings. |
| `P3_NORMALIZE` | True | **no tocar** | Acoplado a `P4_METRIC=cosine` (T14). |
| `EMBEDDINGS_TIMEOUT_SECONDS` | 60 | 60 | Solo si se migra a `openai` (T14). |
| `retry_delay_seconds` (código) | 1.0 | — | No exuesto en `.env`; ver T9. |
| `CHARS_PER_TOKEN` (código) | 4 | — | No exuesto en `.env`; ver T17. |

---

## 7. Checklist antes de cada sondeo

1. `.env` editado **y backend reiniciado** (T1).
2. `PIPELINE_STAGES=real` (T2).
3. `PIPELINE_STOP_AFTER_STAGE` con el valor **intencional** de este sondeo (T3).
4. `semantic_clustering_enabled=true` si el sondeo toca P3/P4 (T4).
5. `SUPABASE_URL` apuntando al proyecto de pruebas (T5).
6. `LLM_NUM_CTX`/`LLM_THINK` coherentes con el tamaño de lote que vas a probar (T6/T7).
7. Documento de prueba **con suficientes RF** (≥ unos cuantos; ≤3 RF = todo ruido) (T11).
8. Misma `EMBEDDINGS_MODEL` y mismo documento que las filas previas de la bitácora (T14).
9. Tras la corrida: leer **avisos + runtime_info + summary**, no solo el estado `completed`.
10. Anotar en la fila de bitácora cualquier aviso activo, aunque el criterio "pase".

---

## 8. Nota de mantenimiento sobre la advertencia #5

La guía (Etapa 1) trata el corte de "para" en P1 como **bug de código pendiente**, pero el
default actual es `P1_RULES_VERSION=v2`, cuya regla ya solo trata "para" como beneficio cuando
va seguida de "que" o infinitivo. Antes de sondear P1 conviene verificar con un sondeo si la
advertencia #5 sigue reproduciéndose; si no, actualizar `guia_calibracion.md` y
`docs/pipeline_roadmap.md` para no calibrar contra un bug ya corregido.

---

## 9. Referencias

- [`guia_calibracion.md`](guia_calibracion.md) — metodología de sondeos e iteraciones.
- [`plantilla.md`](plantilla.md) — registro de una iteración completa (los avisos de §3 cubren varios de los ítems de aquí).
- [`bitacora/`](bitacora) — sondeos por etapa.
- `ai_service/config.py` — parámetros y validadores.
- `ai_service/pipeline/stages/p4_clustering.py`, `p5_context.py`, `p6_generation.py` — origen de los avisos `INSUFFICIENT_REQUIREMENTS`, `UNIT_EXCEEDS_TOKEN_LIMIT`, `UNIT_GENERATION_FAILED`, `CASES_TRUNCATED`, `REQUIREMENT_CODES_FILTERED`, `UNCOVERED_REQUIREMENTS`.
- `docs/prompts_fases/Fase 8/calibracion_stop.md` — capacidad `stop_after`.
