# Fase 10 — Mapa de evidencias (afirmación → número → fuente → reproducción)

> **Para qué:** cada mejora de esta fase que justifique algo en la tesis deja aquí una fila:
> la afirmación citable, el número que la respalda, dónde vive la evidencia y el comando que
> la reproduce. Al redactar los capítulos se parte de la fila; el issue correspondiente sigue
> siendo la fuente de verdad y este archivo es el índice de acceso rápido.
> **Convención:** se actualiza en la misma pasada del ✅ de cada issue (junto con la fila de
> `fase10.md` §3); `cierre_documental_fase10.md` la agrega al cerrar la fase.
> **Entorno:** `py` = venv del backend (`venv/Scripts/python.exe`); en consolas Windows usar
> `PYTHONIOENCODING=utf-8`. Los `.txt` del corpus son locales (datos de terceros, `.gitignore`):
> las filas sobre el corpus se reproducen donde exista `datasets/pyunml/`; en CI los cubre el
> fixture commiteado `tests/fixtures/p1_variantes.txt`.

## Regla del método (protocolo de justificación de mejoras)

Cómo se justifica un refinamiento en este proyecto — F10-01 es el ejemplo canónico:

1. Banco de evaluación **offline** (script puro, corpus real, sin servidor ni LLM).
2. Candidatos comparados **contra el mecanismo actual**, no contra cero.
3. La adopción la decide el responsable **con la tabla en mano** (decisión D-x con números).
4. Validación **held-out** (documento fuera de muestra) antes de mover un default.
5. Default nuevo **parametrizado** + rollback por variable de entorno (sin revertir commits).
6. Regresión completa verde y procedencia de datos (sha256) en la bitácora.

## F10-01 — lectura de HUs simples (regex v2 → léxico v3, candidato A)

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
| 1 | El parser v2 (default original) perdía HUs simples reales por variante de verbo | US21 113/115 («deseo», 2 fragmentos); US28 12/30 («queremos», doc descartado para calibración) | `issue_f10-01_lectura_hu_simples.md` §11.2; `datasets/README.md:21` | `py scripts/eval_p1_capture.py datasets/pyunml/calibration_doc_US21.txt datasets/pyunml/calibration_doc_US24.txt datasets/pyunml/calibration_doc_U27.txt` | `2bee1d0` |
| 2 | Candidato A (v3: clase cerrada de verbos de deseo/necesidad en 1.ª persona) captura el 100 % del corpus de calibración | 189/189 (115+40+34); beneficio 130 vs 104 de v2; v1/v2 sin cambios | ídem, tabla §11.2 | ídem | `2bee1d0` |
| 3 | Validación held-out (US28, fuera de muestra por construcción) | v3 30/30 (100 %) vs v2 12/30 (40 %); beneficio 30/30 vs 11 | issue §11.5; sha256 raw/doc en `docs/calibracion_resultados/bitacora/p1.md` | `py datasets/pyunml/convert.py` → `py scripts/eval_p1_capture.py datasets/pyunml/calibration_doc_US28.txt --versions v2 v3` | evidencia `e2793b2`; `convert.py` fijo a US28 en `401b67f` |
| 4 | Decisión D-2/D-3: adoptar A y mover el default | default `P1_RULES_VERSION=v3` con rollback `=v2` | issue §7 (D-2, D-3); `ai_service/config.py:67`; `.env.example` | `grep -n P1_RULES_VERSION ai_service/config.py .env.example` | `401b67f` |
| 5 | Regresión verde tras la adopción (incluye auditoría de campos de F10-02) | suite 675 passed, 15 deselected | `issue_f10-02_calidad_campos_p1.md` §11.3 | `python -m pytest -q` | `401b67f` |
| 6 | Procedencia del corpus (4 docs, reproducibles byte a byte desde su raw) | sha256 raw+doc por doc; censo 188 HUs únicas (US21 Historia 107 = 115) | `docs/calibracion_resultados/bitacora/p1.md` | `sha256sum datasets/pyunml/calibration_doc_*.txt` | `2bee1d0` / `e2793b2` |

