# Issue d-29 — Tablas: aviso uniforme del tope de 100 registros

> **Estado:** ✅ cerrado (2026-12-29): confirmado por el responsable en chat («ya está comprobado que sí funcionan correctamente»); implementación mergeada en `main` con la PR #200 (`ef280c6`); evidencia y cierre en §13.
> **Rama:** el `.md` y la implementación viven en `main`: la PR #186 (`1a28a60`, 2026-12-28) trajo
> los issues d-24 a d-29 y la PR #200 (`ef280c6`, 2026-12-29) la implementación de d-29; la rama de
> este cierre (`docs/cierre-d-13-d-24-a-d-29`) solo actualiza la documentación.
> **Numeración:** d-29. **NO consume** d-23 (🔲 redactado en `main`), d-24, d-25, d-26, d-27 ni
> d-28 (redactados en esta misma tanda); el siguiente libre es d-30. Comprobado el 2026-12-28 en
> todas las ramas remotas y locales y en GitHub: no existía d-29.
> **Prioridad:** baja · **Depende de:** nada funcional (independiente de d-27, aunque ambas
> tocan `GenerationListCard.tsx` y `GenerationListCard.test.tsx`: ramas separadas) · **Tipo:**
> frontend (aviso de tope en Historial y Resultados; propagar `pagination.total` en generation
> y history; Documentos ya lo tiene); sin backend, sin contrato (la API ya devuelve
> `pagination.total`), sin dependencias nuevas
> **Origen (responsable, chat 2026-12-28):** al revisar d-27 se retira del Historial el texto
> fijo «Se muestran hasta 100 generaciones…»; el responsable pide entonces indicar el tope de
> las tres tablas de forma uniforme, con el aviso que ya existe en Documentos.
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `58ab92d` el
> 2026-12-28. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones (responsable, chat 2026-12-28):** D-1 replicar en Historial y Resultados el
> aviso de Documentos, solo cuando el total del backend supera los registros cargados; D-2
> textos exactos por vista (§5.2); D-3 las tres siguen cargando una sola página de 100 y
> filtrando/ordenando en cliente; D-4 Documentos no cambia; D-5 `Alert` info outlined dentro
> de la tarjeta, encima de la tabla.

## 1. Qué hay que hacer (resumen ejecutivo)

Las tres tablas piden como máximo 100 filas al backend (`limit=100`) y filtran, ordenan y
paginan en cliente sobre esa página. Hoy solo «Documentos» avisa cuando el servidor tiene más
de 100: un `Alert` info outlined encima de la tabla («Mostrando los primeros 100 de N
documentos (los más recientes). La búsqueda solo cubre los mostrados.»). «Historial de
generaciones» tenía un texto fijo («Se muestran hasta 100 generaciones…») que d-27 retira, y
«Resultados» no dice nada.

Se pide que las tres tablas indiquen el tope de la misma forma y solo cuando hay más de 100
en el servidor. Documentos ya cumple y no cambia; en Historial y Resultados hay que llevar
`pagination.total` (que la API ya devuelve) desde el servicio hasta la tarjeta y pintar el
mismo `Alert` antes de la tabla con el texto de cada vista:

- Historial: «Mostrando las 100 más recientes de N generaciones. La búsqueda y los filtros
  solo cubren las mostradas.»
- Resultados: «Mostrando las 100 más recientes de N generaciones. La búsqueda, los filtros y
  el orden solo cubren las mostradas.»
- Documentos: el suyo actual, sin cambios.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `58ab92d` el 2026-12-28.

### 2.1 Las tres tablas cargan una página de 100 y hoy no lo dicen igual

