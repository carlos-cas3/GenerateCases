# Issue d-06 — Retirar la vista de Comparación: presentación, ruta y código muerto

> **Estado:** 🟡 implementado (2026-12-14, `issue_d-01`, sin push); pendiente de revisión visual del responsable. Ver §13.
> **Rama:** escrito sobre `issue_d-01` (HEAD `feb0d3f`), junto a d-01…d-05; implementar en
> esta misma rama (el responsable quiere un solo `git pull` para toda la serie). Si se abre
> una rama propia, actualizar este campo. La rama no se asume: confirmar con
> `git branch -r --contains <commit>`.
> **Numeración:** d-06 es el siguiente libre tras d-05. Comprobado el 2026-12-14 en todas
> las ramas remotas (`origin/main`, `origin/issue_d-01`, `origin/diseno-frontend`,
> `origin/issue-innecestext`, `origin/revision_fase11`): solo existen d-01…d-05. d-07, d-08 y
> d-09 son de esta misma tanda. NO consume d-02 (vivo y aparte en `issue-innecestext`).
> **Prioridad:** media · **Depende de:** nada funcional (sobre d-05 aplicado). Ejecutar
> **primero** de la serie: d-06 → d-07 → d-08 → d-09.
> **Tipo:** presentación + retiro de código muerto (sin backend)
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar (refs verificadas sobre
> `issue_d-01` HEAD `feb0d3f` el 2026-12-14, en código y con la app levantada en Vite 5173).
> Quien implementa contrasta §2 y §5 con el árbol vivo antes de tocar; si algo no coincide,
> lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención
> del frontend, 2026-12-10): el estado vive en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

El responsable decidió que la vista de Comparación **ya no se coloca** (cambiaron los casos
de uso; se evaluó que no es necesaria) y que se retira cualquier rastro de su uso, al menos
en la presentación. Se retira de verdad (presentación + código), no se oculta a medias:

- Fuera el ítem «Comparación» del topbar y la ruta `/comparison` (pasa a redirigir a
  `/results` con `replace` para enlaces guardados).
- Fuera el botón «Comparar» de Resultados, la palabra «compáralas» de los subtítulos, el
  texto accesible «Seleccionar para comparar» y la línea de mensaje de la regla de
  comparación que aparece al seleccionar filas.
- Fuera la feature `comparison/**` (17 archivos, 1,059 líneas) y `metrics/**` (15 archivos,
  578 líneas, que solo consume comparison), más `CompareButton.tsx`,
  `history/utils/comparison.ts`, `COMPARE_SELECTION_SIZE`, el provider global y sus exports.
- **Se conserva** la selección múltiple de Resultados: sirve para Eliminar y la descarga
  simulada de esa tabla; no es de comparación.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (HEAD `feb0d3f`) el 2026-12-14.

### 2.1 Dónde está hoy la Comparación

