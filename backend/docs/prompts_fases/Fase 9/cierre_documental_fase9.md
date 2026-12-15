# Cierre documental — Fase 9 (operación y observabilidad del servicio)

> **Estado:** ✅ cerrada (2026-12-15). Los 5 issues de la fase están revisados y cerrados:
> F9-01 … F9-05. Ver la tabla índice en [`fase9.md`](fase9.md) §3.
> **Alcance:** issues de la Fase 9 (§3 de `fase9.md`), backend desplegado en Render + Supabase.
> **Suite rápida al cierre:** 799 passed, 15 deselected (output declarado en F9-05 §11,
> 2026-12-14; este cierre documental no re-ejecuta la suite).

---

## 1. Issues y estado

| ID | Tema | Implementado | Cerrado | Evidencia principal |
|---|---|---|---|---|
| F9-01 | Diagnóstico de arranque: log por paso, verificación de componentes y `/health/components`; modos `off/soft/strict` | 2026-12-05 | 2026-12-05 | 635 passed; demo local con Supabase + Ollama + embeddings y payload sin secretos (§11 del issue) |
| F9-02 | Credenciales LLM/embeddings opcionales al arrancar: en `soft` degradan en vez de abortar | 2026-12-08 | 2026-12-15 | 646 passed; arranque local con `LLM_API_KEY` vacía → servicio `degraded` con `llm=error` sin secretos |
| F9-03 | Despliegue en Render sin torch: embeddings por entorno + `requirements-render.txt` y build liviano | 2026-12-09 | 2026-12-15 | 744 passed (+16 de `test_requirements_render.py`); pasos del dashboard de Render aplicados por el responsable |
| F9-04 | Pre-flight de arranque: vacía ≡ ausente uniforme y reporte legible de todos los fallos en un bloque | 2026-12-09 | 2026-12-10 | 757 passed (+13 de `test_preflight_config.py`); demos de compuertas 1 y 3; Render confirmado |
| F9-05 | Cancelación de generaciones en curso: estado `cancelled`, `POST /generations/{id}/cancel`, corte cooperativo y persistencia parcial | 2026-12-14 | 2026-12-15 | 799 passed; DDL aplicado en Supabase (confirmado 2026-12-15) |

Notas de cierre:

- Los issues F9-01 y F9-04 se cerraron en sus fechas; F9-02, F9-03 y F9-05 se cerraron el
  2026-12-15 tras la revisión de cierre y la confirmación del responsable sobre los pasos
  manuales que no viven en el repo.
- F9-05 deja anotado que los tests de integración (`-m integration`) no se corrieron porque
  golpean Supabase real; la suite rápida declarada es 799 passed.

---

## 2. Qué se implementó

### F9-01 — Diagnóstico de arranque

- `StartupReport` y verificación por componentes (Supabase, bucket, LLM, embeddings) con
  modos `off/soft/strict`.
- Logs de arranque por paso en formato `clave=valor` y endpoint
  `GET /api/v1/health/components` (sin secretos en el payload); `/health` se mantiene como
  liveness.
- Sin polling continuo de componentes: la verificación ocurre una vez por arranque (D-5).

### F9-02 — Credenciales opcionales al arrancar

- Clientes de reserva `UnconfiguredLlmClient` / `UnconfiguredEmbeddingsClient` y errores
  `LLM_NOT_CONFIGURED` / `EMBEDDINGS_NOT_CONFIGURED`.
- En `soft`, la ausencia de credenciales deja el componente en `error` de configuración y el
  servicio arranca `degraded`; fuera de `soft` se mantiene el aborto.
- `README.md`, `.env.example` y `docs/llm_client_design.md` actualizados con la regla
  «obligatoria para generar, opcional para arrancar».

### F9-03 — Embeddings por entorno y build liviano en Render

- `backend/requirements-render.txt` (núcleo runtime sin `sentence-transformers`/torch ni deps
  de tests) y guard offline `tests/test_requirements_render.py`.
- Proveedor de embeddings por entorno (`EMBEDDINGS_PROVIDER`, `EMBEDDINGS_API_KEY`,
  `EMBEDDINGS_MODEL`) con default local intacto; `README.md` documenta los dos archivos de
  dependencias y la regla de no comparar vectores 768/1536.
- Pasos manuales en Render aplicados por el responsable: variables de entorno, verificación de
  `FRONTEND_ORIGINS`/`STARTUP_CHECKS=soft` y build command
  `pip install -r requirements-render.txt`.

### F9-04 — Pre-flight de arranque

- `preflight.py` y reporte único de configuración (variables faltantes/inválidas y aviso de
  origins) antes de los checks de arranque; vacía ≡ ausente para las variables tolerantes.
- Tests en `tests/test_preflight_config.py`; sin cambios en contratos de pipeline.

### F9-05 — Cancelación de generaciones

- Estado terminal `cancelled` en generaciones y etapas; `cancelled_at` como intención;
  `POST /api/v1/generations/{id}/cancel` (202/404/409) e idempotencia.
