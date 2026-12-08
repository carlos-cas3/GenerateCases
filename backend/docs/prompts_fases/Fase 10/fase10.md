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
| Calidad de una etapa: heurística/regex→NLP, prompts, parámetros de extracción | Fase 10 (`issue_f10-XX`) |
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
| F10-02 | P1: calidad de colocación de campos (rol/objetivo/beneficio) — auditoría manual por muestreo (12 sospechosas + muestra al azar), tasa de error por campo, decisión sobre reglas de sanidad runtime no bloqueantes | [issue_f10-02_calidad_campos_p1.md](issue_f10-02_calidad_campos_p1.md) | media | 🟡 auditoría humana hecha y decisiones tomadas (2026-12-06): revisadas=43, errores_rol=0, errores_objetivo=6 (14,0 %), errores_beneficio=5 (11,6 %), todos corte temprano del marcador — tabla en §11.4 del issue. D-2 decidida: sí → F10-03. D-1 decidida: sí, UNA advertencia generalizada no bloqueante, disparador definido y validado por el banco de F10-03 (implementación viaja allí); el issue cierra cuando F10-03 la entregue. 2026-12-07: advertencia entregada en F10-03 (`P1_FIELD_SUSPECT`, D-4) — pendiente del ✅ del revisor junto con F10-03 | 2026-12-06 | — |
| F10-03 | P1: corte del marcador de beneficio (corte temprano) — banco de evaluación con reglas de corte candidatas vs actual; semilla = los 6 errores de la auditoría F10-02 §11.4, regresión = las 43 HU revisadas y la captura 189/189; incluye la advertencia generalizada (D-1 de F10-02) y la medición de «porque» (nivel 5, flag existente) | [issue_f10-03_corte_marcadores.md](issue_f10-03_corte_marcadores.md) | alta | 🟡 implementado (2026-12-07), pendiente de revisión: banco 219 HU / 43 revisadas; D-1 regla B+B2+C+E+D (arreglados 6/6, rotos 0/37, captura 219/219 intacta); D-2 v4 nueva, default `P1_RULES_VERSION=v4` (rollback `v3`); D-3 «porque» activo en v4; D-4 advertencia `P1_FIELD_SUSPECT` (cobertura < 20 %, precisión 1.00 / sensibilidad 0.50 sobre las 43); suite 708 passed — §11 del issue | 2026-12-06 | — |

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
Mapa de evidencias citables (afirmación → número → fuente → comando → commit), para redactar
la tesis sin rebuscar: [evidencias_fase10.md](evidencias_fase10.md) — se actualiza en la
misma pasada del ✅ de cada issue (creado en la revisión de F10-01/F10-02, 2026-12-06).
