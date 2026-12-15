# Issue F9-02 — Credenciales del LLM/embeddings ausentes: degradar el arranque en `soft`

> **Estado:** ✅ revisado y cerrado (2026-12-15): revisión de cierre del agente + confirmación del responsable — ver «Estado de implementación» al final.
> **Prioridad:** alta — el despliegue real en Render muere hoy por esto.
> **Depende de:** F9-01 (hereda el mapa de logs de arranque, el `StartupReport` y los modos
> `off/soft/strict`; su fila de §4.7 «aborta siempre» se ajusta aquí, cita hacia atrás).
> **Tipo:** operación / arranque. No cambia contratos del pipeline ni la base de datos.

---

## Qué hay que hacer (resumen ejecutivo)

El despliegue en Render murió al arrancar porque la API key del proveedor LLM no existe
todavía (calibración con Ollama local; la API de pago entra al final, para el experimento).
La clave «puede haber o no haber al inicio», pero hoy su ausencia aborta el arranque en
cualquier modo: `LlmClientFactory` lanza `ConfigurationError` en el `lifespan`, el log deja
la línea `Arranque fallido en construcción component=llm` (F9-01) y el proceso muere —
llevándose por delante endpoints que no necesitan LLM (subida de documentos, `/health`).

La tarea: en `STARTUP_CHECKS=soft` (default), una `ConfigurationError` de las factories de
LLM/embeddings **degrada** el arranque en vez de abortarlo. El servicio queda vivo y
`degraded`, `/health/components` declara qué falta con el mensaje exacto, y la primera
generación falla en P2 (o P3) con el fallo del proveedor — igual que si el proveedor estuviera
caído. `strict` y `off` conservan el aborto, y las factories siguen lanzando igual: fail-fast
donde importa (experimento, desarrollo local, tests) sin tocar una línea de las etapas.

---

## 1. Contexto del problema (estado actual del código)

- `main.py:158-163` — el `lifespan` construye el LLM con `LlmClientFactory.create` dentro de
  `_StartupStep`; si lanza, el paso registra `Arranque fallido en construcción component=llm`
  con traceback (F9-01 §4.7) y **se re-lanza**: el proceso muere. Lo mismo para embeddings en
  `main.py:169-177`.
- `llm_factory.py:65-68` — `LLM_API_KEY` ausente con `openai`/`anthropic` lanza
  `ConfigurationError`; `llm_factory.py:54` — `LLM_BASE_URL` ausente con `ollama`, igual.
- `embeddings_factory.py:45-48` — `EMBEDDINGS_API_KEY` ausente con `EMBEDDINGS_PROVIDER=openai`.
- `config.py:47` — `startup_checks=soft` por defecto, cuyo contrato documentado (F9-01 §4.4)
  es «el servicio arranca aunque algo falle y lo reporta en `/health/components`
  (`degraded`)». Hoy eso solo cubre fallos de **verificación** (red tras construir); los
  fallos de **construcción por credenciales** abortan siempre — así lo decidió la fila de
  F9-01 §4.7: «aborta siempre en cualquier modo: es un error de config, no de red».
- F9-01 §4.2 ya anotaba el hueco: «Clave ausente (ya lo cubría `ConfigurationError`)». En
  local ese fail-fast es correcto y se conserva; en el despliegue mata el servicio entero por
  un componente que solo usan P2/P6 (y P3 los embeddings remotos).

Despliegue real afectado (Render + Supabase + Vercel): `LLM_PROVIDER` remoto sin su API key
(en cualquiera de las dos variantes, OpenAI o Anthropic — la clave se crea al final). El
frontend y la subida/listado de documentos no tocan el LLM; hoy ese despliegue no levanta.

### Qué SÍ existe y se conserva

- F9-01 completo: mapa de logs por paso, `StartupReport`/`ComponentStatus`, modos
  `off/soft/strict`, `describe_error` (secretos tachados), `/health/components`.
