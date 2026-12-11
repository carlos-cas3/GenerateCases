# Issue F9-04 — Pre-flight de arranque: reporte legible de la configuración (todos los fallos de una vez)

> **Estado:** ✅ revisado y cerrado (2026-12-10): revisión en vivo en sesión nueva y despliegue
> en Render confirmado por el responsable — ver «Revisión y cierre» al final de §11.
> **Prioridad:** media — no bloquea la demo ya configurada; cuesta cada despliegue nuevo con
> variables a medias (evidencia: tres crash-loops sucesivos en Render, 2026-12-09).
> **Depende de:** nada nuevo que construir de cero. Reusa mecanismos existentes: el flag
> `env_ignore_empty` de pydantic-settings (ya usado en `tests/conftest_integration.py:36-38`),
> los validadores de vacío de `config.py`, el patrón `_StartupStep` (F9-01) y la degradación
> `soft` de F9-02. No depende de f9-03.
> **Tipo:** operación / UX de arranque. Sin cambios de contrato de negocio (D-F9-3).

---

## Qué hay que hacer (resumen ejecutivo)

Hoy un despliegue mal configurado muere de a un problema por vez y con traceback crudo:
primero revienta la validación de config (pydantic bajo ~30 líneas de traceback de uvicorn),
al arreglar eso revienta la construcción del pipeline por la siguiente variable, y el fallo
mudo de CORS (`FRONTEND_ORIGINS`) no aparece en ningún log del backend. Es exactamente el
hueco que la fase declaró como objetivo («saber qué pasó y qué falló al arrancar el backend
(hoy: silencio total y un traceback crudo si algo revienta)», `fase9.md` §1). La tarea NO
cambia qué es fatal y qué degrada — las tres compuertas quedan con su semántica intacta —
cambia la PRESENTACIÓN del fallo: (1) una variable definida vacía equivale a ausente para
TODAS las variables (hoy solo las claves y cuatro opcionales), con un mecanismo que ya
existe en el repo; (2) antes de morir, un bloque único legible lista TODAS las variables
faltantes o inválidas de una vez (variable → por qué → ejemplo de valor); (3) una línea
informativa cuando `FRONTEND_ORIGINS` solo tiene localhost (el único fallo hoy mudo). El
operador externo corrige todo en una sola pasada del dashboard.

---

## 1. Contexto del problema (estado actual del código)

### 1.1 Las tres compuertas del arranque (verificado 2026-12-09)

| Compuerta | Qué exige hoy | Si falla |
|---|---|---|
| Config (al importar: `main.py:341` → `config.py:184`) | Literals y textos ≥1 char: `EMBEDDINGS_PROVIDER`/`EMBEDDINGS_MODEL` (`config.py:80-83`), `LLM_PROVIDER`, `PIPELINE_STAGES`, `P1_*`, etc. | Muere con ValidationError crudo ANTES de cualquier check; ni `soft` lo tapa. Pydantic ya valida TODO de una vez, pero el operador ve traceback, no diagnóstico. |
| Clientes (arranque: `main.py:177-186, 201-210`) | Coherencia proveedor ↔ credencial (factories). | En `soft` degrada: `UnconfiguredLlmClient`/`UnconfiguredEmbeddingsClient` que fallan al usar (`errors.py:89-96`). Experiencia CORRECTA — no se toca. |
| Pipeline (solo `PIPELINE_STAGES=real`: `main.py:283-299`) | `LLM_MODEL` (exigido por P2 `stages/__init__.py:93` y P6 `:136` vía `build_llm_settings :82-86`) y `P1_RULES_VERSION` soportada (`:57-61`, válidas en `p1_statement.py:88`). | Fatal por diseño (fail-fast). Muere DE A UNA: un solo `ConfigurationError` por intento de arranque. |

Jerga: `_StartupStep` = context manager que mide y registra un paso del arranque (F9-01);
`fail-fast` = morir ruidosamente al arranque en vez de servir un servicio que fallará en
cada uso.

### 1.2 El vacío es inconsistente

