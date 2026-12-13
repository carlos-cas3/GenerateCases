# Issue F11-01 — P3: modelo local de embeddings para un corpus en español (banco actual vs multilingüe)

> **Estado:** ✅ cerrado (2026-12-13, revisión de cierre en la rama `revision_fase11`): parada 1
> verificada contra el informe regenerado con `--report-only`; **D-1 = A (`all-mpnet-base-v2`)
> se queda y D-2 = sin flip** (no hay parada 2). Ningún default se movió. (Redactado
> 2026-12-10; fila F11-01 de `fase11.md` §3.)
> **Prioridad:** alta. **Depende de:** nada (es el primero de la fase; F11-02 depende de este).
> **Tipo:** calidad de etapa (calibración; método F10: evaluar antes de sustituir, D-F10-2).

## 0. Qué hay que hacer (resumen ejecutivo)

El default de embeddings es `all-mpnet-base-v2` (`config.py:84`), un modelo
sentence-transformers entrenado casi exclusivamente con texto en inglés; el corpus real
(PyUNML) está en español (`datasets/pyunml/calibration_doc_US21.txt`: «Como miembro de la
facultad, quiero…»). Un espacio vectorial débil en español degrada las distancias coseno que
P4 usa para clusterizar (advertencia #6 del roadmap). Hipótesis: un modelo multilingüe local
forma clusters más coherentes sobre el mismo corpus. Se mide con un banco **offline** sobre
los RF congelados de la caché del brazo A de F10-05 (D-F11-4): cero llamadas al LLM, cero
API. **Parada 1 = solo la tabla: nada se decide ni se cambia sin el responsable.**

## 1. Contexto (con `archivo:línea`)

- `ai_service/config.py:83-84` — `embeddings_provider` default `local`;
  `embeddings_model` default `all-mpnet-base-v2` (sin validación de modelo: se transporta tal
  cual al proveedor).
- `ai_service/clients/embeddings_factory.py:21-25` — la factory local crea
  `LocalEmbeddingsClient(SentenceTransformer(settings.embeddings_model), …)`: el modelo es SOLO
  el valor de `EMBEDDINGS_MODEL`; cambiarlo no toca código (rollback = valor anterior).
- `ai_service/clients/local_embeddings.py:13` — implementación in-process con
  SentenceTransformer.
- `ai_service/pipeline/stages/p3_embeddings.py:130-136` — la etapa arma el texto de cada RF con
  `P3_INPUT_TEMPLATE` (default `{description}`, `config.py:94`) y vectoriza por lotes
  (`P3_BATCH_SIZE`=32, `config.py:95`).
- `ai_service/clients/hdbscan_clustering.py:29-30,47` — P4 crea
  `hdbscan.HDBSCAN(metric="cosine", **params)`; con coseno fuerza `algorithm="generic"`.
  Params actuales: `min_cluster_size=2` (`config.py:100`), `min_samples=1` (`config.py:101`).
- `scripts/eval_p2_rubric.py:139-176` — `load_cache`/`run_arm`/`rf_set` ya leen
  `datasets/pyunml/eval_f10-05_A.json` (dict `signature`+`batches`; cada record trae el JSON
  crudo del LLM con los RF y los códigos de las HU): el banco reusa ese parseo.
- `datasets/pyunml/eval_f10-05_A.json` — brazo A de F10-05: 4 documentos (U27, US21, US24,
  US28), P2 prompt v1 (default actual), P1 v4, `qwen3.5:latest`, seed 20261208; ~164 RF, ~20
  HU excluidas por 4 lotes fallidos (fila F10-05 de `fase10.md` §3).
  **Sha256 (2026-12-10):
  `75565673144ad846ac580f8af255e19abe9b5fb5f463a0200b1af4932f108f9e`** — el banco parte
  exactamente de este archivo; si el hash no cuadra al cargar, frenar y reportar.
- `docs/calibracion_resultados/guia_calibracion.md` §5 (líneas 108-120) — criterios de P4:
  `clusters_count` > 0, `UNASSIGNED_REQUIREMENTS` bajo, sin `INSUFFICIENT_REQUIREMENTS`,
  coherencia semántica.
- `docs/calibracion_resultados/bitacora/p3.md` — creada con esta fase; los sondeos anotan ahí.
- Tests de regresión existentes: `tests/test_embeddings_clients.py`,
  `tests/test_p3_embeddings.py`, `tests/test_p4_clustering.py`.
- Entorno de la máquina del responsable (verificado 2026-12-10): venv con
  `sentence-transformers 5.7.0` e `hdbscan`; `all-mpnet-base-v2` ya en el caché de
  HuggingFace (`~/.cache/huggingface/hub`) — ahí el brazo A corre sin descargar nada y el
  `.env` local pinea `EMBEDDINGS_MODEL=all-mpnet-base-v2`.
- **Implementador en máquina propia, distinta de la del responsable (2026-12-10).**
  `datasets/pyunml` está en el `.gitignore`: la caché de RF **viaja fuera de git** — el
  responsable entrega `eval_f10-05_A.json` (sha256 de arriba) y el banco lo verifica antes de
  empezar. En esa máquina: clonar el repo, crear el venv del backend
  (`pip install -r requirements.txt`: ya incluye `sentence-transformers`, `hdbscan` y
  `numpy`), y crear `datasets/pyunml/` si no existe — ahí van los resultados. No necesita
  `.env` ni claves: el banco es offline y lee solo la caché; si reusa funciones de
  `eval_p2_rubric.py`, que no instancien `Settings` (lo exigiría: `LLM_MODEL` no tiene
  default). Las descargas de B/C van al caché de HuggingFace del usuario, no al venv.

## 2. Objetivos medibles

1. Tabla por brazo (muestra U27+US21+US24 y held-out US28, por separado): dimensión, RF
   vectorizados, `clusters_count`, RF sin asignar (`UNASSIGNED`, %), tamaño del cluster mayor,
   tiempo de carga del modelo, tamaño de descarga.
2. Composición para olfateo: los 2 clusters más grandes de cada brazo (códigos RF +
   descripción recortada), servida al responsable junto con la tabla.
3. Vectores cacheados por brazo (insumo de F11-02: no se re-embeddea).
4. Entregables de vuelta al responsable (fuera de git): las 3 cachés de vectores
   (`eval_f11-01_<brazo>_vectors.json`) + `eval_f11-01_report.md` + el sha256 verificado de
   la entrada — la revisión corre en la máquina del responsable y regenera el informe con
   `--report-only` sobre esas cachés.
5. Ningún default movido en la parada 1.

## 3. Alcance

Dentro: banco offline (script nuevo `scripts/eval_p3_models.py`), filas de bitácora
(`bitacora/p3.md`), informe regenerable (`--report-only`), cachés locales de vectores, issue
actualizado en sitio. Parada 2 (solo tras decisión del responsable): flip del default
`embeddings_model` + `.env.example` + fila de bitácora que lo respalda.

Fuera: P2/P5/P6, contratos (`contracts/`), `schema.sql`, `openai_embeddings.py`, reducción de
dimensionalidad (diferida, D-F11-3), re-entrenar o transformar modelos (candidatos
off-the-shelf), re-generar los RF con otro LLM, `.env` local (pins del responsable),
datasets `.txt` de terceros.

## 4. Diseño

Brazos — todos locales, in-process, costo cero tras la descarga (D-F11-1):

| Brazo | Modelo | Dim | Por qué |
|---|---|---|---|
| A | `all-mpnet-base-v2` | 768 | actual (baseline obligatorio: se compara CONTRA él) |
| B | `paraphrase-multilingual-mpnet-base-v2` | 768 | misma familia entrenada en ~50 idiomas, español incluido |
| C | `distiluse-base-multilingual-cased-v2` | 512 | multilingüe más liviano (~540 MB) |

Flujo del banco (`scripts/eval_p3_models.py`, offline puro, reusa el parseo de
`eval_p2_rubric.py`):

1. Cargar los RF congelados de `eval_f10-05_A.json` — **única entrada del banco**: los RF
   viven dentro de la caché y no se leen los `.txt` del corpus. Verificar el sha256 de §1
   antes de empezar. Muestra = U27+US21+US24, held-out = US28 (tradición de F10-01: doc
   reservado para validar fuera de la muestra).
2. Por brazo: `SentenceTransformer(modelo)`; embeddear los RF con la plantilla actual
   (`{description}`, `P3_NORMALIZE=true`); P4 con los params ACTUALES fijos (`cosine`,
   `min_cluster_size=2`, `min_samples=1`) para aislar el efecto del espacio.
3. Cachear los vectores por brazo: `datasets/pyunml/eval_f11-01_<brazo>_vectors.json`
   (crear `datasets/pyunml/` si la máquina no la tiene; carpeta local, cubierta por el
   `.gitignore`).
4. Emitir la tabla (markdown a stdout y a `datasets/pyunml/eval_f11-01_report.md`, local) con
   los números de §2.1 y la composición de §2.2; `--report-only` regenera el informe desde las
   cachés sin re-embeddear (patrón F10-04/F10-05).

Reproducibilidad: el sha256 de la entrada ya está registrado en §1 (D-F11-4); el reporte lo
cita y la bitácora lo arrastra (regla del método paso 6).

Nota de arranque (D-F10-3): B pesa ~1 GB de descarga y C ~540 MB; en local no afecta Render.
Si B/C se adopta para la demo desplegada, el costo de carga en frío entra al diseño (reporte
F9-01 de `core/startup_checks.py`) — se declara aquí, se decide allá.

## 5. Archivos que cambian

| Archivo | Acción | Parada |
|---|---|---|
| `scripts/eval_p3_models.py` | nuevo: banco offline puro; `--report-only` | 1 |
| `datasets/pyunml/eval_f11-01_<brazo>_vectors.json` | nuevo, LOCAL (`.gitignore`) | 1 |
| `datasets/pyunml/eval_f11-01_report.md` | nuevo, LOCAL | 1 |
| `docs/calibracion_resultados/bitacora/p3.md` | filas de sondeo | 1 |
| `issue_f11-01_modelo_embeddings_p3.md` | en sitio: cabecera 🟡, checklist, §11 con output real | 1 |
| `ai_service/config.py` | `embeddings_model` default (SOLO si B/C gana; D-1) | 2 |
| `.env.example` | `EMBEDDINGS_MODEL` (solo con flip) | 2 |
| `docs/prompts_fases/Fase 11/fase11.md` | fila §3 a 🟡; D-1/D-2 registradas | ambas |

**No tocar:** `contracts/`, `p2_requirements.py`, `p5_*`, `p6_*`, `openai_embeddings.py`,
`schema.sql`, `tests/` (un flip de valor no exige tests nuevos), `.env` local, datasets
`.txt` de terceros.

## 6. Pruebas

- Parada 1: sanity del banco — los vectores del brazo A tienen dimensión 768, finitos y en la
  misma cantidad que los RF; `--report-only` regenera la tabla idéntica desde las cachés. Sin
  tests nuevos: el banco corre contra modelos reales locales (es su producto), sin servidor ni
  red tras la descarga.
- Parada 2 (solo si hay flip): suite completa verde
  (`PYTHONIOENCODING=utf-8 venv/Scripts/python.exe -m pytest tests/ -q`) y demo de arranque
  con config real (`uvicorn ai_service.main:app` en puerto efímero, log de P3 mostrando el
  modelo nuevo) como sanity — no como evidencia de adopción (la adopción ya se decidió con la
  tabla).

## 7. Decisiones

- **D-1 (parada 1, responsable): modelo adoptado.** A/B/C con la tabla y la composición en
  mano. «Se queda el actual» con números es un cierre válido (patrón F10-04 D-1).
- **D-2 (parada 1, responsable): ¿el flip va ahora o junto con F11-02?** Recomendado: junto
  con F11-02 — un solo movimiento de defaults, una sola re-evidencia, un solo PR de fase.

## 8. Riesgos

- **`.env` pinea `EMBEDDINGS_MODEL=all-mpnet-base-v2`** (verificado 2026-12-10): un pin
  explícito anula el default nuevo en runtime. Tras el flip, el responsable actualiza su pin
  (valor operativo suyo; no se edita sin pedírselo) — recordarlo en el mensaje de parada 2.
- **~20 HU fuera de la caché** (lotes fallidos del brazo A): reduce la muestra, pero el sesgo
  es idéntico en los tres brazos (misma entrada) — la comparación sigue siendo válida; anotarlo
  en §11.
- **La caché viene de qwen3.5 local (P2):** si el experimento final cambia de LLM, los RF
  difieren; el banco mide ESPACIOS de embeddings, no la corrida final. El pase con el
  proveedor de la demo está decidido para justo antes de la prueba final (D-F11-2), no antes.
- **Descarga grande en la primera corrida** (B ~1 GB, C ~540 MB): la descarga NO toca el
  venv — sentence-transformers la guarda en el caché de HuggingFace del usuario
  (`~/.cache/huggingface/hub`); nada que instalar. Si la red falla, el brazo se reporta como
  «no corrido» y NO se infiere nada (nada de rellenar con supuestos).
- **La coherencia semántica completa es trabajo de F11-02:** este banco compara espacios con
  proxies cuantitativos + olfateo de composición; la auditoría formal por muestreo corre sobre
  el espacio ganador.

## 9. Criterios de cierre

- [x] Banco corrido: 3 brazos × {muestra, held-out}; tabla completa pegada en §11.
- [x] Vectores cacheados por brazo (insumo de F11-02).
- [x] Entregables devueltos al responsable fuera de git: 3 cachés de vectores + reporte +
      sha256 verificado de la entrada (la revisión regenera con `--report-only`).
- [x] Sha256 de la entrada (`eval_f10-05_A.json`) verificado al cargar y citado en §11.
- [x] Parada 1 entregada al responsable: solo la tabla y la composición; sin defaults movidos.
- [x] D-1 = A (`all-mpnet-base-v2`) se queda; D-2 = sin flip (cerradas 2026-12-13; §11).
- [x] Sin flip: la parada 2 no aplica (`config.py`, `.env.example` y `.env` intactos).
- [x] Issue actualizado en sitio: cabecera y fila de `fase11.md` §3 a ✅, checklist con
      evidencia y §11 con la verificación de la revisión (el ✅ lo autorizó el responsable;
      sin tests nuevos: el banco es el producto, §6).

## 10. Referencias

| Qué | Dónde |
|---|---|
| Índice de la fase, decisiones D-F11-1..5 | `docs/prompts_fases/Fase 11/fase11.md` |
| Regla del método (banco → tabla → decisión → held-out → rollback → suite) | `../Fase 10/evidencias_fase10.md` |
| Criterios de aceptación de P4 | `docs/calibracion_resultados/guia_calibracion.md` §5 (líneas 108-120) |
| Trampas de calibración (checklist previo a toda corrida) | `docs/calibracion_resultados/fallos_silenciosos.md` |
| Caché del brazo A (RF congelados, su origen) | fila F10-05 de `../Fase 10/fase10.md` §3 |
| Ejemplo canónico del método | `../Fase 10/issue_f10-01_lectura_hu_simples.md` |
| Plantilla de issue | `../Fase 9/fase9.md` §5 |

## 11. Estado de implementación

### Parada 1 — 2026-12-13 (implementador, rama `revision_fase11`)

**Archivos tocados (git):** `scripts/eval_p3_models.py` (nuevo), este issue (en sitio),
`fase11.md` §3 (fila F11-01 a 🟡), `docs/calibracion_resultados/bitacora/p3.md` (filas 1-3).
**Locales (`.gitignore`, entregados fuera de git):** `datasets/pyunml/eval_f11-01_{A,B,C}_vectors.json`
+ `datasets/pyunml/eval_f11-01_report.md`. Ningún default movido (`config.py`, `.env.example`
y `.env` intactos).

**Comandos:**

```
PYTHONIOENCODING=utf-8 venv/Scripts/python.exe scripts/eval_p3_models.py              # 3 brazos
PYTHONIOENCODING=utf-8 venv/Scripts/python.exe scripts/eval_p3_models.py --report-only # desde cachés
```

**Entrada verificada:** `eval_f10-05_A.json` sha256
`75565673144ad846ac580f8af255e19abe9b5fb5f463a0200b1af4932f108f9e` = §1 ✔ (el banco
frena si no cuadra). Firma de la caché verificada con `eval_p2_rubric.load_cache`; RF
parseados y numerados con `RequirementsStage._parse`/`_consolidate` (como
`eval_p2_flags.summarize_arm`), sin instanciar `Settings` (solo defaults de clase), sin `.env`
ni claves, sin leer los `.txt`. 44 lotes, 4 fallidos (`U27#3`, `US24#2`, `US24#4`, `US28#3`):
el mismo hueco en los tres brazos (§8).

**Sanity (§6):** A = 768 dims, B = 768, C = 512; 289 vectores por brazo (= 289 RF), todos
finitos (asserts del banco). `--report-only` regeneró el informe **byte a byte idéntico** al de
la corrida completa (`cmp` sin diferencias). Pytest no corre en la parada 1 (§6: sin tests
nuevos; no se tocó código de `ai_service/`).

**Tabla (output real):**

| Brazo | Modelo | Conjunto | Dim | RF | clusters_count | UNASSIGNED (%) | Cluster mayor | Aviso P4 | Carga (s) | Descarga |
|---|---|---|---|---|---|---|---|---|---|---|
| A | `all-mpnet-base-v2` | muestra | 768 | 252 | 52 | 97 (38.5 %) | 9 | UNASSIGNED_REQUIREMENTS | 4.87 | 439 MB (ya en caché) |
| A | `all-mpnet-base-v2` | heldout | 768 | 37 | 11 | 7 (18.9 %) | 4 | UNASSIGNED_REQUIREMENTS | 4.87 | 439 MB (ya en caché) |
| B | `paraphrase-multilingual-mpnet-base-v2` | muestra | 768 | 252 | 50 | 95 (37.7 %) | 9 | UNASSIGNED_REQUIREMENTS | 18.3 (1.ª con descarga 83.45) | 1126 MB |
| B | `paraphrase-multilingual-mpnet-base-v2` | heldout | 768 | 37 | 10 | 9 (24.3 %) | 4 | UNASSIGNED_REQUIREMENTS | 18.3 (1.ª con descarga 83.45) | 1126 MB |
| C | `distiluse-base-multilingual-cased-v2` | muestra | 512 | 252 | 49 | 101 (40.1 %) | 12 | UNASSIGNED_REQUIREMENTS | 8.03 (1.ª con descarga 24.87) | 543 MB |
| C | `distiluse-base-multilingual-cased-v2` | heldout | 512 | 37 | 10 | 11 (29.7 %) | 4 | UNASSIGNED_REQUIREMENTS | 8.03 (1.ª con descarga 24.87) | 543 MB |

Ningún brazo emite `INSUFFICIENT_REQUIREMENTS`. «Carga» = carga en caliente desde el caché de
HuggingFace; «Descarga» = tamaño en disco de la carpeta del modelo en ese caché (en esta
máquina Windows sin symlinks; B incluye pesos en más de un formato).

**Composición de los 2 clusters mayores (solo códigos; las descripciones son texto derivado
de terceros y viven en el informe local):**

| Brazo | Conjunto | #1 | #2 |
|---|---|---|---|
| A | muestra | 9 RF: US21 RF-039, 046, 053, 081, 082, 110, 127, 131, 157 | 7 RF: U27 RF-008, 009; US21 RF-029; US24 RF-009, 010, 020, 021 |
| A | heldout | 4 RF: US28 RF-001, 002, 003, 005 | 4 RF: US28 RF-016, 026, 032, 033 |
| B | muestra | 9 RF: US21 RF-031, 048, 081, 082, 100, 110, 157, 158, 176 | 9 RF: US21 RF-083…090, 094 |
| B | heldout | 4 RF: US28 RF-001, 002, 003, 005 | 4 RF: US28 RF-006, 016, 026, 032 |
| C | muestra | 12 RF: U27 RF-039; US21 RF-124, 150…156, 179; US24 RF-016, 030 | 11 RF: US21 RF-083…092, 094 |
| C | heldout | 4 RF: US28 RF-001, 002, 003, 005 | 3 RF: US28 RF-010, 015, 021 |

**Hashes de los entregables (fuera de git):** `A_vectors` `e89d942c…cbe395`, `B_vectors`
`742e5529…c634e6`, `C_vectors` `1ee96ace…7d3be9`, `report.md` `14e78501…a9668`.

**Desviaciones / notas para el revisor:**

- **289 RF, no «~164» (§1):** 289 es el `rf=` total del brazo A en el registro de F10-05;
  164 eran las filas de la hoja de verificación. Por conjunto: muestra 252 (U27 40, US21
  181, US24 31), held-out 37.
- **La muestra se clusteriza como un solo P4 sobre los tres documentos** (lectura literal de
  §2.1/§4: «muestra» y «held-out» por separado). En el pipeline real cada generación es un
  documento, así que P4 nunca mezcla docs: el cluster #2 de A en la muestra junta RF de U27,
  US21 y US24. Si el responsable prefiere P4 por documento, es un cambio de agrupación en el
  banco y se re-reporta con `--report-only` sobre las mismas cachés.
- Empates de tamaño en el ranking se rompen por el menor `doc:código` (determinista).
### Revisión y cierre — 2026-12-13 (revisor)

**Diff auditado:** `git show --stat bad9fa4` toca exactamente los 4 archivos de §5 (script
nuevo, este issue, `fase11.md` §3, `bitacora/p3.md`); `config.py` y `.env.example` intactos
(último commit que los toca: `82d5a68`); `HEAD` = `origin/revision_fase11`.

**Verificado en vivo (sondas offline, sin re-embeddear):**

- `eval_f10-05_A.json` sha256 completo
  `75565673144ad846ac580f8af255e19abe9b5fb5f463a0200b1af4932f108f9e` = §1 ✔.
- Cachés de vectores: 289 ítems por brazo, dims 768/768/512, todos finitos; por documento
  40/181/31/37 (= 252 muestra + 37 held-out) ✔.
- Caché de P2: 44 lotes y fallidos exactamente `U27#3, US24#2, US24#4, US28#3` ✔.
- `--report-only` sobre las tres cachés: exit 0 e informe **byte a byte idéntico** al
  entregado; la tabla de §11 y la composición de códigos coinciden con el informe regenerado ✔.
- Hashes de los entregables como los cita §11: A `e89d942c…cbe395`, B `742e5529…c634e6`,
  C `1ee96ace…7d3be9`, reporte `14e78501…a9668` ✔.
- No re-verificado: tiempos de carga y tamaños de descarga (exigen recargar/descargar modelos;
  no intervienen en la decisión).

**D-1 = A se queda.** Los tres brazos dejan prácticamente el mismo ruido (A 97, B 95, C 101
RF sin asignar de 252) y el held-out no repite el orden de la muestra (A 7 de 37); B no
justifica 1.1 GB de descarga ni 18 s de carga. **D-2 = sin flip:** no se tocan `config.py`,
`.env.example` ni `.env`; el pin local `EMBEDDINGS_MODEL=all-mpnet-base-v2` sigue vigente.

**Cierre:** issue ✅ (autorizado por el responsable, 2026-12-13). F11-02 desbloqueado: corre
sobre las cachés de vectores del brazo A.
