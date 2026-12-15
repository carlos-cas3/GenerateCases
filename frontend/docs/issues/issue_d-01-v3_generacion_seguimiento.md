# Issue d-01-v3 — Generación como seguimiento: iniciar sin salto, volver a la lista y lista depurada

> **Estado:** ✅ cerrado (2026-12-15; revisión de cierre del agente + revisión manual del responsable). Ver §13.
> **Rama:** `issue_d-01` — aquí viven d-01, d-01-v2 y este issue; la implementación de
> d-01/d-01-v2 está solo en `origin/issue_d-01` (no fusionada a `main`). Implementar sobre esta
> rama o una que la incluya; el .md se escribe aquí junto a los demás issues de la serie.
> **Numeración:** d-01-v3 es la tercera iteración de la vista de generación. NO consume d-02
> (reservado por la rama `issue-innecestext`) ni d-03 (historial, issue hermano escrito el mismo
> 2026-12-13 en esta carpeta). Los pendientes de esta serie van a d-04+.
> **Prioridad:** alta · **Depende de:** d-01-v2 (🟡 implementado en esta rama, pendiente de la
> revisión del responsable; este issue no lo cierra) · **Tipo:** navegación + presentación
> (sin backend)
> **Nota de uso:** este issue es también la guía de la recolección hecha al redactarlo. §2 y
> las refs se verificaron sobre `issue_d-01` el 2026-12-13 (commit `56a2106`); si d-01-v2
> cambia antes de implementar, los números de línea se desplazan y los archivos son los mismos.
> Quien implementa contrasta §2 con el árbol vivo antes de tocar código; si algo no coincide,
> lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención
> del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

La revisión de d-01-v2 dejó claro el papel de la vista: **Generación es seguimiento**. Cuatro
ajustes de navegación y presentación para que la vista lo cumpla (backend y contrato intactos):

1. **Iniciar no navega.** Al pulsar «Generar casos de prueba» el usuario se queda en `/`; la
   nueva ejecución aparece arriba en «Ejecuciones recientes» (En espera/En ejecución) y solo
   «Ver detalles» abre el pipeline en `/generation/:id`. Hoy se salta automáticamente.
2. **Volver siempre a Generación.** La flecha de `/generation/:id` (y el botón del estado
   «Ejecución no disponible») lleva a `/generation`, no a `/`; vengas de donde vengas.
3. **Acción y paginación de la lista.** El botón de la fila usa el mismo icono de ojo que el
   «Ver detalles» del Historial, y la paginación arranca en 5.
4. **Lista depurada.** Se quita la columna «Etapa actual»; «Avance» pasa a «Progreso» y
   muestra solo el % de las 6 etapas, pintado (barra + «NN %», sin «N/6»).

Es el remate del reparto decidido con d-01-v2: el Historial pasa a ser la presentación de
resultados (d-03) y Generación se queda con el seguimiento. La columna «Clustering» se queda
(D-5): es la marca que alimenta la comparación y el responsable decidió que siga visible.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (commit `56a2106`) el 2026-12-13.

### 2.1 El salto automático al iniciar

- `GenerationPage` convierte el callback de inicio en una navegación: `handleStarted` llama a
  `onOpenExecution(started.id)` (`GenerationPage.tsx:32-36`) y `GenerationRoute` navega a
  `executionDetailPath` (`GenerationRoute.tsx:9-10`).
- El envío ya está protegido contra doble clic (`useStartGeneration.ts:39-47`: `inFlight` y
  `onStarted` se invocan dentro del `try`), así que quitar la navegación no reabre ese caso.
- La copia de la vista promete el salto: «Al iniciarla pasarás a su seguimiento»
  (`GenerationPage.tsx:54`).
- El backend persiste la generación **antes** de responder 202: `create` inserta, relee y
  programa el pipeline (`ai_service/services/generations.py:88-117`; ruta
  `ai_service/api/routes/generations.py:25-36`). Por eso una recarga de recientes puede mostrar
  la fila nueva de inmediato (el listado va de la más reciente a la más antigua,
  `ai_service/services/generations.py:126-141`).
