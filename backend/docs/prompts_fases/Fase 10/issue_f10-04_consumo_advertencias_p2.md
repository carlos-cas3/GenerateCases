# Issue F10-04 — P2: ¿debe el LLM consumir las advertencias de P1? (banco con/sin `issues`)

> **Estado:** ✅ cerrado (2026-12-08): banco corrido, verificación humana del responsable y
> D-1 = A con la tabla en mano — revisión y cierre en §11.
> **Prioridad:** media-alta — `P1_FIELD_SUSPECT` se midió contra auditoría humana (precisión
> 1.00, F10-03 §11.2) y hoy muere antes del LLM: el lote de P2 no la lleva.
> **Depende de:** F10-02 (advertencia entregada, D-4 de F10-03) y F10-03 (P1 v4 default,
> revisión §11.5). Resuelve la frase de F10-02 §4.3 marcada «pendiente de evaluar» (2026-12-08).
> **Cita hacia atrás:** Fase 9 §2 (flujo implementador/revisor), F10-03 §4.3 («la advertencia
> viaja por el canal issues» — este issue verifica si P2 realmente lo consume).
> **Tipo:** calidad de etapa P2 (Fase 10 §1). PASO 1 sin cambios de producción; si hay adopción,
> el cambio es interno de P2 (lote + prompt) con rollback parametrizado.

**Flujo (heredado de Fase 9 §2):** quien implementa actualiza este issue EN SITIO al terminar
(cabecera 🟡, checklist marcado, sección «Estado de implementación» con output real de pytest);
el revisor valida en sesión nueva y solo él pasa la fila a ✅.

---

## 0. Qué hay que hacer (resumen ejecutivo)

El lote que P2 envía al LLM no incluye `UserStory.issues` y el prompt no explica los campos que
P1 produce (ni qué significa `benefit=null`). Este issue mide con un banco offline de tres
brazos sobre el corpus real si añadir esa información mejora la salida del LLM:

1. **Banco (PASO 1, antes de tocar producción):** A = actual; B = A + el prompt explica los
   campos de P1; C = B + el lote lleva `issues` por HU. Ollama local, `temperature=0`.
2. **Verificación humana del responsable** sobre muestra fijada ANTES de mirar: ¿los errores de
   P2 se concentran en las HU marcadas? ¿B/C mejoran sin degradar las limpias?
3. El responsable decide (D-1) con la tabla en mano; «se queda el actual» con números es un
   cierre válido.
4. Solo con la adopción: implementación con versionado y rollback (PASO 2), y la frase de
   F10-02 §4.3 se corrige o se confirma (D-3).

## 1. Contexto (con `archivo:línea`)

- `_build_request` (`p2_requirements.py:214-233`): el lote JSON lleva `code`, `original_text`,
  `role`, `objective`, `benefit`, `content_sections` — **sin `issues`**. El LLM recibe el texto
  original completo y los campos ya cortados, pero no los códigos del parseo.
- El prompt (`prompts/texts/p2_requirements.md`) no explica los campos de P1 ni qué significa
  `benefit=null`. Sus canales de ambigüedad son propios: `requiere_aclaracion` +
  `clarification_items` (§1) y `unspecified_information` (§2).
- El canal desperdiciado: `UserStory.issues` (`contracts/p1.py:83`). `MISSING_BENEFIT` nace en
  `_structure` (`p1_normalize.py:203-205`) y `P1_FIELD_SUSPECT` en la rama `elif`
  (`p1_normalize.py:213-216`; constante `FIELD_SUSPECT_MIN_COVERAGE`, `p1_normalize.py:57`).
- Medición de la advertencia (F10-03 §11.2, contra los veredictos humanos de las 43 revisadas):
  precisión 1.00, sensibilidad 0.50. Con v4: `P1_FIELD_SUSPECT` dispara 2/219 (US21 HU-079,
  HU-094) y 60/219 quedan `MISSING_BENEFIT`.
- El gating actual usa solo el agregado: P2 filtra `validation_status != INVALID`
  (`p2_requirements.py:88`); las advertencias pasan, el detalle nunca llega al LLM.
- Armado de la etapa: constructor con `LlmClient` + `PromptResolver` + repositorio (R-DI-2,
  `p2_requirements.py:76-86`); `build_p2_config` (`stages/__init__.py:89`) con
  `p2_prompt_version` default `"v1"` (`config.py:74`). El resolvedor carga UN solo archivo
  (`prompts/p2.py:24-30`): hoy `p2_prompt_version` es etiqueta, no selector de texto.
