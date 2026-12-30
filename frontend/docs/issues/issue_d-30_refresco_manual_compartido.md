# Issue d-30 — Refresco manual compartido: `useManualRefresh` y el botón «Actualizar» en `shared/`

> **Estado:** ✅ cerrado (2026-12-29): revisado y probado por el responsable y mergeado en `main`
> con la PR #213 (`bfdab57`, 2026-12-29); evidencia en §13.2 y §13.3, cierre en §13.5.
> **Rama:** este `.md` (junto con la actualización de d-23) entró en `main` con la PR #209
> (`13f3d7f`, 2026-12-29). La implementación va en la rama `issue_d-30`, creada desde `main` tras
> ese merge y mergeada en `main` con la PR #213 (`bfdab57`, 2026-12-29); la rama de este cierre
> (`docs/cierre-d-13-d-24-a-d-29`) solo actualiza la documentación.
> **Numeración:** d-30. **NO consume** d-23 (🔲 actualizada en esta misma rama de docs: es su
> base compartida y ella la consume), ni d-24..d-29 (ya redactados en `main`). El siguiente
> libre es d-31.
> **Prioridad:** media — evita una segunda copia del refresco manual y desbloquea d-23.
> **Depende de:** nada funcional · **Tipo:** frontend (refactor sin cambio visible: hook y
> componente a `shared/` + migración del Historial de generaciones); sin backend, sin
> contrato, sin dependencias nuevas.
> **Origen (responsable, chat 2026-12-29):** al revisar el botón «Actualizar» del Historial y
> la falta de refresco en Resultados, el responsable decidió homogeneizar ambas vistas: d-23
> deja de lado el sondeo y usa el mismo botón; esta issue separa la pieza compartida para no
> duplicarla (d-23 la consume).
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `4bfa331` el
> 2026-12-29. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones (2026-12-29):** D-1 extraer `useManualRefresh` a `shared/hooks/`; D-2 extraer el
> botón a `shared/components/RefreshButton.tsx` con las mismas etiquetas, DOM y animación;
> D-3 el Historial lo consume sin cambio observable; D-4 d-23 consumirá estas piezas en
> Resultados (no se implementa aquí); D-5 sin dependencias nuevas ni cambios de configuración.

## 1. Qué hay que hacer (resumen ejecutivo)

El botón «Actualizar» del Historial de generaciones y su lógica de refresco viven hoy dentro
de dos archivos de la feature `generation`: el hook privado `useManualRefresh` y la constante
`MIN_REFRESH_MS` en `GenerationsPage.tsx:35-58` (usado en `:114`, pasado a la tarjeta en
`:290`), y el `Button` con icono giratorio y barra en `GenerationListCard.tsx:252-268`
(Las piezas que lo rodean —barra indeterminada y atenuado de la tabla— están en la tarjeta,
`:409-413,433-439`).

d-23 (Resultados) necesita el mismo botón y comportamiento, sin sondeo (decisión del
responsable, 2026-12-29: homogeneizar con el Historial). En vez de copiar el hook y el botón
allí, este issue los extrae a `shared/` y migra el Historial **sin cambio observable**:

- `frontend/src/shared/hooks/useManualRefresh.ts` con `useManualRefresh(isFetching, reload)`
  (y `MIN_REFRESH_MS`), movido tal cual de `GenerationsPage.tsx:35-58`.
- `frontend/src/shared/components/RefreshButton.tsx` con el botón de
  `GenerationListCard.tsx:252-268` (mismo texto «Actualizar» / «Actualizando…», icono
  `RefreshRoundedIcon` girando, `prefers-reduced-motion`, `disabled`, `sx`).
- El Historial importa ambos desde `shared/`; textos, DOM, `aria` y tiempos quedan idénticos.
- Tests nuevos unitarios para el hook y el botón; los 40 tests existentes de
  `GenerationListCard.test.tsx` (18) y `GenerationsPage.test.tsx` (22) deben seguir en verde
  **sin cambiar sus expectativas**.

d-23 consumirá estas piezas en Resultados; aquí no se toca `history/**` (ver §4).

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `4bfa331` el 2026-12-29.

### 2.1 El refresco manual del Historial, hoy dentro de la feature `generation`

