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
