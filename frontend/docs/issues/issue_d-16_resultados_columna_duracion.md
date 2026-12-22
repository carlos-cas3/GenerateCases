# Issue d-16 — Resultados: columna «Duración» en la tabla de generaciones

> **Estado:** 🔲 redactado (2026-12-22; pendiente de implementar)
> **Rama:** este .md vive en `docs/issues-d-15-a-d-18`, empujada a `origin/docs/issues-d-15-a-d-18`
> (base `main` `34b53c8`, 2026-12-22). La implementación parte de esta rama (o de una nueva
> creada desde ella) para que el .md y el código viajen juntos; `main` no se toca.
> **Numeración:** d-16. **NO consume** d-15, d-17 ni d-18 (redactados en esta misma tanda);
> el siguiente libre es d-19. Comprobado el 2026-12-22 en todas las ramas remotas
> (`git ls-tree --name-only origin/<rama> frontend/docs/issues/`) y en GitHub
> (`gh issue list -R carlos-cas3/GenerateCases --state all`): no existe d-16.
> Relacionado en GitHub: **#104** (OPEN, «En la vista de historial de ejecuciones, agregar una
> columna de duración»). Se interpreta «historial de ejecuciones» como la tabla de **Resultados**
> (`/results`, `ExecutionHistoryTableCard`), que es la que lista las generaciones/ejecuciones
> con su fecha de término y estado; la misma columna en «Historial de generaciones»
> (`/generations`) queda fuera y anotada en §12.
> **Prioridad:** baja-media · **Depende de:** nada funcional (el backend ya devuelve
> `started_at`/`completed_at` y el frontend ya tiene `formatDuration`) · **Tipo:** frontend
> (columna, mapeo de dato y tests); sin backend, sin contrato, sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar, con refs verificadas sobre
> `main` `34b53c8` el 2026-12-22. Quien implementa contrasta §2 con el árbol vivo antes de
> tocar; si algo no coincide (p. ej. cambian las columnas o el tipo `ExecutionRecord`), lo anota
> en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del
> frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.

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

Refs verificadas sobre `main` `34b53c8` el 2026-12-22.

### 2.1 La tabla de Resultados y sus columnas

- Columnas actuales (`ExecutionHistoryTableCard.tsx:276-323`): checkbox · Documento · Fecha
  de término (`completedAt`, con Tooltip «Subida el…») · Estado · HU · RF · CP · Clustering ·
  Acciones. `COLUMN_COUNT = 9` (`:76`) se usa para el skeleton (`:332`) y el `colSpan` del
  estado vacío (`:352`).
- Las columnas de documento, fecha y conteos son ordenables (`SORTABLE` en `:78-102` y
  `SortableHeader` en `:286-313`); Estado, Clustering y Acciones no. El orden se resuelve en
  `useHistoryQuery` → `sortRecords` (`historyQuery.ts:50-111`), con `SortKey` en
  `history/types.ts:28-33` y `DEFAULT_DIRECTION` en `history/constants.ts:17-23`.
- Las filas se alimentan de `historyService.listExecutions` (`historyService.ts:18-26`), que
  pide `GET /generations?limit=100` y convierte cada `Generation` con `toExecutionRecord`
  (`history/executionDetail.ts:5-17`). `ExecutionRecord` (`history/types.ts:3-17`) tiene
  `uploadedAt` (= `createdAt`), `completedAt` y conteos, pero **no** `startedAt`.
- La fecha de término que se pinta es `record.completedAt` con Tooltip de `uploadedAt`
  (`ExecutionHistoryTableCard.tsx:437-454`); los conteos usan `count(value) => value ?? "—"`
  (`:139`) y alineación derecha con `numericCell` (`:405-477`).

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
- `ExecutionHistoryTableCard`: nueva columna, celda, Tooltip opcional, y encabezado ordenable;
  `COLUMN_COUNT` 9 → 10; actualizar skeleton/vacío.
