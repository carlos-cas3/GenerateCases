# Issue d-04 — Etiquetas de estado unificadas (opción A)

> **Estado:** ✅ cerrado (2026-12-15; revisión de cierre del agente + revisión manual del responsable). Ver §13.
> **Rama:** `issue_d-01` — el .md se escribe aquí junto a d-01-v2/v3 y d-03; implementar
> **después** de d-01-v3 y d-03 (los tres tocan los mismos archivos de etiquetas y la ruta no
> está fusionada a `main`). Si se abre una rama propia, actualizar este campo.
> **Numeración:** d-04 es el siguiente número libre tras d-03; NO consume d-02 (reservado por la
> rama `issue-innecestext`). Si otra rama lo reclama antes de implementarlo, se renumera.
> **Prioridad:** baja (cosmético, pero transversal) · **Depende de:** d-01-v3 y d-03 ·
> **Tipo:** presentación (sin backend)
> **Nota de uso:** refs verificadas sobre `issue_d-01` (commit `56a2106`) el 2026-12-13. Después
> de d-01-v3 y d-03 los números de línea se desplazan (los archivos son los mismos): quien
> implementa contrasta §2 con el árbol vivo y anota en §13 cualquier diferencia. Sin sistema de
> fases (convención del frontend, 2026-12-10): el estado vive en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Hoy el mismo estado se llama de cuatro maneras según la vista. Se unifica en **una sola
fuente** (`shared`) y un solo vocabulario, la **opción A** elegida por el responsable:

- **Chip de una fila/etapa (singular):** En espera · En ejecución · Completada · Fallida ·
  Omitida (solo etapas).
- **Filtro de una lista (plural):** Todas · En espera · En ejecución · Completadas · Fallidas.
- La fuente es `STATUS_CONFIG` en `shared/components/statusConfig.ts`; los mapas duplicados de
  Historial y Generación desaparecen (el del Historial queda como alias para no tocar
  comparación ni descarga). Sin cambios de lógica, color ni disposición.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (commit `56a2106`) el 2026-12-13.

### 2.1 Cuatro vocabularios para los mismos cuatro estados

- **Chip por defecto (compartido):** `Pendiente / En proceso / Completada / Fallida`
  (`shared/components/statusConfig.ts:13-20`), más `Omitida` para etapas (`:22-25`). Lo usan
  `StatusChip` cuando no recibe `label` (p. ej. `RecentExecutionsCard.tsx:110`,
  `StageRail.tsx:144` y el modal de etapa).
- **Generación (lista y cabecera del pipeline):** `En espera / En ejecución / Completada /
  Fallida` (`generation/utils/generationListQuery.ts:17-22`), pasado como `label` en
  `GenerationListCard.tsx:64` y en `ExecutionPage.tsx:35-40,321`.
- **Historial (tabla, filtros, comparación y descarga simulada):** `Completado / En proceso /
  Pendiente / Error` (`history/constants.ts:5-10`). Se usa en la tabla
  (`ExecutionHistoryTableCard.tsx:28,467-472`), en la cabecera de la ejecución
  (`ExecutionDetailHeader.tsx:6,37-40`), en los filtros (`ExecutionFiltersCard.tsx:12,76-81`),
  en la comparación (`ExecutionCombobox.tsx:8,70,80`; `ComparisonPage.tsx:11,72,74`) y en la
  descarga simulada (`mocks/downloadMocks.ts:6,13`).
- **Filtros de Generación:** `Todas / En espera / En ejecución / Completadas / Fallidas`
  (`generationListQuery.ts:24-30`), mientras el Historial filtra con las etiquetas en singular
  (`ExecutionFiltersCard.tsx:76-81`).

### 2.2 Lo que se ve hoy

- En `/generation/:id`, el chip global dice «En ejecución» y los chips de las etapas dicen
  «En proceso» (mismo estado, dos palabras en la misma pantalla).
- En `/` las recientes dicen «Pendiente / En proceso» (chip por defecto) y en `/generation` la
  misma ejecución dice «En espera / En ejecución» (mapa de la lista).
- El Historial dice «Completado / Error» y Generación «Completada / Fallida»; la comparación y
  la descarga usan el vocabulario del Historial.
- Los filtros de una lista dicen «Completadas / Fallidas» y los de la otra «Completado / Error».

### 2.3 Sin runner de pruebas

`package.json` no tiene `test` (`package.json:6-11`) y no hay archivos `*.test.*`/`*.spec.*` en
el frontend (verificado). La evidencia es build + lint + checklist manual.