- Las factories como punto único de validación proveedor↔credenciales (R-FA-5): **siguen
  lanzando `ConfigurationError`**; nadie más valida.
- `pipeline_stages=stub` para tests del orquestador (sin este issue no arrancaba sin clave
  tampoco, porque igualmente construía las factories — hallazgo del semillero de `fase9.md`).

---

## 2. Objetivos medibles

1. `LLM_PROVIDER=openai|anthropic` sin `LLM_API_KEY` y `STARTUP_CHECKS=soft`: el servicio
   **arranca** `degraded`; `GET /api/v1/health/components` declara `llm` en `error` con
   detail `ConfigurationError: LLM_API_KEY es obligatoria…` (sin secretos).
2. Ídem para `EMBEDDINGS_PROVIDER=openai` sin `EMBEDDINGS_API_KEY` (componente `embeddings`)
   y para `LLM_PROVIDER=ollama` sin `LLM_BASE_URL` (componente `llm`).
3. Una generación con el LLM sin configurar **falla en P2, no en el arranque**: stage `p2`
   `failed` con `error_code=LLM_UNAVAILABLE` (el contrato HTTP no cambia) y el log de P2
   deja `code=LLM_NOT_CONFIGURED`.
4. `STARTUP_CHECKS=strict` u `off` sin clave: el arranque **aborta igual que hoy**
   (`ConfigurationError` con su línea `Arranque fallido en construcción component=llm`).
5. Las factories no cambian: `test_factory_requires_api_key` y `test_factory_builds_each_provider`
   siguen verdes sin editarlos.
6. Suite rápida verde tras el cambio.

---

## 3. Alcance

### Dentro del alcance

- Los pasos `llm` y `embeddings` del `lifespan` (`main.py`): capturar su `ConfigurationError`
  y aplicarle la política de modo (`soft` degrada; `off`/`strict` re-lanzan).
- Clientes de reserva (`UnconfiguredLlmClient`, `UnconfiguredEmbeddingsClient`) que cumplen
  los puertos y lanzan al usarse, con dos subtipos de error propios (`LLM_NOT_CONFIGURED`,
  `EMBEDDINGS_NOT_CONFIGURED`) para que el log de la etapa diga la causa.
- Componente `error` en el `StartupReport` (reusa `KnownComponent`; sin estados nuevos).
- Documentación operativa: `README.md`, `.env.example`, `docs/llm_client_design.md` y la
  fila §4.7 de F9-01 (nota de ajuste hacia atrás).

### Fuera del alcance

- **Las factories** (`llm_factory.py`, `embeddings_factory.py`): siguen lanzando
  `ConfigurationError`; la política vive en `main.py`, junto al resto de decisiones de modo.
- **P2/P3 y sus contratos** (D-F9-3): no se tocan. El stage sigue fallando con
  `LLM_UNAVAILABLE`/`EMBEDDING_PROVIDER_UNAVAILABLE`; el código distintivo solo aparece en
  logs y en `details` interno, no en el payload HTTP.
- **Supabase sin credenciales**: sigue abortando en cualquier modo — sin base de datos no hay
  servicio que exponer; no hay «degradado» útil.
- **`LLM_MODEL` ausente con `PIPELINE_STAGES=real`** (`main.py:247`, `build_real_stages`):
  sigue abortando; es configuración de las etapas (sus prompts), no una credencial externa.
  El despliegue debe seguir definiéndola.
- Reintentos selectivos («no reintentar si es config»): el cliente de reserva recibe el mismo
  trato que un proveedor caído; son llamadas instantáneas sin red.

---

## 4. Diseño

### 4.1 Política única de credenciales ausentes (D-1)

Un helper en `main.py`, `_degraded_detail_or_raise(settings, component, exc, secrets)`,
decide una sola vez la política: si `startup_checks != "soft"` re-lanza (aborto de F9-01
§4.7 intacto); si es `soft`, registra `Arranque degradado component=<c> detail="<…>"` y
devuelve el detail (ya tachado por `describe_error`). Los pasos `llm` y `embeddings` lo
envuelven en `try/except ConfigurationError`; cualquier otra excepción sigue su curso
abortado como hoy.

