# Issue F9-05 — Cancelación de generaciones en curso (estado `cancelled`, endpoint y corte cooperativo)

> **Estado:** ✅ revisado y cerrado (2026-12-15): revisión de cierre del agente + DDL aplicado en Supabase (confirmado por el responsable) — ver §11.
> **Prioridad:** alta — hoy una generación en `queued`/`running` no puede cancelarse: ni el
> usuario ni la operación tienen salida, y `DELETE` responde 409 mientras está activa.
> **Depende de:** nada de la fase 9. Toca decisiones cerradas sin revertirlas: D-F7-1/D-F7-2
> (umbral de P6), D-F7-7 (persistencia de P6) y D-33 (P7 no bloqueante) se mantienen tal cual;
> este issue añade un tercer desenlace, no cambia la política existente.
> **Tipo:** contrato + estado + orquestación. **Declara explícitamente los cambios de contrato y
> esquema** que D-F9-3 exige para esta fase: enum de estados, columna `cancelled_at`, endpoint
> nuevo y `docs/openapi.yaml`. Coordina con la fase que introdujo el contrato (Fase 3) y con la
> dueña de P6 (Fase 7, cerrada): no se reabren sus planes, solo se extienden sus estados.

## Qué hay que hacer (resumen ejecutivo)

Añadir la cancelación real de una generación: estado terminal `cancelled` en generación y
etapas, `POST /api/v1/generations/{id}/cancel` que marca la intención sin tocar el estado, un
corte cooperativo que consulta esa marca antes de cada etapa y dentro de los bucles de P2, P3 y
P6, persistencia de lo ya obtenido en P2 y P6, `summary` parcial con conteos reales y respeto de
la cancelación en la recuperación de arranque (`mark_interrupted`). No interrumpe una llamada al
LLM ya en vuelo: la deja terminar y conserva su resultado.

## 1. Contexto del problema (estado actual del código)

Refs verificadas sobre el árbol de `issue-innecestext` el 2026-12-13.

- **Máquina de estados sin cancelación.** `GenerationStatus` solo tiene `queued`, `running`,
  `completed`, `failed` (`ai_service/schemas/generations.py:11-15`); `StageStatus` añade
  `pending`, `skipped` (`:18-24`). `ACTIVE_GENERATION_STATUSES` es `{queued, running}` (`:36-38`).
  En `schema.sql` ambos estados están restringidos por `check` (`:28-29`, `:47-48`).
- **Sin endpoint.** `DELETE /generations/{id}` solo borra en estado final
  (`api/routes/generations.py:62-76`); el repositorio lanza `GenerationInProgress`
  (`repositories/generations.py:103-105`; código en `core/errors.py:51-52`; 409 en
  `api/errors.py:31`) y el RPC `delete_generation_if_final` devuelve `in_progress` para
  `queued`/`running` (`supabase/schema.sql:352-376`). `/events` sigue en 501
  (`routes/generations.py:79-88`): el cliente solo tiene polling.
- **El pipeline corre desacoplado de la petición.** `POST /generations` responde 202 y programa
  `PipelineRunService.run` con `BackgroundTasks` (`services/generations.py:115`); el pipeline no
  expone ningún asa de cancelación, ni tarea, ni token.
- **No hay punto de corte.** El orquestador recorre las siete etapas y solo distingue bloqueante
  y no bloqueante (`pipeline/orchestrator.py:52-114`; `pipeline/catalog.py:10-25`, P7 con
  `blocking=False`). Nada consulta una cancelación.
- **Persistencia por etapa:** P1 al terminar (`pipeline/stages/p1_normalize.py:99`), P2 al
  terminar (`p2_requirements.py:110`), P3 sin RPC de persistencia (su salida vive en memoria
  para P4), P4 al terminar (`p4_clustering.py:104`), P6 al final y por unidad, tras aplicar el
  umbral (D-F7-7, `p6_generation.py:300-313`).
- **Umbral de P6:** `fallidas/total > p6_failure_threshold` con default 0.0
  (`config.py:115`; `p6_generation.py:289-297`), es decir, cualquier unidad fallida tumba la
  etapa. No se toca.