- Corte cooperativo antes de P1, entre etapas y en los bucles de P2/P3/P6; persistencia
  parcial de P2/P6 y `summary` parcial; `StageCancelled` y `PipelineCancelled`; recuperación de
  arranque que distingue canceladas de interrumpidas.
- `schema.sql` (bloque «F9-05») y `openapi.yaml` actualizados; frontend d-05 mapeó `cancelled`
  y añadió la acción «Cancelar».

---

## 3. Evidencia y verificaciones

- **Suite rápida (declarada en cada issue):** 635 (F9-01) → 646 (F9-02) → 744 (F9-03) → 757
  (F9-04) → 799 passed, 15 deselected (F9-05).
- **Demos y revisiones en vivo:** documentadas en el §11 de cada issue (arranque local con
  config real, demos de compuertas de pre-flight, payload de `/health/components` sin
  secretos, pruebas de contrato).
- **Pasos manuales (responsable):**
  - Render (F9-03): variables `EMBEDDINGS_PROVIDER=openai`, `EMBEDDINGS_API_KEY`,
    `EMBEDDINGS_MODEL`, `FRONTEND_ORIGINS`, `STARTUP_CHECKS=soft` y build command con
    `requirements-render.txt`; `/health/components` en `ok` con embeddings `config_only`
    (confirmado el 2026-12-15).
  - Supabase (F9-05): DDL aplicado y verificado en el proyecto real el 2026-12-15 —
    `generations.cancelled_at` existe (`timestamp with time zone`) y los check
    `generations_status_check` y `generation_stages_status_check` incluyen `cancelled`.
- **Capas gated:** los 15 tests deseleccionados (integration/e2e/llm) siguen fuera de la suite
  rápida; los de integración de F9-05 no se corrieron contra Supabase real.

---

## 4. Decisiones de la fase

- **D-F9-1:** un problema, un issue, una fila en §3.
- **D-F9-2:** issues autónomos, con referencias cruzadas solo hacia atrás (fases ≤ 8).
- **D-F9-3:** sin cambios de contrato de negocio; los contratos, RPC y `schema.sql` solo
  cambian si el issue lo declara (F9-05 lo declara para `cancelled`/`cancelled_at`).
- **D-F9-4:** sin estado global nuevo; inyección por parámetros y fakes de `tests/conftest.py`.
- **D-F9-5:** logs en español técnico con formato `clave=valor`, sin secretos.

---

## 5. Criterios de cierre

- [x] Toda fila de `fase9.md` §3 está en ✅ (F9-01 … F9-05).
- [x] Existe `cierre_documental_fase9.md` con lo implementado, hallazgos y qué quedó abierto.
- [x] La suite rápida queda en el estado declarado por la fase (799 passed, 15 deselected;
  capas gated sin cambios).
- [x] El semillero §6 queda documentado abajo; sus notas de operación no bloquean el cierre y
  no tienen issue ni dueño asignado (destino: backlog de operación; se promocionan solo si el
  responsable lo decide).

---

## 6. Semillero y qué quedó abierto (no bloqueante)

Del semillero de `fase9.md` §6, al cierre quedan:

1. **Descartado:** re-verificación en vivo y polling continuo de componentes (D-5 de F9-01).
2. **`LOG_LEVEL` configurable por entorno** — `configure_logging()` es fijo INFO; mejora de
   operación sin issue.
3. **Hallazgos de la revisión de F9-01:** `PIPELINE_STAGES=stub` sin inyección sigue
   construyendo Supabase y las factories de LLM/embeddings; `recover_interrupted_generations`
   registra una línea por generación y el conteo lo emite `main.py`; la consola de Windows
   cp1252 tuerce los acentos de los logs.
4. **Hallazgos de la revisión de F9-04:** `PIPELINE_STAGES` tiene default `real` y
   `supabase_db` es fatal de construcción (un arranque sin `.env` muere antes del pre-flight);
   la demo 2 de F9-04 («resto inyectado») requiere inyectar `SUPABASE_URL` /
   `SUPABASE_SERVICE_ROLE_KEY` / `LLM_BASE_URL` o correr con `STARTUP_CHECKS=soft`.

Ninguno de estos puntos cambia el comportamiento desplegado ni la suite; quedan como backlog
de operación.

---

## 7. Referencias

- Índice de la fase: [`fase9.md`](fase9.md).
- Issues: [`issue_f9-01`](issue_f9-01_diagnostico_arranque.md),
  [`issue_f9-02`](issue_f9-02_credenciales_opcionales_arranque.md),
  [`issue_f9-03`](issue_f9-03_embeddings_render.md),
  [`issue_f9-04`](issue_f9-04_preflight_arranque.md),
  [`issue_f9-05`](issue_f9-05_cancelacion_generaciones.md).
- `backend/supabase/schema.sql` (bloque F9-05), `backend/docs/openapi.yaml` (estado `cancelled`).
