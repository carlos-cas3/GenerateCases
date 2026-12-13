# Issue F11-02 — P4: calibración de HDBSCAN (min_cluster_size, min_samples) con auditoría humana de coherencia

> **Estado:** 🟡 parada 1 en curso (2026-12-13): sweep corrido sobre el brazo A (D-1 de F11-01)
> y muestra de auditoría fijada; **faltan los veredictos del responsable, D-1/D-2 y el held-out
> de la ganadora**. Ningún default movido (§11). (Redactado 2026-12-10; fila F11-02 de
> `fase11.md` §3.)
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

- [x] Sweep corrido (21 configs × muestra) con la config actual como baseline; tabla en §11.
- [ ] Muestra de auditoría fijada con semilla antes de mirar; ítems servidos al responsable
      en chat por tandas; veredictos transcritos (hoja local + CSV commiteable).
      *(Parcial 2026-12-13: muestra fijada, 31 ítems distintos, 1.ª tanda servida; faltan la 2.ª
      tanda y los veredictos.)*
- [ ] Held-out US28 corrido con la config ganadora. *(Espera a D-1; baseline en §11.)*
- [ ] Parada 1 entregada: tabla + veredictos agregados; sin defaults movidos. *(Tabla
      entregada y defaults intactos; faltan los veredictos agregados.)*
- [ ] D-1/D-2 decididas por el responsable.
- [ ] Si hay flip: defaults + `.env.example` + fila de bitácora con el sondeo que lo decidió +
      suite verde + pins del `.env` informados.
- [x] Issue actualizado en sitio: cabecera y fila de `fase11.md` §3 a 🟡, checklist, §11 con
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

### Parada 1 (parte cuantitativa + muestra servida) — 2026-12-13 (implementador, rama `revision_fase11`)

**Archivos tocados (git):** `scripts/eval_p4_sweep.py` (nuevo),
`docs/calibracion_resultados/eval_f11-02_veredictos.csv` (nuevo, solo códigos, veredictos
vacíos), `docs/calibracion_resultados/bitacora/p4.md` (filas 1-4), este issue y la fila F11-02
de `fase11.md` §3. **Locales (`.gitignore`):** `datasets/pyunml/eval_f11-02_sweep_A.json`,
`eval_f11-02_report.md`, `eval_f11-02_muestra.tsv`. `config.py`, `.env.example`, `.env` y todo
el «No tocar» siguen intactos; ningún default movido.

**Comandos:**

```
PYTHONIOENCODING=utf-8 venv/Scripts/python.exe scripts/eval_p4_sweep.py                # sweep + informe + muestra
PYTHONIOENCODING=utf-8 venv/Scripts/python.exe scripts/eval_p4_sweep.py --report-only  # desde la caché del sweep
PYTHONIOENCODING=utf-8 venv/Scripts/python.exe scripts/eval_p4_sweep.py --heldout M,S  # PENDIENTE: ganadora sobre US28
```

**Entrada:** `eval_f11-01_A_vectors.json` sha256 `e89d942c…cbe395` (= el citado en F11-01 §11);
RF congelados sha256 `75565673…f108f9e`. Muestra 252 RF (U27 40, US21 181, US24 31); held-out
US28 37 RF. El sweep usa el adaptador real de P4 (`HDBSCANClusteringClient`).

**Pruebas (§6):**

- Sanity: (2,1) reproduce F11-01 sobre el mismo espacio — muestra 52 clusters / 97 sin asignar /
  mayor 9; held-out 11 / 7 / 4; también coinciden las listas de tamaños. El script se detiene si
  no cuadra.
- `--report-only`: informe **byte a byte idéntico** (`cmp`). Una segunda corrida completa
  reproduce también idénticos el sweep y el CSV.
- Pytest **no se corrió**: §6 lo pide solo en la parada 2, y no se tocó `ai_service/`.

**Tabla del sweep (output real; muestra U27+US21+US24 en un solo P4):**

