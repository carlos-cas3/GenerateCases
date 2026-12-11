# Issue F11-02 — P4: calibración de HDBSCAN (min_cluster_size, min_samples) con auditoría humana de coherencia

> **Estado:** 🔲 pendiente (redactado 2026-12-10 por el agente; fila F11-02 de `fase11.md` §3.
> Depende de la decisión D-1 de F11-01: el sweep corre sobre el espacio elegido allí.
> Programación por decidir).
> **Prioridad:** alta. **Depende de:** F11-01 (parada 1 decidida y vectores cacheados).
> **Tipo:** calidad de etapa (calibración; resuelve la advertencia #6 de
> `docs/pipeline_roadmap.md`).

## 0. Qué hay que hacer (resumen ejecutivo)

P4 nunca se ha sondeado: `docs/calibracion_resultados/bitacora/p4.md` está vacía y los
defaults (`min_cluster_size=2`, `min_samples=1`) no fueron validados contra datos reales
(advertencia #6: «la etapa que más itera»). Se calibran sobre los vectores del espacio
elegido en F11-01 (caché de vectores: no se re-embeddea), con un sweep offline determinista +
auditoría humana de coherencia por muestreo (patrón F10-02/F10-05: muestra fijada ANTES de
mirar, veredictos del responsable servidos en chat, CSV commiteable sin texto de terceros).
**Parada 1 = tabla + muestra servida; nada se decide sin el responsable.**

## 1. Contexto (con `archivo:línea`)

- `ai_service/config.py:99-101` — `p4_metric="cosine"`, `p4_min_cluster_size=2` (ge=2),
  `p4_min_samples=1` (ge=1): nunca sondeados contra el corpus.
- `ai_service/pipeline/stages/__init__.py:110` — donde `P4Config` recibe los settings del
  catálogo.
- `ai_service/clients/hdbscan_clustering.py:29-30,42-60` — `_cluster_sync`: sin estado entre
  llamadas, `hdbscan.HDBSCAN(metric, **params)`; con `cosine` fuerza `algorithm="generic"`.
  Determinista: mismos vectores + mismos params → mismos labels (sin seed).
- `ai_service/pipeline/stages/p4_clustering.py:83-90` — piso `min_cluster_size`: con menos RF
  que el piso no se llama al algoritmo (D-32); `p4_clustering.py:140-205` — `_build_clusters`/
  `_warnings`: label -1 → `UNASSIGNED_REQUIREMENTS` (D-36: se guardan y se muestran, pero no
  generan casos).
- `docs/calibracion_resultados/guia_calibracion.md` §5 (líneas 108-120) — criterio:
  `clusters_count` > 0, `UNASSIGNED` bajo, sin `INSUFFICIENT_REQUIREMENTS`, clusters
  semánticamente coherentes.
- `docs/calibracion_resultados/bitacora/p4.md` — existe vacía: los sondeos anotan filas ahí.
- Insumo de F11-01: `datasets/pyunml/eval_f11-01_<brazo>_vectors.json` (vectores por brazo;
  muestra U27+US21+US24 + held-out US28; RF congelados del brazo A de F10-05, D-F11-4).
- Tests de regresión existentes: `tests/test_p4_clustering.py` (incluye el piso D-32).
- Entorno verificado (2026-12-10): `hdbscan` importable en el venv; el `.env` local pinea
  `P4_MIN_CLUSTER_SIZE=2` y `P4_MIN_SAMPLES=1`.

## 2. Objetivos medibles

1. Tabla del sweep (muestra U27+US21+US24): por cada config `min_cluster_size` ×
   `min_samples`: `clusters_count`, RF sin asignar (%), tamaño del cluster mayor, nº de
   clusters de ≥3 RF. La config actual (2,1) figura como fila baseline obligatoria.
2. 2-3 configs finalistas según esa tabla.
3. Auditoría humana: 15 clusters muestreados por config finalista (muestra fijada con semilla
   ANTES de mirar), veredicto sí/dudoso/no por cluster servido al responsable en chat; la
   tabla de veredictos es la evidencia (no hay gold set: no se calcula precisión, se reporta
   la distribución).
4. Held-out: la config ganadora re-corrida sobre US28 (mismas métricas cuantitativas).
5. Ningún default movido en la parada 1.

## 3. Alcance

Dentro: sweep offline (script nuevo `scripts/eval_p4_sweep.py`), muestra de auditoría + hoja
de veredictos local, CSV commiteable sin texto de terceros, filas de bitácora (`p4.md`),
informe regenerable (`--report-only`). Parada 2 (solo tras decisión del responsable): flip de
defaults (`config.py:100-101`) + `.env.example` + fila de bitácora que lo respalda.

Fuera: `p4_metric` y el algoritmo (`cosine`/hdbscan fijos — cambiarlos es otro issue con banco
propio), P3/P5/P6, contratos, `schema.sql`, reducción de dimensionalidad (D-F11-3: solo
promociona si ESTE banco muestra un clustering insalvable), `.env` local, datasets `.txt`.

## 4. Diseño

Grid: `min_cluster_size` ∈ {2,3,4,5,6,8,10} × `min_samples` ∈ {1,2,3} — 21 configs, segundos
por corrida sobre vectores cacheados. Corre sobre el espacio ganador de F11-01 (D-1);
`--arm A|B|C` permite re-correrlo en otro espacio si el responsable lo pide.

1. **Cuantitativo:** 21 configs × muestra; tabla con los números de §2.1 en
   `datasets/pyunml/eval_f11-02_report.md` (local). `clusters_count=0` (todo ruido) es un
   hallazgo válido y dispara la D-2 (semillero #70, D-F11-3).
2. **Muestra de auditoría fijada ANTES de mirar** (semilla 20261210): por cada config
   finalista, 15 clusters muestreados aleatoriamente (clusters de ≥2 RF, estratificado por
   tamaño). El script la vuelca a `datasets/pyunml/eval_f11-02_muestra.tsv` (local: ítems con
   códigos y descripciones) y crea el CSV commiteable
   `docs/calibracion_resultados/eval_f11-02_veredictos.csv` con columnas vacías (doc, config,
   cluster, códigos RF, veredicto, nota — SIN descripciones: texto derivado de terceros no se
   commitea).
3. **Parada 1:** la tabla cuantitativa + los ítems de auditoría se sirven al responsable EN
   CHAT, completos y por tandas de ~15-20 por mensaje (patrón auditoría F10-02); él responde
   por número (sí/dudoso/no, nota opcional). Sus veredictos se transcriben a la hoja local y
   al CSV (pueden llegar en formato propio: sanear con código y confirmar lecturas en un solo
   mensaje). Los agregados se calculan con código, nunca de cabeza.
4. **Held-out:** config ganadora sobre US28; conteo de RF anotado en §11.
5. **Parada 2:** flip de `p4_min_cluster_size`/`p4_min_samples` (`config.py`) + `.env.example`;
   rollback = valores anteriores documentados en la fila de bitácora que decide (D-F10-4).

## 5. Archivos que cambian

| Archivo | Acción | Parada |
|---|---|---|
| `scripts/eval_p4_sweep.py` | nuevo: sweep offline + muestra de auditoría; `--report-only` | 1 |
| `datasets/pyunml/eval_f11-02_sweep_<brazo>.json` | nuevo, LOCAL (caché del sweep) | 1 |
| `datasets/pyunml/eval_f11-02_report.md` | nuevo, LOCAL | 1 |
| `datasets/pyunml/eval_f11-02_muestra.tsv` | nuevo, LOCAL (ítems con descripciones) | 1 |
| `docs/calibracion_resultados/eval_f11-02_veredictos.csv` | nuevo, COMMITEABLE (sin texto de terceros) | 1 |
| `docs/calibracion_resultados/bitacora/p4.md` | filas de sondeo | 1 |
| `issue_f11-02_calibracion_hdbscan_p4.md` | en sitio: cabecera 🟡, checklist, §11 con output real | 1 |
| `ai_service/config.py` | defaults `p4_min_cluster_size`/`p4_min_samples` (D-1) | 2 |
| `.env.example` | `P4_MIN_CLUSTER_SIZE`, `P4_MIN_SAMPLES` | 2 |
| `docs/prompts_fases/Fase 11/fase11.md` | fila §3 a 🟡; D-1/D-2 registradas | ambas |

**No tocar:** `contracts/`, `p3_embeddings.py`, `p5_*`, `p6_*`, `hdbscan_clustering.py`
(mecanismo: aquí solo cambian valores), `schema.sql`, `tests/` (la suite existente cubre el
piso D-32 y las validaciones), `.env` local, datasets `.txt` de terceros.

## 6. Pruebas

- Parada 1: sanity del sweep — la config actual (2,1) reproduce los números del banco de
  F11-01 sobre el mismo espacio (consistencia entre scripts); `--report-only` regenera la
  tabla idéntica desde la caché del sweep.
- Parada 2 (solo si hay flip): suite completa verde
  (`PYTHONIOENCODING=utf-8 venv/Scripts/python.exe -m pytest tests/ -q`) y demo de arranque
  con config real (`PIPELINE_STAGES=real`, `PIPELINE_STOP_AFTER_STAGE=p4`, documento de
  prueba, log de P4 con los nuevos valores) como sanity — la adopción ya se decidió con la
  tabla y los veredictos.

## 7. Decisiones

- **D-1 (parada 1, responsable): config adoptada** — entre las finalistas auditadas, con la
  tabla de veredictos en mano. «Se queda la actual» con números es un cierre válido.
- **D-2 (parada 1, responsable):** si el banco muestra un clustering insalvable (todo ruido /
  incoherente) incluso con las mejores configs → ¿se promueve la reducción de dimensionalidad
  (#70) a issue de esta fase? (D-F11-3 la tiene diferida; con este resultado madura).

## 8. Riesgos

- **`.env` pinea `P4_MIN_CLUSTER_SIZE=2` y `P4_MIN_SAMPLES=1`** (verificado 2026-12-10): tras
  el flip, el responsable actualiza sus pins; recordarlo en el mensaje de parada 2.
- **Juicio humano = evidencia:** el agente no adjudica la muestra que él mismo generó; el issue
  queda 🟡 hasta que los veredictos del responsable estén transcritos (patrón F10-02).
- **Espacio elegido en F11-01:** si su D-1 cambiara después, el sweep re-corre en segundos
  (`--arm`), pero la auditoría humana habría que re-servirla — por eso este issue arranca
  DESPUÉS de la parada 1 de F11-01.
- **Held-out pequeño:** US28 aporta menos RF que la muestra; sirve como validación
  cualitativa; anotar el conteo en §11.
- **`min_samples` alto vacía los clusters pequeños** (más RF como ruido): es un resultado de
  la tabla, no un error del banco.

## 9. Criterios de cierre

- [ ] Sweep corrido (21 configs × muestra) con la config actual como baseline; tabla en §11.
- [ ] Muestra de auditoría fijada con semilla antes de mirar; ítems servidos al responsable
      en chat por tandas; veredictos transcritos (hoja local + CSV commiteable).
- [ ] Held-out US28 corrido con la config ganadora.
- [ ] Parada 1 entregada: tabla + veredictos agregados; sin defaults movidos.
- [ ] D-1/D-2 decididas por el responsable.
- [ ] Si hay flip: defaults + `.env.example` + fila de bitácora con el sondeo que lo decidió +
      suite verde + pins del `.env` informados.
- [ ] Issue actualizado en sitio: cabecera y fila de `fase11.md` §3 a 🟡, checklist, §11 con
      output real (solo el responsable pasa a ✅ en la revisión de cierre).

## 10. Referencias

| Qué | Dónde |
|---|---|
| Índice de la fase, decisiones D-F11-1..5 | `docs/prompts_fases/Fase 11/fase11.md` |
| Regla del método (banco → tabla → decisión → held-out → rollback → suite) | `../Fase 10/evidencias_fase10.md` |
| Criterios de aceptación de P4 (la etapa que más itera) | `docs/calibracion_resultados/guia_calibracion.md` §5 (líneas 108-120) |
| Auditoría humana por muestreo (patrón canónico) | `../Fase 10/issue_f10-02_calidad_campos_p1.md` (§11.4) |
| Trampas de calibración (checklist previo) | `docs/calibracion_resultados/fallos_silenciosos.md` |
| Advertencia #6 (origen del problema) | `docs/pipeline_roadmap.md` |
| Plantilla de issue | `../Fase 9/fase9.md` §5 |

## 11. Estado de implementación

(vacío — lo llena quien implementa: fecha, archivos tocados, output real de pytest,
desviaciones respecto al diseño; el revisor la valida antes de cerrar)