- **Topbar:** ítem `{ key: "comparison", label: "Comparación", href: ROUTES.comparison }`
  con `CompareArrowsRoundedIcon` (`app/navigation.tsx:29-33`, import en `:2`). En vivo
  (http://localhost:5173/results) el menú muestra: Nueva generación · Historial de
  generaciones · Resultados · Comparación.
- **Ruta:** `ROUTES.comparison: "/comparison"` (`app/paths.ts:10`); montaje lazy
  `ComparisonPage` (`app/routes.tsx:8-14` import, `:44` ruta; `app/lazyRoutes.tsx:25-27`).
- **Provider global:** `ComparisonSelectionProvider` envuelve toda la app en
  `app/providers/AppProviders.tsx:4-6,14-16` (el comentario explica que se importa directo
  para no meter la página en el chunk inicial).
- **Resultados — botón y selección:**
  - `HistoryPage` declara `onCompare: (pair: ExecutionRecord[]) => void`
    (`history/pages/HistoryPage.tsx:21-24`), lo destructura (`:30`), calcula
    `compareStatus = getCompareStatus(selected)` (`:41`) y pinta `<CompareButton
    status={compareStatus} onClick={() => onCompare(selected)} />` en la cabecera
    (`:139-146`); subtítulo «Consulta los resultados de tus ejecuciones, compáralas y
    adminístralas.» (`:135`); pasa `compareStatus` a la tabla (`:177`).
  - `CompareButton` (`history/components/CompareButton.tsx`): botón «Comparar» deshabilitado
    si `!status.canCompare`.
  - `ExecutionHistoryTableCard`: importa `CompareStatus` (`:31`), recibe `compareStatus`
    (`:54`, `:212`); con selección pinta una línea con `compareStatus.message`
    (`:255-269`); descripción «… compáralas y adminístralas.» (`:230`); encabezado oculto
    de la columna de checkbox «Seleccionar para comparar» (`:303`).
  - `HistoryRoute` conecta ambas features: `useComparisonSelection()` (`app/HistoryRoute.tsx:3,14`),
    `onCompare` hace `selectPair(pair); navigate(ROUTES.comparison)` (`:18-21`).
- **Regla de negocio:** `history/utils/comparison.ts` (`getCompareStatus`,
  `getDocumentBaseName`, `isSameDocument`, `CompareStatus`), exportada desde
  `history/index.ts:14-20`; `COMPARE_SELECTION_SIZE = 2` (`history/constants.ts:13-14`).
- **Features que solo viven para comparar:** `frontend/src/features/comparison/**` (17
  archivos: página, selector A/B, artefactos, métricas, provider, mocks, utilidades) y
  `frontend/src/features/metrics/**` (15 archivos: `MetricComparisonCard`, `useQualityMetrics`,
  `metricsService`, mocks, ejemplos). Un grep de `@/features/metrics` fuera de
  `features/metrics/` solo devuelve archivos de `features/comparison/` (verificado): sin
  comparación, `metrics` queda sin consumidor.
- **Comentarios que la mencionan:** `history/hooks/useExecutions.ts:9`,
  `history/services/historyService.ts:17`, `history/utils/historyQuery.ts:58`.
- **Backend:** no existe nada de comparación; los únicos matches de «comparar» son la
  palabra en comentarios/casos de P1 y P4 (`backend/ai_service/pipeline/stages/...`) y sus
  tests. No se toca backend.
- **En vivo (2026-12-14, 5173):** en `/results` se lee el botón «Comparar», el subtítulo con
  «compáralas» y, en el DOM, «Seleccionar para comparar».

### 2.2 Lo que no es comparación y debe seguir funcionando

- La selección múltiple de Resultados (`selectedIds` en `HistoryPage.tsx:36-41`, checkbox de
  fila en `ExecutionHistoryTableCard`, `selection.ts`): se usa para **Eliminar** y para la
  **descarga simulada** (`useDownloadExecutions`, `ConfirmDownloadDialog`,
  `historyService`, `downloadMocks`). El conteo «N seleccionadas» y «Limpiar selección»
  están en `headerAction` de la tarjeta (`ExecutionHistoryTableCard.tsx:231-249`).
- Las acciones por fila Ver resultados / Descargar / Eliminar y su regla de selección
  (`getActionTargets`).

### 2.3 Sin runner de pruebas

`frontend/package.json:6-11` no tiene script `test` y no hay `*.test.*`/`*.spec.*`. La
evidencia es `npm run build` + `npm run lint` + checklist manual.

## 3. Objetivos medibles

1. El topbar muestra solo tres ítems: Nueva generación, Historial de generaciones y
   Resultados; no existe el ítem «Comparación» ni su icono.
2. Visitar `/comparison` (directo o con F5) redirige con `replace` a `/results`; no hay
   `ComparisonPage` montada ni importada; el build no genera chunk `comparison-*`.
3. En Resultados: no existe el botón «Comparar»; los subtítulos/descripciones no dicen
   «compáralas»; no aparece la línea de mensaje de la regla de comparación al seleccionar;
   el texto accesible del encabezado de checkbox es «Seleccionar para descargar o eliminar»;
   el conteo «N seleccionadas», «Limpiar selección», Descargar y Eliminar siguen funcionando
   igual (1 fila y varias, con `getActionTargets`).
4. No queda ninguna referencia a comparación en `frontend/src` (grep de `comparison`,
   `Comparar`, `comparación`, `canCompare`, `CompareStatus`, `COMPARE_SELECTION_SIZE` sin
   resultados). Los comentarios listados en §2.1 se limpian si el archivo se toca.
5. `frontend/src/features/comparison/**` y `frontend/src/features/metrics/**` no existen;
   `history/components/CompareButton.tsx` y `history/utils/comparison.ts` no existen; se
   quitaron el provider, la ruta, el lazy export, los exports de `history/index.ts` y la
   constante de `history/constants.ts`.
6. `npm run lint` y `npm run build` verdes; el chunk inicial no crece por esto (el provider
   sale del inicial y desaparece el chunk de comparación); el diff se limita a §6 y el
   «No se toca» queda intacto.

## 4. Alcance

**Dentro**

- `app/`: quitar ítem del topbar, ruta, lazy export, provider global y wiring `onCompare` de
  `HistoryRoute`; añadir la redirección `/comparison` → `/results`.
- `features/history`: quitar botón y regla de comparación, el mensaje de la barra de
  selección, textos «compáralas» y el encabezado oculto; borrar `CompareButton.tsx` y
  `utils/comparison.ts`; limpiar exports/constante.
- Borrar `features/comparison/**` y `features/metrics/**`.

**Fuera (NO hacerlo aquí)**

- Backend, `docs/openapi.yaml`, `backend/docs/**`, fixtures, `.env`.
- La selección múltiple, Descargar, Eliminar y la descarga simulada de Resultados (se
  conservan tal cual).
- `TraceabilityPage`, el Historial de generaciones (van en d-07/d-08) y el vocabulario
  «ejecución/generación» (va en d-09).
- Reescribir los issues históricos d-01…d-05 que mencionan la comparación (son historia; ver
  §12).

## 5. Diseño

### 5.1 Presentación

- **Topbar:** borrar el bloque `comparison` de `NAV_ITEMS` y el import
  `CompareArrowsRoundedIcon` (`app/navigation.tsx:2,29-33`). Quedan tres ítems.
- **Resultados — cabecera:** quitar `<CompareButton />` y el `Box` que lo envuelve
  (`HistoryPage.tsx:139-146`); el `Box` del título puede quedarse igual (sin acción derecha).
  Quitar imports `CompareButton` (`:7`), `getCompareStatus` (`:16`), la prop `onCompare`
  (`:21-24`, `:30`) y el `useMemo` de `compareStatus` (`:41`). Subtítulo (`HistoryPage.tsx:135`)
  queda: «Consulta los resultados de tus ejecuciones y adminístralas.» (solo se quita
  «, compáralas»; la palabra «ejecuciones» la unifica d-09).
- **Resultados — tarjeta:** en `ExecutionHistoryTableCard` quitar el import `CompareStatus`
  (`:31`), la prop `compareStatus` (`:54`, `:212`) y el bloque de mensaje con selección
  (`:255-269`). La descripción (`:230`) queda igual que el subtítulo: «Consulta los
  resultados de tus ejecuciones y adminístralas.». El texto oculto del encabezado de
  checkbox (`:303`) pasa a «Seleccionar para descargar o eliminar» (O-1). El `headerAction`
  con «N seleccionadas» + «Limpiar selección» (`:231-249`) **se queda**; las acciones por
  fila y `getActionTargets` **se quedan**.
- **`HistoryPage`:** sin `onCompare`; la prop `onView` y el resto del flujo (selección,
  eliminar, descarga) no cambian.

### 5.2 Rutas, provider y wiring

- `app/paths.ts:10`: borrar `comparison: "/comparison"` de `ROUTES`.
- `app/routes.tsx`: quitar `ComparisonPage` del import de `lazyRoutes` (`:8-14`) y la ruta
  `{ path: ROUTES.comparison, ... }` (`:44`). Añadir **antes** del comodín `*` (`:53`):
  `{ path: "/comparison", element: <Navigate to={ROUTES.results} replace /> }` (o una entrada
  en `LEGACY_ROUTES`; O-2). El comodín seguirá mandando el resto de URLs desconocidas a `/`.
- `app/lazyRoutes.tsx:25-27`: borrar el export `ComparisonPage`.
- `app/providers/AppProviders.tsx`: borrar el import directo
  `ComparisonSelectionProvider` y su wrapper (`:4-6,14-16`); los hijos quedan dentro de
  `ThemeProvider`/`CssBaseline` sin provider extra.
- `app/HistoryRoute.tsx`: quitar el import/uso de `useComparisonSelection` y la prop
  `onCompare`; actualizar el comentario de cabecera (queda solo `HistoryPage` con `onView`
  navegando con `resultDetailPath`).

### 5.3 Retiro de código muerto

- Borrar `frontend/src/features/comparison/**` (17 archivos) y
  `frontend/src/features/metrics/**` (15 archivos). Antes de borrar, repetir el grep
  `@/features/metrics` fuera de `features/metrics/`: debe dar solo archivos de
  `features/comparison/`; si aparece otro consumidor, detenerse y consultar.
- Borrar `frontend/src/features/history/components/CompareButton.tsx` y
  `frontend/src/features/history/utils/comparison.ts`.
- `history/index.ts:14-20`: quitar exports de `getCompareStatus`, `getDocumentBaseName`,
  `isSameDocument` y el tipo `CompareStatus` (verificado: solo los usa comparison).
- `history/constants.ts:4,13-14`: quitar el comentario que menciona comparación y
  `COMPARE_SELECTION_SIZE`.
- Limpiar menciones en comentarios de `useExecutions.ts:9`, `historyService.ts:17`,
  `historyQuery.ts:58` (solo texto).
- `history/utils/selection.ts` se conserva (sirve a Eliminar/Descargar).

### 5.4 Decisiones cerradas (responsable, 2026-12-14)

| D | Decisión | Estado |
|---|---|---|
| D-1 | La vista de Comparación no se coloca (cambiaron los casos de uso; no es necesaria) y se retira cualquier rastro de su uso, al menos en la presentación. | Cerrada (responsable) |
| D-2 | Retiro completo, no solo ocultar: se borra también `features/comparison/**` y `features/metrics/**` (sin consumidor fuera de comparación), más `CompareButton`, `utils/comparison.ts`, constante, provider y exports. | Cerrada |
| D-3 | `/comparison` redirige a `/results` con `replace` para los enlaces guardados (no cae al comodín `*`). | Cerrada |
| D-4 | Se conserva la selección múltiple de Resultados (sirve a Eliminar y a la descarga simulada) y no se toca esa lógica. | Cerrada |
| D-5 | Los issues históricos d-01…d-05 no se reescriben; al cerrar la revisión de d-05 se anotará que su punto 13 «En «Comparar»…» queda sin objeto. | Cerrada |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/app/navigation.tsx` | Quitar ítem «Comparación» e import del icono |
| 2 | `frontend/src/app/paths.ts` | Quitar `ROUTES.comparison` (y helper si no se usa) |
| 3 | `frontend/src/app/routes.tsx` | Quitar import/montaje de `ComparisonPage`; redirección `/comparison` → `/results` antes de `*` |
| 4 | `frontend/src/app/lazyRoutes.tsx` | Quitar export `ComparisonPage` |
| 5 | `frontend/src/app/providers/AppProviders.tsx` | Quitar `ComparisonSelectionProvider` y su import |
| 6 | `frontend/src/app/HistoryRoute.tsx` | Quitar `useComparisonSelection`/`onCompare`; ajustar comentario |
| 7 | `frontend/src/features/history/pages/HistoryPage.tsx` | Quitar `onCompare`, `CompareButton`, `compareStatus` y «, compáralas» |
| 8 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Quitar `compareStatus` y el mensaje de regla; cambiar texto oculto «Seleccionar para comparar» |
| 9 | `frontend/src/features/history/index.ts` | Quitar exports de comparación |
| 10 | `frontend/src/features/history/constants.ts` | Quitar `COMPARE_SELECTION_SIZE` y comentario |
| 11 | `frontend/src/features/history/components/CompareButton.tsx` | **BORRAR** |
| 12 | `frontend/src/features/history/utils/comparison.ts` | **BORRAR** |
| 13 | `frontend/src/features/comparison/**` | **BORRAR** (17 archivos) |
| 14 | `frontend/src/features/metrics/**` | **BORRAR** (15 archivos) |
| 15 | `frontend/src/features/history/hooks/useExecutions.ts`, `services/historyService.ts`, `utils/historyQuery.ts` | Solo comentarios que mencionan comparación |

**No se toca**

- `backend/**`, `backend/docs/openapi.yaml`, `backend/docs/**`, `.env`.
- La selección/acciones de Resultados: `history/utils/selection.ts`,
  `ConfirmDownloadDialog.tsx`, `useDownloadExecutions.ts`, `historyService.ts` (lógica),
  `downloadMocks.ts`, `ExecutionHistoryTableCard.tsx` en todo lo que no es comparación.
- `features/generation/**`, `TraceabilityPage`, `ExecutionDetailHeader`,
  `shared/**` (salvo nada; no se toca), fixtures de `__fixtures__/`.
- Issues d-01…d-05 (históricos).

## 7. Pruebas

No hay runner en el frontend: evidencia = build + lint + checklist manual.

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual (con backend/frontend locales levantados por el responsable):

1. **Topbar:** en `/`, `/generations`, `/results` y `/results/:id` hay tres ítems (Nueva
   generación, Historial de generaciones, Resultados); no aparece «Comparación»; el ítem
   activo sigue siendo el correcto.
2. **Redirección:** `/comparison` directo y con F5 aterriza en `/results`; el botón atrás del
   navegador no vuelve a `/comparison` (`replace`); una URL desconocida sigue yendo a `/`.
3. **Resultados:** no hay botón «Comparar»; subtítulo y descripción de la tarjeta dicen
   «Consulta los resultados de tus ejecuciones y adminístralas.»; al marcar filas solo se ve
   «N seleccionadas» + «Limpiar selección» (sin línea de regla de comparación); Descargar y
   Eliminar funcionan con 1 y con varias; Ver resultados se deshabilita con 2+; el
   encabezado accesible de la columna de checkbox dice «Seleccionar para descargar o
   eliminar».
4. **Código muerto:** `npm run build` no lista ningún `comparison-*.js`; `dist/index.html`
   no lo precarga; grep en `frontend/src` de `comparison|Comparar|comparación|canCompare|CompareStatus|COMPARE_SELECTION_SIZE`
   sin resultados; no hay errores de consola al navegar.
5. **Resto de vistas:** `/`, `/generations`, `/generations/:id`, `/results`, `/results/:id`
   y una desconocida siguen funcionando; `/comparison` es la única ruta nueva de
   redirección.
6. **Build:** `npm run lint` y `npm run build` verdes; anotar en §13 módulos y chunks reales
   (el chunk `comparison` desaparece; el inicial baja o se mantiene).

### 7.1 Orden de trabajo y de commits

1. **Commit base de documentación** (si los .md de la serie aún no están commiteados):
   d-06, d-07, d-08 y d-09 juntos, sin mezclar con implementación.
2. **Implementación d-06 en commit propio** (o sub-commits que compilen), después de d-05
   ya commiteado. `git show --stat` debe poder compararse contra §6/«No se toca».
3. El resto de la serie va **después y en orden**: d-07 → d-08 → d-09, cada uno en su
   commit, para que la revisión de cada diff sea legible y no haya conflictos en
   `HistoryPage.tsx`/`ExecutionHistoryTableCard.tsx` (los tocan d-06 y d-08).

## 8. Decisiones abiertas

- **O-1 — Texto accesible del encabezado de la columna de checkbox.** Recomendado:
  «Seleccionar para descargar o eliminar» (la selección sirve a esas dos acciones);
  alternativa: «Seleccionar». No bloqueante.
- **O-2 — Dónde declarar la redirección `/comparison`.** Recomendado: ruta explícita en
  `routes.tsx` antes del comodín (es una URL retirada, no un renombre de d-05); alternativa:
  añadirla a `LEGACY_ROUTES` en `paths.ts`. Cualquiera de las dos vale; anotar en §13.

## 9. Riesgos

- **Enlaces guardados a `/comparison`:** la redirección evita un 404 silencioso; verificar
  que va antes del comodín `*` y que conserva `replace`.
- **Borrar `metrics` por error:** verificado que solo lo consume comparison; si aparece un
  consumidor nuevo en el árbol vivo, no borrar y consultar.
- **Mezclar con d-08:** d-06 y d-08 tocan `HistoryPage.tsx` y
  `ExecutionHistoryTableCard.tsx`; d-06 va primero y d-08 después; no mezclar ambos en un
  commit.
- **Selector de tema/índice:** quitar el provider puede reducir el chunk inicial; anotar
  números reales en §13 en vez de suponerlos.
- **Documentación histórica:** los issues d-01…d-04 mencionan la comparación como parte del
  diseño de entonces; no se reescriben.

## 10. Criterios de cierre

- [x] Objetivos §3 (1-6) verificados; evidencia en §13. El objetivo 4 tiene una excepción
      inevitable: la ruta de redirección `"/comparison"` (§13.5).
- [x] `npm run lint` y `npm run build` verdes; salida real y chunks en §13 (sin
      `comparison-*.js`).
- [x] Diff acotado a §6; «No se toca» intacto (`git show --stat` / `git diff --stat`).
- [x] Checklist §7 corrido (con la app levantada); redirección, Resultados (selección,
      descargar, eliminar, ver) y resto de rutas comprobados. API simulada, ver §13.3.
- [x] Cabecera a 🟡 y §13 lleno (quien implementa), con el commit/rama entregado para
      revisión (si trabaja en otra máquina, commit y push antes de devolver). Commit en
      `issue_d-01`, **sin push**.
- [ ] Revisión visual del responsable; solo él pasa a ✅ (nadie cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Topbar / rutas | `app/navigation.tsx:2,29-33` · `app/paths.ts:10` · `app/routes.tsx:8-14,44,53` · `app/lazyRoutes.tsx:25-27` |
| Provider / wiring | `app/providers/AppProviders.tsx:4-6,14-16` · `app/HistoryRoute.tsx:2-3,9-11,14,18-21` |
| Resultados (comparación) | `history/pages/HistoryPage.tsx:7,16,21-24,30,41,135,139-146,177` · `history/components/CompareButton.tsx` · `history/components/ExecutionHistoryTableCard.tsx:31,54,212,230,255-269,303` |
| Regla y exports | `history/utils/comparison.ts` · `history/constants.ts:4,13-14` · `history/index.ts:14-20` |
| Features a borrar | `frontend/src/features/comparison/**` (17 archivos) · `frontend/src/features/metrics/**` (15 archivos; grep de consumidores solo en comparison) |
| Selección que se conserva | `history/pages/HistoryPage.tsx:36-41,172-186` · `history/utils/selection.ts:17-26` · `ExecutionHistoryTableCard.tsx:231-249,514-601` |
| Sin runner | `frontend/package.json:6-11` |

## 12. Pendientes para la serie (d-07+; NO en este issue)

- d-07: Historial de generaciones como Resultados (acciones, selección, descarga por
  etapas alcanzadas, eliminar, cabecera).
- d-08: Resultados sin «Editar»; ficha «Trazabilidad de los resultados» en blanco; volver
  unificado.
- d-09: vocabulario «generación» vs «ejecución».
- Al cerrar la revisión de d-05: anotar que su checklist §7 punto 13 («En «Comparar» solo se
  comprobó que el botón aparece…») quedó sin objeto con este issue.
- Si en el futuro vuelve un caso de uso de comparación, se abre un issue nuevo con su propio
  diseño: no se conservan los archivos borrados.

## 13. Estado de implementación

**2026-12-14: implementado en `issue_d-01` (sin push). Pendiente de revisión del responsable.**

### 13.1 Commits (sobre `00829a3`)

| Paso §7.1 | Commit | Contenido |
|---|---|---|
| 1. Base de documentación | no se repite | Los cuatro .md de la serie (d-06…d-09) ya estaban commiteados en `00829a3` y el árbol estaba limpio. |
| 2. Implementación d-06 | este commit | Retiro de la Comparación (presentación, ruta, provider y código muerto) y este §13. |

Se contrastaron §2 y §5 con el árbol vivo antes de tocar nada. Las refs coinciden con `feb0d3f`; `00829a3` solo añadió los .md.

### 13.2 Build y lint (salida real)

`npm run lint` → `eslint .` sin avisos ni errores.

`npm run build` → `✓ 799 modules transformed`, `✓ built in 702ms` (antes: `852 modules`).

| Chunk | Antes kB / gzip | Después kB / gzip |
|---|---|---|
| **index (inicial)** | 27.51 / 10.06 | 26.80 / 9.84 |
| vendor-mui | 399.93 / 123.69 | 368.63 / 113.52 |
| vendor-react | 312.54 / 98.70 | 312.54 / 98.70 |
| history | 28.09 / 9.02 | 26.69 / 8.59 |
| **comparison** | 19.77 / 6.47 | **no existe** |
| **useComparisonSelection** | 0.31 / 0.23 | **no existe** |
| HistoryRoute | 0.35 / 0.25 | 0.23 / 0.19 |
| generation | 29.98 / 9.31 | 29.98 / 9.30 |
| GenerationsRoute | 10.66 / 4.04 | 10.66 / 4.03 |
| resto (stageProgress, browser, ExecutionRoute, ExecutionDetailRoute, textSearch, runtime) | sin cambio | sin cambio |

- `ls dist/assets | grep -i compar` no devuelve nada, y `dist/index.html` no menciona `comparison`.
- El inicial baja 0.71 kB porque el provider global sale de él.
- `vendor-mui` baja 31 kB: los iconos y componentes que solo usaban comparación y métricas ya no se empaquetan.

### 13.3 Cómo se verificó

- **Frontend:** Vite en local (5173).
- **Navegador:** Chrome headless manejado con `playwright-core`, desde un script fuera del repo.
- **API:** simulada en el navegador interceptando `/api/v1/**`. No se levantó el backend ni se tocó Supabase.
- **Datos:** las respuestas salen de `generation/__fixtures__`, con ids únicos. Hay una generación de cada caso: completada con y sin clustering, fallida en P4, fallida en P2, en ejecución, en cola, cancelada en P4 y «Cancelando…».
- **Borrado simulado:** `DELETE` responde como el backend (204 si es final, 409 si está activa).
- **Errores de consola:** ninguno.

### 13.4 Checklist §7

- [x] 1. **Topbar:** en `/`, `/generations`, `/results` y `/results/:id` hay tres ítems (Nueva generación · Historial de generaciones · Resultados), sin «Comparación». En `/results/:id` el ítem activo (`aria-current`) es «Resultados».
- [x] 2. **Redirección:** `/comparison` aterriza en `/results` y se mantiene tras F5. Atrás vuelve a la página anterior (`/generations`), no a `/comparison`, así que se usó `replace`. Una URL desconocida va a `/`.
- [x] 3. **Resultados:**
  - No hay botón «Comparar».
  - El subtítulo y la descripción de la tarjeta dicen «Consulta los resultados de tus ejecuciones y adminístralas.» (2 apariciones).
  - Con filas marcadas solo se ve «N seleccionada(s)» + «Limpiar selección», sin línea de regla.
  - «Ver resultados» está habilitado con 1 y deshabilitado con 2.
  - Descargar y Eliminar anuncian el lote (`Descargar los 2 documentos seleccionados` / `Eliminar las 2 ejecuciones seleccionadas`).
  - La descarga de lote abre el modal y baja `ejecuciones_2_documentos.txt`.
  - Eliminar 1 → `DELETE` y la fila desaparece.
  - «Ver resultados» navega a `/results/:id`.
  - El encabezado oculto del checkbox dice «Seleccionar para descargar o eliminar».
- [x] 4. **Código muerto:**
  - No hay `comparison-*.js` en `dist` y `index.html` no lo precarga.
  - El grep de `comparison|Comparar|comparación|canCompare|CompareStatus|COMPARE_SELECTION_SIZE` en `frontend/src` solo encuentra la ruta de redirección (§13.5).
  - Sin errores de consola.
- [x] 5. **Resto de vistas:** `/`, `/generations`, `/generations/:id`, `/results`, `/results/:id` y una URL desconocida funcionan. `/comparison` es la única redirección nueva.
- [x] 6. **Build:** lint y build verdes; chunks en §13.2.

### 13.5 Desviaciones y brechas (consultables)

- **Objetivo 4 (grep vacío) frente a §5.2/D-3.** La redirección exige escribir el literal `"/comparison"` en `app/routes.tsx` (O-2: ruta explícita antes del comodín, la opción recomendada). Por eso el grep devuelve exactamente esa línea; ninguna otra referencia queda.
- **Comentarios:**
  - `historyQuery.ts:58` decía «cada comparación del sort». No hablaba de la vista, pero hacía saltar el grep, así que se cambió a «cada paso del sort».
  - En `history/constants.ts` el comentario de `HISTORY_STATUS_LABEL` («lo consumen la comparación y la descarga») pasa a «lo consume la descarga simulada».
- **O-1** adoptado: «Seleccionar para descargar o eliminar». **O-2** adoptado: ruta explícita en `routes.tsx` (no en `LEGACY_ROUTES`).
- **Código huérfano en `shared/` (no tocado, para consultar).** `shared/components/DifferenceValue.tsx` y `shared/utils/metricFormat.ts` solo los consumían `comparison` y `metrics`, y hoy no tienen ningún import. Como `shared/**` está en «No se toca», se dejaron. Si el responsable lo aprueba, se pueden borrar en un ajuste aparte.
- `HISTORY_STATUS_LABEL` sigue exportado desde `history/index.ts`. Ya no tiene consumidores fuera de la feature, pero el issue no pedía quitarlo.
- **«No se toca»:** intacto. El commit solo cambia `frontend/src/app/**`, los archivos de `features/history` de §6 y los borrados de §6 (47 archivos: 13 modificados y 34 borrados).
