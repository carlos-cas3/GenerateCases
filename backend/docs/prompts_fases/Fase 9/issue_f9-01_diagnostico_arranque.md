# Issue F9-01 — Diagnóstico de arranque: verificación de componentes y logs de inicio

> **Estado:** ✅ revisado y cerrado (2026-12-05).
> **Prioridad:** alta — es la primera brecha de operación reportada de la Fase 9.
> **Depende de:** nada; es autónomo respecto de las fases 7 y 8 (no toca pipeline ni RPC).
> **Tipo:** observabilidad / operación. No cambia ningún contrato de negocio ni la base de datos.

---

## Qué hay que hacer (resumen ejecutivo)

Hoy, al arrancar el backend, no se puede saber **qué componentes quedaron operativos ni cuál
falló** si el arranque muere: todo el `lifespan` se construye en silencio, la única línea de log
es `Servicio iniciado` (`main.py:162`) y `GET /api/v1/health` responde `{"status": "ok"}`
hardcodeado sin consultar nada (`api/routes/health.py:10-13`, `schemas/common.py:5-6`).

La tarea es triple:

1. **Log de arranque estructurado**: una línea por paso del `lifespan` (construcción de Supabase,
   repos, LLM, embeddings, clustering, extractor, recuperación) con duración y resultado, siguiendo
   la convención `clave=valor` que ya usa el orquestador (`orchestrator.py:62-114`).
2. **Verificación de componentes al arrancar**: comprobar de verdad que Supabase (base y bucket),
   el LLM (Ollama) y los embeddings locales responden, con resultado por componente y modo de
   fallo configurable (`soft` por defecto: el servicio arranca aunque algo esté caído, y el
   diagnóstico queda expuesto; `strict`: aborta con un resumen de qué falló).
3. **Endpoint de diagnóstico**: `GET /api/v1/health/components` que devuelve el reporte del
   último arranque (componente, estado, latencia, detalle) para consultarlo desde el frontend,
   curl o Render — sin exponer secretos.

Si el arranque falla (hoy o en modo `strict`), el log debe decir **qué componente falló y por
qué** antes de morir, no solo un traceback crudo de uvicorn.

---

## 1. Contexto del problema (estado actual del código)

**Qué es el `lifespan`**: el bloque que FastAPI ejecuta una vez por proceso al levantar la
aplicación — construir clientes y repos, montar servicios — antes de atender la primera petición
(`main.py:56-163`). No es «solo la primera vez»: en Render (plan gratuito) el servicio se duerme
y **cada despertar lo vuelve a ejecutar** (con recarga del modelo local incluida). Todo lo de
este issue ocurre ahí, una sola vez por arranque; no hay polling posterior.

Secuencia real del `lifespan` (`ai_service/main.py:56-163`) y qué se sabe de cada paso:

| Paso | Código | Qué se sabe hoy si falla |
|---|---|---|
| Cargar settings | `config.py:172-175` | Excepción de validación de Pydantic (claro, no se toca). |
| Crear cliente Supabase | `clients/supabase.py:9-13` | Solo valida que existan `SUPABASE_URL` y la clave (`ConfigurationError` si faltan). **Nunca contacta Supabase**: una URL mal escrita o clave mal rotada no se detecta aquí. |
| Repos + Storage | `main.py:70-75` | Construcción sin red; sin log. |
| LLM (factory) | `clients/llm_factory.py` | Valida coherencia proveedor↔credenciales (`main.py` no loguea nada). Ollama caído no se detecta: el `httpx.AsyncClient` no conecta hasta la primera generación. |
| Embeddings (factory) | `clients/embeddings_factory.py:25` | `SentenceTransformer(modelo)` carga el modelo **en el arranque** (minutos la primera vez, o excepción si no hay red ni caché) — hoy sin una sola línea de log que diga que está cargando. |
| Recuperación | `services/pipeline_runs.py:186-193` | **Primera llamada de red del arranque.** Si Supabase está caído, `mark_interrupted` revienta con el traceback crudo de `postgrest`/`httpx` y el proceso muere sin decir «falló Supabase». |
| Todo lo demás | `main.py:101-161` | Sin log por paso. |
| Fin | `main.py:162` | `logger.info("Servicio iniciado")` — la única línea. |

Y una vez arrancado:

- `GET /api/v1/health` devuelve `Health(status="ok")` estático (`api/routes/health.py`,
  `schemas/common.py`). No consulta Supabase, ni el LLM, ni nada: un servicio «ok» con la clave
  de Supabase mal rotada es indistinguible de uno sano.
- No existe ningún endpoint que reporte el estado de los componentes (el usuario lo verifica
  intentando una generación y viendo el 500).

Despliegue real afectado (Render + Supabase): si un despliegue falla por credenciales o red, el
log de Render muestra un traceback sin componente asociado y no hay forma de preguntarle al
servicio qué tiene roto.

### Qué SÍ existe y se conserva

