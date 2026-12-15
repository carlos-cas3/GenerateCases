# Issue d-03 — Historial de resultados: fecha de término y página de Trazabilidad (nombre provisional)

> **Estado:** ✅ cerrado (2026-12-15; revisión de cierre del agente + revisión manual del responsable). Ver §13.
> **Rama:** `issue_d-01` — el .md se escribe aquí junto a d-01-v2/v3; d-03 es el siguiente número
> libre tras d-02, reservado por la rama `issue-innecestext` (verificado en el remoto el
> 2026-12-13). Implementar sobre esta rama o una que incluya d-01-v2 (de la que depende).
> **Numeración:** d-03 NO consume d-02. No es una iteración de d-01: es la vista de historial.
> El nombre «Trazabilidad» es provisional hasta que el responsable elija otro; vive en una
> constante para renombrarlo en un solo sitio.
> **Prioridad:** media-alta · **Depende de:** d-01-v2 (🟡; aporta `stageDetail.ts`, el modal por
> bloques y el pipeline horizontal) · **Tipo:** presentación + nueva vista (sin backend)
> **Nota de uso:** este issue es también la guía de la recolección hecha al redactarlo. §2 y las
> refs se verificaron sobre `issue_d-01` (commit `56a2106`) el 2026-12-13; si d-01-v2 cambia
> antes de implementar, los números de línea se desplazan y los archivos son los mismos. La
> página de Trazabilidad **NO es el pipeline de generación**: no usa `StageRail`, ni
> `ExecutionPipeline`, ni el modal por bloques. Es una ficha de resultados de solo lectura.
> Sin sistema de fases (convención del frontend, 2026-12-10): el estado vive solo en esta
> cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

El Historial deja de ser una segunda vista de seguimiento y pasa a ser la **presentación formal
de resultados**:

1. **Fecha de término.** La columna de fecha pasa de «Fecha de subida» a «Fecha de término»
   (`completed_at`), con «—» para las ejecuciones no terminadas y la fecha de subida como
   tooltip; el orden por defecto es por esa fecha, con los `null` al final.
2. **El ojo abre resultados, no pipeline.** `/history/:id` pasa a ser la página **Trazabilidad**
   (nombre provisional): una ficha de solo lectura con cabecera, tarjetas de resumen, advertencias
   por etapa, resultados agregados por etapa, modelo y, si falló, el motivo con su código.
3. **Se retira el pipeline vertical.** `/history/:id` deja de renderizar `ExecutionPipeline`
   (hoy duplica el seguimiento que vive en `/generation/:id`); `ExecutionDetailPage` y los
   componentes del pipeline vertical se eliminan. El pipeline se queda solo en Generación.

Con la API actual la ficha muestra **agregados** (resumen, advertencias y métricas por etapa);
las listas de HU/RF/clústeres/casos no se publican todavía y quedan fuera (§12). El backend y el
contrato no cambian.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (commit `56a2106`) el 2026-12-13.

### 2.1 El Historial lista «Fecha de subida» y su ojo abre un pipeline

- Columnas actuales: checkbox, Documento, **Fecha de subida**, Estado, HU, RF, CP, Clustering,
  Acciones (`ExecutionHistoryTableCard.tsx:86,311-314`); la celda de fecha pinta
  `record.uploadedAt` (`:456-464`).
- `uploadedAt` se alimenta de `created_at`: `toExecutionRecord` lo mapea así
  (`executionDetail.ts:5-16`); el registro no tiene fecha de término (`history/types.ts:3-15`).
- El ojo («Ver detalles») navega a `historyDetailPath` (`HistoryRoute.tsx:22`), que renderiza
  `ExecutionDetailPage`: cabecera + tarjeta de fallo + `ExecutionPipeline` vertical
  (`ExecutionDetailPage.tsx:9,111-132`). Es decir, otra vista de seguimiento, con polling
  (`useExecutionProgress.ts:21-50`), no una presentación de resultados.
- La página se anuncia como «busca, filtra, compara y administra» (`HistoryPage.tsx:132-137`)
  y la tarjeta invita a comparar/eliminar (`ExecutionHistoryTableCard.tsx:230`), no a leer
  resultados.

### 2.2 El dato de término existe y hoy se descarta

