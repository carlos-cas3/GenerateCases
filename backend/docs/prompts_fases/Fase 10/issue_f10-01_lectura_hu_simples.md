# Issue F10-01 — P1: lectura y recogida de HUs simples del corpus real

> **Estado:** ✅ cerrado (2026-12-06) — **D-2/D-3: candidato A adoptado, default `P1_RULES_VERSION=v3`**.
> Held-out US28 (v3 30/30, v2 12/30) y captura 189/189 verificados en la revisión de cierre
> (§11.6). Este issue cerró la **captura**; la calidad de **colocación** de lo capturado sigue
> abierta en F10-02.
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
| D-2 | Umbrales de adopción («se cambia o se queda») | **Abierta por decisión del responsable (2026-12-05): se decide con la tabla del banco en mano.** El implementador entrega la tabla; la adopción la decide el responsable. Referencia para ese momento: captura > mejor regex por doc, beneficio detectado ≥ v3, sin perder casos que hoy v2/v3 captura; si nadie supera → «se queda» y el issue cierra como evaluado-sin-cambio. **Decidida (2026-12-06): adoptar A (versión canónica)** — captura 100 % en los 3 docs (189/189), beneficio 130 vs 104 de v2, sin perder ningún caso capturado. |
| D-3 | Default tras adopción | **Decidida (2026-12-06): default `v3`**, aplicado en el paso 7 de §11.5 junto con la fila held-out de US28; rollback sin revertir commits con `P1_RULES_VERSION=v2`. |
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

- [x] Banco de evaluación corre sobre los 3 docs; su tabla con números reales quedó en
      «Estado de implementación».
- [x] Procedencia de los 3 docs cerrada: sha256 y raw de origen registrados en
      `docs/calibracion_resultados/bitacora/p1.md`, como ya está US24 (`:18`).
- [x] Tabla del banco entregada al responsable y D-2 decidida con ella en mano: candidato
      adoptado O «se queda», registrado con los números que lo justifican.
      *(Decidida por el responsable 2026-12-06: **adoptar A, versión canónica**, con la tabla
      §11.2 en mano — captura 100 % en los 3 docs (189/189), beneficio 130 vs 104, sin perder
      casos capturados. Registrada en §7 D-2/D-3 y en §11.2.)*
- [x] Si se adoptó: captura ≥ 99 % por doc, tests nuevos verdes, versionado según §4.3,
      `.env.example`/`config.py` actualizados si cambió algún default.
      *(A cumple captura 100 % por doc en los 3 docs y en el held-out US28 (30/30), tests nuevos
      verdes, versionado §4.3 como refinamiento de v3. Default movido a `v3` en `config.py` +
      `.env.example` con nota de rollback — §11.5.)*
- [x] Variante enriquecida declarada fuera del experimento en `fase10.md` (D-F10-5), sin
      tocar `contracts/` ni el prompt de P2.
- [x] `python -m pytest -q` verde; tests existentes de P1 sin editar.
- [x] Fila de F10-01 en `fase10.md` §3 actualizada (el ✅ lo pone el revisor).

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

**Fecha:** 2026-12-06 · **Rama:** `revision_fase10` (base `275be5d`) · **Implementa:** candidato A
(D-1) + banco de evaluación. **D-2 y D-3 quedan abiertas para el responsable.**

### 11.1 Archivos tocados