- Frase a resolver: F10-02 §4.3 («P2 y el frontend ya saben leer issues») marcada pendiente de
  evaluar (2026-12-08); ítem del semillero de `fase10.md` §5 promovido a este issue.

## 2. Objetivos medibles

1. Banco offline de 3 brazos × 4 docs (219 HU; `datasets/pyunml/calibration_doc_*.txt`, P1 v4
   explícito), Ollama local, `temperature=0`, modelo y `num_ctx` registrados en la salida. Sin
   servidor, sin Supabase, sin persistencia (el banco nunca usa el repositorio real).
2. Por brazo reporta: `validas=` `invalidas=` `retries=` categorías (`candidata_funcional` /
   `requiere_aclaracion` / `no_aplicable`), `rf=`, y el desglose **marcadas vs limpias**
   (marcadas = 60 `MISSING_BENEFIT` + 2 `P1_FIELD_SUSPECT` con v4).
3. Matriz de discrepancias por HU entre brazos (en qué HU B/C cambian el juicio de A).
4. Volcado por HU y brazo en `datasets/pyunml/` (local, texto de terceros, jamás commiteado) y
   CSV de veredictos commiteable SIN texto (doc, código, posición, flags de P1, categorías por
   brazo, veredicto, nota) bajo `docs/calibracion_resultados/`.
5. Verificación humana del responsable con muestra fijada ANTES de mirar (§4.2-4.3) — la misma
   regla de F10-02: el agente jamás adjudica la muestra que él mismo generó.
6. D-1/D-2 decididas por el responsable con la tabla; suite verde; PASO 1 sin tocar producción.

## 3. Alcance

### Dentro

- `scripts/eval_p2_flags.py` (banco), volcados y hoja local de veredictos, CSV commiteable.
- (PASO 2, solo si D-1 adopta) versionado del texto del prompt + resolvedor por versión;
  `_build_request` si D-1 = C; tests añadidos; `config.py`/`.env.example` solo si cambia el
  default de `p2_prompt_version`.

### Fuera

- `contracts/`, P1 (`p1_statement.py`, `p1_normalize.py`), P3–P7 y sus prompts, `main.py`,
  `conftest.py`, `services/`, `clients/` (se REUTILIZAN, no se editan), `repositories/`, RPC,
  `schema.sql`, base de datos, SPA.

## 4. Diseño

### 4.1 Banco (PASO 1)

`scripts/eval_p2_flags.py`, estilo `eval_p1_*.py` (argparse, offline puro, reutiliza `segment` de
`scripts/eval_p1_capture.py` con P1 **v4 explícito**, sin depender del `.env` local para la
versión). El banco instancia la etapa real (`RequirementsStage`) con el cliente LLM de la
configuración local (`LLM_PROVIDER=ollama`, `LLM_BASE_URL` obligatorio — `config.py:55`; guía
`docs/llm_ollama_context.md`) y orquesta él mismo los lotes: reutiliza `_build_request` (brazo
A), `_parse` y `_consolidate` de la etapa — nunca `run()` ni el repositorio (nada se persiste).
Brazos:

- **A = actual:** el lote tal como lo arma `_build_request` (método real, no una copia) +
  prompt actual.
- **B = A + semántica de campos:** mismo lote + sección al final del `system` que explica los
  campos de P1: qué son `objective`/`benefit`; que `benefit=null` significa «P1 no encontró
  beneficio explícito en la HU»; que P1 puede marcar sospechas de campo (informativo).
- **C = B + `issues` en el lote:** cada HU del JSON lleva `"issues": ["P1_FIELD_SUSPECT"]`,
  `"issues": ["MISSING_BENEFIT"]` o `"issues": []`.

`temperature` se fija explícita en 0 (default ya 0.0, `config.py:63`); el banco registra
`modelo=`, `num_ctx=` (default 16384) y semilla si el adaptador la soporta (si no, lo declara).
Salida: una fila por brazo y doc más el total, p. ej.

```text
doc=total brazo=A validas=44 invalidas=0 retries=1 candidata=… requiere_aclaracion=… no_aplicable=… rf=…
discrepancias_b_vs_a=12 c_vs_a=15 marcadas_buenas=… limpias_dudosas=…
```

más el volcado por HU (`datasets/pyunml/eval_f10-04_<brazo>.txt`) para la revisión humana.

### 4.2 Muestra de verificación (PASO 1b)

