# Fase 11 — Calibración de P3/P4 (embeddings y clustering HDBSCAN)

> **Estado:** 🟡 abierta (2026-12-10). Igual que F9/F10: este archivo es el **índice** de la
> fase; cada problema va en su propio `issue_f11-XX_<slug>.md` (plantilla de 12 secciones de
> `../Fase 9/fase9.md` §5) y se registra como fila en §3. **Nada de código sin issue ni fila**
> (hereda D-F9-1).
> **Fase anterior:** F10 — refinamiento de P1/P2; sigue 🟡 **en paralelo** con su único
> pendiente F10-06 (anclaje de P2, 🔲 programación por decidir). Las dos fases avanzan a la vez.
> **Ámbito:** P3 (embeddings) y P4 (clustering HDBSCAN). Calidad de P1/P2 → F10; operación,
> logs y arranque → F9.
> **Origen:** `../Fase 10/fase10.md` §7 (2026-12-10: «la fase de embeddings/P3-P4 se abre
> aparte»), advertencia #6 de `docs/pipeline_roadmap.md` (calibración de HDBSCAN pendiente) e
> issue GitHub #70 (reducir dimensionalidad de embeddings — diferida, D-F11-3).

---

## 1. Objetivo de la fase

Calibrar el espacio vectorial (P3) y el clustering (P4) con el método maduro de F10
(D-F10-2, evaluar antes de sustituir): banco offline sobre RF congelados → tabla → decisión
del responsable con la tabla en mano → held-out (US28) → default parametrizado con rollback →
regresión verde. La calibración corre 100 % LOCAL (sentence-transformers in-process, costo
cero); el pase con el proveedor de paga se reserva para justo antes de la prueba final
(D-F11-2).

## 2. Mapa de rutas: dónde vive cada cambio

Regla de despacho (hereda F10 §2 con la adición de esta fase):

| Tipo de cambio | Dónde va |
|---|---|
| Logs, trazabilidad, diagnóstico, arranque, observabilidad | Fase 9 (`issue_f9-XX`) |
| Calidad de P1/P2 (prompts, extracción) | Fase 10 (`issue_f10-XX`) — su fila F10-06 sigue viva |
| Calidad de P3/P4 (modelo de embeddings, parámetros de HDBSCAN) | Fase 11 (`issue_f11-XX`) — esta fase |
| Contratos del pipeline, RPC, `schema.sql` | La fase activa que lo necesite lo declara, coordina y cita el origen hacia atrás |
| Bug de una fase cerrada | Issue de la fase activa según su tipo; cita la fase de origen |

- Las fases 1–8 siguen cerradas: se citan (`archivo:línea`, `D-FN-x`), no se editan.
- Un issue de F11 puede tocar código de F9/F10 (p. ej. `startup_checks.py`) si lo declara en su
  tabla de archivos.

## 3. Registro de issues (tabla índice — fuente de verdad de la fase)

| ID | Problema | Issue | Prioridad | Estado | Creada | Cerrada |
|---|---|---|---|---|---|---|
| F11-01 | P3: modelo local de embeddings para un corpus en español — banco actual (`all-mpnet-base-v2`, entrenado en inglés) vs multilingües, con la métrica de efecto en P4 sobre los RF congelados (caché brazo A de F10-05, D-F11-4); cero llamadas al LLM; rollback = valor de `EMBEDDINGS_MODEL` | [issue_f11-01_modelo_embeddings_p3.md](issue_f11-01_modelo_embeddings_p3.md) | alta | ✅ cerrado (2026-12-13, revisión: parada 1 verificada contra el informe regenerado con `--report-only`; D-1 = A `all-mpnet-base-v2` se queda, D-2 = sin flip, ningún default movido) | 2026-12-10 | 2026-12-13 |
| F11-02 | P4: calibración HDBSCAN (`min_cluster_size`, `min_samples`) sobre los vectores del espacio elegido en F11-01 — sweep offline + auditoría humana de coherencia por muestreo + held-out US28; resuelve la advertencia #6 del roadmap | [issue_f11-02_calibracion_hdbscan_p4.md](issue_f11-02_calibracion_hdbscan_p4.md) | alta | 🟡 parada 1 en curso (2026-12-13): sweep de 21 configs sobre el brazo A y muestra de auditoría fijada (finalistas (2,1), (4,1), (3,1)); faltan veredictos del responsable, D-1/D-2 y held-out de la ganadora; ningún default movido | 2026-12-10 | — |

## 4. Decisiones de la fase

- **D-F11-1 — Calibración 100 % local (2026-12-10, responsable).** El banco y el sweep corren
  con sentence-transformers in-process (`EMBEDDINGS_PROVIDER=local`): iterar es gratis. Lo
  caro (API) queda reservado a la demo, ya calibrado.