| Archivo | Cambio |
|---|---|
| `scripts/eval_p1_capture.py` | **Nuevo.** Banco offline (§4.1): reutiliza `NormalizeStage.segment` (identificación de bloque + `p1_statement`) sin servidor/Supabase/LLM; una línea `clave=valor` por doc × versión; `--detail` lista fragmentos y HU sin beneficio. Default: `datasets/pyunml/calibration_doc_*.txt`. |
| `ai_service/pipeline/stages/p1_statement.py` | Candidato A: la cabecera **v3** acepta el verbo marcador como clase cerrada de verbos de deseo/necesidad en 1.ª persona (`quiero/queremos`, `deseo/deseamos`, `necesito/necesitamos`, `requiero/requerimos`, `me/nos gustaría`) — `_V3_WISH_VERB`. Marcadores de beneficio sin cambios. v1/v2 intactos. |
| `tests/fixtures/p1_variantes.txt` | **Nuevo.** Fixture sintético commiteable (10 HU + preámbulo + bloque no-HU): «deseo», «queremos», «de modo que», «para poder», sin «para», «queriendo»/«quiero» interno, «necesito», «me gustaría», «para» + complemento nominal. |
| `tests/test_p1_statement.py` | Solo **añadidos**: variantes de verbo, verbo interno, «para poder», rechazos (sin coma, «quisiera», 3.ª persona) y v1/v2 siguen sin reconocer «deseo». |
| `tests/test_p1_normalize.py` | Solo **añadidos**: captura/beneficio del fixture por versión y HU «deseo» recuperada con `MISSING_BENEFIT`. (+ `from pathlib import Path` en la cabecera de imports.) |
| `tests/test_eval_p1_capture.py` | **Nuevo.** El banco sobre el fixture (filas exactas, `NO_STORIES_FOUND`, etiqueta de doc, CLI). |
| `docs/calibracion_resultados/bitacora/p1.md` | Procedencia de los 3 docs: raw de origen, sha256 raw y doc, nº de HU; verificado que cada doc se reproduce byte a byte desde su raw. |
| `docs/prompts_fases/Fase 10/fase10.md` | Fila F10-01 → 🟡. D-F10-5 ya estaba registrada (no se tocó). |

**No tocados:** `contracts/`, `p1_normalize.py` (la identificación ya delega en el parser; no hizo
falta hook), `config.py`/`.env.example` (ningún default cambió), P2–P7 y prompts, `startup_checks.py`
(B no se evaluó), `main.py`, `conftest.py`.

### 11.2 Tabla del banco (evidencia para D-2)

Salida real de `py scripts/eval_p1_capture.py` sobre el corpus local. **Antes** = `275be5d`
(v3 sin el refinamiento); **después** = este cambio. v1/v2 no cambian (idénticos antes/después).

```text
# antes (275be5d)
doc=U27 version=v1 historias=34 capturadas=34 fragmentos=0 con_beneficio=21 missing_benefit=13
doc=U27 version=v2 historias=34 capturadas=34 fragmentos=0 con_beneficio=21 missing_benefit=13
doc=U27 version=v3 historias=34 capturadas=34 fragmentos=0 con_beneficio=22 missing_benefit=12
doc=US21 version=v1 historias=115 capturadas=113 fragmentos=2 con_beneficio=83 missing_benefit=30
doc=US21 version=v2 historias=115 capturadas=113 fragmentos=2 con_beneficio=66 missing_benefit=47
doc=US21 version=v3 historias=115 capturadas=113 fragmentos=2 con_beneficio=87 missing_benefit=26
doc=US24 version=v1 historias=40 capturadas=40 fragmentos=0 con_beneficio=18 missing_benefit=22
doc=US24 version=v2 historias=40 capturadas=40 fragmentos=0 con_beneficio=17 missing_benefit=23
doc=US24 version=v3 historias=40 capturadas=40 fragmentos=0 con_beneficio=21 missing_benefit=19

# después (v3 = candidato A)
doc=U27 version=v1 historias=34 capturadas=34 fragmentos=0 con_beneficio=21 missing_benefit=13
doc=U27 version=v2 historias=34 capturadas=34 fragmentos=0 con_beneficio=21 missing_benefit=13
doc=U27 version=v3 historias=34 capturadas=34 fragmentos=0 con_beneficio=22 missing_benefit=12
doc=US21 version=v1 historias=115 capturadas=113 fragmentos=2 con_beneficio=83 missing_benefit=30
doc=US21 version=v2 historias=115 capturadas=113 fragmentos=2 con_beneficio=66 missing_benefit=47
doc=US21 version=v3 historias=115 capturadas=115 fragmentos=0 con_beneficio=87 missing_benefit=28
doc=US24 version=v1 historias=40 capturadas=40 fragmentos=0 con_beneficio=18 missing_benefit=22
doc=US24 version=v2 historias=40 capturadas=40 fragmentos=0 con_beneficio=17 missing_benefit=23
doc=US24 version=v3 historias=40 capturadas=40 fragmentos=0 con_beneficio=21 missing_benefit=19
```

