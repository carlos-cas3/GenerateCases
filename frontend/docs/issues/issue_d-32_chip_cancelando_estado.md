# Issue d-32 — Chip de estado «Cancelando…» en gris mientras la cancelación está pendiente

> **Estado:** ✅ cerrado (2027-01-02): probado en local por el responsable (2026-12-30) y mergeado en `main` con la PR #221 (`f4d3e6b`, 2026-12-30); evidencia en §13 y cierre en §13.5.
> **Rama:** el `.md` se redactó en la rama `docs/issue-d-32` (PR #217, base `origin/main` `1eb9817`, 2026-12-30); la implementación va en la rama `issue_d-32`, creada desde `main` tras ese merge y mergeada en `main` con la PR #221 (`f4d3e6b`, 2026-12-30). La rama de este cierre (`docs/cierre-d-31-a-d-34`) solo actualiza la documentación.
> **Numeración:** d-32. **NO consume** d-28 (🔲 redactado en `main`, atajos de teclado: ramas
> separadas); d-31 quedó en `main` con la PR #216 (`1eb9817`, 2026-12-30). Comprobado el
> 2026-12-30 en todas las ramas remotas y locales y en GitHub: no existía d-32.
> **Prioridad:** baja · **Depende de:** nada funcional (independiente de d-28 🔲 y de d-31) ·
> **Tipo:** frontend (chip de estado de una generación que cancela y celdas Estado de las tablas;
> tests); sin backend, sin contrato, sin dependencias nuevas.
> **Relacionado en GitHub:** ninguno (el pedido salió en chat el 2026-12-30; no se abrió issue de
> GitHub). Cambia el criterio que d-23 dejó aceptado en su checklist («En ejecución» +
> «Cancelando…»; al refrescar, «Cancelada»): desde este issue la fila que cancela muestra un
> solo chip «Cancelando…». Se apoya en la regla de d-05 §5 («mostrar «Cancelando…» junto al chip
> o en el botón») y la concentra en el chip.
> **Interpretación del pedido (2026-12-30):** el responsable reportó en chat que al dar «Cancelar»
> a una generación el chip sigue diciendo «En ejecución» mientras la acción/botón ya está en
> «Cancelando…», y que en las tablas se ve «En ejecución» arriba con «Cancelando…» debajo; pidió
> que el chip cambie al pedir cancelar, en gris/neutro como el color de «Cancelar», y que se
> redacte como d-32.
> **Nota de uso:** §2 y §11 están verificados sobre `origin/main` `1eb9817` el 2026-12-30. Quien
> implementa contrasta §2 con el árbol vivo antes de tocar; si algo no coincide, lo anota en §13
> y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones:** D-1 fijada por el responsable en chat (2026-12-30): el chip pasa a
> «Cancelando…» en tono neutro/gris mientras la cancelación está pedida y el pipeline no cierra.
> D-2..D-5 son propuestas de redacción (2026-12-30; confirmar al revisar el `.md`).

## 1. Qué hay que hacer (resumen ejecutivo)

Al pedir la cancelación de una generación (`POST /generations/{id}/cancel`, 202), el backend
registra `cancelled_at` pero **no cambia `status`**: la generación sigue `running` hasta que el
pipeline se detiene. La UI ya deriva de ahí el estado transitorio `isCancelling` (activo +
`cancelled_at`), pero hoy solo lo usa para el subtítulo y el botón; el chip de estado se pinta
solo con `status`, así que sigue diciendo «En ejecución». En las dos tablas además se duplica:
chip «En ejecución» y debajo un subtítulo «Cancelando…».

Se cambia el chip para que, cuando `isCancelling` es cierto, diga «Cancelando…» con el tono
neutro (gris) y el icono de cancelación de «Cancelada», en las cuatro vistas que muestran el
estado de una generación: Historial de generaciones, Resultados, la vista de seguimiento (la que
abre «Ver pipeline») y «Generaciones recientes». En las dos tablas se retira el subtítulo
«Cancelando…» (el chip ya lo dice). Para que «Generaciones recientes» pueda saberlo, se agrega
`cancelledAt` a `RecentExecution` y a `mapRecentExecution` (el DTO ya trae `cancelled_at`).

No cambia nada más: «En ejecución» sigue para una activa sin cancelación pedida, «Cancelada»
llega cuando el backend cierra el pipeline, el filtro «En ejecución» sigue incluyendo la fila
que cancela (su `status` real sigue activo) y los botones/tooltips/diálogos quedan igual.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `1eb9817` el 2026-12-30.

### 2.1 De dónde sale el estado transitorio «Cancelando…»

- El contrato es explícito: `POST /generations/{id}/cancel` registra la intención en
  `cancelled_at` **sin cambiar `status`** y responde 202 con `status` aún `queued` o `running`
  (`backend/docs/openapi.yaml:530-548`); el campo `cancelled_at` del esquema `Generation` dice
  «Con `status` `queued` o `running`, la cancelación está en curso»
  (`backend/docs/openapi.yaml:1395-1400`; `backend/ai_service/schemas/generations.py:149-151`).
  El comentario del servicio del SPA repite la regla
  (`frontend/src/features/generation/services/generationService.ts:200-203`).
- En el frontend, `Generation` lleva `cancelledAt?: string` (`generation/types.ts:81-82`) y
  `generationMappers.ts` tiene la derivación compartida:
  - `isActiveStatus` (`:130-132`): `pending` o `in_progress`.
  - `isCancelling` (`:134-136`): `isActiveStatus(status) && cancelledAt !== undefined`.
- Ese `isCancelling` ya alimenta: la acción de fila en Historial (spinner, tooltip «Cancelando…»
  y `aria-label` «Cancelando…», `GenerationListCard.tsx:89-121`), la acción de fila en Resultados
  (`ExecutionHistoryTableCard.tsx:86-87,210-243`), el botón «Cancelando…» deshabilitado con
  spinner de la vista de seguimiento (`ExecutionPage.tsx:129-180`, texto en `:174`) y el
  subtítulo de las celdas Estado de ambas tablas.

### 2.2 Dónde se pinta hoy el chip y qué se ve al cancelar

Las cuatro vistas pintan `StatusChip` con el `status` de la generación; el chip no consulta
`cancelledAt`:

- **Historial de generaciones** (`/generations`, `GenerationListCard`): la celda «Estado»
  (`GenerationListCard.tsx:159-171`) pinta `<StatusChip status={generation.status} />` (`:163`)
  y, si `isCancelling(generation)`, un `<Typography variant="caption">Cancelando…</Typography>`
  debajo (`:164-168`). Con una activa + `cancelledAt` se ve chip «En ejecución» y «Cancelando…»
  debajo (el chip de la fila que cancela no cambia hasta que el pipeline cierra).
- **Resultados** (`/results`, `ExecutionHistoryTableCard`): la celda «Estado» (`:150-163`) repite
  el mismo bloque con su helper local `isCancelling` (`:87`, `cancelledAt !== null`): `<StatusChip
  status={record.status} />` en `:155` y subtítulo «Cancelando…» en `:156-160`.
- **Seguimiento** (`/generations/:id`, `ExecutionPage`, se abre con «Ver pipeline»): la cabecera
  pinta `<StatusChip status={generation.status} />` (`ExecutionPage.tsx:326-335`, chip en
  `:333`) y, al lado, `GenerationActions` pinta el botón «Cancelando…» con spinner y
  deshabilitado (`:142,168-175`). Se ve chip «En ejecución» + botón «Cancelando…».
- **Generaciones recientes** (`RecentExecutionsCard`, tarjeta de «Nueva generación»): pinta
  `<StatusChip status={execution.status} />` (`RecentExecutionsCard.tsx:107`) sobre
  `RecentExecution`, que solo tiene `id`, `documentName`, `createdAt` y `status`
  (`generation/types.ts:52-58`). `mapRecentExecution` (`generationMappers.ts:120-125`) descarta
  `dto.cancelled_at`, así que esta tarjeta no puede distinguir una generación que cancela y
  sigue mostrando «En ejecución» hasta que pasa a `cancelled` (el sondeo de 2 s de la tarjeta,
  `useRecentExecutions.ts:10-29`, ya refresca los datos mientras haya activas).

### 2.3 Qué ya existe y se reutiliza (sin tocar)

- `StatusChip` acepta un `label` que sobrescribe el texto por defecto
  (`frontend/src/shared/components/StatusChip.tsx:8-39`; usa `label ?? defaultLabel` en `:22`)
  y el tono/icono salen de `STAGE_STATUS_CONFIG[status]` (`:17,23`).
- `statusConfig.ts`: `in_progress` es «En ejecución» tono `primary` (`:14`); `cancelled` es
  «Cancelada» tono `neutral` (`:17`); el filtro «En ejecución» (`:39-45`) y `STATUS_LABEL`
  (`:26-33`) no se tocan.
- `StatusIcon`: `cancelled` pinta `CancelOutlinedIcon` (`:27-28`) con el color del tono
  (`:19`) y `in_progress` pinta un spinner (`:29-37`).
- Por tanto, `<StatusChip status="cancelled" label="Cancelando…" />` da exactamente el chip
  gris/neutro con icono de cancelación y el texto «Cancelando…», sin añadir un estado nuevo a
  `ExecutionStatus` (`shared/types.ts:1-10`) ni modificar `statusConfig`.
- `GenerationDto` ya trae `cancelled_at: string | null` (`generationDto.ts:74`), también en los
  ítems de lista (`GenerationListDto`, `:83-86`), así que el mapeo de recientes no necesita
  contrato nuevo.

### 2.4 Tests que fijan esto hoy

- `frontend/src/features/generation/components/GenerationListCard.test.tsx:147-192`
  («renderiza filas con estado, progreso, agrupación y cancelación en curso»): la generación
  `cancelling` es `status: 'pending'` + `cancelledAt` (`:160-163`); el test afirma «En
  ejecución» (`:172`, de otra fila `in_progress`) y «Cancelando…» (`:177`, hoy subtítulo).
- `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx:436-490`: la
  fila `cancelling` es `in_progress` + `cancelledAt` (`:438-443`); el test de `:468-476` afirma
  a la vez «En ejecución» (`:472`) y «Cancelando…» (`:473`), más el tooltip/motivo del botón
  (`:474`).
- `frontend/src/features/generation/pages/ExecutionPage.test.tsx:456-492`: el caso `cancelling`
  (`:476-491`) solo afirma el botón «Cancelando…» deshabilitado (`:490`); no mira el chip.
- `frontend/src/features/generation/components/RecentExecutionsCard.test.tsx:8-14,80-100`: el
  helper `makeExecution` no tiene `cancelledAt`; el test de lista afirma «En ejecución» (`:96`)
  para una `in_progress` sin cancelar.
- `frontend/src/features/generation/services/generationMappers.test.ts:225-240`
  (`mapRecentExecution`, `mapRecentExecutions`) y `:242-258` (`isCancelling`).
- `frontend/src/features/generation/services/generationService.test.ts:306-325`: afirma el
  `toEqual` de `listRecentExecutions`; los objetos esperados no llevan `cancelledAt` (si el
  mapper lo deja `undefined`, `toEqual` lo ignora).

### 2.5 Restricciones del repo que la implementación debe respetar

- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` (umbrales globales
  95/90/95/95 en `frontend/vitest.config.ts:22-27`) y `perf:check` en verde.
- No se toca el contrato ni el backend (`cancelled_at` ya existe en `Generation` y en
  `openapi.yaml`).
- No se añade un estado al enum `ExecutionStatus` ni al `Record` `STATUS_CONFIG`: el chip
  «Cancelando…» es una presentación de `isCancelling` y los filtros/acciones siguen leyendo el
  `status` real.

## 3. Objetivos medibles

1. En las cuatro vistas (Historial de generaciones, Resultados, seguimiento y Generaciones
   recientes), una generación activa con `cancelled_at` muestra un chip «Cancelando…» en tono
   neutro (el gris de «Cancelada») con el icono de cancelación, y no muestra «En ejecución» para
   esa generación.
2. Las celdas «Estado» de las dos tablas muestran un solo texto «Cancelando…» por fila: el chip;
   ya no hay subtítulo debajo.
3. Una activa sin `cancelled_at` sigue mostrando «En ejecución»; una `cancelled` terminada
   muestra «Cancelada» y nunca «Cancelando…» aunque conserve `cancelled_at`.
4. «Generaciones recientes» muestra «Cancelando…» cuando el DTO trae `cancelled_at` y
   `RecentExecution` lo conserva; una activa sin cancelar sigue «En ejecución».
5. El filtro «Estado» → «En ejecución» sigue encontrando la fila que cancela mientras siga
   activa; «Canceladas» sigue mostrando solo las terminadas; `statusConfig.ts` y los filtros no
   cambian.
6. Tests de §7.1 adaptados y nuevos; comandos de §7.1 en verde con output real en §13.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/components/GenerationListCard.tsx`: celda «Estado»
  (`:159-171`) con chip condicional y sin subtítulo.
- `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx`: celda «Estado»
  (`:150-163`) con chip condicional y sin subtítulo.
- `frontend/src/features/generation/pages/ExecutionPage.tsx`: chip de la cabecera (`:326-335`).
- `frontend/src/features/generation/components/RecentExecutionsCard.tsx`: chip de cada fila
  (`:107`).
- `frontend/src/features/generation/types.ts`: `RecentExecution.cancelledAt?: string` (`:52-58`).
- `frontend/src/features/generation/services/generationMappers.ts`: `mapRecentExecution`
  (`:120-125`) mapea `cancelledAt`; `isCancelling` (`:135-136`) amplía su tipo de parámetro para
  aceptar también `RecentExecution`.
- Tests: `GenerationListCard.test.tsx`, `ExecutionHistoryTableCard.test.tsx`,
  `ExecutionPage.test.tsx`, `RecentExecutionsCard.test.tsx`, `generationMappers.test.ts` (y
  `generationService.test.ts` si el cambio de objeto lo exige).
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- `frontend/src/shared/components/StatusChip.tsx`, `StatusIcon.tsx` y `statusConfig.ts`
  (etiquetas, tonos, iconos, `STATUS_LABEL` y `STATUS_FILTER_OPTIONS` no cambian).
- Backend, `backend/docs/openapi.yaml`, `backend/ai_service/schemas/generations.py`,
  `frontend/src/features/generation/services/generationDto.ts` y `generationService.ts`.
- Botones, acciones de fila, tooltips, `aria-label`, `disabledReason`, el diálogo
  `ConfirmCancelGenerationDialog`, los avisos `Snackbar`/`Alert` y `DocumentUploadCard`
  (cancelación del arranque; fase `cancelling`).
- El sondeo (`useExecutionProgress`, `useRecentExecutions`) y el refresco manual: las listas
  siguen sin sondear (d-23 D-2); «Cancelando…» pasa a «Cancelada» al pulsar «Actualizar» o
  volver a entrar, y en seguimiento/recientes por el sondeo que ya existe.
- `frontend/src/features/history/types.ts` y `utils/executionDetail.ts` (ExecutionRecord ya
  tiene `cancelledAt`), filtros, orden, paginación, selección, acciones en lote y demás columnas.
- Los chips de las etapas (`StageRail`, `StageDetailDialog`) no cambian.
- d-28 (atajos de teclado; ramas separadas) y la documentación de otros issues.

## 5. Diseño

### 5.1 Regla única (D-1)

Si `isCancelling` es cierto (generación activa con `cancelled_at`), el chip de estado de la
generación es:

```tsx
<StatusChip status="cancelled" label="Cancelando…" />
```

En cualquier otro caso se mantiene `<StatusChip status={...} />` con el estado real. Usar
`status="cancelled"` es solo para tomar el tono neutro y el icono `CancelOutlinedIcon` de
`StatusChip`/`StatusIcon`; el texto visible lo fija `label` («Cancelando…», con el mismo carácter
`…` que el resto de la app). El chip no lleva spinner; los spinners quedan en el botón de
seguimiento y en la acción de fila, que no se tocan.

`isCancelling` no se redefine: en `generationMappers.ts:134-136` se amplía el tipo del
parámetro de `Generation` a `Pick<Generation, "status" | "cancelledAt">` para poder pasarle
también `RecentExecution` (con `cancelledAt` opcional). `ExecutionHistoryTableCard` conserva su
helper local (`:87`) porque su `ExecutionRecord.cancelledAt` es `string | null`.

### 5.2 Las cuatro vistas (D-2, D-3)

- **Historial de generaciones** (`GenerationListCard.tsx:159-171`): la celda «Estado» queda:

  ```tsx
  cell: (generation) =>
      isCancelling(generation) ? (
          <StatusChip status="cancelled" label="Cancelando…" />
      ) : (
          <StatusChip status={generation.status} />
      ),
  ```

  Se borra el bloque `<Typography variant="caption">` con «Cancelando…» (`:164-168`). El
  import de `Typography` se conserva (se usa en la columna Documento y en el vacío).
- **Resultados** (`ExecutionHistoryTableCard.tsx:150-163`): misma celda con `record` y el
  helper local; se borra el subtítulo (`:156-160`). `Typography` sigue usándose en el vacío y
  en otros sitios.
- **Seguimiento** (`ExecutionPage.tsx:326-335`): en el bloque del chip (`:333`) se pinta el chip
  condicional con `isCancelling(generation)` (ya importado en `:33`). El botón «Cancelando…» con
  spinner y deshabilitado de `GenerationActions` (`:129-180`) queda igual: la cabecera mostrará
  a la vez chip «Cancelando…» y botón «Cancelando…», que es lo pedido.
- **Generaciones recientes** (`RecentExecutionsCard.tsx:107`): chip condicional con
  `isCancelling(execution)`. Para eso:
  - `RecentExecution` (`generation/types.ts:52-58`) gana `cancelledAt?: string;` (misma
    semántica que `Generation.cancelledAt`, `:81-82`).
  - `mapRecentExecution` (`generationMappers.ts:120-125`) agrega
    `cancelledAt: dto.cancelled_at ?? undefined` (como `mapGeneration`, `:116`).
  - La tarjeta ya sondea cada 2 s mientras haya activas (`useRecentExecutions.ts:10-29`), así
    que el chip cambia al llegar `cancelled_at` sin refresco manual.

No se toca el `aria-label` del chip (el texto visible es su nombre accesible) ni el de los
botones de acción.

### 5.3 Efecto visible por situación (D-5)

| Situación | Antes | Después |
|---|---|---|
| Generación activa sin cancelación pedida | chip «En ejecución» (azul) | igual |
| Activa con cancelación pedida, en tabla del Historial | chip «En ejecución» + subtítulo «Cancelando…» | chip «Cancelando…» (gris, icono de cancelación), sin subtítulo |
| Activa con cancelación pedida, en tabla de Resultados | chip «En ejecución» + subtítulo «Cancelando…» | chip «Cancelando…» (gris, icono de cancelación), sin subtítulo |
| Activa con cancelación pedida, en seguimiento | chip «En ejecución» + botón «Cancelando…» | chip «Cancelando…» (gris) + botón «Cancelando…» (sin cambio) |
| Activa con cancelación pedida, en Generaciones recientes | chip «En ejecución» | chip «Cancelando…» (gris) |
| Cancelación aplicada por el backend (`cancelled`) | chip «Cancelada» (gris) | igual (listas al «Actualizar»/reentrar; seguimiento y recientes por su sondeo de 2 s) |

### 5.4 Lo que no cambia

- El filtro «Estado» y `STATUS_FILTER_OPTIONS` (`statusConfig.ts:39-45`): una generación que
  cancela sigue apareciendo bajo «En ejecución» mientras su `status` real sea activo, y bajo
  «Canceladas» solo cuando el backend la cierra.
- `isActiveStatus` y las acciones que dependen de ella (eliminar deshabilitado, «Eliminar todo»
  que omite activas, etc.): miran `status`, no el chip.
- Los literales «Cancelando…» existentes de botones/tooltips/aria labels/`disabledReason`
  (`GenerationListCard.tsx:100,108`, `ExecutionHistoryTableCard.tsx:222,229`,
  `ExecutionPage.tsx:174`, `DocumentUploadCard.tsx:383`) se quedan como están.

### 5.5 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | El chip de una generación activa con cancelación pedida (`isCancelling`) dice «Cancelando…» en tono neutro (gris, el de «Cancelada») con el icono de cancelación; deja de decir «En ejecución». | Fijada (responsable, chat 2026-12-30) |
| D-2 | Se retira el subtítulo «Cancelando…» de la celda Estado de las dos tablas: el chip queda como único texto de estado. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-3 | Cubre las cuatro vistas que pintan el chip de una generación (Historial, Resultados, seguimiento y Generaciones recientes); en recientes se agrega `cancelledAt` a `RecentExecution` y a su mapper. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-4 | Se implementa con la API actual de `StatusChip` (`status="cancelled"` y `label="Cancelando…"`): tono neutro e icono de cancelación salen de `statusConfig`/`StatusIcon`; no se añade estado a `ExecutionStatus` ni se tocan `StatusChip`/`StatusIcon`/`statusConfig`. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-5 | Botones, tooltips, `aria-label`, diálogo, avisos, filtro «En ejecución», sondeos, backend y contrato quedan igual. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Celda «Estado» (`:159-171`): chip «Cancelando…» si `isCancelling(generation)`; borra el subtítulo `<Typography>` (`:164-168`) |
| 2 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Celda «Estado» (`:150-163`): chip «Cancelando…» si el helper local `isCancelling(record)` (`:87`); borra el subtítulo (`:156-160`) |
| 3 | `frontend/src/features/generation/pages/ExecutionPage.tsx` | `ExecutionHeader` (`:326-335`): chip condicional (`:333`); botón «Cancelando…» de `GenerationActions` sin cambios |
| 4 | `frontend/src/features/generation/components/RecentExecutionsCard.tsx` | Chip de fila (`:107`) condicional con `isCancelling(execution)`; importa `isCancelling` |
| 5 | `frontend/src/features/generation/types.ts` | `RecentExecution` (`:52-58`) gana `cancelledAt?: string;` |
| 6 | `frontend/src/features/generation/services/generationMappers.ts` | `mapRecentExecution` (`:120-125`) agrega `cancelledAt: dto.cancelled_at ?? undefined`; `isCancelling` (`:135-136`) tipa el parámetro como `Pick` de `Generation` con `status` y `cancelledAt` |
| 7 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` | Adapta `:147-192`: el chip de la fila que cancela es «Cancelando…» y su estado base (`pending`) ya no se ve; conserva las demás expectativas |
| 8 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` | Adapta `:468-476`: con cancelación pedida, «Cancelando…» (chip) sí y «En ejecución» no; conserva tooltip/motivo y «Eliminar» deshabilitado |
| 9 | `frontend/src/features/generation/pages/ExecutionPage.test.tsx` | Amplía `:456-492`: con cancelación pedida, la cabecera (`role=banner`) muestra «Cancelando…» y no «En ejecución»; la cancelada terminada no muestra «Cancelando…» |
| 10 | `frontend/src/features/generation/components/RecentExecutionsCard.test.tsx` | Nuevo caso: `in_progress` + `cancelledAt` muestra «Cancelando…» y no «En ejecución»; el caso `in_progress` sin `cancelledAt` sigue igual |
| 11 | `frontend/src/features/generation/services/generationMappers.test.ts` | `:225-240`: afirma `cancelledAt` en `mapRecentExecution` (ítem con `cancelled_at` y `undefined` si es `null`); `:242-258` sigue cubriendo `isCancelling` |
| 12 | `frontend/docs/issues/issue_d-32_chip_cancelando_estado.md` | Este issue (cabecera a 🟡 y §13 al implementar) |

**No se toca**

- `frontend/src/shared/components/StatusChip.tsx`, `StatusIcon.tsx`, `statusConfig.ts` y
  `frontend/src/shared/types.ts`.
- `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx`,
  `DocumentUploadCard.tsx`, `useStartGeneration.ts`, `generationService.ts`, `generationDto.ts`,
  `useExecutionProgress.ts`, `useRecentExecutions.ts`, `useManualRefresh.ts`.
- `frontend/src/features/history/types.ts`, `utils/executionDetail.ts`, `HistoryPage.tsx`,
  `ConfirmDeleteDialog.tsx`, `ExecutionFiltersCard.tsx`, `useExecutions.ts`,
  `useHistoryQuery.ts`, `historyQuery.ts`.
- `frontend/src/features/generation/pages/GenerationsPage.tsx` (solo pasa props y hace `reload()`
  tras cancelar, `:285-290`) y los componentes de etapas (`StageRail`, `StageDetailDialog`).
- Backend, `backend/docs/openapi.yaml`, contrato, dependencias, configuración de
  Vite/Vitest/ESLint y documentos de otros issues.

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

`GenerationListCard.test.tsx`:

- `:147-192` («renderiza filas con estado, progreso, agrupación y cancelación en curso»): la
  fila `cancelling` (`status: 'pending'` + `cancelledAt`, `:160-163`) pasa a mostrar solo el chip
  «Cancelando…»; su chip de estado base («En espera») desaparece. Afirmar
  `expect(screen.getByText('En ejecución')).toBeInTheDocument()` (de la fila `in_progress` g2),
  `expect(screen.getByText('Cancelando…')).toBeInTheDocument()` (chip de g5) y
  `expect(screen.queryByText('En espera')).not.toBeInTheDocument()`. Conservar el resto
  (Completada, Fallida, Cancelada, Sí/No, barras de progreso, selección).
- Añadir un caso (o reutilizar el mismo con una fila): con `status: 'in_progress'` +
  `cancelledAt` como única fila, `getByText('Cancelando…')` sí y `queryByText('En ejecución')`
  no; el chip debe estar dentro de un `.MuiChip-root` (no un subtítulo suelto).

`ExecutionHistoryTableCard.test.tsx`:

- `:468-476`: cambiar `:472-473` por
  `expect(screen.getByText('Cancelando…')).toBeInTheDocument()` y
  `expect(screen.queryByText('En ejecución')).not.toBeInTheDocument()`. Conservar
  `expectReason(user, button('Cancelando la generación de cancelando.pdf (con clustering)'), 'Cancelando…')`
  y `button('Eliminar cancelando.pdf (con clustering)')` deshabilitado.
- Los casos de `:452-466` (activa sin cancelar: `queryByText('Cancelando…')` ausente) y
  `:478-490` (terminada `cancelled` con `cancelledAt`: «Cancelando…» ausente y «Cancelada»
  presente) sirven de no-regresión sin cambios.

`ExecutionPage.test.tsx`:

- `:456-492`: en la parte `cancelled` (`:470-473`), añadir
  `expect(within(header).queryByText('Cancelando…')).not.toBeInTheDocument()` (la cabecera ya es
  `header` en `:470`). En la parte `cancelling` (`:488-491`), tras `renderPage()` capturar
  `const header = screen.getByRole('banner')` y afirmar
  `expect(within(header).getByText('Cancelando…')).toBeInTheDocument()` y
  `expect(within(header).queryByText('En ejecución')).not.toBeInTheDocument()`; conservar
  `expect(screen.getByRole('button', { name: 'Cancelando…' })).toBeDisabled()` y
  `queryByRole('button', { name: 'Cancelar' })` ausente. No usar `screen.getByText('Cancelando…')`
  global aquí: el chip y el botón comparten texto (usar `within(header)` y el rol de botón).

`RecentExecutionsCard.test.tsx`:

- Nuevo test con `makeExecution('r5', { status: 'in_progress', cancelledAt: '2026-01-15T10:40:00Z' })`:
  `getByText('Cancelando…')` presente y `queryByText('En ejecución')` ausente.
- El test existente de `:80-100` conserva «En ejecución» para `r2` (`in_progress` sin
  `cancelledAt`); `makeExecution` sigue válido con `cancelledAt` opcional.

`generationMappers.test.ts`:

- `:225-240`: añadir un tercer ítem con `cancelled_at: '2026-01-01T10:00:05Z'` y afirmar
  `expect(mapRecentExecution(list.items[2]).cancelledAt).toBe('2026-01-01T10:00:05Z')`; para el
  ítem con `cancelled_at: null`, `cancelledAt` es `undefined`. Mantener `toEqual` de los otros
  dos (el campo `undefined` no rompe `toEqual`).
- `:242-258`: sigue igual; si se quiere, añadir una llamada con el objeto mínimo
  `{ status: 'in_progress', cancelledAt: 'x' }` tras ampliar el tipo del parámetro.

`generationService.test.ts`:

- `:306-325`: comprobar que sigue verde; si `toEqual` se vuelve estricto con `cancelledAt`, añadir
  `cancelledAt: undefined` a los dos objetos esperados o afirmar `recent.map((r) => r.cancelledAt)`
  con `[undefined, undefined]`.

Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts:22-27`.

### 7.2 Checklist manual (navegador)

Backend local (`PIPELINE_STAGES=stub` con `PIPELINE_STUB_DELAY_*`, o real) y `npm run dev` en
`frontend/`; la generación debe durar lo suficiente para ver el estado intermedio.

1. En «Historial de generaciones», con una generación en curso: pulsar la X de «Cancelar
   generación» y confirmar el diálogo. En la celda «Estado» se ve un solo chip «Cancelando…» en
   gris (mismo gris y icono que «Cancelada»), sin la línea «Cancelando…» debajo; la X queda con
   spinner y tooltip «Cancelando…», y «Eliminar» deshabilitado.
2. Al pulsar «Actualizar» cuando el pipeline ya cerró: el chip pasa a «Cancelada» y «Eliminar»
   se habilita. Si se pulsa antes de que cierre, sigue «Cancelando…» (la lista no sondea).
3. Repetir en «Resultados» con una generación en curso: misma celda «Estado» con un solo chip
   «Cancelando…» gris y sin subtítulo; al actualizar tras el cierre, «Cancelada».
4. Abrir «Ver pipeline» de una generación en curso, pulsar «Cancelar» y confirmar: el chip de la
   cabecera pasa de «En ejecución» (azul) a «Cancelando…» (gris, icono de cancelación) a la vez
   que el botón queda «Cancelando…» con spinner y deshabilitado; cuando el pipeline cierra (un
   par de segundos, sondeo de 2 s) el chip pasa a «Cancelada» y el botón vuelve a «Cancelar»
   deshabilitado.
5. En «Nueva generación» → «Generaciones recientes», con una generación a la que se pidió
   cancelar y sigue activa: su fila muestra «Cancelando…» gris (se actualiza por el sondeo de
   2 s de la tarjeta); una activa sin cancelar sigue en «En ejecución».
6. Filtro «Estado» → «En ejecución» en ambas tablas sigue mostrando la fila que cancela mientras
   siga activa; «Canceladas» solo muestra la terminada. Los chips de etapas del carril/diálogo
   siguen igual.
7. Una generación `cancelled` terminada muestra «Cancelada» en todas las vistas y nunca
   «Cancelando…», aunque su DTO conserve `cancelled_at`. Consola sin errores.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issue-d-32` (este `.md`).
2. Crear la rama `issue_d-32` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-32_chip_cancelando_estado.md` e impleméntalo según su tabla §6 y
las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-5. Al terminar actualiza el issue
en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los comandos y del checklist
manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1 está fijada en §5.5; D-2..D-5 son propuestas de redacción que se
confirman (o se ajustan) al revisar este `.md` antes de implementar. Si el responsable decide
dejar el subtítulo «Cancelando…» en las tablas (no D-2), se revierte solo esa parte de §5.2 y
del checklist; el chip «Cancelando…» se mantiene igual.

## 9. Riesgos

- **Doble «Cancelando…» en la cabecera de seguimiento:** el chip y el botón dirán «Cancelando…»
  a la vez; es intencional (estado vs. acción). Los tests de la página deben acotar el chip con
  `within(getByRole('banner'))` y el botón con `getByRole('button', { name: 'Cancelando…' })`;
  nunca `getByText('Cancelando…')` global en esa vista.
- **Fila que no cambia sola en las tablas:** las listas no sondean (d-23 D-2); tras cancelar, el
  `reload()` de la página trae `cancelled_at` y el chip queda «Cancelando…» hasta el siguiente
  «Actualizar» o reentrar. No añadir sondeo por este issue.
- **`status="cancelled"` es solo visual:** los filtros, el orden, la selección y las acciones
  siguen leyendo `status`/`cancelledAt` reales; no reemplazar `isActiveStatus` ni el estado de
  los datos por el estado del chip. Una generación que cancela sigue activa y con «Eliminar»
  bloqueado.
- **Estado base `pending` + `cancelledAt`:** `isCancelling` incluye `pending` e `in_progress`;
  con el chip pasa a «Cancelando…» en ambos casos (es lo correcto: la cancelación está pedida y
  el pipeline aún no cierra). El test de `GenerationListCard` usa justamente `pending` +
  `cancelledAt`.
- **`RecentExecution` y `toEqual`:** `mapRecentExecution` agrega `cancelledAt` opcional;
  `generationMappers.test.ts` y `generationService.test.ts` usan `toEqual`/objetos exactos, así
  que revisar que sigan verdes (con `undefined`, `toEqual` lo ignora) y añadir la aserción
  explícita del valor cuando `cancelled_at` viene informado.
- **Cobertura:** `StatusChip.tsx` no cambia; los cuatro puntos de render nuevos quedan cubiertos
  por los tests de §7.1. No bajar los umbrales globales (95/90/95/95).

## 10. Criterios de cierre

- [x] Chip «Cancelando…» (tono neutro/gris, icono de cancelación) en las cuatro vistas cuando
      `isCancelling`; una activa sin cancelación sigue «En ejecución» y una `cancelled` terminada
      sigue «Cancelada».
- [x] Sin subtítulo «Cancelando…» bajo el chip en las celdas Estado de Historial de generaciones
      ni Resultados (un solo texto de estado por fila).
- [x] «Generaciones recientes» muestra «Cancelando…» cuando el DTO trae `cancelled_at`
      (`RecentExecution.cancelledAt` mapeado en `mapRecentExecution`).
- [x] Tests de §7.1 adaptados y nuevos; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); `StatusChip`/`StatusIcon`/`statusConfig`,
      filtros, acciones, backend y contrato sin tocar.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `1eb9817` (2026-12-30) |
|---|---|
| Etiquetas, tonos y filtro | `frontend/src/shared/components/statusConfig.ts:12-18,26-33,39-45` |
| Chip e icono | `frontend/src/shared/components/StatusChip.tsx:8-39`, `frontend/src/shared/components/StatusIcon.tsx:12-41` |
| Derivación de «Cancelando…» | `frontend/src/features/generation/services/generationMappers.ts:120-136` |
| Tipos de generación y recientes | `frontend/src/features/generation/types.ts:52-58,70-83` |
| Celda Estado, Historial de generaciones | `frontend/src/features/generation/components/GenerationListCard.tsx:89-121,159-171` |
| Celda Estado, Resultados | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:86-95,150-163,210-243` |
| Chip de seguimiento y botón Cancelar | `frontend/src/features/generation/pages/ExecutionPage.tsx:129-180,326-335` |
| Tarjeta Generaciones recientes | `frontend/src/features/generation/components/RecentExecutionsCard.tsx:10-13,27-36,100-116` |
| Sondeo de recientes y de seguimiento | `frontend/src/features/generation/hooks/useRecentExecutions.ts:10-29`, `frontend/src/features/generation/hooks/useExecutionProgress.ts:8-37` |
| Listas sin sondeo (nota de cancelación) | `frontend/src/features/generation/pages/GenerationsPage.tsx:285-290`, `frontend/src/features/history/pages/HistoryPage.tsx:222-227` |
| DTO y contrato de `cancelled_at` | `frontend/src/features/generation/services/generationDto.ts:61-86`, `frontend/src/features/generation/services/generationService.ts:200-210`, `backend/docs/openapi.yaml:530-548,1395-1400`, `backend/ai_service/schemas/generations.py:149-151` |
| Tests citados | `frontend/src/features/generation/components/GenerationListCard.test.tsx:147-192`, `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx:436-490`, `frontend/src/features/generation/pages/ExecutionPage.test.tsx:456-492`, `frontend/src/features/generation/components/RecentExecutionsCard.test.tsx:8-14,80-100`, `frontend/src/features/generation/services/generationMappers.test.ts:225-258`, `frontend/src/features/generation/services/generationService.test.ts:306-325` |
| Antecedentes | `frontend/docs/issues/issue_d-05_acciones_descarga_cancelar_generaciones.md` (§5, «Cancelando…»), `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` (criterio anterior y D-2 sin sondeo) |

## 12. Pendientes para la serie (d-33+; NO en este issue)

- d-28 (🔲 redactado en `main`): atajos de teclado de vista y tablas; no toca el chip de estado
  (ramas separadas).
- Chips de etapas (`StageRail`, `StageDetailDialog`): una etapa de una generación que cancela
  sigue mostrando su estado real hasta que el pipeline la marca; si se quiere un «Cancelando…»
  por etapa, va en otro issue.
- El siguiente número libre es d-33.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2027-01-02): prueba local del responsable (2026-12-30) y revisión de cierre del agente en sesión; implementación mergeada en `main` con la PR #221 (`f4d3e6b`, 2026-12-30). Ver §13.5.

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2. Una diferencia con §7.1, para confirmar en la revisión: en `ExecutionPage.test.tsx`,
`within(header).getByText('Cancelando…')` no sirve para aislar el chip, porque el botón «Cancelando…» también
está dentro de la cabecera. Se usa `getByText('Cancelando…', { selector: '.MuiChip-label' })`.