- `SortKey` + `DEFAULT_DIRECTION` + `sortRecords` + `useHistoryQuery` si se adopta la columna
  ordenable (recomendado, §5.3).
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
- **Qué duración se muestra:** `startedAt → completedAt` (duración del pipeline), no
  `uploadedAt → completedAt` (que incluiría la cola). Es la misma que «Duración total» de la
  vista de ejecución (`ExecutionPage.tsx:448`). `formatDuration` devuelve `undefined` si
  falta alguna marca o el resultado es inválido → celda «—».
- **Formato:** se reutiliza `formatDuration` de `@/features/generation` (importar por su
  índice público; ya lo usan `history/**` para otros tipos). No reformatear manualmente ni
  añadir dependencias.

### 5.2 Columna en la tabla

- Orden de columnas recomendado: Documento · Fecha de término · **Duración** · Estado · HU ·
  RF · CP · Clustering · Acciones (entre las dos columnas de tiempo/estado; el checkbox y
  Acciones quedan donde están).
- Encabezado: `SortableHeader` si se adopta §5.3; si no, `<TableCell sx={{ fontWeight: 600
  }}>Duración</TableCell>`. `aria`/texto visible en español; sin abreviatura.
- Celda: `align="right"` con `numericCell` (tabular-nums), texto
  `formatDuration(record.startedAt, record.completedAt) ?? "—"`. Opcionalmente Tooltip con
  el inicio y el fin exactos (`Inicio: … · Fin: …`) usando `formatDateTime`; si se añade,
  `describeChild` como el Tooltip de la fecha (`:442-445`).
- Actualizar `COLUMN_COUNT` (9 → 10); skeleton y `colSpan` lo heredan (`:332,352`). Ajustar
  `minWidth` de la tabla si hace falta para que no aparezca scroll horizontal en escritorio
  (hoy 960 px, `:274`).

### 5.3 Orden por duración (recomendado)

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
- `ExecutionHistoryTableCard.tsx`: añadir la entrada al mapa `SORTABLE` (clave `"duration"`,
  etiqueta «Duración») y usar `SortableHeader`, como las columnas de conteo.
- Alternativa mínima (O-1): columna no ordenable; no tocar `SortKey`/`constants`/
  `historyQuery`. Se recomienda la ordenable por consistencia con las demás métricas.

### 5.4 Empty/loading y accesibilidad

- Skeleton: una celda más por fila (el `COLUMN_COUNT` actualizado lo cubre).
- Estado vacío: `colSpan={COLUMN_COUNT}` actualizado.
- La celda «—» no necesita `aria-label` especial; si se añade Tooltip, el texto visible sigue
  siendo «—» y el Tooltip describe («Inicio … · Fin …»).

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/history/types.ts` | `startedAt: string | null` en `ExecutionRecord` (`:3-17`); `"duration"` en `SortKey` (`:28-33`) si §5.3. |
| 2 | `frontend/src/features/history/utils/executionDetail.ts` | `startedAt: generation.startedAt ?? null` en `toExecutionRecord` (`:5-17`). |
| 3 | `frontend/src/features/history/utils/duration.ts` (**NUEVO**) | Helper puro `durationMs(startedAt, completedAt): number | null` (mismo criterio que `formatDuration`). |
| 4 | `frontend/src/features/history/constants.ts` | `DEFAULT_DIRECTION.duration = "desc"` (`:17-23`) si §5.3. |
| 5 | `frontend/src/features/history/utils/historyQuery.ts` | Caso `"duration"` en `sortRecords` (`:50-111`) usando `durationMs`; `null` al final. |
| 6 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Columna y celda «Duración»; `COLUMN_COUNT` 9 → 10 (`:76`); `SORTABLE.duration` y `SortableHeader` (`:78-102,286-313`); `minWidth` si aplica. |
| 7 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` | Casos nuevos: columna, «—» sin marcas, valor formateado, orden por duración; actualizar el conteo de columnas/skeleton. |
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
  - Skeleton y estado vacío no rompen con la columna nueva (conteo 10).
  - Si §5.3: pulsar «Duración» ordena por ms en ambos sentidos y deja las filas sin duración
    al final; el orden por defecto sigue siendo `completedAt` desc.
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
3. Si la columna es ordenable: clic en «Duración» ordena descendente, segundo clic ascendente;
   las filas con «—» quedan al final; el indicador de orden y el `aria-sort` se comportan
   como en las otras columnas.
