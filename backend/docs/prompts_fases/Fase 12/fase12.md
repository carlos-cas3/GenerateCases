# Fase 12 — Lectura de resultados y calibración de P5/P6

> **Estado:** 🟡 abierta (2026-12-14). Igual que F9–F11: este archivo es el **índice** de la
> fase; cada problema va en su propio `issue_f12-XX_<slug>.md` (plantilla de
> `../Fase 9/fase9.md` §5) y se registra como fila en §3. **Nada de código sin issue ni fila**
> (hereda D-F9-1).
> **Fase anterior:** F11 — calibración de P3/P4 (`../Fase 11/fase11.md`), abierta en paralelo.
> F10 (P1/P2) y F9 (operación) siguen 🟡 en paralelo con sus pendientes.
> **Ámbito:** P5 (contexto estructurado) y P6 (generación de casos de prueba), más la API de
> lectura de resultados que los expone. Operación, logs, arranque → F9; calidad de P1/P2 →
> F10; P3/P4 (embeddings, HDBSCAN) → F11.
> **Origen (2026-12-14, responsable):** la fase nace para evaluar y calibrar P5 y P6 con el
> mismo método de F10/F11 (banco → tabla → decisión → held-out → rollback → regresión) y para
> alimentar la vista de trazabilidad radial de resultados (issue d-10 del frontend). Ambas
> cosas necesitan primero **poder leer lo que el pipeline persiste**: hoy la API solo publica
> los agregados de `summary` y no existe ningún endpoint de lectura de artefactos, aunque el
> contrato ya está escrito en `docs/openapi.yaml`. Por eso la fase **empieza por F12-01**
> (API de lectura de resultados) antes de cualquier banco o cambio de P5/P6.

---

## 1. Objetivo de la fase

Dejar observable y evaluable lo que producen P5 (unidades de contexto) y P6 (casos de prueba,
pasos y vínculos RF–CP) para poder calibrarlos con evidencia, y habilitar la consulta de
resultados desde el SPA. El primer paso es de solo lectura: los datos ya se persisten
(`persist_p2_requirements`, `persist_p4_clusters`, `persist_p6_unit`) pero nadie los publica;
sin los GET de F12-01 no se pueden sacar muestras ni pintar la trazabilidad sin abrir Supabase
a mano. La API no cambia el comportamiento de P5/P6: solo lee.

## 2. Mapa de rutas: dónde vive cada cambio

| Tipo de cambio | Dónde va |
|---|---|
| Logs, trazabilidad de operación, diagnóstico, arranque, observabilidad | Fase 9 (`issue_f9-XX`) |
| Calidad de P1/P2 (prompts, extracción) | Fase 10 (`issue_f10-XX`) |
| Calidad de P3/P4 (modelo de embeddings, parámetros de HDBSCAN) | Fase 11 (`issue_f11-XX`) |
| API de resultados, reutilización de P1/P2 entre generaciones y calidad de P5/P6 (contexto, generación de casos) | Fase 12 (`issue_f12-XX`) — esta fase |
| Seguridad y control de acceso a la API (autenticación, tokens, exposición) | Fase 13 (`issue_f13-XX`) |
| Contratos del pipeline, RPC, `schema.sql` | La fase activa que lo necesite lo declara, coordina y cita el origen hacia atrás |
| Bug de una fase cerrada | Issue de la fase activa según su tipo; cita la fase de origen |

- Las fases 1–8 siguen cerradas: se citan (`archivo:línea`, `D-FN-x`), no se editan.
- Un issue de F12 puede tocar código de F9/F11 si lo declara en su tabla de archivos.

## 3. Registro de issues (tabla índice — fuente de verdad de la fase)