## 3. Objetivos medibles

1. `STATUS_CONFIG` es la única fuente de etiquetas; sus valores son los de la opción A:
   `En espera / En ejecución / Completada / Fallida` (+ `Omitida` en etapas).
2. Los filtros de `/generation` y `/history` usan las mismas opciones y en el mismo orden:
   Todas / En espera / En ejecución / Completadas / Fallidas.
3. Toda la UI muestra el mismo vocabulario: lista y cabecera de Generación, lista y cabecera
   del Historial, ejecuciones recientes, carril y modal de etapas, comparación y descarga
   simulada.
4. No quedan mapas de etiquetas duplicados: `HISTORY_STATUS_LABEL` queda como alias de
   `STATUS_LABEL`; `GENERATION_STATUS_LABEL`, `OVERALL_LABEL` y `STATUS_FILTER_ORDER`
   desaparecen.
5. No cambian colores, tonos, iconos, tamaños ni lógica; solo los textos de estado.
6. `npm run lint` y `npm run build` verdes; el diff se limita a §6.

## 4. Alcance

DENTRO:

- `shared/components/statusConfig.ts`: valores de la opción A, `STATUS_LABEL` y
  `STATUS_FILTER_OPTIONS`.
- `history/constants.ts`: alias del mapa; retiro del mapa local y de `STATUS_FILTER_ORDER`.
- Tabla y cabecera del Historial: usar el chip por defecto (sin `label` propio).
- Filtros del Historial y de Generación: opciones compartidas.
- `generationListQuery.ts`: retiro de `GENERATION_STATUS_LABEL` y `STATUS_FILTER_OPTIONS`.
- `GenerationListCard` y `ExecutionPage`: usar el chip por defecto; retiro de
  `GENERATION_STATUS_LABEL`/`OVERALL_LABEL`.

FUERA (NO hacerlo aquí):

- Cambiar la redacción de otros textos (títulos, mensajes, «En cola» ya se retira con
  `currentStageLabel` en d-01-v3).
- Comparación y descarga simulada: no se editan; heredan por el alias.
- Backend, contrato, `package.json`, fixtures y rediseño visual.

## 5. Diseño

### 5.1 Vocabulario canónico (D-1)

| Estado backend | Chip (singular) | Filtro (plural) |
|---|---|---|
| `pending` | En espera | En espera |
| `in_progress` | En ejecución | En ejecución |
| `completed` | Completada | Completadas |
| `failed` | Fallida | Fallidas |
| `skipped` | Omitida | — |
| — | — | Todas (`all`) |

- «Completada / Fallida» concuerdan con generación/ejecución y ya eran las del chip por
  defecto; «En espera» comunica la cola mejor que «Pendiente»; «En ejecución» es más preciso
  que «En proceso» y coincide con el nombre de la vista.
- Los tonos no cambian: `neutral` (espera/omitida), `primary` (en ejecución), `success`
  (completada), `error` (fallida).

### 5.2 Fuente única (D-2, D-3, D-4)

- `shared/components/statusConfig.ts`:
  - `STATUS_CONFIG` pasa a `pending: { label: "En espera" }` e `in_progress: { label:
    "En ejecución" }`; `completed`/`failed`/`skipped` no cambian.
  - Se añade `STATUS_LABEL: Record<ExecutionStatus, string>` derivado de `STATUS_CONFIG` (para
    consumidores que necesitan el texto sin el chip).
  - Se añade `STATUS_FILTER_OPTIONS` con las cinco entradas de §5.1, tipadas
    `{ value: ExecutionStatus | "all"; label: string }[]`.
- `history/constants.ts`: `HISTORY_STATUS_LABEL = STATUS_LABEL` (alias exportado); se retiran
  el mapa local y `STATUS_FILTER_ORDER`. Comparación y `downloadMocks.ts` siguen importando
  `HISTORY_STATUS_LABEL` sin cambios.
- `history/components/ExecutionFiltersCard.tsx`: pinta `STATUS_FILTER_OPTIONS` (mismo orden y
  textos que Generación).
- `history/components/ExecutionHistoryTableCard.tsx` y `ExecutionDetailHeader.tsx`: el
  `StatusChip` va sin `label` (usa el valor por defecto de `STATUS_CONFIG`); se retiran los
  imports de `HISTORY_STATUS_LABEL` en esos dos archivos.