| Vista | Carga | Límite | Total del backend | Aviso hoy |
|---|---|---|---|---|
| Historial de generaciones | `generationService.listGenerations` → `useGenerationList` | 100 (`LIST_LIMIT`, `useGenerationList.ts:6`) | **se descarta**: devuelve `list.items.map(mapGeneration)` (`generationService.ts:188-198`) | texto fijo en la cabecera (`GenerationListCard.tsx:234-235`; d-27 lo retira) |
| Resultados | `historyService.listExecutions` → `useExecutions` | 100 (`LIST_LIMIT`, `historyService.ts:14`) | **se descarta**: devuelve `ExecutionRecord[]` (`historyService.ts:24-30`) | ninguno |
| Documentos | `documentsService.listDocuments` → `useDocuments` | 100 (`DOCUMENTS_LIMIT`, `frontend/src/features/documents/constants.ts:4`) | **se conserva**: `{ items, total }` (`documentsService.ts:43`) | `Alert` si `serverTotal > loadedCount` (`DocumentsTableCard.tsx:294-298`) |

- El contador de la paginación es siempre el filtrado de lo cargado (`count: totalCount` en
  `GenerationListCard.tsx:455-458` y `ExecutionHistoryTableCard.tsx:328-332`; `count:
  filteredCount` en `DocumentsTableCard.tsx:325-329`): «1–5 de N» nunca pasa de 100 y no
  delata que el listado esté recortado.
- La API sí informa del total: `GET /generations` devuelve `{ items, pagination: { limit,
  offset, total } }` (`GenerationListDto` en `generationDto.ts:77-86`; backend
  `backend/ai_service/services/generations.py:187`, esquema
  `backend/ai_service/schemas/generations.py:159`); `GET /documents` hace lo mismo
  (`DocumentListDto` en `documentsService.ts:18-21`).
- `listGenerations` descarta `pagination` al mapear (`generationService.ts:193-198`) y
  `listExecutions` también, porque `toExecutionRecord` solo convierte ítems
  (`historyService.ts:24-30`).

### 2.2 El aviso que ya existe en Documentos (modelo a replicar)

- Props en `DocumentsTableCardProps` (`DocumentsTableCard.tsx:32-38`): `loadedCount: number`
  («Documentos cargados (máx. 100)») y `serverTotal: number` («Total que informa el backend
  (`pagination.total`)»).
- Render (`DocumentsTableCard.tsx:294-298`), dentro de la rama sin error y justo encima de la
  tabla:

  ```tsx
  {!isLoading && serverTotal > loadedCount && (
      <Alert severity="info" variant="outlined">
          Mostrando los primeros {loadedCount} de {serverTotal} documentos (los más
          recientes). La búsqueda solo cubre los mostrados.
      </Alert>
  )}
  ```

- Valores: `DocumentsPage.tsx:194-198` pasa `loadedCount={documents.length}` y
  `serverTotal={total}`; `useDocuments` devuelve `total: data.total` (`useDocuments.ts:74`) y
  al borrar lo decrementa con `Math.max(0, previous.total - deletedIds.length)`
  (`useDocuments.ts:61-64`).
- Test: `DocumentsTableCard.test.tsx:102-114` (con `loadedCount: 2, serverTotal: 5` espera el
  texto con 2 y 5).

### 2.3 Cómo llega hoy la lista a Historial y Resultados

- **Historial**: `useGenerationList` llama a `generationService.listGenerations(LIST_LIMIT,
  signal)` y devuelve `{ generations: data, isLoading, isFetching, error, reload }`
  (`useGenerationList.ts:11-24`); `GenerationsPage` recibe `{ generations, … }`
  (`GenerationsPage.tsx:113`), filtra con `queryGenerations` y pasa `totalCount={results.length}`
  y `targetRows={results}` a `GenerationListCard` (`GenerationsPage.tsx:257-260`). El número
  de cargadas antes de filtrar es `generations.length`.