| ID | Problema | Issue | Prioridad | Estado | Creada | Cerrada |
|---|---|---|---|---|---|---|
| F12-01 | API de lectura de resultados: los 6 GET del contrato (`user-stories`, `requirements`, `clusters`, `test-cases`, `test-cases/{id}`, `traceability`) sobre las tablas que ya persisten las RPC de P1–P6; sin cambios de schema ni del pipeline | [issue_f12-01_api_lectura_resultados.md](issue_f12-01_api_lectura_resultados.md) | alta | ✅ revisado y cerrado (2026-12-15; revisión de cierre del agente + confirmación del responsable) | 2026-12-14 | 2026-12-15 |
| F12-02 | Reutilizar P1 y P2 de una generación anterior del mismo documento (checksum SHA-256) para generar con otra configuración: copiar HU, clasificaciones, RF y vínculos a la generación nueva y ejecutar solo P3–P6 (con agrupación) o P5–P6 (sin agrupación) | [issue_f12-02_reutilizar_rfs_entre_generaciones.md](issue_f12-02_reutilizar_rfs_entre_generaciones.md) | alta | ✅ revisado y cerrado (2026-12-27; revisión del agente en sesión + confirmación del responsable tras prueba local) | 2026-12-24 | 2026-12-27 |
| F12-03 | `summary` de la Generación publicado mientras corre: escribirlo al cerrar cada etapa que persiste (P1, P2, P4, P6) y en todo cierre (`completed`, `cancelled`, `failed`, interrupción por reinicio), no solo en `completed`/`cancelled`; lo consume el frontend d-23 | [issue_f12-03_summary_publicado_por_etapa.md](issue_f12-03_summary_publicado_por_etapa.md) | media | ✅ revisado y cerrado (2026-12-30; revisión de cierre del agente en sesión + confirmación del responsable; implementación en `main` con la PR #212) | 2026-12-27 | 2026-12-30 |

## 4. Decisiones de la fase

- **D-F12-1 — La fase arranca por la lectura de resultados (2026-12-14, responsable).** Antes
  de calibrar P5/P6 o cambiar cualquier prompt/parámetro se implementa F12-01: los 6 GET de
  lectura que el contrato ya define (`docs/openapi.yaml:455-635`), sin tocar `schema.sql` ni
  el pipeline. Es la base para observar lo que producen P5/P6 y para la vista de trazabilidad.
- **D-F12-2 — Definición operativa de trazabilidad y huecos (2026-12-14, responsable).** La
  trazabilidad de una generación se mide por las relaciones esperadas que están presentes; un
  **hueco** es una de esas relaciones ausente. Las reglas de abajo son las que usan la vista
  de trazabilidad (d-10 del frontend) y cualquier métrica de trazabilidad que se cite en
  calibración o en la tesis; todas tienen al **RF como eje** (el único hueco por artefacto
  que no pasa por el RF es el estado vacío global: generación sin ningún artefacto).
  - **Relaciones esperadas (las persistidas):**
    - HU → RF: `user_story_requirements` (`supabase/schema.sql:104`; la escribe
      `persist_p2_requirements`, `:414`, insert `:476`).
    - Clúster → RF: `cluster_requirements` (`:130`) y RF sin clúster en
      `unassigned_requirements` (`:146`); `persist_p4_clusters` (`:495`, inserts `:541`,
      `:550`).
    - RF → CP: `requirement_test_cases` (`:189`, insert `:617`), que P6 deja siempre
      `pending` y sin método (R7, D-14; `pipeline/contracts/p6.py:83,106`); los casos y pasos
      viven en `test_cases` (`:157`) y `test_steps` (`:174`); `persist_p6_unit` (`:567`).
    - No existe relación almacenada clúster→CP: se deriva clúster→RF→CP (P6 solo enlaza RF
      objetivo de su unidad; `contracts/p6.py:64-72`) y con HDBSCAN cada RF pertenece a un
      solo clúster (`pipeline/stages/p4_clustering.py:6-8`). Los RF sin clúster no generan
      casos (D-32).
  - **Reglas de hueco** (precedencia por artefacto: «aislado» primero; una fila por nodo):
    - R1. HU `candidata_funcional` sin ningún RF → «Historia sin requisitos derivados». Solo
      estas HU son candidatas a generar RF (`pipeline/stages/p2_requirements.py:289`). No se
      marcan `requiere_aclaracion`, `no_aplicable`, `invalid` ni `classification` nulo.
    - R2. Clúster sin ningún RF → «Clúster sin requisitos» (defensivo: P4 exige ≥1 RF por
      clúster, `contracts/p4.py` `SemanticCluster.assignments min_length=1`).
    - R3. RF sin HU de origen → «Requisito sin historia de origen» (defensivo: el contrato
      exige ≥1 HU por RF, `contracts/p2.py:46`).
    - R4. RF sin clúster (id en `unassigned_requirement_ids`) → «Requisito sin clúster (no
      genera casos)». No se le marca además R5 (sin doble conteo).
    - R5. RF con clúster y sin ningún CP relacionado (ninguna fila en
      `requirement_test_cases`, en cualquier estado) → «Requisito sin casos de prueba».
      Causas reales en P6: unidad fallida (`UNIT_GENERATION_FAILED`,
      `p6_generation.py:330`), casos truncados (`CASES_TRUNCATED`, `:343`), códigos filtrados
      (`REQUIREMENT_CODES_FILTERED`, `:360`) o RF objetivo sin caso (`UNCOVERED_REQUIREMENTS`,
      `:377`); también una unidad no persistida por cancelación.
    - R6. CP sin ningún RF → «Caso de prueba sin requisito que verifique» (defensivo: P6
      exige ≥1 vínculo, `contracts/p6.py:106`; quedará vivo si existiera rechazo).
    - R7. Artefacto sin ninguna relación (ni entrante ni saliente) → «aislado»; tiene
      precedencia y no se le suman R1–R6.
  - **No es hueco:** `relation_status` (`pending`/`validated`/`rejected`) no decide el
    diagnóstico (`pending` cuenta como tener CP; solo `validated` cuenta como cobertura,
    `contracts/common.py:39-43`, pero hoy no hay flujo que valide — PATCH `x-status: proposed`,
    `docs/openapi.yaml:637-641`); HU `requiere_aclaracion`/`no_aplicable`/`invalid` sin RF;
    clustering desactivado (`by_user_story`, sin clústeres); el documento raíz.
  - **Efecto en el contador:** «trazabilidad aumenta» = se agrega una relación esperada
    (p. ej. un RF recibe CP o clúster, una HU recibe RF); «disminuye» = falta una relación
    esperada. El chip de la vista cuenta artefactos con hueco y muestra «Trazabilidad
    completa» cuando es 0. Una generación vacía es estado vacío, no lista de huecos.
- **D-F12-3 — Nombre de clúster: placeholder tal cual (2026-12-14, responsable).** P4 nombra
  cada clúster «Cluster {label}» (`p4_clustering.py:159`; `description = null`) y P5 lo usa
  sin renombrar (`p5_context.py:149`); la vista muestra `clusters.name` tal cual. Un nombre
  semántico generado (LLM) queda en el semillero §5, no se hace en esta fase.

## 5. Semillero (pendientes sin issue; promocionan a §3 cuando maduren)

- **Calibración de P5** (unidades de contexto: estrategia `by_cluster`/`by_user_story`,
  agrupación, límite de tokens) — issue f12-02+ cuando F12-01 esté implementado: sin lectura
  de resultados no hay banco.
- **Calibración de P6** (cobertura de RF por unidad, truncados, reintentos, calidad de pasos)
  — banco offline sobre generaciones reales consultadas por la API de lectura.
- **Renombrado semántico de clústeres** (nombre/descripción con LLM en P4 o P5) — decidido
  no hacerlo ahora (D-F12-3).
- **Flujo de validación de relaciones RF–CP** (PATCH `x-status: proposed`,
  `docs/openapi.yaml:637-641`): hoy todo queda `pending`; mientras no exista, el estado no
  decide huecos (D-F12-2).
- **Endpoint agregado de vecinos/huecos** si el volumen de una generación hiciera lenta la
  carga en el SPA: hoy con los 6 GET alcanza (4 listas paginadas + detalle de CP a demanda).

## 6. Criterios de cierre de la fase

- [ ] Toda fila de §3 en ✅ o re-planificada con motivo en la fila.
- [ ] Semillero §5 vacío o cada ítem con destino explícito.
- [ ] `cierre_documental_fase12.md` con lo implementado, hallazgos y qué quedó abierto.
- [ ] `evidencias_fase12.md` con las afirmaciones citables de los issues cerrados (la crea el
      primer issue que produzca evidencia; F12-01 entrega herramienta, no afirmación).
- [ ] Suite rápida y capas gated como las dejó la fase anterior, salvo lo añadido por issues
      cerrados de esta fase.

## 7. Estado de implementación

2026-12-14: fase abierta en la rama `inicio_fase12` (base `origin/main` `d1f960e`).
F12-01 redactado y, el mismo día, implementado (🟡 pendiente de revisión; §11 del issue). Refs de línea verificadas sobre esa base:
F9-05 (cancelación) y los cambios de F10 aún no están fusionados en `main` y desplazan
líneas de `docs/openapi.yaml`, `ai_service/api/routes/generations.py` y
`supabase/schema.sql` al integrarse — los archivos son los mismos; contrastar por texto.

2026-12-24: F12-02 redactado en la rama `analisis/issue-46-reutilizar-rfs` (base `origin/main` `b765dad`). El frontend dependiente es `frontend/docs/issues/issue_d-21_reutilizar_rfs_modal.md` (misma rama; implementación encadenada en `issue_d-21` desde `issue_f12-02`, sin esperar el merge de F12-02).

2026-12-27: F12-02 revisado y cerrado (✅) tras prueba local en la rama `issue_f12-02` (`pytest` de reutilización y contrato: 52 passed; API local con reutilización real de P1/P2 y errores 404/409) y confirmación del responsable en chat. El frontend d-21 queda en revisión en `issue_d-21`.

2026-12-27: F12-03 redactado en la rama de docs `issue_d-23` (base `origin/main` `546dec6`) junto al frontend dependiente `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md`. Implementación encadenada: `issue_f12-03` desde `main` y `issue_d-23` desde `issue_f12-03`, sin esperar el merge de F12-03.

2026-12-29: F12-03 implementado en la rama `issue_f12-03` (base `origin/main` `13f3d7f`), 🟡 pendiente de revisión (§11 del issue: evidencia y dos desvíos por confirmar). El frontend d-23 no se empieza hasta que el responsable avise de que d-30 está mergeado en `main`.

2026-12-30: F12-03 revisado y cerrado (✅): implementación mergeada en `main` con la PR #212 (`e2ef4c7`, 2026-12-29); revisión de cierre del agente en sesión (`pytest` de §6.1: 91 passed; alcance y conducta cotejados) y confirmación del responsable en chat. El frontend d-23 ya estaba cerrado (PR #211, 2026-12-29); la Fase 12 queda con sus tres issues en ✅ (cierre documental de la fase pendiente).
