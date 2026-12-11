# Fase 10 — Refinamiento del pipeline (calidad de etapas)

> **Estado:** 🟡 abierta (2026-12-05). Igual que la Fase 9: este archivo es el **índice** de la
> fase; cada mejora de calidad de una etapa vive en su propio `issue_f10-XX_<slug>.md` con la
> plantilla de 12 secciones de `../Fase 9/fase9.md` §5, y se registra como fila en §3.
> **Nada de código sin issue ni fila** (hereda D-F9-1).
> **Fase anterior:** Fase 9 — operación y observabilidad (`../Fase 9/fase9.md`), que sigue
> abierta **en paralelo**: es la dueña de logs, trazabilidad, arranque y diagnóstico.
> **Ámbito:** las etapas ya construidas (P1–P7) del backend; el SPA solo si un issue lo exige.

---

## 1. Objetivo de la fase

Pulir etapas que funcionan pero cuyo techo de calidad está en el mecanismo con que se
construyeron (p. ej. la extracción regex de P1). Aquí vive el *cómo se extrae o genera*, no la
operación: arranque, logs y trazabilidad se siguen resolviendo con issues de la Fase 9.

## 2. Mapa de rutas: dónde vive cada cambio

Regla de despacho para no rediscutirlo cada vez:

| Tipo de cambio | Dónde va |
|---|---|
| Logs, trazabilidad, diagnóstico, arranque, observabilidad | Fase 9 (`issue_f9-XX`) |
| Calidad de una etapa P1/P2: heurística/regex→NLP, prompts, parámetros de extracción | Fase 10 (`issue_f10-XX`) — su fila F10-06 sigue viva |
| Calidad de P3/P4 (modelo de embeddings, parámetros de HDBSCAN) | Fase 11 (`issue_f11-XX`) — abierta 2026-12-10 ([../Fase 11/fase11.md](../Fase%2011/fase11.md)) |
| Contratos del pipeline, RPC, `schema.sql` | No se reabre la fase 1–8 que los introdujo: el issue de la fase activa (9/10) lo declara explícitamente, coordina y cita la fase de origen hacia atrás |
| Bug de una fase cerrada | Issue de la fase activa según su tipo (operación → F9; calidad → F10), referenciando el origen |

- Las fases 1–8 son históricas y **cerradas**: no se editan sus planes ni sus decisiones; se
  citan (`archivo:línea`, `D-F4-x`) y el trabajo nuevo se registra en la fase activa.
- Un issue de F10 puede **tocar código de la F9** (p. ej. `core/startup_checks.py` si un modelo
  nuevo debe verificarse en el arranque): se declara en su tabla de archivos y en su fila — el
  mismo trato que D-F9-3 pedía a la inversa.

## 3. Registro de issues (tabla índice — fuente de verdad de la fase)

