# Issue F10-05 — P2: rúbrica RF/RNF/negocio en el prompt (banco actual vs +preguntas clave)

Estado: 🔲 pendiente (redactado 2026-12-08 por el agente; propuesto por el responsable tras la
verificación humana de F10-04). Programación — f10-05 o apertura de fase 11 — la decide el
responsable al madurarlo.

## 0. Qué hay que hacer (resumen ejecutivo)

La verificación humana de F10-04 dejó un resto: las advertencias de P1 no mejoran P2 (D-1 = A),
pero los errores reales que el humano sí encontró son de frontera **RF / RNF / regla de negocio**.
Hipótesis del responsable: añadir al prompt de P2 una sección de «preguntas clave» que guíe esa
frontera y la fidelidad del RF al texto. Se valida con un banco de 3 brazos sobre el mismo corpus
antes de tocar producción — mismo método que F10-03/F10-04.

**División de roles (explícita, lección de F10-04):** el banco con LLM (132 llamadas, horas de
corrida y la memoria de la máquina que corre Ollama) lo ejecuta EL IMPLEMENTADOR en su sesión y
actualiza este issue EN SITIO al terminar; el agente NO corre el banco — redacta, transcribe
veredictos, calcula tablas con código y, en la revisión, solo regenera offline con
`--report-only` (segundos, sin LLM).

Dentro del lado del implementador, la subdivisión es la misma: su propio agente de código puede
leer la issue, escribir `eval_p2_rubric.py` + tests, correr los tests offline (fakes, sin LLM)
y transcribir la tabla a §11; pero LANZAR la corrida en su terminal, CONFIRMAR que terminó
(tabla en pantalla, `invalidas` bajos, `.json` presentes), pasar el `--report-only` de control y
ENTREGAR las cachés son pasos humanos suyos — nada de «terminado» sin esa evidencia en mano.

## 1. Contexto (con `archivo:línea`)

- Prompt actual de P2: `ai_service/pipeline/prompts/texts/p2_requirements.md` (161 líneas),
  cargado por `ai_service/pipeline/prompts/p2.py:22` (`resolve_p2_prompt(version)`,
  `ai_service/pipeline/prompts/p2.py:25`); setting `p2_prompt_version` ya existe (`config.py:74`).
  La sección «## 1. Clasificación» define candidata/aclaración/no_aplicable SIN guía explícita
  para distinguir RF de RNF de obligación del negocio.
- Evidencia — verificación humana de F10-04 (`docs/calibracion_resultados/eval_f10-04_veredictos.csv`
  y tabla §11 de ese issue; las tres discrepancias reales y los dos fallos de fidelidad):
  - n=28 `US21:HU-111` (marcada): el «plan formal» lo sostiene el NEGOCIO; el sistema a lo sumo
    consultaría/verificaría su existencia → correcto es `requiere_aclaracion`.
  - n=36 `US24:HU-024`: cumplimiento GDPR = RNF → correcto es `no_aplicable`.
  - n=43 `US28:HU-008`: «ampliable» = RNF de escalabilidad; el RF explícito es «agregar nuevos
    usuarios» → correcto es `candidata_funcional`; pedir el mecanismo de incorporación es duda
    fabricada (eso se resuelve en la etapa de clusters).
  - n=20 `US21:HU-079`: RF redactado «enviar notificación» cuando la HU pide «solicitar» — el RF
    debe reflejar la acción EXPLÍCITA de la HU.
  - n=51 `US28:HU-027`: RF extraído («indicar cuándo están encendidos») que NO está explícito en
    la HU — es motivo/beneficio, no acción del sistema.
- Preguntas clave propuestas por el responsable (2026-12-08; redacción final = D-2). Cinco, una
  por fallo humano encontrado en F10-04 — y no más: cada pregunta añade presión escéptica al
  prompt; si el banco deja clases de fallo sin cubrir, se itera sobre la v2. Estructura
  acordada con el responsable el mismo día: Q1–Q3 son una CASCADA con precedencia para la
  clasificación (si una aplica, las siguientes no cambian la categoría — lo valida el propio
  corpus: US28:HU-008 trae RF y RNF a la vez y la correcta es candidata); Q4–Q5 son un FILTRO
  de fidelidad sobre los RF extraídos, no preguntas de clasificación.

  Texto candidato para el prompt (D-2):

      Para clasificar cada HU, responde en este orden y detente en la primera que aplique:
      1. ¿Qué acción o capacidad del sistema solicita explícitamente el usuario?
         → Si hay al menos una: clasifícala `candidata_funcional` y extrae SOLO esas acciones
           como RF.
      2. Si no hay acción explícita: ¿se establece alguna característica, restricción o
         condición que debe cumplir el sistema (calidad, cumplimiento, capacidad, rendimiento)?
         → clasifícala `no_aplicable` (requisito no funcional: no extraer RF).
      3. Si tampoco: ¿se expresa alguna política, obligación o condición propia del negocio
         (que el sistema a lo sumo consulta o registra, pero no garantiza ni ejecuta)?
         → clasifícala `requiere_aclaracion`.
      Antes de emitir cada RF, pásalo por el filtro de fidelidad:
      4. ¿La frase expresa esta funcionalidad o solamente el resultado que se espera conseguir?
      5. ¿Estoy agregando algún comportamiento que la historia no especifica?
         → Si cualquiera falla, no emitas ese RF.

