# Issue F10-06 — P2: anclaje del beneficio y anti-invención en la extracción de RF (banco actual vs +reglas de anclaje)

Estado: 🔲 pendiente (redactado 2026-12-10 por el agente; propuesto por el responsable al
cerrar F10-05 — es el patrón dominante de su auditoría humana. El responsable lo ubicó en
esta fase como fila F10-06; programación por decidir).

## 0. Qué hay que hacer (resumen ejecutivo)

La auditoría humana de F10-05 (146 RF juzgados) cambió el blanco: el error dominante de P2
no es la clasificación RF/RNF/negocio — dos experimentos de cirugía de prompt clasificatoria
ya falsados con números (F10-04, F10-05) — sino el ANCLAJE DE LA EXTRACCIÓN: la cláusula
«para…» (beneficio) convertida en RF adicional, o funcionalidad inventada que la HU no
detalla. El patrón está en los TRES brazos del banco y en el prompt de producción (~20 de
los 37 `rf_A=no` de la auditoría).

Hipótesis nueva: reglas de anclaje DIRECTAS sobre el prompt base (no más preguntas de
clasificación) + 3 ejemplos few-shot SINTÉTICOS (sin texto del corpus, que es de terceros).
Mismo método de validación: banco de 3 brazos cumulativos sobre el corpus antes de tocar
producción. Las semillas ya existen con veredicto humano: las 37 filas con `rf_A=no` de
`eval_f10-05_veredictos.csv`.

**División de roles (igual que F10-04/F10-05):** el banco con LLM (132 llamadas) lo corre
EL IMPLEMENTADOR en su sesión y actualiza este issue EN SITIO al terminar; el agente NO
corre el banco — redacta, transcribe veredictos, calcula tablas con código y, en la
revisión, solo regenera offline con `--report-only`.

## 1. Contexto (con `archivo:línea`)

- Prompt actual de P2: `ai_service/pipeline/prompts/texts/p2_requirements.md` (161 líneas),
  cargado por `ai_service/pipeline/prompts/p2.py:22` (`resolve_p2_prompt(version)`,
  `p2.py:25`); setting `p2_prompt_version` ya existe (`config.py:74`).
- Evidencia — auditoría humana de F10-05
  (`docs/calibracion_resultados/eval_f10-05_veredictos.csv`; tabla en §11.2 de ese issue):
  del brazo actual (A = producción), 37 RF juzgados NO. Descomposición según las notas del
  responsable:
  - patrón beneficio/invención (~20): n=1,3,4,5,18,19,20,23,28,36,49,55,97,136,137,138,
    156,160,161,162 — «para…» convertido en RF o funcionalidad no pedida;
  - atomicidad/fragmentación (~9): n=6,30,32,101,112,113,116,163,164;
  - omisión/precisión (~7): n=24,47,104,123,128,153,154.
- Antecedentes falsados con números: F10-04 (advertencias de P1 en el lote → D-1 = A) y
  F10-05 (rúbrica de preguntas → D-1 = A). Ninguno atacó la extracción directamente: la
  rúbrica clasificaba; estas reglas anclan.
- Hallazgo n=48 de la misma auditoría (US21:HU-032, «boleto al estrellato»): HU cuyo
  resultado depende de un servicio externo — los tres brazos la clasifican
  `candidata_funcional`; entra aquí como criterio (regla 4).
- Texto candidato (propuesta del responsable al cerrar F10-05, 2026-12-10; redacción final
  = D-2). Cuatro reglas + tres ejemplos sintéticos:

      Reglas de anclaje para extraer RF:
      1. La cláusula que empieza con «para», «para poder», «de modo que», «sin tener que»
         es el BENEFICIO del usuario: no la conviertas en requisito funcional ni la uses
         para agregar funcionalidad.
      2. Cada RF debe estar respaldado por una acción o capacidad que la HU pide
         EXPLÍCITAMENTE al sistema; si la HU no lo pide, no lo emitas.
      3. La fragmentación sigue a la HU: una acción declarada con variantes → un RF; dos
         acciones declaradas → dos RF.
      4. Si el resultado que pide la HU depende de un factor externo al sistema (p. ej. el
         ranking de un buscador externo), no emitas RF sobre ese resultado.

      + 3 ejemplos few-shot SINTÉTICOS (texto propio, no del corpus), uno por patrón de la
      auditoría: (i) beneficio que es acción del propio usuario; (ii) beneficio que es
      cosa de un tercero o servicio externo; (iii) beneficio que parece criterio de calidad.