### 4.2 Clientes de reserva (`ai_service/clients/unconfigured.py`, nuevo)

Construidos por `main.py` cuando el helper devuelve un detail. Implementan los puertos por
duck typing (R-AP-3): `complete`/`embed` lanza el subtipo con el detail recibido; `aclose` es
no-op (sin conexiones). P2/P6/P3 los tratan como a cualquier proveedor caído: reintentan y
fallan la etapa con su código de stage.

### 4.3 Subtipos de error (`core/errors.py`, D-3)

`LlmNotConfiguredError` (code `LLM_NOT_CONFIGURED`) y `EmbeddingsNotConfiguredError` (code
`EMBEDDINGS_NOT_CONFIGURED`), subtipos de `LlmError`/`EmbeddingsError`. Así el log de reintentos
de la etapa (`P2 fallo del LLM … code=LLM_NOT_CONFIGURED`) nombra la causa sin tocar P2: el
código de stage sigue siendo `LLM_UNAVAILABLE` (valor existente del contrato).

### 4.4 Reporte y agregado (D-2)

En el arranque degradado se añade al reporte un `KnownComponent(check="config")` con
`ComponentStatus(name="llm"|"embeddings", status="error", detail=<detail>)` vía el helper
`config_error_component` de `startup_checks.py` (simétrico a `config_only_component`). El
agregado existente (`_aggregate`) ya marca `degraded` cualquier `error`; `/health/components`
lo expone sin cambios de esquema.

### 4.5 Secuencia de logs objetivo (soft, sin `LLM_API_KEY`)

```
… ERROR ai_service.main Arranque fallido en construcción component=llm provider=openai ms=2 result=error detail="ConfigurationError: LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai." …
… WARNING ai_service.main Arranque degradado component=llm detail="ConfigurationError: LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai."
… ERROR ai_service.core.startup_checks Verificación component=llm check=config ms=- result=error detail="ConfigurationError: LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai."
… WARNING ai_service.main Servicio iniciado checks=llm:error:1 ms_total=… status=degraded
```

La primera línea es la de F9-01 (diagnóstico del fallo, traceback conservado); la segunda
declara la política aplicada. En `strict`/`off` solo aparece la primera y el proceso muere.

### 4.6 Pasos de implementación

1. `core/errors.py`: los dos subtipos.
2. `clients/unconfigured.py` (nuevo): los dos clientes de reserva.
3. `core/startup_checks.py`: `config_error_component`.
4. `main.py`: helper `_degraded_detail_or_raise` + `try/except` en los pasos `llm` y
   `embeddings` (el `closers.push_async_callback` queda después del try: cubre cliente real y
   reserva; en aborto no hay nada que cerrar).
5. Tests (§6) y documentación operativa (§5).

> **Nota de handoff (2026-12-07):** este diseño se validó con un prototipo local antes de
> entregar el issue (suite 644 verde y arranque real degradado con `LLM_PROVIDER=openai`
> sin clave: secuencia de logs de §4.5 íntegra y `/health/components` sin secretos). El
> prototipo se revirtió: la implementación parte de cero sobre este documento.

---

## 5. Archivos que cambian