- **Hook** (`frontend/src/features/generation/pages/GenerationsPage.tsx:35-58`):
  `MIN_REFRESH_MS = 400` y `useManualRefresh(isFetching, reload)` devuelve
  `{ refresh, isRefreshing }`: al llamar a `refresh()` marca `isRequested`/`isHeld`, arma un
  timeout de `MIN_REFRESH_MS`, limpia el timeout al desmontar (`:44`) y apaga `isRequested`
  solo cuando `!isFetching && !isHeld` (`:46-47`), de modo que una recarga no manual (tras
  cancelar o eliminar) no anima el botón. Se invoca en `:114` y se pasa a la tarjeta como
  `onRefresh={refresh}` en `:290`.
- **Botón** (`frontend/src/features/generation/components/GenerationListCard.tsx:252-268`,
  dentro de `ListHeader` `:217-272`): `Button size="medium" variant="outlined"` con
  `startIcon={<RefreshRoundedIcon sx={{ animation: isRefreshing ? `${spin} 0.8s linear
  infinite` : undefined, "@media (prefers-reduced-motion: reduce)": { animation: "none" } }} />}`,
  `onClick={onRefresh}`, `disabled={isFetching || isRefreshing}`,
  `sx={{ minHeight: 42, px: 2.5 }}` y texto `isRefreshing ? "Actualizando…" : "Actualizar"`.
  El icono se importa en `:14` y los keyframes `spin` están en `:77`.
- **Barra y atenuado** (se quedan en la tarjeta, no son parte del botón): caja de 3 px con
  `LinearProgress` indeterminada (`aria-label="Actualizando generaciones"`, `:409-413`) y
  `DataTable` con `ariaBusy={isLoading || isRefreshing}` y contenedor `opacity: 0.6` /
  `pointerEvents: "none"` mientras `isRefreshing` (`:433-439`).
- **Props de la tarjeta** (`GenerationListCard.tsx:30-72`): `isFetching`, `isRefreshing` y
  `onRefresh` ya existen y los consume `ListHeader`; no cambia su contrato.
- **Tests que lo fijan** (red): `GenerationListCard.test.tsx:64-76` (carga inicial: botón
  deshabilitado y «Actualizar»), `:196-236` (alterna «Actualizando…» deshabilitado + barra y
  «Actualizar» habilitado; clic llama `onRefresh`) y `GenerationsPage.test.tsx:595-619`
  (animación mínima de 400 ms con fake timers). Total: 18 y 22 tests en esos dos archivos.
- **Único consumidor hoy:** solo el Historial usa este hook y este botón. `ExecutionPage`
  importa `RefreshRoundedIcon` (`:22,122,438`) para otros botones («Reintentar»/«Volver a
  intentar»); no es esta pieza y no se toca.

### 2.2 Por qué compartirlo (d-23 lo necesita)

- d-23 (Resultados) reemplazó el sondeo por el mismo refresco manual del Historial (D-2 y D-6
  de d-23, actualizadas el 2026-12-29). Su tabla §6 consumirá `useManualRefresh` y
  `RefreshButton` desde `shared/` en `HistoryPage`/`ExecutionHistoryTableCard`.
- Copiar el hook y el botón en `history/` dejaría dos copias del temporizador de 400 ms, de
  los textos y del icono giratorio, con riesgo de divergir. El repo ya tiene el precedente de
  extraer mecánica repetida a `shared/` sin fusionar vistas (d-19 `useIdSelection`/
  `RowActionButton`, d-20 `DataTable`).
- El componente y el hook son genéricos (no dependen de tipos de `generation`): reciben
  `isFetching`, `isRefreshing`, `onRefresh` y `reload`.

### 2.3 Restricciones del repo que la implementación debe respetar

- **Refactor sin cambio observable:** mismos textos («Actualizar» / «Actualizando…»), mismo
  rol/nombre accesible (el botón no tiene `aria-label`; su nombre es el texto), mismas clases
  MUI (`MuiButton-outlined`, `size="medium"`), `disabled` y `sx`; no añadir `<span>` ni
  `Tooltip` nuevos. Los tests existentes son el contrato.
- **Sin dependencias nuevas** ni cambios en `package.json`/lockfile, `vite.config.ts`,
  `vitest.config.ts` ni `eslint.config.js`.