- «Ejecuciones recientes» ya tiene lo necesario: polling mientras alguna esté activa
  (`useRecentExecutions.ts:9-12,22-34`) y `reload` (`:34`); la tarjeta abre el pipeline con
  «Ver detalles» (`RecentExecutionsCard.tsx:110-118`) y `GenerationPage` ya le pasa
  `onOpenExecution` (`GenerationPage.tsx:92-99`).

### 2.2 La flecha de volver va a «Nueva generación»

- `ExecutionRoute` pasa `onBack={() => navigate(ROUTES.generation)}` (`ExecutionRoute.tsx:15`),
  y `ROUTES.generation` es `/` (`paths.ts:5`).
- El tooltip y el `aria-label` dicen «Volver a nueva generación» (`ExecutionPage.tsx:123-131`)
  y el botón del estado «Ejecución no disponible» repite el texto (`ExecutionPage.tsx:247`).
- Con d-01-v2, las filas de `/generation` ya abren `/generation/:id`; el retorno natural es la
  lista, no la carga.

### 2.3 La lista aún muestra «Etapa actual», «Avance» con N/6 y el icono de timeline

- Columnas actuales: `["Documento", "Fecha", "Estado", "Etapa actual", "Avance",
  "Clustering"]` (`GenerationListCard.tsx:46`).
- «Etapa actual» se calcula con `currentStageLabel` (`GenerationListCard.tsx:52,66-70`;
  `generationListQuery.ts:61-68`), único consumidor (grep).
- «Avance» pinta la barra y `${finished}/${progress.total}` (`GenerationListCard.tsx:71-89`),
  es decir «N/6».
- La acción usa `ViewTimelineRoundedIcon` (`GenerationListCard.tsx:103-111`).
- La paginación arranca en 10: `LIST_PAGE_SIZES = [10, 25, 50]` (`generationListQuery.ts:14`) y
  `useState(LIST_PAGE_SIZES[0])` (`GenerationsPage.tsx:34`).

### 2.4 Sin runner de pruebas

`package.json` no tiene `test` (scripts en `package.json:6-11`) y no hay archivos `*.test.*` ni
`*.spec.*` en el frontend (verificado). La evidencia es build + lint + checklist manual, como
en d-01 y d-01-v2.

## 3. Objetivos medibles

1. Al pulsar «Generar casos de prueba» la ruta no cambia: la nueva generación aparece en
   «Ejecuciones recientes» (En espera/En ejecución) sin salir de `/`; solo «Ver detalles»
   navega a `/generation/:id`.
2. La flecha de `/generation/:id` y el botón del estado «Ejecución no disponible» llevan a
   `/generation`, sea cual sea el origen de la visita.
3. La lista no tiene columna «Etapa actual»; «Progreso» muestra barra + «NN %», calculado como
   (completadas + omitidas) / 6, sin «N/6».
4. La acción de la fila usa el icono de ojo (`VisibilityOutlined`), con tooltip y `aria-label`
   que incluyen el documento y la fecha.
5. La paginación de la lista arranca en 5 y ofrece 5/10/25/50.
6. Los textos de `/` y del botón de volver no prometen navegación automática.
7. `npm run lint` y `npm run build` verdes; el diff se limita a §6 y no toca el «No tocar».

## 4. Alcance

DENTRO:

- `GenerationPage`: iniciar sin navegar, recargar recientes y ajustar la copia.
- `ExecutionRoute`: destino de vuelta a `/generation`.
- `ExecutionPage`: textos del botón de volver (tooltip/aria y estado no disponible).
- `GenerationListCard`: columnas, progreso en % y acción con ojo.
- `generationListQuery`: `LIST_PAGE_SIZES` y retiro de `currentStageLabel`.

FUERA (NO hacerlo aquí; candidatos a d-04+):

- Historial, fecha de término y página de trazabilidad: issue hermano d-03.
- Refresco automático de la lista de generaciones o filtro «En curso» (d-01-v2 lo excluyó a
  propósito).
- Backend, contrato, `package.json`, fixtures y rediseño fino.

## 5. Diseño

### 5.1 Iniciar sin salto (D-1)

`GenerationPage` deja de navegar al iniciar: el callback solo recarga recientes.

- Destructurar `reload` del hook para usarlo estable:
  `const { executions, isLoading, error, reload: reloadRecent } = useRecentExecutions(3)`.