## F10-02 — calidad de colocación de campos (rol / objetivo / beneficio)

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
| 1 | Sonda de heurísticas sobre 189 HUs: techo de error de colocación | 12/189 (6,3 %) con flags; mayoría falsas positivas a la vista | issue_f10-02 §1.2 | `py scripts/eval_p1_fields.py` | `401b67f` |
| 2 | Muestra de auditoría fijada ANTES de revisar (4 docs, held-out incluido) | 13 sospechosas + 30 limpias = 43 de 219; seed 20261206 | issue §11.2; hoja local `datasets/pyunml/auditoria_f10-02_muestra.tsv` | `py scripts/eval_p1_fields.py --sample 30 --seed 20261206 --sheet datasets/pyunml/auditoria_f10-02_muestra.tsv` | `401b67f` |
| 3 | Tasa de error de colocación por campo (revisión humana del responsable, criterios §4.2) | revisadas=43 errores_rol=0 (0 %) errores_objetivo=6 (14,0 %) errores_beneficio=5 (11,6 %) dudosos=0; flags: precisión 2/13, sensibilidad 2/6; todos los errores = corte temprano del marcador | issue §11.4 (tabla + notas); hoja local `datasets/pyunml/auditoria_f10-02_muestra.tsv` (veredictos transcritos) y `anotaciones_auditoria.txt` | regenerar la muestra: `py scripts/eval_p1_fields.py --sample 30 --seed 20261206` (los veredictos van aparte, en la hoja) | revisión 2026-12-06 |
| 4 | D-1/D-2 de F10-02 decididas por el responsable con la tabla §11.4 en mano | D-2: sí → `issue_f10-03_corte_marcadores.md` (banco de evaluación como PASO 1); D-1: sí, UNA advertencia generalizada no bloqueante, disparador validado contra las 43 revisadas por el banco de F10-03 | issue_f10-02 §7 (D-1/D-2) + fase10.md §3 (fila F10-03) | — | decisiones 2026-12-06 |

## F10-03 — corte del marcador de beneficio (v3 → v4)

> Revisadas y cerradas (2026-12-08, sesión nueva del responsable): banco/suite/captura/fixture
> re-ejecutados en vivo y cuadrando con lo declarado; commit de referencia `d66a5aa`.

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
| 1 | Los 6 errores de colocación de la auditoría F10-02 son cortes tempranos con 5 patrones gramaticales distintos (complemento nominal, coordinación, conector tardío, cola relativa, «porque» desactivado) | 6/43 revisadas; ninguna regla única arregla más de 3/6 | `issue_f10-03_corte_marcadores.md` §1 (tabla de semillas) y §11.1 (filas A/B/B2/C/E/D por separado) | `py scripts/eval_p1_cut.py --verdicts` | `d66a5aa` |
| 2 | La regla adoptada (B+B2+C+E+D = v4) arregla todas las semillas sin romper ninguna revisada correcta | arreglados 6/6, rotos 0/37; 12/219 cortes cambiados; US28 (held-out de F10-01) 0 cambios | issue §11.1; veredictos `docs/calibracion_resultados/auditoria_f10-02_veredictos.csv` | `py scripts/eval_p1_cut.py --verdicts --detail` | `d66a5aa` |
| 3 | La captura de F10-01 no cambia con v4 | 219/219 (34+115+40+30), igual que v3 | issue §11.1 | `py scripts/eval_p1_capture.py --versions v3 v4` | `d66a5aa` |
| 4 | «Porque» (nivel 5) activo en v4: efecto acotado | +3 beneficios (US21 HU-031/032/067, antes `MISSING_BENEFIT`), 0 beneficios existentes cambiados | issue §7 D-3; fila `D` de §11.1 | `py scripts/eval_p1_cut.py --verdicts --rules actual D --detail` | `d66a5aa` |
| 5 | Advertencia generalizada `P1_FIELD_SUSPECT` (cierra D-1 de F10-02) con disparador medido | cobertura < 20 %: precisión 1.00, sensibilidad 0.50 sobre las 43 (corte v3); con v4 dispara en 2/219. Descartado `otros_marcadores` (0.50 / 0.17, 11 disparos) | issue §11.2, §7 D-4 | `py scripts/eval_p1_cut.py --verdicts` (líneas `advertencia`) | `d66a5aa` |
| 6 | Default movido con rollback por entorno | `P1_RULES_VERSION=v4`; rollback `=v3` (o `v2`) sin revertir commits | issue §7 D-2; `ai_service/config.py`; `.env.example` | `grep -n P1_RULES_VERSION ai_service/config.py .env.example` | `d66a5aa` |
| 7 | Regresión verde; CI cubre el banco con fixture sintético | suite 708 passed, 15 deselected; fixture `p1_cortes`: `actual` 0/6 → `v4` 6/6, rotos 0/7 | issue §11.4; `tests/test_eval_p1_cut.py` | `python -m pytest -q` | `d66a5aa` |

