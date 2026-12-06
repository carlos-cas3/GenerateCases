# Issue F10-01 — P1: lectura y recogida de HUs simples del corpus real

> **Estado:** 🔲 sin empezar (2026-12-05).
> **Prioridad:** alta — P1 alimenta todo el pipeline; su calidad de lectura condiciona el
> experimento final de la tesis.
> **Depende de:** nada (autónomo). Cita hacia atrás: Fase 3 (diseño del pipeline), Fase 4
> (plantilla de HU y camino B), Fase 8 (`issue_v3_p1.md`).
> **Tipo:** calidad de etapa (Fase 10 §1). No cambia contratos de negocio ni base de datos.

**Flujo (heredado de Fase 9 §2):** quien implementa actualiza este issue EN SITIO al terminar
(cabecera 🟡, checklist marcado, sección «Estado de implementación» con output real de pytest);
el revisor valida en sesión nueva y solo él pasa la fila a ✅.

---

## 0. Qué hay que hacer (resumen ejecutivo)

El corpus real del experimento (PyUNML/Dalpiaz) **solo contiene historias de usuario simples**
(un encabezado `## ` + la declaración canónica «Como …, quiero …, para …»); la variante
**enriquecida** prevista en Fase 3 (secciones `###` como evidencia para P2, decisión D-21) no
aparece en ningún dataset y su maquinaria queda **inutilizada**. Además, la regex actual ya
pierde HUs simples reales: en `calibration_doc_US21.txt`, 2 de 115 HUs usan «deseo» en vez de
«quiero» y caen como fragmentos no resueltos (`US21:26`, `US21:269`).

La tarea es doble:

1. **Banco de evaluación offline**: medir con números la tasa de captura y de detección de
   beneficio del parser actual (v2 default, v3 opt-in) sobre los 3 docs del corpus local.
2. **Comparar candidatos** (léxico v3 ampliado vs NLP local) y presentar la tabla al
   responsable, que decide con los números en mano (D-2, dejada abierta por decisión del
   responsable 2026-12-05). Solo el ganador se implementa; si ninguno supera al regex actual,
   el cierre es «evaluado: se queda» — también es un cierre válido, con la tabla como evidencia.

La variante enriquecida se declara **fuera del experimento** (soporte intacto, §4.4).

---

## 1. Contexto (arquitectura actual de P1, con `archivo:línea`)

P1 es la primera etapa del pipeline: texto → HUs estructuradas. **Camino B: heurística, sin
LLM** (decisión de Fase 4, `plantilla_hu.md:7`); no llama a red ni a modelos: es la etapa
barata y determinista del arranque de cada generación.

Flujo (`ai_service/pipeline/stages/p1_normalize.py:1-12`):

1. Storage → `DocumentTextExtractor` → texto plano.
2. `P1Config.story_delimiter_pattern` (`^##\s+.+$`, `config.py:68`) parte el texto en bloques.
3. Cada bloque pasa por el parser puro `p1_statement.py`, **versionado** por
   `P1Config.rules_version` (`config.py:66`, default `v2`):
   - `v1` legado: parte en el primer «para» (`p1_statement.py:22-26`); solo para reproducir
     sondeos antiguos.
   - `v2` actual: «para» introduce beneficio solo si sigue «que» o un infinitivo
     (`p1_statement.py:27-32`).
   - `v3` opt-in: cabecera «Como X, quiero Y» (`p1_statement.py:36`) + léxico de 5 niveles de
     marcadores de beneficio (`p1_statement.py:50-66`), con `benefit_marker`/`benefit_strength`.
     **Su evaluación quedó pendiente** (`Fase 8/issue_v3_p1.md`; `plantilla_hu.md:66-67`).
4. Bloque con declaración → `UserStory` (`contracts/p1.py:64-101`); sin declaración →
   `UnresolvedFragment` con motivo «no coincide con la plantilla de HU»
   (`p1_normalize.py:49`); el preámbulo también es fragmento (`p1_normalize.py:50`).
   Si ninguna HU queda, la generación muere con `NO_STORIES_FOUND` (`p1.py:130-137`).
5. Las HUs se persisten vía `persist_p1_user_stories` (fragmentos e incidencias no se
   persisten, D-22).

Soporte «enriquecida» (hoy sin uso): `UserStory.content_sections` (`p1.py:85`) recoge los
bloques `### ` (criterios, reglas, restricciones; `p1_normalize.py:48`); la decisión D-21
(`Fase 3/pipeline_design.md:862`) reservaba esas secciones como evidencia para P2, y el prompt
de P2 trae la rama «simple vs enriquecido» (`Fase 4/prompt_p2.md:37,51`;
`ai_service/pipeline/prompts/texts/p2_requirements.md:28,75`). **Ningún dataset la ejercita.**

