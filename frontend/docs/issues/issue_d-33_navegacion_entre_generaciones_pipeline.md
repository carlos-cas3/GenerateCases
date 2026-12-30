# Issue d-33 — Vista del pipeline: botones «Anterior» y «Siguiente» para recorrer generaciones

> **Estado:** 🔲 redactado (2026-12-30; pendiente de implementar).
> **Rama:** este `.md` vive en la rama de docs `docs/issue-d-33` (base `origin/main` `555bcc3`,
> 2026-12-30), empujada al remoto con una PR solo de documentación (PR #218) → `main`; se mergea
> antes de implementar. La implementación va en una rama `issue_d-33` nueva creada desde `main`
> tras ese merge (el nombre queda libre al borrarse la rama del PR).
> **Numeración:** d-33. **NO consume** d-28 (🔲 redactado en `main`, en implementación en la
> rama `issue_d-28` con la PR #199 abierta: atajos de teclado, ramas separadas); d-32 quedó en
> `main` con la PR #217 (`555bcc3`, 2026-12-30). Comprobado el 2026-12-30 en todas las ramas
> remotas y locales y en GitHub: no existía d-33.
> **Prioridad:** baja · **Depende de:** nada funcional (independiente de d-28 🔲) ·
> **Tipo:** frontend (navegación entre generaciones en la vista de seguimiento: componente y
> helper nuevos, `ExecutionPage`/`ExecutionRoute` y tests); sin backend, sin contrato, sin
> dependencias nuevas.
> **Relacionado en GitHub:** **#203** (OPEN, label `draft`, «Que se pueda navegar entre 'ver
> pipeline' o algo asi, mejorar navegación»; sin cuerpo ni comentarios, creado 2026-12-29).
> **Interpretación de #203 (2026-12-30):** el responsable precisó en chat que la mejora va en
> la vista del pipeline: dos botones, «Anterior» y «Siguiente», **debajo del carril de etapas**
> y separados a los extremos, para ir navegando entre las generaciones (las vistas que abre
> «Ver pipeline» en el Historial), bloqueados cuando no hay anterior o no hay siguiente. Se
> interpreta «navegar entre 'ver pipeline'» como recorrer los pipelines de distintas
> generaciones, no las etapas P1–P6 de una misma generación (eso queda fuera, §12). Si el
> responsable se refería a otra cosa, se corrige antes de implementar.
> **Nota de uso:** §2 y §11 están verificados sobre `origin/main` `555bcc3` el 2026-12-30.
> Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no coincide, lo anota
> en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del
> frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones:** D-1 fijada por el responsable en chat (2026-12-30): dos botones «Anterior» y
> «Siguiente» debajo de las etapas del pipeline, separados a los extremos, que se bloquean si
> no hay anterior o no hay siguiente. D-2..D-5 son propuestas de redacción (2026-12-30;
> confirmar al revisar el `.md`).

## 1. Qué hay que hacer (resumen ejecutivo)

Hoy la vista de seguimiento (`/generations/:id`, la que abre «Ver pipeline») pinta la cabecera,
la banda de avance y el carril de etapas, y no ofrece ninguna forma de pasar a otra generación:
para ver el pipeline de otra hay que volver al Historial y pulsar «Ver pipeline» en otra fila.
Se añade una fila de navegación **debajo del carril de etapas** con dos botones: «Anterior» (a
la izquierda, con icono de flecha atrás) y «Siguiente» (a la derecha, con flecha adelante),
separados a los extremos (`justify-content: space-between`).

«Anterior» abre la generación **inmediatamente anterior en el tiempo** (más antigua) y
«Siguiente» la **inmediatamente siguiente** (más reciente), tomando como secuencia la lista de
las 100 generaciones más recientes que devuelve `GET /generations?limit=100` (el mismo conjunto
y orden del Historial sin búsqueda ni filtros). Cuando no hay anterior (es la más antigua de la
lista cargada) o no hay siguiente (es la más reciente), el botón correspondiente queda
deshabilitado; si la generación actual no está en la lista (por ejemplo, tiene más de 100
generaciones por delante, o la lista no cargó), ambos quedan deshabilitados. Los botones se
muestran siempre que la generación esté cargada (deshabilitados si toca; no se ocultan) y no
navegan entre etapas del pipeline.

Al pulsar, se navega a `/generations/<id destino>` (push) y la vista destino se abre desde
arriba, como cualquier «Ver pipeline»; la cabecera, las acciones, el carril, el modal de etapa
y el sondeo quedan igual.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `555bcc3` el 2026-12-30.

### 2.1 La vista del pipeline y qué se puede hacer en ella

- La ruta es `ROUTES.executionDetail` = `/generations/:executionId`
  (`frontend/src/app/paths.ts:4-12`), con helper `executionDetailPath`
  (`frontend/src/app/paths.ts:26-28`, hoy solo lo usan las entradas desde las listas).
- `ExecutionRoute` lee `useParams` y monta `ExecutionPage` con `key={executionId}` para que
  otra ejecución sea estado nuevo (diálogo cerrado, aviso «no disponible» limpio) y le pasa
  `onBack` (al Historial) y `onViewResults` (a la ficha de resultados)
  (`frontend/src/app/ExecutionRoute.tsx:5-19`; el `key` en `:12-13`). La feature no conoce el
  router (`:5`): la ruta decide las navegaciones y se las pasa por props.
- `ExecutionPageProps` recibe `executionId`, `onBack` y `onViewResults`
  (`frontend/src/features/generation/pages/ExecutionPage.tsx:38-45`); la página (firma en
  `:380`) pinta: cabecera `ExecutionHeader` (`:452-461`, definida en `:269-346`), bloque
  `ProgressSection` (`:463-469`, definido en `:349-374`) y los diálogos (`:471-500`).
- `ProgressSection` es una columna (`gap: 3`) con la banda de avance y el carril de etapas
  (`ExecutionPage.tsx:362-373`); el carril es `StageRail`
  (`frontend/src/features/generation/components/StageRail.tsx:239-275`), que pinta las etapas
  visibles (P7 se oculta en `frontend/src/features/generation/utils/stageVisibility.ts:1-6`;
  6 columnas de esqueleto en `StageRail.tsx:29`). Cada etapa es un botón que abre
  `StageDetailDialog` (`StageRail.tsx:73-75,264-272`; `openStage` en `ExecutionPage.tsx:404-408`
  y el diálogo en `:471-479`). Debajo del carril no hay nada más.
- No existe ningún control de navegación entre generaciones ni entre etapas: «Anterior» y
  «Siguiente» no aparecen en la feature (`features/generation/**`); las únicas etiquetas
  parecidas son las de paginación de las tablas («Página anterior»/«Página siguiente» en
  `frontend/src/features/generation/components/GenerationListCard.tsx:456-457` y
  `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:200-201`), que
  paginan filas y no tienen relación con esta vista.

### 2.2 Cómo se llega hoy a «Ver pipeline»

- **Historial de generaciones** (`/generations`): la acción de fila «Ver pipeline» (ojo,
  `GenerationListCard.tsx:316-331`: `label` en `:324`, `aria-label` en `:326`, `onClick` en
  `:330`) llama a `onOpen(generation.id)`, que `GenerationsPage` reenvía a `onOpenExecution`
  (`frontend/src/features/generation/pages/GenerationsPage.tsx:84-88,250`); `GenerationsRoute`
  navega a `executionDetailPath(id)` (`frontend/src/app/GenerationsRoute.tsx:6-10`).
- **Nueva generación / Generaciones recientes** (`/`): la tarjeta llama a `onViewDetails`
  («Ver detalles», `frontend/src/features/generation/components/RecentExecutionsCard.tsx:108-115`),
  que `GenerationPage` conecta con `onOpenExecution`
  (`frontend/src/features/generation/pages/GenerationPage.tsx:17-24,104`) y `GenerationRoute`
  lleva a `executionDetailPath(id)` (`frontend/src/app/GenerationRoute.tsx:7-11`).
- Enlaces directos y F5 a `/generations/<id>` funcionan: la ruta es propia y la vista pide la
  generación por id (`useExecutionProgress`, `ExecutionPage.tsx:387`). Esa es la razón de que
  la secuencia no pueda depender de «de dónde vengo»: tiene que salir de datos que la vista
  pueda pedir sola.

### 2.3 De dónde saldría la secuencia y en qué orden

- `useGenerationList` (`frontend/src/features/generation/hooks/useGenerationList.ts:5-24`) pide
  `LIST_LIMIT = 100` (:5-6) con `cacheKey: "generation-list"` (:19) y devuelve
  `{ generations, total, isLoading, isFetching, error, reload }` (:23). Es el hook que ya usa
  el Historial.
- `generationService.listGenerations`
  (`frontend/src/features/generation/services/generationService.ts:184-198`) llama
  `GET /generations?limit=100&offset=0` y mapea cada ítem a `Generation` (con etapas).
  El contrato limita `limit` a 1–100 (`backend/docs/openapi.yaml:60`) y describe el listado
  como «Ordenadas por `created_at` descendente» (`backend/docs/openapi.yaml:417-424`).
- El backend ordena por `created_at` descendente y luego por `id` descendente
  (`backend/ai_service/repositories/supabase_generations.py:122-129`).
- El Historial, sin búsqueda ni filtro, pinta exactamente ese orden: `queryGenerations`
  ordena por `createdAt` descendente cuando no hay texto de búsqueda
  (`frontend/src/features/generation/utils/generationListQuery.ts:12-35`).
- `Generation` trae `documentName` y `createdAt`
  (`frontend/src/features/generation/types.ts:52-58,69-83`); el `aria-label` de la fila del
  Historial combina ambos con `formatDateTime`
  (`GenerationListCard.tsx:138-139,326`; `frontend/src/shared/utils/formatDateTime.ts:1-10`).
- `useAsyncData` guarda la última respuesta por `cacheKey` en memoria de sesión
  (`frontend/src/shared/hooks/useAsyncData.ts:4-6,103`): si se llega desde el Historial,
  `useGenerationList` arranca con la lista cacheada y revalida en segundo plano (no hay
  polling). Si se llega por enlace directo o F5, la pide y mientras tanto `generations` es
  `[]`.

### 2.4 Restricciones del repo que la implementación debe respetar

- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` (umbrales globales
  95/90/95/95 en `frontend/vitest.config.ts:22-27`) y `perf:check` en verde.
- No se toca el backend ni el contrato: la secuencia sale del `GET /generations` existente.
- La feature no conoce el router: la ruta calcula los vecinos y ejecuta la navegación; la
  página solo pinta botones y avisa con un callback.
- No se cambia el carril (`StageRail`), el modal (`StageDetailDialog`) ni el sondeo de la
  generación (`useExecutionProgress`).

## 3. Objetivos medibles

1. Con una generación cargada en `/generations/:id`, debajo del carril de etapas se ve una
   fila con «Anterior» a la izquierda y «Siguiente» a la derecha, separados a los extremos
   (misma fila en todos los anchos, sin apilarse).
2. «Anterior» navega a la generación inmediatamente anterior en el tiempo (más antigua) y
   «Siguiente» a la inmediatamente siguiente (más reciente), dentro de las 100 más recientes
   de `GET /generations?limit=100` (orden `created_at` desc); la URL pasa a
   `/generations/<id destino>` y la vista destino abre desde arriba.
3. En la generación más reciente de la lista, «Siguiente» está deshabilitado y «Anterior»
   habilitado (si hay más de una); en la más antigua de las 100 cargadas, «Anterior» está
   deshabilitado y «Siguiente» habilitado (si hay más de una); con una sola generación, o si
   la actual no está en la lista, ambos quedan deshabilitados.
4. Los botones siguen visibles (deshabilitados) cuando no hay vecino; la fila no se pinta en
   el esqueleto de primera carga, en el error inicial ni en «Generación no disponible».
5. Los textos, `aria-label` y el rol `navigation` exactos de §5.3 están implementados y
   cubiertos por tests; la lista de generaciones se pide una vez por entrada a la ruta (no en
   cada paso).
6. Tests de §7.1 nuevos o adaptados y los comandos de §7.1 en verde con output real en §13.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/components/GenerationNavigation.tsx` (NUEVO).
- `frontend/src/features/generation/utils/generationNeighbors.ts` (NUEVO).
- `frontend/src/features/generation/pages/ExecutionPage.tsx`.
- `frontend/src/app/ExecutionRoute.tsx`.
- `frontend/src/features/generation/index.ts` (exports nuevos).
- Tests: `GenerationNavigation.test.tsx` (NUEVO), `generationNeighbors.test.ts` (NUEVO),
  `ExecutionPage.test.tsx` y `routes.test.tsx`.
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- Navegación entre etapas del mismo pipeline (P1–P6), saltar de una etapa a otra o cambios en
  `StageRail`/`StageDetailDialog`.
- Atajos de teclado para estos botones (d-28 cubre los atajos de vista y tablas; si se quieren
  aquí, va en otro issue).
- `useGenerationList.ts`, `generationService.ts`, `generationDto.ts`, `generationMappers.ts`,
  `types.ts`, `useAsyncData.ts`, `useExecutionProgress.ts`, `paths.ts`, `routes.tsx`,
  `lazyRoutes.tsx`, `LegacyRedirects.tsx`, `AppShell.tsx`, `navigation.tsx`.
- Historial (`GenerationsPage`, `GenerationListCard`, `generationListQuery.ts` y sus tests),
  Resultados (`HistoryPage`, `ExecutionHistoryTableCard`), Nueva generación (`GenerationPage`,
  `RecentExecutionsCard`), `features/history/**`, `features/documents/**`,
  `features/settings/**`, `features/traceability/**`.
- Backend, `backend/docs/openapi.yaml`, contrato, dependencias, configuración de
  Vite/Vitest/ESLint y documentos de otros issues.

## 5. Diseño

### 5.1 Ubicación y forma (D-1)

Dentro de `ProgressSection` (`ExecutionPage.tsx:349-374`), después del `StageRail` y dentro del
mismo `Box` en columna (`gap: 3`), se pinta la fila cuando hay generación cargada:

```tsx
{(generation || isFirstLoad) && (
    <StageRail stages={stages} isLoading={isFirstLoad} onSelectStage={(stageId) => onOpenStage(stageId)} />
)}
{generation && (
    <GenerationNavigation
        previous={previousGeneration}
        next={nextGeneration}
        onNavigate={onNavigateGeneration}
    />
)}
```

No aparece en el esqueleto de primera carga (`isFirstLoad` sin `generation`). El error inicial y
«Generación no disponible» devuelven otro árbol antes de llegar aquí (`ExecutionPage.tsx:410-445`),
así que tampoco la pintan.

`ExecutionPageProps` (`ExecutionPage.tsx:38-45`) suma tres props, y `ProgressSection` las recibe
y reenvía:

```ts
export interface ExecutionPageProps {
    executionId: string;
    /** Generación anterior en el tiempo (más antigua); `undefined` si no hay. */
    previousGeneration?: Generation;
    /** Generación siguiente en el tiempo (más reciente); `undefined` si no hay. */
    nextGeneration?: Generation;
    /** Abre el pipeline de otra generación (la app decide la ruta). */
    onNavigateGeneration: (generationId: string) => void;
    onBack: () => void;
    onViewResults: () => void;
}
```

En las pruebas existentes de la página, `renderPage` (`ExecutionPage.test.tsx:73-83`) pasa
`onNavigateGeneration: vi.fn()` y deja los vecinos sin definir salvo en los casos nuevos.

### 5.2 Secuencia y bordes (D-2, D-3)

La secuencia es la que devuelve `useGenerationList()` (`useGenerationList.ts:10-24`): las 100
generaciones más recientes de `GET /generations?limit=100&offset=0`, en el orden del backend
(`created_at` desc, `id` desc), sin búsqueda ni filtros y sin filtrar por estado (activas,
completadas, fallidas y canceladas participan igual). Es el mismo conjunto y orden que el
Historial muestra por defecto (`generationListQuery.ts:19-35`). Si el backend tiene más de 100
generaciones, las anteriores a esas 100 no son alcanzables con estos botones (el tope es el
mismo de las listas, d-29).

- `previous` = la generación **inmediatamente anterior en el tiempo** = la más antigua = la
  siguiente en la lista (`index + 1`).
- `next` = la generación **inmediatamente siguiente en el tiempo** = la más reciente = la
  anterior en la lista (`index - 1`).
- Si el id actual no está en la lista (más antigua que las 100, lista vacía, cargando o
  fallida), no hay vecinos y ambos botones quedan deshabilitados.

Helper puro en `frontend/src/features/generation/utils/generationNeighbors.ts`:

```ts
import type { Generation } from "../types";

export interface GenerationNeighbors {
    /** La generación inmediatamente anterior en el tiempo (más antigua). */
    previous?: Generation;
    /** La generación inmediatamente siguiente en el tiempo (más reciente). */
    next?: Generation;
}

/**
 * Vecinos de una generación dentro de la lista más reciente (`created_at` desc: la más nueva
 * primero). `previous` es la siguiente en la lista (más antigua) y `next` la anterior (más
 * reciente). Si el id no está en la lista, no hay vecinos.
 */
export function generationNeighbors(
    generations: readonly Generation[],
    id: string,
): GenerationNeighbors {
    const index = generations.findIndex((generation) => generation.id === id);
    if (index < 0) return {};
    return {
        previous: index + 1 < generations.length ? generations[index + 1] : undefined,
        next: index > 0 ? generations[index - 1] : undefined,
    };
}
```

### 5.3 Botones, etiquetas y accesibilidad (D-4)

Componente `GenerationNavigation` (`frontend/src/features/generation/components/GenerationNavigation.tsx`):

```ts
export interface GenerationNavigationProps {
    previous?: Generation;
    next?: Generation;
    onNavigate: (generationId: string) => void;
}
```

| Pieza | Valor exacto |
|---|---|
| Contenedor | `Box` con `component="nav"` y `aria-label="Navegación entre generaciones"`; `display: flex`, `justifyContent: space-between`, `alignItems: center`, `gap: 2` |
| Botón izquierdo | Texto visible «Anterior»; `variant="outlined"`; `startIcon={<ArrowBackRoundedIcon />}`; `disabled={!previous}`; `onClick` llama `onNavigate(previous.id)` |
| Botón derecho | Texto visible «Siguiente»; `variant="outlined"`; `endIcon={<ArrowForwardRoundedIcon />}`; `disabled={!next}`; `onClick` llama `onNavigate(next.id)` |
| `aria-label` con destino | `Generación anterior: <documentName>, <formatDateTime(createdAt)>` para «Anterior» y `Generación siguiente: <documentName>, <formatDateTime(createdAt)>` para «Siguiente» |
| `aria-label` sin destino (deshabilitado) | `Generación anterior` y `Generación siguiente` |
| Tooltips | Ninguno: el motivo del bloqueo es el borde de la lista y el botón deshabilitado ya lo comunica |
| Tamaño y estilo | Botones MUI por defecto (`size="medium"`, color primario); sin `sx` de color; en `xs` la fila sigue en una línea con un botón en cada extremo |

El nombre accesible (`aria-label`) contiene el texto visible («Anterior»/«Siguiente») y añade el
documento y la fecha del destino con el mismo formato que la fila del Historial
(`GenerationListCard.tsx:138-139`). Los dos iconos existen en el paquete actual
(`@mui/icons-material/ArrowBackRounded` y `ArrowForwardRounded`); no se añade ninguna
dependencia.

### 5.4 Clic, ruta y estados (D-5)

`ExecutionRoute` calcula los vecinos y navega:

```tsx
import { useNavigate, useParams } from "react-router-dom";
import { ExecutionPage, generationNeighbors, useGenerationList } from "@/features/generation";
import { executionDetailPath, resultDetailPath, ROUTES } from "./paths";

/** Extrae el identificador de la URL y se lo pasa a la vista de seguimiento (la feature no conoce el router). */
export function ExecutionRoute() {
    const { executionId = "" } = useParams();
    const navigate = useNavigate();
    const { generations } = useGenerationList();
    const { previous, next } = generationNeighbors(generations, executionId);

    return (
        <ExecutionPage
            // Otra ejecución = estado nuevo (diálogo cerrado, aviso «no disponible» limpio).
            key={executionId}
            executionId={executionId}
            previousGeneration={previous}
            nextGeneration={next}
            onNavigateGeneration={(id) => {
                navigate(executionDetailPath(id));
                window.scrollTo({ top: 0 });
            }}
            onBack={() => navigate(ROUTES.generationList)}
            onViewResults={() => navigate(resultDetailPath(executionId))}
        />
    );
}
```

- **Push, no replace:** `navigate(executionDetailPath(id))` empuja una entrada nueva; el botón
  Atrás del navegador vuelve al pipeline anterior (no al Historial). La URL queda en
  `/generations/<id destino>` y se puede recargar o compartir.
- **Remonte:** `ExecutionPage` se remonta por `key={executionId}` (`ExecutionRoute.tsx:12-13`),
  así que se cierran diálogos/avisos, se limpia el estado `goneMessage` y
  `useExecutionProgress` arranca para el id nuevo; el sondeo del anterior se aborta al
  desmontarse (`useExecutionProgress.ts:14-38`). `ExecutionRoute` no lleva `key`: al cambiar
  solo `:executionId` sigue montado y `useGenerationList` no vuelve a pedir la lista en cada
  paso (una petición por entrada a la ruta; si se viene del Historial, arranca de la caché en
  memoria y revalida una vez).
- **Scroll:** tras navegar se hace `window.scrollTo({ top: 0 })` en el mismo manejador: los
  botones están al final de la vista y la generación destino debe verse desde la cabecera.
  No se añade restauración de scroll global.
- **Lista vacía, cargando o fallida:** `generations` es `[]` o no contiene el id → ambos
  botones deshabilitados; sin alertas ni avisos nuevos (la navegación es auxiliar y la vista
  sigue funcionando). La siguiente entrada a la ruta reintenta la lista.
- **Estados:** con la generación cargada la fila se pinta siempre, aunque los dos botones
  queden deshabilitados.

| Situación | «Anterior» | «Siguiente» | Fila |
|---|---|---|---|
| Primera carga (esqueleto, sin `generation`) | — | — | no se pinta |
| Error inicial o «Generación no disponible» | — | — | no se pinta (otro árbol) |
| Generación en medio de la lista | habilitado | habilitado | sí |
| Generación más reciente de la lista | habilitado (si hay más antigua) | deshabilitado | sí |
| Generación más antigua de las 100 cargadas | deshabilitado | habilitado (si hay más reciente) | sí |
| Única generación, fuera de la lista o lista cargando/fallida | deshabilitado | deshabilitado | sí |

No cambia nada más de la vista: ni el carril, ni el modal de etapa, ni el sondeo, ni las
acciones de cabecera. Todas las generaciones participan sin importar su estado.

### 5.5 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | En la vista del pipeline, debajo del carril de etapas, dos botones «Anterior» (izquierda) y «Siguiente» (derecha) separados a los extremos; se deshabilitan si no hay anterior o no hay siguiente. | Fijada (responsable, chat 2026-12-30) |
| D-2 | La navegación recorre generaciones (las vistas que abre «Ver pipeline»), no etapas: secuencia = las 100 más recientes de `GET /generations?limit=100` (orden `created_at` desc), todas sin filtrar por estado y sin heredar búsqueda, filtros ni orden del Historial; el tope es 100 (las anteriores no son alcanzables). | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-3 | «Anterior» = la generación inmediatamente anterior en el tiempo (más antigua; fila siguiente del Historial) y «Siguiente» = la inmediatamente siguiente (más reciente; fila anterior del Historial); si la actual no está en la lista (o la lista no cargó), ambos quedan deshabilitados. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-4 | Textos y accesibilidad exactos: visible «Anterior»/«Siguiente»; `aria-label` «Generación anterior: <documento>, <fecha>» y «Generación siguiente: <documento>, <fecha>» (sin destino: «Generación anterior» / «Generación siguiente»); `variant="outlined"`, iconos `ArrowBackRoundedIcon` al inicio y `ArrowForwardRoundedIcon` al final, sin tooltip; contenedor `<nav aria-label="Navegación entre generaciones">`. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-5 | Los vecinos se calculan en `ExecutionRoute` con `useGenerationList()` y `generationNeighbors` (una carga de lista por entrada a la ruta) y se pasan a `ExecutionPage`; al pulsar se hace `navigate(executionDetailPath(id))` (push) y `window.scrollTo({ top: 0 })`; la vista destino se remonta por `key={executionId}`; la fila se muestra siempre que haya generación cargada y un fallo de la lista no añade avisos. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/GenerationNavigation.tsx` | **NUEVO**. Componente `GenerationNavigation` con `<nav aria-label="Navegación entre generaciones">` y los botones «Anterior»/«Siguiente» de §5.3; props `previous?`, `next?`, `onNavigate` |
| 2 | `frontend/src/features/generation/utils/generationNeighbors.ts` | **NUEVO**. Helper puro `generationNeighbors(generations, id)` y tipo `GenerationNeighbors` de §5.2 |
| 3 | `frontend/src/features/generation/pages/ExecutionPage.tsx` | `ExecutionPageProps` (`:38-45`) suma `previousGeneration?`, `nextGeneration?` y `onNavigateGeneration`; `ProgressSection` (`:349-374`) los recibe y pinta `GenerationNavigation` debajo del `StageRail` cuando hay `generation` |
| 4 | `frontend/src/app/ExecutionRoute.tsx` | Llama `useGenerationList()` y `generationNeighbors(...)`; pasa vecinos y `onNavigateGeneration` (`navigate(executionDetailPath(id))` + `window.scrollTo({ top: 0 })`); importa `executionDetailPath` de `./paths` |
| 5 | `frontend/src/features/generation/index.ts` | Exporta `useGenerationList`, `generationNeighbors` y el tipo `GenerationNeighbors` (los consume `ExecutionRoute` desde el barrel) |
| 6 | `frontend/src/features/generation/components/GenerationNavigation.test.tsx` | **NUEVO**. Con/sin vecinos, `aria-label` exactos, clic con el id correcto y botones deshabilitados sin reacción |
| 7 | `frontend/src/features/generation/utils/generationNeighbors.test.ts` | **NUEVO**. Lista vacía, id ausente, primera, media, última y única generación |
| 8 | `frontend/src/features/generation/pages/ExecutionPage.test.tsx` | `renderPage` (`:73-83`) pasa las props nuevas; casos de clic y bordes; ausencia de la fila en esqueleto (`:93-110`), error inicial (`:121-141`) y «no disponible» (`:143-159`) |
| 9 | `frontend/src/app/routes.test.tsx` | Amplía el mock de `@/features/generation` (`:51-71`) con `useGenerationList` y `generationNeighbors`; el stub de `ExecutionPage` pinta los dos botones; test de que navegan a `/generations/<vecino>` y espía de `window.scrollTo` |
| 10 | `frontend/docs/issues/issue_d-33_navegacion_entre_generaciones_pipeline.md` | Este issue (cabecera a 🟡 y §13 al implementar) |

**No se toca**

- `frontend/src/features/generation/components/StageRail.tsx`, `StageDetailDialog.tsx`,
  `utils/stageVisibility.ts`, `utils/stageDetail.ts`, `utils/stageRuntimeInfo.ts`,
  `utils/stageProgress.ts` y `utils/stageUi.ts`.
- `frontend/src/features/generation/hooks/useExecutionProgress.ts` y `useGenerationList.ts`
  (solo se consume), `frontend/src/shared/hooks/useAsyncData.ts`,
  `services/generationService.ts`, `generationDto.ts`, `generationMappers.ts` y `types.ts`.
- `frontend/src/app/paths.ts`, `routes.tsx`, `lazyRoutes.tsx`, `LegacyRedirects.tsx`,
  `AppShell.tsx` y `navigation.tsx`.
- Historial (`GenerationsPage.tsx`, `GenerationListCard.tsx`, `generationListQuery.ts` y sus
  tests), Resultados (`HistoryPage.tsx`, `ExecutionHistoryTableCard.tsx` y sus tests), Nueva
  generación (`GenerationPage.tsx`, `RecentExecutionsCard.tsx`), `features/history/**`,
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
  contiene dos botones habilitados; texto visible «Anterior» y «Siguiente»; nombres accesibles
  `Generación anterior: <documentName>, <formatDateTime(createdAt)>` y
  `Generación siguiente: <documentName>, <formatDateTime(createdAt)>` (construir el esperado
  con `formatDateTime`, no a mano).
- Clic en «Anterior» llama `onNavigate` con el id de `previous`; clic en «Siguiente» con el id
  de `next`.
- Sin `previous`: el botón «Generación anterior» está deshabilitado y su nombre accesible es
  `Generación anterior`; «Siguiente» sigue habilitado si hay destino. Sin `next`: el botón
  «Generación siguiente» está deshabilitado. Sin ninguno: ambos deshabilitados y hacer clic
  no llama `onNavigate`.

`generationNeighbors.test.ts` (NUEVO) — lista `[g1, g2, g3]` en orden `created_at` desc
(`g1` la más reciente):

- `generationNeighbors(list, 'g2')` → `previous.id === 'g3'` (más antigua) y `next.id === 'g1'`
  (más reciente).
- `generationNeighbors(list, 'g1')` → `next` es `undefined` y `previous.id === 'g2'`.
- `generationNeighbors(list, 'g3')` → `previous` es `undefined` y `next.id === 'g2'`.
- Lista vacía, id ausente (`'x'`) y lista de una sola generación → `previous` y `next` sin
  definir.

`ExecutionPage.test.tsx`:

- `renderPage` (`:73-83`): añadir `previousGeneration`, `nextGeneration` y
  `onNavigateGeneration` (por defecto `undefined`, `undefined` y `vi.fn()`) y devolver el spy.
- Test nuevo: página con `generation` y ambos vecinos → región
  `navigation` con nombre `Navegación entre generaciones`; clic en el botón cuyo nombre empieza
  por `Generación anterior:` llama `onNavigateGeneration` con el id anterior; clic en
  `Generación siguiente:` llama con el id siguiente.
- Test nuevo: página con `generation` y sin vecinos → ambos botones presentes y
  `toBeDisabled()`; el clic no llama `onNavigateGeneration`.
- En los casos existentes de esqueleto (`:93-110`), error inicial (`:121-141`) y «Generación no
  disponible» (`:143-159`), añadir
  `expect(screen.queryByRole('navigation', { name: 'Navegación entre generaciones' })).not.toBeInTheDocument()`.
- El resto de tests de la página siguen sin cambios: los nombres nuevos no chocan con
  «Cancelar», «Descargar», «Ver resultados», «Volver al historial de generaciones» ni con
  «Ver detalle de la etapa …».

`routes.test.tsx`:

- En el mock de `@/features/generation` (`:51-71`) añadir `useGenerationList` (lista
  controlada por el test) y `generationNeighbors` (real o `vi.fn`); extender el stub de
  `ExecutionPage` para leer `previousGeneration`, `nextGeneration` y `onNavigateGeneration` y
  pintar dos botones que llamen `onNavigateGeneration('gen-ant')` y
  `onNavigateGeneration('gen-sig')`.
- Test nuevo: en `/generations/gen-7`, pulsar cada botón del stub deja la ruta en
  `/generations/gen-ant` y `/generations/gen-sig` (probar con `LocationProbe`, como los casos
  de `:288-317`); espiar `window.scrollTo` para que jsdom no avise
  (`vi.spyOn(window, 'scrollTo').mockImplementation(() => {})`).
- Los tests existentes de `ExecutionRoute` (`:288-317`) siguen en verde con el mock ampliado.

Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts:22-27`; las piezas
nuevas (componente y helper) quedan cubiertas por los tests anteriores. `perf:check` debe pasar:
el chunk de `ExecutionRoute` ya incluye la feature y suma el hook (ya existente) y el helper.

### 7.2 Checklist manual (navegador)

Backend local (real o `PIPELINE_STAGES=stub`) y `npm run dev` en `frontend/`, con al menos tres
generaciones en el Historial (`A` la más antigua, `C` la más reciente).

1. Abrir «Ver pipeline» de `B` (la del medio): debajo del carril aparecen «Anterior» (izquierda,
   flecha atrás) y «Siguiente» (derecha, flecha adelante), en la misma fila y a los extremos.
   Pulsar «Anterior»: se abre `A` (la más antigua), la URL pasa a `/generations/<id de A>` y la
   vista se ve desde la cabecera. Volver con «Siguiente» dos veces: `B` y luego `C`.
2. En `C` (la más reciente): «Siguiente» deshabilitado y «Anterior» habilitado. En `A` (la más
   antigua de la lista cargada): «Anterior» deshabilitado y «Siguiente» habilitado. Con una
   sola generación: ambos deshabilitados y visibles.
3. Tras varios pasos, el botón Atrás del navegador recorre los pipelines visitados y no salta
   al Historial. Un modal de etapa abierto no pervive al navegar. Si la generación destino está
   en curso, su carril sigue sondeando (2 s) y avanzando.
4. F5 en `/generations/<id>`: los botones se calculan al cargar la lista y funcionan. Con
   `GET /generations?limit=100…` bloqueado en DevTools (Network → Block request URL): ambos
   botones deshabilitados, sin avisos nuevos, y el resto de la vista funciona (incluido el
   modal de etapa y las acciones de cabecera).
5. Simular que la generación actual no está en la lista (DevTools → responder al listado sin su
   id): ambos botones deshabilitados.
6. «Ver resultados», «Descargar», «Cancelar» y «Volver al historial» siguen operando sobre la
   generación mostrada; abrir y cerrar el detalle de una etapa funciona; consola sin errores.
7. A 390 px de ancho: la fila sigue en una línea, con un botón en cada extremo y sin solaparse.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issue-d-33` (este `.md`).
2. Crear la rama `issue_d-33` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-33_navegacion_entre_generaciones_pipeline.md` e impleméntalo según
su tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-5. Al terminar
actualiza el issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los
comandos y del checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1 está fijada en §5.5; D-2..D-5 son propuestas de redacción que se
confirman (o se ajustan) al revisar este `.md` antes de implementar. Las dos que más conviene
confirmar al revisar:

- **Sentido de D-3:** aquí «Anterior» = más antigua (el uso temporal de «anterior/siguiente» y
  el de «generación anterior» que ya usa la app para reutilizar RF). Si el responsable prefiere
  el orden de la lista (lado a lado con las filas del Historial: «Anterior» = fila anterior,
  más reciente), se invierte el mapeo del helper y los `aria-label` de §5.3; nada más cambia.
- **Tope de D-2:** la navegación alcanza las 100 más recientes, igual que el Historial. Si se
  quieren alcanzar generaciones más antiguas, haría falta paginar la lista o un endpoint
  aparte: fuera de este issue (§12).

## 9. Riesgos

- **Peso de la petición de lista:** `GET /generations?limit=100` devuelve las generaciones
  completas con etapas (en fixtures, ~6.7 KB cada una → ~670 KB con 100). Se pide una vez por
  entrada a la ruta del pipeline (no en cada paso, porque `useGenerationList` vive en
  `ExecutionRoute`), y si se viene del Historial arranca de la caché en memoria. No se cambia
  el servicio ni el contrato; si más adelante se quiere evitar el pedido, habría que pasar los
  ids por `location.state` desde las listas, con el coste de romper enlaces directos y F5
  (no se hace aquí).
- **Lista obsoleta:** los vecinos salen de la copia cargada al entrar a la ruta; una generación
  creada o borrada después no altera los botones. Si el destino se borró entre medias, la
  navegación cae en la pantalla existente «Generación no disponible» (`ExecutionPage.tsx:410-425`),
  sin botones; es aceptable y no se añade reintento.
- **Tope de 100:** la más antigua de las 100 cargadas queda sin «Anterior» aunque existan
  generaciones más antiguas en el backend; es el mismo tope de las tablas (d-29) y no es un bug.
- **Sentido de «Anterior»/«Siguiente»:** D-3 usa el sentido temporal (anterior = más antigua),
  que va contra el orden visual del Historial (más reciente arriba). Los `aria-label` llevan
  el documento y la fecha del destino, y un test fija el mapeo para que no se invierta por
  accidente; si el responsable lo prefiere al revés, es un cambio de una línea en el helper y
  en los labels.
- **Mocks de ruta:** `routes.test.tsx` mockea todo `@/features/generation` (`:51-71`); si
  `ExecutionRoute` importa del barrel `useGenerationList` y `generationNeighbors`, el mock debe
  exponerlos o el render falla. Actualizar el mock y el stub de `ExecutionPage` en el mismo
  commit.
- **`window.scrollTo` en jsdom:** no está implementado; el test de ruta que pulse los botones
  debe espiarlo para evitar el aviso por consola.
- **Cobertura:** piezas nuevas (componente y helper) con sus tests; no bajar los umbrales
  globales 95/90/95/95.

## 10. Criterios de cierre

- [ ] Fila debajo del carril de etapas con «Anterior» a la izquierda y «Siguiente» a la derecha,
      separados a los extremos; visible con la generación cargada y ausente en esqueleto, error
      inicial y «Generación no disponible».
- [ ] Secuencia = 100 más recientes (`created_at` desc); «Anterior» = más antigua y «Siguiente»
      = más reciente; bordes y generación fuera de la lista deshabilitados (§5.2, §5.4).
- [ ] `nav` con nombre «Navegación entre generaciones» y `aria-label` exactos de §5.3; los
      botones deshabilitados no navegan.
- [ ] Navegación con `executionDetailPath` (push) y `window.scrollTo({ top: 0 })`;
      `ExecutionPage` se remonta por `key`; una sola carga de lista por entrada a la ruta.
- [ ] Tests de §7.1 nuevos y adaptados; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [ ] Solo archivos de §6 (`git show --stat` acotado); «No se toca» intacto (backend, contrato,
      carril, modal de etapa, Historial, Resultados y Nueva generación).
- [ ] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `555bcc3` (2026-12-30) |
|---|---|
| Ruta y vista de seguimiento | `frontend/src/app/paths.ts:4-12,26-28` · `frontend/src/app/ExecutionRoute.tsx:5-19` · `frontend/src/features/generation/pages/ExecutionPage.tsx:38-45,349-374,380-516` |
| Carril y detalle de etapa | `frontend/src/features/generation/components/StageRail.tsx:17-23,73-75,236-275` · `frontend/src/features/generation/utils/stageVisibility.ts:1-6` · `ExecutionPage.tsx:404-408,471-479` |
| Entradas a «Ver pipeline» | `frontend/src/features/generation/components/GenerationListCard.tsx:138-139,316-331` · `frontend/src/features/generation/pages/GenerationsPage.tsx:84-88,250` · `frontend/src/app/GenerationsRoute.tsx:6-10` · `frontend/src/features/generation/components/RecentExecutionsCard.tsx:108-115` · `frontend/src/app/GenerationRoute.tsx:7-11` |
| Lista y orden | `frontend/src/features/generation/hooks/useGenerationList.ts:5-24` · `frontend/src/features/generation/services/generationService.ts:184-198` · `frontend/src/features/generation/utils/generationListQuery.ts:12-35` · `backend/ai_service/repositories/supabase_generations.py:122-129` · `backend/docs/openapi.yaml:60,417-424` |
| Caché de datos | `frontend/src/shared/hooks/useAsyncData.ts:4-6,54-62,103` |
| Tipos y fecha | `frontend/src/features/generation/types.ts:52-58,69-83` · `frontend/src/shared/utils/formatDateTime.ts:1-10` |
| Sondeo de la generación | `frontend/src/features/generation/hooks/useExecutionProgress.ts:14-38` |
| Tests que cambian | `frontend/src/app/routes.test.tsx:51-71,288-317` · `frontend/src/features/generation/pages/ExecutionPage.test.tsx:73-83,93-110,121-159` · `frontend/vitest.config.ts:22-27` |
| Antecedentes | `frontend/docs/issues/issue_d-01_separacion_vistas.md` (vista y carril), `frontend/docs/issues/issue_d-25_pipeline_estado_redundante.md` (carril y modal actuales), `frontend/docs/issues/issue_d-29_aviso_tope_tablas.md` (tope de 100) |

## 12. Pendientes para la serie (d-34+; NO en este issue)

- Navegación entre etapas de un mismo pipeline (saltar de P1 a P2… desde el carril o el
  detalle): no entra aquí.
- Atajos de teclado para «Anterior»/«Siguiente» (p. ej. flechas): d-28 cubre los atajos de
  vista y tablas; si se quieren para esta fila, va en otro issue.
- Heredar búsqueda, filtros u orden del Historial, o superar el tope de 100 generaciones:
  requeriría contexto de lista o paginación de la API; fuera de este issue.
- d-28 (🔲 en `main`, en implementación en la PR #199) no se toca: ramas separadas.
- El siguiente número libre es d-34.

## 13. Estado de implementación

Vacío hasta que se implemente. Quien implementa anota aquí el contraste de §2 con el árbol
vivo, el output real de los comandos de §7.1, el checklist manual de §7.2 y la evidencia del
`git show --stat`.