- **Resultados**: `useExecutions` llama a `historyService.listExecutions()` y devuelve
  `{ records: data, isLoading, error, reload, remove }` (`useExecutions.ts:23-54`);
  `HistoryPage` usa `records` (`HistoryPage.tsx:48-49`), deriva con `useHistoryQuery(records)`
  y pasa `totalCount={query.totalCount}` y `targetRows={query.filteredRows}` a
  `ExecutionHistoryTableCard` (`HistoryPage.tsx:175-181`). El número de cargadas antes de
  filtrar es `records.length`.
- `historyService.downloadExecutions` reutiliza `this.listExecutions()` (`historyService.ts:57-60`),
  así que el cambio de firma de `listExecutions` obliga a adaptar también ese método.

### 2.4 Tests y mocks que cambian de forma

- `generationService.test.ts:306-331`: `listGenerations(100)` devuelve hoy un array; el helper
  `listDto` (`:53-56`) ya arma `pagination: { limit: 100, offset: 0, total: items.length }`
  (ampliarlo para un caso con `total > items.length`).
- `useGenerationList.test.ts:37` (mock resuelto) y `:51` (mock rechazado): devuelven array.
- `historyService.test.ts:51-56`, `:92`, `:104`: mock de `listGenerations` devuelve array;
  expectativas de `listExecutions` y de `downloadExecutions`.
- `useExecutions.test.ts:39`, `:56`, `:71`: mock de `listExecutions` devuelve array.
- `GenerationsPage.test.tsx:21-29`: mock de `useGenerationList` sin `total`.
- `HistoryPage.test.tsx:49-60`: `makeExecutions` sin `total`.
- `GenerationListCard.test.tsx:29-62`: `renderCard` sin las props nuevas (y `:72` afirma el
  texto fijo que retira d-27; d-29 no lo toca, lo hace d-27).
- `ExecutionHistoryTableCard.test.tsx:22-44`: `makeProps` sin las props nuevas.
- `DocumentsTableCard.test.tsx` ya cubre el aviso de Documentos; no cambia.

### 2.5 Restricciones del repo que la implementación debe respetar

- Sin cambios de backend ni de contrato: `pagination.total` ya viene en `/generations` y
  `/documents` (refs en §2.1).
- `DataTable`, `BaseCard`, `BulkActions` y `RowActionButton` son compartidos y no se tocan.
- Documentos no cambia (D-4): `DocumentsPage`, `DocumentsTableCard`, `useDocuments`,
  `documentsService` y `constants.ts` quedan igual.
- Las tres tablas siguen filtrando, ordenando y paginando en cliente sobre los 100 cargados
  (D-3).
- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` y `perf:check` en verde.

## 3. Objetivos medibles

1. En Historial y Resultados, con `serverTotal > loadedCount` y sin error ni carga, aparece
   encima de la tabla el `Alert` con el texto de §5.2; con `serverTotal <= loadedCount` no se
   renderiza nada.
2. Documentos queda exactamente igual (mismo aviso y mismo texto; su test no cambia).
3. El total llega de `pagination.total` a la tarjeta: `generationService.listGenerations`
   devuelve `{ items, total }`; `historyService.listExecutions` devuelve `{ records, total }`;
   `useGenerationList` y `useExecutions` exponen `total`; las páginas pasan `loadedCount` y
   `serverTotal` a sus tarjetas.
4. Al eliminar en Resultados, `total` se descuenta con `Math.max(0, total -
   deletedIds.length)` (como `useDocuments`); al recargar el Historial (o borrar) el aviso
   refleja el total actualizado.
5. Tests nuevos de tarjetas (aviso visible/oculto y texto exacto) y de hooks/servicios
   (`total` y descuento), además de los mocks actualizados (§2.4).
6. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; sin cambios en `Documents*`, `DataTable` ni backend.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/types.ts`: tipo `GenerationListPage { items: Generation[];
  total: number }`.
- `frontend/src/features/generation/services/generationService.ts`: `listGenerations`
  devuelve `GenerationListPage` (`total: list.pagination.total`).