## F10-04 — ¿debe P2 consumir las advertencias de P1? (banco A/B/C)

> Cerrado (2026-12-08): banco corrido por tercero (`0e510dd`), informe regenerado en vivo desde
> las cachés con `--report-only`, verificación humana del responsable y D-1 = A. Los arreglos
> del revisor al banco y el CSV de veredictos están en el árbol (commit pendiente del
> responsable); las cachés, volcados y hoja viven solo en `datasets/pyunml/` (texto de terceros).

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
| 1 | Banco de 3 brazos (A actual / B +semántica / C +`issues`) sobre el corpus, `temperature=0`, semilla registrada, P1 v4 | 219 HU, 44 lotes/brazo (132 llamadas); firma compartida `qwen3.5:latest`, `num_ctx=16384`, seed 20261208; validas A=36 B=42 C=42, invalidas 8/2/2, retries 17/4/4 | issue §11.1; cachés/volcados locales `datasets/pyunml/eval_f10-04_*.json/.txt` | `py scripts/eval_p2_flags.py --model qwen3.5:latest --report-only --sheet datasets/pyunml/eval_f10-04_muestra.tsv` | banco `0e510dd` |
| 2 | Muestra humana fijada con semilla ANTES de mirar | 51 ítems (control 15, seed 20261208); 14 juzgables, 37 fuera por lotes fallidos (fallo ≠ discrepancia) | issue §11.2; hoja local `datasets/pyunml/eval_f10-04_muestra.tsv` | ídem (líneas `muestra`) | `0e510dd` |
| 3 | Verificación humana del responsable con tabla calculada por código | A 13/14 (fallo US24:HU-024), B 11/14 (US21:HU-111, US24:HU-024, US28:HU-008), C 12/14 (US21:HU-111, US28:HU-008; sin RF en US28:HU-020) | issue §11.2; veredictos `docs/calibracion_resultados/eval_f10-04_veredictos.csv` (sin texto) + `datasets/pyunml/manual_auditoria-f10-04.txt` (local) | regenerar tabla: transcripción sobre la hoja | verificación 2026-12-08 |
| 4 | D-1 = A con números: P2 NO consume las advertencias — «se queda el actual» es cierre válido | mejora_marcadas B=0 C=0 (único cambio real US21:HU-111 rechazado); B/C fabrican la duda de US28:HU-008; el «mejora» bruto era artefacto de lotes fallidos de A; D-2 no aplica; D-3 frase de F10-02 §4.3 corregida | issue §11.3; `issue_f10-02_calidad_campos_p1.md` §4.3 | — | decisión 2026-12-08 |
| 5 | Regresión verde tras la revisión (arreglos al banco del revisor: mkdir de escrituras, firma orden-insensible, `carpeta=` en config) | suite 717 passed, 15 deselected (708 + 6 banco + 3 regresión) | issue §11.4; `tests/test_eval_p2_flags.py` | `python -m pytest -q` | banco `0e510dd`; arreglos en árbol |
| 6 | Hallazgo derivado: la frontera RF/RNF/regla de negocio, no el canal de advertencias, explica los errores reales de P2 | 3/3 discrepancias reales de esa frontera + 2 fallos de fidelidad del RF al texto → F10-05 | `issue_f10-05_criterios_rf_rnf_negocio.md` (redactada 2026-12-08) | — | 2026-12-08 |