- `handleStarted` pasa a `useCallback(() => { void reloadRecent(); }, [reloadRecent])`; el hook
  `useStartGeneration` sigue igual (solo avisa que la creación terminó).
- La fila nueva aparece la primera (listado reciente→antiguo y la tarjeta recorta a 3); no se
  añade Snackbar: la aparición de la fila es la señal. Si la recarga falla, la tarjeta ya
  muestra su error y «Reintentar».
- Copia nueva (`GenerationPage.tsx:54`): «Carga un documento y configura la ejecución. La nueva
  generación aparecerá en «Ejecuciones recientes»; abre su detalle desde ahí.»
- El guard de «una ejecución a la vez» no cambia: tras la recarga, `runningExecution` enciende
  el Alert (`GenerationPage.tsx:61-77`) y deshabilita el envío (`:89`).

### 5.2 Volver siempre a Generación (D-2)

- `ExecutionRoute.tsx:15`: `onBack={() => navigate(ROUTES.generationList)}`.
- `ExecutionPage`: tooltip y `aria-label` del botón → «Volver a generación» (`:123-131`), y
  texto del botón del estado «Ejecución no disponible» → «Volver a generación» (`:247`).
- Efecto aceptado: si se abrió el pipeline desde «Ejecuciones recientes» en `/`, la flecha
  también cae en `/generation`; el topbar deja «Nueva generación» a un clic.

### 5.3 Acción con ojo y paginación en 5 (D-3)

- `GenerationListCard`: `ViewTimelineRoundedIcon` → `VisibilityOutlinedIcon`, `color="success"`
  (mismo tratamiento que el «Ver detalles» del Historial), tooltip «Ver pipeline» y
  `aria-label={`Ver pipeline de ${documentName}, ${createdAt}`}`. El `onClick` no cambia.
- `LIST_PAGE_SIZES = [5, 10, 25, 50]`; el default sigue siendo `LIST_PAGE_SIZES[0]`, que pasa a
  ser 5 sin tocar `GenerationsPage`. `TablePagination` ya recibe las opciones por spread
  (`GenerationListCard.tsx:229`).

### 5.4 Lista sin «Etapa actual» y con «Progreso» en % (D-4)

- `COLUMNS = ["Documento", "Fecha", "Estado", "Progreso", "Clustering"]`; la columna de acciones
  sigue aparte (`GenerationListCard.tsx:46,192-200`).
- Se elimina el uso de `currentStageLabel` (import y variable) y la función de
  `generationListQuery.ts` (sin otros consumidores, verificado).
- Celda «Progreso»: `LinearProgress` con `value={progress.percent}` +
  `<Typography variant="caption">{progress.percent} %</Typography>`, en el mismo `Box` que hoy
  (`GenerationListCard.tsx:71-89`); `aria-label={`Progreso de ${documentName}`}`. Sin
  `${finished}/${total}`. `stageProgress` no cambia: el % es (completadas + omitidas) / total.
- Lectura de D-4: «pintar solamente el %» = barra pintada + «NN %»; no un número suelto.

### 5.5 Copia y textos

- `GenerationPage.tsx:54` (arriba).
- `ExecutionPage.tsx:123-131,247` (botón de volver).
- No se cambian etiquetas de estado ni la banda de progreso.

### 5.6 Decisiones cerradas (responsable, 2026-12-13)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Iniciar no navega; se recargan las recientes y solo «Ver detalles» abre el pipeline | Cerrada |
| D-2 | Volver de `/generation/:id` siempre a `/generation` | Cerrada |
| D-3 | Acción con ojo (como el Historial) y paginación por defecto en 5 | Cerrada |
| D-4 | Quitar «Etapa actual»; «Avance» → «Progreso» con barra + «NN %», sin «N/6» | Cerrada |
| D-5 | «Clustering» se queda en la lista, visible siempre | Cerrada (responsable, 2026-12-13: la comparación enfrenta una ejecución con clustering (A) contra una sin clustering (B) del mismo documento — `ExecutionSelectorCard.tsx:43,58-60`, `ComparisonTable.tsx:58-61` —, así que la marca debe seguir visible) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `src/features/generation/pages/GenerationPage.tsx` | `handleStarted` recarga recientes; copia sin promesa de salto |
| 2 | `src/app/ExecutionRoute.tsx` | `onBack` → `ROUTES.generationList` |
| 3 | `src/features/generation/pages/ExecutionPage.tsx` | Textos del botón de volver y del estado no disponible |
| 4 | `src/features/generation/components/GenerationListCard.tsx` | Columnas, celda Progreso % e icono de ojo |
| 5 | `src/features/generation/utils/generationListQuery.ts` | `LIST_PAGE_SIZES` 5/10/25/50; retiro de `currentStageLabel` |