| Archivo | Cambio |
|---|---|
| `ai_service/main.py` | Helper de política + `try/except ConfigurationError` en los pasos `llm`/`embeddings` del `lifespan`; `import` de `ConfigurationError` y `config_error_component` |
| `ai_service/clients/unconfigured.py` | **Nuevo.** `UnconfiguredLlmClient`, `UnconfiguredEmbeddingsClient` |
| `ai_service/core/errors.py` | `LlmNotConfiguredError`, `EmbeddingsNotConfiguredError` |
| `ai_service/core/startup_checks.py` | Helper `config_error_component` (simétrico a `config_only_component`) |
| `tests/test_main_startup.py` | 3 tests: soft degradado (llm y embeddings), aborto en off/strict |
| `tests/test_stages_wiring.py` | 1 test e2e: generación real sin LLM configurado → falla en P2; `real_client_factory` gana `inject_llm` |
| `tests/test_llm_clients.py`, `tests/test_embeddings_clients.py` | Tests unitarios de los clientes de reserva (lanzan al usar; `aclose` no-op). Además, los dos tests existentes que fijaban el aborto (`test_app_startup_fails_without_llm/embeddings_configuration`) se parametrizan a `off`/`strict`: el aborto sigue, pero ya no en `soft` |
| `README.md` | §«Requisitos del cliente LLM»: obligatoria para generar, opcional para arrancar (`soft`) |
| `.env.example` | Comentarios de `LLM_API_KEY`/`EMBEDDINGS_API_KEY` al mismo tenor |
| `docs/llm_client_design.md` | Nota «Implementado»: la factory sigue lanzando; quién la tolera y desde cuándo |
| `docs/prompts_fases/Fase 9/issue_f9-01_diagnostico_arranque.md` | Nota en la fila §4.7 apuntando a este issue |

**No tocar:** `llm_factory.py`, `embeddings_factory.py`, `pipeline/stages/*`,
`schemas/*` (ni `openapi.yaml`: no cambia el contrato HTTP), `clients/supabase*.py`,
`api/routes/health.py`, frontend.

---

## 6. Pruebas

Suite rápida (nada gated):

1. `test_main_startup.py::test_llm_without_api_key_starts_degraded_in_soft_mode` — app real
   sin LLM inyectado (`llm_provider="openai"`, sin key): arranca, `/health` ok, reporte
   `degraded` con `llm` en `error` y detail exacto; líneas `Arranque fallido en construcción
   component=llm`, `Arranque degradado component=llm` y `Servicio iniciado … status=degraded`
   (WARNING).
2. `test_main_startup.py::test_remote_embeddings_without_api_key_starts_degraded_in_soft_mode`
   — ídem con `embeddings_provider="openai"` sin key (LLM inyectado): componente `embeddings`.
3. `test_main_startup.py::test_llm_without_api_key_aborts_outside_soft_mode` — parametrizado
   `off`/`strict`: `pytest.raises(ConfigurationError)` y la línea F9-01 en el log.
4. `test_stages_wiring.py::test_generation_with_unconfigured_llm_fails_at_p2` — e2e con
   `real_client_factory(..., inject_llm=False)`: generación `failed`, `p2` `failed`
   `error_code=LLM_UNAVAILABLE`, `p3`–`p7` `pending`, y `code=LLM_NOT_CONFIGURED` en el log
   de P2. (P2 reintenta 3 veces sin red: ~3 s de sleeps con el delay por defecto.)
5. `test_llm_clients.py` / `test_embeddings_clients.py` — el cliente de reserva lanza
   `LlmNotConfiguredError`/`EmbeddingsNotConfiguredError` con el detail en el primer uso, y
   `aclose()` no hace nada. Los dos tests existentes
   `test_app_startup_fails_without_llm/embeddings_configuration` se parametrizan a
   `off`/`strict`: fijaban el aborto incondicional, que ahora solo ocurre fuera de `soft`.

---

## 7. Decisiones (cerradas por el responsable al pedir el issue; revisables)

- **D-1 — `soft` degrada ante credenciales ausentes del LLM/embeddings; `off`/`strict`
  abortan como hoy.** Es la semántica ya documentada de `soft` extendida a la construcción;
  el caso real es el despliegue cuya clave «puede haber o no haber al inicio». Recomendación:
  sí.
- **D-2 — El fallo se reporta como componente `error` del `StartupReport`**, no como estado
  nuevo ni endpoint nuevo: `/health/components` ya es la superficie de diagnóstico (F9-01).
  Recomendación: sí.
