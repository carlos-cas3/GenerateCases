# Issue F12-03 — `summary` publicado por etapa y en todo cierre (conteos parciales reales)

> **Estado:** ✅ revisado y cerrado (2026-12-30): revisión de cierre del agente en sesión +
> confirmación del responsable en chat; implementación mergeada en `main` con la PR #212
> (`e2ef4c7`, 2026-12-29) — ver §11 y «Revisión y cierre». Redactado el 2026-12-27.
> **Fase:** 12 — «Lectura de resultados y calibración de P5/P6» (`fase12.md` §3, fila F12-03).
> **Prioridad:** media-alta — desbloquea el frontend d-23 (GitHub #97: la generación en curso en
> Resultados con sus conteos subiendo) y quita el `summary` en `null` de las generaciones
> `failed`, que hoy muestran «—» aunque las etapas completadas dejaron filas persistidas.
> **Depende de:** nada. `summary` ya existe en el contrato (`Generation.summary`,
> `backend/ai_service/schemas/generations.py:141`), en la tabla `generations` (`jsonb`) y en
> los dos repositorios (`build_summary` / `update_summary`); este issue cambia CUÁNDO se
> escribe, no qué guarda.
> **Tipo:** backend (servicio de ejecución del pipeline + docstring del schema + descripción
> de `backend/docs/openapi.yaml` + tests); sin cambios de `schema.sql`, sin endpoints nuevos,
> sin cambios en las etapas ni en el orquestador.
> **Relacionado en GitHub:** **#97** (OPEN, «hacer que en la tabla de generaciones de la vista
> Resultados tambien aparezca como en ejecución y vaya subiendo los resultados parciales»). El
> issue de frontend que lo consume es
> `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` (se redacta en la misma
> rama de docs; su implementación va en una rama apilada sobre `issue_f12-03`, ver §6.3).
> **Nota de uso:** §1 está verificado sobre `origin/main` `546dec6` el 2026-12-27. Quien
> implementa contrasta §1 con el árbol vivo antes de tocar; si algo no coincide, lo anota en
> §11 y lo consulta, no lo corrige en silencio.

## Qué hay que hacer (resumen ejecutivo)

Hoy el `summary` (5 conteos: HU, RF, clústeres, CP y unidades de P6 con fallo) se escribe
**solo** cuando la generación cierra como `completed` o `cancelled`; al fallar (`failed`) y
durante toda la ejecución queda `null` aunque P1–P6 ya hayan persistido filas. Consecuencia
visible: la tabla de Resultados muestra «—» en HU/RF/CP mientras corre y también en las
fallidas, y ningún campo del contrato dice cuántos artefactos lleva el pipeline.

Cambio: publicar `summary` como **conteos de lo persistido hasta el momento**, en estos
puntos:

1. al recibir `stage_completed` de cada etapa que persiste filas —P1, P2, P4 y P6—, justo
   después de actualizar la etapa en el repositorio;
2. al recibir `pipeline_failed`, antes de pasar la generación a `failed` (mismo orden que hoy
   en `completed`/`cancelled`: primero `summary`, después el estado final);
3. en la recuperación de arranque (`recover_interrupted_generations`), para cada generación
   recién cerrada (`failed` o `cancelled` por interrupción);
4. en `_fail_safely` (error no previsto del propio pipeline), dentro de su `try`;
5. se conservan sin cambios las escrituras actuales de `pipeline_completed` y
   `pipeline_cancelled`.

Resultado: `summary` deja de ser `null` en cuanto cierra la primera etapa que persiste (P1) y
acompaña a la generación en cualquier estado posterior; `test_cases_failed_units` sigue siendo
`0` hasta que P6 produce su `P6Output` (§4.5). No cambia el esquema ni las etapas: los conteos
sólo pueden cambiar al cerrar P1, P2, P4 y P6 (D-F7-7 y D-F7-2 intactos).

## 1. Contexto del problema (estado actual del código)

### 1.1 Dónde se escribe hoy `summary`

- `RepositoryProgressReporter.report` (`backend/ai_service/services/pipeline_runs.py:70-120`):
  - `PipelineCancelled` (`:102-108`): `_write_summary()` y luego
    `update_generation_status(... CANCELLED, completed_at=…)`;
  - `PipelineCompleted` (`:109-115`): `_ensure_all_stages_final()`, `_write_summary()` y luego
    `... COMPLETED, completed_at…`;
  - `PipelineFailed` (`:116-120`): solo `update_generation_status(... FAILED, error_message…)`
    — **no escribe summary**;
  - `StageCompleted` (`:79-84`): solo `update_stage(...)` — **no escribe summary**.
- `_write_summary` (`:122-130`) llama a `build_summary(generation_id, failed_units=…)` con
  `len(context.p6_output.failed_units)` si existe el `P6Output`, y a `update_summary`.
  `_ensure_all_stages_final` (`:132-147`) no toca `summary`.