- Convención de logs `clave=valor` del orquestador (`generation_id=… stage_key=…`) — este issue
  la extiende al arranque, no la reemplaza.
- `configure_logging()` (`core/logging.py`) con formato único — se conserva.
- Taxonomía de errores (`core/errors.py`): `ConfigurationError` ya cubre credenciales ausentes;
  este issue añade `StartupCheckError` para el modo `strict`, no duplica nada.
- `AsyncExitStack` de cierre en orden inverso (`main.py:79`) — no se toca.

---

## 2. Objetivos medibles

1. Arrancar el backend produce un **mapa de logs** legible: una línea por paso con `component=`,
   `ms=` y `result=`, y un resumen final (`Servicio iniciado checks=ok:5 error:1 …`).
2. Si el arranque muere (modo `strict` o fallo de construcción), el log identifica el componente
   culpable **antes** del traceback.
3. `GET /api/v1/health/components` devuelve el reporte del arranque: por componente
   `name/status/latency_ms/detail`, con `checked_at` y un agregado `ok|degraded`.
4. En modo `soft` (default), un componente caído **no impide** el arranque: el servicio queda
   `degraded` y consultable — se puede diagnosticar estando vivo.
5. Ningún secreto (claves de servicio, API keys) aparece en logs ni en respuestas HTTP.

---

## 3. Alcance

### Dentro del alcance

- Logs de arranque por paso con duración y resultado.
- Verificación de conectividad real: Supabase (base), bucket de Storage, LLM cuando es Ollama,
  carga del modelo local de embeddings.
- Endpoint `GET /api/v1/health/components` (readiness) que expone el reporte del arranque.
- Modos `off|soft|strict` por variable de entorno, con `soft` por defecto.
- `StartupCheckError` con resumen de componentes fallidos (solo modo `strict`).
- Tests unitarios de todo lo anterior usando los fakes existentes.

### Fuera del alcance

- Cambiar `/health` existente (sigue siendo liveness estático; el frontend no se rompe).
- Métricas Prometheus/OpenTelemetry/tracing distribuido — si se piden, será otro issue de la fase.
- Reintentos automáticos de componentes caídos o «circuit breakers»: el reporte declara el
  estado, no lo repara.
- Verificar por llamada de inferencia a OpenAI/Anthropic (coste y latencia por arranque; ver D-3).
- Log de eventos del pipeline (ya cubierto por el orquestador) ni cambios en las RPC/`schema.sql`.
- Autenticación del endpoint de diagnóstico (ver D-6 para la decisión).

---

## 4. Diseño

### 4.1 Contratos nuevos (`ai_service/schemas/common.py`)

```python
class ComponentStatus(BaseModel):
    name: str                    # "supabase_db", "supabase_storage", "llm", "embeddings"
    status: Literal["ok", "error", "skipped", "config_only"]
    latency_ms: int | None = None
    detail: str | None = None   # mensaje corto, sin secretos; p. ej. "ConnectTimeout tras 10s"


class StartupReport(BaseModel):
    status: Literal["ok", "degraded"]   # degraded = algún componente con error/skipped en soft
    mode: Literal["off", "soft", "strict"]
    checked_at: datetime
    components: tuple[ComponentStatus, ...]
```

Reglas:

- `config_only` = componente remoto cuya conectividad no se comprueba por coste (OpenAI/
  Anthropic): la factory ya validó credenciales; `detail` lo dice explícitamente.
- `skipped` = no aplica en esta configuración (p. ej. `supabase_storage` no se verifica si el
  storage se inyectó de afuera, o modo `stub`).