`generationService.test.ts` sigue verde sin cambios (`toEqual` ignora `cancelledAt: undefined`).

### 13.2 Evidencia de pruebas

Con Node 24.24.0 portátil: con la 22.12 instalada en el equipo `jsdom` no arranca. Por falta de RAM, las dos
suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 2 workers, `--testTimeout=20000`) unidos con
`--merge-reports`; los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 89 passed (89) · Tests 920 passed (920)
npm run test:coverage   Test Files 89 passed (89) · Tests 920 passed (920)
                        Statements 98.86 % · Branches 96.87 % · Functions 98.97 % · Lines 99.3 %
npm run perf:check      inicial 224.1 kB gzip (≤ 250) · chunk más pesado 147.4 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×700, con la API simulada por
un servidor local con estado. **No se probó contra un backend real.**

| # | Resultado |
|---|---|
| 1 | ✔ Historial: un solo chip «Cancelando…», con el mismo color, fondo, borde e icono que «Cancelada»; «Eliminar» deshabilitado. El spinner y el tooltip de la X no se miraron en navegador (sin cambios de código) |
| 2 | ✔ «Actualizar» antes del cierre sigue «Cancelando…»; después, «Cancelada» y «Eliminar» habilitado |
| 3 | ✔ Resultados: igual que 1 y 2 |
| 4 | ✔ Seguimiento: chip y botón «Cancelando…» a la vez, sin «En ejecución»; al cerrar pasa a «Cancelada» por sondeo y «Cancelar» queda deshabilitado |
| 5 | ✔ Recientes: pasa a «Cancelando…» por sondeo; la otra activa sigue «En ejecución» |
| 6 | ✔ «En ejecución» conserva la fila que cancela y «Canceladas» solo muestra la terminada, en ambas tablas. Los chips de etapas no se tocaron |
| 7 | ✔ La `cancelled` con `cancelled_at` muestra «Cancelada» en tablas y Recientes; en seguimiento, tras el cierre. Consola sin errores |