- `PipelineRunService._fail_safely` (`:181-201`) marca `failed` a mano (no pasa por el
  reporter) y tampoco escribe `summary`.
- `recover_interrupted_generations` (`:204-214`) cierra con `repository.mark_interrupted(...)`
  (`backend/ai_service/repositories/supabase_generations.py:300-323`), un UPDATE directo sin
  `summary`.
- La docstring del schema (`backend/ai_service/schemas/generations.py:115-121`) y la
  descripción del contrato (`backend/docs/openapi.yaml:1315-1321`) dicen que se escribe «al
  completar o cancelar el pipeline» y que en `failed` es `null`.
- `to_generation` (`backend/ai_service/services/generations.py:46-82`, `summary` en `:76`)
  devuelve `summary` tal cual; si es `null`, `GET /generations` y `GET /generations/{id}` lo
  devuelven `null`.

### 1.2 Cuándo cambian de verdad los conteos (qué persiste cada etapa)

| Etapa | Persiste | Dónde (llamada) | Cuándo |
|---|---|---|---|
| P1 | HU (`user_stories`) | `pipeline/stages/p1_normalize.py:131` (`persist_p1_user_stories`) | al final de la etapa |
| P2 | clasificaciones, RF y vínculos HU↔RF | `pipeline/stages/p2_requirements.py:139` (normal) y `:244` (reutilización, F12-02) | al final de la etapa, tras todos los lotes |
| P3 | nada (embeddings en memoria) | — | — |
| P4 | clústeres y RF sin asignar | `pipeline/stages/p4_clustering.py:104` (`persist_p4_clusters`) | al final de la etapa |
| P5 | nada (contexto en memoria) | — | — |
| P6 | CP, pasos y vínculos RF↔CP | `pipeline/stages/p6_generation.py:348-369` (`persist_p6_unit`) | al final de la etapa, unidad a unidad, solo si supera el umbral (`:131`,`:135`); al cancelar, `_cancelled` (`:173-204`) persiste las unidades ya hechas |
| P7 | nada (stub) | — | — |

- Los conteos sólo pueden moverse tras cerrar P1, P2, P4 y P6; el cierre
  (`completed`/`cancelled`) vuelve a contar (en cancelación incluye lo que P6 alcanzó a
  persistir).
- `test_cases_failed_units` sale de `P6Output.failed_units`; sólo hay `P6Output` si P6 completó
  o se canceló. Si P6 falla por umbral, `_check_threshold` (`p6_generation.py:337-346`) lanza
  antes de persistir y antes de asignar `context.p6_output` (`:137-138`): ese campo quedará en
  `0`.
- Las escrituras de cada etapa pasan por `PipelineResultsRepository` (RPC de Supabase o fake)
  y **no** tocan `generations.summary`.

### 1.3 Lo que ve el usuario hoy

- Mientras corre: `summary: null` → en Resultados las columnas HU/RF/CP pintan «—»
  (`frontend/src/features/history/utils/executionDetail.ts:13-15`,
  `ExecutionHistoryTableCard.tsx:66,116-143`); en la vista de seguimiento los chips de resumen
  no aparecen (`ExecutionPage.tsx:184-190`: devuelve `null` sin `summary`).
- En `failed` (etapa bloqueante, error interno o interrupción por reinicio): `summary: null`
  aunque en la BD estén las HU de P1, los RF de P2, etc. La ficha de Trazabilidad sí enseña lo
  persistido (los 6 GET de F12-01 no miran el estado: `services/results.py:22-35`), pero su
  resumen sale «—» (`d-03` §5.2: «Si summary es null, se muestra «—» y la nota…»).
- En `cancelled`: `summary` parcial correcto (lo escribe `PipelineCancelled`). Si la
  cancelación se cierra por reinicio del servicio, `summary` queda `null` (lo dice la
  descripción actual de `openapi.yaml:1318-1320`).

### 1.4 Restricciones del repo que la implementación debe respetar

- `backend/tests/test_contract.py` valida las respuestas contra `docs/openapi.yaml`: la forma
  no cambia (`summary` sigue siendo nullable) pero la descripción del YAML debe reflejar la
  nueva semántica y el test tiene que seguir verde.
- La garantía de orden «primero `summary`, después estado final» está fijada por
  `backend/tests/test_pipeline.py:370-387`; se extiende a `failed`.
- `RepositoryProgressReporter.report` propaga errores de escritura (el orquestador no los
  captura: `orchestrator.py:60`; `PipelineRunService.run` acaba en `_fail_safely`,
  `pipeline_runs.py:164-179`). Cualquier escritura nueva sigue ese mismo contrato.
- Sin migraciones: `generations.summary` ya es `jsonb` y `update_summary` existe en Supabase
  (`supabase_generations.py:256-262`) y en memoria (`in_memory.py:278-282`).