- **D-3 — Cliente de reserva + subtipos de error**, en vez de construir el cliente de forma
  perezosa (lazy) al primer uso: conserva «quien construye, cierra» (R-FA-7), los tiempos de
  construcción en el log de arranque y aísla la política en `main.py`. Los subtipos hacen
  visible la causa en el log de la etapa sin tocar P2/P3. Recomendación: sí.
- **D-4 — Supabase y `LLM_MODEL` siguen abortando siempre.** Sin base no hay servicio; sin
  `LLM_MODEL` no se construyen las etapas reales. Recomendación: sí.
- **D-5 — La documentación operativa declara «obligatoria para generar, opcional para
  arrancar (soft)».** Recomendación: sí.

---

## 8. Riesgos

- **Degradado inadvertido**: un servicio vivo sin LLM puede pasar desapercibido si nadie
  mira `/health/components`. Mitigado: el arranque siempre deja la línea final WARNING
  `status=degraded` (visible en el log de Render) y la generación falla con `LLM_UNAVAILABLE`
  + `code=LLM_NOT_CONFIGURED` en logs.
- **Confusión con fallo de red**: el detail siempre empieza por `ConfigurationError:`, a
  diferencia de los fallos de verificación (`httpx.ConnectError…`, timeouts).
- **Retries «inútiles»** sobre el cliente de reserva (3 llamadas instantáneas, ~3 s con delay
  por defecto): aceptado a cambio de no añadir lógica de reintento selectivo a las etapas.
- **Falso verde en el despliegue**: el servicio puede quedar `ok` con `off` y sin clave
  (no verifica nada) — comportamiento ya documentado de `off`, sin cambio aquí.

---

## 9. Criterios de cierre

- [x] Objetivos 1–4 cubiertos por los tests de §6 (suite rápida verde).
- [x] `test_factory_requires_api_key` y `test_factory_builds_each_provider` sin editar.
- [x] Demo con config real menos LLM key: arranque local con `LLM_PROVIDER=openai` y
      `LLM_API_KEY` vacía → servicio arriba `degraded`, `/health/components` con `llm`
      `error` y sin secretos en el payload.
- [x] `README.md`, `.env.example` y `docs/llm_client_design.md` dicen lo mismo que el código.
- [x] Nota de ajuste en F9-01 §4.7. La fila de §3 de `fase9.md` (creada junto a este issue)
      pasa a 🟡 junto con la cabecera, y «Estado de implementación» queda al final con el
      output real de pytest (workflow §2 de la fase).
- [x] Ningún archivo del «No tocar» en el diff.

---

## 10. Referencias

| Ref | Qué |
|---|---|
| F9-01 §4.4/§4.7 | Modos `off/soft/strict` y la fila «aborta siempre» que este issue ajusta |
| `main.py:158-177` | Pasos `llm`/`embeddings` del `lifespan` donde vive el cambio |
| `llm_factory.py:54,65-68`, `embeddings_factory.py:45-48` | Los `ConfigurationError` de credenciales (no se tocan) |
| `fase9.md` §2/§5 | Workflow de issues y plantilla; D-F9-3 (sin cambios de contrato) |
| `docs/llm_client_design.md` §Factory | Rol validador de la factory, conservado |

---

## Estado de implementación

**Fecha:** 2026-12-08 · **Estado:** ✅ revisado y cerrado (2026-12-15; revisión de cierre del agente + confirmación del responsable).

### Archivos tocados (todos de la tabla §5; nada del «No tocar»)