## 2. Objetivos medibles

1. Sobre las 37 semillas (filas `rf_A=no` con veredicto humano de F10-05): el brazo con
   reglas corrige la mayoría de las ~20 del patrón beneficio (propuesta de meta: ≥ la
   mitad) SIN crear candidatas con 0 RF (lección F10-05: «SOLO esas acciones» dejó 9
   extracciones vacías juzgadas NO).
2. Regresión: los 9 heredados y las 5 semillas de categoría de F10-04/F10-05 no se
   degradan; las 109 RF aprobadas (`rf_A=si`) no empeoran (verificación por muestra).
3. Costo marginal: ~100–150 tokens extra de entrada por lote; misma cantidad de llamadas
   (3 brazos × 44 lotes = 132).

## 3. Alcance

### Dentro
- Banco de 3 brazos cumulativos (A actual / B A+reglas / C B+few-shot sintético) sobre el
  corpus de calibración (219 HU, `datasets/pyunml/`, local, gitignored).
- PASO 2 solo si D-1 adopta: versionado del texto y selector por `p2_prompt_version`.

### Fuera
- Rúbrica de preguntas clasificatorias (cascada Q1–Q3/filtro Q4–Q5): falsada en F10-05 —
  no se reintroduce.
- P1 completo; etapa de clusters; almacenamiento; frontend; `_build_request`/lote de P2
  (las reglas son solo texto del prompt: el lote NO cambia).

## 4. Diseño

### 4.1 Banco (PASO 1)
`scripts/eval_p2_anchor.py` (puede importar los helpers de `scripts/eval_p2_flags.py` /
`scripts/eval_p2_rubric.py`):
- Brazos CUMULATIVOS: A = `resolve_p2_prompt` actual; B = A + reglas de anclaje;
  C = B + few-shot sintético. Una sola corrida atribuye: B−A mide las reglas y C−B mide
  los ejemplos.
- Ollama local, `temperature=0`, modelo y `num_ctx` registrados, semilla en `options.seed`,
  lote = `p2_max_stories_per_call` (5), reintentos y caché reanudable por lote (firma de
  comparabilidad — mismo esquema de F10-05).
- 3 brazos × 44 lotes = 132 llamadas.
- Volcados por HU y brazo + hoja local en `datasets/pyunml/`; CSV commiteable SIN texto en
  `docs/calibracion_resultados/eval_f10-06_veredictos.csv`; la escritura crea siempre su
  carpeta; `--report-only` regenera el informe completo sin LLM.

### 4.2 Muestra de verificación (PASO 1b)
(a) las 37 semillas con veredicto humano YA dado en F10-05 (filas `rf_A=no` del CSV) — no
    se re-juzga lo que no cambie;
(b) TODAS las HU donde B/C cambien clasificación o RF respecto de A (excluidos artefactos
    de lotes fallidos — lección F10-04);
(c) control aleatorio de limpias con semilla nueva; los 9 controles heredados de F10-04
    entran SIEMPRE como regresión.

### 4.3 Criterios por escrito ANTES de mirar
(1) ¿La clasificación es correcta? (2) ¿Los RF están respaldados por el texto y son
atómicos? (3) En las semillas: ¿B/C corrige el fallo de A sin romper sus RF aprobados?
(4) En los heredados: ¿se mantiene el veredicto correcto? Métrica que decide D-1
(propuesta, el responsable la ajusta al madurar): corrige ≥ la mitad de las ~20 del patrón
beneficio SIN degradar los 9 heredados ni las 5 semillas de categoría, y sin candidatas
con 0 RF.

### 4.4 Adopción (PASO 2, solo tras D-1)
Si D-1 = B o C: mover el texto actual a `prompts/texts/p2_requirements_v1.md` (referencia),
el adoptado a `p2_requirements_v2.md`, selector por `p2_prompt_version` (default `v2`,
rollback `P2_PROMPT_VERSION=v1` — campo ya existe, `config.py:74`). Mismo patrón de
F10-05 §4.4. Si D-1 = A: no se toca producción y se registra el no.

