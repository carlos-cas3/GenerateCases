# Issue F10-05 — P2: rúbrica RF/RNF/negocio en el prompt (banco actual vs +preguntas clave)

Estado: ✅ cerrado (2026-12-10, revisión y cierre §11 del issue): banco corrido por tercero
(`d7bf0f0`: 3 brazos × 44 lotes = 132 llamadas, firma `qwen3.5:latest`, seed 20261208),
informe regenerado en vivo con `--report-only`, verificación humana del responsable sobre la
muestra completa (146 RF juzgados + 162 categorías; hoja local + CSV commiteable sin texto)
y **D-1 = A con números** — ningún brazo acierta los 5 semilla (A=4/5, R3=4/5, R5=3/5;
heredados 9/9 los tres) y la auditoría ubica el error dominante en el anclaje de la
extracción (beneficio convertido en RF / funcionalidad inventada) en los TRES brazos, no en
la discriminación que la rúbrica atacaba. D-2 no aplica; producción intacta. Hallazgos
derivados → `fase10.md` §5 (anclaje del beneficio como issue futuro; servicios externos
n=48).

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
| D-1 | Paquete a adoptar (A actual / R3 cascada de clasificación / R5 cascada + filtro de fidelidad) | **Decidida (2026-12-10): A** — ningún brazo acierta los 5 semilla (A=4/5, R3=4/5, R5=3/5; heredados 9/9 los tres); RF juzgados: A 74,7 % · R3 67,8 % · R5 76,0 %; fidelidad de semillas 1/2 en R3 y R5. «No se puede afirmar mucho: no hubo mucho cambio porque el problema estaba en otro lado» (responsable). Producción intacta. |
| D-2 | Redacción final exacta de la sección de preguntas (cascada Q1–Q3 + filtro Q4–Q5, texto candidato en §1) | **No aplica (2026-12-10)** — D-1 = A: no se adopta redacción alguna; el texto candidato de §1 queda como evidencia del experimento. |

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

- [x] Banco corrido (3 brazos × 4 docs, por el implementador): tabla pegada en «Estado de
      implementación» con la línea de config literal (modelo/num_ctx/semilla).
      (2026-12-09, `d7bf0f0`: 3 brazos × 44 lotes = 132 llamadas; firma `qwen3.5:latest`,
      `num_ctx=16384`, `seed=20261208`, lote=5, p1=v4; lotes fallidos A=4 / R3=R5=2 →
      `excluidas_por_fallo=20`; tabla en §11.1.)
- [x] Muestra humana fijada con semilla ANTES de mirar; verificación del responsable en chat
      (hoja local + CSV commiteado sin texto) y tabla calculada con código.
      (164 filas — 5 semillas, 9 heredados, 10 controles con seed 20261209, 155 cambios —;
      servidas completas por tandas en chat 2026-12-09/10; veredictos transcritos a
      `datasets/pyunml/manual_auditoria-f10-05.txt` (local) y
      `docs/calibracion_resultados/eval_f10-05_veredictos.csv` (sin texto); tabla calculada
      con código en §11.2.)
- [x] D-1 y D-2 decididas por el responsable con la tabla en mano.
      (2026-12-10: D-1 = A, D-2 = no aplica — §11.3.)
- [x] Si D-1 = A: no se toca producción y queda registrado.
      (Producción intacta: `d7bf0f0` solo añade banco + tests; «No tocar» sin cambios; PASO 2
      no ejecutado — §11.3/§11.4.)
- [x] Filas de `fase10.md` §3/§7 y `evidencias_fase10.md` actualizadas por el revisor con el
      resultado en mano. (Mismo día de la decisión, 2026-12-10.)

## 10. Referencias

- `issue_f10-04_consumo_advertencias_p2.md` (§11 tabla, §4.4 patrón de adopción, §8 sesgo de duda).
- `docs/calibracion_resultados/eval_f10-04_veredictos.csv` (veredictos humanos heredados).
- `datasets/pyunml/manual_auditoria-f10-04.txt` (auditoría manual local del responsable).
- `fase10.md` §3 y §7 (filas y semillero).

## 11. Estado de implementación

Implementación (tercero, `d7bf0f0`, 2026-12-09): solo los dos archivos de la tabla §5, ambos
nuevos — `scripts/eval_p2_rubric.py` (439 líneas) y `tests/test_eval_p2_rubric.py` (223
líneas, 10 tests); nada del «No tocar»; tests existentes sin editar (los otros diffs de
`tests/` vienen del merge de main `8ace067`, no del implementador); PASO 2 no ejecutado
(correcto: D-1 abierta). Hallazgo formal de la revisión: el implementador no actualizó el
issue en sitio (cabecera quedó 🔲 y §11 vacío); se subsanó transcribiendo la corrida desde
las cachés + `--report-only`.

### 11.1 Corrida (regenerada en vivo desde la caché, sin LLM)

    PYTHONIOENCODING=utf-8 venv/Scripts/python.exe scripts/eval_p2_rubric.py \
        --report-only --model qwen3.5:latest --num-ctx 16384      (exit=0, segundos)