Fijada ANTES de mirar veredictos, con semilla en el comando: (a) TODAS las HU donde los brazos
discrepan en categoría; (b) las 2 `P1_FIELD_SUSPECT`; (c) control aleatorio de limpias (tamaño
fijo, p. ej. `--control 15 --seed 20261208`). El banco imprime la lista (número, doc, código,
flags de P1, categorías por brazo). El responsable adjudica en chat por número o rango; quien
implementa transcribe a la hoja y calcula la tabla con código, nunca de cabeza.

### 4.3 Criterios por escrito ANTES de mirar

Por cada HU de la muestra y cada brazo: (1) ¿la clasificación es correcta? (2) ¿los RF extraídos
están respaldados por el texto y son atómicos? (3) en las marcadas: ¿B/C cambió el juicio — a
mejor, a peor, igual? (4) en las limpias del control: ¿B/C introdujo duda donde A no la tenía?
La métrica que decide D-1: mejora en marcadas SIN degradación en el control.

### 4.4 Adopción (PASO 2, solo tras D-1)

Si D-1 adopta B o C: mover el texto actual a `prompts/texts/p2_requirements_v1.md`, el adoptado
a `p2_requirements_v2.md`, y que el resolvedor seleccione por `p2_prompt_version` (default
`v2`, rollback `P2_PROMPT_VERSION=v1` — el campo ya existe, `config.py:74`): mismo patrón de
D-F10-4, parametrizado y sin revertir commits. Si D-1 = C: `_build_request` añade `issues`
junto a `content_sections` (el lote y el texto viajan en la misma versión). Si D-1 = A: no se
toca producción y la frase de F10-02 §4.3 se corrige (D-3).

### 4.5 Reglas de datos

Volcados y hoja de veredictos con texto de terceros viven SOLO en `datasets/pyunml/`
(`.gitignore`); jamás `git add -f`. El CSV commiteado va sin texto (doc, código, posición, flags
de P1, categorías por brazo, veredictos, nota) — mismas reglas de F10-02 §11.4.

## 5. Archivos que cambian

| Archivo | Qué hacer |
|---|---|
| `scripts/eval_p2_flags.py` | **Crear.** Banco de 3 brazos (§4.1) + muestra (§4.2). |
| `datasets/pyunml/eval_f10-04_*.txt`, hoja de veredictos | **Crear, LOCAL** (`.gitignore`). |
| `docs/calibracion_resultados/eval_f10-04_veredictos.csv` | **Crear** (sin texto de terceros) con los veredictos transcritos. |
| `prompts/texts/p2_requirements_v1.md`/`_v2.md`, `prompts/p2.py` | Solo PASO 2 (§4.4): versionado del texto y selector por setting. |
| `ai_service/pipeline/stages/p2_requirements.py` | Solo PASO 2 y D-1 = C: `_build_request` + `issues`. |
| `ai_service/config.py`, `.env.example` | Solo PASO 2: default `p2_prompt_version` (rollback `v1`). |
| `tests/test_p2_requirements.py` | Solo PASO 2: añadidos (lote con `issues`, resolvedor por versión). |
| `docs/prompts_fases/Fase 10/fase10.md`, `evidencias_fase10.md` | Fila y evidencias al cerrar (✅ el revisor). |

**No tocar:** `contracts/`, P1 (`p1_statement.py`, `p1_normalize.py`), P3–P7 y sus prompts,
`main.py`, `conftest.py`, `services/`, `clients/`, `repositories/`, RPC y `schema.sql`, SPA.

## 6. Pruebas

- Banco corrido en local (no va a CI: necesita Ollama y el corpus de terceros); tabla pegada en
  «Estado de implementación».
- (PASO 2) Unit del lote: A no lleva `issues`, C sí; el resolvedor devuelve el texto de la
  versión pedida; con `llm_fake` (ya existe, `clients/llm_fake.py`).
- Regresión: `python -m pytest -q` verde; tests existentes sin editar (solo añadidos).

## 7. Decisiones

| ID | Decisión | Estado / referencia |
|---|---|---|
| D-1 | Paquete a adoptar (A actual / B semántica / C semántica+`issues`) | **Abierta** — la decide el responsable con la tabla §11 y los veredictos humanos; «se queda el actual» con números es cierre válido. |
| D-2 | Si D-1 ≠ A: default y rollback del prompt versionado; forma exacta del lote | **Abierta** — se cierra junto con D-1 en la misma sesión del responsable. |
| D-3 | Frase de F10-02 §4.3 («P2 y el frontend ya saben leer issues») | **Automática al cierre:** se corrige si D-1 = A, se confirma si D-1 = C, se matiza con B. La actualiza el revisor con el resultado en mano. |