- `frontend/src/features/generation/hooks/useGenerationList.ts`: expone `total`.
- `frontend/src/features/generation/pages/GenerationsPage.tsx`: pasa `loadedCount` y
  `serverTotal` a `GenerationListCard`.
- `frontend/src/features/generation/components/GenerationListCard.tsx`: props nuevas y
  `Alert` de §5.2.
- `frontend/src/features/history/types.ts`: tipo `ExecutionListPage { records:
  ExecutionRecord[]; total: number }`.
- `frontend/src/features/history/services/historyService.ts`: `listExecutions` devuelve
  `ExecutionListPage`; `downloadExecutions` usa `.records`.
- `frontend/src/features/history/hooks/useExecutions.ts`: expone `total` y lo descuenta al
  eliminar.
- `frontend/src/features/history/pages/HistoryPage.tsx`: pasa `loadedCount` y `serverTotal`
  a `ExecutionHistoryTableCard`.
- `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx`: props nuevas y
  `Alert` de §5.2.
- Tests de §6 y este `.md`.

**Fuera**

- Documentos (`features/documents/**`) y su test: no cambian (D-4).
- Backend y contrato (`backend/ai_service/**`, `backend/docs/openapi.yaml`): `pagination.total`
  ya existe; no se toca.
- `DataTable`, `BaseCard`, `BulkActions`, `RowActionButton`, `StatusChip`.
- `useHistoryQuery.ts` y los utils de filtrado/orden/paginación: siguen trabajando sobre el
  array `records`.
- Paginación, orden o filtros contra el servidor (D-3).
- d-27 y el resto de textos de descripción (el texto fijo del Historial lo retira d-27).

## 5. Diseño

### 5.1 Datos: llevar `pagination.total` a la tarjeta (D-3)

- `generationService.listGenerations(limit, signal)`: mismo `GET /generations?limit=&offset=0`;
  devuelve `{ items: list.items.map(mapGeneration), total: list.pagination.total }` (hoy
  `:197` devuelve solo el array). Tipo `GenerationListPage` en `types.ts`, junto a
  `Generation` (espejo de `DocumentPage { items; total }`, `documents/types.ts:16-19`).
- `useGenerationList`: `useAsyncData` con `initialData: { items: [], total: 0 }`; devuelve
  `{ generations: data.items, total: data.total, isLoading, isFetching, error, reload }`.
  Sin polling (igual que hoy).
- `GenerationsPage`: `const { generations, total, … } = useGenerationList()` y pasa
  `loadedCount={generations.length}` y `serverTotal={total}` a `GenerationListCard`.
- `historyService.listExecutions`: devuelve `{ records: generations.map(toExecutionRecord),
  total }`; tipo `ExecutionListPage` en `history/types.ts`. `downloadExecutions` cambia
  `(await this.listExecutions()).filter(…)` por `(await this.listExecutions()).records.filter(…)`.
- `useExecutions`: `initialData: { records: [], total: 0 }`; devuelve `{ records:
  data.records, total: data.total, isLoading, error, reload, remove }`; en `remove`, al
  mutar: `records: previous.records.filter(…)` y `total: Math.max(0, previous.total -
  deletedIds.length)` (como `useDocuments.ts:61-64`).
- `HistoryPage`: pasa `loadedCount={records.length}` y `serverTotal={total}` a
  `ExecutionHistoryTableCard`.
- Nada de esto toca el backend: `/generations` ya responde `pagination.total`.

### 5.2 El aviso (D-1, D-2, D-5)

Props nuevas en `GenerationListCardProps` (`GenerationListCard.tsx:29-67`) y en
`ExecutionHistoryTableCardProps` (`ExecutionHistoryTableCard.tsx:26-64`), con los mismos
nombres, comentario y semántica que `DocumentsTableCard.tsx:32-38`:

- `loadedCount: number` — filas cargadas antes de filtrar (máx. 100: `generations.length` /
  `records.length`).
- `serverTotal: number` — total que informa el backend (`pagination.total`).