## F10-05 — rúbrica RF/RNF/negocio en el prompt de P2 (banco A/R3/R5)

> Cerrado (2026-12-10): banco corrido por tercero (`d7bf0f0`), informe regenerado en vivo
> desde las cachés, verificación humana completa del responsable (146 RF juzgados) y
> **D-1 = A con números** — resultado negativo limpio: la rúbrica de preguntas clave no
> mejora la discriminación y la auditoría identifica el error dominante en el anclaje de la
> extracción (beneficio→RF, invención) en los TRES brazos, incluido el prompt actual. CSV de
> veredictos en el árbol (commit pendiente del responsable); cachés, volcados y hoja viven
> solo en `datasets/pyunml/` (texto de terceros).

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
| 1 | Banco de 3 brazos cumulativos (A actual / R3 cascada Q1–Q3 / R5 cascada + filtro Q4–Q5) sobre el corpus, `temperature=0`, semilla registrada, P1 v4 | 219 HU, 44 lotes/brazo (132 llamadas); firma `qwen3.5:latest`, `num_ctx=16384`, seed 20261208, lote=5; validas A=40 R3=42 R5=42, invalidas 4/2/2, lotes fallidos 4/2/2 (20 HU excluidas de la muestra: fallo ≠ discrepancia) | issue §11.1; cachés/volcados locales `datasets/pyunml/eval_f10-05_*.json/.txt` | `py scripts/eval_p2_rubric.py --report-only --model qwen3.5:latest --num-ctx 16384` | banco `d7bf0f0` |
| 2 | Métrica pre-registrada: ningún brazo acierta los 5 semilla; los 9 heredados no se degradan | semillas A=4/5 R3=4/5 R5=3/5; heredados 9/9×3; fidelidad de semillas: HU-079 R3 redacta «debe ENVIAR» (A y R5 «solicitar»); HU-027 A y R5 emiten el RF inventado, R3 lo elimina | issue §11.2; semillas heredadas de `eval_f10-04_veredictos.csv` | ídem (líneas `semilla`/`control_heredado`) | `d7bf0f0` |
| 3 | Verificación humana completa de la muestra (servida por tandas, semilla fijada antes de mirar) | RF respaldados/atómicos: A 109/146 (74,7 %) · R3 99/146 (67,8 %) · R5 111/146 (76,0 %); R3 con 9 extracciones vacías juzgadas NO (US21:HU-026..035); cambios de categoría: 3 correcciones reales (n=12, 95, 127) vs 2 regresiones (n=119, 149) | issue §11.2; veredictos `docs/calibracion_resultados/eval_f10-05_veredictos.csv` (sin texto) + `datasets/pyunml/manual_auditoria-f10-05.txt` (local) | regenerar tabla: transcripción sobre la hoja | verificación 2026-12-09/10 |
| 4 | D-1 = A con números: la rúbrica de preguntas clave no se adopta — el error dominante es de anclaje de extracción, no de discriminación | patrón dominante de la auditoría: cláusula «para…» (beneficio) convertida en RF o funcionalidad inventada, en los TRES brazos (~20 de los 37 `rf_A=no` del brazo actual); D-2 no aplica; producción intacta (PASO 2 no ejecutado) | issue §11.3/§11.4 | — | decisión 2026-12-10 |
| 5 | Regresión verde tras la revisión (banco + tests nuevos, nada más; «No tocar» sin cambios) | suite 738 passed, 15 deselected (717 de F10-04 + 11 del merge de main + 10 del banco) | issue §11.4; `tests/test_eval_p2_rubric.py` | `python -m pytest -q` | `d7bf0f0` |
| 6 | Hallazgos derivados: anclaje del beneficio (issue futuro; semillas = filas `rf_A=no` ya etiquetadas) e historias con dependencia de servicio externo (n=48: tres brazos clasifican mal) | 146 filas etiquetadas quedan en el CSV de veredictos | `fase10.md` §5 (semillero) | — | 2026-12-10 |