## 8. Riesgos

- **Estocasticidad:** `temperature=0` + modelo/`num_ctx`/semilla registrados; cambiar de modelo
  a mitad del banco invalida la comparación — congelar durante la corrida.
- **Tiempo local:** 219 HU / lotes de 5 (`p2_max_stories_per_call`, `config.py:75`) = 44 lotes
  × 3 brazos ≈ 132 llamadas a Ollama: horas de máquina local, no dinero.
- **Sesgo por pistas:** decirle al LLM dónde sospechar puede fabricar dudas (por eso existe el
  brazo B a secas) — el control de limpias mide la degradación.
- **Corpus de terceros:** volcados y hoja jamás commiteados; CSV sin texto (§4.5).
- **El banco no se auto-justifica:** la evidencia de adopción son los veredictos humanos sobre
  la muestra, no los conteos solos (lección de F10-02: flags que no discriminan = ruido).

## 9. Criterios de cierre

- [x] Banco corrido (3 brazos × 4 docs, P1 v4): tabla en §11.2 (regenerada con `--report-only`
      desde las cachés de la corrida; corrida original en la máquina del implementador,
      modelo registrado `qwen3.5:latest`, seed 20261208).
- [x] Muestra humana fijada con semilla ANTES de mirar; veredictos del responsable transcritos
      (hoja local + CSV commiteado sin texto) y tabla calculada con código — §11.2.
- [x] D-1 y D-2 decididas por el responsable con la tabla en mano — §11.3 (D-1 = A;
      D-2 no aplica).
- [x] Si D-1 ≠ A — no aplica: D-1 = A, producción intacta (PASO 2 no se ejecuta).
- [x] Frase de F10-02 §4.3 corregida según D-3 (2026-12-08, en el mismo pase del cierre).
- [x] Fila de `fase10.md` §3 y filas de `evidencias_fase10.md` actualizadas por el revisor.

## 10. Referencias

| Recurso | Para qué |
|---|---|
| `ai_service/pipeline/stages/p2_requirements.py:76-135,214-233` | Etapa P2: constructor, lotes, `_build_request` — el punto exacto del cambio. |
| `ai_service/pipeline/prompts/p2.py:24-30`, `prompts/texts/p2_requirements.md` | Resolvedor (un solo archivo) y texto del prompt actual. |
| `ai_service/pipeline/contracts/p1.py:83`, `p1_normalize.py:203-216` | El canal `issues` y dónde nacen los dos códigos. |
| `issue_f10-02_calidad_campos_p1.md` §11.4, §4.3 | Auditoría humana y la frase pendiente que este issue resuelve. |
| `issue_f10-03_corte_marcadores.md` §11.2, §11.5 | Medición de la advertencia y revisión que la cerró. |
| `scripts/eval_p1_capture.py` (`segment`), `scripts/eval_p1_fields.py` | Estilo del banco y reuso de la segmentación real. |
| `docs/llm_ollama_context.md` | Cómo apuntar el cliente a Ollama (D-OLLAMA-1/4). |
| `tests/test_p2_requirements.py`, `clients/llm_fake.py` | Regresión y fakes para los units del PASO 2. |

## 11. Estado de implementación

### 11.1 Implementación y corrida

- Commit `0e510dd` «Script y Test» (pauguz, 2026-12-08 19:11): `scripts/eval_p2_flags.py`
  (banco 3 brazos, P1 v4 explícito, reutiliza `_build_request`/`_parse`/`_consolidate`,
  `temperature=0`, semilla en `options.seed`, caché reanudable por lote con firma de
  comparabilidad) + `tests/test_eval_p2_flags.py` (6 tests con fake y fixture sintético).
  El implementador NO actualizó este issue en sitio (cabecera quedó 🔲, §11 vacío).
- Corrida (máquina del implementador; firma compartida por los 3 brazos: `qwen3.5:latest`,
  `num_ctx=16384`, seed `20261208`, lote 5, retries 2, P1 v4): 44/44 lotes por brazo sobre
  219 HU (U27 7 + US21 23 + US24 8 + US28 6); `validas/invalidas` A=36/8, B=42/2, C=42/2.
  El responsable trajo las cachés `.json` a `datasets/pyunml/` (local, gitignored) y el revisor
  regeneró el informe completo offline con `--report-only` (sin LLM): tabla, volcados A/B/C y
  hoja de muestra — 3 h de corrida recuperadas sin re-llamar al modelo.