### 13.4 Alcance (`git show --stat` del commit de código)

```text
.../generation/components/GenerationListCard.test.tsx      | 12 ++++++++++++
.../features/generation/components/GenerationListCard.tsx  | 14 +++++---------
.../generation/components/RecentExecutionsCard.test.tsx    | 10 ++++++++++
.../generation/components/RecentExecutionsCard.tsx         |  7 ++++++-
.../src/features/generation/pages/ExecutionPage.test.tsx   |  7 +++++++
frontend/src/features/generation/pages/ExecutionPage.tsx   |  6 +++++-
.../features/generation/services/generationMappers.test.ts | 11 +++++++++--
.../src/features/generation/services/generationMappers.ts  |  6 +++++-
frontend/src/features/generation/types.ts                  |  2 ++
.../history/components/ExecutionHistoryTableCard.test.tsx  |  2 +-
.../history/components/ExecutionHistoryTableCard.tsx       | 14 +++++---------
11 files changed, 67 insertions(+), 24 deletions(-)
```

### 13.5 Revisión y cierre (2027-01-02)

El responsable probó d-32 en local sobre la rama `prueba/pr-221` (PR #221 + `main` mergeado) el
2026-12-30; en sesión quedó anotado que d-31 y d-32 eran las dos cuyas cambios ya había probado. La
implementación ya estaba en `main` con la PR #221 (`f4d3e6b`, 2026-12-30). La revisión de cierre del
agente en sesión (2027-01-02) cotejó la ficha contra `main`: el alcance de §13.4 y la conducta
descrita siguen vigentes. Este cierre es documental: cabecera a ✅ y §13; sin cambios de código.
Límites que no bloquean: el checklist manual de §13.3 se hizo con API simulada, no contra backend
real; los pendientes de §12 siguen fuera de este issue.
