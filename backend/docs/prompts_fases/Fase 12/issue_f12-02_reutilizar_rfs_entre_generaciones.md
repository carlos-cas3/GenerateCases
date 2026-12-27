# Issue F12-02 — Reutilizar P1 y P2 de una generación anterior para comparar configuraciones

> **Estado:** ✅ revisado y cerrado (2026-12-27): revisión del agente en sesión + confirmación del responsable tras probar la rama `issue_f12-02` en local — ver §11 y «Revisión y cierre».
> **Prioridad:** alta — desbloquea la comparación con y sin agrupación semántica usando
> exactamente los mismos RF (issue GitHub #46). Sin este mecanismo, P2 vuelve a llamar al LLM
> en cada generación y produce otro conjunto de RF; la comparación no es una ablación.
> **Depende de:** nada nuevo que construir. Las tablas y RPC de persistencia ya existen
> (`supabase/schema.sql:65-115,400-499`); F12-01 ✅ (lectura de resultados, para comprobar los
> artefactos copiados).
> **Tipo:** backend (contrato HTTP + servicio + etapas P1/P2 en modo reutilización + lectura
> de artefactos persistidos); sin cambios de `schema.sql`, `config_snapshot` ni del contrato de
> la respuesta `Generation`. El modal y la detección de contenido viven en el issue de
> frontend `frontend/docs/issues/issue_d-21_reutilizar_rfs_modal.md`, que depende de este.
> **Relacionado en GitHub:** **#46** (OPEN, «Reutilizar documento subido con otra
> configuración») y su comentario: P2 tiene el mismo prompt para ambas configuraciones, pero
> al volver a ejecutarse genera RF distintos y no permite la ablación.
> **Nota de uso:** refs verificadas sobre `main` `b765dad` el 2026-12-24. Quien implementa
> contrasta §1 con el árbol vivo antes de tocar; si algo no coincide, lo anota en §11 y lo
> consulta, no lo corrige en silencio.
> **Flujo de entrega encadenado (decidido 2026-12-24):** se implementa en una rama propia
> desde `main` (p. ej. `issue_f12-02`) y se deja para revisión **sin esperar** a que se
> mergee. Encima de esa rama se crea `issue_d-21` para el frontend; ambas se dejan para
> revisión y el responsable revisa/mergea primero F12-02 y después d-21. Detalle en §6.3.

## Qué hay que hacer (resumen ejecutivo)

Permitir que una generación nueva **reutilice los artefactos de P1 y P2 de una generación
anterior del mismo documento** (mismo contenido byte a byte, comprobado por
`documents.checksum` SHA-256; no por nombre ni extensión) en lugar de volver a ejecutar P1 y
P2. La generación nueva copia las HU, clasificaciones, RF y vínculos HU↔RF a sus propias
filas (UUID nuevos, mismos códigos/descripciones/`source_text`/clasificaciones), marca P1 y P2
como `completed` con procedencia en `runtime_info` y continúa solo con lo que falta según la
configuración nueva: P3→P4→P5→P6 si lleva agrupación semántica, o P3/P4 `skipped` y P5→P6 si
no. No se lee el documento de Storage ni se llama al LLM en P1 ni en P2. P3/P4 nunca se
reutilizan (`P3` no persiste embeddings; `P4` depende de la configuración nueva).

El contrato añade un campo opcional a `POST /api/v1/generations`:
`reuse_from_generation_id`. El frontend (`d-21`) detecta el documento por SHA-256, muestra el
modal y envía o no ese campo; el backend valida la fuente y hace la copia. No hay endpoint
nuevo de detección: el frontend usa `GET /documents` (ya devuelve `checksum`) y
`GET /generations?document_id=…`.

## 1. Contexto del problema (estado actual del código)

### 1.1 El pipeline actual siempre ejecuta P1 y P2

- `POST /api/v1/generations` (`backend/ai_service/api/routes/generations.py:25-36`) llama a
  `GenerationsService.create` (`backend/ai_service/services/generations.py:92-122`): valida
  que el documento existe, crea la generación con sus 7 etapas en `pending` mediante la RPC
  `create_generation` y programa `PipelineRunService.run` con un `PipelineContext` que solo
  lleva `generation_id`, `document_id` y `configuration` (`clustering_enabled`, `method_type`;
  `backend/ai_service/pipeline/context.py:49-97`). No hay forma de pedir que reutilice nada.