- **El `summary` solo se escribe al completar** (`services/pipeline_runs.py:104-112`), y
  `build_summary` cuenta filas reales de `user_stories`, `functional_requirements`, `clusters` y
  `test_cases` (`repositories/supabase_generations.py:234-246`). Una cancelación sin summary
  aparecería sin conteos en el detalle del historial
  (`frontend/src/features/history/utils/executionDetail.ts:11-13`).
- **Recuperación de arranque:** `mark_interrupted` marca `failed` con código `INTERRUPTED` toda
  generación activa (`services/pipeline_runs.py:188`; implementación en
  `repositories/supabase_generations.py:276-300`). Hoy pisaría una cancelación en curso.
- **Frontend acoplado al enum:** los estados se mapean con `Record<ApiStatus, ExecutionStatus>`
  (`frontend/src/features/generation/services/generationMappers.ts:13-28`) y
  `isActiveStatus` (`:107-109`). Un valor nuevo sin mapeo rompe los `Record`; ver §8 y la
  coordinación con d-05.
- **Contrato validado por tests:** `tests/test_contract.py:1-31` carga `docs/openapi.yaml` y
  valida las respuestas contra sus esquemas; cualquier cambio de contrato sin actualizar el YAML
  deja la suite en rojo.
- **Issues relacionados ya abiertos (GitHub):** #58 «atomicidad de los RFs», #57 «saltarse
  etapas P1/P2 para una generación pasada», #60 «estado de las demás etapas cuando falla P2».
  Este issue no los resuelve: la persistencia parcial al cancelar es una ruta aparte, solo del
  camino de cancelación; la reanudación (§3, fuera) es la que necesitaría #57.

## 2. Objetivos medibles

1. `POST /generations/{id}/cancel` sobre `queued` o `running` responde 202 con el cuerpo
   `Generation`; sobre `completed`, `failed` o `cancelled` responde 409 `GENERATION_NOT_ACTIVE`;
   sobre un id inexistente, 404.
2. Idempotencia: dos llamadas seguidas mientras está activa dejan `cancelled_at` con la marca
   de la primera y responden 202 las dos; no hay error ni cambio de estado en la segunda.
3. Cancelar antes del primer chequeo (generación `queued`): ninguna etapa pasa a `running`; las
   siete quedan `pending` y la generación termina `cancelled` con `summary` en ceros.
4. Cancelar con el pipeline corriendo: en el siguiente límite de llamada (a lo sumo el timeout
   del LLM, 60 s por `config.py:59`) la generación queda `cancelled`; la etapa en curso queda
   `cancelled` con sus `llm_runs` y advertencias; las siguientes siguen `pending`.
5. Ninguna escritura posterior puede dejar una etapa `completed` ni la generación `completed`
   después de `cancelled`: las guardas `expected` de `update_stage` y
   `update_generation_status` se respetan y el run sale sin excepciones.
6. Datos parciales: lo persistido por P1/P2/P4 antes de cancelar se conserva; P2 persiste los
   lotes completados y P6 las unidades completadas (incluida la que estaba en vuelo, que
   termina y se guarda); P3 no persiste nada; `summary` queda escrito con los conteos reales y
   `test_cases_failed_units` correcto.
7. `DELETE /generations/{id}` sobre una `cancelled` responde 204 y libera el documento (ya es
   estado final).
8. `mark_interrupted` marca `cancelled` (no `failed`) las generaciones con `cancelled_at`
   escrito antes del reinicio, y `failed/INTERRUPTED` el resto.
9. La suite completa sigue verde, con los tests nuevos de §6.

## 3. Alcance

**Dentro**

- `GenerationStatus.CANCELLED` y `StageStatus.CANCELLED`; columna `cancelled_at`.
- `POST /generations/{id}/cancel` (202/404/409) y su reflejo en `docs/openapi.yaml`.
- Token de cancelación y chequeo cooperativo antes de cada etapa, dentro de los bucles de P2,
  P3 y P6, y antes de cerrar la generación como `completed`.
- Eventos `StageCancelled` y `PipelineCancelled` y su persistencia en el reporter.
- Persistencia parcial en P2 y P6; `summary` parcial en la cancelación.
- `mark_interrupted` respeta `cancelled_at`.

**Fuera**

- Abortar la petición HTTP en vuelo al proveedor (streaming o cancelación de la tarea asyncio).
  Los adaptadores son no-streaming (`ollama_llm.py:39`, `stream: False`): la llamada termina y su
  resultado se conserva. El coste queda acotado a una llamada por cancelación.