- Tabla (total, 219 HU): A candidata=175 aclaracion=2 no_aplicable=2 fallo=40 rf=256;
  B candidata=204 aclaracion=3 no_aplicable=2 fallo=10 rf=274;
  C candidata=204 aclaracion=2 no_aplicable=3 fallo=10 rf=300.
  Marcadas(62): candidata A=52 B=59 C=60; limpias(157): candidata A=123 B=145 C=144.
  ADVERTENCIA de lectura: casi todo el «mejora» bruto es artefacto de los 8 lotes fallidos de
  A (40 HU que A no juzgó y B/C sí) — la descomposición por transiciones lo separa y está
  en §11.2.

### 11.2 Verificación humana del responsable (2026-12-08)

- Muestra de 51 (semilla 20261208, control 15, fijada antes de mirar): 14 juzgables
  (3 discrepancias reales de criterio + 2 `P1_FIELD_SUSPECT` + 9 control) y 37 fuera por
  lotes fallidos (fallo ≠ discrepancia de criterio: no se juzgan).
- Veredictos del responsable: `datasets/pyunml/manual_auditoria-f10-04.txt` (local);
  transcritos a la hoja `datasets/pyunml/eval_f10-04_muestra.tsv` y al CSV commiteable sin
  texto `docs/calibracion_resultados/eval_f10-04_veredictos.csv`; tabla calculada con código.
- Tabla final sobre los 14 juzgados:
  `brazo=A clasificacion=13/14 rf_rechazados=51 rf_parciales=19,50`
  `brazo=B clasificacion=11/14 rf_parciales=19,20,50`
  `brazo=C clasificacion=12/14 rf_rechazados=50 rf_parciales=19,20`
- Métrica D-1: `mejora_marcadas B=0 C=0` — el único cambio real de criterio en las 62 marcadas
  (US21:HU-111, «plan formal del negocio») fue rechazado por el humano: gana A
  (`requiere_aclaracion`). `fallo_limpias`: B y C fabrican la duda de US28:HU-008
  («ampliable» = RNF; el RF explícito es «agregar usuarios»). C además clasifica candidata sin
  extraer RF en US28:HU-020. Único acierto fuera del diseño: C en US24:HU-024 (GDPR = RNF), HU
  limpia sin issues — no atribuible al canal de advertencias. Fallos de fidelidad adicionales
  del humano: RF «enviar» donde la HU pide «solicitar» (US21:HU-079, B/C) y RF no explícito en
  la HU (US28:HU-027, A).

### 11.3 Decisiones (responsable, 2026-12-08, con la tabla en mano)

- **D-1 = A** — P2 NO consume las advertencias de P1: B y C no mejoran ninguna marcada y
  añaden fallos en limpias; «se queda el actual» con números. PASO 2 no se ejecuta.
- **D-2** — no aplica (solo existía si D-1 ≠ A).
- **D-3** — aplicada: la frase de F10-02 §4.3 («P2 y el frontend ya saben leer `issues`»)
  corregida por el revisor en el mismo pase (P2 no consume; canal disponible para el frontend).

### 11.4 Revisión y cierre (revisor, 2026-12-08)

- En vivo: suite 717 passed, 15 deselected (708 de la fase + 6 del banco + 3 de regresión del
  revisor); diff de `0e510dd` auditado: solo los 2 archivos declarados, nada del «No tocar»,
  tests existentes sin editar.
- Arreglos del revisor al script (autorizados por el responsable en la misma sesión; árbol sin
  commit): `dump_arm`/`write_sheet` crean su carpeta (`--report-only` sobre carpeta nueva ya no
  cae — crash reproducido y testeado RED→GREEN), firma de caché orden-insensible (los docs en
  cualquier orden comparten caché), línea `config` imprime `carpeta=`. +3 tests de regresión.
- Artefactos: hoja y volcados locales en `datasets/pyunml/` (texto de terceros, jamás al
  repo); CSV commiteable `docs/calibracion_resultados/eval_f10-04_veredictos.csv`.
- Hallazgo derivado → semillero: la frontera RF/RNF/regla de negocio explica las 3
  discrepancias reales y 2 fallos de fidelidad — promocionada a F10-05
  (`issue_f10-05_criterios_rf_rnf_negocio.md`, redactada 2026-12-08).