- P1 `NormalizeStage` (`backend/ai_service/pipeline/stages/p1_normalize.py:70-122`) lee el
  documento de Storage (`:125-137`), extrae el texto y segmenta las HU (`:150-184`); persiste
  las HU con `persist_p1_user_stories`. P2 `RequirementsStage`
  (`backend/ai_service/pipeline/stages/p2_requirements.py:68-132`) parte las HU procesables
  en lotes, llama al LLM por lote (`:194-271`), consolida y persiste clasificaciones, RF y
  vínculos con `persist_p2_requirements` (`:117`). Aunque P2 use el mismo prompt para las dos
  configuraciones, el LLM no es determinista entre llamadas: dos ejecuciones producen RF
  distintos (el motivo del comentario de #46).
- P3 y P4 se omiten si `semantic_clustering_enabled=false`
  (`backend/ai_service/pipeline/orchestrator.py:44-50`). P3 no persiste embeddings (solo
  memoria P3→P4); P4 persiste clústeres con `persist_p4_clusters`
  (`backend/ai_service/pipeline/stages/p4_clustering.py:64-111`). P5 lee `p1_output`,
  `p2_output` y `p4_output` y deriva la estrategia de la presencia de P4
  (`backend/ai_service/pipeline/stages/p5_context.py:61-66`); P6 lee solo el contexto de P5;
  P7 es stub no bloqueante. Todo lo que necesita P5/P6 de un RF es su `code`, `description`
  y las HU de origen (`backend/ai_service/pipeline/contracts/p5.py:39-43`,
  `backend/ai_service/pipeline/stages/p6_generation.py:434-455`).

### 1.2 Lo persistido alcanza para reconstruir P1 y P2

- La tabla `user_stories` (`backend/supabase/schema.sql:65-87`) guarda `id`, `generation_id`,
  `code`, `original_text`, `role`, `action` (objetivo), `goal` (beneficio),
  `validation_status`, `classification`, `classification_rationale`,
  `clarification_items` y `position`. La RPC `persist_p1_user_stories`
  (`backend/supabase/schema.sql:400-420`) escribe los campos de P1; `persist_p2_requirements`
  (`backend/supabase/schema.sql:427-499`) actualiza la clasificación de cada HU e inserta RF y
  vínculos.
- `functional_requirements` (`backend/supabase/schema.sql:92-100`) guarda `id`, `code`,
  `description`, `source_text`; `user_story_requirements` (`:105-114`) guarda los vínculos
  HU↔RF. `P2Output.to_rpc_payload` (`backend/ai_service/pipeline/contracts/p2.py:242-258`) ya
  demuestra que eso es exactamente lo que P2 persiste.
- Lo que **no** se persiste de P1/P2: `content_sections` y `issues` de cada HU, `benefit_marker`,
  `normalized_text`, `unresolved_fragments`, y de P2 `quality`/`findings`. P5/P6 no leen nada de
  eso salvo `content_sections` de la HU al armar el mensaje de P6
  (`backend/ai_service/pipeline/stages/p6_generation.py:440-443`), y esas secciones se
  recalculan del `original_text` con el mismo parser determinista de P1
  (`backend/ai_service/pipeline/stages/p1_normalize.py:294-311`). `quality`/`findings` no los
  usa ninguna etapa posterior.
- La persistencia es idempotente por `(generation_id, code)` y cada RF lleva un `id` UUID
  generado al persistir (`backend/supabase/schema.sql:467-498`): para copiar a la generación
  nueva hay que generar UUID nuevos de HU y RF, no reutilizar los UUID de la generación origen
  (colisionarían con la PK global).

### 1.3 Lo que falta y por qué la copia es de la generación nueva

- Una generación es autocontenida: resultados, summary, trazabilidad y la FK de P4/P6 se
  indexan por `generation_id`; no se pueden colgar filas de dos generaciones. La generación
  nueva debe tener sus propias filas de HU/RF/clasificaciones (copiadas de la origen) para que
  P3–P6, el resumen y `GET /generations/{id}/…` funcionen sin tocar la origen.
- No existe un método de lectura de esos artefactos en el puerto de persistencia
  (`backend/ai_service/repositories/pipeline_results.py:13-43` solo expone las cuatro RPC de
  escritura), ni un modo de reutilización en P1/P2, ni el campo en el contrato
  (`backend/ai_service/schemas/generations.py:43-70`; `backend/docs/openapi.yaml:1199-1205`).
- El frontend hoy siempre sube el archivo (`useStartGeneration` →
  `generationService.uploadDocument` → `POST /documents`) y luego crea la generación; d-17
  renombra duplicados por nombre, no compara contenido. El `checksum` ya existe y se devuelve
  en `GET /documents` (`backend/ai_service/services/documents.py:62-104`,
  `backend/ai_service/schemas/documents.py:14-22`), pero el frontend no lo usa. Eso se resuelve
  en d-21, no aquí.

### 1.4 Restricciones del repo que la implementación debe respetar

- `backend/tests/test_contract.py` valida las respuestas contra `backend/docs/openapi.yaml`;
  cualquier campo o respuesta de error nueva exige actualizar el YAML en el mismo issue.
- No se cambia `schema.sql` ni se añaden RPC: se usan `persist_p1_user_stories` y
  `persist_p2_requirements` para copiar a la generación nueva.
- El `config_snapshot` de la generación sigue guardando solo `semantic_clustering_enabled` y
  `method_type` (`backend/ai_service/services/generations.py:102-105`); la procedencia de la
  reutilización va en `runtime_info` de P1/P2, que ya es JSON libre
  (`backend/supabase/schema.sql:43-60`).
- Los tests de API usan `InMemoryStore`/`InMemoryPipelineResultsRepository`
  (`backend/tests/conftest.py:31-88`; `backend/ai_service/repositories/in_memory.py:50-70,324-363`);
  el fake debe implementar la lectura nueva con la misma semántica que Supabase.

## 2. Objetivos medibles

1. `POST /api/v1/generations` sin `reuse_from_generation_id` se comporta exactamente igual que
   hoy: `202`, siete etapas `pending`, misma configuración y mismo `config_snapshot` (los tests
   existentes de `test_generations_api.py` y `test_contract.py` pasan sin cambios de
   expectativas).
2. Con `reuse_from_generation_id` válido (fuente del mismo documento por `checksum`, P1 y P2
   `completed`, al menos 1 RF): la respuesta es `202`; la generación nueva tiene copias de las
   HU (mismos `code`, `position`, `original_text`, `role`, `action`, `goal`,
   `validation_status`), clasificaciones (`classification`, `classification_rationale`,
   `clarification_items`), RF (`code`, `description`, `source_text`) y vínculos HU↔RF; todos
   los `id` de filas de la generación nueva son nuevos y distintos de los de la origen; la
   generación origen no se modifica.
3. En el pipeline de esa generación, P1 y P2 terminan `completed`, con `llm_runs=[]` y sin
   descargas de Storage ni llamadas al LLM en esas etapas; su `runtime_info` incluye
   `reused_from_generation_id` (UUID de la origen), `reused: true` y los conteos coherentes
   (`stories_identified`, `valid_count`, `warning_count`, `invalid_count` en P1;
   `stories_processed`, `requirements_count` en P2).
4. El resto de etapas depende **solo** de `semantic_clustering_enabled`:
   - `true`: P3 y P4 `completed`, P5 con `strategy="by_cluster"`, P6 `completed`, P7 `completed`.
   - `false`: P3 y P4 `skipped`, P5 con `strategy="by_user_story"`, P6 `completed`, P7 `completed`.
   La generación termina `completed` y su `summary` tiene los mismos
   `user_stories_count`/`requirements_count` que la origen.
5. La identidad se decide por `documents.checksum` SHA-256: dos documentos distintos con el
   mismo contenido (mismo checksum, distinto nombre y/o fila) son reutilizables; dos con el
   mismo nombre pero distinto checksum se rechazan con `409 REUSE_SOURCE_INVALID`
   (`details.reason="document_mismatch"`). El mismo `document_id` de la origen también vale.
6. Errores exactos de creación, sin crear filas de generación:
   - `reuse_from_generation_id` inexistente → `404 REUSE_SOURCE_NOT_FOUND`.
   - fuente con checksum distinto → `409 REUSE_SOURCE_INVALID` (`document_mismatch`).
   - fuente con P1 no `completed` → `409 REUSE_SOURCE_INVALID`
     (`p1_not_completed`); P2 no `completed` → `p2_not_completed`.
   - fuente con P2 `completed` pero `requirements_count` ausente/0 →
     `409 REUSE_SOURCE_INVALID` (`no_requirements`).
7. Los 6 GET de resultados (F12-01) sobre la generación nueva devuelven las HU, RF y clústeres
   nuevos; los `code` de RF son los mismos que los de la generación origen.
8. `git diff --stat` no toca `backend/supabase/schema.sql`, `backend/ai_service/config.py`,
   `backend/ai_service/prompts/**`, P3–P7 ni el frontend; `backend/docs/openapi.yaml` cambia
   solo lo indicado en §4.1.
9. `venv/Scripts/python.exe -m pytest -q` verde (más los tests nuevos de §6); output real en §11.

## 3. Alcance

**Dentro**

- Contrato `CreateGenerationRequest` con `reuse_from_generation_id` opcional y errores de
  reutilización en `backend/docs/openapi.yaml` y en los modelos/servicio.
- Validación en `GenerationsService.create` de: existencia de la generación origen, igualdad
  de `checksum` entre el documento destino y el documento de la origen, P1 y P2 `completed` y
  `requirements_count > 0` en el `runtime_info` de P2.
- `PipelineContext.reuse_from_generation_id` y modo de reutilización de P1 y P2: lectura de
  los artefactos persistidos de la generación origen (nuevo método en el puerto
  `PipelineResultsRepository`), reconstrucción de `P1Output`/`P2Output`, persistencia de la
  copia en la generación nueva con las RPC existentes.
- Tests unitarios, de API, de wiring real y de contrato.

**Fuera**

- Frontend, detección por hash, modal y llamada con `reuse_from_generation_id`: issue d-21.
- Cualquier cambio de `schema.sql`, RPC, tablas, columnas o una tabla de procedencia; la
  procedencia va en `runtime_info` JSON.
- Reutilizar P3/P4 (embeddings/clústeres) o P5/P6; solo se reutilizan P1 y P2.
- Reutilizar P1/P2 de una fuente cuyo P1 o P2 no esté `completed` (cancelada/fallida a medias)
  o con 0 RF: se rechaza, no se hace reanudación parcial.
- Comparar “mismo texto en otro formato” (PDF vs DOCX vs TXT): la identidad es el archivo byte
  a byte por SHA-256; comparar texto extraído queda fuera.
- Fallback automático a P2 completo si la reutilización falla en tiempo de ejecución: la
  generación falla con el código de etapa correspondiente y el usuario reintenta sin reutilizar.
- Endpoint de búsqueda de candidatos o cambios en `GET /documents`/`GET /generations`; el
  frontend usa los listados existentes.

## 4. Diseño

### 4.1 Contrato HTTP (`backend/docs/openapi.yaml`)

- En `CreateGenerationRequest` (`backend/docs/openapi.yaml:1199-1205`) añadir la propiedad
  opcional:

  ```yaml
  reuse_from_generation_id:
    type: string
    format: uuid
    description: >-
      Generación origen cuyos artefactos de P1 y P2 se copian a esta generación. Debe ser del
      mismo documento (mismo checksum SHA-256), tener P1 y P2 en `completed` y al menos 1 RF.
  ```

  `required` sigue siendo solo `[document_id]`; `additionalProperties: false` no cambia.
  Ausente (o `null`, que el modelo trata como ausente) = generación normal.
- `POST /api/v1/generations` (`backend/docs/openapi.yaml:336-408`): ampliar la descripción
  (si viene `reuse_from_generation_id`, P1/P2 se copian y el pipeline sigue en P3/P5 según la
  configuración; no se llama al LLM en P1/P2). Añadir la respuesta `409` con el nuevo
  componente `ReuseSourceInvalid` (mismo esquema `Error`, ejemplo
  `code: REUSE_SOURCE_INVALID`, `details.reason: document_mismatch`) y ajustar la descripción
  del `404` ya existente para incluir «documento o generación origen inexistente»; añadir el
  componente `ReuseSourceNotFound` (`code: REUSE_SOURCE_NOT_FOUND`) y referenciarlo en el
  `404` (si el generador de OpenAPI no permite dos `$ref` en la misma respuesta, usar un
  `description` con ejemplos o un componente combinado; el esquema de error es el mismo
  `Error`).
- `CreateGenerationRequest` en `backend/ai_service/schemas/generations.py:63-70`: añadir
  `reuse_from_generation_id: UUID | None = None`. El resto de modelos HTTP no cambian; la
  respuesta `202` sigue siendo `Generation`.
- Actualizar ejemplos/descripciones del YAML y los tests de contrato; no cambiar operaciones
  ni otros endpoints.

### 4.2 Errores de dominio y validación en el servicio

- Nuevos `AppError` en `backend/ai_service/core/errors.py` (junto a los de generación,
  `:53-65`) y su mapa en `backend/ai_service/api/errors.py:30-44`:
  - `ReuseSourceNotFound` — code `REUSE_SOURCE_NOT_FOUND`, mensaje «La generación origen
    indicada no existe.», HTTP 404.
  - `ReuseSourceInvalid` — code `REUSE_SOURCE_INVALID`, mensaje «La generación origen no se
    puede reutilizar.», HTTP 409, `details={"reason": "<motivo>"}`.
- En `GenerationsService.create` (`backend/ai_service/services/generations.py:92-122`), tras
  validar el documento destino (`DocumentNotFound`), si llega `reuse_from_generation_id`:
  1. `source = await generations.get_by_id(reuse_id)`; si es `None` →
     `ReuseSourceNotFound`.
  2. Leer el documento de la origen con `documents.get_by_id(source.document_id)` y comparar
     `source_document.checksum == target_document.checksum`. Si difieren →
     `ReuseSourceInvalid(details={"reason": "document_mismatch"})`. No se compara filename ni
     file_type.
  3. Buscar en `source.stages` las etapas `p1` y `p2`: exigir `status == COMPLETED`; si no,
     `reason` `"p1_not_completed"` o `"p2_not_completed"`.
  4. Leer `requirements_count` del `runtime_info` de P2 de la origen (clave que P2 escribe en
     `backend/ai_service/pipeline/stages/p2_requirements.py:134-149`); si no es entero > 0 →
     `reason="no_requirements"`.
  - No se exige que la configuración sea opuesta ni que la generación origen esté en estado
    final: basta que P1 y P2 estén `completed` (una origen fallida en P4 o aún corriendo P6
    tiene P1/P2 válidos e inmutables). La UI de d-21 solo ofrece la configuración opuesta.
  - El `config_snapshot` sigue siendo `{"semantic_clustering_enabled", "method_type"}`; no se
    le añaden claves. La procedencia va en `runtime_info` de P1/P2 y en el log.
  - Construir el `PipelineContext` con `reuse_from_generation_id=reuse_id` (nuevo campo) y
    programar el pipeline como hoy; log `Generación creada y programada generation_id=…` con
    `reuse_from_generation_id=…` si aplica.

### 4.3 Puerto de lectura de artefactos para reutilizar

- Añadir al puerto `PipelineResultsRepository` (`backend/ai_service/repositories/pipeline_results.py:13-43`)
  un método de lectura, por ejemplo:

  `async def load_reusable_artifacts(self, generation_id: UUID) -> ReusableArtifacts | None`

  con records internos (p. ej. en el mismo módulo o en `schemas/records.py`) que representen:
  - `StoredUserStory`: `code`, `position`, `original_text`, `role`, `objective` (de `action`),
    `benefit` (de `goal`), `validation_status`, `classification`,
    `classification_rationale`, `clarification_items`.
  - `StoredRequirement`: `code`, `description`, `source_text`, `user_story_codes`.
  - `ReusableArtifacts`: `user_stories` ordenadas por `position` (nulos al final) y `code`, y
    `requirements` ordenadas por `code`. Devuelve `None` si la generación no existe/no tiene
    filas; si faltan vínculos o hay filas incoherentes, que lo valide quien consume (o lance
    `PersistenceError`).
- Implementación Supabase (`backend/ai_service/repositories/supabase_pipeline_results.py:34-60`):
  tres lecturas PostgREST (`user_stories`, `functional_requirements`,
  `user_story_requirements`) filtrando por `generation_id`, en `asyncio.to_thread`; mapear los
  UUID de HU/RF a códigos para armar `user_story_codes`, ordenar en memoria. Si la fuente
  puede superar las ~1000 filas de PostgREST, paginar por `range` o comprobar el conteo;
  anotarlo en §11 si se deja un límite.
- Implementación fake (`backend/ai_service/repositories/in_memory.py:324-363`): leer
  `store.user_stories`, `store.requirements` y `store.story_requirements` de la generación y
  devolver los mismos records; no mutar el store.
- No hace falta tocar `backend/ai_service/main.py`: `NormalizeStage` y `RequirementsStage` ya
  reciben `results` (`PipelineResultsRepository`) en `build_real_stages`
  (`backend/ai_service/pipeline/stages/__init__.py:145-184`).

### 4.4 Contexto y etapas P1/P2 en modo reutilización

- `PipelineContext` (`backend/ai_service/pipeline/context.py:83-97`): añadir
  `reuse_from_generation_id: UUID | None = None`. Sin el campo (o `None`) el comportamiento
  actual no cambia. `PipelineConfiguration` no cambia.
- **P1 `NormalizeStage.run`** (`backend/ai_service/pipeline/stages/p1_normalize.py:93-122`):
  - Si `context.reuse_from_generation_id is None`: flujo actual intacto (Storage, extractor,
    segmentación, `persist_p1_user_stories`).
  - Si hay reutilización:
    1. `artifacts = await self._results.load_reusable_artifacts(source_id)`; si es `None` o
       no tiene `user_stories` → `StageError("REUSE_SOURCE_UNAVAILABLE", …)`.
    2. Reconstruir `P1Output` con `UserStory` nuevos: `id=uuid4()`, mismos `code`,
       `original_text`, `role`, `objective`, `benefit`, `validation_status`, `position`, y
       `content_sections` recalculadas del `original_text` con el mismo parser (`_sections` de
       `p1_normalize.py:294-311`; se puede extraer a helper público para no duplicar). Los
       `issues` originales no se persisten (D-22): para una HU `valid_with_warnings` se añade
       una incidencia marcadora interna (p. ej. `rule_code="REUSED_FROM_GENERATION"`) que
       satisface el contrato de `UserStory` y no se persiste; `unresolved_fragments=()`.
       Calcular `valid_count`, `warning_count`, `invalid_count` desde los estados; validar
       que hay al menos una HU no `invalid` (si no, `REUSE_SOURCE_INVALID`).
    3. Persistir la copia con `persist_p1_user_stories(context.generation_id,
       output.to_rpc_payload())` (`backend/ai_service/pipeline/contracts/p1.py:162-180`). Los
       payloads no llevan clasificación; P2 la copia después.
    4. `context.p1_output = output` y devolver `StageResult(runtime_info={...})` con
       `reused: True`, `reused_from_generation_id: str(source_id)`,
       `stories_identified`, `valid_count`, `warning_count`, `invalid_count` (mismas claves
       que consume la UI en `formatStageCounts`), `llm_runs=()`, `warnings=()`. No se toca
       `self._storage` ni `self._extractor` en esta rama.
- **P2 `RequirementsStage.run`** (`backend/ai_service/pipeline/stages/p2_requirements.py:88-132`):
  - Si no hay reutilización: flujo actual intacto (lotes al LLM, consolidación, persistencia).
  - Si hay reutilización:
    1. Cargar artefactos de la fuente; extraer `classifications` de las HU con
       `classification` no nula (`category = StoryClassificationCategory(valor)`,
       `rationale = classification_rationale`, `clarification_items` tupla) y
       `requirements` de los RF con sus `user_story_codes` (orden estable por `code`;
       `FunctionalRequirement` con `id=uuid4()`, `code`, `description`, `source_text`,
       `user_story_codes`). `source_text` opcional tal cual.
    2. Construir `P2Output` (`backend/ai_service/pipeline/contracts/p2.py:207-240`) con
       `stories_without_requirements` derivado (códigos clasificados no cubiertos por ningún
       RF). Antes de persistir, comprobar contra `context.p1_output`: el conjunto de códigos
       de las HU no `invalid` de P1 debe ser exactamente el de las clasificaciones de la
       fuente, y todo `user_story_code` de cada RF debe existir y estar clasificado y no ser
       `no_aplicable`; si no → `StageError("REUSE_SOURCE_INVALID", …)` y **no** se persiste
       nada. Una HU de la fuente sin clasificación o un RF sin vínculos también →
       `REUSE_SOURCE_INVALID`.
    3. Persistir con `persist_p2_requirements(context.generation_id, output.to_rpc_payload())`
       (`backend/ai_service/pipeline/contracts/p2.py:242-258`): inserta RF con UUID nuevos, actualiza clasificación de las HU de la
       generación nueva y crea los vínculos.
    4. `context.p2_output = output`; `StageResult(runtime_info={ "reused": True,
       "reused_from_generation_id": str(source_id), "stories_processed": len(classifications),
       "requirements_count": len(requirements), "batches": 0 }, llm_runs=(), warnings=(),
       skip_remaining=not requirements)`. No se llama al LLM ni al resolvedor de prompts en
       esta rama.
- P3–P7 no se modifican: el orquestador salta P3/P4 según `clustering_enabled`
  (`orchestrator.py:44-50`), P5 elige `by_cluster` si hay `p4_output` o `by_user_story` si no
  (`p5_context.py:65-66`), P6 usa el prompt correspondiente y P7 sigue stub no bloqueante.
- Si la generación origen o sus filas desaparecen entre la creación y la ejecución de P1/P2
  (borrado tras crear la generación; la FK de la nueva generación no apunta a la origen), la
  etapa falla con `REUSE_SOURCE_UNAVAILABLE` (filas ausentes) o `REUSE_SOURCE_INVALID`
  (incoherentes); la generación queda `failed` y no se reintenta sola.

### 4.5 Resumen de validaciones y códigos

| Situación | Capa | HTTP / `error.code` | `details.reason` / nota |
|---|---|---|---|
| Documento destino inexistente | `GenerationsService.create` | `404 DOCUMENT_NOT_FOUND` | Como hoy |
| `reuse_from_generation_id` inexistente | `GenerationsService.create` | `404 REUSE_SOURCE_NOT_FOUND` | Nueva |
| Checksum distinto entre documentos | `GenerationsService.create` | `409 REUSE_SOURCE_INVALID` | `document_mismatch` |
| P1 de la origen no `completed` | `GenerationsService.create` | `409 REUSE_SOURCE_INVALID` | `p1_not_completed` |
| P2 de la origen no `completed` | `GenerationsService.create` | `409 REUSE_SOURCE_INVALID` | `p2_not_completed` |
| P2 `completed` sin RF | `GenerationsService.create` | `409 REUSE_SOURCE_INVALID` | `no_requirements` |
| Artefactos ausentes al ejecutar P1/P2 | `StageError` | Etapa `failed`, `error_code=REUSE_SOURCE_UNAVAILABLE` | Generación `failed` |
| Artefactos incoherentes al reconstruir | `StageError` | Etapa `failed`, `error_code=REUSE_SOURCE_INVALID` | Generación `failed` |

### 4.6 Trazabilidad en `runtime_info` y logs

- P1/P2 reutilizadas exponen en `runtime_info` `reused=true`,
  `reused_from_generation_id`. Opcionalmente, copiar en P2 `source_prompt_version` desde el
  `runtime_info` de P2 de la origen (si se puede leer sin otra consulta; no es requisito).
- Logs en `pipeline_runs`/etapas: `P1 reutilizada generation_id=… reuse_from=… hu=…` y
  `P2 reutilizada generation_id=… reuse_from=… rf=…`, sin texto del documento ni payloads.
- El `Generation.summary` se escribe como siempre al completar/cancelar; los conteos salen de
  las filas nuevas copiadas.

## 5. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `backend/ai_service/schemas/generations.py` | `CreateGenerationRequest.reuse_from_generation_id: UUID \| None = None` |
| 2 | `backend/ai_service/core/errors.py` | Nuevos `ReuseSourceNotFound` y `ReuseSourceInvalid` |
| 3 | `backend/ai_service/api/errors.py` | Mapear los nuevos errores a 404 y 409 |
| 4 | `backend/ai_service/services/generations.py` | Validar fuente reutilizable (checksum, P1/P2 completadas, ≥1 RF) y pasar `reuse_from_generation_id` al contexto y al log |
| 5 | `backend/ai_service/pipeline/context.py` | Campo `reuse_from_generation_id: UUID \| None = None` |
| 6 | `backend/ai_service/repositories/pipeline_results.py` | Método de lectura `load_reusable_artifacts` y records internos |
| 7 | `backend/ai_service/repositories/supabase_pipeline_results.py` | Implementar la lectura PostgREST de HU/RF/vínculos de la generación origen |
| 8 | `backend/ai_service/repositories/in_memory.py` | Implementar la misma lectura en el fake |
| 9 | `backend/ai_service/pipeline/stages/p1_normalize.py` | Rama de reutilización de P1 (reconstruir `P1Output`, copiar HU, `runtime_info`); helper de secciones reutilizable |
| 10 | `backend/ai_service/pipeline/stages/p2_requirements.py` | Rama de reutilización de P2 (reconstruir clasificaciones/RF, validar contra P1, copiar, `runtime_info`) |
| 11 | `backend/docs/openapi.yaml` | Propiedad `reuse_from_generation_id`, descripción del POST, respuestas/ejemplos de error y componentes nuevos |
| 12 | `backend/tests/test_reuse_requirements.py` | **NUEVO**: casos de §6 |
| 13 | `backend/tests/test_contract.py` | Añadir validación del nuevo campo/errores (sin quitar casos existentes) |

**No se toca**

- `backend/supabase/schema.sql` (tablas, columnas, RPC, RLS) y `backend/supabase/seed.sql`.
- `backend/ai_service/services/documents.py`, `backend/ai_service/api/routes/documents.py`,
  `backend/ai_service/api/routes/results.py`, `backend/ai_service/services/results.py`,
  `backend/ai_service/repositories/results.py`, `backend/ai_service/repositories/supabase_results.py`.
- `backend/ai_service/config.py`, `backend/ai_service/main.py`,
  `backend/ai_service/api/routes/generations.py` (el handler ya recibe el schema),
  `backend/ai_service/repositories/generations.py`, `supabase_generations.py`,
  `backend/ai_service/schemas/records.py` (salvo records nuevos si se colocan ahí; ver §4.3).
- Prompts (`backend/ai_service/pipeline/prompts/**`), contratos P3–P7, etapas P3–P7,
  orquestador y `config_snapshot`.
- Frontend (`frontend/**`), que vive en la rama de d-21.
- Tests existentes fuera de `test_contract.py`/`test_reuse_requirements.py`; no se cambian sus
  expectativas (la generación sin `reuse_from_generation_id` debe ser idéntica).

## 6. Pruebas

### 6.1 Comandos

Desde `backend/`:

```bash
venv/Scripts/python.exe -m pytest tests/test_reuse_requirements.py tests/test_contract.py -q
venv/Scripts/python.exe -m pytest -q
```

### 6.2 Casos mínimos

En `backend/tests/test_reuse_requirements.py` (usar el `store`/`client_factory` de
`tests/conftest.py:31-88`; para el flujo real con P3–P6, el `real_client_factory` de
`tests/test_stages_wiring.py:259-290`):

1. **API: creación normal intacta.** `POST /generations` sin `reuse_from_generation_id` sigue
   devolviendo `202`, 7 etapas `pending` y `config_snapshot` con solo las dos claves actuales.
2. **API: reutilización válida.** Sembrar una generación origen con P1/P2 `completed`, HU con
   clasificación y RF con vínculos; crear una segunda generación con
   `reuse_from_generation_id` (misma fila de documento) y configuración opuesta. Comprobar
   `202`, `P1`/`P2` `completed` con `llm_runs=[]` y `runtime_info.reused_from_generation_id` /
   `requirements_count`, `P1Output`/`P2Output` copiados en el store con códigos, descripciones,
   `source_text`, clasificaciones y vínculos idénticos, ids nuevos distintos de los de la
   origen y origen intacta.
3. **Etapas según configuración.** Repetir con origen `clustering_enabled=true` → nueva
   `false`: `p3` y `p4` `skipped`, `p5.runtime_info.strategy == "by_user_story"`, `p6` y `p7`
   `completed`; y origen `false` → nueva `true`: `p3`/`p4` `completed`, `p5` `by_cluster`,
   `p6`/`p7` `completed`. Summary de la nueva con los mismos conteos de HU/RF que la origen y
   clústeres/CP nuevos.
4. **Sin LLM ni Storage en P1/P2.** En el test real, contar llamadas al `FakeLlmClient` /
   respuestas encoladas: si solo se encola la respuesta de P6 para la generación nueva (sin
   respuesta de P2), la generación completa; o usar un fake que falle si se le llama durante
   P1/P2. `FakeDocumentStorage` no registra descargas de la nueva generación (o el extractor
   falso no se invoca).
5. **Identidad por contenido.** Documento destino con otro `document_id` y mismo `checksum`
   pero distinto `filename`/`file_type` → `202` y copia; destino con mismo `filename` pero
   otro `checksum` → `409 REUSE_SOURCE_INVALID`, `details.reason == "document_mismatch"`, sin
   filas nuevas; mismo `document_id` de la origen → `202`.
6. **Errores de elegibilidad.** Id inexistente → `404 REUSE_SOURCE_NOT_FOUND`; P1 pendiente o
   fallida → `409` `p1_not_completed`; P2 pendiente/fallida/cancelada → `409`
   `p2_not_completed`; P2 `completed` con `runtime_info.requirements_count=0` o ausente →
   `409` `no_requirements`; en todos, `store.generations` no gana una generación.
7. **Fuente fallida después de P2 / aún activa.** Origen `failed` en P4 (P1/P2 `completed`) o
   `running` con P2 `completed` → se puede reutilizar y la nueva generación completa según su
   configuración (no se exige estado final de la origen).
8. **Fallo en tiempo de ejecución.** Etapa P1/P2 con `reuse_from_generation_id` cuyo store de
   origen no tiene filas → `StageError` con `REUSE_SOURCE_UNAVAILABLE`; filas incoherentes
   (HU sin clasificación, RF sin vínculo, RF que referencia HU `no_aplicable` o inexistente) →
   `REUSE_SOURCE_INVALID` sin persistir P2; la generación queda `failed`.
9. **Reconstrucción P1.** HU con `validation_status=valid_with_warnings` no tiene issues
   persistidos: la reconstrucción no rompe el contrato y P5/P6 completan; `content_sections`
   se recalculan y son las mismas que las del texto original (`_sections` del parser).
10. **Contrato.** `backend/tests/test_contract.py` valida contra el YAML actualizado:
    `CreateGenerationRequest` con el campo nuevo (documento de OpenAPI) y las respuestas de
    error `REUSE_SOURCE_NOT_FOUND`/`REUSE_SOURCE_INVALID` con el esquema `Error`; los tests de
    contrato existentes siguen pasando.
11. **Regresión de resultados.** Con la generación nueva creada por reutilización, los GET de
    F12-01 (`/user-stories`, `/requirements`, `/clusters`, `/test-cases`) responden 200 con
    los artefactos nuevos y los mismos códigos de RF; `GET /generations/{id}` muestra P1/P2
    `completed` y el `summary` coherente.

### 6.3 Flujo encadenado con d-21 y handoff

Decidido por el responsable el 2026-12-24: el implementador desarrolla las dos issues
seguidas sin esperar a la revisión de la primera.

1. Rama backend: crear `issue_f12-02` desde `origin/main` (con la documentación ya mergeada).
   Implementar §5, actualizar este `.md` en sitio (cabecera a 🟡 y §11 con evidencia real) y
   la fila F12-02 de `fase12.md` a 🟡 implementado-pendiente-de-revisión en la misma rama;
   commit/push y dejar lista para revisión. **No esperar el merge.**
2. Rama frontend: inmediatamente crear `issue_d-21` desde `issue_f12-02` (stacked, no desde
   `main`, porque el endpoint/campo aún no está mergeado). Implementar d-21 contra el backend
   de la rama `issue_f12-02` (levantando el backend local desde esa rama, sin mock del
   endpoint), actualizar `issue_d-21_reutilizar_rfs_modal.md` a 🟡 con evidencia y dejar
   también la rama para revisión.
3. Dos ramas/PRs separados: el PR de F12-02 apunta a `main`; el de d-21 se abre apuntando a
   `issue_f12-02` (o queda en la rama hasta que se mergee F12-02 y se rebasa sobre `main`).
   El responsable revisa y mergea F12-02 primero; después d-21 se rebasa sobre `main` actual
   y se revisa visualmente. `git show --stat` de cada rama debe acotarse a su issue: la rama
   de d-21 no modifica archivos backend; la de F12-02 no modifica frontend.
4. Si la revisión de F12-02 pide cambios, se aplican en `issue_f12-02` y se rebasa
   `issue_d-21` sobre la nueva punta antes de continuar; no se duplican commits de backend en
   la rama de frontend.

Handoff backend: «Revisa
`backend/docs/prompts_fases/Fase 12/issue_f12-02_reutilizar_rfs_entre_generaciones.md` e
impleméntalo según la tabla §5 y las pruebas §6; actualiza el issue en sitio a 🟡 con la
evidencia y deja la rama `issue_f12-02` para revisión. No esperes el merge: continúa con
`frontend/docs/issues/issue_d-21_reutilizar_rfs_modal.md` en `issue_d-21` desde
`issue_f12-02` y deja también esa rama para revisión.»

## 7. Decisiones (cerradas)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se reutilizan P1 y P2 completas de la generación origen: la generación nueva copia sus HU, clasificaciones, RF y vínculos (UUID nuevos) y no ejecuta P1 ni P2 (ni Storage ni LLM). El pipeline sigue en P3 o P5 según la configuración nueva. | Cerrada (responsable, 2026-12-24) |
| D-2 | La identidad del documento es su contenido byte a byte: `documents.checksum` SHA-256 igual entre el documento destino y el documento de la generación origen. Nombre y extensión no importan; mismo texto en otro formato no se detecta. | Cerrada (responsable, 2026-12-24) |
| D-3 | La generación nueva es autocontenida: sus filas de P1/P2 se copian (no se referencian las de la origen); la origen puede borrarse después sin romper los resultados de la nueva (solo queda su id en `runtime_info`). | Cerrada (responsable, 2026-12-24) |
| D-4 | Solo se reutilizan P1 y P2; P3/P4 nunca (P3 no persiste y P4 depende de la configuración) y P5/P6 siempre se ejecutan para la generación nueva; P7 sigue el flujo normal (stub no bloqueante). | Cerrada (responsable, 2026-12-24) |
| D-5 | El backend no exige que la configuración nueva sea la opuesta a la origen; solo valida checksum, P1/P2 completadas y ≥1 RF. La UI de d-21 solo ofrece la configuración opuesta. | Cerrada (diseño) |

## 8. Riesgos

- **Reconstrucción sin metadatos no persistidos.** P1 no guarda `issues` ni
  `benefit_marker`/`normalized_text`; P2 no guarda `quality`/`findings`. P5/P6 no los leen hoy
  (`p5_context.py:216-224`, `p6_generation.py:440-443`), pero si en el futuro una etapa
  empieza a leerlos, la copia no los tendrá; se documenta como limitación y los tests fijan
  la conducta actual.
- **`validation_status=valid_with_warnings`.** El contrato de `UserStory` exige al menos una
  incidencia si el estado es `valid_with_warnings`; se reconstruye con una incidencia
  marcadora interna no persistida. No afecta a P5/P6, que solo filtran `invalid`.
- **Carrera con el borrado de la origen.** La nueva generación no tiene FK a la origen; si se
  borra entre el `POST` y la ejecución, P1/P2 fallan con `REUSE_SOURCE_UNAVAILABLE`; no hay
  fallback automático (el usuario reintenta sin reutilizar). Se prefiere fallo explícito a
  generar RF nuevos en silencio.
- **Lectura PostgREST truncada.** Si la generación origen supera ~1000 filas en alguna de las
  tres tablas, una consulta sin paginar se corta; paginar o comprobar el conteo en el
  adaptador Supabase y anotar el límite en §11. Las generaciones normales están muy por
  debajo.
- **IDs de RF/HU.** Copiar los UUID de la origen violaría la PK global; hay que generar UUID
  nuevos en la reconstrucción. Test 2 de §6 lo verifica.
- **Persistencia no atómica entre P1 y P2.** Si P2 falla tras persistir P1, quedan HU de la
  generación nueva sin clasificación/RF y la generación falla (resultado parcial coherente con
  el comportamiento actual del pipeline); no se marca `completed`.
- **Contrato y validador.** Cualquier divergencia entre el schema pydantic y el YAML rompe
  `test_contract.py`; actualizar ambos y no cambiar `required` ni `additionalProperties`.
- **Duplicación de lógica de secciones.** Si se copia `_sections` en lugar de reutilizarla, la
  reconstrucción de `content_sections` puede divergir del P1 real; extraer/usar el mismo
  helper (`p1_normalize.py:294-311`).

## 9. Criterios de cierre (checklist)

- [x] `CreateGenerationRequest.reuse_from_generation_id` aceptado y validado; `openapi.yaml`
      actualizado; `test_contract.py` verde.
- [x] Errores `REUSE_SOURCE_NOT_FOUND` (404) y `REUSE_SOURCE_INVALID` (409) con los `reason`
      de §4.5 y sin crear generación.
- [x] P1 y P2 en modo reutilización copian HU/clasificaciones/RF/vínculos con UUID nuevos,
      sin LLM ni Storage, y dejan `runtime_info` con procedencia y conteos.
- [x] Con agrupación: P3/P4/P5/P6/P7 según §2.4; sin agrupación: P3/P4 `skipped`, P5
      `by_user_story`, P6/P7 completos.
- [x] `test_reuse_requirements.py` y la suite completa verdes; output real pegado en §11.
- [x] `git diff --stat` acotado a §5: sin cambios en `schema.sql`, `config_snapshot`, prompts,
      P3–P7 ni frontend.
- [x] Este `.md` actualizado en sitio a 🟡 con §11 y la fila F12-02 de `fase12.md` a 🟡
      implementado-pendiente-de-revisión; rama `issue_f12-02` empujada y dejada para revisión.
- [x] Continuación encadenada: `issue_d-21` creada desde `issue_f12-02`, implementada contra
      el backend de esa rama y dejada también para revisión sin esperar el merge de F12-02.

## 10. Referencias

| Tema | Archivo:línea |
|---|---|
| Ruta `POST /generations` y programación | `backend/ai_service/api/routes/generations.py:25-36` |
| `GenerationsService.create` | `backend/ai_service/services/generations.py:92-122` |
| Configuración HTTP y `CreateGenerationRequest` | `backend/ai_service/schemas/generations.py:43-70` |
| Contexto y configuración del pipeline | `backend/ai_service/pipeline/context.py:49-97` |
| Salto de P3/P4 sin clustering | `backend/ai_service/pipeline/orchestrator.py:44-50` |
| P1: etapa, segmentación y secciones | `backend/ai_service/pipeline/stages/p1_normalize.py:70-122,150-184,294-311` |
| P2: etapa, lotes y `runtime_info` | `backend/ai_service/pipeline/stages/p2_requirements.py:68-132,134-149,301-320` |
| Contratos P1 (`UserStory`, `P1Output`) | `backend/ai_service/pipeline/contracts/p1.py:64-101,130-180` |
| Contratos P2 (`StoryClassification`, `FunctionalRequirement`, `P2Output`) | `backend/ai_service/pipeline/contracts/p2.py:25-36,83-103,207-258` |
| Persistencia P1/P2 y tablas | `backend/supabase/schema.sql:65-115,400-499` |
| P4: persistencia de clústeres | `backend/ai_service/pipeline/stages/p4_clustering.py:64-111` |
| P5: estrategia y contexto de HU | `backend/ai_service/pipeline/stages/p5_context.py:61-66,216-224` |
| P6: mensaje con HU/RF | `backend/ai_service/pipeline/stages/p6_generation.py:434-455` |
| Puerto de persistencia y adaptadores | `backend/ai_service/repositories/pipeline_results.py:13-43`; `backend/ai_service/repositories/supabase_pipeline_results.py:34-60`; `backend/ai_service/repositories/in_memory.py:50-70,324-363` |
| Wiring de etapas reales | `backend/ai_service/pipeline/stages/__init__.py:145-184` |
| Errores de dominio y mapa HTTP | `backend/ai_service/core/errors.py:28-65`; `backend/ai_service/api/errors.py:30-44` |
| Contrato OpenAPI de generaciones | `backend/docs/openapi.yaml:336-408,1199-1205` |
| Fixtures de test | `backend/tests/conftest.py:31-88`; `backend/tests/test_stages_wiring.py:259-290`; `backend/tests/test_contract.py:39-108` |
| Issue de frontend dependiente | `frontend/docs/issues/issue_d-21_reutilizar_rfs_modal.md` (se redacta en la misma rama de docs; implementación en `issue_d-21`) |

## 11. Estado de implementación

**2026-12-26 — implementado; ✅ revisado y cerrado el 2026-12-27** (rama `issue_f12-02` desde
`origin/main` `84650ef`; revisión del agente en sesión + confirmación del responsable tras prueba
local).

### 11.1 Qué se hizo

- Contrato: `reuse_from_generation_id` opcional en `POST /generations`; 404
  `REUSE_SOURCE_NOT_FOUND` y 409 `REUSE_SOURCE_INVALID` con `details.reason`.
- Servicio: valida contenido (`checksum`), P1 y P2 `completed` y al menos un RF antes de crear.
- Puerto `load_reusable_artifacts` en los adaptadores de Supabase y en memoria.
- P1 y P2 copian HU, clasificaciones, RF y vínculos con UUID nuevos y dejan `reused` y
  `reused_from_generation_id` en `runtime_info`.

### 11.2 Pruebas automáticas (output real)

Suite completa, lanzada en 6 grupos paralelos que cubren los 34 archivos de `tests/`:

```text
158 + 176 + 292 + 128 + 155 + 80 = 989 passed, 0 failed (15 deselected: integration)
cobertura total 94 % · p1_normalize 97 · p2_requirements 99 · pipeline_results 100
supabase_pipeline_results 95 · services/generations 99
```

Integración (`-m integration tests/integration`), contra Postgres 17 y PostgREST 14.18 locales con
`supabase/schema.sql`: `15 passed`.

Entorno: el `venv` local tenía `anthropic` 0.125 y `requirements.txt` pide 2.23 o superior; con esa
versión fallan 8 `test_anthropic_*` también en `main`. Las cifras son con la versión exigida.

### 11.3 Prueba real

Backend de esta rama, base local, modelo `qwen3.5` en Ollama y embeddings locales. Los archivos se
guardaron en disco en lugar de Supabase Storage. Documento de 1 HU:

| Generación | Origen | P1/P2 | P3/P4 | P5 | Llamadas LLM en P2 | RF |
|---|---|---|---|---|---|---|
| `60de48b6`, sin agrupación | — | ejecutadas | `skipped` | `by_user_story` | 1 | 4 |
| `2eaa1964`, con agrupación | `60de48b6` | reutilizadas | `completed` | `by_cluster` | 0 | los mismos 4 |
| `2d67c260`, sin agrupación, sobre una copia con otro nombre | `2eaa1964` | reutilizadas | `skipped` | `by_user_story` | 0 | los mismos 4 |

En las dos reutilizaciones coinciden código, descripción y `source_text` de los RF, coinciden las HU
y ningún id se repite. El log no registra descargas del documento para ellas. Además:

```text
409 REUSE_SOURCE_INVALID  details.reason = document_mismatch   (mismo nombre base, otros bytes)
404 REUSE_SOURCE_NOT_FOUND
```

Límite de la prueba: con 4 RF, HDBSCAN no formó ningún clúster en `2eaa1964`, así que P6 no generó
casos en ella (es el comportamiento actual con documentos pequeños). La combinación con clústeres y
casos está cubierta en `test_reuse_requirements.py`. Un intento anterior con otro documento falló en
P2 con `LLM_INVALID_OUTPUT` por una respuesta inválida del modelo local, sin relación con la
reutilización.

### 11.4 Desviaciones respecto al diseño

1. Si al ejecutar P2 el origen ya no tiene RF, la etapa falla con `REUSE_SOURCE_UNAVAILABLE` en lugar
   de completar con `skip_remaining`: el servicio ya exigió al menos uno, y así el cambio es visible.
2. El 404 del contrato usa un solo componente, `ReuseSourceNotFound`, con dos ejemplos (documento
   inexistente y origen inexistente).
3. Los helpers de lectura y error viven en `p1_normalize.py` y P2 los importa, para no añadir
   archivos fuera de §5.
4. La lectura de Supabase se pagina, así que no la recorta el máximo de filas de PostgREST.
5. En los RF copiados, `user_story_codes` va ordenado por código: el orden original del LLM no se
   persiste.

### 11.5 Para probarlo en local

Con `PIPELINE_STOP_AFTER_STAGE=p1` en `backend/.env` ninguna generación llega a completar P2 y la API
responde 409 `p2_not_completed`. Hay que ponerlo en `p7`.

### Revisión y cierre (2026-12-27)

Revisión del agente en sesión sobre la rama `issue_f12-02` y confirmación del responsable en chat
(2026-12-27: revisión aprobada tras probar en local; se continúa con la revisión de d-21). Evidencia:

- Automático, desde `backend/` con el `venv`: `python -m pytest tests/test_reuse_requirements.py
  tests/test_contract.py -q` → **52 passed in 1.99s**.
- Backend local de la rama (FastAPI en `127.0.0.1:8000`, `PIPELINE_STOP_AFTER_STAGE=p2` para no
  llamar al LLM en P3–P7), base Supabase alojada del `.env`:
  - documento de prueba `f12-02-prueba-reuse.txt` (SHA-256 `000e9165…`, doc `90a645b2…`) y
    generación origen `d571b33a…` sin agrupación: P1/P2 `completed` (2 HU, 2 RF);
  - generación nueva con `reuse_from_generation_id=d571b33a…` y agrupación activada `471f05bf…`:
    P1 y P2 `completed` con `reused=true` y `reused_from_generation_id`, `batches=0`,
    `requirements_count=2`; mismos códigos `HU-001`/`HU-002` y `RF-001`/`RF-002` con ids nuevos;
  - errores: 404 `REUSE_SOURCE_NOT_FOUND` (id inexistente) y 409 `REUSE_SOURCE_INVALID` con
    `reason` `document_mismatch`, `p1_not_completed` y `p2_not_completed`;
  - desde el SPA de `issue_d-21` contra este mismo backend, «Reutilizar RF» creó `518f5159…` con
    P1/P2 reutilizadas (integración del campo con el modal).
- Un primer intento falló en P2 con 401 del gateway por una clave caducada en `backend/.env`
  (sin relación con el código); corregida la clave, se repitió con los resultados anteriores.
- Límite de la prueba: al cortar tras P2 no se ejecutaron P3–P7 en la generación reutilizada; esa
  continuación está cubierta por la suite (§11.2) y por la prueba real de §11.3.