| ID | Problema | Issue | Prioridad | Estado | Creada | Cerrada |
|---|---|---|---|---|---|---|
| F10-01 | P1: lectura y recogida de HUs simples del corpus real — banco de evaluación, regex v2/v3 vs léxico ampliado vs NLP, umbrales pre-acordados (D-2); variante enriquecida fuera del experimento (D-F10-5) | [issue_f10-01_lectura_hu_simples.md](issue_f10-01_lectura_hu_simples.md) | alta | ✅ cerrado (2026-12-06): A adoptado (D-2), held-out US28 v3 30/30 vs v2 12/30, `P1_RULES_VERSION` default `v3` (D-3; rollback `v2`), suite verde — banco/sha256/held-out/suite re-verificados en vivo (revisión y cierre §11.6 del issue) | 2026-12-05 | 2026-12-06 |
| F10-02 | P1: calidad de colocación de campos (rol/objetivo/beneficio) — auditoría manual por muestreo (12 sospechosas + muestra al azar), tasa de error por campo, decisión sobre reglas de sanidad runtime no bloqueantes | [issue_f10-02_calidad_campos_p1.md](issue_f10-02_calidad_campos_p1.md) | media | ✅ cerrado (2026-12-08, junto con F10-03): auditoría humana (2026-12-06) — revisadas=43, errores_rol=0, errores_objetivo=6 (14,0 %), errores_beneficio=5 (11,6 %), todos corte temprano del marcador — tabla en §11.4 del issue. D-2: sí → F10-03. D-1: sí, UNA advertencia generalizada no bloqueante — entregada y verificada en F10-03 (`P1_FIELD_SUSPECT`, D-4, revisión en vivo §11.5 de ese issue: precisión 1.00 / sensibilidad 0.50 sobre las 43, dispara 2/219 con v4) | 2026-12-06 | 2026-12-08 |
| F10-03 | P1: corte del marcador de beneficio (corte temprano) — banco de evaluación con reglas de corte candidatas vs actual; semilla = los 6 errores de la auditoría F10-02 §11.4, regresión = las 43 HU revisadas y la captura 189/189; incluye la advertencia generalizada (D-1 de F10-02) y la medición de «porque» (nivel 5, flag existente) | [issue_f10-03_corte_marcadores.md](issue_f10-03_corte_marcadores.md) | alta | ✅ cerrado (implementado 2026-12-07; revisión y cierre 2026-12-08, §11.5 del issue): banco re-corrido en vivo con los veredictos humanos — idéntico fila por fila (D-1 regla B+B2+C+E+D: arreglados 6/6, rotos 0/37, captura 219/219 intacta, held-out US28 sin cambios); D-2 v4 nueva, default `P1_RULES_VERSION=v4` (rollback `v3`); D-3 «porque» activo en v4; D-4 advertencia `P1_FIELD_SUSPECT` (cobertura < 20 %, precisión 1.00 / sensibilidad 0.50 sobre las 43; con v4 dispara 2/219); suite 708 passed re-verificada; frase falsa de §11.1 corregida en la revisión | 2026-12-06 | 2026-12-08 |
| F10-04 | P2: ¿debe el LLM consumir las advertencias de P1? — banco de 3 brazos (A actual / B semántica de campos / C +`issues` en el lote) sobre el corpus con Ollama local, `temperature=0`; verificación humana del responsable con muestra prefijada; resuelve la frase marcada en F10-02 §4.3 | [issue_f10-04_consumo_advertencias_p2.md](issue_f10-04_consumo_advertencias_p2.md) | media-alta | ✅ cerrado (2026-12-08, revisión §11.4 del issue): banco 3 brazos × 219 HU (44 lotes/brazo, invalidas A=8 B=2 C=2; modelo registrado `qwen3.5:latest`, seed 20261208); muestra 51 → 14 juzgables, veredictos humanos transcritos (hoja local + CSV commiteable sin texto); **D-1 = A con números**: mejora_marcadas B=0 C=0 — el único cambio real (US21:HU-111) lo rechazó el humano y B/C fabrican la duda de US28:HU-008 (el «mejora» bruto era artefacto de los lotes fallidos de A); D-2 no aplica; D-3 aplicada (frase de F10-02 §4.3 corregida); suite 717 passed re-verificada; hallazgo derivado → F10-05 | 2026-12-08 | 2026-12-08 |
| F10-05 | P2: rúbrica RF/RNF/negocio en el prompt — banco actual vs +preguntas clave; semilla = los 5 casos con veredicto humano de F10-04, regresión = los 9 controles heredados | [issue_f10-05_criterios_rf_rnf_negocio.md](issue_f10-05_criterios_rf_rnf_negocio.md) | media | ✅ cerrado (2026-12-10, revisión §11 del issue): banco 3 brazos × 44 lotes (132 llamadas; firma `qwen3.5:latest`, seed 20261208; lotes fallidos A=4 R3/R5=2 → 20 HU excluidas); verificación humana del responsable sobre la muestra completa (164 filas → 146 RF juzgados + 162 categorías; hoja local + CSV commiteable sin texto); **D-1 = A con números**: ningún brazo acierta los 5 semilla (A=4/5 R3=4/5 R5=3/5; heredados 9/9), RF juzgados A 74,7 % / R3 67,8 % / R5 76,0 %, fidelidad de semillas 1/2 en R3 y R5 — y la auditoría ubica el error dominante en el **anclaje de la extracción** (beneficio convertido en RF / funcionalidad inventada) en los TRES brazos, no en la discriminación que la rúbrica atacaba; D-2 no aplica; suite 738 passed re-verificada; hallazgos derivados → semillero §5 (anclaje del beneficio; servicios externos n=48) | 2026-12-08 | 2026-12-10 |
| F10-06 | P2: anclaje del beneficio y anti-invención en la extracción de RF — banco actual vs +reglas de anclaje vs +few-shot sintético; semillas = las 37 filas con `rf_A=no` de la auditoría humana de F10-05, regresión = las 109 aprobadas + los 9 heredados + las 5 semillas de categoría | [issue_f10-06_anclaje_beneficio_p2.md](issue_f10-06_anclaje_beneficio_p2.md) | media-alta | 🔲 redactado (2026-12-10; programación por decidir) | 2026-12-10 | — |