Resumen para decidir:

| Doc | HU | Captura v2 (default) | Captura v3 antes | Captura **A** | Beneficio v2 | Beneficio v3 antes | Beneficio **A** |
|---|---|---|---|---|---|---|---|
| US21 | 115 | 113 (98,3 %) | 113 (98,3 %) | **115 (100 %)** | 66 | 87 | **87** |
| US24 | 40 | 40 (100 %) | 40 (100 %) | **40 (100 %)** | 17 | 21 | **21** |
| U27 | 34 | 34 (100 %) | 34 (100 %) | **34 (100 %)** | 21 | 22 | **22** |
| **Total** | **189** | 187 (98,9 %) | 187 (98,9 %) | **189 (100 %)** | 104 | 130 | **130** |

Lectura de la tabla:

- **Captura:** A recupera las 2 HU de US21 que usan «deseo» (Historia 9 y 90, líneas `:26` y `:269`);
  ninguna HU que v2/v3 capturaba se pierde. US24/U27 ya estaban al 100 %: ahí A empata (no puede
  superar), así que la referencia «captura > mejor regex por doc» de D-2 solo puede cumplirse en US21.
- **Beneficio:** A = v3 por construcción (no toca marcadores). Las 2 HU recuperadas no tienen
  beneficio (son condiciones «cuando…»/«si…»), por eso `missing_benefit` de US21 sube 26 → 28: son
  avisos correctos, no regresiones. Frente al default v2, A detecta +26 beneficios (104 → 130).
- **Lo que queda sin beneficio** (`--detail`, revisado a mano): casi todo es ausencia real de
  justificación en el dataset. Excepciones: 3 HU de US21 con «porque» (Historias 31, 32 y 67;
  `HU-030/031/066` con la numeración de v2, que se salta la 9), nivel 5 de v3 desactivado por decisión previa (`issue_v3_p1.md` §8); y 1 con
  «debido a» (Historia 63, `HU-062` en v2), que es causa y no finalidad. No se añadieron marcadores nuevos: no hay
  evidencia en el corpus que lo justifique y sería sobreajuste (§8).
- **Fixture sintético** (CI): v2 captura 5/10, A captura 10/10 (`tests/test_eval_p1_capture.py`).

**Propuesta para D-2/D-3 (decide el responsable):** adoptar A y mover el default
`P1_RULES_VERSION` de `v2` a `v3` en `config.py` + `.env.example`; rollback sin revertir commits con
`P1_RULES_VERSION=v2`. Si la decisión es «se queda», v3 sigue opt-in (el refinamiento no afecta a v2).
**Decidido (2026-12-06): adoptar A, default a `v3` — ejecución en §11.5.**

### 11.3 Output real de pytest

```text
$ python -m pytest -q tests/test_p1_statement.py tests/test_p1_normalize.py tests/test_eval_p1_capture.py
........................................................................ [ 82%]
...............                                                          [100%]
87 passed in 0.53s

$ python -m pytest -q
........................................................................ [ 76%]
........................................................................ [ 87%]
........................................................................ [ 98%]
.........                                                                [100%]
657 passed, 15 deselected in 24.83s
```

No se corrió `pytest -m integration` (no aplica, §6). Verificación en vivo §4.5 (opcional): no se hizo.

### 11.4 Desviaciones

1. **A entra como refinamiento de v3, no como v4** (§4.3 admite ambas). Un `v4` obliga a editar
   `tests/test_p1_statement.py::test_supported_versions`, que fija `{"v1","v2","v3"}`, y §2.4/§9
   prohíben editar tests existentes. Consecuencia: los números de «v3 antes» solo quedan en §11.2
   (corrida a `275be5d`); quien quiera reproducirlos debe hacer checkout de ese commit.