Corpus real (local, `datasets/pyunml/`; datos de terceros, no se commitean —
`datasets/README.md:33-39`):

| Doc | HUs (`## `) | Fallas conocidas contra el parser actual |
|---|---|---|
| `calibration_doc_US21.txt` | 115 | `:26` y `:269` usan «deseo» → fragmento no resuelto (captura 113/115). `:32` y `:38` usan «de modo que» → v2 no detecta beneficio (v3 nivel 4 sí). |
| `calibration_doc_US24.txt` | 40 | Es el doc de calibración elegido (`README.md:16-21`). Forma canónica limpia. |
| `calibration_doc_U27.txt` | 34 | Sin revisar aún; entra tal cual al banco de evaluación. |

Total: **189 HUs**. Antecedente de techo conocido: US28 fue descartada para calibración porque
usa «queremos» y no matchea (`README.md:21`) — la lectura real debería tolerar eso.

---

## 2. Objetivos medibles

1. El banco de evaluación (§4.1) corre sobre los 3 docs y reporta por versión de reglas:
   HUs totales, capturadas (valid + valid_with_warnings), fragmentos no resueltos,
   con beneficio, `MISSING_BENEFIT`.
2. Tasa de captura ≥ 99 % en cada doc con el mecanismo adoptado (hoy 113/115 en US21);
   en particular, **ninguna** HU perdida por variante de verbo («deseo», «queremos»).
3. Tasa de beneficio detectado con el mecanismo adoptado ≥ la de v3 en los mismos docs.
4. Suite rápida `python -m pytest -q` verde; tests existentes de v1/v2/v3 sin editar.
5. La decisión «se adopta / se queda» la toma el responsable con la tabla del banco en mano
   (D-2) y queda registrada en «Estado de implementación» con los números que la justifican.
6. La variante enriquecida queda declarada fuera del experimento (§4.4) sin tocar contratos.

---

## 3. Alcance

### Dentro

- Banco de evaluación offline del parser (script puro, sin servidor ni Supabase).
- Mecanismo de lectura/identificación de P1: léxico/cabecera de `p1_statement.py` y, solo si
  hace falta, el punto de identificación en `p1_normalize.py`.
- Tests de los casos nuevos + fixture sintético mínimo.
- Config/`.env.example` si se añade o cambia algún `P1_*`.

### Fuera

- Contratos: `UserStory`, `P1Output`, `content_sections` (no se elimina el soporte enriquecido).
- P2–P7 y sus prompts (la rama «RF enriquecido» de P2 se conserva tal cual), RPC,
  `schema.sql`, orquestador, `main.py`, `/health*`, frontend.
- Recopilar datasets nuevos o cambiar `convert.py`.

---

## 4. Diseño

### 4.1 Banco de evaluación (PASO 1, antes de tocar el parser)

Script nuevo (p. ej. `scripts/eval_p1_capture.py`) que reutiliza el parser tal como está —
`p1_statement.py` ya es puro e invocable offline (`p1_statement.py:1-4`) — y que por cada doc
de `datasets/pyunml/calibration_doc_*.txt` y cada versión soportada imprime una tabla
`clave=valor`:

```text
doc=US21 version=v2 historias=115 capturadas=113 fragmentos=2 con_beneficio=… missing_benefit=…
```

Los `.txt` no se commitean (licencia, `datasets/README.md:33-39`): el script se commitea y,
para CI, un **fixture sintético** pequeño (~10 HUs con las variantes: «deseo», «de modo que»,
«para poder», «queremos», una sin «para») que sí se commitea.

### 4.2 Candidatos (se comparan contra el actual, no contra cero)

- **A — Léxico v3 ampliado (recomendado).** Mismo estilo puro y sin dependencias: alternancia
  del verbo principal en la identificación y la cabecera («quiero|deseo|necesito|gustaría»),
  marcadores restantes nivelados como los 5 de v3. Cero costo de arranque; cero dependencias.
- **B — NLP local (p. ej. spaCy `es_core_news_sm`, ~50 MB).** Detección del verbo por
  categorías gramaticales (POS: qué palabra es verbo/sustantivo) y separación de beneficio por
  análisis de dependencias. Costo: dependencia pesada, carga en el arranque → componente nuevo
  en el reporte de F9-01 (D-F10-3: tocar `core/startup_checks.py`, se declara en §5) e imagen
  de Render más grande.
- **C — LLM en P1.** Rompe la decisión de Fase 4 «camino B: sin LLM» y agrega costo y latencia
  por documento; solo se valora si A y B no superan los umbrales, y como decisión explícita de
  cambio de fase, no dentro de este issue.