4. Filtrar por texto/estado/clustering mantiene la columna y los valores; la paginación y el
   selector de filas por página siguen bien; el skeleton de carga tiene una columna más y no
   descuadra; el estado vacío ocupa el ancho completo.
5. En móvil/390 px la tabla no desborda más que antes (o el scroll horizontal es el mismo);
   Tooltip si se añadió se ve y no tapa el texto.
6. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; anotar el tamaño de la carga inicial.

### 7.3 Orden de trabajo, commits y handoff

1. El implementador parte de `origin/docs/issues-d-15-a-d-18` (donde vive este .md) o de una
   rama nueva creada desde ella; **no trabaja en `main`**.
2. Un commit de implementación (código + tests + actualización de fixtures) que compile y
   pase la suite; actualizar este .md en sitio (cabecera 🟡, checklist, §13 con evidencia
   real) en el mismo push.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run test`,
   `npm run test:coverage`, `npm run lint`, `npm run build` y `npm run perf:check`, más el
   resultado del checklist manual §7.2.
4. El responsable revisa visualmente y cierra (✅); nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — ¿Columna ordenable?** Recomendado: sí, reutilizando el patrón de los conteos
  (`SortKey` `"duration"`, `DEFAULT_DIRECTION` desc, `SortableHeader`) y un helper
  `durationMs` para ordenar sin duplicar el parseo. Alternativa mínima: columna no ordenable
  (solo celda y encabezado); menos código pero inconsistente con que todas las métricas de la
  tabla se ordenan.
- **O-2 — Posición exacta y Tooltip.** Recomendado: después de «Fecha de término», alineada a
  la derecha, con Tooltip opcional `Inicio: <fecha> · Fin: <fecha>`; alternativas: al final
  antes de Acciones, o sin Tooltip. Si se elige Tooltip, describirlo con `describeChild` como
  el de la fecha.
- **O-3 — ¿Duración desde `startedAt` o desde `uploadedAt`?** Recomendado: `startedAt` (inicio
  real del pipeline), igual que la vista de ejecución; usar `uploadedAt` incluiría la cola y
  no coincidiría con «Duración total». Si el responsable prefiere el tiempo total desde la
  subida, anotarlo en §13 y cambiar el helper.
- **O-4 — ¿Extender también a «Historial de generaciones»?** Recomendado en este issue: no;
  allí la columna «Fecha» es `createdAt` y la vista ya tiene bloqueo/estados propios; queda en
  §12 como pendiente si se pide.

## 9. Riesgos

- **Campo obligatorio en `ExecutionRecord`:** añadir `startedAt: string | null` rompe
  type-check y tests de todos los sitios que construyen registros (`history/**` y mocks de
  tests). Mitigación: actualizar las fábricas en el mismo commit; `npm run build` lo detecta.
- **Duración engañosa:** si se usa `uploadedAt` en vez de `startedAt`, la cifra incluye la
  cola y no cuadra con la vista de ejecución; documentado en O-3 y testeado con una fila cuya
  `uploadedAt` y `startedAt` difieran.
- **Zona horaria/formato:** `formatDuration` trabaja con `Date.parse` de ISO del backend; no
  usar `new Date()` local ni restar strings a mano.
- **Orden con nulos:** un comparador ingenuo (`a.duration - b.duration`) deja los `null` como
  0 y los mezcla; usar `compareNullable`/null al final y cubrirlo con tests.
- **Columnas y skeleton:** olvidar `COLUMN_COUNT` descuadra skeleton y vacío; test de conteo
  de celdas o de `aria-colcount` si existe.
- **Presupuesto/cobertura:** cambio pequeño sin librerías; vigilar `perf:check` y umbrales.

## 10. Criterios de cierre

- [ ] `ExecutionRecord.startedAt` añadido y mapeado en `toExecutionRecord`; fixtures y tests
      actualizados sin errores de tipos.
- [ ] Columna «Duración» visible en Resultados entre «Fecha de término» y «Estado», alineada a
      la derecha, con `formatDuration(startedAt, completedAt) ?? "—"`.
- [ ] Filas activas/sin marcas/inválidas muestran «—» sin lanzar.
- [ ] Orden por duración (si O-1): asc/desc por ms, nulos al final, `aria-sort`/indicador como
      las demás; orden por defecto sin cambios.
- [ ] `COLUMN_COUNT` y skeleton/vacío actualizados; sin desbordes nuevos en escritorio/móvil.
- [ ] Tests nuevos de celda, mapeo, helper y orden; `npm run lint`, `npm run build`,
      `npm run test`, `npm run test:coverage` y `npm run perf:check` verdes con output real en
      §13.
- [ ] Sin cambios fuera de §6 (`git show --stat` acotado); backend/contrato intactos; sin
      dependencias nuevas.
- [ ] Checklist manual §7.2 corrido y anotado en §13 (incluida la comparación con «Duración
      total» de la vista de ejecución).
- [ ] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado, §13 con
      evidencia real, rama/commit empujados; el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `34b53c8` (2026-12-22) |
|---|---|
| Tabla de Resultados | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:76,78-102,139,276-323,332,352,437-477` |
| Tipo y mapeo del registro | `frontend/src/features/history/types.ts:3-39` · `frontend/src/features/history/utils/executionDetail.ts:5-17` |
| Orden y constantes | `frontend/src/features/history/constants.ts:17-23` · `frontend/src/features/history/utils/historyQuery.ts:50-111` · `frontend/src/features/history/hooks/useHistoryQuery.ts:22-81` |
| Dato y formato de duración | `frontend/src/features/generation/services/generationMappers.ts:37-47,92-93,108-115` · `frontend/src/features/generation/index.ts:11` · `frontend/src/features/generation/pages/ExecutionPage.tsx:328-330,448` · `frontend/src/features/generation/components/StageRail.tsx:146-149` |
| DTO y contrato | `frontend/src/features/generation/services/generationDto.ts:39-40,71-72` · `frontend/src/features/generation/services/generationService.ts:105-115` · `backend/ai_service/schemas/generations.py:130-143` |
| Carga de Resultados | `frontend/src/features/history/services/historyService.ts:13-26` · `frontend/src/features/history/hooks/useExecutions.ts:10-35` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` · `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` · `frontend/src/features/history/utils/historyQuery.test.ts` · `frontend/src/features/history/pages/HistoryPage.test.tsx` |

## 12. Pendientes para la serie (d-19+; NO en este issue)

- Replicar la columna «Duración» en «Historial de generaciones» (`GenerationListCard`) si el
  responsable lo pide; allí `Generation` ya tiene `startedAt`/`completedAt` y el formato sería
  el mismo (`formatDuration`), con su propio orden si se quiere.
- Mostrar tiempo transcurrido en vivo para generaciones activas (requiere tick y política de
  actualización que hoy no existe en la tabla de Resultados).
- Mostrar duración por etapa en línea dentro de la tabla (hoy está en el detalle de la etapa,
  `StageDetailDialog.tsx:305`); no se pide aquí.

## 13. Estado de implementación

<!-- Lo llena quien implementa. Cabecera a 🟡, checklist marcado, evidencia real de lint/build/
test/test:coverage/perf:check y rama/commit. Sin implementar: 🔲 redactado el 2026-12-22. -->

**Estado:** 🔲 pendiente de implementar.

### 13.1 Contraste de §2 con el árbol vivo

<!-- Anotar aquí cualquier diferencia encontrada antes de tocar código. -->

### 13.2 Evidencia de pruebas

<!-- Pegar output real de npm run lint, npm run build, npm run test, npm run test:coverage y
npm run perf:check, y el tamaño de la carga inicial. -->

### 13.3 Prueba manual

<!-- Resultado del checklist §7.2 y observaciones. -->