| min_cluster_size | min_samples | clusters_count | Sin asignar (%) | Cluster mayor | Clusters ≥3 RF | Clusters que mezclan docs | |
|---|---|---|---|---|---|---|---|
| 2 | 1 | 52 | 97 (38.5 %) | 9 | 20 | 7 | **baseline** · finalista |
| 2 | 2 | 17 | 119 (47.2 %) | 32 | 17 | 3 |  |
| 2 | 3 | 15 | 146 (57.9 %) | 27 | 10 | 3 |  |
| 3 | 1 | 20 | 111 (44.0 %) | 30 | 20 | 4 | finalista |
| 3 | 2 | 17 | 119 (47.2 %) | 32 | 17 | 3 |  |
| 3 | 3 | 10 | 152 (60.3 %) | 27 | 10 | 3 |  |
| 4 | 1 | 17 | 99 (39.3 %) | 37 | 17 | 3 | finalista |
| 4 | 2 | 13 | 128 (50.8 %) | 32 | 13 | 3 |  |
| 4 | 3 | 10 | 152 (60.3 %) | 27 | 10 | 3 |  |
| 5 | 1 | 11 | 123 (48.8 %) | 37 | 11 | 3 |  |
| 5 | 2 | 8 | 148 (58.7 %) | 32 | 8 | 3 |  |
| 5 | 3 | 5 | 142 (56.3 %) | 56 | 5 | 3 |  |
| 6 | 1 | 8 | 133 (52.8 %) | 37 | 8 | 3 |  |
| 6 | 2 | 7 | 143 (56.7 %) | 32 | 7 | 3 |  |
| 6 | 3 | 5 | 142 (56.3 %) | 56 | 5 | 3 |  |
| 8 | 1 | 6 | 134 (53.2 %) | 37 | 6 | 3 |  |
| 8 | 2 | 6 | 149 (59.1 %) | 32 | 6 | 3 |  |
| 8 | 3 | 4 | 137 (54.4 %) | 56 | 4 | 2 |  |
| 10 | 1 | 6 | 134 (53.2 %) | 37 | 6 | 3 |  |
| 10 | 2 | 4 | 138 (54.8 %) | 58 | 4 | 3 |  |
| 10 | 3 | 3 | 145 (57.5 %) | 56 | 3 | 2 |  |

**Por documento** (complemento no pedido en §2.1: así corre P4 en el pipeline real, una
generación = un documento). Celdas: clusters / sin asignar / cluster mayor:

| Config | U27 (40 RF) | US21 (181 RF) | US24 (31 RF) | Sin asignar total (%) |
|---|---|---|---|---|
| 2,1 | 11 / 15 / 4 | 35 / 69 / 9 | 6 / 14 / 4 | 98 (38.9 %) |
| 2,2 | 2 / 32 / 6 | 16 / 87 / 18 | 4 / 18 / 4 | 137 (54.4 %) |
| 2,3 | 2 / 26 / 12 | 12 / 107 / 17 | 3 / 21 / 4 | 154 (61.1 %) |
| 3,1 | 2 / 28 / 9 | 17 / 82 / 14 | 2 / 6 / 22 | 116 (46.0 %) |
| 3,2 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 14 / 91 / 18 | 3 / 18 / 6 | 149 (59.1 %) |
| 3,3 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 9 / 111 / 17 | 2 / 23 / 4 | 174 (69.0 %) |
| 4,1 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 14 / 77 / 20 | 3 / 17 / 5 | 134 (53.2 %) |
| 4,2 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 11 / 100 / 18 | 2 / 18 / 7 | 158 (62.7 %) |
| 4,3 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 9 / 111 / 17 | 2 / 23 / 4 | 174 (69.0 %) |
| 5,1 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 8 / 91 / 22 | 2 / 17 / 9 | 148 (58.7 %) |
| 5,2 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 6 / 111 / 19 | 2 / 18 / 7 | 169 (67.1 %) |
| 5,3 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 4 / 80 / 75 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 151 (59.9 %) |
| 6,1 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 6 / 101 / 22 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 172 (68.3 %) |
| 6,2 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 3 / 87 / 71 | 2 / 18 / 7 | 145 (57.5 %) |
| 6,3 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 3 / 85 / 75 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 156 (61.9 %) |
| 8,1 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 3 / 78 / 78 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 149 (59.1 %) |
| 8,2 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 3 / 87 / 71 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 158 (62.7 %) |
| 8,3 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 3 / 85 / 75 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 156 (61.9 %) |
| 10,1 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 3 / 78 / 78 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 149 (59.1 %) |
| 10,2 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 2 / 77 / 89 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 148 (58.7 %) |
| 10,3 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 2 / 80 / 88 | **0 clusters** (INSUFFICIENT_REQUIREMENTS) | 151 (59.9 %) |