## 2. Objetivos medibles

1. El brazo con rúbrica acierta los 5 casos semilla de F10-04 (arriba).
2. No degrada los 9 controles limpios heredados (veredictos humanos de F10-04, reutilizados como
   regresión — clasificación y RF).
3. Costo marginal: la rúbrica es texto del prompt (~150 tokens de entrada por lote); misma
   cantidad de llamadas por corrida (1 pase por lote, sin llamadas extra).

## 3. Alcance

### Dentro
- Banco de 3 brazos cumulativos (A actual / R3 cascada / R5 cascada+filtro) sobre el corpus de
  calibración (219 HU,
  `datasets/pyunml/calibration_doc_*.txt`, local, gitignored).
- PASO 2 solo si D-1 adopta: versionado del texto y selector por `p2_prompt_version`.

### Fuera
- P1 completo (normalización, flags, corte de marcadores) — cerrado en F10-02/F10-03.
- Consumo de `issues` en P2 — decidido NO en F10-04 (D-1 = A); este issue no lo reintroduce.
- Etapa de clusters; almacenamiento; frontend; `_build_request`/lote de P2 (la rúbrica es solo
  texto del prompt: el lote NO cambia).

## 4. Diseño

### 4.1 Banco (PASO 1)
`scripts/eval_p2_rubric.py` (puede importar los helpers de `scripts/eval_p2_flags.py`):
- Tres brazos CUMULATIVOS (mismo patrón de F10-04): A = `resolve_p2_prompt` actual;
  R3 = A + cascada de clasificación (Q1–Q3 con precedencia); R5 = R3 + filtro de fidelidad
  (Q4–Q5 sobre los RF extraídos). Una sola corrida atribuye: R3−A mide la cascada y R5−R3
  mide el filtro — responde «¿empezar solo con 3 y agregar luego?» sin repetir el banco.
- Ollama local, `temperature=0`, modelo y `num_ctx` registrados en la salida, semilla en
  `options.seed`, lote = `p2_max_stories_per_call` (5), reintentos y caché reanudable por lote
  (firma de comparabilidad; docs citados en cualquier orden producen la misma firma).
- 3 brazos × 44 lotes = 132 llamadas ≈ igual que la corrida de F10-04.
- Volcados por HU y brazo + hoja local en `datasets/pyunml/`; CSV commiteable SIN texto en
  `docs/calibracion_resultados/eval_f10-05_veredictos.csv`.
- La escritura crea siempre su carpeta (lección F10-04: `--report-only` sobre carpeta nueva no
  debe caer); `--report-only` regenera informe completo desde la caché sin llamar al LLM.

### 4.2 Muestra de verificación (PASO 1b)
(a) los 5 casos semilla con veredicto humano YA dado en F10-04 — R3 y R5 deben acertarlos;
    R5 además debe emitir los RF fieles al texto (US21:HU-079 «solicitar», no «enviar»; sin
    el RF no explícito de US28:HU-027);
(b) TODAS las HU donde R cambie clasificación o RF respecto de A (excluidos artefactos de lotes
fallidos — lección F10-04: fallo vs juicio no es discrepancia de criterio y no se juzga);
(c) control aleatorio de limpias con semilla; los 9 controles con veredicto humano heredado de
F10-04 entran SIEMPRE como regresión.

### 4.3 Criterios por escrito ANTES de mirar
(1) ¿La clasificación es correcta? (2) ¿Los RF están respaldados por el texto y son atómicos?
(3) En los semilla: ¿R corrige el fallo de A sin cambiar su veredicto bueno? (4) En los controles
heredados: ¿R mantiene el veredicto correcto? Métrica que decide D-1: acierta los 5 semilla SIN
degradar los 9 controles heredados.