- `build_summary` hace 4 COUNT por llamada (`supabase_generations.py:234-254`); el número de
  escrituras queda acotado (≤ 5 por generación, ver §2.7).

## 2. Objetivos medibles

1. Tras completar P1, `summary.user_stories_count` iguala las filas de `user_stories`
   (antes de que P2 cierre); tras P2, `requirements_count`; tras P4, `clusters_count`; tras
   P6, `test_cases_count` y `test_cases_failed_units`.
2. Una generación `failed` (etapa bloqueante con `StageError`, excepción no controlada o
   interrupción por reinicio) tiene `summary` **no nulo** con los conteos de lo persistido
   hasta la falla (summary de ceros si falló antes de la primera etapa que persiste); nunca
   queda en `null`.
3. Una generación `cancelled` conserva el `summary` parcial de hoy, y ahora también lo tienen
   las cerradas como `cancelled` por reinicio.
4. Mientras no haya cerrado ninguna etapa que persiste, `summary` sigue `null` (generación
   recién creada; `POST /generations` lo devuelve `null`, `test_generations_api.py:48`).
5. En `completed` y `cancelled` los cinco conteos no cambian respecto de hoy
   (`test_generations_api.py:86-92`; `test_pipeline.py:245-261,315-326,328-344`).
6. El orden es siempre `summary` antes del estado final (en `failed` también).
7. Coste acotado: ≤ 5 escrituras de `summary` por generación (4 de etapa + 1 de cierre; en un
   fallo, las etapas que cerraron + la del fallo), cada una 4 COUNT.
8. Suite completa en verde; `test_contract.py` verde; `git diff` acotado a §5; sin cambios de
   `schema.sql`.

## 3. Alcance

**Dentro**

- `backend/ai_service/services/pipeline_runs.py`: escritura de `summary` en `StageCompleted`
  de P1/P2/P4/P6, en `PipelineFailed`, en `_fail_safely` y en `recover_interrupted_generations`;
  constante de etapas que persisten; docstring de la tabla de transiciones (`:1-18`).
- `backend/ai_service/schemas/generations.py`: docstring de `GenerationSummary` (`:115-121`).
- `backend/ai_service/services/generations.py`: docstring de `to_generation` (`:47`).
- `backend/docs/openapi.yaml`: descripción de `GenerationSummary` (`:1315-1321`) y de
  `Generation.summary` (`:1347-1350`).
- `backend/tests/test_pipeline.py`, `backend/tests/test_recovery.py`,
  `backend/tests/test_generations_api.py`: casos nuevos y ajustes de expectativas (§6.2).
- Actualización en sitio de este `.md` y de la fila F12-03 de `fase12.md` (§3 y §7).

**Fuera**

- `backend/supabase/schema.sql`, `seed.sql`, RPC y `repositories/supabase_pipeline_results.py`.
- Persistir dentro de una etapa: P2 sigue persistiendo al final de todos sus lotes y P6 al
  final (D-F7-7, D-F7-2), así que durante P2/P6 los conteos de esa etapa no suben hasta que
  cierra; cambiarlo es otro issue (afecta al umbral y a la numeración de CP).
- Endpoints nuevos, campos nuevos del contrato, SSE/eventos: los consumidores leen `summary`
  en `GET /generations` y `GET /generations/{id}`.
- Rellenar `summary` de generaciones históricas ya cerradas (no se tocan filas existentes).
- Frontend (va en `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md`, rama
  apilada).

## 4. Diseño

### 4.1 Tras cada etapa que persiste (P1, P2, P4, P6)

En `RepositoryProgressReporter.report`, en el `case StageCompleted()` (`pipeline_runs.py:79-84`),
después de `update_stage(...)`:

```python
_PERSISTING_STAGES = frozenset({StageKey.P1, StageKey.P2, StageKey.P4, StageKey.P6})
...
case StageCompleted():
    await repo.update_stage(...)  # como hoy
    if event.stage_key in _PERSISTING_STAGES:
        await self._write_summary()
```

- P3, P5 y P7 no escriben (no persisten filas: §1.2).
- El evento `StageCompleted` (`events.py:25-32`) ya trae lo que necesita el orquestador; no se
  cambia el evento ni el orquestador.
- `_write_summary` lee `self._context.p6_output` cuando existe; en P1/P2/P4 todavía es `None`
  → `failed_units=0` (correcto: P6 no ha corrido).

### 4.2 Fallo del pipeline (`pipeline_failed`)

En `case PipelineFailed()` (`:116-120`), añadir `await self._write_summary()` **antes** de
`update_generation_status(... FAILED, completed_at=…, error_message=…)`.

- Si P6 ya había terminado (p. ej. falla P7), hay `P6Output` → `test_cases_failed_units` con su
  valor.
- Si falla P6 por umbral no hay `P6Output` → `0` (§4.5).
- Mismo orden que `PipelineCancelled`/`PipelineCompleted`.