| Archivo | Qué se hizo |
|---|---|
| `ai_service/main.py` | `_degraded_detail_or_raise(settings, component, exc, secrets)` (D-1): fuera de `soft` re-lanza; en `soft` registra `Arranque degradado component=<c> detail="…"` y devuelve el detail tachado. Pasos `llm` y `embeddings` envueltos en `try/except ConfigurationError` → cliente de reserva + `config_error_component`; el `else` conserva `llm_component`/`embeddings_component`. `closers.push_async_callback` quedó después del `try` (cubre real y reserva). Imports de `ConfigurationError` y `config_error_component`. |
| `ai_service/clients/unconfigured.py` | **Nuevo.** `UnconfiguredLlmClient` / `UnconfiguredEmbeddingsClient`: lanzan el subtipo con el detail en cada uso; `aclose` no-op. |
| `ai_service/core/errors.py` | `LlmNotConfiguredError(LlmError)` code `LLM_NOT_CONFIGURED`; `EmbeddingsNotConfiguredError(EmbeddingsError)` code `EMBEDDINGS_NOT_CONFIGURED`. |
| `ai_service/core/startup_checks.py` | `config_error_component(name, detail)` → `KnownComponent(check="config", status=error)`. |
| `tests/test_main_startup.py` | `test_llm_without_api_key_starts_degraded_in_soft_mode` (parametrizado openai/anthropic/ollama), `test_remote_embeddings_without_api_key_starts_degraded_in_soft_mode`, `test_llm_without_api_key_aborts_outside_soft_mode[off/strict]`. |
| `tests/test_stages_wiring.py` | `real_client_factory(..., inject_llm=True)` + `test_generation_with_unconfigured_llm_fails_at_p2`. |
| `tests/test_llm_clients.py`, `tests/test_embeddings_clients.py` | Unitarios de los clientes de reserva; `test_app_startup_fails_without_llm/embeddings_configuration` parametrizados a `off`/`strict` (única edición sobre tests existentes). `test_factory_requires_api_key` y `test_factory_builds_each_provider` sin editar. |
| `README.md`, `.env.example`, `docs/llm_client_design.md` | «Obligatoria para generar, opcional para arrancar (`soft`)» (D-5); nota «Implementado (F9-02)» en §Factory del diseño. |
| `issue_f9-01_diagnostico_arranque.md` | Nota «Ajustado por F9-02» en la fila `ConfigurationError` de §4.7. |

### Output real de pytest

Suite rápida completa (`python -m pytest -q`, desde `backend/`):

```
646 passed, 15 deselected in 24.00s
```

(+11 respecto de los 635 de F9-01: 5 nuevos en `test_main_startup.py`, 1 en `test_stages_wiring.py`, 2 unitarios de reserva, y +2 por parametrizar los dos tests de aborto existentes.)

Tests de este issue y de la factory (`-v`, filtrados):

```
tests/test_main_startup.py::test_llm_without_api_key_starts_degraded_in_soft_mode[openai-LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai.] PASSED
tests/test_main_startup.py::test_llm_without_api_key_starts_degraded_in_soft_mode[anthropic-LLM_API_KEY es obligatoria cuando LLM_PROVIDER=anthropic.] PASSED
tests/test_main_startup.py::test_llm_without_api_key_starts_degraded_in_soft_mode[ollama-LLM_BASE_URL es obligatoria cuando LLM_PROVIDER=ollama.] PASSED
tests/test_main_startup.py::test_remote_embeddings_without_api_key_starts_degraded_in_soft_mode PASSED
tests/test_main_startup.py::test_llm_without_api_key_aborts_outside_soft_mode[off] PASSED
tests/test_main_startup.py::test_llm_without_api_key_aborts_outside_soft_mode[strict] PASSED
tests/test_stages_wiring.py::test_generation_with_unconfigured_llm_fails_at_p2 PASSED
tests/test_llm_clients.py::test_factory_builds_each_provider PASSED
tests/test_llm_clients.py::test_factory_requires_api_key[openai] PASSED
tests/test_llm_clients.py::test_factory_requires_api_key[anthropic] PASSED
tests/test_llm_clients.py::test_app_startup_fails_without_llm_configuration[off] PASSED
tests/test_llm_clients.py::test_app_startup_fails_without_llm_configuration[strict] PASSED
tests/test_llm_clients.py::test_unconfigured_llm_client_raises_on_use_and_closes_as_noop PASSED
tests/test_embeddings_clients.py::test_app_startup_fails_without_embeddings_configuration[off] PASSED
tests/test_embeddings_clients.py::test_app_startup_fails_without_embeddings_configuration[strict] PASSED
tests/test_embeddings_clients.py::test_unconfigured_embeddings_client_raises_on_use_and_closes_as_noop PASSED
```

