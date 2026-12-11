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

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
|   |   |   |   |   |   |

## F11-02 — calibración de HDBSCAN (advertencia #6 del roadmap)

| # | Afirmación citable | Número | Evidencia | Reproducir | Commit |
|---|---|---|---|---|---|
|   |   |   |   |   |   |
