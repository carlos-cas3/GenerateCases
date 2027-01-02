# Issue d-33 — Pipeline: «Anterior»/«Siguiente» por las filas del Historial, vuelta a la misma página y fila resaltada

> **Estado:** ✅ cerrado (2027-01-02): revisado y probado en local por el responsable (2026-12-30, chat: «ya si por mi esta bien», con el ajuste de §13.5) y mergeado en `main` con la PR #222 (`6342cb7`, 2026-12-31); evidencia en §13 y cierre en §13.6.
> **Rama:** el `.md` se redactó en la rama `docs/issue-d-33` (PR #218, base `origin/main` `555bcc3`, 2026-12-30); la implementación va en la rama `issue_d-33`, creada desde `main` tras ese merge, con el ajuste de revisión de §13.5, y mergeada en `main` con la PR #222 (`6342cb7`, 2026-12-31). La rama de este cierre (`docs/cierre-d-31-a-d-34`) solo actualiza la documentación.
> **Numeración:** d-33. **NO consume** d-28 (🔲 redactado en `main`, en implementación en la
> rama `issue_d-28` con la PR #199 abierta: atajos de teclado, ramas separadas); d-32 quedó en
> `main` con la PR #217 (`555bcc3`, 2026-12-30). Comprobado el 2026-12-30 en todas las ramas
> remotas y locales y en GitHub: no existía d-33.
> **Prioridad:** media · **Depende de:** nada funcional (independiente de d-28 🔲) ·
> **Tipo:** frontend (navegación entre generaciones desde la tabla del Historial, restauración
> de la vista al volver y resalte de la fila; componente y helpers nuevos, `DataTable`,
> `GenerationListCard`, `GenerationsPage`, `ExecutionPage`, rutas y tests); sin backend, sin
> contrato, sin dependencias nuevas.
> **Relacionado en GitHub:** **#203** (CLOSED el 2026-12-31 por la PR #222, label `draft`, «Que se pueda navegar entre 'ver
> pipeline' o algo asi, mejorar navegación»; sin cuerpo ni comentarios, creado 2026-12-29).
> **Interpretación de #203 (actualizada 2026-12-30):** el responsable aclaró en chat que la
> navegación es **solo entre las filas de la tabla del Historial de generaciones** (el resultado
> que la tabla tiene en ese momento: búsqueda y filtro de Estado aplicados, cruzando páginas;
> no «todos los pipelines»), con dos botones debajo del carril de etapas, «Anterior» (fila de
> arriba) y «Siguiente» (fila de abajo), bloqueados en los extremos; que «Volver al historial
> de generaciones» debe devolver a la página donde está la generación que se está viendo
> (p. ej. la 7 con páginas de 5 → página 2) con la fila resaltada un momento; y que la vuelta
> debe funcionar también con el Atrás del navegador. Si se refería a otra cosa, se corrige
> antes de implementar.
> **Nota de uso:** §2 y §11 están verificados sobre `origin/main` `555bcc3` el 2026-12-30.
> Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no coincide, lo anota
> en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del
> frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones:** D-1..D-5 fijadas por el responsable en chat (2026-12-30): D-1 botones debajo
> del carril, a los extremos, bloqueados sin vecino; D-2 rango = filas del Historial con sus
> filtros, cruzando páginas (sin contexto no se pintan); D-3 «Anterior» = fila de arriba,
> «Siguiente» = fila de abajo; D-4 «Volver» restaura búsqueda, filtro, tamaño y página de la
> generación actual, con la fila resaltada; D-5 la vuelta cubre también el Atrás del navegador
> y F5 con una foto de un solo uso. D-6..D-8 son propuestas de redacción (2026-12-30; confirmar
> al revisar el `.md`).

## 1. Qué hay que hacer (resumen ejecutivo)

Hoy, abrir un pipeline desde el Historial (`/generations`) lleva a `/generations/:id` y, al
volver, la tabla arranca de cero: página 1, sin búsqueda ni filtro de Estado, sin memoria de
la fila abierta (el estado de `GenerationsPage` es local y se desmonta). Tampoco hay forma de
pasar al pipeline de la fila siguiente sin volver al Historial y pulsar «Ver pipeline» otra vez.

Se añaden tres cosas encadenadas:

1. **Botones en el pipeline (D-1, D-2, D-3):** debajo del carril de etapas, una fila con
   «Anterior» (izquierda) y «Siguiente» (derecha), separados a los extremos. Recorren **solo
   las filas de la tabla del Historial con la que se entró**: el resultado que la tabla tiene
   en ese momento (búsqueda y filtro de Estado aplicados, en su orden, todas las páginas,
   hasta las 100 cargadas). «Anterior» es la fila de arriba y «Siguiente» la de abajo; se
   deshabilitan en la primera y en la última fila del resultado. Si se abrió sin tabla
   («Generaciones recientes», URL directa, pestaña nueva), la fila de botones no se pinta.
2. **Vuelta a la misma vista (D-4):** «Volver al historial de generaciones» devuelve a la
   misma búsqueda, filtro de Estado y tamaño de página, y a la página que contiene la
   generación que se está viendo en ese momento (si con «Siguiente» se cruzó a la página 3,
   vuelve a la 3). La fila de esa generación se resalta unos 2 s y la vista hace scroll hasta
   ella.
3. **Vuelta desde cualquier camino (D-5):** lo mismo funciona con el botón Atrás del
   navegador y tras F5, mediante una foto de un solo uso en `sessionStorage` que se escribe al
   abrir el pipeline y se consume y borra en el primer montaje del Historial. Las visitas
   normales al Historial (menú, enlace directo) siguen arrancando por defecto.

No cambia nada más: backend, contrato, carril de etapas, modal de etapa, Resultados,
Generaciones recientes, ni las columnas, filtros, selección, acciones o paginación del
Historial.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `555bcc3` el 2026-12-30.

### 2.1 La vista del pipeline y sus botones actuales

- La ruta es `ROUTES.executionDetail` = `/generations/:executionId`
  (`frontend/src/app/paths.ts:4-12`), con helper `executionDetailPath`
  (`frontend/src/app/paths.ts:26-28`).
- `ExecutionRoute` lee `useParams` y monta `ExecutionPage` con `key={executionId}` (otra
  ejecución = estado nuevo) y `onBack` → `navigate(ROUTES.generationList)`, sin estado
  (`frontend/src/app/ExecutionRoute.tsx:1-19`; el `key` en `:12-13`, `onBack` en `:15`). La
  feature no conoce el router (`:5`): la ruta decide las navegaciones y se las pasa por props.
- `ExecutionPage` (`frontend/src/features/generation/pages/ExecutionPage.tsx:380-516`) pinta:
  cabecera con flecha de volver (`BackButton` en `:293`, `label` «Volver al historial de
  generaciones»), título, estado y acciones (`ExecutionHeader`, `:269-346`); bloque
  `ProgressSection` (`:349-374`, montado en `:463-469`) con la banda de avance y el carril de
  etapas; y los diálogos (`:471-500`). Debajo del carril no hay nada.
- `ProgressSection` es una columna (`gap: 3`) con `ProgressBand` y `StageRail`
  (`ExecutionPage.tsx:362-373`); el carril es `StageRail`
  (`frontend/src/features/generation/components/StageRail.tsx:239-275`), que pinta las etapas
  visibles (P7 se oculta en `frontend/src/features/generation/utils/stageVisibility.ts:1-6`;
  6 columnas de esqueleto en `StageRail.tsx:29`). Cada etapa es un botón que abre
  `StageDetailDialog` (`StageRail.tsx:73-75,264-272`; `openStage` en `ExecutionPage.tsx:404-408`
  y el diálogo en `:471-479`).
- Los estados sin generación devuelven otro árbol antes de la vista normal
  (`ExecutionPage.tsx:410-445`): «Generación no disponible» y error inicial, también con
  `onBack`. No existe ningún control de navegación entre generaciones ni entre etapas; las
  únicas etiquetas parecidas son las de paginación de las tablas («Página anterior»/«Página
  siguiente» en `frontend/src/features/generation/components/GenerationListCard.tsx:456-457` y
  `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:200-201`), que
  paginan filas y no tienen relación con esta vista.

### 2.2 El Historial: tabla, filtros, paginación y por qué se pierde todo al volver

- `GenerationsPage` (`frontend/src/features/generation/pages/GenerationsPage.tsx:88-96`) guarda
  su vista en `useState` local: `filters` (`:91`), `requestedPage` (`:92`) y `pageSize`
  (`:93`, por defecto `LIST_PAGE_SIZES[0]` = 5; `frontend/src/features/generation/utils/generationListQuery.ts:14`).
  Deriva `results = queryGenerations(generations, filters)` (`:95`) y
  `{ page, rows } = paginateGenerations(results, requestedPage, pageSize)` (`:96`).
- Cambiar filtros o búsqueda reinicia la página a 0 (`changeFilters`, `:164-168`); cambiar el
  tamaño de página también (`:240-243`). El botón de ojo «Ver pipeline» de cada fila es la
  acción «Ver pipeline» de `GenerationListCard` (`GenerationListCard.tsx:316-331`;
  `onClick` en `:330`) y llama a `onOpen(generation.id)`, que la página conecta con
  `onOpenExecution` (`GenerationsPage.tsx:250`, prop en `:82-85`).
- `GenerationsRoute` navega a `executionDetailPath(id)` **sin pasar estado**
  (`frontend/src/app/GenerationsRoute.tsx:6-10`). Al desmontarse `GenerationsPage` se pierden
  filtros, página y tamaño; al volver, `ExecutionRoute.onBack` navega a `/generations` y la
  página arranca con `DEFAULT_LIST_FILTERS`, página 0 y 5 filas. Así lo dejó anotado d-23
  («El orden y los filtros se reinician al volver a entrar, como antes»).
- La app no usa parámetros de URL, `location.state` ni `sessionStorage` para el estado de las
  vistas (solo `useLocation` en `AppShell.tsx:65` para la navegación activa). En `sessionStorage`
  no hay ninguna clave hoy.

### 2.3 Datos disponibles para construir la foto de la tabla

- `queryGenerations` (`frontend/src/features/generation/utils/generationListQuery.ts:12-35`)
  filtra por Estado, normaliza y rankea la búsqueda por nombre de documento y ordena: con
  búsqueda manda la relevancia y luego la fecha; sin búsqueda, fecha descendente. Ese es el
  orden que el usuario ve y el que debe seguir la navegación.
- `paginateGenerations` (`generationListQuery.ts:37-43`) acota la página pedida a la última
  existente. `LIST_PAGE_SIZES = [5, 10, 25, 50]` (`:14`).
- `Generation` trae `documentName` y `createdAt` (`frontend/src/features/generation/types.ts:52-58,69-83`);
  `formatDateTime` da el formato de fecha de la app (`frontend/src/shared/utils/formatDateTime.ts:1-10`),
  el mismo que usa la fila del Historial (`GenerationListCard.tsx:138-139`).
- `useGenerationList` (`frontend/src/features/generation/hooks/useGenerationList.ts:10-24`)
  guarda la última lista en memoria de sesión (`cacheKey: "generation-list"`): al volver al
  Historial la tabla se pinta de inmediato con la lista cacheada y revalida en segundo plano
  (una generación nueva o borrada puede mover índices: la página del resalte se recalcula con
  los datos vivos, §5.4).

### 2.4 Piezas compartidas que habría que tocar

- `DataTable` (`frontend/src/shared/components/DataTable.tsx:199-306`; props en `:75-96`) pinta
  las filas de datos como `<TableRow key={row.id} hover selected={isSelected}>` (`:264`) sin
  ningún gancho por fila (no hay `rowSx` ni atributo por id). Las demás tablas (Resultados,
  Documentos) usan la misma `DataTable`.
- `GenerationListCard` (`GenerationListCard.tsx:282-466`; props en `:29-71`) configura la
  `DataTable` de Historial en `:413-461` y es el sitio natural para el resalte y el scroll de
  la fila.
- Precedente de animación con `keyframes` y `prefers-reduced-motion` en el repo:
  `frontend/src/shared/components/RefreshButton.tsx:2,13,25`.
- Tests y helpers que fijan el comportamiento actual de estas piezas:
  `frontend/src/features/generation/pages/GenerationsPage.test.tsx:102-122` (afirma
  `onOpenExecution` llamado con `'g1'`), `frontend/src/features/generation/components/GenerationListCard.test.tsx:29-55`
  (`renderCard`), `frontend/src/shared/components/DataTable.test.tsx:94-104` (`sx` y estilos),
  `frontend/src/app/routes.test.tsx:40-49,51-71,258-271,288-317` (mocks de página y ruta y
  tests de `GenerationsRoute`/`ExecutionRoute`), y
  `frontend/src/features/generation/pages/ExecutionPage.test.tsx:73-83,93-110,121-159`
  (`renderPage` y estados sin generación).

### 2.5 Restricciones del repo que la implementación debe respetar

- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` (umbrales globales
  95/90/95/95 en `frontend/vitest.config.ts:22-27`) y `perf:check` en verde.
- No se toca el backend ni el contrato: todo sale de datos que la UI ya tiene en memoria.
- La feature no conoce el router: las rutas leen el `location.state` de la ruta del pipeline y
  le pasan a la página lo que necesita por props; la restauración de un solo uso vive en un
  util de la feature (`sessionStorage`).
- `DataTable` es compartida: la prop nueva debe ser opcional y no cambiar el DOM ni los estilos
  de las tablas que no la usan (los tests de d-20 siguen verdes).
- No se cambia el carril (`StageRail`), el modal (`StageDetailDialog`) ni el sondeo
  (`useExecutionProgress`).

## 3. Objetivos medibles

1. Al abrir un pipeline desde el Historial, debajo del carril de etapas se ve una fila con
   «Anterior» a la izquierda y «Siguiente» a la derecha, separados a los extremos.
2. La secuencia de esos botones es el resultado filtrado/ordenado que la tabla tenía al abrir
   (búsqueda y Estado aplicados, todas las páginas, hasta 100 filas): «Anterior» lleva a la
   fila de arriba y «Siguiente» a la de abajo; cruza de página sola; en la primera fila del
   resultado «Anterior» está deshabilitado y en la última «Siguiente» está deshabilitado.
3. Si el pipeline se abrió sin tabla (Generaciones recientes, URL directa, pestaña nueva), la
   fila de botones no se pinta y «Volver» va al Historial por defecto.
4. Tras «Volver al historial de generaciones», el botón Atrás del navegador o el menú tras
   abrir un pipeline, el Historial aparece con la misma búsqueda, filtro de Estado y tamaño de
   página, en la página que contiene la generación que se estaba viendo; esa fila queda
   resaltada ~2 s y visible (scroll). Si la fila ya no está en el resultado, se cae en la
   página guardada y no hay resalte.
5. La restauración es de un solo uso: se consume y borra en el primer montaje del Historial; un
   F5 posterior del Historial y las visitas normales arrancan por defecto. Abrir un pipeline
   sin tabla descarta una vuelta pendiente.
6. `DataTable` acepta `rowSx` opcional y expone `data-row-id` en cada fila de datos, sin
   cambios para las demás tablas.
7. Tests de §7.1 nuevos o adaptados y los comandos de §7.1 en verde con output real en §13.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/components/GenerationNavigation.tsx` (NUEVO).
- `frontend/src/features/generation/utils/generationTableContext.ts` (NUEVO: tipos, helpers
  puros y validación del contexto).
- `frontend/src/features/generation/utils/generationTableReturn.ts` (NUEVO: vuelta de un solo
  uso en `sessionStorage`).
- `frontend/src/shared/components/DataTable.tsx` (`rowSx` opcional y `data-row-id`).
- `frontend/src/features/generation/components/GenerationListCard.tsx` (resalte y scroll).
- `frontend/src/features/generation/pages/GenerationsPage.tsx` (foto al abrir, restauración al
  montar, resalte).
- `frontend/src/features/generation/pages/ExecutionPage.tsx` (`tableNavigation` y
  `GenerationNavigation` bajo el carril).
- `frontend/src/app/GenerationsRoute.tsx` y `frontend/src/app/ExecutionRoute.tsx`.
- `frontend/src/features/generation/index.ts` (exports que consumen las rutas).
- Tests: `GenerationNavigation.test.tsx`, `generationTableContext.test.ts`,
  `generationTableReturn.test.ts` (NUEVOS); `DataTable.test.tsx`,
  `GenerationListCard.test.tsx`, `GenerationsPage.test.tsx`, `ExecutionPage.test.tsx` y
  `routes.test.tsx` (adaptados).
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- Navegación entre etapas del mismo pipeline (P1–P6), `StageRail`, `StageDetailDialog` y sus
  utils (`stageVisibility.ts`, `stageDetail.ts`, `stageRuntimeInfo.ts`, `stageProgress.ts`,
  `stageUi.ts`).
- `useGenerationList.ts`, `generationService.ts`, `generationDto.ts`, `generationMappers.ts`,
  `types.ts`, `useAsyncData.ts`, `useExecutionProgress.ts`, `useManualRefresh.ts` e
  `useIdSelection.ts`.
- `paths.ts`, `routes.tsx`, `lazyRoutes.tsx`, `LegacyRedirects.tsx`, `AppShell.tsx` y
  `navigation.tsx` (no hay rutas nuevas ni cambian las existentes).
- Columnas, filtros, búsqueda, selección, acciones, paginación, diálogos y textos del
  Historial (`GenerationListCard` solo gana el resalte; `GenerationsPage` solo gana la foto y
  la restauración).
- Resultados (`HistoryPage`, `ExecutionHistoryTableCard`, `useHistoryQuery`, etc.; su vuelta
  sigue reiniciando filtros y orden, criterio de d-23), Nueva generación
  (`GenerationPage`, `RecentExecutionsCard`), Documentos, Configuración y Trazabilidad.
- Atajos de teclado para esta fila (d-28 cubre los atajos de vista y tablas; si se quieren
  aquí, va en otro issue).
- Backend, `backend/docs/openapi.yaml`, contrato, dependencias, configuración de
  Vite/Vitest/ESLint y documentos de otros issues.

## 5. Diseño

### 5.1 Los botones en el pipeline (D-1)

Dentro de `ProgressSection` (`ExecutionPage.tsx:349-374`), después del `StageRail` y en el
mismo `Box` en columna (`gap: 3`), se pinta la fila cuando hay generación cargada y el pipeline
se abrió desde la tabla:

```tsx
{(generation || isFirstLoad) && (
    <StageRail stages={stages} isLoading={isFirstLoad} onSelectStage={(stageId) => onOpenStage(stageId)} />
)}
{generation && tableNavigation && (
    <GenerationNavigation
        previous={tableNavigation.previous}
        next={tableNavigation.next}
        onNavigate={tableNavigation.onNavigate}
    />
)}
```

No aparece en el esqueleto de primera carga (`isFirstLoad` sin `generation`) ni en el error
inicial o «Generación no disponible», que devuelven otro árbol antes (`ExecutionPage.tsx:410-445`).

`ExecutionPageProps` (`ExecutionPage.tsx:38-45`) suma una prop opcional; `ProgressSection`
la recibe y reenvía:

```ts
export interface ExecutionPageProps {
    executionId: string;
    /** Navegación entre las filas del Historial; ausente si se abrió sin tabla. */
    tableNavigation?: {
        previous?: GenerationTableRow;
        next?: GenerationTableRow;
        onNavigate: (generationId: string) => void;
    };
    onBack: () => void;
    onViewResults: () => void;
}
```

`onBack` no cambia de firma: sigue yendo a `/generations`; lo que cambia es que, cuando hay
vuelta pendiente guardada (§5.4), el Historial la consume al montar. En las pruebas existentes
de la página, `renderPage` (`ExecutionPage.test.tsx:73-83`) deja `tableNavigation` sin definir
salvo en los casos nuevos.

### 5.2 La foto de la tabla que viaja al pipeline (D-2, D-3)

Al pulsar «Ver pipeline» sobre una fila, `GenerationsPage` arma una foto liviana de la tabla en
ese momento y la pasa a la ruta:

```ts
/** Fila de la tabla en la foto (sin etapas ni más campos: viaja en history.state). */
export interface GenerationTableRow {
    id: string;
    documentName: string;
    createdAt: string;
}

/** Foto de la tabla del Historial en el momento de abrir un pipeline. */
export interface GenerationTableContext {
    /** Filas del resultado filtrado y ordenado de la tabla, todas las páginas (máx. 100). */
    rows: GenerationTableRow[];
    /** Búsqueda y Estado con los que se construyó la tabla. */
    filters: GenerationListFilters;
    /** Tamaño de página de la tabla. */
    pageSize: number;
    /** Página (0-based) de la fila abierta; respaldo si el id ya no está al volver. */
    page: number;
}
```

- `rows` se construye desde `results` (el `queryGenerations(generations, filters)` que la tabla
  está mostrando, `GenerationsPage.tsx:95`): conserva búsqueda, Estado y orden (relevancia si
  hay texto; fecha descendente si no). Se recorta a los campos de `GenerationTableRow`
  (documento, id, fecha; `createdAt` se normaliza a ISO si en el tipo es `Date`).
  **No** se meten objetos `Generation` completos con etapas (la foto debe ser de kilobytes, no
  cientos).
- `page` = `Math.floor(index / pageSize)` del id pulsado en `results` (0-based, como
  `requestedPage`).
- `GenerationsPageProps.onOpenExecution` pasa a
  `(executionId: string, context: GenerationTableContext) => void`; la página la construye en
  el `onOpen` que pasa a la tarjeta (`GenerationsPage.tsx:250`) y `GenerationsRoute` navega:

```tsx
// GenerationsRoute
const open = (id: string, context: GenerationTableContext) => {
    saveTableReturn(context, id);
    navigate(executionDetailPath(id), { state: { generationTable: context } });
};
```

`ExecutionRoute` lee el `location.state` de la ruta, lo valida con un guard
(`asGenerationTableContext`, rechaza formas raras o ausentes) y calcula los vecinos con el
helper puro:

```ts
/** Vecinos de una fila en la foto, en el orden de la tabla (fila de arriba / de abajo). */
export function tableNeighbors(
    rows: readonly GenerationTableRow[],
    id: string,
): { previous?: GenerationTableRow; next?: GenerationTableRow } {
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) return {};
    return {
        previous: index > 0 ? rows[index - 1] : undefined,
        next: index < rows.length - 1 ? rows[index + 1] : undefined,
    };
}

/** Página (0-based) del id en la foto; si no está, `fallback` acotado por `paginateGenerations`. */
export function pageOfRow(
    rows: readonly GenerationTableRow[],
    id: string,
    pageSize: number,
    fallback: number,
): number;
```

Reglas de la secuencia:

- Es la foto de la tabla al abrir: búsqueda + Estado + orden vigentes; todas las páginas; tope
  las 100 cargadas (igual que la tabla). No es «todos los pipelines» del backend.
- «Anterior» = fila de arriba (índice − 1); «Siguiente» = fila de abajo (índice + 1). Con el
  orden por defecto del Historial (más reciente arriba), «Anterior» es más reciente y
  «Siguiente» más antigua; con búsqueda manda el orden por relevancia que se ve en la tabla.
- En la primera fila del resultado solo hay «Siguiente»; en la última, solo «Anterior»; con una
  sola fila, ambos deshabilitados. Cruzar de página es automático: la última fila de la página
  2 tiene «Siguiente» si existe la primera de la página 3.
- Al pulsar, `ExecutionRoute` navega a `executionDetailPath(idDestino)` propagando el mismo
  `state` (`navigate(ruta, { state: { generationTable: context } })`, push): la URL cambia, el
  botón Atrás del navegador recorre los pipelines visitados y el destino sigue teniendo su
  contexto. `ExecutionPage` se remonta por `key={executionId}` (`ExecutionRoute.tsx:12-13`).
- La foto es una instantánea: si mientras se está en el pipeline se crea o borra una
  generación, los botones no cambian hasta volver y reabrir.
- Sin contexto válido (Generaciones recientes, URL directa, pestaña nueva, enlace compartido)
  no hay `tableNavigation` y la fila no se pinta.

### 5.3 Botones, etiquetas y accesibilidad (D-6)

Componente `GenerationNavigation` (`frontend/src/features/generation/components/GenerationNavigation.tsx`):

```ts
export interface GenerationNavigationProps {
    previous?: GenerationTableRow;
    next?: GenerationTableRow;
    onNavigate: (generationId: string) => void;
}
```

| Pieza | Valor exacto |
|---|---|
| Contenedor | `Box` con `component="nav"` y `aria-label="Navegación entre generaciones"`; `display: flex`, `justifyContent: space-between`, `alignItems: center`, `gap: 2` |
| Botón izquierdo | Texto visible «Anterior»; `variant="outlined"`; `startIcon={<ArrowBackRoundedIcon />}`; `disabled={!previous}`; `onClick` llama `onNavigate(previous.id)` |
| Botón derecho | Texto visible «Siguiente»; `variant="outlined"`; `endIcon={<ArrowForwardRoundedIcon />}`; `disabled={!next}`; `onClick` llama `onNavigate(next.id)` |
| `aria-label` con destino | `Generación anterior: <documentName>, <formatDateTime(createdAt)>` y `Generación siguiente: <documentName>, <formatDateTime(createdAt)>` |
| `aria-label` sin destino (deshabilitado) | `Generación anterior` y `Generación siguiente` |
| Tooltips | Ninguno: el motivo del bloqueo es el borde del resultado |
| Tamaño y estilo | Botones MUI por defecto (`size="medium"`, color primario); sin `sx` de color; en `xs` la fila sigue en una línea con un botón en cada extremo |

El nombre accesible contiene el texto visible («Anterior»/«Siguiente») y añade el documento y
la fecha del destino con el mismo formato que la fila del Historial
(`GenerationListCard.tsx:138-139`). Los dos iconos existen en el paquete actual
(`@mui/icons-material/ArrowBackRounded` y `ArrowForwardRounded`); no se añade ninguna
dependencia.

### 5.4 Volver a la misma vista y resaltar la fila (D-4, D-5, D-7, D-8)

**Vuelta de un solo uso (`sessionStorage`).** `utils/generationTableReturn.ts`:

```ts
export const TABLE_RETURN_KEY = "testgen:generations:return";

export interface GenerationTableReturn {
    filters: GenerationListFilters;
    pageSize: number;
    /** Página (0-based) de respaldo si la fila ya no está en el resultado. */
    page: number;
    /** Fila que se estaba viendo en el pipeline: se resalta al volver. */
    highlightId: string;
}

/** Guarda/actualiza la vuelta; ignora fallos de sessionStorage (bloqueado, cuota, etc.). */
export function saveTableReturn(context: GenerationTableContext, currentId: string): void;
/** Lee y valida la vuelta SIN borrarla (undefined si no hay o está corrupta). */
export function peekTableReturn(): GenerationTableReturn | undefined;
/** La borra (idempotente). */
export function clearTableReturn(): void;
```

- **Al abrir** «Ver pipeline»: `GenerationsRoute` llama
  `saveTableReturn(context, id)` (con `page = pageOfRow(context.rows, id, context.pageSize, context.page)`
  y `highlightId = id`) y navega con `state: { generationTable: context }`.
- **Al montar** el pipeline con contexto válido (`ExecutionRoute`), y cada vez que se navega
  con «Anterior»/«Siguiente» (el destino se remonta), se actualiza la vuelta con el id y la
  página actuales: `saveTableReturn(context, executionId)`. Así la vuelta refleja siempre la
  generación que se está viendo, aunque se haya cruzado de página o se haya vuelto atrás entre
  pipelines con el navegador.
- **Al montar** el Historial (`GenerationsPage`), lee la vuelta una sola vez con
  `peekTableReturn()` en los inicializadores de estado (sin borrar; StrictMode puede duplicar
  el inicializador) y la borra en un efecto de montaje con `clearTableReturn()`. Si hay vuelta:
  - `filters` inicial = `return.filters` (búsqueda y Estado);
  - `pageSize` inicial = `return.pageSize`;
  - `requestedPage` inicial = `return.page` (respaldo);
  - `highlightId` inicial = `return.highlightId`.
  Si no hay vuelta (visita normal, menú, enlace directo), todo por defecto como hoy.
- **Ajuste con datos vivos:** cuando la lista ya tiene datos (`!isLoading`; normalmente ya
  viene de la caché de `useGenerationList`), si `highlightId` está en `results` se fija
  `requestedPage = Math.floor(index / pageSize)` y se mantiene el resalte; si no está (borrada,
  o cambió de estado y ya no cumple el filtro) o la carga falló, se quita el resalte y se deja
  la página de respaldo, acotada por `paginateGenerations` (`generationListQuery.ts:37-43`).
- **Un pipeline sin contexto** (Generaciones recientes, URL directa, pestaña nueva): al montar
  `ExecutionRoute` sin `generationTable` válido se llama `clearTableReturn()` para descartar
  una vuelta pendiente abandonada, y no se pasa `tableNavigation`.
- La vuelta se consume en el primer montaje del Historial, venga de donde venga (botón
  «Volver», Atrás del navegador, menú). Un F5 posterior del Historial arranca por defecto; un
  F5 estando en el pipeline conserva el contexto (`history.state` sobrevive la recarga en la
  misma pestaña) y la vuelta en `sessionStorage`. En pestaña nueva o enlace compartido no hay
  nada de eso.

**Resalte de la fila (D-7).**

- `GenerationListCard` recibe dos props opcionales: `highlightId?: string` y no necesita más;
  la vida del resalte (≈2 s) la lleva `GenerationsPage` con un `useEffect` y
  `setTimeout(() => setHighlightId(undefined), HIGHLIGHT_MS)` (`HIGHLIGHT_MS = 2000`,
  constante exportada por `generationTableContext.ts`), limpiando el timer al desmontar o
  cambiar el id. La página quita además el resalte de inmediato al cambiar búsqueda/filtros,
  página, tamaño de página o al abandonar la vista.
- `DataTable` (`shared/components/DataTable.tsx:75-96,260-282`) suma la prop opcional
  `rowSx?: (row: T) => SxProps<Theme> | undefined`, aplicada como `sx` de la fila de datos
  (`:264`), y pone `data-row-id={row.id}` en cada `TableRow` de datos. Sin prop no cambia nada.
- `GenerationListCard` pasa a la `DataTable` un `rowSx` que devuelve el estilo de resalte solo
  para la fila con `row.id === highlightId`:
  - fondo con el color primario del tema muy suave en **toda la fila** (un `alpha` del
    primario, ~0.12–0.16) que se desvanece a transparente en ~2 s (`keyframes` de
    `@mui/material/styles`, precedente en `RefreshButton.tsx:2,13,25`, o una transición
    equivalente); con `prefers-reduced-motion: reduce` no hay animación: el fondo se mantiene
    fijo el mismo tiempo y se retira;
  - convive con `hover` y con la fila marcada (checkbox) sin pisar sus estilos;
  - el efecto de scroll busca la fila por `data-row-id` dentro de la tabla
    (`[...cuerpo.querySelectorAll("[data-row-id]")].find(el => el.dataset.rowId === highlightId)`)
    y hace `scrollIntoView({ block: "center" })` cuando la fila ya está pintada; `scrollIntoView`
    puede no existir en jsdom (mockear en tests).
- Accesibilidad: el resalte es una ayuda visual (el usuario ya sabe de dónde viene); no mueve
  el foco ni cambia el orden de tabulación. No lleva `aria-live` ni texto nuevo.

### 5.5 Efecto visible por situación

| Situación | «Anterior» | «Siguiente» | Fila de botones | Al volver al Historial |
|---|---|---|---|---|
| Pipeline abierto desde el Historial, fila intermedia | habilitado | habilitado | sí | filtros, tamaño y página de la generación actual; fila resaltada ~2 s |
| Primera fila del resultado filtrado | deshabilitado | habilitado (si hay más) | sí | igual que arriba |
| Última fila del resultado filtrado | habilitado (si hay más) | deshabilitado | sí | igual que arriba |
| Única fila del resultado filtrado | deshabilitado | deshabilitado | sí | igual que arriba |
| Abierto desde Generaciones recientes, URL directa o pestaña nueva | — | — | no | valores por defecto (como hoy) |
| Primer carga del pipeline (esqueleto) / error inicial / «no disponible» | — | — | no | — |
| F5 en el pipeline abierto desde el Historial | según la foto | según la foto | sí | restaura (el contexto y la vuelta sobreviven la recarga) |
| F5 en el Historial ya restaurado | — | — | — | valores por defecto (la vuelta ya se consumió) |
| Generación actual fuera del resultado restaurado | — | — | — | página de respaldo sin resalte |

### 5.6 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | Debajo del carril de etapas del pipeline, dos botones «Anterior» (izquierda) y «Siguiente» (derecha) separados a los extremos, bloqueados cuando no hay anterior o siguiente. | Fijada (responsable, chat 2026-12-30) |
| D-2 | La secuencia son las filas de la tabla del Historial con la que se entró: resultado filtrado/ordenado (búsqueda + Estado), todas las páginas, hasta las 100 cargadas; no «todos los pipelines». Sin tabla de origen (Generaciones recientes, URL directa, pestaña nueva) la fila de botones no se pinta. | Fijada (responsable, chat 2026-12-30) |
| D-3 | «Anterior» = fila de arriba de la tabla; «Siguiente» = fila de abajo; se bloquean en la primera y última fila del resultado filtrado; cruzar de página es automático. | Fijada (responsable, chat 2026-12-30) |
| D-4 | «Volver al historial de generaciones» restaura búsqueda, filtro de Estado, tamaño de página y la página que contiene la generación que se está viendo; esa fila se resalta ~2 s y se hace scroll hasta ella; si ya no está en el resultado, página de respaldo sin resalte. | Fijada (responsable, chat 2026-12-30) |
| D-5 | La restauración y el resalte cubren también el Atrás del navegador y F5 con una foto de un solo uso en `sessionStorage`, consumida y borrada en el primer montaje del Historial; las demás visitas al Historial no cambian. | Fijada (responsable, chat 2026-12-30) |
| D-6 | Texto y accesibilidad exactos: visible «Anterior»/«Siguiente»; `aria-label` «Generación anterior: <documento>, <fecha>» y «Generación siguiente: <documento>, <fecha>» (sin destino: «Generación anterior»/«Generación siguiente»); `variant="outlined"`, iconos `ArrowBackRoundedIcon` al inicio y `ArrowForwardRoundedIcon` al final, sin tooltip; `<nav aria-label="Navegación entre generaciones">`. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-7 | Resalte de fila: fondo primario suave en toda la fila que se desvanece en ~2 s (sin animación con `prefers-reduced-motion`), scroll centrado, retirado a los 2 s o al cambiar búsqueda/filtros/página/tamaño; `DataTable` gana `rowSx` opcional y `data-row-id`. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-8 | Mecánica: contexto en `location.state.generationTable` (validado) y vuelta de un solo uso en `sessionStorage` (`testgen:generations:return`) con `saveTableReturn`/`peekTableReturn`/`clearTableReturn`; `ExecutionRoute` arma `tableNavigation` y refresca la vuelta con el id actual; `GenerationsPage` la consume al montar; pipeline sin contexto limpia la vuelta pendiente. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/GenerationNavigation.tsx` | **NUEVO**. `<nav aria-label="Navegación entre generaciones">` con «Anterior»/«Siguiente» de §5.3; props `previous?`, `next?`, `onNavigate` |
| 2 | `frontend/src/features/generation/utils/generationTableContext.ts` | **NUEVO**. Tipos `GenerationTableRow`, `GenerationTableContext`; `tableNeighbors`, `pageOfRow`, `asGenerationTableContext`, `HIGHLIGHT_MS = 2000` |
| 3 | `frontend/src/features/generation/utils/generationTableReturn.ts` | **NUEVO**. `TABLE_RETURN_KEY`, `saveTableReturn(context, currentId)`, `peekTableReturn()`, `clearTableReturn()` en `sessionStorage` con `try/catch` y validación |
| 4 | `frontend/src/shared/components/DataTable.tsx` | Prop opcional `rowSx?: (row: T) => SxProps<Theme>` (devuelve estilo o `undefined`) en `DataTableProps` (`:75-96`); `sx={rowSx?.(row)}` y `data-row-id={row.id}` en la `TableRow` de datos (`:264`) |
| 5 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Props `highlightId?: string`; `rowSx` a `DataTable` con el resalte de §5.4; efecto de `scrollIntoView({ block: "center" })` sobre la fila resaltada |
| 6 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | `GenerationsPageProps.onOpenExecution(executionId, context)` (`:82-85`); arma la foto al abrir (`:95,250`) con `results`, `filters`, `pageSize`, `page`; al montar lee/borra la vuelta y restaura `filters`/`pageSize`/`requestedPage`/`highlightId`; ajusta página con datos vivos y quita el resalte al cambiar filtros/página/tamaño o a los 2 s |
| 7 | `frontend/src/features/generation/pages/ExecutionPage.tsx` | `ExecutionPageProps` suma `tableNavigation?` (`:38-45`); `ProgressSection` (`:349-374`) pinta `GenerationNavigation` debajo del `StageRail` cuando hay `generation` y `tableNavigation` |
| 8 | `frontend/src/app/GenerationsRoute.tsx` | `onOpenExecution` pasa `(id, context)` → `saveTableReturn(context, id)` y `navigate(executionDetailPath(id), { state: { generationTable: context } })` |
| 9 | `frontend/src/app/ExecutionRoute.tsx` | Lee y valida `useLocation().state`; si hay contexto: `tableNavigation` con `tableNeighbors` y `onNavigate` que navega propagando el mismo `state`; efecto que llama `saveTableReturn(context, executionId)`; sin contexto: `clearTableReturn()` y sin `tableNavigation`. `onBack` sigue en `ROUTES.generationList` |
| 10 | `frontend/src/features/generation/index.ts` | Exporta los tipos y helpers que consumen `GenerationsRoute`/`ExecutionRoute` (`GenerationTableContext`, `tableNeighbors`, `saveTableReturn`, `clearTableReturn`, …) |
| 11 | `frontend/src/features/generation/components/GenerationNavigation.test.tsx` | **NUEVO**. Con/sin vecinos, `aria-label` exactos, clic con el id correcto, deshabilitados sin reacción |
| 12 | `frontend/src/features/generation/utils/generationTableContext.test.ts` | **NUEVO**. `tableNeighbors` (primera/media/última/única/ajena/lista vacía), `pageOfRow` (índices que cruzan página, id ausente con respaldo), `asGenerationTableContext` (válido y basura) |
| 13 | `frontend/src/features/generation/utils/generationTableReturn.test.ts` | **NUEVO**. Guardar/leer/borrar, validación de formas corruptas, `sessionStorage` que lanza no propaga error |
| 14 | `frontend/src/shared/components/DataTable.test.tsx` | Caso nuevo: `data-row-id` en cada fila y `rowSx` aplicado solo a la fila que lo devuelve (mismo patrón de estilos que `:94-104`) |
| 15 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` | `renderCard` (`:29-55`) admite `highlightId`; casos de resalte (estilo en la fila, `scrollIntoView` con `data-row-id`, sin resalte si el id no está en `rows`) |
| 16 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | Adapta `:102-122` (`toHaveBeenCalledWith('g1', expect.objectContaining(...))`); casos de foto con filtros/orden/página; restauración al montar (filtros, pageSize, página, resalte, borrado de la clave); quitar resalte al filtrar/cambiar página; sin vuelta → valores por defecto |
| 17 | `frontend/src/features/generation/pages/ExecutionPage.test.tsx` | `renderPage` (`:73-83`) admite `tableNavigation`; casos con botones y clic con el id; sin `tableNavigation` no hay `nav`; ausencia en esqueleto (`:93-110`), error (`:121-141`) y no disponible (`:143-159`) |
| 18 | `frontend/src/app/routes.test.tsx` | Amplía los mocks (`:40-49,51-71`) con el nuevo `onOpenExecution(id, context)` y los helpers/`GenerationNavigation` que consuman las rutas; `GenerationsRoute` (`:258-271`) navega con `state.generationTable` y llama a `saveTableReturn`; `ExecutionRoute` (`:288-317`) propaga el estado al pulsar «Anterior»/«Siguiente», refresca la vuelta y sin contexto limpia y no pinta botones |
| 19 | `frontend/docs/issues/issue_d-33_navegacion_entre_generaciones_pipeline.md` | Este issue (cabecera a 🟡 y §13 al implementar) |

**No se toca**

- `frontend/src/features/generation/components/StageRail.tsx`, `StageDetailDialog.tsx` y los
  utils de etapa (`stageVisibility.ts`, `stageDetail.ts`, `stageRuntimeInfo.ts`,
  `stageProgress.ts`, `stageUi.ts`).
- `frontend/src/features/generation/hooks/useGenerationList.ts`,
  `useExecutionProgress.ts`, `frontend/src/shared/hooks/useAsyncData.ts`,
  `useManualRefresh.ts`, `useIdSelection.ts`, `services/generationService.ts`,
  `generationDto.ts`, `generationMappers.ts` y `types.ts`.
- `frontend/src/app/paths.ts`, `routes.tsx`, `lazyRoutes.tsx`, `LegacyRedirects.tsx`,
  `AppShell.tsx` y `navigation.tsx`.
- Columnas, filtros, búsqueda, acciones, selección, paginación, diálogos y textos del
  Historial; Resultados (`HistoryPage.tsx`, `ExecutionHistoryTableCard.tsx` y sus utils),
  Nueva generación (`GenerationPage.tsx`, `RecentExecutionsCard.tsx`), `features/history/**`,
  `features/documents/**`, `features/settings/**` y `features/traceability/**`.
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

`GenerationNavigation.test.tsx` (NUEVO):

- Con `previous` y `next`: `screen.getByRole('navigation', { name: 'Navegación entre generaciones' })`
  contiene dos botones habilitados con textos «Anterior» y «Siguiente» y nombres accesibles
  `Generación anterior: <documentName>, <formatDateTime(createdAt)>` y
  `Generación siguiente: <documentName>, <formatDateTime(createdAt)>` (construir el esperado
  con `formatDateTime`).
- Clic en «Anterior» llama `onNavigate` con el id de `previous`; en «Siguiente» con el de
  `next`.
- Sin `previous`: botón «Generación anterior» deshabilitado y con ese nombre accesible;
  «Siguiente» sigue habilitado si hay destino. Sin `next`: «Generación siguiente»
  deshabilitado. Sin ninguno: ambos deshabilitados y el clic no llama `onNavigate`.

`generationTableContext.test.ts` (NUEVO):

- `tableNeighbors` con `[r1, r2, r3]`: `r2` → `previous.id === 'r1'` y `next.id === 'r3'`; `r1`
  → sin `previous`, `next.id === 'r2'`; `r3` → `previous.id === 'r2'`, sin `next`; `'x'`,
  lista vacía y lista de una sola fila → sin vecinos.
- `pageOfRow`: 12 filas con `pageSize = 5`: índice 4 → página 0, índice 5 → página 1, índice 11
  → página 2 (0-based, como `TablePagination`); id ausente → `fallback`; `fallback` se acota en
  `paginateGenerations` (test del helper con lista vacía → `fallback` tal cual).
- `asGenerationTableContext`: acepta un objeto completo válido; rechaza `null`, `undefined`,
  primitivos, `rows` no array, filas sin `id`/`documentName`/`createdAt`, `filter` raro,
  `pageSize`/`page` no numéricos.

`generationTableReturn.test.ts` (NUEVO; `sessionStorage.clear()` en `beforeEach`):

- `saveTableReturn(context, 'g7')` guarda la forma `{ filters, pageSize, page, highlightId: 'g7' }`
  con `page = pageOfRow(...)`; `peekTableReturn()` la devuelve; `clearTableReturn()` la borra y
  es idempotente.
- `peekTableReturn()` devuelve `undefined` con JSON corrupto o con campos que no cumplen la
  forma; `saveTableReturn`/`clearTableReturn` no lanzan si `sessionStorage.setItem`/`removeItem`
  lanzan (mockear con `vi.spyOn`).

`DataTable.test.tsx`:

- Caso nuevo: cada fila de datos trae `data-row-id` con su `row.id`; con
  `rowSx={(row) => row.id === 'f-1' ? { opacity: 0.5 } : undefined}` solo la fila `f-1` recibe
  el estilo (mismo patrón de comprobación de estilos que `:94-104`) y `rowSx` se llama con
  cada fila.
- Los casos existentes siguen igual (sin `rowSx`, DOM y estilos idénticos).

`GenerationListCard.test.tsx`:

- `renderCard` (`:29-55`) admite `highlightId`.
- Caso nuevo: con `highlightId: 'g1'` y `rows` que incluyen `g1`, la fila `g1` recibe el resalte
  (estilo de §5.4) y las demás no; `scrollIntoView` se llama sobre la fila `g1` (mockear
  `Element.prototype.scrollIntoView` en el test; en jsdom no existe).
- Caso nuevo: si `highlightId` no está en `rows`, ninguna fila se resalta y no se llama
  `scrollIntoView`.
- El resto de casos (selección, acciones, vacío, paginación) no cambian.

`GenerationsPage.test.tsx`:

- Adapta `:102-122`: `expect(onOpenExecution).toHaveBeenCalledWith('g1', expect.objectContaining({ rows: [expect.objectContaining({ id: 'g1' })], filters: { query: '', status: 'all' }, pageSize: 5, page: 0 }))`.
  (La forma exacta de `createdAt`/`documentName` se fija en el esperado.)
- Caso nuevo de foto: 6 generaciones, escribir búsqueda o elegir Estado y pulsar «Ver pipeline»
  de una fila de la página 1 → el contexto lleva solo las filas filtradas, en el orden de la
  tabla, con `page` calculada (`Math.floor(index / pageSize)`); con página 2 (`pageSize: 5`,
  fila 6) → `page: 1`.
- Restauración: precargar `sessionStorage` con `TABLE_RETURN_KEY` (`{ filters: { query: 'g1',
  status: 'all' }, pageSize: 10, page: 0, highlightId: 'g1' }`) antes de renderizar → el
  buscador muestra `g1`, la tabla usa 10 filas por página, la fila `g1` queda resaltada y la
  clave se borra tras montar (`sessionStorage.getItem(TABLE_RETURN_KEY)` es `null`).
- Restauración con la fila fuera del resultado (filtros que la excluyen o id inexistente): no
  hay resalte y la página queda en la de respaldo (0 o la acotada).
- Resalte temporal: con `vi.useFakeTimers()`, el `highlightId` inicial desaparece a los
  `HIGHLIGHT_MS` (la fila deja de estar resaltada); al cambiar búsqueda/filtro, página o
  tamaño de página se quita de inmediato.
- Visita sin vuelta en `sessionStorage`: todo por defecto (filtros vacíos, página 0, 5 filas),
  sin resalte.
- Los demás tests de la página siguen verdes con el nuevo segundo argumento de
  `onOpenExecution` (solo cambia la expectativa de `:121`; el resto de llamadas no lo afirman).

`ExecutionPage.test.tsx`:

- `renderPage` (`:73-83`): añade `tableNavigation` (por defecto `undefined`).
- Caso nuevo: con `generation` y `tableNavigation` (`previous`/`next` con
  `documentName`/`createdAt`, `onNavigate` spy), la región `navigation` con nombre
  «Navegación entre generaciones» aparece debajo del carril (`Etapas del pipeline`) y los
  botones tienen los nombres de §5.3; clic en cada uno llama `onNavigate` con el id del vecino.
- Caso nuevo: con `tableNavigation` sin vecinos, ambos botones presentes y deshabilitados.
- Caso nuevo: sin `tableNavigation`, no existe la región `navigation` con ese nombre aunque la
  generación esté cargada.
- Añadir la ausencia de la región en esqueleto (`:93-110`), error inicial (`:121-141`) y «no
  disponible» (`:143-159`).

`routes.test.tsx`:

- Mocks (`:40-49,51-71`): el stub de `GenerationsPage` llama
  `onOpenExecution('gen-2', contextoFixture)`; el mock de `@/features/generation` expone lo que
  importen las rutas (`tableNeighbors`, `saveTableReturn`, `clearTableReturn`,
  `asGenerationTableContext`, `GenerationNavigation`/`ExecutionPage` según corresponda) y el
  stub de `ExecutionPage` pinta un botón que llama `tableNavigation.onNavigate('gen-vecino')`
  cuando recibe `tableNavigation`.
- `GenerationsRoute` (`:258-271`): al abrir, navega a `/generations/gen-2` con
  `state.generationTable` igual al contexto y llama `saveTableReturn` con `('gen-2')`; añadir
  al `LocationProbe` (o a un probe local) la lectura de `useLocation().state` si hace falta
  para afirmar el estado.
- `ExecutionRoute` (`:288-317`): con `initialEntries` llevando `state.generationTable`, la
  página stub recibe `tableNavigation` y pulsar «siguiente» navega a
  `/generations/gen-vecino` conservando el `state`; además se llama `saveTableReturn` con el
  id actual; sin `state`, no hay `tableNavigation` y se llama `clearTableReturn`; «volver al
  historial» sigue yendo a `/generations`.
- Espiar `window.scrollTo`/`Element.prototype.scrollIntoView` si el test los dispara.

Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts:22-27`. Las piezas
nuevas (componente y los dos utils) quedan cubiertas por sus tests. `perf:check` debe seguir
verde: no hay librerías nuevas (los iconos ya están en el paquete).

### 7.2 Checklist manual (navegador)

Backend local (real o `PIPELINE_STAGES=stub`) y `npm run dev` en `frontend/`, con 12
generaciones en el Historial y 5 filas por página (valor por defecto).

1. En el Historial (página 1), pulsar «Ver pipeline» de la 7 (página 2): en el pipeline,
   debajo del carril, aparecen «Anterior» (izquierda, flecha atrás) y «Siguiente» (derecha,
   flecha adelante), en la misma fila y a los extremos. «Anterior» abre la 6; «Siguiente»
   recorre 8, 9, 10 y 11 (página 3). En la 1 «Anterior» está deshabilitado; en la 12,
   «Siguiente».
2. Pulsar «Volver al historial de generaciones» estando en la 11: el Historial abre en la
   página 3, con la fila 11 resaltada ~2 s (fondo azul suave en toda la fila) y visible (scroll
   centrado). Búsqueda, Estado y «Filas por página» siguen como estaban.
3. Con búsqueda y/o Estado aplicados (p. ej. buscar «informe» y Estado «Completadas»): los
   botones recorren solo esas filas; al volver, el buscador y el select conservan los valores y
   la página es la de la fila actual.
4. Pulsar el Atrás del navegador desde un pipeline: misma restauración y resalte que con
   «Volver». F5 en el pipeline: los botones siguen y «Volver» restaura. F5 en el Historial ya
   restaurado: vuelve al estado por defecto (la vuelta se consumió).
5. Abrir un pipeline desde «Nueva generación → Generaciones recientes» o pegar la URL en una
   pestaña nueva: no aparecen los botones; «Volver» va al Historial por defecto.
6. Filtro que deja una sola fila: ambos botones deshabilitados. Si la generación ya no está en
   el resultado al volver (borrada o cambió de estado con filtro activo): sin resalte y en la
   página de respaldo.
7. Tras volver, cambiar de página, filtro o tamaño de página quita el resalte de inmediato; si
   no se toca nada, desaparece solo a los ~2 s. Con «reducir movimiento» activado en el
   sistema, el fondo se mantiene fijo ~2 s sin animación.
8. Resultados, Documentos y las demás tablas se ven y funcionan igual que antes (sin resaltes
   ni cambios de DOM); consola sin errores.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issue-d-33` (este `.md`).
2. Crear la rama `issue_d-33` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-33_navegacion_entre_generaciones_pipeline.md` e impleméntalo según
su tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-8. Al terminar
actualiza el issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los
comandos y del checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones funcionales abiertas: D-1..D-5 están fijadas por el responsable en chat
(2026-12-30). D-6..D-8 son propuestas de redacción (etiquetas exactas, resalte y mecánica de
estado) que se confirman o ajustan al revisar este `.md`; ninguna cambia la conducta pedida.
Si el responsable quiere retoques de estilo del resalte (tono, duración exacta), se ajustan en
D-7 sin tocar el resto.

## 9. Riesgos

- **Foto desactualizada:** la secuencia es la de la tabla al abrir; una generación creada o
  borrada mientras se está en el pipeline no cambia los botones hasta volver y reabrir. Al
  volver, la página se recalcula con los datos vivos y el resalte solo se aplica si la fila
  sigue en el resultado; si no, queda la página de respaldo.
- **Vuelta pendiente huérfana:** si se abre un pipeline desde el Historial, se abandona por otra
  ruta (p. ej. «Ver resultados») y se entra al Historial desde el menú, la vuelta se consume
  igualmente y se restaura la vista del Historial con el resalte de una fila que ya no es la
  última vista como pipeline. Mitigación: al montar un pipeline sin contexto se borra lo
  pendiente; el caso residual es inocuo (solo vista).
- **StrictMode y doble montaje:** la vuelta debe leerse sin borrar en los inicializadores de
  estado y borrarse en el efecto de montaje (idempotente); si se borra al leer, el doble montaje
  de desarrollo se queda sin restauración.
- **Timers y scroll en tests:** `scrollIntoView` no existe en jsdom (mockear
  `Element.prototype.scrollIntoView`) y los 2 s del resalte se prueban con
  `vi.useFakeTimers()`; limpiar timer al desmontar para no dejar efectos colgando.
- **`DataTable` compartida:** `rowSx` y `data-row-id` son opcionales; el `sx` de fila debe
  convivir con `hover` y `selected` y no alterar el DOM ni los estilos de Resultados y
  Documentos (sus tests y los de `DataTable` deben seguir verdes sin cambios de expectativas
  salvo el caso nuevo).
- **Tamaño de `location.state`:** la foto lleva hasta 100 filas ligeras (id, documento, fecha;
  unos pocos KB), nunca objetos `Generation` con etapas (cientos de KB en `history.state`).
  `createdAt` es `string | Date` en el tipo: normalizar a ISO al armar la fila.
- **Mocks de ruta:** `routes.test.tsx` y `GenerationsPage.test.tsx` mockean módulos
  completos; al añadir imports del barrel (`tableNeighbors`, `saveTableReturn`,
  `clearTableReturn`, `asGenerationTableContext`) hay que ampliar los mocks o el render falla.
- **Navegación cruzada entre pipelines:** al propagar el `state` en cada «Anterior»/«Siguiente»
  todas las entradas del historial de esa cadena conservan el contexto; volver con el Atrás
  del navegador entre dos pipelines sigue mostrando los botones (con el mismo contexto) y
  refresca la vuelta al id que se muestra. No se guarda memoria de los ids visitados.
- **Cobertura:** piezas nuevas (componente y dos utils) con sus tests; no bajar los umbrales
  globales 95/90/95/95.

## 10. Criterios de cierre

- [x] Fila debajo del carril con «Anterior» a la izquierda y «Siguiente» a la derecha,
      separados a los extremos, visible con la generación cargada cuando hay tabla de origen y
      ausente en esqueleto, error inicial, «Generación no disponible» y pipelines abiertos sin
      tabla.
- [x] Secuencia = resultado filtrado/ordenado de la tabla (búsqueda + Estado), todas las
      páginas, tope 100; «Anterior» = fila de arriba, «Siguiente» = fila de abajo; bordes
      deshabilitados y cruce de página automático (§5.2).
- [x] Los botones navegan con `executionDetailPath` (push) propagando el `state`; el botón
      Atrás del navegador recorre los pipelines visitados.
- [x] «Volver», Atrás del navegador y F5 restauran búsqueda, Estado, tamaño de página y la
      página de la generación actual; la fila se resalta ~2 s y se ve (scroll); la vuelta se
      consume y borra en el primer montaje del Historial; sin tabla no hay restauración ni
      botones.
- [x] `DataTable` con `rowSx` opcional y `data-row-id`; las demás tablas sin cambios.
- [x] Tests de §7.1 nuevos y adaptados; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); «No se toca» intacto (backend,
      contrato, carril, modal de etapa, Resultados, Recientes y columnas/acciones del
      Historial).
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `555bcc3` (2026-12-30) |
|---|---|
| Ruta y vista de seguimiento | `frontend/src/app/paths.ts:4-12,26-28` · `frontend/src/app/ExecutionRoute.tsx:1-19` · `frontend/src/features/generation/pages/ExecutionPage.tsx:38-45,269-346,349-374,380-516` |
| Carril y detalle de etapa | `frontend/src/features/generation/components/StageRail.tsx:17-23,73-75,236-275` · `frontend/src/features/generation/utils/stageVisibility.ts:1-6` · `ExecutionPage.tsx:404-408,410-445,471-479` |
| Historial: estado, filtros y paginación | `frontend/src/features/generation/pages/GenerationsPage.tsx:82-96,164-168,240-243,250` · `frontend/src/features/generation/utils/generationListQuery.ts:12-43` · `frontend/src/features/generation/components/GenerationListCard.tsx:29-71,316-331,413-461` |
| Abrir el pipeline desde el Historial | `frontend/src/features/generation/components/GenerationListCard.tsx:316-331` · `frontend/src/features/generation/pages/GenerationsPage.tsx:250` · `frontend/src/app/GenerationsRoute.tsx:6-10` |
| Datos y fechas de la fila | `frontend/src/features/generation/types.ts:52-58,69-83` · `frontend/src/shared/utils/formatDateTime.ts:1-10` · `GenerationListCard.tsx:138-139` |
| Lista cacheada al volver | `frontend/src/features/generation/hooks/useGenerationList.ts:10-24` |
| `DataTable` y animación con reduced-motion | `frontend/src/shared/components/DataTable.tsx:75-96,260-282` · `frontend/src/shared/components/RefreshButton.tsx:2,13,25` |
| Tests que cambian | `frontend/src/app/routes.test.tsx:40-49,51-71,258-271,288-317` · `frontend/src/features/generation/pages/GenerationsPage.test.tsx:102-122` · `frontend/src/features/generation/pages/ExecutionPage.test.tsx:73-83,93-110,121-159` · `frontend/src/features/generation/components/GenerationListCard.test.tsx:29-55` · `frontend/src/shared/components/DataTable.test.tsx:94-104` · `frontend/vitest.config.ts:22-27` |
| Antecedentes | `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` (filtros/orden se reinician al volver a entrar), `frontend/docs/issues/issue_d-25_pipeline_estado_redundante.md` (carril y modal actuales), `frontend/docs/issues/issue_d-29_aviso_tope_tablas.md` (tope de 100) |

## 12. Pendientes para la serie (d-34+; NO en este issue)

- Navegación entre etapas de un mismo pipeline (saltar de P1 a P2… desde el carril o el
  detalle): no entra aquí.
- Atajos de teclado para «Anterior»/«Siguiente» (p. ej. flechas): d-28 cubre los atajos de
  vista y tablas; si se quieren para esta fila, va en otro issue.
- Recordar filtros/página del Historial en visitas nuevas o en la URL (hoy se reinician y este
  issue solo cambia la vuelta desde un pipeline); tampoco se toca Resultados, cuya vuelta sigue
  reiniciando (d-23).
- Superar el tope de 100 generaciones cargadas o navegar fuera de la tabla: fuera de este
  issue.
- d-28 (🔲 en `main`, en implementación en la PR #199) no se toca: ramas separadas.
- El siguiente número libre es d-34.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2027-01-02): prueba local del responsable (2026-12-30, con el ajuste de §13.5) y revisión de cierre del agente en sesión; implementación mergeada en `main` con la PR #222 (`6342cb7`, 2026-12-31). Ver §13.6.

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2. Precisiones de la implementación, para confirmar en la revisión:

- **`GenerationsRoute` importa del archivo, no del barrel** (§6, fila 10): `saveTableReturn` se importa de
  `utils/generationTableReturn`, igual que ya hacía con la página, para no arrastrar `ExecutionPage` al chunk del
  Historial. `ExecutionRoute` sí usa el barrel.
- **La animación del resalte no declara `to`**: termina en el fondo que la fila tenga en ese momento
  (transparente, `hover` o marcada), así no pisa esos estilos.
- **Los 2 s empiezan cuando la tabla ya tiene datos**: si la lista no está en caché (F5 en el pipeline), el
  resalte no se gasta durante el esqueleto.
- **Validación más estricta que «numérico»**: solo se aceptan los tamaños de página y Estados que ofrece la
  tabla; una foto con otros valores se descarta.
- **`Box` nuevo alrededor de la `DataTable` del Historial**: lleva el `ref` con el que se busca la fila para el
  scroll.

### 13.2 Evidencia de pruebas

Con Node 24.24.0 portátil: con la 22.12 instalada en el equipo `jsdom` no arranca. Por falta de RAM, las dos
suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 1 worker, `--testTimeout=20000`) unidos con
`--merge-reports`; los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 92 passed (92) · Tests 968 passed (968)
npm run test:coverage   Test Files 92 passed (92) · Tests 968 passed (968)
                        Statements 98.89 % · Branches 96.93 % · Functions 99 % · Lines 99.32 %
npm run perf:check      inicial 224.3 kB gzip (≤ 250) · chunk más pesado 147.4 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×700, con la API simulada por
un servidor local con estado. **No se probó contra un backend real.**
12 generaciones, 5 filas por página.

| # | Resultado |
|---|---|
| 1 | ✔ Botones en la misma fila, a los extremos y bajo el carril; de la 7, «Anterior» abre la 6 y «Siguiente» recorre hasta la 11; en la 1 y en la 12 se bloquea el que toca |
| 2 | ✔ Desde la 11 vuelve a la página 3 con la fila resaltada y visible |
| 3 | ✔ Con «informe» + «Completadas» recorre solo esas filas (de la 2 a la 6, sin la 4 fallida) y conserva búsqueda, Estado y fila |
| 4 | ✔ Atrás recorre los pipelines visitados y restaura; F5 en el pipeline conserva botones y vuelta; F5 en el Historial restaurado abre por defecto |
| 5 | ✔ Desde Recientes y por URL directa no hay botones; «Volver» desde Recientes abre por defecto |
| 6 | ✔ Con una sola fila, ambos deshabilitados; si la generación se borró, página de respaldo sin resalte |
| 7 | ✔ El resalte se va solo a los ~2 s y al cambiar de página (filtro y tamaño, en los tests); con «reducir movimiento», fondo fijo ~2 s |
| 8 | ✔ Resultados sin resaltes; consola sin errores. Documentos no se abrió en navegador (sus tests siguen verdes sin cambios) |

Además, a 390 px de ancho los dos botones siguen en una línea.

### 13.4 Alcance (`git show --stat` del commit de código)

```text
frontend/src/app/ExecutionRoute.tsx                |  33 ++++-
frontend/src/app/GenerationsRoute.tsx              |   8 +-
frontend/src/app/routes.test.tsx                   | 104 +++++++++++++-
.../components/GenerationListCard.test.tsx         |  40 +++++-
.../generation/components/GenerationListCard.tsx   | 130 ++++++++++-------
.../components/GenerationNavigation.test.tsx       |  55 ++++++++
.../generation/components/GenerationNavigation.tsx |  47 +++++++
frontend/src/features/generation/index.ts          |   5 +
.../generation/pages/ExecutionPage.test.tsx        |  58 +++++++-
.../features/generation/pages/ExecutionPage.tsx    |  12 +-
.../generation/pages/GenerationsPage.test.tsx      | 154 ++++++++++++++++++++-
.../features/generation/pages/GenerationsPage.tsx  |  49 +++++--
.../utils/generationTableContext.test.ts           |  96 +++++++++++++
.../generation/utils/generationTableContext.ts     |  98 +++++++++++++
.../generation/utils/generationTableReturn.test.ts |  55 ++++++++
.../generation/utils/generationTableReturn.ts      |  47 +++++++
frontend/src/shared/components/DataTable.test.tsx  |  12 +
frontend/src/shared/components/DataTable.tsx       |  11 +-
18 files changed, 936 insertions(+), 78 deletions(-)
```

### 13.5 Revisión del responsable y ajuste posterior: la vuelta centra la fila sin resalte (D-4, D-7, 2026-12-30)

**Decisión del responsable (chat 2026-12-30, tras probar la rama en local):** quitar el resalte de la
fila al volver del pipeline. Probó duraciones más cortas (1 s, 0.5 s, 0.3 s, 0.4 s) y un desvanecido
con `ease-out`, y prefirió no pintar la fila: un resalte solo en el Historial sería disonante con las
demás tablas, que no lo tienen al volver, y lo sustantivo de la vuelta es recuperar búsqueda, Estado,
tamaño y página. Esta decisión sustituye, para el estado actual de la rama, las menciones al resalte
de la cabecera, §1, §3, §4, §5.4, §5.5, §5.6 (D-4 y D-7), §6, §7.1, §7.2, §8, §9, §10 y
§13.1–§13.4; el resto del diseño (botones «Anterior»/«Siguiente», foto de la tabla, restauración de
la vista y scroll hasta la fila) no cambia.

**Cambio en la rama (commit de revisión, autor `carlos-cas3`):**

- `generationTableContext.ts`: fuera `HIGHLIGHT_MS`. `DataTable` pierde `rowSx` (solo lo usaba el
  resalte) y conserva `data-row-id`, que necesita el scroll; las demás tablas no cambian.
- `generationTableReturn.ts`: `highlightId` → `focusRowId` (ya no se resalta: identifica la fila que
  se centra al volver).
- `GenerationsPage.tsx`: sin temporizador de resalte; con datos, la página es la de la fila de la
  vuelta (`pageOfRow`), que se suelta cuando `GenerationListCard` avisa que ya la centró
  (`onFocusRowHandled`), o al cambiar de página o filtro.
- `GenerationListCard.tsx`: sin `highlightSx`; prop `focusRowId` y efecto de
  `scrollIntoView({ block: "center" })` que avisa con `onFocusRowHandled`; el `Box` con `ref` se
  mantiene.
- Tests: `GenerationListCard.test.tsx` (la fila de la vuelta se centra, avisa y no se pinta ninguna),
  `GenerationsPage.test.tsx` (restaura filtros/tamaño/página y centra; espera a los datos; página de
  respaldo; tras volver mandan los cambios del usuario; sin vuelta abre por defecto; se retiran los
  casos de resalte y de temporizador), `generationTableReturn.test.ts`, `routes.test.tsx` y
  `DataTable.test.tsx` (`data-row-id`, sin `rowSx`).

**Evidencia (2026-12-30, rama de revisión `prueba/pr-222` = PR + `main` actual mergeado):**

```text
npm run lint                 exit 0, sin avisos
npx tsc6 -b --force          exit 0
npx vitest run <8 archivos>  Test Files 8 passed (8) · Tests 158 passed (158)
npm run test:coverage -- --testTimeout=20000
                             Test Files 92 passed (92) · Tests 973 passed (973)
                             Statements 98.89 % (3497/3536) · Branches 96.83 % (2573/2657)
                             Functions 98.9 % (1088/1100) · Lines 99.34 % (3019/3039)
npx vite build               exit 0
npm run perf:check           inicial 224.7 kB gzip (≤ 250) · chunk más pesado 147.8 kB gzip (≤ 200)
                             Dentro del presupuesto.
```

Este bloque sustituye, para el estado actual de la rama, los recuentos de §13.2 (92/968, históricos
de la implementación): ahora son 92/973 con el mismo `lint`, build y presupuesto. La vuelta sin
resalte queda para la prueba del responsable en local con Vite; los tests cubren la restauración, el
centrado y que no se pinta ninguna fila. Sigue sin probarse contra un backend real.

### 13.6 Revisión y cierre (2027-01-02)

El responsable probó d-33 en local sobre la rama `prueba/pr-222` (PR #222 + `main` mergeado), pidió
quitar el resalte de la fila al volver (§13.5) y tras el cambio confirmó en chat el 2026-12-30:
«ya si por mi esta bien». La implementación ya estaba en `main` con la PR #222 (`6342cb7`,
2026-12-31), que cerró la issue #203 de GitHub (CLOSED). La revisión de cierre del agente en sesión
(2027-01-02) cotejó la ficha contra `main`: rigen §13.5 y el resto de §13; el alcance de §13.4 y las
conductas descritas siguen vigentes. Este cierre es documental: cabecera a ✅ y §13; sin cambios de
código. Límites que no bloquean: el checklist manual de §13.3 se hizo con API simulada, no contra
backend real; los pendientes de §12 siguen fuera de este issue.