Firma en las tres cachés (`datasets/pyunml/eval_f10-05_*.json`): `ollama/qwen3.5:latest`,
`temperature=0.0`, `num_ctx=16384`, `think=False`, `seed=20261208`, lote=5, `max_retries=2`,
`p1=v4`, docs U27/US21/US24/US28, `prompt_sha` por brazo (dc142f09 / 7ddddf0a / 57ee81bd).
3 brazos × 44 lotes = 132 llamadas; lotes fallidos A=4 (U27#3, US24#2, US24#4, US28#3),
R3=R5=2 (US24#2, US24#4) → `excluidas_por_fallo=20` (fuera de la muestra juzgable).

    brazo  validas  invalidas  retries  candidata  requiere_aclar  no_apl  fallo  rf
    A          40          4        8        193                4       2     20  289
    R3         42          2        4        205                0       4     10  273
    R5         42          2        4        204                0       5     10  292
    discrepancies: r3_vs_a cat=4 rf=145 | r5_vs_a cat=5 rf=134 | r5_vs_r3 cat=1 rf=106

### 11.2 Métricas pre-registradas y verificación humana

Métrica §4.3 (semillas + heredados, congelada antes de la corrida):

    semillas: A=4/5, R3=4/5, R5=3/5 — NINGÚN brazo acierta los 5.
      - US21:HU-111 (esperada `requiere_aclaracion`): A acierta; R3 y R5 pasan a
        `candidata_funcional` y fabrican el RF «gestionar la disposición formal».
      - US24:HU-024 (esperada `no_aplicable`): A falla; R3 y R5 corrigen (GDPR = RNF).
      - US28:HU-008 (esperada `candidata_funcional`): A y R3 aciertan; R5 reclasifica a
        `no_aplicable` — el filtro Q4–Q5, que solo debía filtrar RF, cambió la categoría.
      - US21:HU-079 y US28:HU-027: categoría correcta en los tres brazos.
    heredados (9): 9/9 en A, R3 y R5 — sin degradación (el riesgo §8.1 no se materializó).
    fidelidad de semillas: US21:HU-079 → R3 redacta «debe ENVIAR» (la HU pide «solicitar»);
    R5 fiel. US28:HU-027 → R3 elimina el RF inventado; A y R5 lo emiten.

Auditoría humana del responsable (2026-12-09/10, muestra servida completa por tandas en
chat): 164 filas → 146 RF juzgados + 162 categorías (n=7 y n=125 fuera por lote fallido).
Veredictos transcritos con notas a `docs/calibracion_resultados/eval_f10-05_veredictos.csv`
(commiteable, sin texto de terceros; fuente local
`datasets/pyunml/manual_auditoria-f10-05.txt`), tabla calculada con código:

    RF respaldados/atómicos (146 juzgados):  A 109 (74,7 %) · R3 99 (67,8 %) · R5 111 (76,0 %)
    categorías correctas (162 juzgables):    A 158 · R3 160 · R5 159
    R3: 9 extracciones vacías (US21:HU-026..035, dos lotes enteros), las 9 juzgadas NO.
    cambios de categoría (los 5): correcciones reales n=12, n=95, n=127 (R3/R5 corrigen lo
    que A tenía mal); regresiones n=119 (R3 y R5 rompen) y n=149 (solo R5 rompe).
    controles limpios (8 juzgables): hallazgo n=48 (US21:HU-032, «boleto al estrellato» /
    Google): los TRES brazos clasifican mal — depende de un servicio externo.

Patrón dominante señalado por el responsable: la cláusula «para…» (beneficio) convertida en
RF adicional, o funcionalidad inventada que la HU no detalla — presente en los TRES brazos
(~20 de los 37 `rf_A=no` del brazo actual). El error dominante es de anclaje de extracción,
no de la discriminación RF/RNF/negocio que la rúbrica atacaba.

### 11.3 Decisión (responsable, 2026-12-10)

**D-1 = A** — «se queda el actual» con números: no hay evidencia para adoptar (R3 pierde en
RF, rompe HU-111, introduce «enviar» y deja 9 candidatas sin RF; R5 apenas supera en RF,
rompe dos semillas y falla la fidelidad de HU-027). «No se puede afirmar mucho; no hubo
mucho cambio porque el problema estaba en otro lado» (responsable). **D-2 = no aplica.**
Producción intacta (el commit `d7bf0f0` solo añade banco + tests).

### 11.4 Revisión y cierre (revisor, sesión nueva, 2026-12-10)

Verificado en vivo: suite 738 passed, 15 deselected (11,25 s) — verde (717 de F10-04 + 11
del merge de main + 10 del banco); `git show --stat d7bf0f0` = solo los dos archivos de §5;
`--report-only` regeneró el informe completo sin LLM (exit=0); hoja
`datasets/pyunml/eval_f10-05_muestra.tsv` byte-idéntica a la regenerada desde la caché
(auténtica, veredictos vacíos al generarse); sha256 del corpus cotejado contra la bitácora
(US24 coincide con `bitacora/p1.md`); CSV de veredictos escrito (164 filas, sin texto de
terceros). Hallazgos derivados al semillero (`fase10.md` §5): (a) anclaje del beneficio /
anti-invención como issue futuro — semillas = filas con `rf_A=no` de esta auditoría; (b)
historias que dependen de servicios externos (n=48).