Render en ambas: dentro de la rama sin error, justo antes de `<DataTable>` (hoy `<DataTable>`
es el único hijo del `else` en `GenerationListCard.tsx:411-421` y
`ExecutionHistoryTableCard.tsx:284-303`), envolviendo en un fragmento:

```tsx
{!isLoading && serverTotal > loadedCount && (
    <Alert severity="info" variant="outlined">
        …
    </Alert>
)}
```

No se muestra con `isLoading`, ni en la rama de `errorMessage`, ni cuando `serverTotal <=
loadedCount` o `loadedCount === 0`.

Textos exactos:

- **Historial**: «Mostrando las {loadedCount} más recientes de {serverTotal} generaciones. La
  búsqueda y los filtros solo cubren las mostradas.»
- **Resultados**: «Mostrando las {loadedCount} más recientes de {serverTotal} generaciones. La
  búsqueda, los filtros y el orden solo cubren las mostradas.»
- **Documentos**: sin cambios: «Mostrando los primeros {loadedCount} de {serverTotal}
  documentos (los más recientes). La búsqueda solo cubre los mostrados.»

El aviso no se oculta al filtrar: describe la ventana cargada y compara `serverTotal` con
`loadedCount` (no con `totalCount` filtrado), igual que en Documentos.

### 5.3 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se replica en Historial y Resultados el aviso de Documentos: visible solo cuando `pagination.total` supera los registros cargados. | Fijada (responsable, chat 2026-12-28) |
| D-2 | Textos exactos de §5.2 (Historial: «La búsqueda y los filtros…»; Resultados: «La búsqueda, los filtros y el orden…»; Documentos sin cambios). | Fijada (responsable, chat 2026-12-28) |
| D-3 | Las tres tablas siguen cargando una sola página de 100 (`limit=100`) y filtrando/ordenando/paginando en cliente; no se pagina contra el backend. | Fijada (responsable, chat 2026-12-28) |
| D-4 | Documentos no cambia (ya muestra el aviso). | Fijada (responsable, chat 2026-12-28) |
| D-5 | El aviso es un `Alert` info outlined dentro de la tarjeta, encima de la tabla, con las props `loadedCount`/`serverTotal` como en `DocumentsTableCard`. | Fijada (responsable, chat 2026-12-28) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/types.ts` | Añade `GenerationListPage { items; total }` |
| 2 | `frontend/src/features/generation/services/generationService.ts` | `listGenerations` devuelve `{ items, total }` (`:188-199`) |
| 3 | `frontend/src/features/generation/hooks/useGenerationList.ts` | Expone `total` (initialData `{ items, total }`) (`:11-24`) |
| 4 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Pasa `loadedCount` y `serverTotal` (`:113`, `:257`) |
| 5 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Props `loadedCount`/`serverTotal` y `Alert` antes de `DataTable` (`:29-67`, `:411-421`) |
| 6 | `frontend/src/features/history/types.ts` | Añade `ExecutionListPage { records; total }` |
| 7 | `frontend/src/features/history/services/historyService.ts` | `listExecutions` devuelve `{ records, total }`; `downloadExecutions` usa `.records` (`:24-30`, `:57-60`) |
| 8 | `frontend/src/features/history/hooks/useExecutions.ts` | Expone `total`; `remove` lo descuenta (`:23-54`) |
| 9 | `frontend/src/features/history/pages/HistoryPage.tsx` | Pasa `loadedCount` y `serverTotal` (`:48-49`, `:175-181`) |
| 10 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Props y `Alert` antes de `DataTable` (`:26-64`, `:284-303`) |
| 11 | `frontend/src/features/generation/services/generationService.test.ts` | Espera `{ items, total }` (`:306-331`); caso con `total` > `items` |
| 12 | `frontend/src/features/generation/hooks/useGenerationList.test.ts` | Mocks y aserción de `total` (`:37`, `:51`) |
| 13 | `frontend/src/features/history/services/historyService.test.ts` | Mocks, `total` y `downloadExecutions` (`:51-56`, `:92`, `:104`) |
| 14 | `frontend/src/features/history/hooks/useExecutions.test.ts` | Mocks, `total` y descuento al eliminar (`:39`, `:56`, `:71`) |
| 15 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | Mock del hook con `total` (`:21-29`); caso con aviso |
| 16 | `frontend/src/features/history/pages/HistoryPage.test.tsx` | `makeExecutions` con `total` (`:49-60`); caso con aviso |
| 17 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` | `renderCard` con las props nuevas (`:29-62`); test del aviso |
| 18 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` | `makeProps` con las props nuevas (`:22-44`); test del aviso |
| 19 | `frontend/docs/issues/issue_d-29_aviso_tope_tablas.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- `frontend/src/features/documents/**` (Documentos ya cumple; su test no cambia).
- `frontend/src/shared/components/{DataTable,BaseCard,BulkActions,RowActionButton,StatusChip}.tsx`.
- Backend: `backend/ai_service/services/generations.py:187`,
  `backend/ai_service/schemas/generations.py:159`, `backend/docs/openapi.yaml`.
