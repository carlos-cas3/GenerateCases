# Fase 11 — Mapa de evidencias (afirmación → número → fuente → reproducción)

> **Para qué:** cada mejora de esta fase que justifique algo en la tesis deja aquí una fila:
> la afirmación citable, el número que la respalda, dónde vive la evidencia y el comando que
> la reproduce. Al redactar los capítulos se parte de la fila; el issue correspondiente sigue
> siendo la fuente de verdad y este archivo es el índice de acceso rápido.
> **Convención:** se actualiza en la misma pasada del ✅ de cada issue (junto con la fila de
> `fase11.md` §3); `cierre_documental_fase11.md` la agrega al cerrar la fase.
> **Entorno:** `py` = venv del backend (`venv/Scripts/python.exe`); en consolas Windows usar
> `PYTHONIOENCODING=utf-8`. El corpus y las cachés (`datasets/pyunml/*.txt/json`) son locales
> (datos de terceros, `.gitignore`): las filas sobre el corpus se reproducen donde exista esa
> carpeta.

## Regla del método (protocolo de justificación — heredado de F10)

Cómo se justifica un refinamiento en este proyecto (canónico: F10-01 en
`../Fase 10/evidencias_fase10.md`), aplicado ahora a P3/P4:

1. Banco de evaluación offline (script puro, RF congelados, sin servidor ni LLM de paga).
2. Candidatos comparados contra el mecanismo actual, no contra cero.
3. La adopción la decide el responsable con la tabla en mano (decisión D-x con números).
4. Validación held-out (US28, documento fuera de la muestra) antes de mover un default.
5. Default nuevo parametrizado + rollback por variable de entorno (sin revertir commits).
6. Regresión completa verde y procedencia de datos (sha256) en la bitácora.

## F11-01 — modelo local de embeddings (inglés vs multilingüe, corpus en español)

> **Estado:** issue ✅ (2026-12-13, commit `bad9fa4`); la fase sigue 🟡 por F11-02.

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
| 1 | El modelo de embeddings no es la palanca del clustering sobre el corpus en español: el brazo actual (inglés) y el multilingüe empatan en RF sin asignar | muestra (252 RF): A 52 clusters / 97 sin asignar (38.5 %), B 50 / 95 (37.7 %), C 49 / 101 (40.1 %); held-out US28 (37 RF): A 11 / 7 (18.9 %), B 10 / 9 (24.3 %), C 10 / 11 (29.7 %) | issue F11-01 §11 (tabla); `datasets/pyunml/eval_f11-01_report.md` (local) | `PYTHONIOENCODING=utf-8 venv/Scripts/python.exe scripts/eval_p3_models.py --report-only` | `bad9fa4` |
| 2 | El banco es reproducible: el informe se regenera byte a byte desde las cachés y la entrada está verificada por sha256 | `cmp` sin diferencias (entregado vs regenerado); sha256 entrada `75565673…f108f9e`; 289 vectores por brazo, dims 768/768/512 | issue F11-01 §11 (Sanity y Revisión y cierre); reporte local | `sha256sum datasets/pyunml/eval_f10-05_A.json`; el comando de la fila 1 | `bad9fa4` |
| 3 | D-1 = A se queda y D-2 = sin flip: ningún default movido | `config.py` y `.env.example` sin cambios (último commit que los toca: `82d5a68`); pin local `EMBEDDINGS_MODEL=all-mpnet-base-v2` vigente | issue F11-01 §11 (Revisión y cierre); `bitacora/p3.md` (Notas) | `git show --stat bad9fa4`; `grep -n EMBEDDINGS_MODEL .env` | `bad9fa4` |

## F11-02 — calibración de HDBSCAN (advertencia #6 del roadmap)

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
|   |   |   |   |   |   |