- El backend expone `completed_at` en las etapas y en la generación
  (`ai_service/schemas/generations.py:107,141`; `services/generations.py:69`) y `summary` en el
  listado y el detalle (`schemas/generations.py:111-137`; `services/generations.py:36,65,126-141`).
- El DTO del frontend ya trae `completed_at` (`generationDto.ts:40,72`) y `Generation` lo mapea
  (`generationMappers.ts:91,111`); el Historial no lo usa.
- `summary` es `null` hasta que el pipeline completa (`services/generations.py:36,65`); en el
  fixture fallido es `null` (`generation-failed-p4.json`), así que la ficha no debe inventar
  resultados para una ejecución fallida.
- Para las ejecuciones no terminadas (`pending`/`in_progress`) `completed_at` es `null`.

### 2.3 Lo que la API no publica: artefactos y traza fina

- Las tablas de resultados existen en el esquema (`backend/supabase/schema.sql:64-230`:
  `user_stories`, `functional_requirements`, `clusters`, `test_cases`, …) pero no hay endpoint
  que las publique: las rutas son `POST/GET/DELETE` de generaciones
  (`ai_service/api/routes/generations.py:25-88`) y el
  endpoint de eventos SSE responde 501 (`:79-85`).
- Por eso la ficha de Trazabilidad nace con agregados y advertencias. Prometer listas de HU, RF,
  clústeres o casos sería un issue de backend aparte (§12).
- La descarga del Historial sigue simulada (`historyService.ts:9-13,42-52`); su endpoint real es
  el issue #27 del repo (abierto), fuera de este issue.

### 2.4 Hallazgo de paso: el «Editar» del Historial no hace nada

- `HistoryRoute` solo conecta `onCompare` y `onView` (`HistoryRoute.tsx:15-26`); `onEdit` es
  opcional en la página (`HistoryPage.tsx:24-27`) y la tabla siempre pinta el botón y llama a
  `onEdit(record)` (`ExecutionHistoryTableCard.tsx:527-543`). El botón se ve activo y no tiene
  efecto. No se corrige aquí; se decide en §12 (conectarlo o retirarlo).

### 2.5 Sin runner de pruebas

`package.json` no tiene `test` (`package.json:6-11`) y no hay archivos `*.test.*`/`*.spec.*` en
el frontend (verificado). La evidencia es build + lint + checklist manual.

## 3. Objetivos medibles

1. La columna de fecha del Historial se llama «Fecha de término» y muestra `completed_at`;
   «—» si no terminó; tooltip «Subida el …»; orden por esa fecha (por defecto descendente) con
   los `null` al final en ambos sentidos.
2. `/history/:id` muestra la página «Trazabilidad» (nombre provisional), de solo lectura, con:
   cabecera (documento, estado, subida, término, duración, agrupación), tarjetas de resumen
   (HU, RF, clústeres, casos, unidades fallidas) cuando existen, advertencias por etapa,
   resultados agregados por etapa y modelo; si falló, mensaje y código del fallo.
3. `/history/:id` ya no muestra el pipeline vertical; el pipeline de etapas solo se ve en
   `/generation/:id`.
4. La página no es interactiva por etapa: sin carril, sin modal por bloques, sin polling nuevo
   (reutiliza `useExecutionProgress`, que se detiene en estados finales).
5. Para `pending`/`in_progress`: aviso «Aún no hay resultados» y sin tarjetas inventadas.
6. «Trazabilidad» vive en una constante (`TRACEABILITY_LABEL`) y está declarado como nombre
   provisional en esta cabecera.
7. `npm run lint` y `npm run build` verdes; el diff se limita a §6 y no toca los archivos de
   Generación (d-01-v3).

## 4. Alcance

DENTRO:

- `ExecutionRecord.completedAt`, mapeo desde `Generation.completedAt` y orden por esa fecha.
- Columna «Fecha de término» con tooltip de subida y orden con `null` al final.
- Página «Trazabilidad» de solo lectura en `/history/:id`, con las secciones de §5.
- Retiro de `ExecutionDetailPage`, `ExecutionPipeline` y `ExecutionProgressCard` (código muerto
  tras el cambio); el pipeline se queda en Generación.