- Tuplas, no listas (misma convención que `contracts/`; advertencia #1 del roadmap).

### 4.2 Qué se verifica por componente

| Componente | Verificación | Implementación | Fallo típico que detecta |
|---|---|---|---|
| `supabase_db` | Postgres/Postgrest responde con la clave de servicio | Consulta ligera en hilo (`asyncio.to_thread`, como los repositorios): `select id from documents limit 1` (D-2 decidido). **No** se crea tabla aparte ni RPC: la tabla ya existe, y si el error es «la tabla no existe», el check acaba de detectar que `schema.sql` no está desplegado — señal útil, no falso positivo (precedente: advertencia 3 de la Fase 8). | URL mal escrita, clave mal rotada, proyecto pausado, **schema sin desplegar**. |
| `supabase_storage` | El bucket `documents_bucket` existe y lista | `storage.from_(bucket).list()` (1 página) en hilo, con el **mismo cliente service-role ya configurado**: el bucket es privado, pero la service-role ya lo accede hoy en `upload/download/remove` (`clients/supabase_storage.py`) — **no hace falta clave adicional para el check**. | Bucket borrado/renombrado, políticas de Storage. |
| `llm` — `ollama` | Servidor arriba y modelo presente | `GET {base_url}/api/tags` con el `httpx.AsyncClient` ya construido — **sin inferencia**; opcionalmente comprobar que `llm_model` aparece en la lista. | Ollama caído, modelo no descargado (`llm_model` ausente). |
| `llm` — `openai`/`anthropic` | Solo coherencia de configuración | `config_only`: la factory ya validó la clave; **no** se hace llamada de inferencia (coste/latencia por arranque, D-3). El primer fallo real se ve en la primera generación, igual que hoy, pero ahora el reporte lo declara. | Clave ausente (ya lo cubría `ConfigurationError`). |
| `embeddings` — `local` | El modelo quedó cargado | La carga **ya ocurre** en el arranque (`embeddings_factory.py:25`): basta con cronometrarla y registrarla; opcional (D-4) un `encode()` de calentamiento con una frase corta. | Sin red ni caché, torch roto, nombre de modelo inexistente. |
| `embeddings` — `openai` | Solo coherencia de configuración | `config_only`, igual que el LLM remoto. | Clave ausente. |

Pasos que se **loguean** pero no son checks (construcción de repos, extractor compuesto,
clustering local, `recover_interrupted_generations` y su conteo de generaciones marcadas):
una línea cada uno con `ms=` y `result=ok|error`.

### 4.3 Cuándo se verifican (regla de inyección)

Los checks solo corren para los componentes que **el propio `lifespan` construyó**. Si un
cliente viene inyectado por parámetro (`create_app(llm_client=...)`, tests, D-F8), no se
verifica — el `lifespan` no sabe si es real. Es la misma frontera que ya usa para
`needs_results` (`main.py:62-63`). Con `PIPELINE_STAGES=stub` no hay componentes externos: solo
quedan los logs de construcción.

### 4.4 Modos de verificación (`config.py`)

```python
startup_checks: Literal["off", "soft", "strict"] = "soft"
startup_check_timeout_seconds: float = Field(default=45.0, gt=0)
```

- `off` — sin verificación de conectividad; solo quedan los logs de construcción por paso.
  Equivale al comportamiento actual + logs.
- `soft` (**default**) — se verifican los componentes, se registran los fallos como `ERROR` con
  `component=` y el servicio **arranca igual** con estado global `degraded`. Racional: en Render,
  si Supabase está caído, preferimos un servicio vivo que *dice* qué tiene roto (via
  `/health/components`) a un contenedor reiniciando en bucle.
- `strict` — cualquier `error` aborta: se loguea un resumen (`Arranque fallido
  componentes_error=supabase_db, llm`) y se lanza `StartupCheckError` con el `StartupReport`
  completo; uvicorn muere con causa identificada. Útil para despliegues que prefieren fail-fast.

Timeout por check: **45 s (elección del usuario, 2026-12-05)**. En el plan gratuito de Render el
arranque en frío es lento (red, DNS, primer TLS desde un contenedor recién creado) y con un
timeout corto marcaríamos `error` a componentes sanos. La regla queda como la pidió: responde
antes de 45 s → `ok`; no responde → entra al flujo del modo (`soft`: servicio arriba en
`degraded` y el fallo reportado con `component=` y `detail`).

Cada verificación se envuelve en `asyncio.wait_for(..., startup_check_timeout_seconds)` y **los
checks corren en paralelo** (`asyncio.gather`): el peor caso añade ~45 s al arranque en total,
no 45 s por componente caído. Un check colgado queda `error` con `detail="timeout"`.

### 4.5 Secuencia de logs de arranque (objetivo)

```text
2026-12-05 10:12:01 INFO ai_service.main Arranque iniciado pipeline_stages=real llm_provider=ollama embeddings_provider=local checks=soft
2026-12-05 10:12:01 INFO ai_service.main Componente construido component=supabase_db ms=310 result=ok
2026-12-05 10:12:01 INFO ai_service.main Componente construido component=supabase_storage bucket=docs_testgen ms=12 result=ok
2026-12-05 10:12:02 INFO ai_service.main Componente construido component=llm provider=ollama ms=8 result=ok
2026-12-05 10:12:14 INFO ai_service.main Componente construido component=embeddings model=all-mpnet-base-v2 ms=12033 result=ok
2026-12-05 10:12:14 INFO ai_service.main Verificación component=supabase_db check=ping ms=95 result=ok
2026-12-05 10:12:14 INFO ai_service.main Verificación component=supabase_storage check=bucket_list ms=140 result=ok
2026-12-05 10:12:14 INFO ai_service.main Verificación component=llm check=ollama_tags ms=41 result=ok detail="llm_model presente"
2026-12-05 10:12:14 INFO ai_service.main Recuperación de arranque generaciones_interrumpidas=0 ms=88
2026-12-05 10:12:14 INFO ai_service.main Servicio iniciado checks=ok:4 ms_total=13010 status=ok
```

Fallo en `soft` (el mapa muestra el culpable y el servicio vive):

```text
… ERROR ai_service.main Verificación component=supabase_db check=ping ms=45000 result=error detail="timeout: SUPABASE_URL no respondió en 45 s"
… ERROR ai_service.main Verificación component=llm check=ollama_tags ms=2103 result=error detail="Ollama no responde en la base_url configurada"
… WARNING ai_service.main Servicio iniciado checks=ok:2 error:2 ms_total=13010 status=degraded
```

Fallo de construcción (cualquier modo) — hoy muere en traceback crudo; con este issue:

```text
… ERROR ai_service.main Arranque fallido en construcción component=embeddings detail="No se pudo cargar el modelo 'all-mpnet-base-v2'" …
Traceback (most recent call last): …
```

### 4.6 Endpoint de diagnóstico

```python
@router.get("/health/components", response_model=StartupReport, operation_id="getHealthComponents")
async def get_health_components(request: Request) -> StartupReport:
    """Reporte del último arranque: estado por componente, latencia y detalle."""
    return request.app.state.startup_report
```

- Devuelve el `StartupReport` **cacheado del arranque** (`app.state.startup_report`): no hace
  red por petición, es barato y siempre disponible.
- `/health` no cambia: sigue siendo el liveness simple que el frontend/monitores usan hoy.
- OpenAPI: nueva operación con su `operation_id` (actualizar `docs/openapi.yaml` si se versiona).
- Re-verificación en vivo (`?refresh=1`): **descartado** (D-5, 2026-12-05). El reporte se
  construye una sola vez, durante el `lifespan`; no hay polling ni re-chequeo por petición.

### 4.7 Mapeo de errores de arranque

| Excepción cruda (hoy) | Se registra como |
|---|---|
| `httpx.ConnectError/ConnectTimeout` (ollama, supabase vía postgrest) | `result=error detail="<clase>: <texto corto>" component=<afectado>` |
| `postgrest`/`StorageApiError` | Igual, con el código HTTP en `detail` |
| `ConfigurationError` (credenciales ausentes/incoherentes) | Igual que hoy (aborta siempre en cualquier modo: es un error de config, no de red). **Ajustado por F9-02** (`issue_f9-02_credenciales_opcionales_arranque.md`): en `soft`, la de las factories de LLM/embeddings degrada el arranque (componente en `error`) en vez de abortar; Supabase y `off`/`strict` siguen abortando |
| Cualquier otra en un paso de construcción | `Arranque fallido en construcción component=<paso>` + se re-lanza (el traceback original se conserva con `logger.exception`) |

`StartupCheckError` (nueva, en `core/errors.py`) **no** hereda de `AppError`: no es una respuesta
HTTP, es la señal de aborto del modo `strict`. Lleva el `StartupReport` adjunto.

### 4.8 Pasos de implementación (orden que mantiene la suite verde)

1. `schemas/common.py`: `ComponentStatus` y `StartupReport` + tests de contrato (tuple, sin
   defaults sorprendentes).
2. `config.py`: `startup_checks` y `startup_check_timeout_seconds`; testear default `soft`.
3. `core/startup_checks.py` (nuevo): runner puro `run_startup_checks(settings, components) ->
   StartupReport`, recibiendo los clientes ya construidos (mismo estilo que las factories: sin
   globals, testeable con fakes). Cada verificación es una función aislada con `wait_for`.
4. `main.py`: envolver cada paso de construcción en un helper que cronometra y loguea
   (`component=… ms=… result=…`); llamar al runner tras construir; guardar
   `app.state.startup_report`; modo `strict` → `StartupCheckError`; fallo de construcción →
   log de componente + re-raise.
5. `api/routes/health.py`: endpoint `/health/components` leyendo `app.state.startup_report`.
6. Tests (§5) y documentación (`README` corto en la sección de operación, `.env.example`).

---

## 5. Archivos que cambian

| Archivo | Qué hacer |
|---|---|
| `ai_service/core/startup_checks.py` | **Crear.** Runner de verificaciones, una función por componente, `asyncio.wait_for` por check. |
| `ai_service/schemas/common.py` | Añadir `ComponentStatus` y `StartupReport` (tuplas, sin secretos). |
| `ai_service/config.py` | Añadir `startup_checks` y `startup_check_timeout_seconds`. |
| `ai_service/core/errors.py` | Añadir `StartupCheckError` (no-`AppError`, solo aborto `strict`). |
| `ai_service/main.py` | Logs de construcción por paso; llamar al runner; `app.state.startup_report`; aborto `strict`. |
| `ai_service/api/routes/health.py` | Añadir `GET /health/components`. |
| `.env.example` | Documentar `STARTUP_CHECKS` y `STARTUP_CHECK_TIMEOUT_SECONDS`. |
| `tests/test_startup_checks.py` | **Crear.** Runner puro con fakes: ok/error/timeout/skip/config_only. |
| `tests/test_main_startup.py` | **Crear.** Lifespan con los fakes del `conftest.py` actual: logs emitidos (`caplog`), `soft` continúa tras error, `strict` aborta con `StartupCheckError`, `stub` no verifica, la recuperación sigue logueando su conteo. |
| `tests/test_health_components.py` | **Crear.** Solo lo nuevo: `/health/components` devuelve el reporte del arranque; sin secretos en el payload. La regresión de `/health` ya existe y no se duplica. |
| `docs/openapi.yaml` | Nueva operación `getHealthComponents` (si el archivo se mantiene sincronizado). |

**No tocar:** `supabase/schema.sql` (salvo que D-2 elija RPC `ping()`), las RPC, el orquestador,
los contratos del pipeline, `/health` existente.

---

## 6. Pruebas

Suite rápida (`python -m pytest -q`) sigue verde; nada de esto necesita Supabase real (los
checks se prueban con fakes que el runner recibe por parámetro).

### 6.1 Runner puro (`test_startup_checks.py`)

| Caso | Resultado esperado |
|---|---|
| Todos los componentes responden | `StartupReport(status="ok", …)` con un `ComponentStatus` por componente. |
| Un check lanza conectividad | Ese componente `error` con `detail` corto; el resto sigue verificándose. |
| Un check cuelga | `wait_for` lo corta en `startup_check_timeout_seconds` (45 s por defecto); `detail="timeout"`. |
| Varios checks simultáneos | Corren en paralelo (`gather`): dos checks de 0.2 s cada uno completan en < 0.3 s. |
| Componente inyectado/fake | No aparece en el reporte (regla §4.3). |
| Modo `off` | Reporte con todos `skipped`; no se llama a ningún cliente. |
| Modo `strict` con un error | Lanza `StartupCheckError` con el reporte adjunto. |
| `config_only` (openai/anthropic) | `status="config_only"` y `detail` explicando que no se llamó al proveedor. |
| Secretos | Ningún `detail`/log contiene la clave de servicio ni API keys (test con valores marca). |

### 6.2 Lifespan (`test_main_startup.py`, fakes inyectados como hoy)

- Arranque con fakes emite la secuencia de logs `component=… result=…` (capurar con `caplog`).
- `recover_interrupted_generations` deja su línea con el conteo (ya la loguea; conservarla).
- Modo `strict` + fake que falla → `StartupCheckError` y NO queda `app.state.startup_report`.
- Modo `soft` + fake que falla → servicio arriba, reporte `degraded`.
- `PIPELINE_STAGES=stub` → sin verificaciones, solo logs de construcción.

### 6.3 Endpoint (`test_health_components.py`)

- `GET /api/v1/health/components` → 200 con `StartupReport` del arranque en curso (fakes
  inyectados; con `startup_checks=off` devuelve el reporte con `skipped`).
- Sin cabecera/cookie especial (D-6): respuesta sin secretos en ningún nivel del JSON.
- Regresión de `/health` ya cubierta por `tests/test_contract.py:39` (contrato contra
  `openapi.yaml`), `tests/test_generations_api.py:32` y `tests/test_http_errors_and_cors.py:28`:
  esos tests no cambian y deben seguir pasando sin edits.

---

## 7. Decisiones (cerradas salvo indicación)

| ID | Decisión | Estado / recomendación |
|---|---|---|
| D-1 | Default `soft` vs `strict` para Render | **Decidido (2026-12-05): `soft`.** Un componente que no responde en el plazo deja el servicio arriba en `degraded`, con el fallo visible en el log y en `/health/components`. |
| D-2 | Ping de Supabase: `select … limit 1` vs RPC `ping()` vs tabla aparte | **Decidido (2026-12-05): `select limit 1` sobre `documents`.** Cero cambios en BD ni migraciones; y si responde «tabla no existe», el check detectó schema sin desplegar (señal útil). RPC `ping()` solo si algún día se quiere desacoplar de las tablas; una tabla dedicada de health es infraestructura extra sin beneficio. |
| D-3 | Verificar OpenAI/Anthropic con llamada real | No: coste/latencia por arranque; `config_only` es honesto y suficiente. |
| D-4 | Calentamiento del modelo local de embeddings | Solo cronometrar la carga; sin `encode()` extra (ahorra segundos de arranque). |
| D-5 | `?refresh=1` para re-verificar en vivo | **Decidido (2026-12-05): no.** Sin polling ni re-chequeo: la verificación ocurre una sola vez, al construirse el `lifespan`; hacerlo por petición consumiría llamadas sin necesidad. |
| D-6 | ¿Proteger `/health/components`? | Dejarlo público mientras no contenga secretos (hoy `/health` ya lo es); si molesta, issue nuevo. |

---

## 8. Riesgos

- **El check de Supabase usa el cliente síncrono** (`asyncio.to_thread`, como los repositorios):
  el `wait_for` externo cancela la espera, no el hilo — aceptable para un ping; documentarlo.
- **Carga del modelo local puede tardar minutos** la primera vez: es el paso más lento del
  arranque; con el log nuevo al menos se ve *qué* está tardando.
- **Arranques en frío de Render (plan gratuito)**: el `lifespan` corre en cada despertar del
  servicio (no solo la primera vez) y el primer arranque de un contenedor es el más lento (carga
  del modelo local incluida). El margen de 45 s por check evita falsos `error` por lentitud del
  free tier; y como los checks van en paralelo, el sobrecoste total del arranque queda acotado
  a ~45 s en el peor caso, no a 45 s por componente.
- **No convertir los checks en health-polling**: el reporte es del arranque y así se queda
  (D-5 decidido); re-verificar por petición o monitorear en continuo exigiría otro issue con
  su propia justificación de coste.
- **`supabase_storage.list()`** puede fallar por políticas aunque el bucket exista: tratarlo como
  componente separado de `supabase_db` para no enmascarar cuál de los dos falla.

---

## 9. Criterios de cierre

- [x] Arrancar con config real produce la secuencia de logs de §4.5 (una línea por paso).
      *Verificado con fakes (`test_main_startup.py`), demo local con fakes y **demo local con
      config real** (revisión 2026-12-05: Supabase real — ping a `documents` y listado del
      bucket —, Ollama local con `llm_model` presente, embeddings locales; secuencia íntegra y
      `Servicio iniciado checks=ok:4 ms_total=8131 status=ok`). La verificación en Render queda
      para el próximo despliegue, donde ese entorno se materializa.*
- [x] Con Supabase caído y `STARTUP_CHECKS=soft`, el backend arranca `degraded` y
      `/health/components` muestra `supabase_db`/`supabase_storage` en `error` con detalle.
      *(con fakes: `test_soft_mode_keeps_service_up_when_a_component_fails`)*
- [x] Con `STARTUP_CHECKS=strict` y un componente caído, el proceso muere con el resumen
      `Arranque fallido componentes_error=…` (no solo el traceback).
      *(con fakes: `test_strict_mode_aborts_without_report`)*
- [x] `GET /api/v1/health` responde igual que antes (regresión cubierta; tests existentes sin edits).
- [x] `GET /api/v1/health/components` existe y su payload no contiene secretos.
- [x] Con Ollama caído y `LLM_PROVIDER=ollama`, el reporte marca `llm` en `error`
      (verificación `/api/tags`, sin inferencia). *(`httpx.MockTransport` en
      `test_startup_checks.py` + demo local contra puerto cerrado)*
- [x] `python -m pytest -q` verde con los tests nuevos de §6; `pytest -m integration` sigue
      siendo opcional y no lo necesita este issue.
- [x] `.env.example` documenta las dos variables nuevas.
- [x] Fila de F9-01 en la tabla índice de `fase9.md` actualizada a ✅ con fecha.
      *(pasada a ✅ por el revisor el 2026-12-05)*

---

## 10. Referencias

| Recurso | Para qué |
|---|---|
| `ai_service/main.py:56-163` | El `lifespan` que se va a instrumentar; única línea de log actual (`:162`). |
| `ai_service/clients/supabase.py` | Creación del cliente: valida presencia, no conectividad. |
| `ai_service/clients/llm_factory.py`, `embeddings_factory.py` | Coherencia de config actual; carga del modelo local (`:25`). |
| `ai_service/services/pipeline_runs.py:186-193` | Primera llamada de red del arranque (recuperación). |
| `ai_service/api/routes/health.py`, `ai_service/schemas/common.py` | `/health` estático que se conserva. |
| `ai_service/core/errors.py` | Taxonomía existente; dónde entra `StartupCheckError`. |
| `ai_service/core/logging.py` | `configure_logging()` que se conserva. |
| `ai_service/pipeline/orchestrator.py:62-114` | Convención de logs `clave=valor` a seguir. |
| `tests/conftest.py` | Patrón de fakes inyectados que usan los tests nuevos. |
| `docs/prompts_fases/Fase 8/fase8.md` | Precedente de gating por entorno (D-F8-2) reutilizable para los modos. |

---

## 11. Estado de implementación

**Fecha:** 2026-12-05 · **Rama:** `revision_fase9` · **Estado:** ✅ revisado y cerrado (2026-12-05; sin merge aún).
Implementado en el orden de §4.8, con la suite verde en cada paso.

### Archivos tocados (solo los de la tabla §5)

| Archivo | Cambio |
|---|---|
| `ai_service/schemas/common.py` | `ComponentStatus` y `StartupReport` (componentes en tupla). |
| `ai_service/config.py` | `startup_checks: off\|soft\|strict = "soft"` y `startup_check_timeout_seconds = 45.0` (`gt=0`). |
| `ai_service/core/errors.py` | `StartupCheckError(report)` (no hereda de `AppError`); mensaje `Arranque fallido componentes_error=…`. |
| `ai_service/core/startup_checks.py` | **Nuevo.** Runner `run_startup_checks(settings, components)`; sondas `supabase_db_check` (`select id from documents limit 1`, D-2), `supabase_storage_check` (`list` de 1 elemento), `ollama_check` (`GET /api/tags` + presencia de `llm_model`), `config_only_component`, `llm_component`, `embeddings_component`; `wait_for` por check y `gather` en paralelo; `add_component`, `summarize`, `describe_error` (tacha secretos y trunca a 200 caracteres). |
| `ai_service/main.py` | Línea `Arranque iniciado …`; helper `_StartupStep` (log `Componente construido component=… ms=… result=ok` o `Arranque fallido en construcción component=…` con traceback y re-raise); `Componente inyectado component=…` para lo inyectado; checks tras construir y antes de la recuperación; `Recuperación de arranque generaciones_interrumpidas=N ms=…`; `app.state.startup_report`; línea final `Servicio iniciado checks=… ms_total=… status=…` (WARNING si `degraded`). |
| `ai_service/api/routes/health.py` | `GET /health/components` (`getHealthComponents`) lee `app.state.startup_report`; `/health` sin cambios. |
| `.env.example` | `STARTUP_CHECKS` y `STARTUP_CHECK_TIMEOUT_SECONDS` documentadas. |
| `docs/openapi.yaml` | Operación `getHealthComponents` y esquemas `ComponentStatus` / `StartupReport` (los tests validan el payload contra ellos). |
| `tests/test_startup_checks.py` | **Nuevo** (25 tests): contratos, defaults, ok/error/timeout/paralelo/off/strict/config_only, secretos, sondas de Ollama (`MockTransport`) y Supabase (fake). |
| `tests/test_main_startup.py` | **Nuevo** (12 tests): logs por paso (`caplog`), conteo de recuperación, soft degradado, strict sin reporte, off, stub sin verificación, fallo de construcción con componente, fallo de recuperación por modo. |
| `tests/test_health_components.py` | **Nuevo** (4 tests): reporte del arranque validado contra `openapi.yaml`, cacheado (sin red por petición), modo `off` con `skipped`, payload sin secretos. |

No se tocó: `supabase/schema.sql`, RPC, orquestador, contratos del pipeline, `/health`,
`services/pipeline_runs.py`, `clients/*`, `tests/conftest.py` ni los tests existentes.

### Output real de pytest

```text
$ python -m pytest -q
........................................................................ [ 90%]
...........................................................              [100%]
635 passed, 15 deselected in 34.00s

$ python -m pytest -q tests/test_startup_checks.py tests/test_main_startup.py tests/test_health_components.py
41 passed in 5.18s
```

Antes del issue: `594 passed, 15 deselected`. No se ejecutó `-m integration/e2e/llm`
(gating de Fase 8, D-F8-3).

### Demo local (fakes, sin servicios reales)

Supabase fake con la base caída y `LLM_PROVIDER=ollama` apuntando a un puerto cerrado
(`STARTUP_CHECK_TIMEOUT_SECONDS=5`):

```text
INFO ai_service.main Arranque iniciado pipeline_stages=real llm_provider=ollama embeddings_provider=local checks=soft
INFO ai_service.main Componente construido component=supabase_db ms=0 result=ok
INFO ai_service.main Componente construido component=supabase_storage bucket=docs_testgen ms=0 result=ok
INFO ai_service.main Componente construido component=llm provider=ollama ms=371 result=ok
INFO ai_service.main Componente inyectado component=embeddings result=ok
INFO ai_service.main Componente inyectado component=clustering result=ok
INFO ai_service.main Componente inyectado component=extractor result=ok
ERROR ai_service.core.startup_checks Verificación component=supabase_db check=ping ms=54 result=error detail="RuntimeError: proyecto pausado"
INFO ai_service.core.startup_checks Verificación component=supabase_storage check=bucket_list ms=54 result=ok detail="bucket=docs_testgen"
ERROR ai_service.core.startup_checks Verificación component=llm check=ollama_tags ms=2099 result=error detail="ConnectError: All connection attempts failed"
INFO ai_service.main Recuperación de arranque generaciones_interrumpidas=0 ms=0
INFO ai_service.main Componente construido component=pipeline stages=real ms=0 result=ok
WARNING ai_service.main Servicio iniciado checks=ok:1 error:2 ms_total=2489 status=degraded
```

### Decisiones aplicadas

- D-1 (`soft` por defecto), D-2 (`select id from documents limit 1`), D-5 (sin `?refresh`):
  implantadas tal cual.
- D-3 (OpenAI/Anthropic `config_only`), D-4 (solo cronometrar la carga del modelo local, sin
  `encode()`), D-6 (endpoint público, sin secretos): según la recomendación de §7, sin desviación.

### Desviaciones respecto al diseño

1. **README no actualizado.** §4.8 paso 6 menciona un README corto, pero `README.md` no está en
   la tabla §5 (vinculante). La documentación operativa quedó en `.env.example` y
   `docs/openapi.yaml`. Si se quiere, se añade en la revisión o en otro issue.
2. **Check de Ollama con un `httpx.AsyncClient` propio y efímero** (misma `LLM_BASE_URL`), no el
   del `OllamaLlmClient`: ese cliente es privado (`_client`) y `clients/ollama_llm.py` está fuera
   de §5. El efecto es el mismo (`GET /api/tags`, sin inferencia); se cierra al terminar.
3. **Modelo ausente en Ollama = `error`** (§4.2 lo dejaba «opcional»): `llm_model` no descargado
   es justo el fallo que la tabla dice detectar. Acepta el tag implícito `:latest`.
4. **Recuperación en modo `soft`.** Para cumplir el criterio «Supabase caído + `soft` → arranca
   `degraded`», un fallo de `recover_interrupted_generations` ya no mata el arranque en `soft`:
   se registra con `component=recovery` y se añade al reporte como componente `recovery` en
   `error`. En `off` y `strict` se registra `Arranque fallido en construcción component=recovery`
   y se re-lanza (comportamiento previo + log).
5. **Agregado con `skipped`.** `degraded` si hay algún `error`, o algún `skipped` en `soft` (§4.1).
   En `off` todos son `skipped` y el agregado queda `ok` (si no, `off` siempre saldría
   `degraded`); el campo `mode` deja claro que no se verificó nada.
6. **Logger de las líneas `Verificación …`**: `ai_service.core.startup_checks` (el runner), no
   `ai_service.main` como en el ejemplo de §4.5. El resto de líneas sí salen de `ai_service.main`.
7. **Componentes inyectados** dejan la línea `Componente inyectado component=… result=ok` (sin
   `ms=`), para que el mapa de logs muestre todos los pasos aunque no se construyan.
8. **Detalle de timeout**: `timeout: sin respuesta en 45 s` (empieza por `timeout`, como pide
   §6.1, y lleva el plazo como el ejemplo de §4.5).
9. **Secretos**: además de no incluirlos nunca, `describe_error` tacha (`***`) los valores de
   `SUPABASE_SERVICE_ROLE_KEY`, `LLM_API_KEY` y `EMBEDDINGS_API_KEY` si un mensaje de excepción
   los arrastra. El traceback de `logger.exception` en un fallo de construcción se conserva sin
   tachar (§4.7 pide conservarlo).
10. **`ComponentStatus` en `openapi.yaml`** declara los cuatro campos como `required` (con
    `latency_ms`/`detail` nulables), porque Pydantic siempre los serializa.

### Hallazgos fuera de alcance (candidatos a F9-02, no arreglados aquí)

- **`PIPELINE_STAGES=stub` sin inyección sigue construyendo Supabase y las factories de LLM y
  embeddings** (incluida la carga del modelo local). Siguiendo §4.3 al pie de la letra, en `stub`
  no se verifica nada, aunque Supabase sí se use para generaciones/documentos; el log lo indica
  (`Verificación omitida pipeline_stages=stub componentes=N`). Valorar verificar Supabase también
  en `stub` y/o no construir LLM/embeddings que las etapas stub no usan.
- **`recover_interrupted_generations` solo registra una línea por generación**, no el conteo; el
  conteo se registra ahora desde `main.py` sin tocar `services/pipeline_runs.py`.
- **Logs en consola de Windows**: los acentos salen mal en la consola cp1252 (`Verificaci�n`);
  es cosa de la consola, no del formato, pero conviene tenerlo en cuenta con `LOG_LEVEL`
  (semillero §6).

### Revisión y cierre (2026-12-05)

Revisión en sesión nueva contra este `.md` (flujo §2 de la fase); todo verificado en vivo, no
solo leído.

- Suite rápida re-ejecutada: `635 passed, 15 deselected` (coincide con lo declarado arriba; +41
  tests respecto de los 594 previos al issue).
- Diff del commit `99d6ed0`: solo los archivos de la tabla §5 más los dos docs de la fase;
  ningún «No tocar» en el diff (regresión de `/health` intacta, tests existentes sin edits).
- Demo con config real (local): arranque completo con Supabase real (ping `documents` ok,
  bucket `docs_testgen` listado), Ollama en 11434 con `llm_model` presente y modelo local de
  embeddings cargado; secuencia de §4.5 íntegra, final `Servicio iniciado checks=ok:4
  ms_total=8131 status=ok`; `GET /api/v1/health` responde igual que antes y
  `GET /api/v1/health/components` devuelve el reporte sin secretos (0 coincidencias de la
  clave de servicio en el payload).
- Desviaciones 1–10 de «Desviaciones respecto al diseño»: aceptadas por el revisor.
- Pendiente inherente al entorno: confirmar la secuencia en Render en el próximo despliegue.

Cierre: fila de `fase9.md` §3 pasada a ✅ (2026-12-05). Los hallazgos fuera de alcance pasan al
semillero §6 de `fase9.md`.