### 4.3 Error no previsto (`_fail_safely`)

En `PipelineRunService._fail_safely` (`:181-201`), dentro del `try` y antes de marcar `failed`
a la generación:

```python
await self._repository.update_summary(
    generation_id, await self._repository.build_summary(generation_id)
)
```

- Si el repositorio está caído, esa escritura también falla y el `except Exception` de
  `_fail_safely` ya lo registra y sigue (`:199-201`); la recuperación de arranque lo completará.
- Mantener el `try/except` sin cambios (nada nuevo que propague).

### 4.4 Recuperación de arranque

En `recover_interrupted_generations` (`:204-214`), tras `repository.mark_interrupted(...)`:

```python
for generation_id in interrupted:
    await repository.update_summary(generation_id, await repository.build_summary(generation_id))
```

- Con eso una `cancelled`/`failed` por reinicio también deja de mostrar «—».
- `mark_interrupted` no cambia (sigue siendo un UPDATE de estado; `supabase_generations.py:300-323`).

### 4.5 `test_cases_failed_units`

- Se mantiene tal cual: `len(context.p6_output.failed_units)` si hay `p6_output`, si no `0`
  (`_write_summary` `:122-130`).
- Casos: P6 completada → valor final; cancelación durante P6 → las unidades fallidas hasta
  ese punto (`p6_generation.py:173-204` asigna `context.p6_output`); P6 fallida por umbral
  (`_check_threshold` `:337-346`) → `0` (no hay `P6Output`; el detalle del umbral vive en el
  error de la etapa: `error_code`/`error_message`/`details`). Anotarlo en la descripción del
  campo en `openapi.yaml`, sin cambiar el tipo.

### 4.6 Documentación y contrato

- `backend/docs/openapi.yaml:1315-1321` (`GenerationSummary.description`) → texto nuevo:
  «Conteos de la generación calculados desde las filas persistidas (D-F7-8). Se publican al
  cerrar cada etapa que persiste (P1, P2, P4 y P6) y se refrescan en todo cierre (`completed`,
  `cancelled`, `failed` o interrupción por reinicio); `null` sólo antes de la primera etapa
  que persiste. `test_cases_failed_units` es `0` hasta que P6 produce su salida.»
- `backend/docs/openapi.yaml:1347-1350` (`Generation.summary`): añadir una línea con la misma
  idea. Mantener `oneOf` con `null` y `required` como están.
- `backend/ai_service/schemas/generations.py:115-121` (docstring de `GenerationSummary`) y
  `backend/ai_service/services/generations.py:47` (docstring de `to_generation`): la misma
  semántica en corto.
- `pipeline_runs.py:1-18` (tabla de transiciones del módulo): añadir las filas de
  `stage_completed` (P1/P2/P4/P6 → `summary`), `pipeline_failed` (`summary` antes de `failed`)
  y la recuperación de arranque.

## 5. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `backend/ai_service/services/pipeline_runs.py` | `_PERSISTING_STAGES` y `_write_summary()` tras `StageCompleted` de P1/P2/P4/P6 (`:79-84`); `_write_summary()` en `PipelineFailed` antes del estado final (`:116-120`); summary en `_fail_safely` (`:181-201`) y en `recover_interrupted_generations` (`:204-214`); docstring `:1-18` |
| 2 | `backend/ai_service/schemas/generations.py` | Docstring de `GenerationSummary` (`:115-121`) con la nueva semántica |
| 3 | `backend/ai_service/services/generations.py` | Docstring de `to_generation` (`:47`): deja de decir «`null` hasta que el pipeline completa o se cancela» |
| 4 | `backend/docs/openapi.yaml` | Descripción de `GenerationSummary` (`:1315-1321`) y de `Generation.summary` (`:1347-1350`) |
| 5 | `backend/tests/test_pipeline.py` | Casos nuevos de §6.2 (escritura por etapa, fallo con summary y orden); ajustar cualquier expectativa que cuente `update_summary` |
| 6 | `backend/tests/test_recovery.py` | Comprobar summary tras recuperación de arranque (`:12-48,51-77`) |
| 7 | `backend/tests/test_generations_api.py` | Añadir `summary` no nulo en `test_injected_failure_at_p4` (`:130-149`); el resto sigue igual |
| 8 | `backend/docs/prompts_fases/Fase 12/fase12.md` | Fila F12-03 en §3 y nota en §7 (al implementar, a 🟡) |
| 9 | `backend/docs/prompts_fases/Fase 12/issue_f12-03_summary_publicado_por_etapa.md` | Este issue (actualización en sitio: cabecera 🟡, checklist §9, §11) |

**No se toca**

- `backend/supabase/schema.sql`, `backend/supabase/seed.sql`, RPC y
  `backend/ai_service/repositories/supabase_pipeline_results.py`.