NO SE TOCA («No tocar»; romper cualquiera invalida la entrega):

- `src/features/history/**` (issue d-03).
- `src/features/generation/utils/stageDetail.ts`, `stageUi.ts`, `stageRuntimeInfo.ts`,
  `stageProgress.ts`, `StageDetailDialog.tsx`, `StageRail.tsx`, `ExecutionProgressCard.tsx`,
  `ExecutionPipeline.tsx` (d-03 decide sobre los dos últimos).
- `src/features/generation/services/generationService.ts`, `generationDto.ts`,
  `generationMappers.ts`, `types.ts`.
- `src/shared/**`, `src/app/paths.ts`, `src/app/routes.tsx`, `src/app/lazyRoutes.tsx`,
  `src/app/navigation.tsx`, `src/app/AppShell.tsx`, `src/app/GenerationsRoute.tsx`.
- Backend completo, `package.json`, `package-lock.json`, `.env`, fixtures de `__fixtures__/`.

## 7. Pruebas

No hay runner (§2.4). Evidencia: build + lint + checklist manual. Para el manual, usar la build
de producción con un mock de solo lectura de los fixtures (misma receta de d-01-v2 §7: `dist` +
mock en el mismo origen).

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual:

1. **Inicio:** en `/`, con el mock, pulsar «Generar casos de prueba»; la URL sigue en `/`; en
   ≤2 s la nueva fila aparece la primera en «Ejecuciones recientes» (En espera o En ejecución)
   y no hay salto de vista.
2. **Ver detalles:** el botón de esa fila (y de cualquier reciente) navega a `/generation/:id`.
3. **Volver:** desde `/generation/:id` abierto desde recientes y desde la lista, la flecha cae
   en `/generation`; el botón del estado «Ejecución no disponible» también.
4. **Lista:** sin columna «Etapa actual»; «Progreso» con barra + «%» (completada = 100 %,
   fallida en P4 = 50 %); no aparece ningún «N/6» en el DOM.
5. **Acción:** icono de ojo, mismo color que el Historial; tooltip «Ver pipeline» y aria-label
   con documento y fecha.
6. **Paginación:** abre en 5; opciones 5/10/25/50; cambiar tamaño vuelve a la página 1.
7. **Copia:** `/` no dice «pasarás a su seguimiento»; los botones de volver dicen «Volver a
   generación».
8. **Build:** `npm run build` verde; tabla de chunks antes/después en §13 (la lista no debe
   crecer de forma apreciable; no hay chunks nuevos).
9. **Alcance:** `git diff --stat` solo toca los 5 archivos de §6.

## 8. Decisiones abiertas

Ninguna: D-1…D-5 quedaron cerradas por el responsable el 2026-12-13 (§5.6). El ajuste fino
visual (colores, densidad de la lista, textos) es iterable en d-04, pero la navegación, el
progreso en % y la columna «Clustering» visible son criterios de este issue.

## 9. Riesgos

- **La fila nueva no aparece al instante:** el POST persiste antes de responder (verificado),
  pero si la recarga se adelanta a la escritura visible, la tarjeta no la muestra hasta el
  siguiente refresco. Mitigación: `reload` al recibir la respuesta; el polling de recientes
  arranca cuando la ejecución está activa. Si se ve intermitente en la revisión, se valora una
  inserción optimista en el hook (cambio de una línea, fuera de este issue).
- **Sin salto, el usuario puede no saber dónde mirar:** la fila aparece arriba y la alerta de
  «ejecución en curso» se enciende tras la recarga; si no, el topbar «Generación» está a un
  clic.