### Demo con config real (§9)

`.env` local real (Supabase + embeddings locales) con `LLM_PROVIDER=openai`, `LLM_API_KEY=` y
`PIPELINE_STAGES=real`, arrancado con `uvicorn ai_service.main:app`. Líneas del servicio
(se omiten traceback y logs de Hugging Face):

```
INFO ai_service.main Arranque iniciado pipeline_stages=real llm_provider=openai embeddings_provider=local checks=soft
INFO ai_service.main Componente construido component=supabase_db ms=303 result=ok
INFO ai_service.main Componente construido component=supabase_storage bucket=docs_testgen ms=0 result=ok
ERROR ai_service.main Arranque fallido en construcción component=llm provider=openai ms=3466 result=error detail="ConfigurationError: LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai."
WARNING ai_service.main Arranque degradado component=llm detail="ConfigurationError: LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai."
INFO ai_service.main Componente construido component=embeddings provider=local model=all-mpnet-base-v2 ms=78928 result=ok
INFO ai_service.main Componente construido component=clustering algorithm=hdbscan ms=585 result=ok
INFO ai_service.main Componente construido component=extractor ms=0 result=ok
ERROR ai_service.core.startup_checks Verificación component=llm check=config ms=- result=error detail="ConfigurationError: LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai."
INFO ai_service.core.startup_checks Verificación component=embeddings check=model_load ms=78928 result=ok detail="modelo cargado: all-mpnet-base-v2"
INFO ai_service.core.startup_checks Verificación component=supabase_storage check=bucket_list ms=1111 result=ok detail="bucket=docs_testgen"
INFO ai_service.core.startup_checks Verificación component=supabase_db check=ping ms=2334 result=ok detail=""
INFO ai_service.main Recuperación de arranque generaciones_interrumpidas=0 ms=228
INFO ai_service.main Componente construido component=pipeline stages=real ms=2 result=ok
WARNING ai_service.main Servicio iniciado checks=ok:3 error:1 ms_total=88095 status=degraded
```

`GET /api/v1/health` → `{"status":"ok"}`. `GET /api/v1/health/components` → `status=degraded`,
`supabase_db`/`supabase_storage`/`embeddings` en `ok` y
`{"name":"llm","status":"error","latency_ms":null,"detail":"ConfigurationError: LLM_API_KEY es obligatoria cuando LLM_PROVIDER=openai."}`.
Comprobado por script que ningún valor `*KEY*` del `.env` aparece en el payload. La secuencia
coincide con §4.5.

### Desviaciones y observaciones

- **Test 1 parametrizado** a `openai`/`anthropic`/`ollama` (sin `LLM_BASE_URL`): cubre en un
  solo test el caso Ollama del objetivo 2, que §6 no listaba aparte.
- **Paso `embeddings`**: el `_StartupStep` se instancia antes del `try` (en vez de `with … as
  step`) para poder leer `step.ms` en el `else`; el comportamiento y el log son los mismos.
- **Observación (sin cambio):** con `PIPELINE_STAGES=stub` el lifespan no verifica nada
  (F9-01 §4.3), así que el `config_error_component` se descarta y el reporte puede quedar `ok`
  aunque falte la clave. Las etapas stub no usan el LLM, así que no tiene efecto funcional;
  conviene tenerlo presente junto al hallazgo de `stub` del semillero §6 de `fase9.md`.
- El e2e de P3 sin embeddings configurados no se añadió (no lo pide §6); lo cubren el
  unitario del cliente de reserva y el subtipo de `EmbeddingsError`.