2. **A se implementó antes de decidir D-2.** El §0 dice «solo el ganador se implementa», pero sin
   implementarlo no hay números de A que comparar. Queda opt-in (detrás de `P1_RULES_VERSION=v3`,
   default `v2` intacto), así que la decisión del responsable sigue siendo real; si es «se queda»
   basta con revertir `_V3_WISH_VERB` (una regex) o dejarlo opt-in.
3. **Candidato B (NLP) no evaluado.** D-1 lo reserva para cuando A no alcance los umbrales, y A
   alcanza captura 100 % en los 3 docs; además spaCy no está instalado en el entorno. Si el
   responsable quiere la comparación igualmente, hace falta un issue/paso aparte (dependencia +
   D-F10-3).
4. **Columna `historias` = bloques `##`**, no HU reales: en el corpus coinciden (cada `##` es una HU),
   pero en el fixture el bloque «Notas de la reunión» cuenta como bloque y como fragmento.
5. **Verbo marcador más amplio que lo pedido en §4.2** («quiero|deseo|necesito|gustaría»): se añadieron
   las formas plurales (D-5: «queremos», y por simetría «deseamos», «necesitamos») y
   «requiero/requerimos». Se excluyen a propósito «quisiera» (otra forma de cortesía) y la 3.ª persona
   («desea»), con tests que lo fijan; ampliar es una línea si el responsable lo pide.
6. **`convert.py` desalineado con el README** (hallazgo, fuera de alcance §3): tiene `RAW`/`OUT` fijos
   a `US27 → calibration_doc_U27.txt` y su docstring y `datasets/README.md` siguen hablando de
   `calibration_doc.txt`/US24. No se tocó (§3 Fuera); queda anotado en la bitácora de P1.

### 11.5 Paso held-out: US28 (agregado por el responsable, 2026-12-06)

US28 es el documento que esta evaluación no podía darse a sí misma: fue descartado para
calibración porque «usa 'queremos' y no matchea» la regex de entonces (`datasets/README.md:21`)
— un doc **fuera de muestra por construcción** que ejercita justo la variante que D-5/A agregó.
El responsable decidió (D-2/D-3 arriba): la evaluación de este issue incluye US28 como
**validación held-out** antes de mover el default.