- `backend/ai_service/pipeline/**` (orquestador, eventos, etapas P1–P7, contratos, catálogo):
  las etapas ya persisten lo que deben; el cambio es solo cuándo se escribe `summary`.
- `backend/ai_service/repositories/generations.py`, `supabase_generations.py`,
  `in_memory.py`: `build_summary`/`update_summary` ya existen y no cambian.
- `backend/ai_service/api/routes/generations.py`, `services/results.py`, `schemas/results.py`.
- Frontend completo (`frontend/**`), que vive en la rama de d-23.
- `backend/tests/test_contract.py` (solo corre con el YAML nuevo; no se le cambian casos).
- Este `.md` no se reescribe en su parte histórica; se actualiza en sitio.

## 6. Pruebas

### 6.1 Comandos

Desde `backend/`:

```bash
venv/Scripts/python.exe -m pytest tests/test_pipeline.py tests/test_recovery.py tests/test_generations_api.py tests/test_contract.py -q
venv/Scripts/python.exe -m pytest -q
```

### 6.2 Casos mínimos

En `backend/tests/test_pipeline.py` (usar `store`/`add_generation` de `tests/conftest.py` y
`tests/factories.py`; el patrón de repositorio grabador está en `test_pipeline.py:370-387`):

1. **Una escritura por etapa que persiste.** Subclase de `InMemoryGenerationsRepository` que
   anote `"summary"` en `update_summary`; `PipelineRunService(repo, build_stub_stages(0))`
   (las 7 etapas `completed`): tras la corrida hay **5** escrituras de summary (P1, P2, P4, P6
   y cierre) y **ninguna** atribuible a P3, P5 ni P7. Si se prefiere, anotar el `stage_key`
   en una lista al recibir cada `StageCompleted` del reporter y comprobar `["p1","p2","p4","p6",
   "completed"]`.
2. **Fallo bloqueante deja summary y en orden.** `PipelineRunService` con
   `build_stub_stages(0, "p2")`: `record.status == FAILED`, `record.summary` no nulo (en
   memoria: `set(summary.values()) == {0}`) y la secuencia de escrituras termina en
   `"summary"` y luego `"failed"`.
3. **Error no previsto en una escritura de estado** (patrón `test_failed_state_write_marks_generation_failed`
   `:73-87`): la generación queda `failed` y con summary no nulo.
4. **Cancelación** (`:315-326`, `:328-344`): el `summary` parcial y el orden
   `["running","summary","cancelled"]` (`:370-387`) se conservan; el test de orden no cambia
   porque la cancelación se pide antes de P1 (no hay `StageCompleted`).
5. **P6 fallida por umbral** (si ya hay stub o se puede provocar con `StageError`): summary no
   nulo con ceros y `test_cases_failed_units == 0`; el error de la etapa conserva su código.
6. **`stop_after`** (patrón `test_run_service_stop_after_p4_completes_with_partial_summary`
   `:245-261`): sigue `completed` con summary de ceros; ahora con escrituras tras P1/P2/P4.
7. **API** (`tests/test_generations_api.py`): `POST` sigue devolviendo `summary: null`
   (`:48`); `test_happy_path_completes_all_stages` (`:72-92`) igual;
   `test_injected_failure_at_p4` (`:130-149`): añadir
   `assert body["summary"] == {"user_stories_count": 0, "requirements_count": 0, "clusters_count": 0, "test_cases_count": 0, "test_cases_failed_units": 0}`.
8. **Recuperación** (`tests/test_recovery.py:12-48,51-77`): las activas cerradas al arrancar
   tienen summary no nulo; la `completed` previa no se toca.
9. **Contrato** (`tests/test_contract.py`): verde con el YAML actualizado.
10. **Capa integración (gated, si se corre)**: en `tests/integration/test_generation_lifecycle.py:111-131`
    (T-F8-05) sembrar filas y llamar al reporter con `StageCompleted` de P1/P2: el summary
    persistido refleja los conteos. Si la capa no se corre en la máquina, cubrirlo con el fake
    en memoria sembrando `store.user_stories[gid]` / `store.requirements[gid]`.

### 6.3 Flujo encadenado con d-23 y handoff

El responsable pidió (2026-12-27, chat) que el implementador haga los dos issues seguidos, sin
esperar la revisión del primero (misma mecánica que F12-02 → d-21).

1. **Rama backend:** crear `issue_f12-03` desde `origin/main` (con la documentación ya
   mergeada). Implementar §4–§5, actualizar este `.md` en sitio (cabecera a 🟡 y §11 con el
   output real) y la fila F12-03 de `fase12.md` a 🟡 implementado-pendiente-de-revisión; commit
   y push; dejarla lista para revisión. **No esperar el merge.**