- `useHistoryQuery.ts` y los utils de filtrado/orden/paginación.
- d-27 y sus textos (el texto fijo del Historial lo retira d-27).
- Configuración, `package.json`/`package-lock.json` y documentos de otros issues.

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

Comprobaciones:

- `grep -rn "Mostrando las" frontend/src` muestra los textos nuevos en los dos componentes de
  tarjeta y en sus tests (Historial y Resultados); el texto de Documentos no cambia.
- Tests nuevos esperados:
  - `GenerationListCard.test.tsx`: con `loadedCount: 100, serverTotal: 145` muestra
    «Mostrando las 100 más recientes de 145 generaciones. La búsqueda y los filtros solo
    cubren las mostradas.»; con `serverTotal: 100` no aparece; con `isLoading: true` no
    aparece; con `errorMessage` no hay aviso (no hay tabla).
  - `ExecutionHistoryTableCard.test.tsx`: análogo con «La búsqueda, los filtros y el orden
    solo cubren las mostradas.».
  - `generationService.test.ts`: `listGenerations` devuelve `{ items, total }` con
    `total = pagination.total` (DTO con `total` > `items.length`).
  - `useGenerationList.test.ts`: expone `total`.
  - `historyService.test.ts`: `listExecutions` devuelve `{ records, total }`;
    `downloadExecutions` sigue filtrando por ids.
  - `useExecutions.test.ts`: expone `total`; al eliminar descuenta `deletedIds.length` (y no
    baja de 0).
  - `GenerationsPage.test.tsx` y `HistoryPage.test.tsx`: con `total` > cargadas se ve el
    aviso; con `total` igual a las cargadas, no.
- Suite completa verde; cobertura sin bajar los umbrales de `vitest.config.ts`.

### 7.2 Checklist manual (navegador)

1. **Historial** con 100 generaciones o menos: no aparece aviso en la tarjeta. Con más de 100
   (backend con >100 generaciones o mock): encima de la tabla sale el `Alert` info outlined
   «Mostrando las 100 más recientes de N generaciones. La búsqueda y los filtros solo cubren
   las mostradas.»; al buscar o filtrar, el aviso sigue visible y el contador de la
   paginación refleja los filtrados; al eliminar y recargar, N baja.
2. **Resultados** con más de 100: mismo aviso con «La búsqueda, los filtros y el orden solo
   cubren las mostradas.»; al ordenar por cualquier columna, el aviso sigue; con 100 o menos
   no aparece.
3. **Documentos** con más de 100: el aviso de siempre, sin cambios de texto ni posición.
4. Estados: durante la carga (`isLoading`) no hay aviso; con error de carga no hay aviso; con
   la lista vacía no hay aviso.