- **Volver a `/generation` desde recientes:** pierde el atajo a `/`; es la regla pedida y el
  topbar conserva «Nueva generación».
- **Quitar N/6:** se pierde la fracción exacta; el % conserva la información pedida y la banda
  de la vista de ejecución sigue mostrando completadas/total.
- **Retirar `currentStageLabel`:** verificado que solo lo consume `GenerationListCard`; si una
  rama paralela lo usa, el build lo delata (tsc) y se reintroduce exportándolo.

## 10. Criterios de cierre

- [x] Objetivos §3 (1-7) verificados; evidencia en §13.
- [x] `npm run lint` y `npm run build` verdes; tabla de chunks en §13.
- [x] Diff acotado a §6; «No tocar» intacto (`git status` y `git diff --stat`).
- [x] Checklist §7 corrido con la build y el mock de fixtures.
- [x] Cabecera a 🟡 y §13 lleno (quien implementa).
- [ ] Revisión visual del responsable; solo él pasa a ✅ (nadie cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Salto al iniciar | `GenerationPage.tsx:32-36,54,92-99` · `GenerationRoute.tsx:9-10` · `useStartGeneration.ts:39-47` · `ai_service/services/generations.py:88-117,126-141` · `ai_service/api/routes/generations.py:25-36` |
| Recientes | `useRecentExecutions.ts:9-12,22-34` · `RecentExecutionsCard.tsx:110-118` |
| Volver | `ExecutionRoute.tsx:15` · `ExecutionPage.tsx:123-131,247` · `paths.ts:5` |
| Lista | `GenerationListCard.tsx:46,52,66-70,71-89,103-111,192-200,229` · `generationListQuery.ts:14,61-68` · `GenerationsPage.tsx:34` |
| Por qué Clustering se queda | `ExecutionSelectorCard.tsx:43,58-60` · `ComparisonTable.tsx:58-61` |
| Sin runner | `package.json:6-11` (sin `test`) · 0 archivos `*.test.*`/`*.spec.*` |

## 12. Pendientes para la serie (d-04+; NO en este issue)

- Refresco automático de la lista de generaciones mientras haya activas (y/o filtro «En
  curso»), con el mismo patrón de `useAsyncData`.
- Resaltar temporalmente la fila recién creada en «Ejecuciones recientes» si la recarga sola no
  se percibe como feedback.
- Unificar las etiquetas de estado entre Generación e Historial: lo implementa d-04 (opción A
  cerrada; este issue deja las etiquetas como están).

## 13. Estado de implementación

🟡 Implementado el 2026-12-14 en `issue_d-01`; pendiente de la revisión visual del responsable.

### 13.1 Notas de implementación

§2 coincide con el código, salvo un punto:

- **Quitar el salto sí reabría un doble envío.** §2.1 y §5.1 dan el guard por suficiente, pero
  entre la respuesta del POST y la recarga de recientes el botón volvía a quedar activo (antes lo
  tapaba la navegación). `GenerationPage` mantiene el envío deshabilitado hasta que llega la lista
  actualizada o su error. Si la recarga falla, el envío se habilita de nuevo. **A confirmar por
  el responsable.**
- El comentario de `GenerationRoute.tsx` aún menciona «el pipeline del historial», retirado en
  d-03; no se tocó por estar fuera de §6.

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
| 1 Inicio | ✅ la URL sigue en `/`; la fila nueva aparece primera, «En espera»; un solo POST |
| 2 Ver detalles | ✅ abre `/generation/:id` (probado con la fila nueva) |
| 3 Volver | ✅ desde recientes y desde «Ejecución no disponible» cae en `/generation`; desde la lista no se probó aparte (mismo botón) |
| 4 Lista | ✅ sin «Etapa actual»; completada 100 %, fallida en P4 50 %; sin «N/6» |
| 5 Acción | ✅ ojo verde y `aria-label` con documento y fecha |
| 6 Paginación | ✅ abre en 5; opciones 5/10/25/50; la vuelta a la página 1 no se probó (lógica sin cambios) |
| 7 Copia | ✅ |
| 8 Build | ✅ §13.2 |
| 9 Alcance | ✅ solo los 5 archivos de §6 (más los de d-03 y d-04) |