## 4. Decisiones de la fase

- **D-F10-1 — Contratos estables salvo declaración.** Refinar el *mecanismo* interno de una
  etapa sin cambiar su contrato de salida (`contracts/`) es el caso normal de esta fase. Si un
  issue toca contratos, RPC o `schema.sql`, lo declara y coordina con la fase de origen.
- **D-F10-2 — Evaluar antes de sustituir.** Un cambio de mecanismo (regex→NLP) entra primero
  como issue de **evaluación comparativa** sobre corpus real (`datasets/`), con métricas (HU
  capturadas sobre el total, HU parseadas correctamente) y una generación de control para ver
  el efecto aguas abajo. Solo si gana al mecanismo actual se abre el issue de implementación.
- **D-F10-3 — El arranque paga el diseño.** Toda biblioteca o modelo nuevo que cargue en el
  arranque queda como componente en el reporte de F9-01 (`startup_checks.py`): el costo de
  arranque en frío de Render y el tamaño de la imagen son parte del diseño, no un detalle.
- **D-F10-4 — Estrategia con rollback.** Si un refinamiento sustituye un mecanismo, se
  parametriza (p. ej. `P1_EXTRACTOR=regex|nlp`) para poder volver sin revertir commits.
- **D-F10-5 — HU enriquecida fuera del experimento (2026-12-05, con F10-01).** Los datasets
  reales (PyUNML: 189 HUs en 3 docs) solo contienen HUs simples; la variante enriquecida
  prevista en Fase 3 (D-21: secciones `###` como evidencia para P2) no se ejercita y su
  maquinaria queda sin uso. Se declara fuera del experimento final; el soporte
  (`content_sections`, rama «RF enriquecido» del prompt de P2) se conserva intacto y
  reversible — no se elimina nada.

## 5. Semillero (pendientes sin issue; promocionan a §3 cuando maduren)

- ~~**P1: extracción regex → NLP**~~ — **promocionada a F10-01** (2026-12-05):
  `issue_f10-01_lectura_hu_simples.md`. La maduró un hallazgo del corpus: los datasets reales
  solo traen HUs simples y la regex actual ya pierde alguna (2/115 en US21 por «deseo»);
  además la variante enriquecida prevista en Fase 3 quedó inutilizada (D-F10-5). El detalle,
  candidatos y umbrales viven en el issue.
- **`convert.py` desalineado con su docstring/README** (hallazgo de F10-01, §11.4.6):
  `RAW`/`OUT` fijos en el código (hoy `US27 → calibration_doc_U27.txt`) mientras
  `datasets/README.md` y el docstring siguen describiendo la conversión de US24. Pendiente
  menor: parámetros por CLI o sincronizar la documentación; quien edite `RAW`/`OUT` para el
  held-out de US28 (F10-01 §11.5) debe dejarlos consistentes al terminar.
  *(2026-12-06, held-out de F10-01: `RAW`/`OUT` quedan en US28 y el docstring de `convert.py`
  ya lo describe; `datasets/README.md` sigue hablando de US24/`calibration_doc.txt` — sin tocar.)*
- **US21 trae una HU duplicada** (hallazgo de la revisión de F10-01, 2026-12-06): las
  Historias 107 y 115 son idénticas; censo real 188 HUs únicas (detalle y cita literal en
  `docs/calibracion_resultados/bitacora/p1.md`). Sin acción sobre el parser (ambas copias se
  leen correctamente); importa para cualquier conteo o muestreo del corpus.