### 4.3 Versionado del comportamiento

Ningún cambio entra editando v1/v2 (existen para reproducir sondeos antiguos,
`p1_statement.py:6-8`): la mejora entra como refinamiento de v3 o como v4, y el default se
mueve solo tras superar los umbrales (§7 D-3). Así los tests actuales no cambian de resultado.

### 4.4 Variante enriquecida: fuera del experimento, soporte intacto

Se registra en `fase10.md` (D-F10-5): el corpus no trae HUs enriquecidas y el experimento
final no las usa. **No se elimina nada**: `content_sections` y la rama «RF enriquecido» de P2
quedan como están (reversibles). Este issue no las toca.

### 4.5 Verificación en vivo (opcional): parar tras P1

El banco de §4.1 es offline y no arranca el servidor. Si además se quiere ver a P1 de punta a
punta (subir documento → generar), se usa la parada por etapa que ya existe:
`PIPELINE_STOP_AFTER_STAGE=p1` (`.env.example:21-23`; `config.py:32`, alambre en
`main.py:264-269` → `PipelineRunService(stop_after=…)` → orquestador, `pipeline_runs.py:158`).
Con ello:

- la generación corre **solo P1** (extracción + parse + persistencia de `user_stories`); las
  etapas posteriores quedan `skipped` (`pipeline_runs.py:10`) y la generación completa con sus
  etapas completed/skipped (`pipeline_runs.py:115`): sin llamadas al LLM, sin
  embeddings/clustering, sin RPC de resultados de P2+;
- lo que se revisa es la tabla `user_stories` resultante contra lo que dijo el banco offline.

Requiere `PIPELINE_STAGES=real` (con `stub` las siete etapas son simuladas y esto no prueba
nada). Es sanity check en vivo, NO evidencia para D-2 — esa es la tabla del banco.

---

## 5. Archivos que cambian

| Archivo | Qué hacer |
|---|---|
| `ai_service/pipeline/stages/p1_statement.py` | Candidato A (o adaptación de B): léxico/cabecera del parser. |
| `ai_service/pipeline/stages/p1_normalize.py` | Solo si la identificación de bloque necesita el hook (p. ej. aceptar «deseo» como declaración). |
| `scripts/eval_p1_capture.py` | **Crear.** Banco de evaluación offline (§4.1). |
| `tests/test_p1_statement.py`, `tests/test_p1_normalize.py` | Añadir casos por variante; no editar los existentes. |
| fixture sintético (nuevo en `tests/`) | Corpus mínimo commiteable para CI (§4.1). |
| `ai_service/config.py` + `.env.example` | Solo si se añade/ cambia un `P1_*` (p. ej. default de `P1_RULES_VERSION`); documentarlo. |
| `docs/prompts_fases/Fase 10/fase10.md` | Fila §3 al cerrar; D-F10-5 ya registrado. |
| `ai_service/core/startup_checks.py` | **Solo si gana el candidato B**: componente de arranque del modelo NLP (D-F10-3). |

**No tocar:** `contracts/` (p1.py incluido), stages/prompts de P2–P7, RPC y `schema.sql`,
orquestador, `main.py`, `/health*`, `conftest.py`, `services/*`, `clients/*`.

---

## 6. Pruebas

- Unit por variante nueva, una por caso del fixture: «deseo», «queremos», «de modo que»,
  «para poder», HU sin «para» (warning `MISSING_BENEFIT`, ya cubierto), «queriendo» dentro del
  texto (no partir por «quiero» interno).
- Banco de evaluación: ejecutable sobre los 3 docs locales; su salida (tabla) se pega en
  «Estado de implementación» como evidencia del §7 D-2.
- En vivo (opcional): subir un doc y generar con `PIPELINE_STOP_AFTER_STAGE=p1` (§4.5);
  sanity check de persistencia, no evidencia de adopción.
- Regresión: `python -m pytest -q` verde; los tests de v1/v2/v3 actuales pasan sin edits.
- No se requiere `pytest -m integration` (nada de esto toca Supabase real).

---

## 7. Decisiones