**Lectura (hechos de las tablas; la decisión es del responsable):**

- La baseline (2,1) tiene el menor ruido de las 21 configs, en la muestra conjunta y por
  documento. En la muestra, (4,1) casi la iguala (99 frente a 97) con clusters mucho mayores
  (mayor 37 frente a 9). De los 52 clusters de la baseline, 32 son pares.
- **La muestra conjunta oculta un fallo:** U27 por sí solo (40 RF) da **0 clusters** con toda
  config de `min_cluster_size` ≥ 3 salvo (3,1). En el pipeline eso es
  `INSUFFICIENT_REQUIREMENTS` y cero casos (trampa T11 de `fallos_silenciosos.md`). Afecta a la
  finalista (4,1).
- (3,1) sí forma clusters en los tres documentos, pero en US24 uno de los 2 clusters reúne 22
  de los 31 RF.
- Subir `min_samples` aumenta el ruido en todo `min_cluster_size` ≤ 4 (§8).
- Ninguna config da 0 clusters en la muestra conjunta. Si el clustering es incoherente (D-2) lo
  dicen los veredictos, no esta tabla.

**Finalistas:** (2,1), (4,1) y (3,1). Regla fijada solo con números, antes de mirar la
composición: baseline + las 2 configs con menos RF sin asignar en la muestra (empates → más
clusters; particiones repetidas no cuentan).

**Muestra de auditoría:** semilla 20261210; 15 clusters por finalista = 45 filas, estratificadas
por tamaño (2 · 3-4 · ≥5 RF, reparto proporcional). Hay **31 ítems distintos**: un cluster
idéntico en varias configs comparte `n` y se juzga una vez. Los ítems van barajados y se sirven
sin decir su config. El script no reescribe una muestra existente.

**Held-out US28:** solo la baseline (número ya publicado en F11-01): 37 RF, 11 clusters, 7 sin
asignar (18.9 %), mayor 4. La ganadora corre tras D-1; las otras finalistas no se corrieron para
no gastar el held-out antes de decidir.

**Hashes de los locales:** `sweep_A.json` `acd3a328…1c48c5`, `muestra.tsv` `ef41e723…4576db`,
`report.md` `0da65de1…88b2d8` (el informe cambiará al transcribir veredictos o añadir held-out).

**Desviaciones / notas para el revisor:**

- El CSV añade la columna `n` (número con el que responde el responsable) a las de §4.2.
- Columnas/tabla extra en el informe: «Clusters que mezclan docs» y la tabla por documento.
- La muestra audita clusters del P4 conjunto (lectura de §4, igual que F11-01): algunos mezclan
  documentos, cosa que no ocurre en el pipeline.
- `--arm B|C` escribe su sweep y `eval_f11-02_report_<brazo>.md`, sin tocar la muestra (§8).
  No se ha corrido.

**Pendiente:** veredictos del responsable → transcribir a TSV y CSV → D-1/D-2 → held-out de la
ganadora → parada 2 si hay flip (recordar los pins `P4_*` del `.env`).