- Reanudar desde una etapa (issue #57) y numeración continua de casos.
- Borrar la generación o el documento automáticamente al cancelar.
- Cambios en el umbral de P6, en su política de persistencia normal o en P7.
- UI: el botón «Cancelar» y el mapeo de `cancelled` viven en el issue d-05 del frontend. Este
  issue no debe activarse en la UI desplegada antes de ese mapeo (§8).

## 4. Diseño

### 4.1 Estados y columnas

```
generations.status: queued ─▶ running ─▶ completed
                            └──────────▶ failed
                    queued|running ────▶ cancelled        (terminal)

generation_stages.status: pending ─▶ running ─▶ completed
                                          ├──▶ failed
                                          ├──▶ skipped
                                          └──▶ cancelled  (solo la etapa en curso)
```

- Finales: `completed`, `failed`, `cancelled`. `ACTIVE_GENERATION_STATUSES` no cambia.
- Columna nueva `generations.cancelled_at timestamptz` (null por defecto): es la **intención**.
  El endpoint NO escribe `status`; el único escritor del estado sigue siendo el pipeline (o la
  recuperación de arranque). Así no compiten dos escritores y las guardas `expected` siguen
  valiendo.
- La API expone `cancelled_at` en `Generation` (`schemas/generations.py:128-141` y
  `services/generations.py:35-70`). El frontend deriva «Cancelando…» de
  `status ∈ activos` + `cancelled_at != null`; no se añade un booleano derivado.

### 4.2 Endpoint

`POST /api/v1/generations/{generation_id}/cancel`, `operation_id="cancelGeneration"`,
respuestas 202 (`Generation`), 404 y 409.

| Situación | Respuesta |
|---|---|
| `queued` o `running` sin `cancelled_at` | 202: escribe `cancelled_at=now()` y devuelve la generación |
| `queued` o `running` con `cancelled_at` | 202: idempotente, no cambia nada |
| `completed`, `failed` o `cancelled` | 409 `GENERATION_NOT_ACTIVE` |
| Id inexistente | 404 `GENERATION_NOT_FOUND` |

- Nueva excepción `GenerationNotActive(AppError)` con `code = "GENERATION_NOT_ACTIVE"` en
  `core/errors.py` y su entrada 409 en `api/errors.py:29-31`.
- Servicio: `GenerationsService.cancel(id)` lee la generación, decide con la tabla anterior y
  escribe `cancelled_at`; log `cancelacion_solicitada generation_id=… status=…`.

### 4.3 Token y corte cooperativo

- `CancellationToken`: callable asíncrono creado por ejecución (no singleton, D-F9-4) que
  consulta `cancelled_at` del repositorio con caché de 1 s (`time.monotonic`). Se construye en
  el punto donde hoy se programa el pipeline (`services/generations.py:112-115`) y se pasa
  explícito a `PipelineOrchestrator.run(context, token)`.
- Excepción `PipelineCancelled` (propia, distinta de `StageError`) que puede llevar el payload
  parcial de la etapa: `warnings`, `llm_runs`, `runtime_info`.
- El orquestador captura `PipelineCancelled` **antes** que `StageError`, emite `StageCancelled`
  para la etapa en curso y `PipelineCancelled`, y sale del bucle sin evaluar el umbral ni
  `_ensure_all_stages_final`.
- Puntos de chequeo:
  - antes de empezar el bucle y antes de cada etapa (`orchestrator.py:58`);
  - al inicio de cada vuelta de P2 por lote (`p2_requirements.py:100`);
  - al inicio de cada vuelta de P3 por lote (`p3_embeddings.py:75`);
  - al inicio de cada vuelta de P6 por unidad (`p6_generation.py:117`);
  - antes de publicar `PipelineCompleted`, para que una cancelación durante P7 no termine en
    `completed`.
- P1, P4 y P5 no llevan chequeo interno: no llaman al LLM (P1 es heurística,
  `p1_normalize.py:1`; P5 arma contexto en memoria) y el corte cae en el límite siguiente. P4
  puede tardar, pero no gasta tokens.

### 4.4 Persistencia parcial

- **P2.** Al capturar `PipelineCancelled` dentro del bucle de lotes: consolidar los resultados
  ya obtenidos (`_consolidate`, `p2_requirements.py`), persistir con
  `persist_p2_requirements(context.generation_id, output.to_rpc_payload())` y relanzar la
  excepción con los `llm_runs` de los lotes completados. La numeración de RF arranca en 1 sobre
  el subconjunto; sin reanudación, no colisiona.
- **P6.** Igual, con `_persist` sobre las unidades completadas (ya acepta una
  `Sequence[_UnitResult]`, `p6_generation.py:300-302`) y una advertencia
  `CANCELLED_WITH_PARTIAL` con `guardadas / fallidas / no_solicitadas`. La unidad que estaba en
  vuelo termina y se incluye.
- **P3.** Nada: no tiene RPC de persistencia.
- **Orden obligatorio:** persistir → `build_summary` → `update_summary` → transición a
  `cancelled`. Así nadie ve `cancelled` sin los conteos de lo que sí quedó.

### 4.5 Eventos y reporter

- `pipeline/events.py`: `StageCancelled(generation_id, stage_key, occurred_at, warnings,
  llm_runs, runtime_info)` y `PipelineCancelled(generation_id, occurred_at)`.
- `RepositoryProgressReporter` (`services/pipeline_runs.py:55-102`):
  - `StageCancelled`: `update_stage(expected=StageStatus.RUNNING, status=CANCELLED,
    completed_at=…, warnings, llm_runs, runtime_info)`.
  - `PipelineCancelled`: `_write_summary()` con `failed_units` de P6 si existe, y
    `update_generation_status(expected={RUNNING}, status=CANCELLED, completed_at=…)`.
  - No se llama `_ensure_all_stages_final()`: hay etapas `pending` a propósito.

### 4.6 Recuperación de arranque

`mark_interrupted` (`repositories/supabase_generations.py:276-300`, `in_memory.py:275`) separa
las activas con `cancelled_at` de las que no:

- con `cancelled_at` → `status=cancelled`, `completed_at=at`, `error_message=null`; sus etapas
  `running` → `cancelled` (con `completed_at=at`);
- sin `cancelled_at` → comportamiento actual (`failed` + `INTERRUPTED`).

### 4.7 Esquema y contrato

`schema.sql` (aplicación manual en Supabase; no hay runner de migraciones):

```sql
alter table public.generations
    drop constraint if exists generations_status_check,
    add constraint generations_status_check
        check (status in ('queued', 'running', 'completed', 'failed', 'cancelled'));
alter table public.generation_stages
    drop constraint if exists generation_stages_status_check,
    add constraint generation_stages_status_check
        check (status in ('pending', 'running', 'completed', 'failed', 'skipped', 'cancelled'));
alter table public.generations add column if not exists cancelled_at timestamptz;
```

Además, actualizar el `create table` de `schema.sql:25-55` para instalaciones nuevas.
`delete_generation_if_final` (`:352-376`) NO cambia: ya solo trata `queued`/`running`
como `in_progress`, así que `cancelled` es borrable.

`docs/openapi.yaml`: enum de `GenerationStatus` y `StageStatus`, campo `cancelled_at` en el
esquema `Generation`, path y respuestas de `cancelGeneration`, y el código 409.

### 4.8 Coordinación con el frontend

El mapeo `Record<ApiStatus, ExecutionStatus>` del SPA
(`generationMappers.ts:13-28`) y `StatusChip` (`shared/components/statusConfig.ts:12-15`) no
conocen `cancelled`. Mientras d-05 no los actualice, **no activar el endpoint en el entorno
desplegado**: una generación cancelada rompería la vista de generación e historial. El backend
puede mergearse antes; el endpoint queda sin uso hasta el despliegue coordinado.

## 5. Archivos que cambian

| Archivo | Cambio |
|---|---|
| `backend/supabase/schema.sql` | `cancelled` en ambos `check`; columna `cancelled_at`; `create table` actualizado |
| `backend/docs/openapi.yaml` | enums, `cancelled_at`, path y respuestas de cancelación |
| `backend/ai_service/schemas/generations.py` | `GenerationStatus.CANCELLED`, `StageStatus.CANCELLED`, `cancelled_at` en `Generation` |
| `backend/ai_service/core/errors.py` | `GenerationNotActive` |
| `backend/ai_service/api/errors.py` | `GenerationNotActive: 409` |
| `backend/ai_service/api/routes/generations.py` | `POST /{id}/cancel` |
| `backend/ai_service/services/generations.py` | `cancel()`, `cancelled_at` en `to_generation`, construcción del token |
| `backend/ai_service/services/pipeline_runs.py` | eventos nuevos en el reporter, `summary` en cancelación, `mark_interrupted` por estado |
| `backend/ai_service/repositories/generations.py` | contrato: `request_cancel`, `mark_interrupted` sin cambio de firma |
| `backend/ai_service/repositories/supabase_generations.py` | `request_cancel`, `mark_interrupted` con `cancelled_at` |
| `backend/ai_service/repositories/in_memory.py` | ídem para los tests |
| `backend/ai_service/pipeline/cancellation.py` (nuevo) | `CancellationToken`, `PipelineCancelled` |
| `backend/ai_service/pipeline/events.py` | `StageCancelled`, `PipelineCancelled` |
| `backend/ai_service/pipeline/orchestrator.py` | cheques, captura de `PipelineCancelled`, cierre condicionado |
| `backend/ai_service/pipeline/context.py` | paso del token (si se elige por contexto) |
| `backend/ai_service/pipeline/stages/p2_requirements.py` | chequeo por lote + persistencia parcial |
| `backend/ai_service/pipeline/stages/p3_embeddings.py` | chequeo por lote |
| `backend/ai_service/pipeline/stages/p6_generation.py` | chequeo por unidad + persistencia parcial |
| `backend/tests/test_contract.py` (o nuevo) | enums y contrato de cancelación |
| `backend/tests/test_generations_api.py` | 202/404/409/idempotencia |
| `backend/tests/test_pipeline.py` | corte entre etapas y antes de `completed` |
| `backend/tests/test_p6_generation.py` | parciales, advertencia, umbral intacto |
| `backend/tests/test_p2_requirements.py` (si no existe) | parciales de P2 |
| `backend/tests/test_recovery.py` | `mark_interrupted` con `cancelled_at` |
| `backend/docs/prompts_fases/Fase 9/fase9.md` | fila F9-05 en §3 |

**No se toca**

- La política del umbral (D-F7-2) ni la persistencia normal de P6 (D-F7-7).
- P7 y su condición de no bloqueante (D-33).
- El borrado de documentos y sus reglas (409 `DOCUMENT_IN_USE`).
- Los adaptadores LLM (`clients/*_llm.py`): no se añade streaming.
- La UI y el contrato del frontend (van en d-05).

## 6. Pruebas

Casos concretos (unitarios con fakes de `tests/conftest.py` e integración donde aplique):

1. `test_contract`: los enums nuevos están en `openapi.yaml`; una `Generation` con
   `cancelled_at` y una etapa `cancelled` validan contra el esquema.
2. API: `POST cancel` sobre `queued` → 202 y `cancelled_at` escrito; sobre `running` → 202;
   sobre `completed` → 409 `GENERATION_NOT_ACTIVE`; sobre inexistente → 404; dos llamadas →
   202/202 con la misma marca.
3. Orquestador: token ya cancelado antes de P1 → ninguna etapa `running`, todas `pending`,
   generación `cancelled`, `summary` en ceros.
4. Orquestador: token cancelado durante P2 → P2 `cancelled`, lote en curso conservado, P3–P7
   `pending`, `summary` con los RF persistidos.
5. P6: token cancelado entre unidades → casos de las unidades completadas persistidos,
   advertencia `CANCELLED_WITH_PARTIAL` con los tres conteos, sin evaluación del umbral, etapa
   `cancelled` con `llm_runs`.
6. P6: cancelación con una unidad en vuelo → esa unidad termina y se persiste; no se piden las
   siguientes.
7. Cierre: token cancelado durante P7 → `cancelled`, no `completed`.
8. Guardas: tras `cancelled`, un `StageCompleted`/`PipelineCompleted` tardío no cambia el
   estado (la transición esperada ya no coincide) y el run no deja excepciones sin capturar.
9. `mark_interrupted`: generación con `cancelled_at` → `cancelled`; sin marca → `failed`/
   `INTERRUPTED`; sus etapas `running` coherentes en ambos casos.
10. Borrado: `DELETE` sobre `cancelled` → 204; sobre `running` → 409.
11. Regresión: `pytest -q` completo verde y sin cambios en los tests del umbral, P7 y borrado
    de documentos.

## 7. Decisiones (cerradas salvo indicación)

- **D-1 — El endpoint escribe solo `cancelled_at`.** Un único escritor del estado (el pipeline o
  la recuperación de arranque) evita carreras con las guardas `expected`. Cerrada.
- **D-2 — Idempotencia 202.** Repetir la cancelación mientras está activa no es error. Cerrada.
- **D-3 — Chequeo por lote/unidad además de por etapa.** Decisión del responsable
  (2026-12-13): evita seguir pagando llamadas después del corte. Cerrada.
- **D-4 — `StageStatus.CANCELLED`, no `failed` con código.** Mantiene limpias las métricas de
  fallo de la tesis. Cerrada.
- **D-5 — Persistencia parcial en P2 y P6, `summary` parcial.** Decisión del responsable
  (2026-12-13: «p2 parcial sí, summary parcial sí»). P3 no aplica; P1/P4 ya persisten al
  terminar. Cerrada.
- **D-6 — La llamada en vuelo no se aborta.** Sin streaming no hay forma fiable y el coste
  queda acotado a una llamada. Recomendada; si el responsable quiere, va como refinamiento
  posterior con cliente en streaming.
- **D-7 — No se borra nada automáticamente.** El documento queda; `DELETE` manual ya funciona
  al ser estado final. Cerrada.
- **D-8 — `mark_interrupted` respeta `cancelled_at`.** Cerrada.
- **D-9 — Caché de 1 s en el token.** Equilibra latencia de detección y carga sobre Supabase.
  Recomendada.
- **D-10 — Sin reanudación.** Fuera de alcance (issue #57). Cerrada.

## 8. Riesgos

- **UI desplegada sin mapeo de `cancelled`.** Rompería generación e historial. Mitigación:
  desplegar el backend sin usar el endpoint hasta d-05, o adelantar solo el mapeo y el chip.
- **Cancelación durante P4/P5.** No hay chequeo interno: la etapa termina antes del corte. No
  gasta tokens y P4 persiste; el usuario espera unos segundos. Aceptado.
- **Timeout del LLM.** La detección efectiva puede tardar hasta 60 s (`config.py:59`). La UI
  debe mostrar «Cancelando…», no «Cancelada». Se documenta en d-05.
- **Persistencia parcial con fallos previos.** Si una unidad falló y luego se cancela, se
  persisten las buenas aunque el umbral 0.0 habría tumbado la etapa. Es intencional (D-5) y la
  advertencia lo declara; no se evalúa el umbral en cancelación.
- **Multi-instancia en Render.** El token lee de la BD, no de memoria; funciona con varias
  instancias. El coste es una consulta cada ~1 s por generación activa.
- **Reinicio a mitad.** Si el proceso muere con `cancelled_at` escrito, el arranque marca
  `cancelled`; si muere sin marca, `failed/INTERRUPTED` como hoy.
- **Tests de contrato.** `tests/test_contract.py` falla si `openapi.yaml` no se actualiza en el
  mismo cambio.
- **P7 es stub.** El chequeo antes de `PipelineCompleted` es el que evita un cierre `completed`
  tardío; si P7 se implementa después, hereda la misma regla.

## 9. Criterios de cierre (checklist)

- [x] `openapi.yaml` y `schema.sql` actualizados; DDL aplicado en Supabase (confirmado 2026-12-15) y anotado en §11.
- [x] `POST /generations/{id}/cancel` con 202/404/409 e idempotencia probada.
- [x] `cancelled` en generación y etapas con tests de contrato verdes.
- [x] Corte antes de P1, entre etapas, en los bucles de P2/P3/P6 y antes de `completed`.
- [x] Persistencia parcial de P2 y P6 y `summary` parcial con conteos reales.
- [x] `StageCancelled` y `PipelineCancelled` persistidos; guardas `expected` respetadas.
- [x] `mark_interrupted` distingue canceladas de interrumpidas.
- [x] `DELETE` sobre `cancelled` → 204.
- [x] `pytest -q` completo verde, sin regresiones en umbral, P7 ni borrado de documentos.
- [x] Fila F9-05 de `fase9.md` actualizada a 🟡 por quien implemente.
- [x] §11 con fecha, archivos tocados, output real de `pytest` y desviaciones.

## 10. Referencias

| Tema | Referencia |
|---|---|
| Estados y guardas | `schemas/generations.py:11-38`; `repositories/generations.py:58-105` |
| Endpoint DELETE y 409 | `api/routes/generations.py:62-76`; `api/errors.py:29-31` |
| RPC de borrado | `supabase/schema.sql:352-376` |
| Programación del pipeline | `services/generations.py:88-117` |
| Reporter y summary | `services/pipeline_runs.py:55-130,188` |
| Orquestador y bloqueo | `pipeline/orchestrator.py:52-114`; `pipeline/catalog.py:10-25` |
| Lotes y unidades | `p2_requirements.py:97-110`; `p3_embeddings.py:71-79`; `p6_generation.py:109-124,289-313` |
| Persistencia por etapa | `p1_normalize.py:99`; `p2_requirements.py:110`; `p4_clustering.py:104`; `p6_generation.py:300-313` |
| Umbral (intacto) | `config.py:115`; `p6_generation.py:289-297`; D-F7-2 |
| Summary por conteo | `repositories/supabase_generations.py:234-246` |
| Contrato validado | `backend/docs/openapi.yaml`; `tests/test_contract.py:1-31` |
| Frontend acoplado | `frontend/src/features/generation/services/generationMappers.ts:13-28,107-109`; `shared/components/statusConfig.ts:12-15` |
| Serie del frontend | `frontend/docs/issues/issue_d-02_cancelar_arranque_generacion.md` (d-05) |
| Issues GitHub relacionados | #58 (atomicidad de RF), #57 (saltarse P1/P2), #60 (estado de etapas cuando falla P2) |

## 11. Estado de implementación

**Implementado el 2026-12-14 en la rama `issue_d-01`, en un commit propio previo a d-05.**

**Revisión y cierre:** ✅ 2026-12-15 (revisión de cierre del agente + confirmación del
responsable).

**DDL aplicado en Supabase (confirmado por el responsable, 2026-12-15).** Comprobado en el
proyecto real: `generations.cancelled_at` existe (`timestamp with time zone`) y los check
`generations_status_check` y `generation_stages_status_check` incluyen `cancelled`
(`schema.sql`, bloque «F9-05»). Los tests de integración (`-m integration`) no se corrieron:
golpean Supabase real.

Salida de `pytest -q` (base: 767 passed, 15 deselected):

```
799 passed, 15 deselected in 32.22s
```

**Archivos tocados:** los de §5, más `schemas/records.py` (columna `cancelled_at` en
`GenerationRecord`), `tests/factories.py` (token de prueba) y `tests/test_p3_embeddings.py`.

**Desviaciones y precisiones respecto al diseño:**

1. **Chequeo también antes de cada reintento** en P2, P3 y P6, además del inicio de cada vuelta. Sin
   él, un lote con reintentos podía pagar varias llamadas tras el corte e incumplir el objetivo 4.
   En P6 la unidad cortada entre reintentos cuenta como fallida con código `CANCELLED`.
2. **Último chequeo sin caché** (`fresh=True`) antes de `PipelineCompleted`: la caché de 1 s podía
   ocultar una cancelación hecha durante P7. Queda una ventana mínima entre ese chequeo y la
   escritura de `completed`; en ese caso la generación queda `completed` con `cancelled_at`.
3. **Escritura condicional en la BD.** `request_cancel` actualiza solo si la generación está activa y
   sin marca, en una sola sentencia. Si el pipeline cierra justo después, la petición que escribió
   la marca responde 202 con el estado final, no 409.
4. **`get_cancelled_at` en el repositorio**: lectura de una sola columna para el token, en vez de
   traer la generación completa cada segundo. Un fallo de esa lectura no tumba la generación.
5. **P2 también emite `CANCELLED_WITH_PARTIAL`** (`batches_completed`, `batches_total`,
   `persisted`); si falla la persistencia parcial, se cancela igual y el aviso lo declara.
6. **Un fallo real posterior a la petición sigue siendo `failed`:** si la llamada en vuelo era el
   último intento de un lote de P2/P3 y falla, o P6 supera el umbral tras procesar su última unidad.
7. **`summary` tras un reinicio:** una generación cerrada como `cancelled` por `mark_interrupted`
   queda con `summary` null (§4.6 no lo pide); d-05 ya lo contempla con una nota.