2. **Rama frontend:** inmediatamente crear `issue_d-23` **desde `issue_f12-03`** (apilada, no
   desde `main`: el `summary` por etapa aún no está mergeado) e implementar d-23 contra el
   backend de esa rama (levantado desde `issue_f12-03`, sin mock del summary); actualizar
   `issue_d-23_resultados_generacion_en_curso.md` a 🟡 con evidencia y dejar también la rama.
   Antes de implementar d-23, d-30 (refresco manual compartido,
   `frontend/docs/issues/issue_d-30_refresco_manual_compartido.md`) debe estar implementado y
   mergeado en `main`; si `issue_f12-03` se creó antes, mergear `main` en ella para traer
   `useManualRefresh` y `RefreshButton` (d-23 §7.3).
3. **Dos PRs:** el de F12-03 apunta a `main`; el de d-23 se abre contra `issue_f12-03` (o se
   rebasa sobre `main` cuando F12-03 se mergee). El responsable revisa y mergea F12-03 primero.
   `git show --stat` de cada rama acotado a su issue: la de d-23 no toca backend; la de F12-03
   no toca frontend.
4. Si la revisión de F12-03 pide cambios, se aplican en `issue_f12-03` y se rebasa `issue_d-23`
   sobre la nueva punta antes de seguir; no se duplican commits de backend en la rama de
   frontend.

Handoff backend: «Revisa
`backend/docs/prompts_fases/Fase 12/issue_f12-03_summary_publicado_por_etapa.md` e implémentalo
según su tabla §5 y las pruebas §6; actualiza el issue en sitio a 🟡 con la evidencia y deja la
rama `issue_f12-03` para revisión. No esperes el merge: continúa con
`frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` en `issue_d-23` desde
`issue_f12-03` (con `main` mergeado si d-30 ya está en `main`) y deja también esa rama para
revisión.»

## 7. Decisiones (cerradas)