- **Guía de calidad de entrada para el usuario (idea del responsable, 2026-12-06):** decirle
  ANTES de subir qué forma del documento da mejores resultados (una HU por encabezado `## `,
  frase canónica «Como …, quiero …, para …», marcador de beneficio explícito, evitar «para»
  internos dentro del objetivo). Una mejor entrada se propaga a todo el pipeline aguas abajo y
  hace el sistema transparente con el usuario (pista en la vista de subida del SPA y/o sección
  de docs). No sustituye a F10-03 (el corpus de la tesis es de terceros y no cambia);
  complementa para documentos subidos por usuarios reales. Madura aquí; promociona a issue
  cuando se defina su forma (vista de subida, docs, o ambos).
- ~~**El prompt de P2 no consume `issues` (hallazgo de la revisión de F10-03, 2026-12-08)**~~ —
  **promocionada a F10-04** (2026-12-08): `issue_f10-04_consumo_advertencias_p2.md`. La maduró el
  responsable con la revisión de F10-03: el lote que va al LLM (`p2_requirements.py`,
  `_build_request`) no incluye los códigos, el prompt no explica los campos de P1 (ni qué
  significa `benefit=null`) y el SPA no muestra nada por HU; se evaluará con banco de 3 brazos
  en Ollama local si P2 debe consumir las advertencias. La frase de F10-02 §4.3 («P2 y el
  frontend ya saben leer issues») sigue marcada pendiente y la cierra F10-04 (su D-3).
- ~~**Frontera RF/RNF/regla de negocio en el prompt de P2 (hallazgo de la verificación humana de
  F10-04, 2026-12-08)**~~ — **promocionada a F10-05** (2026-12-08):
  `issue_f10-05_criterios_rf_rnf_negocio.md`. La maduró el responsable al verificar la muestra:
  las 3 discrepancias reales del banco eran de esa frontera (plan del negocio en US21:HU-111,
  GDPR como RNF en US24:HU-024, escalabilidad vs RF en US28:HU-008) y no del canal de
  advertencias — más 2 fallos de fidelidad del RF al texto (US21:HU-079 «enviar»→«solicitar»,
  US28:HU-027 RF no explícito). Rúbrica de preguntas clave en el prompt, validada con banco
  propio: los veredictos de F10-04 son semilla (5 casos) y regresión (9 controles).
- ~~**Anclaje del beneficio / anti-invención en la extracción de P2 (hallazgo de la auditoría
  humana de F10-05, 2026-12-10)**~~ — **promocionada a F10-06** (2026-12-10):
  `issue_f10-06_anclaje_beneficio_p2.md`. La maduró el responsable al cerrar F10-05: ~20 de
  los 37 `rf_A=no` de su auditoría son beneficio convertido en RF o funcionalidad
  inventada, en los TRES brazos incluido el actual; semillas ya etiquetadas (las 37 filas
  `rf_A=no` del CSV de F10-05); banco A / B reglas / C +few-shot sintético.
- ~~**Historias que dependen de servicios externos (hallazgo n=48 de la auditoría de
  F10-05)**~~ — **absorbida por F10-06** (2026-12-10): el criterio de dependencia externa
  es la regla 4 del texto candidato (D-2) de `issue_f10-06_anclaje_beneficio_p2.md`.

## 6. Criterios de cierre de la fase

- [ ] Toda fila de §3 en ✅ o re-planificada con motivo en la fila.
- [ ] Semillero §5 vacío o cada ítem con destino explícito.
- [ ] `cierre_documental_fase10.md` con lo implementado, hallazgos y qué quedó abierto.
- [ ] Suite rápida y capas gated como las dejó la fase anterior, salvo lo añadido por issues
      cerrados de esta fase.

## 7. Estado de implementación