5. Revisar 390 px en las tres vistas: el `Alert` no desborda ni tapa la tabla; consola sin
   errores.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issues-d-24-a-d-28` (este `.md`).
2. Crear la rama `issue_d-29` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-29_aviso_tope_tablas.md` e impleméntalo según su tabla §6 y
las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-5. Al terminar actualiza el
issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los comandos y del
checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1 a D-5 están fijadas en §5.3. El responsable confirmó en chat el
2026-12-28 uniformar las tres tablas con el aviso que ya existe en Documentos (D-1).

## 9. Riesgos

- **Firma de servicios y hooks:** `listGenerations` y `listExecutions` pasan de devolver un
  array a `{ items|records, total }`; hay que actualizar consumidores y mocks listados en
  §2.4, y `downloadExecutions`, que reutiliza `listExecutions`.
- **Duplicidad transitoria con d-27 si se implementa antes:** el Historial conservaría el
  texto fijo de la cabecera («Se muestran hasta 100 generaciones…») y además el aviso;
  desaparece al implementar d-27. Ramas separadas; ambas tocan `GenerationListCard.tsx`
  (regiones distintas) y `GenerationListCard.test.tsx`.
- **Total y filtros:** el aviso compara `serverTotal` con `loadedCount` (no con `totalCount`
  filtrado); si se comparase con los filtrados saldría siempre al filtrar. Mantener la
  condición de Documentos.
- **Descuento del total al borrar:** si `remove` no descuenta, tras eliminar el aviso puede
  mostrar un total viejo o desaparecer antes de tiempo; el Historial recarga del backend y ya
  trae el total nuevo.
- **Nombres de props:** reutilizar `loadedCount`/`serverTotal` (no inventar `total`/`loaded`)
  para que las tres tarjetas se lean igual.
- **Cobertura:** las ramas nuevas del `Alert` y del descuento de total necesitan tests; no
  bajar umbrales.

## 10. Criterios de cierre

- [x] Historial y Resultados muestran el aviso de §5.2 solo cuando `serverTotal > loadedCount`
      y sin error ni carga; con 100 o menos no se renderiza.
- [x] Documentos queda igual (su test `:102-114` pasa sin editar).
- [x] `pagination.total` llega a las tarjetas: `generationService.listGenerations` →
      `useGenerationList` → `GenerationsPage` y `historyService.listExecutions` →
      `useExecutions` → `HistoryPage` (con `downloadExecutions` adaptado y `total` descontado
      al eliminar en Resultados).
- [x] Tests nuevos/actualizados según §6 y §7; suite completa verde.
- [x] `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
      `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); `DataTable`, backend y
      `features/documents/**` sin tocar.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `58ab92d` (2026-12-28) |
|---|---|
| Aviso de Documentos (modelo) | `frontend/src/features/documents/components/DocumentsTableCard.tsx:32-38,294-298` · `DocumentsPage.tsx:194-198` · `useDocuments.ts:28,61-64,74` · `documentsService.ts:20,36-44` · `frontend/src/features/documents/constants.ts:4` |
| Test del aviso de Documentos | `DocumentsTableCard.test.tsx:102-114` |
| Límite y lista de generaciones | `useGenerationList.ts:6,11-24` · `generationService.ts:188-199` · `GenerationListCard.tsx:234-235,411-421,455-458` · `GenerationsPage.tsx:113,257-260` |
| Límite y lista de Resultados | `historyService.ts:13-30,57-60` · `useExecutions.ts:23-54` · `HistoryPage.tsx:48-49,175-181` · `ExecutionHistoryTableCard.tsx:284-303,328-332` |
| Total en la API | `generationDto.ts:77-86` · `backend/ai_service/services/generations.py:187` · `backend/ai_service/schemas/generations.py:159` · `documentsService.ts:43` |
| Tipos espejo | `frontend/src/features/documents/types.ts:16-19` |
| Tests y mocks a actualizar | `generationService.test.ts:306-331` · `useGenerationList.test.ts:37,51` · `historyService.test.ts:51-56,92,104` · `useExecutions.test.ts:39,56,71` · `GenerationsPage.test.tsx:21-29` · `HistoryPage.test.tsx:49-60` · `GenerationListCard.test.tsx:29-62,72` · `ExecutionHistoryTableCard.test.tsx:22-44` |
| Issue relacionado | d-27 (retira el texto fijo del Historial, n.º 10 de su §5.1) |