- Toleran `""` hoy: las dos claves (`_empty_secret_as_none`, `config.py:159-165`) y cuatro
  opcionales (`_empty_as_none`, `config.py:117-125`).
- Rechazan `""` el resto de los textos y TODOS los Literals → crash de config con
  `string_too_short` (evidencia Render 2026-12-09: `EMBEDDINGS_MODEL` creada vacía).

### 1.3 El fallo mudo

`FRONTEND_ORIGINS` default solo localhost (`config.py:41-43`). Sin el origen del SPA, el
navegador bloquea las respuestas (CORS) y el backend no loguea NADA: el operador mira logs
limpios mientras la demo no anda.

### 1.4 Evidencia (Render, 2026-12-09)

Tres ciclos crash → arreglar → redeploy para llegar a un arranque sano:

1. `EMBEDDINGS_MODEL` creada vacía → traceback crudo `string_too_short` (compuerta 1).
2. Corregida → `LLM_MODEL` ausente → «Arranque fallido en construcción component=pipeline…
   LLM_MODEL es obligatoria para ejecutar P2» + traceback (compuerta 3).
3. Claves ausentes → degradado correcto (compuerta 2).

Quien configuró el despliegue fue el propio responsable del sistema; un operador externo sin
ese contexto no lo resuelve sin leer el código fuente.

### 1.5 Qué SÍ existe y se conserva (no se re-implementa nada)

- `env_ignore_empty=True` de pydantic-settings — «variable de entorno definida con valor
  vacío se trata como ausente» — ya en uso en `IntegrationSettings`
  (`tests/conftest_integration.py:36-38`).
- Validadores de vacío para los valores del `.env` (`config.py:117-125, 159-165`) — se
  quedan.
- Patrón `_StartupStep` + resumen final `status=` (F9-01): el pre-flight se registra con el
  mismo formato.