- **D-F11-2 — Pase con el proveedor de paga: solo antes de la prueba final (2026-12-10,
  responsable).** Por ahora nada de paga. Cuando llegue la demo/prueba final — y solo
  entonces — se valida con vectores del proveedor externo (openai u otro): una pasada de
  embeddings de ~200 textos = centavos y el sweep re-corre en segundos. Los parámetros de
  HDBSCAN no transfieren entre espacios vectoriales, así que los defaults no se estrenan en
  la demo sin ese pase. El proveedor concreto queda por definir; el ítem vive en el
  semillero §5.
- **D-F11-3 — Reducción de dimensionalidad (GitHub #70) diferida (2026-12-10, responsable).**
  UMAP/PCA añade mecanismo (librería nueva, parámetros propios, costo de arranque) y solo se
  evalúa si el banco de F11-02 muestra un clustering insalvable (todo ruido / incoherente).
  Vive en el semillero §5 hasta entonces.
- **D-F11-4 — RF congelados del banco = caché del brazo A de F10-05 (2026-12-10).**
  `datasets/pyunml/eval_f10-05_A.json`: 4 documentos (U27, US21, US24, US28), P2 prompt v1
  (default actual), P1 v4, `qwen3.5:latest`, seed 20261208 — ya auditada humanamente en
  F10-05 (~164 RF). ~20 HU fuera por 4 lotes fallidos. Hace el banco reproducible sin pagar el
  LLM; el banco mide espacios de embeddings, no la corrida final del LLM.
- **D-F11-5 — Herencia del método.** D-F10-2 (evaluar antes de sustituir), D-F10-3 (el arranque
  paga el diseño: el modelo de embeddings carga en el arranque) y D-F10-4 (rollback por
  variable de entorno) aplican tal cual.

## 5. Semillero (pendientes sin issue; promocionan a §3 cuando maduren)

- **Reducción de dimensionalidad (#70)** — diferida por D-F11-3. Promociona solo si el banco
  de F11-02 muestra un clustering insalvable en el espacio elegido.
- **Pase con el proveedor de la demo** — decidido que corre SOLO antes de la prueba final o
  la demo (D-F11-2, 2026-12-10); promociona a issue cuando se acerque esa fecha (o se defina
  el proveedor): verificar los defaults sobre los vectores del proveedor de paga.
- La «guía de calidad de entrada» sigue madurando en el semillero de F10: es de P1/entrada, no
  de P3/P4.

## 6. Criterios de cierre de la fase

- [ ] Toda fila de §3 en ✅ o re-planificada con motivo en la fila.
- [ ] Semillero §5 vacío o cada ítem con destino explícito.
- [ ] D-F11-2 ejecutada: pase con el proveedor de la demo corrido antes del experimento
      final (o re-planificada con motivo, p. ej. «la demo también corre local»).
- [ ] `cierre_documental_fase11.md` con lo implementado, hallazgos y qué quedó abierto.
- [ ] Suite rápida y capas gated como las dejó la fase anterior, salvo lo añadido por issues
      cerrados de esta fase.

## 7. Estado de implementación

2026-12-10: fase abierta en la rama `inicio_fase11` (árbol limpio al partir). F11-01 y F11-02
redactados (🔲, programación por decidir); F11-02 arranca después de la parada 1 de F11-01
(el sweep corre sobre el espacio que allí se elija). Creada
`docs/calibracion_resultados/bitacora/p3.md` (`p4.md` ya existía vacía).
2026-12-10 (mismo día, responsable): F10-06 queda aparcada por falta de tiempo — F11 avanza
sin esperar esa corrida y F10 sigue 🟡 en paralelo; nada de paga por ahora (D-F11-2), el pase
con el proveedor de la demo se reserva para la prueba final. El implementador corre en
máquina propia (distinta de la del responsable): la caché de RF viaja fuera de git con su
sha256 (D-F11-4; instalación y entregables detallados en el issue F11-01 §1) y los artefactos
de la parada 1 regresan igual, para que la revisión pueda regenerar el informe con
`--report-only` en la máquina del responsable.
Nota operativa: el `.env` local pinea `EMBEDDINGS_MODEL`, `P4_MIN_CLUSTER_SIZE`,
`P4_MIN_SAMPLES` (entre otros)
con los valores actuales — tras cualquier flip de default, el responsable actualiza sus
pins; son valores operativos suyos y no se editan sin pedírselo.
Mapa de evidencias citables (afirmación → número → fuente → comando → commit):
[evidencias_fase11.md](evidencias_fase11.md) — se llena en la misma pasada del ✅ de cada
issue, junto con la fila §3.
2026-12-13: F11-01 cerrado en revisión (rama `revision_fase11`, commit `bad9fa4`): parada 1
verificada contra el informe regenerado con `--report-only` (informe idéntico, hashes y
conteos cotejados); D-1 = A (`all-mpnet-base-v2`) se queda y D-2 = sin flip, sin defaults
movidos. F11-02 desbloqueado: corre sobre las cachés del brazo A y queda listo para entregar
al implementador.