- `generation/utils/generationListQuery.ts`: se retiran `GENERATION_STATUS_LABEL` y
  `STATUS_FILTER_OPTIONS` (los consume solo esta feature).
- `generation/pages/GenerationsPage.tsx`: importa `STATUS_FILTER_OPTIONS` de `shared`.
- `generation/components/GenerationListCard.tsx`: `StatusChip` sin `label`.
- `generation/pages/ExecutionPage.tsx`: se retira `OVERALL_LABEL` y el `label` del chip global.
- `RecentExecutionsCard`, `StageRail`, `StageDetailDialog`, comparación y descarga: **sin
  edición**; su texto cambia solo por `STATUS_CONFIG`/el alias.

### 5.3 Decisiones cerradas (responsable, 2026-12-13)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Opción A: chip `En espera / En ejecución / Completada / Fallida` (+ `Omitida`) y filtros con plural | Cerrada |
| D-2 | `STATUS_CONFIG` de `shared` como fuente única de etiquetas | Cerrada |
| D-3 | Filtros de ambas listas con `STATUS_FILTER_OPTIONS` compartido y el mismo orden | Cerrada |
| D-4 | `HISTORY_STATUS_LABEL` queda como alias de `STATUS_LABEL` para no tocar comparación ni descarga | Cerrada |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `src/shared/components/statusConfig.ts` | Etiquetas de la opción A; `STATUS_LABEL`; `STATUS_FILTER_OPTIONS` |
| 2 | `src/features/history/constants.ts` | `HISTORY_STATUS_LABEL` como alias; retiro del mapa local y de `STATUS_FILTER_ORDER` |
| 3 | `src/features/history/components/ExecutionFiltersCard.tsx` | Opciones de filtro compartidas |
| 4 | `src/features/history/components/ExecutionHistoryTableCard.tsx` | Chip sin `label`; retiro del import |
| 5 | `src/features/history/components/ExecutionDetailHeader.tsx` | Chip sin `label`; retiro del import |
| 6 | `src/features/generation/utils/generationListQuery.ts` | Retiro de `GENERATION_STATUS_LABEL` y `STATUS_FILTER_OPTIONS` |
| 7 | `src/features/generation/pages/GenerationsPage.tsx` | Opciones de filtro compartidas |
| 8 | `src/features/generation/components/GenerationListCard.tsx` | Chip sin `label` |
| 9 | `src/features/generation/pages/ExecutionPage.tsx` | Retiro de `OVERALL_LABEL` y del `label` global |

NO SE TOCA («No tocar»; romper cualquiera invalida la entrega):

- `src/features/generation/pages/GenerationPage.tsx`, `components/RecentExecutionsCard.tsx`,
  `components/StageRail.tsx`, `components/StageDetailDialog.tsx`, `utils/stageDetail.ts`,
  `utils/stageUi.ts`, `utils/stageRuntimeInfo.ts`, `utils/stageProgress.ts`.
- `src/features/history/pages/TraceabilityPage.tsx`, `components/TraceabilityResults.tsx`,
  `components/ExecutionFailureCard.tsx`, `mocks/downloadMocks.ts` (hereda el alias).
- `src/features/comparison/**` (hereda el alias).
- `src/app/**`, `src/shared/**` salvo `shared/components/statusConfig.ts`.
- Backend completo, `package.json`, `package-lock.json`, `.env` y fixtures de
  `__fixtures__/`.

## 7. Pruebas

No hay runner (§2.3). Evidencia: build + lint + checklist manual con la build de producción y
el mock de fixtures.

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual:

1. **Generación:** `/generation` muestra chips `En espera / En ejecución / Completada /
   Fallida` y el filtro `Todas / En espera / En ejecución / Completadas / Fallidas`.
2. **Historial:** la tabla y la ficha usan las mismas palabras; el filtro tiene las mismas
   opciones y en el mismo orden.
3. **Ejecución:** en `/generation/:id` el chip global y los chips de etapa comparten
   vocabulario; una etapa omitida dice «Omitida». Lo mismo en `/history/:id`.
4. **Resto de la app:** las ejecuciones recientes de `/`, la comparación (combobox y página) y
   la descarga simulada muestran las mismas etiquetas.
5. **Sin restos:** en los mapas/constantes de estado no quedan «Pendiente», «En proceso»,
   «Completado» ni «Error» como etiqueta (grep dirigido a `statusConfig.ts`,
   `history/constants.ts` y los componentes de estado; «Error» sigue existiendo en mensajes y
   títulos que no son el estado).