### 4.4 Adopción (PASO 2, solo tras D-1)
Si D-1 = R: mover el texto actual a `prompts/texts/p2_requirements_v1.md` (referencia), el
adoptado a `p2_requirements_v2.md`, selector por `p2_prompt_version` (default `v2`, rollback
`P2_PROMPT_VERSION=v1` — campo ya existe, `config.py:74`). Mismo patrón de F10-04 §4.4,
parametrizado y sin revertir commits. Si D-1 = A: no se toca producción y se registra el no.

### 4.5 Reglas de datos
El corpus es de terceros: solo vive en `datasets/pyunml/` (gitignored). Volcados, cachés y hoja
con texto NUNCA se commitean; del banco al repo solo sale el CSV sin texto.

## 5. Archivos que cambian

| Archivo | Cambio |
|---|---|
| `scripts/eval_p2_rubric.py`, `tests/test_eval_p2_rubric.py` | Crear (banco + tests con fake y fixture sintético). |
| `docs/calibracion_resultados/eval_f10-05_veredictos.csv` | Crear (sin texto de terceros) con los veredictos transcritos. |
| `prompts/texts/p2_requirements_v1.md`/`_v2.md`, `ai_service/pipeline/prompts/p2.py`, `ai_service/config.py`, `.env.example` | Solo PASO 2 (§4.4): versionado y selector. |

No tocar: P1 completo, `ai_service/pipeline/stages/p2_requirements.py` (el lote no cambia),
repository/persistencia, frontend, tests existentes (solo añadir).

## 6. Pruebas

- `venv/Scripts/python.exe -m pytest -q` verde; tests existentes sin editar (solo añadidos).
- Banco offline con `FakeLlmClient` + fixture sintético commiteable; la corrida real no va a CI.

## 7. Decisiones

| # | Decisión | Estado |
|---|---|---|
| D-1 | Paquete a adoptar (A actual / R3 cascada de clasificación / R5 cascada + filtro de fidelidad) | **Abierta** — la decide el responsable con la tabla §11 y los veredictos humanos; «se queda el actual» con números es cierre válido. |
| D-2 | Redacción final exacta de la sección de preguntas (cascada Q1–Q3 + filtro Q4–Q5, texto candidato en §1) | **Abierta** — la madura el responsable; propuesta suya con el texto candidato ya redactado. |

## 8. Riesgos

1. **Duda fabricada** (mismo sesgo que §8 de F10-04): decirle al LLM que clasifique con escepticismo
   puede convertir candidatas sanas en aclaraciones. Lo mide exactamente el criterio (4): los 9
   controles heredados con veredicto humano.
2. Prompt más largo: ~150 tokens extra de entrada por lote; en Ollama local el costo marginal es
   despreciable; en proveedor remoto es negligible frente al lote.
3. 5 semillas es evidencia pequeña: el banco la amplía con (b) cambios reales y (c) control.
4. Lotes fallidos: registrar `validas/invalidas` y excluir los fallos de la muestra juzgable
   (lección F10-04).

## 9. Criterios de cierre

- [ ] Banco corrido (3 brazos × 4 docs, por el implementador): tabla pegada en «Estado de
      implementación» con la línea de config literal (modelo/num_ctx/semilla).
- [ ] Muestra humana fijada con semilla ANTES de mirar; verificación del responsable en chat
      (hoja local + CSV commiteado sin texto) y tabla calculada con código.
- [ ] D-1 y D-2 decididas por el responsable con la tabla en mano.
- [ ] Si D-1 = R: implementado con versionado/rollback (§4.4), tests añadidos, suite verde,
      tests existentes sin editar. Si D-1 = A: no se toca producción y queda registrado.
- [ ] Filas de `fase10.md` §3/§7 y `evidencias_fase10.md` actualizadas por el revisor con el
      resultado en mano.

## 10. Referencias

- `issue_f10-04_consumo_advertencias_p2.md` (§11 tabla, §4.4 patrón de adopción, §8 sesgo de duda).
- `docs/calibracion_resultados/eval_f10-04_veredictos.csv` (veredictos humanos heredados).
- `datasets/pyunml/manual_auditoria-f10-04.txt` (auditoría manual local del responsable).
- `fase10.md` §3 y §7 (filas y semillero).

## 11. Estado de implementación

(Vacío — lo rellena quien implementa: versión del código, comandos de ejecución y tabla pegada.)