- **Cobertura:** umbrales globales 95/90/95/95 (`frontend/vitest.config.ts:22-27`); los
  archivos nuevos en `shared/` necesitan tests propios (los tests de las vistas no los
  cubrirían del todo si se mockean).
- **Presupuesto:** 250 kB gzip inicial y 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-34`). `RefreshButton`/`useManualRefresh` solo los
  importan chunks async (generation y, en d-23, history); verificar con `perf:check` que no
  entra en la carga inicial.
- **Imports:** el repo usa el alias `@/shared/...` en features (p. ej.
  `GenerationListCard.tsx:17-24`). `shared/` no tiene barrel; se importa por archivo.

## 3. Objetivos medibles

1. Existe `frontend/src/shared/hooks/useManualRefresh.ts` que exporta `useManualRefresh` y
   `MIN_REFRESH_MS`, con el mismo comportamiento actual (400 ms mínimos, `isRefreshing`
   apagado solo tras `refresh()` y `!isFetching && !isHeld`, timeout limpiado al desmontar).
2. Existe `frontend/src/shared/components/RefreshButton.tsx` que renderiza el mismo botón que
   hoy (`Actualizar` / `Actualizando…`, `disabled={isFetching || isRefreshing}`, icono
   `RefreshRoundedIcon` con giro y `prefers-reduced-motion`, `sx` de 42 px).
3. `GenerationsPage.tsx` y `GenerationListCard.tsx` consumen las piezas de `shared/`; el DOM
   resultante del Historial es idéntico y `GenerationListCard.test.tsx` (18 tests) y
   `GenerationsPage.test.tsx` (22 tests) pasan sin editar expectativas.
4. Tests nuevos de `useManualRefresh` y `RefreshButton` cubren sus ramas; `npm run lint`,
   `npm run build`, `npm run test`, `npm run test:coverage` y `npm run perf:check` en verde.
5. Sin cambios visibles en ninguna otra vista (Resultados, Documentos, Generación, Ajustes);
   sin backend, sin dependencias nuevas y sin tocar archivos fuera de §6.

## 4. Alcance

**Dentro**

- `frontend/src/shared/hooks/useManualRefresh.ts` (nuevo): `MIN_REFRESH_MS` y
  `useManualRefresh`, movidos de `GenerationsPage.tsx:35-58` sin cambios de comportamiento.
- `frontend/src/shared/components/RefreshButton.tsx` (nuevo): el botón de
  `GenerationListCard.tsx:252-268` con su icono y keyframes, mismas etiquetas, `disabled`,
  `sx` y `prefers-reduced-motion`.
- `frontend/src/features/generation/pages/GenerationsPage.tsx`: quitar la constante y el hook
  locales; importar `useManualRefresh` de `shared/`; limpiar imports que queden sin uso
  (`useEffect`/`useRef`, según el caso); la llamada `:114` y el paso `onRefresh={refresh}`
  `:290` no cambian.
- `frontend/src/features/generation/components/GenerationListCard.tsx`: quitar el bloque del
  botón (`:252-268`), el import de `RefreshRoundedIcon` (`:14`) y los keyframes `spin` (`:77`);
  importar y renderizar `RefreshButton` dentro de `ListHeader` con los mismos props. `Button`
  sigue usándose en los estados de vacío/error (`:419,460-462`). La barra (`:409-413`) y el
  atenuado (`:433-439`) se quedan en la tarjeta.
- `frontend/src/shared/hooks/useManualRefresh.test.ts` y
  `frontend/src/shared/components/RefreshButton.test.tsx` (nuevos): casos de §7.1.
- `frontend/src/features/generation/components/GenerationListCard.test.tsx` y
  `frontend/src/features/generation/pages/GenerationsPage.test.tsx`: sin cambios de
  expectativas (solo cabría ajustar imports/mocks si fuese imprescindible; no debería).
- Este `.md`.

**Fuera**

- Resultados (`frontend/src/features/history/**`): lo consume en d-23.
- Documentos, Generación (`GenerationPage`, `ExecutionPage` y sus botones con
  `RefreshRoundedIcon`), Ajustes y la ficha de Trazabilidad.
- Cambios visuales o de comportamiento en el Historial: barra, atenuado, textos, tamaños,
  posición o `aria-busy` no se mueven de donde están ni cambian.
- `shared/hooks/useAsyncData.ts`, `shared/components/{BulkActions,DataTable,RowActionButton,
  StatusChip,BaseCard,CardHeader}.tsx`, `features/history/services/**`.
- Backend, contrato, `package.json`/`package-lock.json`, `vite.config.ts`,
  `vitest.config.ts`, `eslint.config.js` y documentos de otros issues (salvo d-23 en la misma
  rama de docs).

## 5. Diseño

### 5.1 `useManualRefresh` en `shared/hooks/`

- Mover el bloque de `GenerationsPage.tsx:35-58` tal cual a
  `frontend/src/shared/hooks/useManualRefresh.ts`, con los mismos comentarios y condición:
  ```ts
  import { useEffect, useRef, useState } from "react";

  /** Duración mínima de la animación de «Actualizar»: en local la respuesta llega en pocos milisegundos. */
  export const MIN_REFRESH_MS = 400;

  /** Recarga manual: dura lo que la petición y, como mínimo, `MIN_REFRESH_MS` desde el clic. */
  export function useManualRefresh(isFetching: boolean, reload: () => void) {
      // …cuerpo actual, sin cambios: isRequested, isHeld, timer, limpieza al desmontar,
      // if (isRequested && !isFetching && !isHeld) setIsRequested(false),
      // refresh() con setTimeout(MIN_REFRESH_MS) y reload()
      return { refresh, isRefreshing: isRequested };
  }
  ```
- No cambiar la API ni el comportamiento: `refresh` no comprueba `isFetching` (el botón ya se
  deshabilita con `isFetching || isRefreshing`); no añadir dependencias ni efectos nuevos.

### 5.2 `RefreshButton` en `shared/components/`

- Componente nuevo con esta API mínima:
  ```ts
  export interface RefreshButtonProps {
      /** Hay una consulta en curso (incluye la carga inicial o una recarga tras cancelar). */
      isFetching: boolean;
      /** Recarga pedida con «Actualizar»: anima el icono y la etiqueta. */
      isRefreshing: boolean;
      onRefresh: () => void;
  }
  ```
- Render: exactamente el `Button` actual de `GenerationListCard.tsx:252-268`, moviendo a este
  archivo el import `RefreshRoundedIcon` y los keyframes `spin` (`:77`). No añadir `aria-label`
  (el nombre accesible es el texto «Actualizar»/«Actualizando…»), ni `Tooltip`, ni `span`.
  Conservar `sx={{ minHeight: 42, px: 2.5 }}`, `disabled={isFetching || isRefreshing}` y el
  `@media (prefers-reduced-motion: reduce)` del icono.
- El componente no conoce la barra ni el atenuado de la tabla: eso sigue en cada tarjeta.

### 5.3 Consumo desde el Historial (sin cambio observable)

- `GenerationsPage.tsx`: eliminar `MIN_REFRESH_MS` y `useManualRefresh` locales;
  `import { useManualRefresh } from "@/shared/hooks/useManualRefresh";`. Si `useEffect` o
  `useRef` quedan sin uso, quitarlos del import de React (`:1`).
- `GenerationListCard.tsx`: eliminar `import RefreshRoundedIcon` y `const spin = keyframes(...)`;
  importar `{ RefreshButton } from "@/shared/components/RefreshButton";`. En `ListHeader`
  (`:217-272`) sustituir el bloque `:252-268` por
  `<RefreshButton isFetching={isFetching} isRefreshing={isRefreshing} onRefresh={onRefresh} />`
  en el mismo lugar (último hijo de `BulkActions`). `ListHeader` conserva su firma; los tests
  de la tarjeta no cambian.
- La barra (`:409-413`) y el contenedor atenuado (`:433-439`) no se tocan.

### 5.4 Decisiones fijadas

| D | Decisión | Estado |
|---|---|---|
| D-1 | `useManualRefresh` (y `MIN_REFRESH_MS`) pasa a `shared/hooks/useManualRefresh.ts` con el mismo código y comportamiento. | Cerrada (responsable, 2026-12-29, chat) |
| D-2 | El botón «Actualizar» pasa a `shared/components/RefreshButton.tsx` con props `isFetching`, `isRefreshing`, `onRefresh`; mismas etiquetas, DOM, `sx` y animación. | Cerrada (responsable, 2026-12-29, chat) |
| D-3 | El Historial consume ambas piezas sin cambio observable; barra y atenuado permanecen en `GenerationListCard`. | Cerrada (diseño; respalda el pedido de 2026-12-29) |
| D-4 | Resultados consumirá estas piezas en d-23; este issue no toca `history/**`. | Cerrada (diseño; ver d-23 §5.2) |
| D-5 | Sin dependencias nuevas, sin cambios de configuración y sin backend. | Cerrada (diseño) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/shared/hooks/useManualRefresh.ts` | Nuevo: `MIN_REFRESH_MS` y `useManualRefresh` movidos de `GenerationsPage.tsx:35-58` sin cambios de comportamiento |
| 2 | `frontend/src/shared/components/RefreshButton.tsx` | Nuevo: botón «Actualizar» movido de `GenerationListCard.tsx:252-268` con su icono, keyframes `spin`, `prefers-reduced-motion`, `disabled` y `sx` |
| 3 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Quitar la constante y el hook locales; importar `useManualRefresh` de `shared/`; limpiar imports sin uso; resto igual |
| 4 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Quitar el botón inline, `RefreshRoundedIcon` y `spin`; importar `RefreshButton` y renderizarlo en `ListHeader` igual que hoy; barra y atenuado sin cambios |
| 5 | `frontend/src/shared/hooks/useManualRefresh.test.ts` | Nuevo: casos de §7.1 (mínimo de 400 ms, fin de petición, recargas no manuales, desmontaje, doble clic) |
| 6 | `frontend/src/shared/components/RefreshButton.test.tsx` | Nuevo: etiquetas, `disabled` con `isFetching`/`isRefreshing`, clic llama `onRefresh` |
| 7 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` | Sin cambios de expectativas (red congelada: 18 tests); solo imports/mocks si fuese imprescindible |
| 8 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | Sin cambios de expectativas (red congelada: 22 tests); solo imports/mocks si fuese imprescindible |
| 9 | `frontend/docs/issues/issue_d-30_refresco_manual_compartido.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- `frontend/src/features/history/**`, `features/documents/**`, `features/traceability/**`.
- `frontend/src/features/generation/pages/GenerationPage.tsx`,
  `pages/ExecutionPage.tsx` (sus usos de `RefreshRoundedIcon` son otros botones) y
  `hooks/useGenerationList.ts`, `services/**`, `utils/**`.
- `frontend/src/shared/hooks/useAsyncData.ts`, `shared/components/{BulkActions,DataTable,
  RowActionButton,StatusChip,BaseCard,CardHeader}.tsx`.
- Backend, contrato; `package.json`/`package-lock.json`, `vite.config.ts`,
  `vitest.config.ts`, `eslint.config.js`.
- Documentos de otros issues (`frontend/docs/issues/*.md`), salvo d-23 en la misma rama de
  docs.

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

Casos que deben cubrir los tests nuevos (nombres orientativos):

- `useManualRefresh.test.ts` (con `renderHook`, `act` y `vi.useFakeTimers()`):
  - estado inicial `isRefreshing: false`; `refresh()` llama a `reload` una vez y deja
    `isRefreshing: true` de inmediato;
  - con `isFetching` en `true` sigue `true`; al pasar a `false` antes de 400 ms sigue `true`
    hasta que vence el temporizador, y a los 400 ms pasa a `false`;
  - si la petición dura más de 400 ms, sigue `true` hasta que `isFetching` pasa a `false` y
    recién entonces se apaga;
  - una recarga no manual (cambia `isFetching` sin llamar a `refresh()`) no enciende
    `isRefreshing`;
  - un segundo `refresh()` reinicia el mínimo (limpia el timeout anterior);
  - al desmontar se limpia el timeout (sin actualizaciones de estado posteriores).
- `RefreshButton.test.tsx`:
  - en reposo renderiza «Actualizar», habilitado, con icono y clases de `Button` outlined
    medium; un clic llama a `onRefresh` una vez;
  - con `isRefreshing` muestra «Actualizando…» y queda deshabilitado;
  - con `isFetching` (sin refresco manual) sigue diciendo «Actualizar» y queda deshabilitado;
  - con ambos en `false` queda habilitado.
- Red congelada: `GenerationListCard.test.tsx` (18 tests) y `GenerationsPage.test.tsx`
  (22 tests) pasan sin editar sus expectativas; en particular
  `GenerationListCard.test.tsx:196-236` y `GenerationsPage.test.tsx:595-619`.
- Cobertura: no bajar los umbrales de `frontend/vitest.config.ts:10-29`; los archivos nuevos
  quedan cubiertos por sus tests.

### 7.2 Checklist manual (navegador)

SPA con `npm run dev`:

1. En «Historial de generaciones», pulsar «Actualizar»: el icono gira, el texto pasa a
   «Actualizando…», el botón queda deshabilitado, aparece la barra y la tabla se atenúa;
   pasados los 400 ms (y la respuesta) vuelve a «Actualizar» y la barra desaparece. Filas,
   filtros, página y selección se conservan.
2. Con la pestaña Red en «Slow 4G», la animación dura lo que tarda la petición; un segundo clic
   durante la animación no lanza otra petición.
3. Emular `prefers-reduced-motion: reduce`: el icono no gira, pero el texto sigue cambiando y
   el botón se deshabilita.
4. Teclado: Tab hasta «Actualizar» y Enter/Espacio lo activan; el foco queda en el botón.
5. Resultados, Documentos y Ajustes se ven y comportan igual que antes (este issue no añade
   botón en ninguna); 390 px sin cambios de layout.
6. Sin avisos nuevos en consola; los comandos de §7.1 en verde y el tamaño de la carga
   inicial igual (anotarlo).

### 7.3 Orden de trabajo, commits y handoff

1. La PR de docs (`docs/d-23-d-30-refresco-compartido`) mergea este `.md` y la actualización
   de d-23 a `main`.
2. El implementador crea `issue_d-30` **desde `main`** (ya con la documentación), implementa
   este issue, actualiza este `.md` en sitio (cabecera 🟡, §10, §13 con el output real) y
   empuja la rama para revisión.
3. Un solo PR de implementación (`issue_d-30` → `main`). Cuando d-30 esté mergeado, d-23
   puede implementarse sobre `issue_f12-03` con `main` mergeado (ver d-23 §7.3).
4. El responsable revisa visualmente y cierra (✅); nadie cierra su propio issue.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-30_refresco_manual_compartido.md` e impleméntalo según su
tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-5. Mantén idénticos
textos, DOM, `aria` y tiempos del botón del Historial (los tests existentes no cambian de
expectativas); al terminar actualiza el issue en sitio (cabecera a 🟡, checklist §10, §13 con
el output real de los comandos) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1..D-5 están fijadas en §5.4.

## 9. Riesgos

- **Cambio observable sin querer:** cualquier diferencia de DOM (un `span` o `Tooltip` de
  más), de texto o de `disabled` rompe los tests de `GenerationListCard`/`GenerationsPage`.
  Copiar el markup tal cual y corregir el componente, no la expectativa.
- **Divergencia del hook:** al mover `useManualRefresh`, conservar la condición
  `isRequested && !isFetching && !isHeld` y la limpieza del timeout; no "mejorar" la API ni
  añadir comprobaciones de `isFetching` dentro de `refresh` (el `disabled` del botón ya evita
  el doble clic).
- **Imports sin uso tras mover código:** `useEffect`/`useRef` en `GenerationsPage`, `keyframes`
  y `RefreshRoundedIcon` en `GenerationListCard`; `npm run lint` debe quedar limpio.
- **Cobertura:** los archivos nuevos en `shared/` bajan el global si no traen tests propios;
  cubrir las ramas de §7.1.
- **Presupuesto:** verificar que las piezas nuevas no entran en el bundle inicial (solo las
  importan chunks async); `perf:check` debe quedar igual.
- **Acoplamiento futuro:** `RefreshButton` y `useManualRefresh` no deben importar tipos ni
  utilidades de `features/generation`; su contrato son los props.
- **Barra/atenuado duplicados:** d-23 replicará la barra y el atenuado en su tarjeta; si se
  quiere compartir eso también, sería otra pieza y otro issue (aquí no).

## 10. Criterios de cierre

- [x] `frontend/src/shared/hooks/useManualRefresh.ts` exporta `useManualRefresh` y
      `MIN_REFRESH_MS` con el mismo comportamiento actual (400 ms, fin de petición, recargas
      no manuales sin animación, limpieza al desmontar).
- [x] `frontend/src/shared/components/RefreshButton.tsx` renderiza el botón idéntico al actual
      («Actualizar» / «Actualizando…», icono girando, `prefers-reduced-motion`,
      `disabled={isFetching || isRefreshing}`, `sx` de 42 px).
- [x] `GenerationsPage.tsx` y `GenerationListCard.tsx` consumen `shared/`; el DOM del Historial
      es idéntico y los 40 tests existentes (18 + 22) pasan sin cambiar expectativas.
- [x] Tests nuevos de hook y botón en verde; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13
      (`test` y `test:coverage` con Node 24 y `--maxWorkers=6`, ver §13.2).
- [x] Solo archivos de §6 (`git show --stat` acotado); sin backend, sin dependencias nuevas,
      sin cambios de configuración.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); rama
      `issue_d-30` empujada desde `main`; el responsable revisa y cierra ✅
      (revisada y cerrada el 2026-12-29, ver §13.5).

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `4bfa331` (2026-12-29) |
|---|---|
| Hook actual y su uso | `frontend/src/features/generation/pages/GenerationsPage.tsx:35-58,114,290` |
| Botón actual y sus props | `frontend/src/features/generation/components/GenerationListCard.tsx:14,30-72,77,217-272,252-268` |
| Barra y atenuado (se quedan en la tarjeta) | `frontend/src/features/generation/components/GenerationListCard.tsx:391-413,432-439` |
| Tests que lo fijan | `frontend/src/features/generation/components/GenerationListCard.test.tsx:64-76,196-236` · `frontend/src/features/generation/pages/GenerationsPage.test.tsx:595-619` |
| Patrón de piezas compartidas | `frontend/src/shared/components/BulkActions.tsx:9-26,69-126` · `shared/components/RowActionButton.tsx:7-38` · `shared/hooks/useAsyncData.ts:139,183-192` · `shared/components/BulkActions.test.tsx:18-34` |
| Consumidor futuro (d-23) | `frontend/docs/issues/issue_d-23_resultados_generacion_en_curso.md` §5.2, §6 y §7 |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` |

## 12. Pendientes para la serie (d-31+; NO en este issue)

- d-23 consume `useManualRefresh` y `RefreshButton` en Resultados (D-2/D-6 de d-23).
- Documentos no tiene «Actualizar»; si se decide añadirlo, reutiliza estas piezas (no
  previsto).
- Compartir la barra indeterminada y el atenuado de la tabla entre vistas (hoy viven en cada
  tarjeta): solo si d-23 o una vista futura lo justifican.

El siguiente número libre tras esta tanda (d-23 actualizada y d-30) es d-31.

## 13. Estado de implementación

✅ Cerrado (2026-12-29). Implementado en la rama `issue_d-30`, creada desde `origin/main` `13f3d7f`
(con la PR #209 ya mergeada); revisado y probado por el responsable y mergeado en `main` con la
PR #213 (`bfdab57`, 2026-12-29).

### 13.1 Contraste de §2 con el árbol vivo

- `frontend/src` no cambió entre `4bfa331` y `13f3d7f`: §2 coincide, también en las líneas.
- Los 18 y 22 tests de §2.1 son bloques `it`/`it.each`; vitest ejecuta 20 y 24 casos porque cada
  archivo tiene un `it.each`. Ninguno de los dos archivos se editó.
- El hook y el botón se movieron literalmente; solo se añadió `export`, la interfaz
  `RefreshButtonProps` y un comentario.

### 13.2 Output real de los comandos

**Entorno.** El Node de la máquina (22.12.0) no arranca vitest: `jsdom 31.3.0` pide `^22.22.2 ||
^24.15.0 || >=26` y los 87 archivos fallan al cargar, también en `main`. Se usó un Node 24.24.0
portable, fuera del repo (la CI usa Node 24). No se tocó la instalación ni la configuración.

```text
npm run lint            → sin avisos, exit 0
npm run build           → exit 0
npm run test -- --maxWorkers=6
  Test Files  89 passed (89)
       Tests  889 passed (889)
npm run test:coverage -- --maxWorkers=6
       Tests  889 passed (889)
  Statements   : 98.84% ( 3438/3478 )
  Branches     : 96.78% ( 2436/2517 )
  Functions    : 98.95% ( 1045/1056 )
  Lines        : 99.3% ( 2982/3003 )
npm run perf:check      → Dentro del presupuesto, exit 0
  TOTAL inicial: 6 archivos JS, 716.5 kB crudo / 224.2 kB gzip / 190.8 kB brotli
```

- `useManualRefresh.test.ts`: 6 tests; `RefreshButton.test.tsx`: 3. Ambos archivos nuevos, al 100 %
  de líneas, ramas y funciones.
- Carga inicial igual que en `main` (224.2 kB gzip); las piezas nuevas van en `GenerationsRoute`.
- **`npm run test:coverage` sin `--maxWorkers` falla en esta máquina, con y sin este cambio**, por
  timeouts de 5 s con la CPU saturada: 3 tests en la rama y 6 en `main`. `GenerationsPage.test.tsx`
  a solas tarda lo mismo en ambas (16.1 s y 15.9 s sumando sus tests).

### 13.3 Checklist manual (§7.2)

Se hizo automatizado: Chrome headless sobre los builds de `main` y de la rama, con una API
simulada de 12 generaciones. Falta la revisión visual del responsable.

| # | Resultado |
|---|---|
| 1 | ✅ El icono gira, «Actualizando…», deshabilitado, barra y `aria-busy`; vuelve a «Actualizar» a los 437 ms (430 en `main`). Se conservan filas y selección; filtros y página no se probaron aquí |
| 2 | ✅ Con respuesta de 1500 ms (en vez de «Slow 4G») dura 1576 ms; el segundo clic no lanza otra petición |
| 3 | ✅ Con `prefers-reduced-motion: reduce` el icono no gira; el texto cambia y el botón se deshabilita |
| 4 | ⚠️ Enter y Espacio lo activan, pero **el foco no queda en el botón**: se pierde al deshabilitarse. Pasa igual en `main`; no se corrige aquí porque D-2/D-3 exigen comportamiento idéntico |
| 5 | ✅ Resultados, Documentos, Ajustes y Generación: DOM idéntico al de `main`, sin botón nuevo; 390 px sin desbordamiento |
| 6 | ✅ Sin avisos ni errores en consola |

El HTML de `<main>` en el Historial es idéntico al de `main` (salvo ids autogenerados de React) en
reposo, durante el refresco, después de él y a 390 px.

### 13.4 Cierre

```text
e5a9da1 refactor(frontend): d-30, comparte useManualRefresh y el botón «Actualizar» en shared/ (#97)

 .../generation/components/GenerationListCard.tsx   | 23 +-----
 .../features/generation/pages/GenerationsPage.tsx  | 28 +------
 .../src/shared/components/RefreshButton.test.tsx   | 44 ++++++++++
 frontend/src/shared/components/RefreshButton.tsx   | 36 ++++++++
 frontend/src/shared/hooks/useManualRefresh.test.ts | 96 ++++++++++++++++++++++
 frontend/src/shared/hooks/useManualRefresh.ts      | 26 ++++++
 6 files changed, 206 insertions(+), 47 deletions(-)
```

El commit de documentación toca solo este `.md`. Para decidir en la revisión: si se quiere conservar
el foco tras «Actualizar» (fila 4), conviene un issue propio, porque d-23 heredará el mismo botón.

### 13.5 Revisión y cierre (2026-12-29)

El responsable confirmó en chat (2026-12-29) que revisó y probó d-30 en local y pasa; la
implementación ya estaba en `main` con la PR #213 (`bfdab57`, 2026-12-29). Este cierre es documental:
cabecera a ✅ y §13; sin cambios de código. Decisión de la revisión (fila 4 de §13.3): la pérdida de
foco al deshabilitarse «Actualizar» se deja como está, por indicación del responsable; d-23 la hereda
(§13.3 de d-23). Los pendientes de §12 siguen fuera de este issue.