- Copia del Historial orientada a resultados y etiqueta de la acción («Ver resultados»).
- Exportación de las funciones puras de `stageDetail.ts` desde el barrel de `generation` para
  que el Historial las reutilice sin tocar su lógica.

FUERA (NO hacerlo aquí; candidatos a d-04+ o a un issue de backend):

- Endpoints de artefactos (HU, RF, clústeres, casos y pasos). Sin ellos la ficha no puede
  mostrar listas; es un issue de backend aparte.
- Descarga real (sigue simulada; issue #27) y descarga desde la ficha de Trazabilidad.
- Unificar las etiquetas de estado: D-5 cerrada (opción A) e implementación en d-04; este issue
  mantiene las del Historial hasta que d-04 entre.
- Conectar o retirar el «Editar» del Historial (§12).
- Cambios en Generación (d-01-v3), comparación, métricas, backend, fixtures y `package.json`.

## 5. Diseño

### 5.1 Fecha de término (D-1)

- `history/types.ts`: `ExecutionRecord` gana `completedAt: string | null` (se conserva
  `uploadedAt` para el tooltip y el desempate); `SortKey` cambia `uploadedAt` por `completedAt`.
- `executionDetail.ts`: `completedAt: generation.completedAt ?? null` en `toExecutionRecord`.
- `constants.ts`: `DEFAULT_SORT = { key: "completedAt", direction: "desc" }` y
  `DEFAULT_DIRECTION.completedAt = "desc"`.
- `historyQuery.ts`: caso `completedAt` con un comparador que deja los `null` al final en ambos
  sentidos (mismo criterio que `compareNullable` para números, aplicado a ISO); el desempate
  estable sigue usando `uploadedAt`.
- Tabla: encabezado «Fecha de término» (`ExecutionHistoryTableCard.tsx:86`), celda con
  `completedAt ? formatDateTime(completedAt) : "—"` y `Tooltip` «Subida el …» sobre la celda;
  el orden por esa columna es el de por defecto. `changeSort` ya reinicia la página
  (`useHistoryQuery.ts:53-62`).
- No se añade una segunda columna de subida: la información queda en el tooltip.

### 5.2 Página «Trazabilidad» (D-2, nombre provisional D-4)

- **Ruta:** se conserva `/history/:id` (`ROUTES.historyDetail`); cambia el contenido, no la URL.
  El wrapper `ExecutionDetailRoute` deja de pasar `routePath` (la ficha no es una página de
  depuración) y monta `TraceabilityPage`.
- **Archivo nuevo:** `src/features/history/pages/TraceabilityPage.tsx`; el estado y la consulta
  salen de `useExecutionProgress` (misma gestión de 404/400 y de error de primera carga que hoy).
- **Solo lectura:** no hay acciones por etapa ni botones de editar/eliminar/descargar; solo
  «Volver al historial».
- **Secciones:**
  1. **Cabecera:** título de página `TRACEABILITY_LABEL`; documento; `StatusChip`; chip de
     agrupación semántica; «Subida el … · Terminada el …» (o «En curso»); duración total; ID en
     una línea de caption. Se retira «Ruta:» del encabezado actual
     (`ExecutionDetailHeader.tsx:47-50`).
  2. **Fallo:** si la generación falló, `ExecutionFailureCard` con mensaje, etapa y **código**
     (`error_code`); se añade `code?: string` a `ExecutionFailure`.
  3. **Resumen:** cinco tarjetas (HU, RF, clústeres, casos, unidades fallidas) desde `summary`.
     Si `summary` es `null`, se muestra «—» y la nota «La ejecución no publicó resumen.» (no se
     calculan métricas a partir de las etapas).
  4. **Advertencias:** agrupadas por etapa visible; por cada una, mensaje y código; si no hay,
     «Sin advertencias.». No se vuelca `runtime_info` crudo.
  5. **Resultados por etapa:** tabla de 6 filas (etapa, estado, duración y un resumen de
     `stageResults`: métricas «Etiqueta: valor», distribuciones «Etiqueta: n (p %)», barras
     «Etiqueta: total» y chips «Etiqueta: a, b»). Los estados vacíos usan `emptyStageText`
     (pendiente/en ejecución/omitida/fallida/completada sin métricas).
  6. **Modelo:** por etapa con modelo (`stageModel`): proveedor, modelo, versión del prompt,
     embeddings y algoritmo en su caso. Sin la tabla de `llm_runs` (eso es telemetría de
     ejecución, no resultado; sigue en el modal del pipeline).
- **Reutilización sin duplicar:** el barrel `src/features/generation/index.ts` exporta las
  funciones puras `stageResults`, `stageModel`, `emptyStageText`, `formatNumber` y
  `formatPrimitive` (y sus tipos `ResultSection`, `DetailField`, `FieldGroup`). No se cambia su
  lógica ni `StageDetailDialog`.
- **No terminadas:** si `status` es `pending`/`in_progress`, la página muestra la cabecera y el
  aviso «Aún no hay resultados. El seguimiento en vivo está en la vista de Generación.»; no pinta
  tarjetas ni tablas de resultados.
- **Fallidas:** la ficha muestra el fallo y los resultados disponibles de las etapas que sí
  completaron; no inventa el resumen ausente.

### 5.3 Retirar el pipeline vertical (D-3)

- Se elimina `components/ExecutionDetailPage.tsx` (reemplazado por `TraceabilityPage`).
- Se eliminan `src/features/generation/components/ExecutionPipeline.tsx` y
  `ExecutionProgressCard.tsx`, y sus exports del barrel (`features/generation/index.ts:6-7`).
  Único consumidor verificado: `ExecutionDetailPage` (grep).
- Se conservan `useExecutionProgress` (lo usan `ExecutionPage` y la ficha) y
  `ExecutionFailureCard` (lo reutiliza la ficha).
- Estos archivos figuraban en el «No tocar» de d-01-v2; aquí su retiro es deliberado y forma
  parte del alcance. No es una violación de aquel issue.

### 5.4 Nombre provisional y etiquetas (D-4, D-5)

- `TRACEABILITY_LABEL = "Trazabilidad"` en `history/constants.ts`; se usa en el H1 y en el
  subtítulo. Cuando el responsable elija el nombre definitivo, se cambia en un solo sitio.
- La acción de la fila pasa a «Ver resultados» (tooltip y `aria-label` «Ver resultados de
  <documento>, <fecha>»); no depende del nombre provisional.
- **D-5 (cerrada, opción A):** la unificación vive en d-04: chip «En espera / En ejecución /
  Completada / Fallida» (+ «Omitida» en etapas) y filtros «Todas / En espera / En ejecución /
  Completadas / Fallidas», desde una fuente única en `shared`. Este issue conserva las etiquetas
  actuales del Historial (`constants.ts:5-10`) hasta que d-04 se implemente; no se duplican los
  cambios aquí.
- Copia del Historial (`HistoryPage.tsx:132-137`, `ExecutionHistoryTableCard.tsx:230`):
  «Consulta los resultados de tus ejecuciones, compáralas y adminístralas.»

### 5.5 Decisiones cerradas (responsable, 2026-12-13)

| D | Decisión | Estado |
|---|---|---|
| D-1 | «Fecha de término» (`completed_at`) reemplaza a «Fecha de subida»; tooltip con la subida; orden con `null` al final | Cerrada |
| D-2 | `/history/:id` es la página «Trazabilidad», de solo lectura, sin pipeline vertical | Cerrada |
| D-3 | Se retiran `ExecutionDetailPage`, `ExecutionPipeline` y `ExecutionProgressCard`; el pipeline queda solo en Generación | Cerrada |
| D-4 | «Trazabilidad» es un nombre provisional, centralizado en `TRACEABILITY_LABEL` | Cerrada |
| D-5 | Etiquetas de estado: opción A (En espera / En ejecución / Completada / Fallida; filtros con plural) | Cerrada (responsable, 2026-12-13); se implementa en d-04 |
| D-6 | Listas de HU/RF/clústeres/casos en la ficha | Fuera: la API no las publica; issue de backend aparte |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `src/features/history/types.ts` | `completedAt: string \| null`; `SortKey` con `completedAt`; `ExecutionFailure.code?` |
| 2 | `src/features/history/utils/executionDetail.ts` | Mapea `completedAt`; propaga `errorCode` al fallo |
| 3 | `src/features/history/constants.ts` | `DEFAULT_SORT`/`DEFAULT_DIRECTION` por `completedAt`; `TRACEABILITY_LABEL` |
| 4 | `src/features/history/utils/historyQuery.ts` | Orden por `completedAt` con `null` al final |
| 5 | `src/features/history/components/ExecutionHistoryTableCard.tsx` | «Fecha de término», tooltip de subida y acción «Ver resultados» |
| 6 | `src/features/history/components/ExecutionDetailHeader.tsx` | Subida y término, duración; se retira «Ruta:» |
| 7 | `src/features/history/components/TraceabilityResults.tsx` | NUEVO: resumen, advertencias, resultados por etapa y modelo |
| 8 | `src/features/history/pages/TraceabilityPage.tsx` | NUEVO: ficha de solo lectura sobre `useExecutionProgress` |
| 9 | `src/features/history/components/ExecutionDetailPage.tsx` | ELIMINADO (lo reemplaza la ficha) |
| 10 | `src/features/history/components/ExecutionFailureCard.tsx` | Muestra el `code` del fallo cuando existe |
| 11 | `src/features/history/pages/HistoryPage.tsx` | Copia orientada a resultados |
| 12 | `src/features/history/index.ts` | Exporta `TraceabilityPage`; deja de exportar `ExecutionDetailPage` |
| 13 | `src/app/ExecutionDetailRoute.tsx` | Monta `TraceabilityPage`; deja de pasar `routePath` |
| 14 | `src/features/generation/index.ts` | Exporta las funciones puras de `stageDetail`; retira los exports del pipeline vertical |
| 15 | `src/features/generation/components/ExecutionPipeline.tsx` | ELIMINADO |
| 16 | `src/features/generation/components/ExecutionProgressCard.tsx` | ELIMINADO |

NO SE TOCA («No tocar»; romper cualquiera invalida la entrega):

- `src/features/generation/pages/GenerationPage.tsx`, `ExecutionPage.tsx`,
  `components/GenerationListCard.tsx` y `utils/generationListQuery.ts` (d-01-v3).
- `StageRail.tsx`, `StageDetailDialog.tsx`, `stageDetail.ts`, `stageUi.ts` y
  `stageRuntimeInfo.ts`: se reutilizan las funciones puras, no se editan.
- `src/app/paths.ts`, `src/app/routes.tsx`, `src/app/lazyRoutes.tsx`, `src/app/navigation.tsx`,
  `src/app/AppShell.tsx` (la URL de la ficha no cambia).
- `src/features/comparison/**`, `src/features/metrics/**`, `src/shared/**`.
- Backend completo, `docs/openapi.yaml`, `package.json`, `package-lock.json`, `.env` y fixtures
  de `__fixtures__/`.

## 7. Pruebas

No hay runner (§2.5). Evidencia: build + lint + checklist manual con la build de producción y
un mock de solo lectura de los fixtures (misma receta de d-01-v2 §7).

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual:

1. **Fecha de término:** la tabla muestra la fecha de término en las completadas y fallidas;
   una «En ejecución» muestra «—» y el tooltip «Subida el …». Ordenar por la columna: los
   «—» quedan al final en ascendente y descendente; por defecto, más reciente terminada primero.
2. **Ojo:** abre `/history/:id`; el H1 dice «Trazabilidad»; no hay botones de editar, eliminar
   ni descargar en la ficha; «Volver al historial» regresa a `/history`.
3. **Completada (fixture `generation-completed-clustering`):** cabecera con subida, término,
   duración y agrupación; cinco tarjetas de resumen; advertencias por etapa; tabla de 6 etapas
   con resultados; bloque de modelo. Sin carril, sin modal, sin JSON crudo.
4. **Fallida (fixture `generation-failed-p4`):** tarjeta de fallo con mensaje, etapa y código;
   resumen «—» si no hay `summary`; resultados de las etapas completadas; nada inventado.
5. **En ejecución / en cola:** aviso «Aún no hay resultados», sin tarjetas ni tablas.
6. **Sin pipeline vertical:** en `/history/:id` no aparece la lista vertical de etapas ni
   `ExecutionProgressCard`; `/generation/:id` conserva su carril horizontal y su modal.
7. **F5 y 404:** recargar `/history/:id` funciona; un id inexistente sigue mostrando «Ejecución
   no encontrada».
8. **Build:** verde; tabla de chunks antes/después en §13 (el chunk `history` crece con la ficha;
   el `generation` baja al retirar el pipeline vertical; el inicial no cambia).
9. **Alcance:** `git diff --stat` solo toca los archivos de §6; Generación intacta.

## 8. Decisiones abiertas

Ninguna: D-1…D-5 cerradas (§5.5). La unificación de etiquetas (D-5) se implementa en d-04, no
en este issue.

## 9. Riesgos

- **`completed_at` nulo:** es normal en cola/en ejecución y en caídas sin cierre; la tabla
  muestra «—» y ordena al final. No se infiere la fecha de término a partir de `created_at`.
- **`summary` nulo en fallidas:** las tarjetas muestran «—»; no se recalcula desde las etapas
  porque los agregados de `runtime_info` no son el resumen de negocio.
- **La ficha es más pobre que el pipeline para seguir una ejecución:** es intencional; el
  seguimiento vive en `/generation/:id` y la ficha solo presenta resultados.
- **Borrar el pipeline vertical:** verificado que su único consumidor es `ExecutionDetailPage`;
  el código queda en el historial de git si se necesita. `useExecutionProgress` y
  `ExecutionFailureCard` se conservan.
- **Ampliar el barrel de `generation`:** se exportan funciones puras ya probadas por la UI;
  no hay cambio de lógica. Si una rama paralela toca `stageDetail.ts`, el merge lo delata.
- **Cambiar el orden por defecto del Historial:** `changeSort` reinicia la página y el hook
  acota la página a la última existente; no quedan tablas vacías por un índice viejo.
- **El nombre provisional se filtra en la UI:** centralizado en `TRACEABILITY_LABEL`; el
  tooltip de la acción dice «Ver resultados» y no depende del nombre.
- **La descarga sigue simulada:** no se toca en este issue (issue #27, abierto).

## 10. Criterios de cierre

- [x] Objetivos §3 (1-7) verificados; evidencia en §13.
- [x] `npm run lint` y `npm run build` verdes; tabla de chunks en §13.
- [x] Diff acotado a §6; «No tocar» intacto (`git status` y `git diff --stat`).
- [x] Checklist §7 corrido con la build y el mock de fixtures.
- [x] La página no muestra «Ruta:», ni JSON crudo, ni el carril vertical.
- [x] Cabecera a 🟡 y §13 lleno (quien implementa).
- [ ] Revisión visual del responsable; solo él pasa a ✅ (nadie cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Fecha actual del Historial | `ExecutionHistoryTableCard.tsx:86,311-314,456-464` · `executionDetail.ts:5-16` · `history/types.ts:3-15,26-31` · `constants.ts:21,24` · `historyQuery.ts:85-91,99-105` |
| Ojo y detalle actual | `HistoryRoute.tsx:15-26` · `ExecutionDetailPage.tsx:9,111-132` · `useExecutionProgress.ts:21-50` · `ExecutionHistoryTableCard.tsx:510-526` |
| Datos de término y resumen | `ai_service/schemas/generations.py:107,111-137,141` · `ai_service/services/generations.py:36,65,69,126-141` · `generationDto.ts:40,68,72` · `generationMappers.ts:46-54,91,108,111` |
| Artefactos no publicados | `backend/supabase/schema.sql:64-230` · `ai_service/api/routes/generations.py:25-88,79-85` |
| Pipeline vertical | `ExecutionPipeline.tsx:1-40` · `ExecutionProgressCard.tsx:22,239` · `generation/index.ts:6-7` |
| Etiquetas | `constants.ts:5-11,14` · `generationListQuery.ts:17-22` |
| Hallazgo «Editar» | `HistoryRoute.tsx:15-26` · `HistoryPage.tsx:24-27` · `ExecutionHistoryTableCard.tsx:527-543` |
| Sin runner | `package.json:6-11` · 0 archivos `*.test.*`/`*.spec.*` |

## 12. Pendientes para la serie (d-04+ / backend; NO en este issue)

- **Backend:** endpoints de artefactos (HU, RF, clústeres, casos y pasos) para que la ficha
  pueda mostrar listas completas; hoy la API solo publica agregados. La descarga real es el
  issue #27 (abierto).
- Decidir el «Editar» del Historial: conectarlo a una edición real o retirar el botón (hoy no
  tiene handler).
- Implementar d-04 (etiquetas unificadas, opción A) después de este issue.
- Descargar desde la ficha de Trazabilidad (hoy solo se ve) y enlazar «Ir al seguimiento» para
  ejecuciones en curso.
- Nombre definitivo de la página cuando el responsable lo elija (una constante).
- Mostrar la telemetría de `llm_runs` en la ficha si se considera un resultado y no una traza.

## 13. Estado de implementación

🟡 Implementado el 2026-12-14 en `issue_d-01`; pendiente de la revisión visual del responsable.

### 13.1 Notas de implementación

- **Barrel de `generation`:** además de las funciones de §5.2 exporta `isRecord` y `toFields`
  (para aplanar el algoritmo de P4 sin duplicar etiquetas), `formatDuration` (duración total) y
  los tipos `ExecutionStage` y `GenerationSummary`. `stageDetail.ts` no se editó.
- **`ExecutionDetail`** gana `durationLabel`, que usa la cabecera.
- **Barras:** «Etiqueta: total» se muestra con su unidad: «Tamaño por clúster: 38 RF en total».
- **`TRACEABILITY_LABEL`** se usa solo en el H1. §5.4 pedía también el subtítulo, pero repetía la
  misma palabra justo debajo; ahí va el documento. **A confirmar por el responsable.**
- **Ejecución fallida:** las etapas que no llegaron a correr dicen «En espera» y «La etapa aún no
  publica resultados.»; es el estado que envía el backend y el texto de `emptyStageText`.
- La descripción de la tabla ya no dice que se comparan 2 ejecuciones del mismo documento (copia
  de §5.4); la regla se sigue mostrando al seleccionar.

### 13.2 Lint y build

Los tres issues (d-01-v3, d-03 y d-04) se implementaron juntos, en ese orden: la medición es del
conjunto. `npm run lint`: sin errores ni avisos. `npm run build`: verde, 842 módulos (antes 843).

| Chunk | Antes (kB / gzip) | Después (kB / gzip) |
|---|---|---|
| `index` (inicial) | 26,04 / 9,72 | 26,45 / 9,84 |
| `vendor-react` (inicial) | 312,54 / 98,70 | 312,54 / 98,70 |
| `vendor-mui` (inicial) | 397,08 / 122,95 | 397,07 / 122,95 |
| `generation` (async) | 33,60 / 10,01 | 28,16 / 8,77 |
| `GenerationsRoute` (async) | 7,00 / 2,85 | 6,36 / 2,60 |
| `history` (async) | 23,92 / 7,92 | 28,16 / 9,06 |
| `comparison` (async) | 19,77 / 6,46 | 19,77 / 6,46 |

Sin chunks nuevos.

### 13.3 Checklist §7

Chrome automatizado a 1366 px sobre la build de producción y un mock en memoria con los fixtures.
No se probó contra el backend real. Sin errores de consola.

| # | Resultado |
|---|---|
| 1 Fecha de término | ✅ «—» al final en ambos sentidos; descendente por defecto; tooltip «Subida el …» |
| 2 Ojo | ✅ H1 «Trazabilidad»; sin editar, eliminar ni descargar; vuelve a `/history` |
| 3 Completada | ✅ cabecera, 5 tarjetas, advertencias, 6 etapas y modelo; sin JSON crudo |
| 4 Fallida | ✅ mensaje, etapa y «Código: CLUSTERING_FAILED»; resumen «—» con su nota |
| 5 En ejecución / en cola | ✅ «Aún no hay resultados», sin tarjetas ni tablas |
| 6 Sin pipeline vertical | ✅ `/generation/:id` conserva su carril (el modal no se volvió a probar: no cambió) |
| 7 F5 y 404 | ✅ carga directa por URL; id inexistente → «Ejecución no encontrada» |
| 8 Build | ✅ §13.2 |
| 9 Alcance | ✅ solo los archivos de §6 (más los de d-01-v3 y d-04) |