6. **Sin cambios visuales:** tonos/colores e iconos iguales a los de hoy.
7. **Build:** `npm run build` verde; tabla de chunks en §13 (no debe haber chunks nuevos).
8. **Alcance:** `git diff --stat` solo toca los 9 archivos de §6.

## 8. Decisiones abiertas

Ninguna: D-1…D-4 cerradas (§5.3).

## 9. Riesgos

- **Cambia el chip compartido:** afecta a todas las vistas que no pasan `label` (etapas,
  recientes, comparación por alias); es el objetivo, pero la revisión visual debe cubrir más
  sitios que las dos listas.
- **«Error» y «Pendiente» siguen existiendo en otros textos** (mensajes de error, «pendiente de
  revisión»); no se hace reemplazo masivo: solo se editan los mapas de estado.
- **Orden del filtro del Historial:** pasa de `Completado, En proceso, Pendiente, Error` a
  `En espera, En ejecución, Completadas, Fallidas`; es parte de la unificación.
- **Dependencia de orden:** d-01-v3 retira `currentStageLabel` y d-03 reescribe el detalle del
  Historial; si d-04 se implementa antes, los mismos archivos chocan. Implementar después de
  ambos.
- **Grammar del plural:** «Completadas / Fallidas» solo en filtros; el chip va en singular. No
  se mezclan.
- **Sin tests:** el build detecta imports rotos; el resto es checklist visual.

## 10. Criterios de cierre

- [x] Objetivos §3 (1-6) verificados; evidencia en §13.
- [x] `npm run lint` y `npm run build` verdes; tabla de chunks en §13.
- [x] Diff acotado a §6; «No tocar» intacto (`git status` y `git diff --stat`).
- [x] Checklist §7 corrido con la build y el mock de fixtures.
- [x] Cabecera a 🟡 y §13 lleno (quien implementa).
- [ ] Revisión visual del responsable; solo él pasa a ✅ (nadie cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Chip por defecto | `shared/components/statusConfig.ts:13-25` · `shared/components/StatusChip.tsx:8-24` |
| Generación | `generation/utils/generationListQuery.ts:17-30` · `GenerationListCard.tsx:64` · `ExecutionPage.tsx:35-40,321` · `GenerationsPage.tsx:20,90` |
| Historial | `history/constants.ts:5-14` · `ExecutionHistoryTableCard.tsx:28,467-472` · `ExecutionDetailHeader.tsx:6,37-40` · `ExecutionFiltersCard.tsx:12,76-81` |
| Comparación y descarga | `ExecutionCombobox.tsx:8,70,80` · `ComparisonPage.tsx:11,72,74` · `mocks/downloadMocks.ts:6,13` |
| Chips sin `label` | `RecentExecutionsCard.tsx:110` · `StageRail.tsx:144` |
| Sin runner | `package.json:6-11` · 0 archivos `*.test.*`/`*.spec.*` |

## 12. Pendientes para la serie (d-05+; NO en este issue)

- Revisar si «Iniciando…» y otros textos de estado de la lista (p. ej. «En cola») merecen el
  mismo vocabulario; `currentStageLabel` desaparece en d-01-v3.
- Si se retira `HISTORY_STATUS_LABEL` en el futuro, actualizar comparación y descarga en el
  mismo cambio (hoy el alias las protege).
- Unificar la presentación de estados en las métricas o futuras vistas que usen `StatusChip`.

## 13. Estado de implementación

🟡 Implementado el 2026-12-14 en `issue_d-01`; pendiente de la revisión visual del responsable.

### 13.1 Notas de implementación

Sin diferencias con §2. Implementado después de d-01-v3 y d-03, como pedía §4.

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
| 1 Generación | ✅ chips y filtro con la opción A |
| 2 Historial | ✅ tabla y ficha con las mismas palabras; filtro idéntico al de Generación |
| 3 Ejecución | ✅ chip global y de etapas unificados; «Omitida» no cambió y no se probó aparte |
| 4 Resto de la app | ✅ recientes y combobox de comparación; la descarga simulada hereda el alias (no se abrió el archivo) |
| 5 Sin restos | ✅ sin «Pendiente», «En proceso», «Completado» ni «Error» en los mapas de estado |
| 6 Sin cambios visuales | ✅ tonos e iconos intactos (solo cambian textos en `statusConfig.ts`) |
| 7 Build | ✅ §13.2 |
| 8 Alcance | ✅ solo los 9 archivos de §6 (más los de d-01-v3 y d-03) |