- Degradación `soft` + clientes unconfigured (F9-02, PR #77): intacta, es el modelo de UX
  que este issue extiende a los fallos fatales.

---

## 2. Objetivos medibles

1. Variable de entorno definida VACÍA ≡ ausente para todas: `EMBEDDINGS_MODEL=""`,
   `EMBEDDINGS_PROVIDER=""`, `LLM_PROVIDER=""` arrancan con su default, sin traceback (el
   caso 1 de §1.4 desaparece).
2. Con VARIAS exigencias fatales incumplidas a la vez (`LLM_MODEL` ausente +
   `P1_RULES_VERSION` no soportada), UN solo intento de arranque reporta TODAS en un bloque
   legible antes de morir (evidencia: log del arranque).
3. El bloque respeta D-F9-5: español técnico, una línea por ítem `clave=valor`, sin
   secretos; cada ítem dice variable → por qué → ejemplo de valor.
4. `FRONTEND_ORIGINS` solo-localhost produce una línea informativa en el arranque; nunca
   es fatal.
5. Semántica intacta: lo que hoy degrada sigue degradando; lo que hoy muere sigue muriendo
   (bien explicado). `test_main_startup.py` sin edits y suite rápida verde.

---

## 3. Alcance

### Dentro

- `config.py`: un flag en `model_config` (§4.1).
- `preflight.py` nuevo: solo formato/evaluación, sin I/O ni red.
- `main.py`: captura con reporte alrededor de `get_settings()` (`main.py:128`) y pre-flight
  antes del paso `pipeline` (`main.py:283`).
- `test_preflight_config.py` nuevo (§6).
- Fila de §3 de `fase9.md` (esta entrega la agrega).

### Fuera

- Cambiar qué es fatal vs degradado. `LLM_MODEL` ausente SIGUE siendo fatal (fail-fast
  deliberado, `stages/__init__.py:83`); uniformarlo con las claves sería otra discusión —
  si algún día se pide, es issue aparte.
- Mensajería de fallos runtime de P2/P3 (issue GitHub #59 «Log - Agregar que el modelo no es
  el adecuado», OPEN, draft): relacionado, otro foco — un modelo mal puesto falla EN LA
  CORRIDA, no al arrancar.
- `LOG_LEVEL` por entorno (semillero §6 de `fase9.md`); frontend; `requirements*`;
  dashboard de Render.

---

## 4. Diseño

### 4.1 Vacía ≡ ausente (mecanismo existente, no nuevo)

Agregar `env_ignore_empty=True` a `Settings.model_config` (`config.py:21`) — el mismo flag
que ya usa `IntegrationSettings` (`conftest_integration.py:36-38`). Cubre variables de
entorno (el caso dashboard de Render). Los validadores del `.env` se conservan
(`config.py:117-125, 159-165`). Nota de conducta: `FRONTEND_ORIGINS=""` pasa de «lista
vacía (bloquea todo)» a «default localhost (bloquea remotos)» (`config.py:41-43, 167-178`) —
equivalente en producción y uniforme con las demás variables.

### 4.2 Reporte de config (compuerta 1)

En `create_app`, envolver `get_settings()` (`main.py:128`) en try/except `ValidationError`:
formatear TODOS los errores de pydantic como bloque legible (variable → regla incumplida →
ejemplo), loguearlo y RE-LANZAR. Fail-fast intacto: el traceback de uvicorn queda después
del bloque — primero se lee el diagnóstico.

### 4.3 Pre-flight de construcción (compuerta 3)

Función nueva (`preflight.py`) que, ANTES del paso `pipeline` (`main.py:283`), evalúa de una
vez las exigencias conocidas: `LLM_MODEL` presente (exigido por P2 y P6),
`P1_RULES_VERSION` ∈ `SUPPORTED_RULES_VERSIONS` (`p1_statement.py:88`), más la informativa
de origins (§4.4). Si hay fatales: log del bloque y `ConfigurationError` agregado — el
`_StartupStep` registra «Arranque fallido» UNA vez con todo el detalle. Los builders quedan
como refuerzo: el pre-flight anticipa la validación, no la reemplaza
(`stages/__init__.py:84-86` sigue siendo la fuente de verdad).

### 4.4 Formato del bloque

Una línea por ítem, `clave=valor`, sin secretos. Ejemplos orientativos (el implementador
ajusta la redacción):

```
config_falta variable=LLM_MODEL exige=P2,P6 ejemplo=gpt-4o-mini
config_invalida variable=P1_RULES_VERSION valor=v99 validas=p1_statement.py
config_info variable=FRONTEND_ORIGINS motivo=solo-localhost nota=CORS-bloquea-SPA-remota
```

---

## 5. Archivos que cambian

| Archivo | Qué hacer |
|---|---|
| `backend/ai_service/config.py` | `env_ignore_empty=True` en `model_config` (`config.py:21`). Nada más. |
| `backend/ai_service/core/preflight.py` | **Crear.** `describe_settings_errors(exc)` y `construction_problems(settings)`: puro formato/evaluación, sin I/O. |
| `backend/ai_service/main.py` | Try/except con reporte alrededor de `get_settings()` (`:128`); pre-flight antes del paso `pipeline` (`:283`). |
| `backend/tests/test_preflight_config.py` | **Crear.** Casos de §6. |
| `backend/docs/prompts_fases/Fase 9/fase9.md` | Fila de §3 (esta entrega la agrega). |

**No tocar:** semántica de las compuertas, factories, clientes `Unconfigured*`,
`startup_checks.py`, `stages/*.py` (los builders quedan), `schema.sql`, RPC, frontend,
`requirements*`, `.env.example`.

---

## 6. Pruebas

Nuevas (`test_preflight_config.py`, offline). Existentes que NO se duplican:
`test_main_startup.py:124-141` cubre la degradación `soft` (debe seguir verde SIN edits);
`test_contracts_invariants.py` cubre validación de contratos del pipeline, no de `Settings`.

| Caso | Resultado esperado |
|---|---|
| Vacía ≡ ausente (parametrizado, vía `monkeypatch.setenv`) | `EMBEDDINGS_MODEL=""` → default `all-mpnet-base-v2`; `EMBEDDINGS_PROVIDER=""` → `local`; `LLM_PROVIDER=""` → `openai`. Sin `ValidationError`. |
| `.env` local intacto | Clave vacía sigue → `None` (no-regresión de `config.py:159-165`). |
| Reporte de config | `EMBEDDINGS_PROVIDER="bogus"` → `ValidationError` y `describe_settings_errors` lista la variable con sugerencia; el texto NO contiene secretos. |
| Todos de una vez | Settings real (`llm_model=None`, `p1_rules_version` no soportada) → `construction_problems` lista AMBOS fatales + la informativa de origins. |
| Informativa CORS | `frontend_origins` default → línea informativa presente, no fatal. |
| Sin exigencias | `llm_model` válido y versión soportada → lista de fatales vacía. |

Suite rápida completa verde (referencia del árbol actual de `revision_fase9`: 744 passed,
15 deselected).

---

## 7. Decisiones (cerradas salvo indicación)

| # | Decisión | Estado |
|---|---|---|
| D-1 | Vacía ≡ ausente vía `env_ignore_empty` (mecanismo ya usado en el repo), no un validador nuevo. | Enfoque general aprobado por el responsable (2026-12-09, «opción B»); confirmar al implementar. |
| D-2 | Fail-fast intacto: el reporte explica la muerte, no la evita. | Recomendación del redactor; confirmar al implementar. |
| D-3 | Pre-flight evalúa solo exigencias ya conocidas (`llm_model`, `p1_rules_version`, origins) — sin DSL de validación nuevo. | Recomendación del redactor; confirmar al implementar. |
| D-4 | `FRONTEND_ORIGINS` solo-localhost: informativa, nunca fatal. | Recomendación del redactor; confirmar al implementar. |

---

## 8. Riesgos

- **El vacío deja de gritar**: una variable creada vacía ya no crashea — es la semántica que
  ya tienen las claves y la que el dashboard espera («creada vacía = no creada»).
  Mitigación opcional (no exigida): el pre-flight lista informativamente las variables de
  entorno definidas vacías (`os.environ`).
- **Deriva pre-flight ↔ builders**: si un builder exige algo nuevo y el pre-flight no lo
  conoce, vuelve el fallo de a uno. El pre-flight anticipa; los builders son la fuente de
  verdad (§4.3).
- **El traceback de uvicorn no desaparece del todo**: aparece DESPUÉS del bloque legible.
  Eliminarlo exigiría no fallar el import — fuera de alcance a propósito.
- **`FRONTEND_ORIGINS` vacía cambia de lista vacía a default** (§4.1): equivalente en
  producción, anotado en el diseño.

---

## 9. Criterios de cierre (checklist)

- [x] Casos de §6 verdes; suite rápida completa verde; `test_main_startup.py` sin edits.
- [x] Demo local con `EMBEDDINGS_MODEL=""` (variable de entorno): arranca con default, sin
      traceback (log como evidencia).
- [x] Demo local con `LLM_MODEL` ausente + `P1_RULES_VERSION` no soportada: UN bloque lista
      ambos antes de morir (log como evidencia).
- [x] La informativa de origins aparece con default y no es fatal.
- [x] Fila de §3 de `fase9.md` actualizada (🟡 al implementar).

---

## 10. Referencias

| Referencia | Qué respalda |
|---|---|
| `ai_service/main.py:127-128, 177-186, 201-210, 283-299, 341` | `create_app`/`get_settings`, degradación de clientes, paso pipeline, import a nivel de módulo. |
| `ai_service/config.py:21, 41-43, 80-83, 117-125, 159-165, 167-178` | `model_config`, default de origins, campos de embeddings, validadores de vacío. |
| `ai_service/pipeline/stages/__init__.py:57-61, 82-86, 93, 136` | Exigencias de construcción (P1 versión, `LLM_MODEL` en P2/P6). |
| `ai_service/pipeline/stages/p1_statement.py:88` | `SUPPORTED_RULES_VERSIONS`. |
| `ai_service/core/startup_checks.py:105-119` | `config_only` / `config_error` (componentes ya conocidos). |
| `ai_service/core/errors.py:89-96` | `LlmNotConfiguredError` — clientes unconfigured fallan al usar. |
| `tests/conftest_integration.py:36-38` | `env_ignore_empty=True` ya usado en el repo. |
| `tests/test_main_startup.py:124-141` | Cobertura existente de `soft` (no duplicar, no editar). |
| `issue_f9-01_diagnostico_arranque.md` | Patrón `_StartupStep`, logs por paso, `/health/components`. |
| `issue_f9-02_credenciales_opcionales_arranque.md` (PR #77) | Degradación de credenciales: el modelo de UX que este issue extiende a los fallos fatales. |
| `issue_f9-03_embeddings_render.md` | El despliegue que motivó la evidencia (§1.4). |
| Issue GitHub #59 (OPEN) | Relacionado, fuera de alcance: mensajería runtime de modelo inadecuado. |
| `fase9.md` §1 | Objetivo de la fase: «saber qué pasó y qué falló al arrancar… traceback crudo». |

---

## 11. Estado de implementación

**Fecha:** 2026-12-10 · **Estado:** implementado y revisado; cerrado ✅ el 2026-12-10 tras la
confirmación del responsable de que ya está desplegado y funcionando en Render (ver
«Revisión y cierre»).

### Archivos tocados (todos de la tabla §5; nada del «No tocar»)

| Archivo | Qué se hizo |
|---|---|
| `backend/ai_service/config.py` | `env_ignore_empty=True` en `Settings.model_config` (+ comentario). Nada más: los validadores de vacío del `.env` se conservan. |
| `backend/ai_service/core/preflight.py` | **Nuevo.** `ConfigProblem` (ítem → línea `config_* variable=… clave=valor`, `fatal`), `describe_settings_errors(exc)` (compuerta 1: cada error de pydantic → `valor`, `regla`, `validas` si es Literal, `ejemplo` = default del campo; nunca escribe el valor de campos secretos), `construction_problems(settings)` (compuerta 3, solo con `PIPELINE_STAGES=real`: `LLM_MODEL` y `P1_RULES_VERSION` ∈ `SUPPORTED_RULES_VERSIONS`; siempre: informativa de `FRONTEND_ORIGINS` solo-localhost o vacía) y `fatal_summary` (mensaje corto del `ConfigurationError` agregado). Sin I/O. |
| `backend/ai_service/main.py` | `_load_settings()`: `get_settings()` en try/except `ValidationError` → bloque `Configuración inválida al arrancar problemas_fatales=N …` + una línea por ítem, y re-lanza. `_log_preflight()` común. Antes del paso `pipeline`: pre-flight; si hay fatales, `ConfigurationError` agregado DENTRO del `_StartupStep("pipeline")`, que registra «Arranque fallido» una sola vez. Los builders siguen validando igual. |
| `backend/tests/test_preflight_config.py` | **Nuevo.** 13 casos (§6 + arranque real con fakes): vacía ≡ ausente ×3 (parametrizado, `monkeypatch.setenv`), `.env` con claves/`LLM_MODEL`/`EMBEDDINGS_MODEL` vacíos → `None`/default, reporte de config legible sin secretos (dos errores a la vez), campo secreto inválido sin eco del valor, todos los fatales de construcción a la vez + informativa, informativa de origins exacta y no fatal, sin exigencias → `[]`, `stub` sin exigencias, arranque con ambos fatales → un bloque y UN «Arranque fallido», arranque sano con la informativa, `create_app()` sin settings con env inválido → bloque y `ValidationError`. |
| `backend/docs/prompts_fases/Fase 9/fase9.md` | Fila F9-04 de §3 → 🟡. |

Sin cambios en factories, clientes `Unconfigured*`, `startup_checks.py`, `stages/*.py`,
`schema.sql`, RPC, frontend, `requirements*` ni `.env.example`. `test_main_startup.py` sin edits.

### Decisiones

D-1 a D-4 confirmadas al implementar tal como están: vacía ≡ ausente vía `env_ignore_empty` (sin
validador nuevo); fail-fast intacto (el bloque se loguea y se re-lanza; la excepción sigue siendo
`ValidationError`/`ConfigurationError`); el pre-flight solo conoce `llm_model`, `p1_rules_version` y
origins; origins es `config_info` en nivel INFO, nunca fatal.

### Desviaciones y notas

- `.env` local: `env_ignore_empty` también aplica a la fuente dotenv de pydantic-settings; el
  resultado es el mismo que daban los validadores (`None`/default), así que no hay regresión
  (cubierto por `test_empty_values_in_dotenv_still_mean_absent`).
- El `ConfigurationError` agregado lleva un resumen corto (`… 2 problema(s) en LLM_MODEL,
  P1_RULES_VERSION (ver config_* arriba)`) porque `describe_error` corta el `detail` a 200
  caracteres; el detalle completo está en las líneas `config_*` justo antes.
- Las fatales salen en nivel ERROR y la informativa en INFO; la cabecera solo aparece si hay
  fatales (con origins solo-localhost y nada más, sale una única línea `config_info`).
- Mitigación opcional de §8 (listar variables de entorno definidas vacías) **no** implementada.
- Ejemplos de `LLM_MODEL` por proveedor (`gpt-4o-mini`, `claude-haiku-5-5`, `llama3.1:8b`):
  orientativos, no recomendación.
- `validas` de `P1_RULES_VERSION` incluye `v1` (legada, sigue en `SUPPORTED_RULES_VERSIONS`).
- Como se anticipó en §8, el traceback de uvicorn/Python sigue apareciendo, pero DESPUÉS del bloque.

### Pruebas

```
$ venv/Scripts/python -m pytest tests/test_preflight_config.py -q
.............                                                            [100%]
13 passed in 0.45s

$ venv/Scripts/python -m pytest -q
...
757 passed, 15 deselected in 57.96s
```

(Referencia previa del árbol: 744 passed, 15 deselected → +13 nuevos, ninguno roto.)

### Evidencia de las demos de §9 (local, Windows, venv del repo)

Demo 1 — `EMBEDDINGS_MODEL=""` como variable de entorno (antes: `string_too_short` al importar):

```
$ EMBEDDINGS_MODEL="" python -c "import ai_service.main …"
import OK embeddings_model=all-mpnet-base-v2 embeddings_provider=local
```

Demo 1b — compuerta 1 con dos variables inválidas (`EMBEDDINGS_PROVIDER=bogus`,
`STARTUP_CHECKS=nunca`; `LLM_PROVIDER=""` no aparece porque vacía ≡ ausente):

```
ERROR ai_service.main Configuración inválida al arrancar problemas_fatales=2 problemas_info=0
ERROR ai_service.main config_invalida variable=STARTUP_CHECKS valor=nunca regla="Input should be 'off', 'soft' or 'strict'" validas="off, soft or strict" ejemplo=soft
ERROR ai_service.main config_invalida variable=EMBEDDINGS_PROVIDER valor=bogus regla="Input should be 'local' or 'openai'" validas="local or openai" ejemplo=local
Traceback (most recent call last):   ← después del bloque
```

Demo 2 — `LLM_MODEL` ausente + `P1_RULES_VERSION=v99`, `PIPELINE_STAGES=real` (resto inyectado):

```
ERROR ai_service.main Pre-flight de construcción fallido problemas_fatales=2 problemas_info=1
ERROR ai_service.main config_falta variable=LLM_MODEL exige=P2,P6 motivo=PIPELINE_STAGES=real ejemplo=gpt-4o-mini
ERROR ai_service.main config_invalida variable=P1_RULES_VERSION valor=v99 validas=v1,v2,v3,v4 ejemplo=v4
INFO ai_service.main config_info variable=FRONTEND_ORIGINS motivo=solo-localhost nota=CORS-bloquea-SPA-remota ejemplo=https://mi-frontend.example.com
ERROR ai_service.main Arranque fallido en construcción component=pipeline stages=real ms=0 result=error detail="ConfigurationError: Pre-flight de configuración fallido: 2 problema(s) en LLM_MODEL, P1_RULES_VERSION (ver config_* arriba)."
```

Demo 3 — origins por defecto con config válida (no fatal):

```
INFO ai_service.main config_info variable=FRONTEND_ORIGINS motivo=solo-localhost nota=CORS-bloquea-SPA-remota ejemplo=https://mi-frontend.example.com
INFO ai_service.main Servicio iniciado checks=none ms_total=2 status=ok
```

### Pendiente

Nada al cierre (2026-12-10): la revisión corrió en sesión nueva del revisor (ver «Revisión y
cierre» abajo; la implementación llegó como commit directo a `revision_fase9` — 82d5a68, sin
PR) y el responsable confirmó el despliegue funcionando en Render.

### Revisión y cierre (2026-12-10)

**Resultado:** ✅ cerrado. Revisión en vivo en sesión nueva, cotejando §11 contra corridas
propias y no solo contra el conteo declarado:

- Diff auditado (`git show --stat 82d5a68`): solo la tabla §5 + la actualización en sitio de
  este issue; «No tocar» intacto (cero diff en `stages/`, factories, `startup_checks.py`,
  `test_main_startup.py`).
- Suite re-ejecutada: 757 passed, 15 deselected — coincide con §11 (744 + 13 nuevos).
- Vacía ≡ ausente: `EMBEDDINGS_MODEL=""`, `EMBEDDINGS_PROVIDER=""`, `LLM_PROVIDER=""` →
  defaults (`all-mpnet-base-v2` / `local` / `openai`), sin traceback.
- Compuerta 1: `EMBEDDINGS_PROVIDER=bogus` + `STARTUP_CHECKS=nunca` → bloque con ambas
  `config_invalida` (valor → regla → validas → ejemplo) y el traceback DESPUÉS del bloque.
- Compuerta 3 (sonda uvicorn offline, `PIPELINE_STAGES=real`): `LLM_MODEL` ausente +
  `P1_RULES_VERSION=v99` → un solo bloque: `config_falta variable=LLM_MODEL` (ejemplo por
  proveedor), `config_invalida variable=P1_RULES_VERSION valor=v99 validas=v1,v2,v3,v4` y la
  `config_info` de origins en INFO; UN `ConfigurationError` agregado en el paso pipeline.
- Arranque sano con el `.env` real: servicio arriba y sirviendo, `config_info` de origins
  no fatal (`status=degraded` solo por un check soft contra servicios reales — preexistente).
- Prosa de §11 respaldada: `describe_error` corta a 200 (`startup_checks.py:30`); `validas`
  incluye v1 (legítima); secretos no ecoados (`preflight.py:60,83` + test dedicado).
- `.env` local: sus tres variables definidas vacías (`EMBEDDINGS_API_KEY`,
  `PIPELINE_STOP_AFTER_STAGE`, `PIPELINE_STUB_FAIL_AT_STAGE`) ya significaban ausente antes
  del cambio — sin regresión.
- Render: confirmado por el responsable (2026-12-10) — ya desplegado y funcionando.
- D-1 a D-4: confirmadas al implementar (§11) y sin cambios en la revisión — cerradas.

Hallazgos fuera de alcance (anotados también en el semillero de `fase9.md` §6):

1. `PIPELINE_STAGES` tiene default `real` (`config.py:31`) y `supabase_db` es fatal de
   construcción: un arranque sin `.env` muere ahí, antes del pre-flight (F9-02 solo degrada
   llm/embeddings, y solo en `soft`).
2. La demo 2 de §11 dice «resto inyectado» sin detallar las variables: reproducirla offline
   exige inyectar `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` (y `LLM_BASE_URL` con proveedor
   ollama) o correr con `STARTUP_CHECKS=soft` aceptando las líneas de degradación de
   llm/recovery.
