# Issue d-16 — Resultados: columna «Duración» en la tabla de generaciones

> **Estado:** ✅ implementado y cerrado el 2026-12-23 en la rama `issue_d-15_d-16` (base `main`
> `6c130b4`), PR #163; revisión OK del responsable. Evidencia en §13 y §13.4.
> **Rama:** este .md y la implementación viven en `issue_d-15_d-16`, empujada a
> `origin/issue_d-15_d-16` (PR #163 → `main`); la rama contiene d-16, d-15 y los ajustes de
> revisión. El .md se redactó en `docs/issues-d-15-a-d-18` (PR #157); al mergear #163 queda la
> versión de `main`.
> **Numeración:** d-16. **NO consume** d-15, d-17 ni d-18 (redactados en esta misma tanda);
> d-19 y d-20 ya están en `main`; el siguiente libre es d-21. Comprobado el 2026-12-23 en todas
> las ramas remotas (`git ls-tree --name-only origin/<rama> frontend/docs/issues/`) y en GitHub
> (`gh issue list -R carlos-cas3/GenerateCases --state all`): d-16 solo está en
> `docs/issues-d-15-a-d-18` y ninguna rama trae su implementación.
> Relacionado en GitHub: **#104** (OPEN, «En la vista de historial de ejecuciones, agregar una
> columna de duración»). Se interpreta «historial de ejecuciones» como la tabla de **Resultados**
> (`/results`, `ExecutionHistoryTableCard`), que es la que lista las generaciones/ejecuciones
> con su fecha de término y estado; la misma columna en «Historial de generaciones»
> (`/generations`) queda fuera y anotada en §12.
> **Prioridad:** baja-media · **Depende de:** d-20 ✅ (DataTable ya en `main`; la columna es una
> entrada más de `columns`) y nada funcional nuevo (el backend ya devuelve
> `started_at`/`completed_at` y el frontend ya tiene `formatDuration`) · **Tipo:** frontend
> (columna en la configuración de `DataTable`, mapeo de dato y tests); sin backend, sin
> contrato, sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección refrescada contra `main` `8810ebc` el 2026-12-23
> (con d-19 y d-20). Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide (p. ej. cambian las columnas o el tipo `ExecutionRecord`), lo anota en §13 y lo
> consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones del responsable fijadas (2026-12-23):** **D-1** la columna «Duración» es
> ordenable por duración en ms (desc por defecto; filas sin duración al final; el orden por
> defecto de la vista no cambia) · **D-2** muestra la misma «Duración total» que el detalle de
> la generación (`startedAt → completedAt` con `formatDuration`) · **D-3** va entre «Fecha de
> término» y «Estado», alineada a la derecha y con cifras tabulares, sin Tooltip.

## 1. Qué hay que hacer (resumen ejecutivo)

Añadir a la tabla de **Resultados** (`/results`) una columna **«Duración»** que muestre cuánto
tardó cada generación desde su inicio (`started_at`) hasta su término (`completed_at`), con el
mismo formato legible que ya usa la vista de ejecución («850 ms», «12 s», «2 min 5 s»,
`formatDuration`). Cuando la generación aún no termina o falta alguna de las dos marcas, la
celda muestra «—», igual que el resto de celdas sin dato.

El dato no está hoy en la tabla porque `ExecutionRecord` no guarda `startedAt` y
`toExecutionRecord` lo descarta (`history/utils/executionDetail.ts:5-17`), aunque la API sí lo
devuelve y el mapper de `Generation` ya lo conserva (`Generation.startedAt`,
`generationMappers.ts:93,114-115`). El cambio es: agregar `startedAt` al registro, mapearlo y
pintar/sortear una columna más. Sin cambios de backend ni de contrato.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `8810ebc` el 2026-12-23 (con d-19 y d-20 ya integrados).

### 2.1 La tabla de Resultados y sus columnas

- La tabla es la `DataTable` compartida (`ExecutionHistoryTableCard.tsx:287-321`) con columnas
  declaradas en `COLUMNS` (`ExecutionHistoryTableCard.tsx:74-130`): Documento, Fecha de término
  (`completedAt`, con Tooltip «Subida el…», `:82-92`), Estado (`:93-97`), HU (`:98-106`), RF
  (`:107-115`), CP (`:116-124`) y Clustering (`:125-129`); la `DataTable` añade la columna de
  selección si hay `selection` (`:296-300`) y la de Acciones si hay `actions` (`:301-304`), y
  calcula el total de columnas (`DataTable.tsx:215`) para el skeleton (`:241-250`) y el
  `colSpan` del estado vacío (`:252-258`). No hay `COLUMN_COUNT`, `SORTABLE` ni `SortableHeader`
  propios: d-20 los retiró.
- Las columnas con `sortKey` (documento `:78`, fecha `:85`, hu `:102`, rf `:111`, cp `:120`) son
  ordenables; `DataTable` pinta la cabecera con `TableSortLabel` (`DataTable.tsx:113-156`) cuando
  recibe `sort` (la card lo pasa en `:295`). El orden se resuelve en `useHistoryQuery` →
  `sortRecords` (`historyQuery.ts:50-111`), con `SortKey` en `history/types.ts:28-33` y
  `DEFAULT_DIRECTION` en `history/constants.ts:17-23`.
- Las filas se alimentan de `historyService.listExecutions` (`historyService.ts:18-26`), que
  pide `GET /generations?limit=100` y convierte cada `Generation` con `toExecutionRecord`
  (`history/executionDetail.ts:5-17`). `ExecutionRecord` (`history/types.ts:3-17`) tiene
  `uploadedAt` (= `createdAt`), `completedAt` y conteos, pero **no** `startedAt`.
- La fecha de término que se pinta está en la celda de la columna `date`
  (`ExecutionHistoryTableCard.tsx:87-91`, con `Tooltip` `describeChild`); los conteos usan
  `count(value) => value ?? "—"` (`:58`) con alineación derecha y `numericCell`
  (`:72,103-104,112-113,121-122`).

### 2.2 El dato de tiempo ya existe

- La API devuelve `started_at` y `completed_at` por generación (`Generation` en
  `backend/ai_service/schemas/generations.py:130-143`); `GenerationDto` los tipa
  (`generationDto.ts:39-40,71-72`) y `mapGeneration` los mapea a `Generation.startedAt` /
  `Generation.completedAt` (`generationMappers.ts:108-115`), también en el listado
  (`generationService.ts:105-115` llama a `mapGeneration` por ítem).
- `formatDuration(startedAt, completedAt)` (`generationMappers.ts:37-47`, exportado por
  `generation/index.ts:11`) devuelve `undefined` si falta una marca, si el orden es inválido
  o si el parseo no es finito; si no, «850 ms», «12 s» o «2 min 5 s».
- La vista de ejecución ya muestra «Duración total» con ese mismo cálculo:
  `ExecutionPage.tsx:448` (`formatDuration(generation.startedAt ?? null, generation.completedAt
  ?? null)`) y `:328-330`; las etapas muestran su `durationLabel` (`StageRail.tsx:146-149`,
  `StageDetailDialog.tsx:305`).
- `historyService.downloadExecutions` sigue siendo el mock de d-13; no depende de esta
  columna.

### 2.3 Restricciones del repo que la implementación debe respetar

- **Tests y cobertura:** vitest con umbrales globales 95/90/95/95
  (`frontend/vitest.config.ts:10-29`); CI `Frontend CI/CD` corre `lint`, `build`,
  `perf:check` y `test:coverage` (`.github/workflows/frontend-ci.yml:52-65`).
- **Presupuesto:** 250 kB gzip inicial / 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-34`); no añadir librerías de fechas: se reutiliza
  `formatDuration`.
- **Sin backend:** el contrato ya expone los campos; no se toca `openapi.yaml`.

## 3. Objetivos medibles

1. `ExecutionRecord` incluye `startedAt: string | null` y `toExecutionRecord` lo mapea desde
   `Generation.startedAt`; los fixtures/tests que construyen `ExecutionRecord` se actualizan.
2. La tabla de Resultados muestra la columna «Duración» (encabezado visible y accesible) entre
   «Fecha de término» y «Estado», con el valor `formatDuration(record.startedAt,
   record.completedAt) ?? "—"` en cada fila; alineada a la derecha y con cifras tabulares.
3. Filas sin `startedAt` o sin `completedAt` (en cola, en ejecución, cancelando, o fallo
   anterior al arranque) muestran «—» sin lanzar.
4. La columna es ordenable por duración en ms (asc/desc, con las filas sin duración al final,
   coherente con `compareNullable`); el orden por defecto de la vista no cambia
   (`completedAt` descendente).
5. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde, con tests nuevos de tabla, mapeo y orden.

## 4. Alcance

**Dentro**

- `ExecutionRecord` + `toExecutionRecord` (+ fixtures de `history/**`).
- `ExecutionHistoryTableCard`: nueva entrada en `COLUMNS` (`:74-130`) con celda y
  `sortKey: "duration"` (la cabecera ordenable la pinta `DataTable` con `sort`; sin Tooltip,
  D-3); sin `COLUMN_COUNT` ni `colSpan` manuales: `DataTable` los calcula
  (`DataTable.tsx:215,241-258`).
- `SortKey` + `DEFAULT_DIRECTION` + `sortRecords` para la columna ordenable (D-1, §5.3).
- Utilidad pura para la duración en ms (para ordenar) y su test; tests de celda y de la tabla.
- Textos/aria en español.

**Fuera**

- Backend, contrato, `openapi.yaml`, `schema.sql`.
- Añadir la columna al «Historial de generaciones» (`/generations`, `GenerationListCard`) o a
  la tabla de recientes de Nueva generación; si el responsable también la quiere allí, va como
  pendiente de serie (§12).
- Mostrar tiempo transcurrido en vivo para generaciones activas (se muestra «—»; un contador
  en vivo exigiría tick y no se pide).
- Cambiar el formato de fecha existente, la zona horaria o el Tooltip «Subida el…».
- Tocar d-13 (descarga simulada), d-15 (botones de lote) o d-14 (atajos).

## 5. Diseño

### 5.1 Dato y formato

- `history/types.ts`: añadir a `ExecutionRecord`
  ```ts
  /** ISO string; `null`/ausente = la generación aún no arranca o el backend no lo dio. */
  startedAt: string | null;
  ```
  (mismo estilo que `completedAt`).
- `history/utils/executionDetail.ts`: en `toExecutionRecord`, añadir
  `startedAt: generation.startedAt ?? null` junto a `completedAt`.
- **Qué duración se muestra (D-2):** exactamente la misma «Duración total» que muestra el
  detalle de la generación (`ExecutionPage.tsx:448`): `startedAt → completedAt` con
  `formatDuration`; no `uploadedAt → completedAt` (que incluiría la cola). El issue solo la hace
  visible también en la lista de Resultados. `formatDuration` devuelve `undefined` si falta
  alguna marca o el resultado es inválido → celda «—».
- **Formato:** se reutiliza `formatDuration` de `@/features/generation` (importar por su
  índice público; ya lo usan `history/**` para otros tipos). No reformatear manualmente ni
  añadir dependencias.

### 5.2 Columna en la tabla

- Orden de columnas (D-3): Documento · Fecha de término · **Duración** · Estado · HU · RF ·
  CP · Clustering · Acciones (entrada nueva en `COLUMNS` entre la fecha `:82-92` y el estado
  `:93-97`; el checkbox de selección y la columna Acciones los coloca `DataTable`).
- Encabezado: la entrada de `COLUMNS` con `header: "Duración"` y `sortKey: "duration"` (D-1);
  `DataTable` pinta `TableSortLabel` en las columnas con `sortKey` cuando recibe `sort`
  (`DataTable.tsx:113-156`, ya pasado en `:295`). `aria`/texto visible en español; sin
  abreviatura.
- Celda: `align: "right"`, `cellSx: numericCell` (tabular-nums), texto
  `formatDuration(record.startedAt, record.completedAt) ?? "—"`. Sin Tooltip (D-3): la celda
  solo muestra el texto de la duración o «—».
- No hay `COLUMN_COUNT` que actualizar: `DataTable` cuenta las columnas
  (`DataTable.tsx:215`) y el skeleton (`:241-250`) y el `colSpan` del vacío (`:252-258`) lo
  heredan. Ajustar `minWidth` de la tabla si hace falta para que no aparezca scroll horizontal
  en escritorio (hoy 960 px, `ExecutionHistoryTableCard.tsx:289`).

### 5.3 Orden por duración (D-1, fijada por el responsable el 2026-12-23)

- `history/types.ts`: añadir `"duration"` a `SortKey`.
- `history/constants.ts`: `DEFAULT_DIRECTION.duration = "desc"` (duración mayor primero, como
  los conteos).
- `history/utils/historyQuery.ts`: nuevo caso en `sortRecords` que compare la duración en ms
  de ambas filas; `null` (sin duración) va al final en ambos sentidos, coherente con
  `compareNullable`. Para no duplicar la lógica de parseo, extraer un helper puro (p. ej.
  `durationMs(startedAt, completedAt): number | null`) en `history/utils/duration.ts` que
  valide `Date.parse` y `ms >= 0`; la celda sigue usando `formatDuration` (texto) y el sort el
  ms. `formatDuration` y el helper deben estar de acuerdo en qué es válido (mismo criterio:
  ambas marcas, fechas finitas, `ms >= 0`).
- `ExecutionHistoryTableCard.tsx`: añadir la entrada a `COLUMNS` con `sortKey: "duration"`,
  `header: "Duración"`, `align: "right"` y `cellSx: numericCell`, como las columnas de conteo
  (`COLUMNS` es `DataTableColumn<ExecutionRecord, SortKey>[]`, `:74`; el genérico `SortKey` ya
  está puesto, solo hay que añadir `"duration"` al tipo).

### 5.4 Empty/loading y accesibilidad

- Skeleton y estado vacío los resuelve `DataTable` con el conteo de columnas
  (`DataTable.tsx:215,241-258`): la columna nueva entra sola, sin tocar la tabla.
- La celda «—» no necesita `aria-label` especial y no lleva Tooltip (D-3); su texto visible es
  «—».

### 5.5 Decisiones fijadas (responsable, 2026-12-23)

| D | Decisión | Estado |
|---|---|---|
| D-1 | La columna «Duración» es ordenable: clic en el encabezado ordena por duración en ms (desc por defecto); filas sin duración al final; el orden por defecto de la vista sigue siendo `completedAt` desc. | Fijada (responsable, 2026-12-23) |
| D-2 | El valor mostrado es la misma «Duración total» del detalle de la generación (`startedAt → completedAt` con `formatDuration`); ahora también visible en la lista de Resultados. | Fijada (responsable, 2026-12-23) |
| D-3 | Posición fija entre «Fecha de término» y «Estado», alineada a la derecha y con cifras tabulares; sin Tooltip. | Fijada (responsable, 2026-12-23) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/history/types.ts` | `startedAt: string | null` en `ExecutionRecord` (`:3-17`); `"duration"` en `SortKey` (`:28-33`). |
| 2 | `frontend/src/features/history/utils/executionDetail.ts` | `startedAt: generation.startedAt ?? null` en `toExecutionRecord` (`:5-17`). |
| 3 | `frontend/src/features/history/utils/duration.ts` (**NUEVO**) | Helper puro `durationMs(startedAt, completedAt): number | null` (mismo criterio que `formatDuration`). |
| 4 | `frontend/src/features/history/constants.ts` | `DEFAULT_DIRECTION.duration = "desc"` (`:17-23`). |
| 5 | `frontend/src/features/history/utils/historyQuery.ts` | Caso `"duration"` en `sortRecords` (`:50-111`) usando `durationMs`; `null` al final. |
| 6 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Entrada «Duración» en `COLUMNS` (`:74-130`) con celda y `sortKey: "duration"`, sin Tooltip (D-3); `minWidth` (`:289`) si aplica. Sin `COLUMN_COUNT` (no existe: `DataTable` cuenta columnas, `DataTable.tsx:215`). |
| 7 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` | Casos nuevos: columna, «—» sin marcas, valor formateado y que pulsar «Duración» invoca `onSortChange("duration")`. |
| 8 | `frontend/src/features/history/utils/historyQuery.test.ts` | Orden por duración (asc/desc, nulos al final, empate). |
| 9 | `frontend/src/features/history/utils/executionDetail.test.ts` (**NUEVO**) o el test de mapeo que corresponda | `toExecutionRecord` conserva `startedAt` (y `null` si falta). |
| 10 | `frontend/src/features/history/utils/duration.test.ts` (**NUEVO**) | `durationMs`: válido, marcas ausentes, fechas inválidas, fin anterior al inicio. |
| 11 | Resto de tests de `history/**` que construyen `ExecutionRecord` | Añadir `startedAt` a sus fixtures (p. ej. `ConfirmDeleteDialog.test.tsx`, `ConfirmDownloadDialog.test.tsx`, `useDownloadExecutions.test.ts`, `useExecutions.test.ts`, `useHistoryQuery.test.ts`, `HistoryPage.test.tsx`, `historyMisc.test.ts`, `historyQuery.test.ts`). |
| 12 | `frontend/docs/issues/issue_d-16_resultados_columna_duracion.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render y README raíz; la API ya envía `started_at`/`completed_at`.
- `frontend/package.json` / `package-lock.json` (sin dependencias nuevas), `vite.config.ts`,
  `vitest.config.ts`, `eslint.config.js`.
- La `DataTable` compartida (`frontend/src/shared/components/DataTable.tsx`): ya hace cabecera
  ordenable (`sortKey` + `sort`), skeleton y `colSpan`; la columna nueva se añade solo en
  `COLUMNS`. Si hiciera falta cambiarla, anotarlo en §13 y consultar.
- `generationMappers.ts` / `formatDuration`: se reutiliza tal cual; si se toca el criterio de
  validez, debe ser solo para compartirlo con `durationMs` y con tests de ambos.
- El resto de columnas, sus Tooltips, los filtros y el orden por defecto (`completedAt` desc);
  los iconos de fila; d-13/d-14/d-15; la vista «Historial de generaciones» y su tabla.

## 7. Pruebas

### 7.1 Automáticas (vitest + CI)

Comandos (desde `frontend/`):

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
npm run test
npm run test:coverage
npm run perf:check        # sobre el dist/ recién construido
```

Casos que deben cubrir los tests nuevos o ampliados (nombres orientativos):

- `duration.test.ts`: `startedAt`/`completedAt` válidos → ms; falta una o ambas → `null`;
  fechas inválidas (`"x"`) → `null`; `completedAt` anterior a `startedAt` → `null`; duración
  menor a 1 s y mayor a 1 min (para coherencia con `formatDuration`).
- `executionDetail.test.ts`: `toExecutionRecord` mapea `startedAt` de `Generation` (y `null`
  si `undefined`); conserva el resto.
- `ExecutionHistoryTableCard.test.tsx`:
  - La tabla tiene el encabezado «Duración»; una fila con `startedAt`/`completedAt` muestra
    el texto de `formatDuration` (p. ej. `02:00:00`→`02:00:05` ⇒ «5 s»); una fila activa o
    sin `startedAt` muestra «—».
  - Con `startedAt` inválido no lanza y muestra «—».
  - Skeleton y estado vacío no rompen con la columna nueva (el conteo de columnas lo hace
    `DataTable`, `DataTable.tsx:215`; `DataTable.test.tsx` ya cubre skeleton y vacío).
  - Orden (D-1): la entrada de `COLUMNS` lleva `sortKey: "duration"` y pulsar «Duración» invoca
    `onSortChange("duration")`; el orden por ms en ambos sentidos y los nulos al final se
    prueban en `historyQuery.test.ts`; el orden por defecto sigue siendo `completedAt` desc.
- `historyQuery.test.ts`: `sortRecords` con `key: "duration"` (mismo patrón que los conteos);
  nulos al final; empate estable.
- Actualizar los fixtures que fallen por el nuevo campo obligatorio `startedAt`; no debe
  quedar ningún `ExecutionRecord` sin la propiedad.
- Cobertura: mantener los umbrales de `vitest.config.ts:22-27`.

### 7.2 Checklist manual (navegador)

1. En Resultados (`/results`) con generaciones completadas, la columna «Duración» aparece
   entre «Fecha de término» y «Estado» y muestra valores como «5 s» o «2 min 5 s» coherentes
   con la «Duración total» de la vista de ejecución de esa generación.
2. Una generación en cola/en ejecución muestra «—»; una fallida/cancelada con ambas marcas
   muestra su duración; si falta `startedAt`, «—».
3. La columna es ordenable (D-1): clic en «Duración» ordena descendente, segundo clic
   ascendente; las filas con «—» quedan al final; el indicador de orden y el `aria-sort` se
   comportan como en las otras columnas.
4. Filtrar por texto/estado/clustering mantiene la columna y los valores; la paginación y el
   selector de filas por página siguen bien; el skeleton de carga tiene una columna más y no
   descuadra; el estado vacío ocupa el ancho completo.
5. En móvil/390 px la tabla no desborda más que antes (o el scroll horizontal es el mismo);
   la celda «Duración» no tiene Tooltip.
6. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; anotar el tamaño de la carga inicial.

### 7.3 Orden de trabajo, commits y handoff

1. El implementador parte de `main` (cuando la PR #157 esté mergeada; incluye d-20) o de una
   rama nueva creada desde `main`. Si la PR #157 aún no está mergeada, parte de
   `origin/docs/issues-d-15-a-d-18`; **no trabaja en `main`**.
2. Un commit de implementación (código + tests + actualización de fixtures) que compile y
   pase la suite; actualizar este .md en sitio (cabecera 🟡, checklist, §13 con evidencia
   real) en el mismo push.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run test`,
   `npm run test:coverage`, `npm run lint`, `npm run build` y `npm run perf:check`, más el
   resultado del checklist manual §7.2.
4. El responsable revisa visualmente y cierra (✅); nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

Sin decisiones abiertas: las tres que había quedaron fijadas como D-1, D-2 y D-3 (responsable,
2026-12-23; ver §5.5). Lo único que queda para la serie es replicar la columna en «Historial de
generaciones» si se pide (§12), ya declarado fuera de alcance en §4.

## 9. Riesgos

- **Campo obligatorio en `ExecutionRecord`:** añadir `startedAt: string | null` rompe
  type-check y tests de todos los sitios que construyen registros (`history/**` y mocks de
  tests). Mitigación: actualizar las fábricas en el mismo commit; `npm run build` lo detecta.
- **Duración engañosa:** si se usa `uploadedAt` en vez de `startedAt`, la cifra incluye la
  cola y no cuadra con la vista de ejecución; fijado en D-2 y testeado con una fila cuya
  `uploadedAt` y `startedAt` difieran.
- **Zona horaria/formato:** `formatDuration` trabaja con `Date.parse` de ISO del backend; no
  usar `new Date()` local ni restar strings a mano.
- **Orden con nulos:** un comparador ingenuo (`a.duration - b.duration`) deja los `null` como
  0 y los mezcla; usar `compareNullable`/null al final y cubrirlo con tests.
- **Columnas y skeleton:** `DataTable` cuenta las columnas solo (`DataTable.tsx:215`); el
  riesgo es olvidar la entrada en `COLUMNS` o el `sortKey` (la columna quedaría sin ordenar en
  silencio); cubrirlo con el test de encabezado y de orden.
- **Presupuesto/cobertura:** cambio pequeño sin librerías; vigilar `perf:check` y umbrales.

## 10. Criterios de cierre

- [x] `ExecutionRecord.startedAt` añadido y mapeado en `toExecutionRecord`; fixtures y tests
      actualizados sin errores de tipos.
- [x] Columna «Duración» visible en Resultados entre «Fecha de término» y «Estado», alineada a
      la derecha, con `formatDuration(startedAt, completedAt) ?? "—"`.
- [x] Filas activas/sin marcas/inválidas muestran «—» sin lanzar.
- [x] Orden por duración (D-1): asc/desc por ms, nulos al final, `aria-sort`/indicador como
      las demás; orden por defecto sin cambios.
- [x] Columna en `COLUMNS` con `sortKey: "duration"` y sin Tooltip (D-3); skeleton/vacío
      heredan la columna de `DataTable`; sin desbordes nuevos en escritorio/móvil.
- [x] Tests nuevos de celda, mapeo, helper y orden; `npm run lint`, `npm run build`,
      `npm run test`, `npm run test:coverage` y `npm run perf:check` verdes con output real en
      §13.
- [x] Sin cambios fuera de §6 (`git show --stat` acotado); backend/contrato intactos; sin
      dependencias nuevas.
- [x] Checklist manual §7.2 corrido y anotado en §13 (incluida la comparación con «Duración
      total» de la vista de ejecución).
- [x] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado, §13 con
      evidencia real, rama/commit empujados; el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `8810ebc` (2026-12-23, con d-20) |
|---|---|
| Tabla de Resultados | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:58,72,74-130,287-321` |
| DataTable compartida (d-20) | `frontend/src/shared/components/DataTable.tsx:19-96,113-156,215,241-258,287-303` |
| Tipo y mapeo del registro | `frontend/src/features/history/types.ts:3-39` · `frontend/src/features/history/utils/executionDetail.ts:5-17` |
| Orden y constantes | `frontend/src/features/history/constants.ts:17-23` · `frontend/src/features/history/utils/historyQuery.ts:50-111` · `frontend/src/features/history/hooks/useHistoryQuery.ts:22-81` |
| Dato y formato de duración | `frontend/src/features/generation/services/generationMappers.ts:37-47,92-93,108-115` · `frontend/src/features/generation/index.ts:11` · `frontend/src/features/generation/pages/ExecutionPage.tsx:328-330,448` · `frontend/src/features/generation/components/StageRail.tsx:146-149` |
| DTO y contrato | `frontend/src/features/generation/services/generationDto.ts:39-40,71-72` · `frontend/src/features/generation/services/generationService.ts:105-115` · `backend/ai_service/schemas/generations.py:130-143` |
| Carga de Resultados | `frontend/src/features/history/services/historyService.ts:13-26` · `frontend/src/features/history/hooks/useExecutions.ts:10-35` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` · `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` · `frontend/src/features/history/utils/historyQuery.test.ts` · `frontend/src/features/history/pages/HistoryPage.test.tsx` · `frontend/src/shared/components/DataTable.test.tsx` |

## 12. Pendientes para la serie (d-21+; NO en este issue)

- Replicar la columna «Duración» en «Historial de generaciones» (`GenerationListCard`) si el
  responsable lo pide; allí `Generation` ya tiene `startedAt`/`completedAt` y el formato sería
  el mismo (`formatDuration`), con su propio orden si se quiere.
- Mostrar tiempo transcurrido en vivo para generaciones activas (requiere tick y política de
  actualización que hoy no existe en la tabla de Resultados).
- Mostrar duración por etapa en línea dentro de la tabla (hoy está en el detalle de la etapa,
  `StageDetailDialog.tsx:305`); no se pide aquí.

## 13. Estado de implementación

**Estado:** 🟡 implementado el 2026-12-23 en la rama `issue_d-15_d-16` (base `main` `6c130b4`).
Pendiente de revisión y cierre del responsable.

### 13.1 Contraste de §2 con el árbol vivo

- `6c130b4` solo añade los .md de la serie sobre `8810ebc`: las referencias de §2 coinciden.
- **Ancho de tabla:** el `minWidth` de 960 px no era el límite. Con la columna nueva y el relleno normal,
  el contenido pasaba en 6 px del contenedor a 1280 px y aparecía una barra horizontal. Se corrigió
  dentro de la columna nueva (`pl: 0.5` en cabecera y celda, y `nowrap`), sin tocar las demás.
- Tests existentes que contaban columnas o celdas «—» se actualizaron por la columna nueva.
- Sin dependencias nuevas ni cambios fuera de §6. Comparte rama con d-15, en commits separados.

### 13.2 Evidencia de pruebas

Windows 11, **Node 24.24.0** portátil (la CI usa Node 24; con el 22.12 instalado en el equipo los
tests no arrancan, tampoco en `main`). Tests con `--maxWorkers=2` por la memoria del equipo (8 GB).

**Carga inicial:** la de «TOTAL inicial» en `perf:check`, abajo. La suite sube de 619 a 634 tests.

`npm run lint`

```text
> generatecases@0.0.0 lint
> eslint .

exit 0
```

`npm run build`

```text
> generatecases@0.0.0 build
> tsc -b && vite build

vite v8.4.4 building client environment for production...
transforming...
✓ 856 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.65 kB │ gzip:   0.34 kB
dist/assets/traceability-Cev67ez4.css          17.57 kB │ gzip:   3.68 kB
dist/assets/HistoryRoute-B0hMG3Zj.js            0.22 kB │ gzip:   0.18 kB
dist/assets/ExecutionDetailRoute-CnbtixnT.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-D5PBTlp0.js          0.32 kB │ gzip:   0.23 kB
dist/assets/saveBlob-Ch_XW-tm.js                0.34 kB │ gzip:   0.26 kB
dist/assets/rolldown-runtime-Dl_DZoUm.js        0.59 kB │ gzip:   0.35 kB
dist/assets/SettingsRoute-CEg1UL_b.js           2.24 kB │ gzip:   1.17 kB
dist/assets/RowActionButton-DlFEXkcL.js         4.14 kB │ gzip:   1.88 kB
dist/assets/stageProgress-PupzBcrQ.js           8.53 kB │ gzip:   3.63 kB
dist/assets/GenerationsRoute-DV2WweH5.js       12.58 kB │ gzip:   4.86 kB
dist/assets/browser-BYE00aQ2.js                13.20 kB │ gzip:   6.46 kB
dist/assets/history-gEs89HQg.js                18.71 kB │ gzip:   6.71 kB
dist/assets/DocumentsRoute-Cw0mrpdh.js         22.51 kB │ gzip:   7.95 kB
dist/assets/generation-CuOka8Rs.js             31.09 kB │ gzip:   9.87 kB
dist/assets/index-CM-AnBmY.js                  34.19 kB │ gzip:  12.46 kB
dist/assets/vendor-react-CX7guKTK.js          310.39 kB │ gzip:  97.81 kB
dist/assets/vendor-mui-B0BvvpIP.js            373.55 kB │ gzip: 115.82 kB
dist/assets/traceability-CcofEfl6.js          481.74 kB │ gzip: 152.76 kB

✓ built in 1.04s
exit 0
```

`npm run test -- --maxWorkers=2`

```text
> generatecases@0.0.0 test
> vitest run --maxWorkers=2


 RUN  v5.1.2 …/frontend


 Test Files  75 passed (75)
      Tests  634 passed (634)
   Start at  20:49:31
   Duration  187.01s (environment 43%, tests 28%, import 18%, setup 10%, transform 1%)

Environment  jsdom was created 75 times · 146.98s total, 43% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

exit 0
```

`npm run test:coverage -- --maxWorkers=2`

```text
> generatecases@0.0.0 test:coverage
> vitest run --coverage --maxWorkers=2


 RUN  v5.1.2 …/frontend
      Coverage enabled with v8


 Test Files  75 passed (75)
      Tests  634 passed (634)
   Start at  20:52:42
   Duration  208.20s (environment 39%, tests 31%, import 17%, setup 10%, worker 2%, transform 1%)

Environment  jsdom was created 75 times · 146.20s total, 39% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   98.73 |    96.63 |   98.77 |   99.28 |
 app               |   98.75 |    95.83 |   97.43 |   98.52 |
  App.tsx          |       0 |      100 |       0 |       0 | 6
  AppShell.tsx     |     100 |    93.75 |     100 |     100 | 64
 app/providers     |   97.01 |      100 |   94.11 |   96.55 |
  AppProviders.tsx |       0 |      100 |       0 |       0 | 9
  theme.ts         |       0 |      100 |     100 |       0 | 8
 components/layout |   73.68 |    94.44 |      60 |   73.68 |
  AppLayout.tsx    |   73.68 |    94.44 |      60 |   73.68 | ...02,177-195,212
 ...ocuments/hooks |   95.93 |    89.83 |   95.45 |   97.11 |
  ...ntDownload.ts |     100 |    91.66 |     100 |     100 | 78
  ...entPreview.ts |   91.52 |     87.5 |    90.9 |   93.75 | 76-77,95
 ...ocuments/pages |   99.01 |    95.65 |     100 |     100 |
  ...mentsPage.tsx |   99.01 |    95.65 |     100 |     100 | 157,257
 ...ocuments/utils |     100 |       96 |     100 |     100 |
  ...entPreview.ts |     100 |       95 |     100 |     100 | 34
  messages.ts      |     100 |    95.83 |     100 |     100 | 36
 ...ion/components |   99.65 |    98.37 |   99.13 |     100 |
  ...ploadCard.tsx |     100 |    98.75 |     100 |     100 | 58
  ...ailDialog.tsx |   99.01 |    94.84 |   97.77 |     100 | ...95-226,238,647
 ...neration/hooks |   99.25 |     94.2 |     100 |     100 |
  ...onProgress.ts |     100 |    93.75 |     100 |     100 | 28
  ...Generation.ts |   98.85 |    93.18 |     100 |     100 | 44,94,126
 ...neration/pages |   99.48 |     97.2 |     100 |     100 |
  ...utionPage.tsx |     100 |    98.96 |     100 |     100 | 506
  ...ationPage.tsx |   94.44 |       90 |     100 |     100 | 52
  ...tionsPage.tsx |     100 |    94.44 |     100 |     100 | 89-90
 ...ory/components |    87.5 |    87.65 |   91.42 |   89.83 |
  ...ltersCard.tsx |     100 |       75 |     100 |     100 | 32
  ...dFileName.tsx |   38.46 |    18.18 |      25 |   45.45 | 34-42
 .../history/hooks |     100 |       90 |     100 |     100 |
  ...storyQuery.ts |     100 |       75 |     100 |     100 | 57
 .../history/utils |     100 |    97.18 |     100 |     100 |
  historyQuery.ts  |     100 |    95.74 |     100 |     100 | 71-72
 ...ity/components |      99 |    96.89 |     100 |     100 |
  GraphView.tsx    |   98.15 |    93.44 |     100 |     100 | ...28,358,416-426
  ...yExplorer.tsx |   98.68 |    93.33 |     100 |     100 | 140-147,163,194
 ...ability/layout |   97.19 |    93.61 |     100 |     100 |
  radial.ts        |   97.19 |    93.61 |     100 |     100 | 161-180,188
 ...ility/services |   99.26 |    94.76 |     100 |   99.55 |
  ...ilityGraph.ts |    98.8 |     93.6 |     100 |   99.24 | 37
  ...lityMapper.ts |     100 |    96.66 |     100 |     100 | 194,242
 shared/api        |   98.85 |    95.31 |     100 |     100 |
  http.ts          |   98.52 |    94.82 |     100 |     100 | 11-15,32
 shared/components |   98.18 |    93.13 |     100 |     100 |
  BaseCard.tsx     |     100 |    94.11 |     100 |     100 | 90
  CardHeader.tsx   |   66.66 |    66.66 |     100 |     100 | 27-39,57
  StatusChip.tsx   |     100 |    83.33 |     100 |     100 | 37
 shared/hooks      |     100 |    98.59 |     100 |     100 |
  useAsyncData.ts  |     100 |    98.59 |     100 |     100 | 176
-------------------|---------|----------|---------|---------|-------------------

=============================== Coverage summary ===============================
Statements   : 98.73% ( 2893/2930 )
Branches     : 96.63% ( 2152/2227 )
Functions    : 98.77% ( 887/898 )
Lines        : 99.28% ( 2513/2531 )
================================================================================
exit 0
```

`npm run perf:check`

```text
> generatecases@0.0.0 perf:check
> node scripts/perf-budget.mjs


Carga inicial de «/» (●) y chunks diferidos — kB

  archivo                                     crudo     gzip   brotli
  traceability-CcofEfl6.js                    470.5    147.8    125.1
● vendor-mui-B0BvvpIP.js                      364.8    112.1     93.1
● vendor-react-CX7guKTK.js                    303.1     94.3     81.9
● index-CM-AnBmY.js                            33.4     12.1     10.9
  generation-CuOka8Rs.js                       30.4      9.6      8.7
  DocumentsRoute-Cw0mrpdh.js                     22      7.7        7
  history-gEs89HQg.js                          18.3      6.5      5.9
  browser-BYE00aQ2.js                          12.9      6.3      5.7
  GenerationsRoute-DV2WweH5.js                 12.3      4.7      4.3
  traceability-Cev67ez4.css                    17.2      3.6      3.1
  stageProgress-PupzBcrQ.js                     8.3      3.5      3.2
  RowActionButton-DlFEXkcL.js                     4      1.8      1.6
  SettingsRoute-CEg1UL_b.js                     2.2      1.1        1
● rolldown-runtime-Dl_DZoUm.js                  0.6      0.3      0.3
  saveBlob-Ch_XW-tm.js                          0.3      0.3      0.2
  ExecutionRoute-D5PBTlp0.js                    0.3      0.2      0.2
  ExecutionDetailRoute-CnbtixnT.js              0.3      0.2      0.2
  HistoryRoute-B0hMG3Zj.js                      0.2      0.2      0.2

TOTAL inicial: 4 archivos JS, 701.9 kB crudo / 218.9 kB gzip / 186.2 kB brotli  (sin CSS bloqueante: los estilos los inyecta Emotion desde el JS)
Chunk diferido más pesado: traceability-CcofEfl6.js — 147.8 kB gzip (se descarga solo al entrar a su ruta)

Presupuesto: inicial ≤ 250 kB gzip · chunk lazy ≤ 200 kB gzip

Dentro del presupuesto.
exit 0
```

### 13.3 Prueba manual

El checklist §7.2 se corrió **automatizado, no a mano**: Chrome headless sobre el build de la rama
con una **API simulada**, no contra el backend real. Queda para el responsable una pasada a mano.

1. **Columna y valor:** entre «Fecha de término» y «Estado», a la derecha y con cifras tabulares. En una
   completada («37 s») y una fallida («1 min 14 s») coincide con la «Duración total» del detalle. ✔
2. **Sin marcas:** en cola y en ejecución muestran «—». ✔
3. **Orden:** primer clic descendente, segundo ascendente, «—» al final en ambos; `aria-sort` correcto. ✔
4. **Filtro, carga y vacío:** el filtro conserva la columna, el esqueleto tiene 10 celdas y el vacío ocupa
   todo el ancho. ✔
5. **Anchos:** sin scroll interno a 1280, 1366, 1440 ni 1536 px. A 390 px la página desborda 37 px,
   igual que `main`. Sin tooltip en la celda. ✔
6. **Consola:** sin errores. ✔

### 13.4 Revisión y cierre

- Revisión del agente (PR #163, 2026-12-23): diff de `08e5b86` contra §6 (solo archivos
  permitidos; sin tocar «No se toca»); refs verificadas (`verify_refs.py` y
  `verify_refs_basenames.py`, exit 0); lint, build, test, cobertura y presupuesto
  reproducidos en copia fuera de OneDrive. Tras mergear `origin/main` (`6f28515`) en la
  rama: 79 archivos y 715/715 tests, cobertura global 98.76/96.67/98.83/99.28, 220.9 kB gzip
  inicial (la corrida previa al merge, 672/672 y 218.9 kB, quedó en `4ab8062`). La columna,
  el formato y el orden se revisaron en el árbol final.
- Estado: ✅ cerrado; el ajuste de d-15 (`5140ca7`, `4b989f0`) no modifica esta columna.
  Queda pendiente solo el merge de la PR #163, que hace el responsable; al mergear se
  cierra #104.