### 4.5 Reglas de datos
El corpus es de terceros: solo vive en `datasets/pyunml/` (gitignored). Los ejemplos
few-shot son SINTÉTICOS (texto propio) para que el prompt adoptado sea commiteable sin
texto de terceros. Volcados, cachés y hoja con texto NUNCA se commitean; del banco al repo
solo sale el CSV sin texto.

## 5. Archivos que cambian

| Archivo | Cambio |
|---|---|
| `scripts/eval_p2_anchor.py`, `tests/test_eval_p2_anchor.py` | Crear (banco + tests con fake y fixture sintético). |
| `docs/calibracion_resultados/eval_f10-06_veredictos.csv` | Crear (sin texto de terceros) con los veredictos transcritos. |
| `prompts/texts/p2_requirements_v1.md`/`_v2.md`, `ai_service/pipeline/prompts/p2.py`, `ai_service/config.py`, `.env.example` | Solo PASO 2 (§4.4): versionado y selector. |

No tocar: P1 completo, `ai_service/pipeline/stages/p2_requirements.py` (el lote no
cambia), repository/persistencia, frontend, tests existentes (solo añadir).

## 6. Pruebas

- `venv/Scripts/python.exe -m pytest -q` verde; tests existentes sin editar (solo añadidos).
- Banco offline con `FakeLlmClient` + fixture sintético commiteable; la corrida real no va
  a CI.

## 7. Decisiones

| # | Decisión | Estado |
|---|---|---|
| D-1 | Paquete a adoptar (A actual / B reglas de anclaje / C reglas + few-shot sintético) | **Abierta** — la decide el responsable con la tabla §11 y los veredictos humanos; «se queda el actual» con números es cierre válido. |
| D-2 | Redacción final de las 4 reglas y los 3 ejemplos sintéticos (texto candidato en §1) | **Abierta** — la madura el responsable; propuesta surgida de su auditoría de F10-05. |

## 8. Riesgos

1. **Regla demasiado estricta → extracciones vacías**: ya visto en F10-05 («SOLO esas
   acciones» dejó 9 candidatas con 0 RF). Lo mide el objetivo 1 y la regresión.
2. **El few-shot sesga hacia los patrones de los ejemplos**: por eso solo 3, sintéticos, y
   con control aleatorio de limpias (c).
3. **Costo de verificación humana de los cambios nuevos**: acotado por la muestra; las 37
   semillas ya tienen veredicto de F10-05 y no se re-juzgan si no cambian.
4. **Lotes fallidos**: registrar `validas/invalidas` y excluir los fallos de la muestra
   juzgable (lección F10-04).

## 9. Criterios de cierre

- [ ] Banco corrido (3 brazos × 4 docs, por el implementador): tabla pegada en «Estado de
      implementación» con la línea de config literal (modelo/num_ctx/semilla).
- [ ] Muestra humana fijada con semilla ANTES de mirar; verificación del responsable en
      chat (hoja local + CSV commiteado sin texto) y tabla calculada con código.
- [ ] D-1 y D-2 decididas por el responsable con la tabla en mano.
- [ ] Si D-1 = B/C: implementado con versionado/rollback (§4.4), tests añadidos, suite
      verde, tests existentes sin editar. Si D-1 = A: no se toca producción y queda
      registrado.
- [ ] Filas de `fase10.md` §3/§7 y `evidencias_fase10.md` actualizadas por el revisor con
      el resultado en mano.

## 10. Referencias

- `issue_f10-05_criterios_rf_rnf_negocio.md` (§11.2 auditoría + §11.3 decisión D-1 = A).
- `docs/calibracion_resultados/eval_f10-05_veredictos.csv` (las 37 semillas con veredicto
  humano; regresión = filas `rf_A=si` + heredados de F10-04).
- `issue_f10-04_consumo_advertencias_p2.md` (patrón de banco, lecciones de lotes fallidos).
- `fase10.md` §3 y §5 (filas y semillero).

## 11. Estado de implementación

(Vacío — lo rellena quien implementa: versión del código, comandos de ejecución y tabla pegada.)