| D | Decisión | Estado |
|---|---|---|
| D-1 | `summary` deja de escribirse solo al cerrar: se publica como conteos de lo persistido al cerrar cada etapa que persiste y en todo cierre (`completed`, `cancelled`, `failed`, interrupción). Sustituye la letra de D-F7-8 (el `summary` deja de ser `null` mientras corre o si falla). | Cerrada (diseño; respalda el pedido de #97) |
| D-2 | El orden `summary` → estado final se mantiene en todos los cierres; en `failed` y en la interrupción por reinicio también se escribe. | Cerrada (diseño) |
| D-3 | No se persiste nada nuevo a mitad de etapa: los conteos solo cambian al cerrar P1, P2, P4 y P6 (D-F7-7 y D-F7-2 intactos). | Cerrada (diseño) |

Sin decisiones abiertas.

## 8. Riesgos

- **Una escritura de `summary` puede tumbar el pipeline a mitad de una etapa.** `report`
  propaga errores igual que hoy con `update_stage` (`orchestrator.py:60`): el orquestador se
  detiene, `PipelineRunService.run` lo atrapa y `_fail_safely` marca `failed`; queda el último
  summary publicado. Es el mismo contrato que las escrituras de estado actuales; anotarlo en
  §11 si se observa.
- **Ventana entre etapa cerrada y summary escrito.** Entre `update_stage(completed)` y
  `_write_summary()` un lector puede ver la etapa cerrada con el summary anterior
  (milisegundos). Es la semántica querida (conteos de lo persistido; no hay transacción que
  abarque ambos) — no intentar «arreglarlo» con una transacción.
- **`build_summary` ×5:** hasta 20 COUNT por generación; en Supabase cada uno va en
  `asyncio.to_thread` (`supabase_generations.py:70-72`) y no bloquea el event loop. Medir por
  si una tabla creciera; no cambiar el método de conteo.
- **Tests que fijan orden o conteos:** `test_summary_is_written_before_the_cancelled_status`
  (`test_pipeline.py:370-387`) debe seguir en verde tal cual (cancelación antes de P1 → no hay
  `StageCompleted`). Cualquier test que cuente llamadas a `update_summary` se actualiza en el
  mismo commit.
- **P6 fallida por umbral:** `test_cases_failed_units` en `0`; no es un defecto (queda
  documentado en el YAML y aquí). Si se quisiera el número de unidades fallidas habría que
  cambiar el contrato (otro issue).
- **Consumidores del SPA con `summary` no nulo antes de terminar:** revisar que nadie decida
  estado a partir de `summary`; hoy `reuseCandidate.ts:27-35` exige P2 `completed` y
  `ExecutionPage.tsx:184-190` solo pinta el resumen si existe. El issue d-23 lo contrasta.
- **Documentación histórica:** los documentos de Fase 7 citan el comportamiento previo de
  D-F7-8; no se reescriben (son históricos); la semántica vigente queda en el YAML, la
  docstring y `pipeline_runs.py:1-18`.

## 9. Criterios de cierre (checklist)

- [x] `summary` se escribe tras `StageCompleted` de P1, P2, P4 y P6 (no de P3/P5/P7) y con la
      cuenta correcta de filas persistidas.
- [x] `pipeline_failed` escribe `summary` antes de pasar la generación a `failed`; `_fail_safely`
      y `recover_interrupted_generations` también dejan `summary` no nulo.
- [x] `test_cases_failed_units` conserva su fuente (`P6Output.failed_units`) y queda en `0`
      cuando no hay `P6Output`; documentado en `openapi.yaml`.
- [x] `openapi.yaml` (descripciones de `GenerationSummary` y `Generation.summary`) y las
      docstrings (`schemas/generations.py:115-121`, `services/generations.py:47`,
      `pipeline_runs.py:1-18`) actualizadas; `test_contract.py` verde.
- [x] Tests nuevos/ajustados según §6.2; `pytest` de los archivos de §6.1 y suite completa
      verdes (§6.1 verde también en la revisión de cierre: 91 passed; en la suite completa
      quedan 8 fallos previos y ajenos, ver §11.3); output real pegado en §11.
- [x] `git diff --stat` acotado a §5: sin cambios en `schema.sql`, RPC, etapas ni frontend
      (con un archivo de test añadido, ver §11.2).
- [x] Este `.md` actualizado en sitio (cabecera 🟡, §11 con evidencia real) y la fila F12-03
      de `fase12.md` a 🟡; rama `issue_f12-03` empujada y dejada para revisión.
- [x] Continuación encadenada: `issue_d-23` creada desde `issue_f12-03`, implementada contra el
      backend de esa rama y dejada también para revisión sin esperar el merge de F12-03.
      Reanudada tras el merge de d-30 en `main`: d-23 se implementó en su rama (PR #214,
      `942fe4a`) y se cerró en ✅ (PR #211, 2026-12-29).

## 10. Referencias

| Tema | Referencia (verificadas sobre `origin/main` `546dec6`, 2026-12-27) |
|---|---|
| Reporter y transiciones | `backend/ai_service/services/pipeline_runs.py:1-18,70-130,132-147` |
| Escritura de estado al ejecutar y fallos | `backend/ai_service/services/pipeline_runs.py:164-179,181-201,204-214` |
| Orquestador (eventos, bloqueo) | `backend/ai_service/pipeline/orchestrator.py:51-141` (`StageCompleted` `:105-113`, `StageFailed` `:118-125`, bloqueante `:126-134`) |
| Eventos | `backend/ai_service/pipeline/events.py:25-32,59-62` |
| Etapas y persistencia | P1 `pipeline/stages/p1_normalize.py:131`; P2 `:139,244`; P4 `:104`; P6 `:113-150,173-204,337-346,348-369` |
| Schema `summary` | `backend/ai_service/schemas/generations.py:11-16,38-40,115-130,132-148` |
| Servicio de lectura | `backend/ai_service/services/generations.py:46-82,100-143,173-188` |
| Resultados parciales | `backend/ai_service/services/results.py:22-35` |
| Repositorios | `repositories/generations.py:92-101`; `repositories/supabase_generations.py:234-262,300-323`; `repositories/in_memory.py:268-282` |
| Contrato | `backend/docs/openapi.yaml:1315-1321,1347-1350,387,458-462,533-538` |
| Tests | `backend/tests/test_pipeline.py:73-87,245-261,315-326,328-344,370-387`; `test_generations_api.py:39-92,130-149`; `test_recovery.py:12-77`; `test_contract.py:39-108` |
| Issue de frontend dependiente | `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` (misma rama de docs) |

## 11. Estado de implementación

**2026-12-29 — implementado; ✅ revisado y cerrado el 2026-12-30** (rama `issue_f12-03` desde
`origin/main` `13f3d7f`, mergeada en `main` con la PR #212 `e2ef4c7`; revisión de cierre del
agente en sesión + confirmación del responsable en chat).

### 11.1 Contraste de §1 con el árbol vivo

- Entre `546dec6` y `13f3d7f` no cambiaron `pipeline_runs.py`, `schemas/generations.py`,
  `services/generations.py`, `supabase_generations.py` ni `pipeline/**`: §1 coincide.
- Solo se desplazaron líneas (d-13): en `openapi.yaml`, `GenerationSummary` estaba en `:1342` y
  `Generation.summary` en `:1374`; `in_memory.py` también creció. Se localizó por texto.

### 11.2 Desvíos respecto del diseño (para confirmar en la revisión)

1. **`test_cases_failed_units` en `_fail_safely` (§4.3) y en la recuperación (§4.4).** El código
   de ejemplo llama a `build_summary(generation_id)` sin `failed_units`. Ahora que P6 publica su
   conteo al cerrar, un error o un reinicio posterior (P7 o cierre) lo pisaría con `0`, en contra
   de §4.5 («P6 completada → valor final»). Por eso `_fail_safely` recibe el `context` y usa su
   `P6Output`, y la recuperación conserva el valor ya publicado en `summary` (una lectura
   `get_by_id` más por generación interrumpida). Sin `P6Output` ni valor previo sigue siendo `0`.
2. **`backend/tests/test_stages_wiring.py`, fuera de la tabla §5.**
   `test_all_p6_units_failing_with_zero_threshold_fails_generation` exigía `summary is None` en
   una `failed`, justo lo que este issue cambia. Solo se actualizó esa expectativa: 1 HU, 1 RF y
   ceros. Cubre además el caso 5 de §6.2 con la P6 real.

En la recuperación de arranque el orden es estado final → `summary` (lo fija §4.4, porque
`mark_interrupted` no cambia); D-2 solo se cumple ahí en cuanto a que `summary` se escribe. Si esa
escritura falla, la generación ya está cerrada y un arranque posterior no la reintenta.

### 11.3 Pruebas

Desde `backend/`, los archivos de §6.1:

```text
venv/Scripts/python.exe -m pytest tests/test_pipeline.py tests/test_recovery.py tests/test_generations_api.py tests/test_contract.py -q
91 passed in 7.68s
```

Suite completa, repartida por archivos en 4 procesos de `pytest` en paralelo (1006 tests, los
mismos que recoge `pytest --collect-only`):

```text
91 passed in 7.68s
209 passed in 18.81s
345 passed in 11.94s
8 failed, 353 passed, 15 deselected, 2 warnings in 26.78s
```

Total: 998 pasan y 8 fallan. **Los 8 fallos son previos y ajenos**: todos son
`tests/test_llm_clients.py::test_anthropic_*`, y los mismos 8 fallan en `main` sin estos cambios
(`8 failed, 990 passed, 15 deselected`). El error es `TypeError: Invalid http_client argument;
Expected an instance of httpx.AsyncClient but got httpx2.AsyncClient`: el venv local tiene
`anthropic 0.125.0` y `requirements.txt` pide `>=2.25.0`. No se tocó el venv.

La capa de integración (15 `deselected`) no se corrió; el caso 10 de §6.2 se cubre con el fake en
memoria sembrado (`test_summary_is_published_after_each_persisting_stage`), como prevé el issue.

### 11.4 Alcance del commit de código

```text
582f517 feat(backend): publica el summary al cerrar cada etapa que persiste y en todo cierre (F12-03) (#97)

 backend/ai_service/schemas/generations.py    |   7 +-
 backend/ai_service/services/generations.py   |   6 +-
 backend/ai_service/services/pipeline_runs.py |  46 ++++++--
 backend/docs/openapi.yaml                    |  16 ++-
 backend/tests/test_generations_api.py        |  10 +-
 backend/tests/test_pipeline.py               | 160 +++++++++++++++++++++++++++
 backend/tests/test_recovery.py               |  34 +++++-
 backend/tests/test_stages_wiring.py          |   9 +-
 8 files changed, 266 insertions(+), 22 deletions(-)
```

El commit de documentación toca solo este `.md` y `fase12.md`.

### Revisión y cierre (2026-12-30)

Revisión de cierre del agente en sesión sobre `origin/main` (merge `e2ef4c7`, PR #212) y
confirmación del responsable en chat (2026-12-30). Evidencia:

- Automático, desde `backend/` con el venv: `venv/Scripts/python.exe -m pytest` de los cuatro
  archivos de §6.1 → **91 passed in 2.08s** (mismo conteo declarado en §11.3).
- `git show --stat e2ef4c7`: 10 archivos —los 8 de §5/§11.2 y la actualización en sitio de este
  `.md` y de `fase12.md`—; nada de `schema.sql`, RPC, `pipeline/**`, repositorios, rutas de la
  API, `results` ni frontend (el «No se toca» de §5).
- Conducta cotejada en `main` (`backend/ai_service/services/pipeline_runs.py`): `_write_summary()`
  tras `StageCompleted` solo si la etapa está en `_PERSISTING_STAGES` (P1, P2, P4, P6);
  `PipelineFailed` escribe `summary` antes del estado `failed`; `_fail_safely` publica `summary`
  con el `P6Output` del contexto; `recover_interrupted_generations` conserva el
  `test_cases_failed_units` ya publicado.
- Desvíos de §11.2 aceptados en la revisión (conservar `failed_units` en `_fail_safely` y en la
  recuperación; expectativa de `test_stages_wiring.py`).
- Límite: la suite completa no se re-corrió en la revisión; se coteja el output de §11.3
  (998 pasan y 8 fallan, previos y ajenos, `test_anthropic_*` por la versión del venv).
- Consumidor: d-23 quedó implementado en su rama (PR #214, `942fe4a`) y cerrado en ✅ (PR #211).
- Citas históricas de `openapi.yaml` (§1, §2, §4.6, §5 y §10): tras la PR #212 el archivo tiene
  `GenerationSummary` en `:1342-1349` y `Generation.summary` en `:1379-1382`; no se reescriben.