**Insumo del responsable:** el archivo `US28.txt` raw (carpeta «Translated dataset» del repo
PyUNML-DataSet, https://github.com/matovaro/PyUNML-DataSet). El responsable lo entrega al
implementador; sin él no hay nada que correr.

Proceso exacto (implementador):

1. Colocar el raw en `datasets/pyunml/raw/US28.txt` (local; el `.gitignore` ya cubre
   `datasets/pyunml` completo — no se commitea).
2. Convertirlo con la MISMA lógica de `datasets/pyunml/convert.py`. Hoy tiene `RAW`/`OUT` fijos
   (desviación §11.4.6), así que editar esas dos líneas
   (`RAW = HERE / "raw" / "US28.txt"`, `OUT = HERE / "calibration_doc_US28.txt"`) y correr
   `py datasets/pyunml/convert.py` — debe imprimir `N historias -> ...calibration_doc_US28.txt`.
   (Alternativa sin editar: replicar cp1252 → UTF-8, una HU por línea → «## Historia N», CRLF;
   el resultado debe ser idéntico al de `convert.py`.)
3. Registrar procedencia en `docs/calibracion_resultados/bitacora/p1.md`, en la misma tabla que
   los otros 3 docs: raw de origen, sha256 del raw, nº de HUs, sha256 del doc. **Cotejar que ni
   el sha256 del raw ni el del doc coinciden con los 3 ya registrados** — convención
   anti-repetición: ningún doc entra dos veces bajo otro nombre. (El censo de duplicados
   internos del corpus ya está en esa bitácora.)
4. Correr el banco solo sobre el doc nuevo:
   `py scripts/eval_p1_capture.py datasets/pyunml/calibration_doc_US28.txt --versions v2 v3 --detail`
5. Pegar la salida completa (filas + detalle) al final de esta sección, como evidencia held-out.
6. Lectura acordada de antemano (responsable, 2026-12-06):
   - `v3 capturadas = historias` (100 %) → A validado fuera de muestra; §2.2 cumplido también
     en held-out; pasar al paso 7.
   - `v3 < 100 %` → leer el `--detail`: si las caídas usan verbos de deseo/necesidad fuera de la
     clase cerrada, ampliar `_V3_WISH_VERB` queda **justificado por evidencia del corpus** (es
     una línea + tests, misma vía que «deseo»); si son HUs sin plantilla canónica, NO se
     parchea la regex: se registran y, si el responsable lo pide, se abre la conversación del
     candidato C (cambio de decisión de fase, Fase 4 camino B — §4.2 de este issue).
   - `v2` se espera por debajo de `v3` en las HUs con «queremos» (por eso US28 fue descartado
     históricamente): la **diferencia v2 vs v3 en este doc es parte de la evidencia de
     adopción**.
7. Con la fila held-out en mano, aplicar D-3 ya decidido: mover el default `P1_RULES_VERSION`
   de `v2` a `v3` en `ai_service/config.py` y actualizar `.env.example` (mismo default + nota
   de rollback `P1_RULES_VERSION=v2`). Correr `python -m pytest -q` (suite completa verde) y
   pegar el conteo al final de esta sección.
8. Actualizar la cabecera de este issue a «🟡 held-out listo» y la fila de `fase10.md` §3 con
   «held-out US28 + default v3 aplicados». El ✅ lo pone el revisor en sesión nueva, no el
   implementador.

#### Resultado del held-out (implementador, 2026-12-06)

**Pasos 1–3 (insumo y procedencia).** Raw entregado por el responsable en
`datasets/pyunml/raw/US28.txt` (ignorado por `.gitignore`). `convert.py` editado en `RAW`/`OUT`
(y docstring alineado, como pedía el semillero de `fase10.md` §5) → `30 historias ->
…calibration_doc_US28.txt`; regenerarlo da el mismo sha256 (determinista). Procedencia en
`bitacora/p1.md`:

| Doc | sha256 raw | HU | sha256 doc |
|---|---|---|---|
| `calibration_doc_US28.txt` | `063edcb5efaa00a7d1cf6e3e3b4e4de47483ff8dddcd9cf2144651fd92714992` | 30 | `43238124a7af1a5060438a5eba6d7018af002e74d443d345b9efccde4ad46992` |

Cotejo anti-repetición: ni el sha256 raw ni el del doc coinciden con US21/US24/U27; además,
comparando por texto de la declaración, sus 30 HUs son únicas y ninguna aparece en los otros 3
docs (el único duplicado del corpus sigue siendo US21 107 = 115).

**Pasos 4–5 (banco sobre el doc nuevo).** Salida completa de
`py scripts/eval_p1_capture.py datasets/pyunml/calibration_doc_US28.txt --versions v2 v3 --detail`
(con `PYTHONIOENCODING=utf-8` para que la consola de Windows no rompa los acentos; el
truncado de las líneas de fragmento es del propio script):

```text
doc=US28 version=v2 historias=30 capturadas=12 fragmentos=18 con_beneficio=11 missing_benefit=1
  fragmento pos=1: ## Historia 1 Como IFA, queremos poder definir y cambiar las políticas de las ligas, de modo que podamos controlar cómo se ejecutan los juegos.
  fragmento pos=2: ## Historia 2 Como IFA, queremos poder definir la política presupuestaria por temporada, de modo que tengamos autoridad sobre las especificaciones de los presup
  fragmento pos=3: ## Historia 3 Como IFA, queremos poder ver las especificaciones de los presupuestos de los equipos en tiempo real, para que podamos monitorear que cumplen con l
  fragmento pos=4: ## Historia 4 Como IFA, queremos poder asignar árbitros a diferentes ligas, para que podamos planificar los horarios.
  fragmento pos=5: ## Historia 5 Como IFA, queremos la grabación digital en tiempo real de los datos de los eventos del juego por parte de los árbitros, para que toda la informaci
  fragmento pos=6: ## Historia 6 Como IFA, queremos una programación automática que considere la política de programación y las restricciones de las partes interesadas, para evita
  fragmento pos=7: ## Historia 7 Como IFA, queremos poder monitorear el uso de los diferentes recursos por parte de los grupos de interés, para que haya una transparencia constant
  fragmento pos=8: ## Historia 8 Como IFA, queremos que el sistema sea ampliable, de modo que se puedan agregar nuevos usuarios al sistema.
  fragmento pos=9: ## Historia 9 Como IFA, queremos que el sistema admita al menos 50 000 usuarios, para que no se bloquee durante las horas pico.
  fragmento pos=10: ## Historia 10 Como IFA, queremos poder comunicarnos con todas las partes interesadas a través del sistema sobre cosas como cancelaciones de juegos, para que to
  fragmento pos=11: ## Historia 11 Como equipo, queremos poder gestionar nuestros propios recursos, para que podamos tomar las decisiones relacionadas con nuestros recursos.
  fragmento pos=12: ## Historia 12 Como equipo, queremos poder crear nuestra propia página de redes sociales para el equipo, de modo que podamos crear contenido personal.
  fragmento pos=13: ## Historia 13 Como equipo, queremos poder crear páginas de redes sociales para nuestros diferentes jugadores, para que puedan mantenerse en contacto con los fa
  fragmento pos=14: ## Historia 14 Como equipo, queremos poder crear páginas de redes sociales para nuestros diferentes entrenadores, para que puedan mantenerse en contacto con la 
  fragmento pos=15: ## Historia 15 Como equipo, queremos poder administrar nuestra propia página de redes sociales, para que podamos actualizar a nuestros fanáticos sobre lo que co
  fragmento pos=16: ## Historia 16 Como equipo, queremos poder registrar cada transacción, ingresos y gastos en el sistema, para no tener que enviar informes separados a la IFA.
  fragmento pos=17: ## Historia 17 Como equipo, queremos poder elegir un administrador para una red social, de modo que podamos manejar la gestión de nuestro contenido.
  fragmento pos=18: ## Historia 18 Como equipo, queremos poder comunicarnos con otras partes interesadas a través del sistema, de modo que no tengamos que utilizar métodos de comun
  sin_beneficio HU-002: Como árbitro, quiero que el sistema conozca mi horario y restricciones, de modo que no se me haga doble reserva.
doc=US28 version=v3 historias=30 capturadas=30 fragmentos=0 con_beneficio=30 missing_benefit=0
```

**Paso 6 (lectura acordada).**

- `v3 capturadas = historias` → **30/30 (100 %)**: A validado fuera de muestra; §2.2 se cumple
  también en held-out. No hizo falta ampliar `_V3_WISH_VERB` ni parchear nada.
- `v2` = **12/30 (40 %)**: los 18 fragmentos son exactamente las 18 HUs con «queremos» (Historias
  1–18; `grep -c queremos` = 18), que es el motivo histórico del descarte de US28
  (`datasets/README.md:21`). Esa diferencia v2 vs v3 (+18 HU) es la evidencia de adopción del
  held-out.
- Beneficio: v3 detecta **30/30** (`missing_benefit=0`); v2 11 de sus 12 capturadas. La única HU
  sin beneficio en v2 (HU-002, «de modo que…») sí lo tiene en v3 (nivel 4), igual que en US21.

| Doc | HU | Captura v2 | Captura **A (v3)** | Beneficio v2 | Beneficio **A (v3)** |
|---|---|---|---|---|---|
| US28 (held-out) | 30 | 12 (40 %) | **30 (100 %)** | 11 | **30** |

**Paso 7 (flip del default, D-3).**

| Archivo | Cambio |
|---|---|
| `ai_service/config.py` | `p1_rules_version` default `"v2"` → `"v3"`, con comentario de rollback. |
| `.env.example` | `P1_RULES_VERSION=v3` + nota: rollback sin revertir commits con `P1_RULES_VERSION=v2`. |
| `tests/test_stages_wiring.py` | **Editados 2 asserts existentes** que fijaban el default v2 (ver desviación abajo). |
| `datasets/pyunml/convert.py` | `RAW`/`OUT` → US28 y docstring alineado (paso 2). |
| `docs/calibracion_resultados/bitacora/p1.md` | Fila de procedencia US28 + nota held-out (paso 3). |

Desviación (7): **se editaron tests existentes**, contra la letra de §2.4/§9 («tests existentes
sin editar»). `tests/test_stages_wiring.py::test_build_p1_config_accepts_v3_and_default_stays_v2`
afirmaba `default == "v2"` (y `test_build_configs_from_settings` lo repetía en su tupla): es la
decisión anterior codificada como test, así que D-3 no puede aplicarse sin cambiarlo. Se renombró a
`test_build_p1_config_default_is_v3_and_accepts_v2_rollback` (ahora fija default `v3` y que `v2`
sigue aceptado como rollback) y se cambió `"v2"` → `"v3"` en la tupla. No se tocó ningún test de
`test_p1_statement.py` / `test_p1_normalize.py` (fijan versiones explícitas, no el default).

Nota de entorno: un `.env` local con `P1_RULES_VERSION=v2` explícito sigue mandando sobre el
default; quien quiera el comportamiento nuevo en su máquina debe cambiarlo o quitar la línea.
(El `.env` del implementador lo tiene así y no se tocó.)

Suite completa tras el flip (con el venv del backend):

```text
$ python -m pytest -q
........................................................................ [ 10%]
........................................................................ [ 21%]
........................................................................ [ 32%]
........................................................................ [ 43%]
........................................................................ [ 54%]
........................................................................ [ 65%]
........................................................................ [ 76%]
........................................................................ [ 87%]
........................................................................ [ 98%]
.........                                                                [100%]
657 passed, 15 deselected in 18.61s
```

**Paso 8.** Cabecera → «🟡 held-out listo»; fila de `fase10.md` §3 actualizada. El ✅ lo pone el
revisor en sesión nueva.

### 11.6 Revisión y cierre (revisor, sesión nueva, 2026-12-06)

Verificado en vivo, no solo contra el «Estado de implementación»:

- `git show --stat 401b67f`: diff acotado a la tabla §5 del paso 7 + docs (issues, bitácora,
  `fase10.md`, `convert.py`) y a los archivos declarados de F10-02; nada del «No tocar»
  (`contracts/`, `p1_normalize.py`, P2–P7, `main.py`, `conftest.py`, `services/*`, `clients/*`).
  La edición de 2 asserts de `test_stages_wiring.py` es la desviación declarada del paso 7.
- Banco re-ejecutado sobre los 3 docs: las 9 filas idénticas a §11.2 «después» (US21 v3
  115/115; U27 34/34; US24 40/40; v1/v2 intactas).
- sha256 de US21/US24/U27 cotejados contra `bitacora/p1.md`: coinciden.
  `calibration_doc_US28.txt` regenerado desde el raw local con `convert.py` → 30 historias,
  sha256 idéntico al registrado (determinismo confirmado).
- Banco sobre US28: v2 12/30 vs v3 30/30, beneficio 11 vs 30 — idéntico a §11.5.
- Suite completa: `675 passed, 15 deselected` (incluye los +18 de F10-02), igual al conteo
  declarado.
- Hallazgo menor (no bloqueante): los artefactos locales del held-out no existían en la
  máquina del revisor (`datasets/pyunml` está en el `.gitignore`); regenerados con los comandos
  del issue, idénticos a lo declarado — el determinismo es la garantía de portabilidad. Nada
  nuevo al semillero de la fase.
- Nota operativa: el `.env` local del revisor fija `P1_RULES_VERSION=v2` (línea 23) y anula el
  default nuevo en su runtime; pendiente decisión del responsable (valor operativo suyo).

**Veredicto: PASS.** Criterios de §9 cumplidos con evidencia re-ejecutada. Fila de `fase10.md`
§3 → ✅ (2026-12-06), autorizado por el responsable en la misma sesión. La COLOCACIÓN de campos
de lo capturado sigue abierta en F10-02 (allí la muestra de auditoría ya está fijada).