| ID | Decisión | Estado / recomendación |
|---|---|---|
| D-1 | Orden de candidatos | **A (léxico v3 ampliado) primero** — barato, puro, sin dependencias; B solo si A no alcanza los umbrales. |
| D-2 | Umbrales de adopción («se cambia o se queda») | **Abierta por decisión del responsable (2026-12-05): se decide con la tabla del banco en mano.** El implementador entrega la tabla; la adopción la decide el responsable. Referencia para ese momento: captura > mejor regex por doc, beneficio detectado ≥ v3, sin perder casos que hoy v2/v3 captura; si nadie supera → «se queda» y el issue cierra como evaluado-sin-cambio. |
| D-3 | Default tras adopción | Qué `P1_RULES_VERSION` queda por default y cómo se revierte (rollback sin revertir commits). |
| D-4 | Enriquecida fuera del experimento | **Recomendado: sí** (registrado como D-F10-5 en `fase10.md`). |
| D-5 | Tolerar «queremos» (plural, estilo US28) | «queremos» ocupa la misma posición del verbo marcador de la canónica («Como \<rol\>, \<verbo\> \<objetivo\>…»); la regex actual exige la cadena literal «quiero» y pierde la HU entera (fragmento no resuelto, como «deseo» en US21:26). **No depende del mecanismo:** el léxico ampliado (A) la captura con una alternancia; NLP la cubre de forma inherente (cualquier forma verbal). Recomendación: incluir — es decisión de identificación, no de regex-vs-NLP. |

---

## 8. Riesgos

- **Sobreajuste al dialecto PyUNML**: el léxico podría calibrarse solo contra estas 189 HUs.
  Mitigación: fixture sintético con variantes fuera del corpus y reglas gramaticales, no
  enumeración de frases.
- **Datos de terceros no commiteables**: el banco necesita los `.txt` locales; CI solo ve el
  fixture sintético. El resultado real queda como evidencia en el issue, no en la suite.
- **Candidato B (NLP)**: costo de arranque en frío de Render e imagen (D-F10-3), más una
  biblioteca que mantener; solo justificado si A demuestra no alcanzar.
- **cp1252 en los raw**: los `calibration_doc_*.txt` ya son UTF-8 (los produce `convert.py`,
  `datasets/README.md:51-52`); el banco no lee los raw.

---

## 9. Criterios de cierre

- [ ] Banco de evaluación corre sobre los 3 docs; su tabla con números reales quedó en
      «Estado de implementación».
- [ ] Procedencia de los 3 docs cerrada: sha256 y raw de origen registrados en
      `docs/calibracion_resultados/bitacora/p1.md`, como ya está US24 (`:18`).
- [ ] Tabla del banco entregada al responsable y D-2 decidida con ella en mano: candidato
      adoptado O «se queda», registrado con los números que lo justifican.
- [ ] Si se adoptó: captura ≥ 99 % por doc, tests nuevos verdes, versionado según §4.3,
      `.env.example`/`config.py` actualizados si cambió algún default.
- [ ] Variante enriquecida declarada fuera del experimento en `fase10.md` (D-F10-5), sin
      tocar `contracts/` ni el prompt de P2.
- [ ] `python -m pytest -q` verde; tests existentes de P1 sin editar.
- [ ] Fila de F10-01 en `fase10.md` §3 actualizada (el ✅ lo pone el revisor).

---

## 10. Referencias

| Recurso | Para qué |
|---|---|
| `ai_service/pipeline/stages/p1_normalize.py:1-12,48-50` | Flujo de P1 y puntos de identificación/sección. |
| `ai_service/pipeline/stages/p1_statement.py:22-66` | Regex v1/v2 y léxico v3 a ampliar. |
| `ai_service/pipeline/contracts/p1.py:64-101,130-137` | `UserStory` (con `content_sections`) y `P1Output` (`NO_STORIES_FOUND`). |
| `docs/prompts_fases/Fase 4/plantilla_hu.md:46-83,87-98` | Versiones v1/v2/v3 y reglas de identificación. |
| `docs/prompts_fases/Fase 3/pipeline_design.md:406,430,862` | Formato simple vs enriquecido y decisión D-21. |
| `docs/prompts_fases/Fase 4/prompt_p2.md:37,51` + `ai_service/pipeline/prompts/texts/p2_requirements.md:28,75` | Rama «RF enriquecido» de P2 (sin uso). |
| `docs/prompts_fases/Fase 8/issue_v3_p1.md` | v3 opt-in y su evaluación pendiente (este issue la completa). |
| `datasets/README.md:16-21,33-39` | Corpus PyUNML, US24/US28, licencia y qué se commitea. |
| `ai_service/config.py:66-69` | Defaults de `P1_*`. |
| `.env.example:21-23` + `ai_service/main.py:264-269` + `ai_service/services/pipeline_runs.py:140-158` | Parada por etapa (`PIPELINE_STOP_AFTER_STAGE=p1`) para la verificación en vivo (§4.5). |

---

## 11. Estado de implementación

*(La añade quien implementa al terminar: fecha, archivos tocados, tabla del banco de
evaluación, output real de `pytest` y desviaciones. El revisor la valida antes de cerrar.)*
