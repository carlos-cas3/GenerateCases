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
| F10-01 | P1: lectura y recogida de HUs simples del corpus real — banco de evaluación, regex v2/v3 vs léxico ampliado vs NLP, umbrales pre-acordados (D-2); variante enriquecida fuera del experimento (D-F10-5) | [issue_f10-01_lectura_hu_simples.md](issue_f10-01_lectura_hu_simples.md) | alta | 🟡 implementado, pendiente de revisión y de D-2 (responsable) — banco + candidato A como refinamiento de v3 opt-in: captura US21 113→115; default sigue v2 | 2026-12-05 | — |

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

## 6. Criterios de cierre de la fase

- [ ] Toda fila de §3 en ✅ o re-planificada con motivo en la fila.
- [ ] Semillero §5 vacío o cada ítem con destino explícito.
- [ ] `cierre_documental_fase10.md` con lo implementado, hallazgos y qué quedó abierto.
- [ ] Suite rápida y capas gated como las dejó la fase anterior, salvo lo añadido por issues
      cerrados de esta fase.

## 7. Estado de implementación

Sin movimientos (2026-12-05). Cada issue cerrado actualiza su fila en §3 y, si cambia el
panorama global, esta sección.