Sin movimientos globales (2026-12-05). 2026-12-06, revisión de F10-01: banco verificado en
vivo (captura v3 189/189, sha256 de procedencia y suite cuadran), D-2/D-3 decididos por el
responsable (adoptar A, default `v3` tras el held-out US28 de F10-01 §11.5) y se creó F10-02
(calidad de colocación de campos). F10-01 cerrado ✅ (2026-12-06): la revisión en sesión nueva
re-ejecutó banco, sha256, held-out y suite en vivo (§11.6 del issue). La auditoría humana de
F10-02 quedó registrada (§11.4 del issue, veredictos en la hoja local) y sus D-1/D-2 se
decidieron el mismo día: D-2 sí abre F10-03 (corte del marcador) y D-1 sí-generalizada se
ejecuta allí; F10-02 cierra cuando F10-03 entregue la advertencia. Cada issue cerrado
actualiza su fila en §3 y, si cambia el panorama global, esta sección.
2026-12-07, F10-03 implementado (🟡): banco del corte `scripts/eval_p1_cut.py`, P1 v4 como
default (`P1_RULES_VERSION=v4`, rollback `v3`) y la advertencia generalizada de F10-02 entregada
(`P1_FIELD_SUSPECT`); F10-02 y F10-03 esperan la revisión en sesión nueva.
2026-12-08, revisión y cierre de F10-03 y F10-02 (sesión nueva del responsable): banco, suite,
captura, fixture y sha256 re-ejecutados en vivo y cuadrando con lo declarado (708 passed;
arreglados 6/6 y rotos 0/37; 219/219; held-out US28 sin cambios); diff de `d66a5aa` dentro de la
tabla §5; frase falsa de §11.1 corregida con el número real. Las tres filas de §3 están en ✅;
para cerrar la fase falta decidir el destino del semillero (guía de calidad de entrada) y
redactar `cierre_documental_fase10.md`.
2026-12-08 (tarde, sesión de cierre de F10-04): implementado por tercero (`0e510dd`, script +
tests sin actualizar el issue en sitio); el responsable trajo las cachés de la corrida
(`datasets/pyunml/eval_f10-04_*.json`, 3 brazos × 44 lotes, modelo registrado
`qwen3.5:latest`) y la revisión regeneró el informe en vivo con `--report-only` (camino
arreglado en la misma sesión: mkdir de escrituras, firma de caché orden-insensible,
`carpeta=` en config; suite 717 passed). Verificación humana del responsable sobre 14
juzgables de la muestra de 51 (veredictos transcritos: hoja local + CSV commiteable
`eval_f10-04_veredictos.csv`); **D-1 = A** («se queda el actual» con números), D-2 no aplica,
D-3 aplicada (frase de F10-02 §4.3 corregida). F10-04 cerrado ✅; las cuatro filas de §3 en ✅
y F10-05 redactada (🔲, programación por decidir). Para cerrar la fase falta: destino de los
ítems del semillero (guía de calidad de entrada; F10-05 si sigue aquí) y
`cierre_documental_fase10.md`.
2026-12-10, revisión y cierre de F10-05 (sesión nueva del responsable): banco de tercero
(`d7bf0f0`, sin actualizar el issue en sitio — subsanado en la transcripción de §11)
verificado en vivo: informe regenerado con `--report-only` desde las cachés (3 brazos × 44
lotes, firma `qwen3.5:latest`, seed 20261208), hoja auténtica (byte-idéntica a la
regenerada), sha256 del corpus cotejado, suite 738 passed. Verificación humana COMPLETA de
la muestra por tandas (164 filas → 146 RF juzgados + 162 categorías; veredictos en hoja
local + `eval_f10-05_veredictos.csv`, commiteable sin texto). **D-1 = A con números**:
ningún brazo acierta los 5 semilla y la auditoría ubica el error dominante en el anclaje de
la extracción (beneficio→RF, invención) en los tres brazos, incluido el actual; D-2 no
aplica. F10-05 cerrado ✅ — las cinco filas de §3 en ✅. Al semillero: anclaje del beneficio
(issue futuro con semillas ya etiquetadas) y n=48 (servicios externos). Para cerrar la fase
falta: destino del resto del semillero (guía de calidad de entrada; issue del anclaje) y
`cierre_documental_fase10.md`.
2026-12-10 (mismo día): F10-06 redactada (🔲) y anclada a esta fase por decisión del
responsable — la fase 10 queda 🟡 con este único pendiente de §3 mientras avanza con lo
siguiente (la fase de embeddings/P3-P4 se abre aparte; abierta el mismo día como
[../Fase 11/fase11.md](../Fase%2011/fase11.md) — issues F11-01/F11-02 redactados 🔲).
Semillero al día: solo queda con
destino pendiente la «guía de calidad de entrada». Para cerrar la fase 10 falta:
correr/revisar F10-06, ese destino y `cierre_documental_fase10.md`.
Mapa de evidencias citables (afirmación → número → fuente → comando → commit), para redactar
la tesis sin rebuscar: [evidencias_fase10.md](evidencias_fase10.md) — se actualiza en la
misma pasada del ✅ de cada issue (creado en la revisión de F10-01/F10-02, 2026-12-06).