## 12. Pendientes para la serie (d-30+; NO en este issue)

- Resto de la tanda: d-24 (colores de los iconos del archivo), d-25 (estado duplicado en el
  pipeline), d-26 (quitar el aviso superior de generación en curso), d-27 (textos de
  descripción redundantes) y d-28 (atajos de teclado de vista y tablas).
- Paginación real contra el backend (`offset`) en las tres tablas si se quiere levantar el
  tope de 100: cambio mayor (carga por página y filtros/orden en servidor), fuera de D-3.
- El siguiente número libre tras la tanda es d-30.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2026-12-29). Rama `issue_d-29`; mergeada en `main` con la PR #200 (`ef280c6`, 2026-12-29).

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2 (`frontend/src` no cambió entre `58ab92d` y `20b3a0d`, base de la rama). Dos
precisiones: la condición incluye `loadedCount > 0`, como pide el texto de §5.2 (el fragmento de código no lo
llevaba), para no decir «las 0 más recientes» al eliminar en Resultados todo lo cargado; y en Historial el
`Alert` lleva `mb: 2`, porque esa tarjeta no separa a sus hijos.

### 13.2 Evidencia de pruebas

Con Node 24.24.0: con la 22.12 instalada en el equipo `jsdom` no arranca, tampoco en `main`. Por falta de
RAM, las dos suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 2 workers) unidos con
`--merge-reports`, y en parte de ellos con `--testTimeout=20000`: con el equipo cargado, algunos tests pasaban
por poco de los 5 s por defecto. Los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 85 passed (85) · Tests 854 passed (854)
npm run test:coverage   Test Files 85 passed (85) · Tests 854 passed (854)
                        Statements 98.81 % · Branches 96.85 % · Functions 98.92 % · Lines 99.27 %
npm run perf:check      inicial 224.2 kB gzip (≤ 250) · chunk más pesado 147.4 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×850 y 390×850, con las
respuestas de la API simuladas. No se probó contra un backend real.

| # | Resultado |
|---|---|
| 1 | ✔ Con 100 no sale; con 145 sale el texto exacto y sigue al filtrar. Eliminar y recargar no se probó en navegador |
| 2 | ✔ Mismo aviso con su texto; sigue al filtrar y al ordenar; con 100 no sale |
| 3 | ✔ Documentos, sin cambios de texto ni posición |
| 4 | ✔ Cargando, con error y con la lista vacía: sin aviso, en las tres vistas |
| 5 | ✔ A 390 px no desborda y queda encima de la tabla. Consola sin errores |

### 13.4 Revisión y cierre (2026-12-29)

El responsable confirmó en chat que el cambio funciona correctamente («ya está comprobado que sí
funcionan correctamente», 2026-12-29); la implementación ya estaba en `main` con la PR #200
(`ef280c6`, 2026-12-29). Este cierre es documental: cabecera a ✅ y §13; sin cambios de código.
Los pendientes de la serie siguen en §12 y no bloquean el cierre.

Citas históricas de §2/§5/§7 fuera de rango en `verify_refs.py` tras implementaciones posteriores (no se
reescriben): `historyService.ts` tiene hoy 53 líneas (d-13 retiró `downloadExecutions`; su equivalente,
`getResultsBundle`, está en `:46-52`) y `historyService.test.ts` 98 (`:104` pedía 104).
