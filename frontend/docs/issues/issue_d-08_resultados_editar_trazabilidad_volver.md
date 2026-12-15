# Issue d-08 — Resultados: quitar «Editar», ficha «Trazabilidad de los resultados» en blanco y volver unificado

> **Estado:** 🟡 implementado (2026-12-14, `issue_d-01`, sin push); pendiente de revisión visual del responsable. Ver §13.
> **Rama:** escrito sobre `issue_d-01` (HEAD `feb0d3f`), junto a d-06, d-07 y d-09; implementar
> en esta misma rama (un solo `git pull` para la serie). La rama no se asume: confirmar con
> `git branch -r --contains <commit>`.
> **Numeración:** d-08 es el siguiente libre tras d-07. Comprobado el 2026-12-14 en todas las
> ramas remotas: no existe d-06…d-09. NO consume d-02 (reservado por `issue-innecestext`).
> **Prioridad:** media · **Depende de:** d-06 (toca los mismos `HistoryPage.tsx` /
> `ExecutionHistoryTableCard.tsx`; d-06 va primero). Ejecutar **después de d-07** y antes de
> d-09. · **Tipo:** presentación (sin backend)
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar (refs verificadas sobre
> `issue_d-01` HEAD `feb0d3f` el 2026-12-14). Si d-06 ya se implementó, en `HistoryPage` y
> `ExecutionHistoryTableCard` desaparecieron los elementos de comparación y algunas líneas
> se habrán desplazado: los archivos son los mismos; contrastar por texto con grep antes de
> tocar y anotar diferencias en §13. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado vive en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Tres ajustes en Resultados y en la ficha de resultados:

1. **Quitar «Editar» de la columna Acciones** de la tabla de Resultados: no hay nada que
   editar; es estorbo. Se elimina el botón (icono `EditOutlinedIcon`), su prop `onEdit` y
   las menciones en comentarios.
2. **«Ver resultados» lleva a una ficha en blanco titulada «Trazabilidad de los
   resultados».** Al pulsar el ojo en la tabla de Ejecuciones (o «Ver resultados» en el
   pipeline) se navega a `/results/:id`; esa página queda reducida, por ahora, al control de
   volver y al H1 «Trazabilidad de los resultados», con el cuerpo vacío. El contenido de
   trazabilidad se definirá en otro d-X.
3. **Unificar el control de «Volver».** Hoy hay dos estilos: el del pipeline es un
   `IconButton` con flecha y tooltip; el de la ficha es un `Button` de texto con icono
   («Volver a resultados»). La ficha pasa a usar el mismo estilo que el pipeline,
   compartiendo un solo componente; el pipeline conserva su aspecto y su texto.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (HEAD `feb0d3f`) el 2026-12-14.

### 2.1 «Editar» en Resultados

- Botón en la columna Acciones de la tabla: `ActionButton label="Editar"` con
  `EditOutlinedIcon`, `color="warning"`, `disabled={multiSelection}` y tooltip
  `singleOnlyReason` (`history/components/ExecutionHistoryTableCard.tsx:531-547`).
- Prop `onEdit` en `ExecutionHistoryTableCardProps` (`:57`) y en la destructuración (`:214`);
  import del icono (`:21`); comentario «Ver y Editar son de a una ejecución…» (`:223`).
- `HistoryPage` la declara opcional (`history/pages/HistoryPage.tsx:26`), la destructura
  (`:30`) y la pasa a la tarjeta (`:180`).
- `HistoryRoute` **no pasa `onEdit`** (`app/HistoryRoute.tsx:15-24`): el botón nunca tuvo
  handler; d-03 §2.4 y d-05 §12 ya lo dejaron anotado como pendiente a decidir (conectar o
  retirar). El comentario de `history/utils/selection.ts:9` también menciona «Ver y Editar».

### 2.2 La ficha `/results/:id` y el botón «Ver resultados»

- El ojo de la tabla es `ActionButton label="Ver resultados"` (icono
  `VisibilityOutlinedIcon`, `color="success"`, deshabilitado con `multiSelection`) y llama
  `onView(record)` (`ExecutionHistoryTableCard.tsx:514-530`).
- `HistoryRoute` navega con `resultDetailPath(record.id)` → `/results/:id`
  (`app/HistoryRoute.tsx:22`); `ExecutionDetailRoute` monta `TraceabilityPage`
  (`app/ExecutionDetailRoute.tsx`). El pipeline también navega ahí con «Ver resultados»
  (`ExecutionRoute.tsx:16`).
- `TraceabilityPage` hoy (`history/pages/TraceabilityPage.tsx`):
  - Botón de texto «Volver a resultados» con `startIcon={<ArrowBackRoundedIcon />}` y
    `sx={{ mb: 2 }}` (`:41-50`).
  - Carga con `useExecutionProgress`; estados de carga (skeleton), error con Reintentar y
    «Ejecución no encontrada» / mensaje 404-400 (`:52-88`).
  - Para una generación existente: `ExecutionDetailHeader` (H1 = `TRACEABILITY_LABEL` +
    documento, chip de estado, clustering, fechas, duración e ID) (`:91`), tarjeta de fallo
    si `failed` (`:92-97`), `TraceabilityResults` si terminó (`isFinished`: completed /
    failed / cancelled) (`:36-40,98-100`) o alerta «Aún no hay resultados…» si no (`:101-104`).
  - `TRACEABILITY_LABEL = 'Resultado de la ejecución'` (`history/constants.ts:8`; renombre O-3
    de d-05).

### 2.3 Los dos estilos de «Volver»

- **Pipeline (`/generations/:id`):** `function BackButton` privada de `ExecutionPage.tsx:127-133`:
  `Tooltip title="Volver al historial de generaciones"` + `IconButton` con
  `ArrowBackRoundedIcon`, `aria-label="Volver al historial de generaciones"`, `edge="start"`;
  se pinta en la fila de cabecera (`fast` flex con título/acciones), en `:331` y `:356`.
  Un grep de `ArrowBack` en `src` solo devuelve además el botón de texto de la ficha y los
  CTA de `EmptyState` del pipeline (`ExecutionPage.tsx:318-319`, que son botones de acción
  dentro del estado vacío, no el «volver» de cabecera).
- **Ficha (`/results/:id`):** `Button` de texto con icono «Volver a resultados»
  (`TraceabilityPage.tsx:41-50`), fuera de la fila de cabecera.

### 2.4 Sin runner de pruebas

`frontend/package.json:6-11` no tiene script `test` ni hay `*.test.*`/`*.spec.*`. Evidencia
= build + lint + checklist manual.

## 3. Objetivos medibles

1. En la columna Acciones de la tabla de Resultados solo hay tres iconos: Ver resultados,
   Descargar y Eliminar. No existe el botón «Editar», ni su icono, ni la prop `onEdit` en
   `HistoryPage`/`ExecutionHistoryTableCard`, ni su mención en comentarios de esos archivos.
2. Pulsar «Ver resultados» (ojo de la tabla o botón del pipeline) navega a `/results/:id`,
   que muestra: el control de volver y el H1 «Trazabilidad de los resultados». El cuerpo
   queda **vacío** para cualquier generación existente: sin nombre de documento, estado,
   chips, fechas, ID, resumen, advertencias, tabla de etapas, modelo, tarjeta de fallo,
   aviso de cancelada ni «La generación no publicó resumen.».
3. Los estados de carga/error/404 de la ficha se conservan mínimos para no romper enlaces
   inválidos (skeleton o nada mientras carga, `Alert` con Reintentar ante error de red y
   «no encontrada» cuando el id no existe); no aplican al contenido vacío de una generación
   existente.
4. El control de volver de la ficha es el mismo componente/estilo que el del pipeline:
   `IconButton` solo con flecha, `edge="start"`, tooltip y `aria-label` «Volver a
   resultados», colocado en la fila de cabecera a la izquierda del H1 (no un botón de texto
   encima). El pipeline conserva exactamente su aspecto y su texto «Volver al historial de
   generaciones». Existe un único componente compartido para ambos.
5. `TRACEABILITY_LABEL = 'Trazabilidad de los resultados'` en `history/constants.ts`
   (sustituye al «Resultado de la ejecución» de d-05 O-3); la ficha y cualquier consumidor
   lo toman de ahí.
6. `TraceabilityResults.tsx`, `ExecutionFailureCard.tsx` y `ExecutionDetailHeader.tsx` no se
   borran (quedan en el repo sin renderizarse, para el d-X de trazabilidad); no quedan
   imports muertos ni avisos de lint.
7. `npm run lint` y `npm run build` verdes; el diff se limita a §6 y el «No se toca» queda
   intacto.

## 4. Alcance

**Dentro**

- `features/history/components/ExecutionHistoryTableCard.tsx`: quitar el botón Editar, su
  icono y la prop `onEdit`.
- `features/history/pages/HistoryPage.tsx`: quitar `onEdit` de props y del paso a la tabla.
- `features/history/utils/selection.ts`: actualizar el comentario que menciona «Editar».
- `features/history/pages/TraceabilityPage.tsx`: ficha reducida a volver + H1 + vacío;
  conservar carga/error/404 mínimos; dejar de renderizar los componentes de contenido.
- `features/history/constants.ts`: `TRACEABILITY_LABEL`.
- Nuevo componente compartido de volver (p. ej. `shared/components/BackButton.tsx`) y su
  uso en `generation/pages/ExecutionPage.tsx` (mismo aspecto) y en `TraceabilityPage`.

**Fuera (NO hacerlo aquí)**

- Contenido de trazabilidad (resumen, etapas, modelo, advertencias, fallo, cancelada): se
  definirá en otro d-X; estos componentes no se rediseñan ni se borran.
- Backend, `docs/openapi.yaml`, `backend/**`, `.env`, fixtures.
- Borrar comparación (d-06), cambios del Historial de generaciones (d-07) o vocabulario
  «ejecución/generación» (d-09; aquí solo se cambia el título de la ficha por decisión D-2).
- La descarga simulada de Resultados, las acciones Descargar/Eliminar/Ver (salvo quitar
  Editar) ni la selección múltiple.

## 5. Diseño

### 5.1 Quitar «Editar»

- En `ExecutionHistoryTableCard.tsx`: borrar el `ActionButton` de Editar (`:531-547`), el
  import `EditOutlinedIcon` (`:21`), la prop `onEdit` de la interfaz (`:57`) y su
  destructuración (`:214`); actualizar el comentario de `:223` a «Ver resultados es de a una
  ejecución: se bloquea (y queda gris) con 2 o más seleccionadas.».
- En `HistoryPage.tsx`: quitar `onEdit` de `HistoryPageProps` (`:26`), de la destructuración
  (`:30`) y del paso a la tabla (`:180`); ajustar el comentario de `:178`.
- En `selection.ts:9`: cambiar ««Ver» y «Editar» actúan sobre una ejecución a la vez» por
  ««Ver resultados» actúa sobre una ejecución a la vez».
- «Ver resultados» sigue deshabilitado con `multiSelection` y tooltip `singleOnlyReason`
  (`ExecutionHistoryTableCard.tsx:514-530`); Descargar y Eliminar no cambian.

### 5.2 Ficha «Trazabilidad de los resultados» en blanco

- `history/constants.ts:8`: `export const TRACEABILITY_LABEL = 'Trazabilidad de los resultados';`
  (único lugar del texto).
- `TraceabilityPage.tsx` (nueva estructura):
  - Cabecera en una fila flex (`display:flex, alignItems:center, gap:1.5, mb:3`), como la del
    pipeline: `BackButton` compartido con `label="Volver a resultados"` + `Typography
    variant="h5" component="h1" sx={{ fontWeight: 700 }}` con `TRACEABILITY_LABEL`.
  - **Cuerpo vacío** para una generación existente: no se renderiza `ExecutionDetailHeader`,
    `ExecutionFailureCard`, `TraceabilityResults`, ni la alerta «Aún no hay resultados…», ni
    `isFinished`. Quitar esos imports y el cálculo de `isFinished` (los archivos de los
    componentes se quedan en el repo).
  - Se conserva la carga mínima: `useExecutionProgress(executionId, setGoneMessage)` para
    distinguir 404/400; mientras `isLoading`, un `Skeleton` bajo el H1 (o nada; O-1); con
    `error`, el `Alert` actual con «Reintentar» (`reload`); con `!isLoading && !error &&
    !generation`, el bloque actual «Ejecución no encontrada» + mensaje (su redacción a
    «generación» es de d-09).
  - No se pinta nada más cuando `generation` existe. Sin `TraceabilityResults` ni metadatos.
- `ExecutionDetailRoute` no cambia (sigue pasando `executionId` y `onBack` a `/results`).
- Los tres componentes retirados del render (`ExecutionDetailHeader.tsx`,
  `ExecutionFailureCard.tsx`, `TraceabilityResults.tsx`) se quedan tal cual en
  `history/components/` para el d-X de trazabilidad; **no se borran** y no se exportan desde
  el índice (no hay que tocar `history/index.ts` salvo que ya exportara algo: hoy exporta
  solo `TraceabilityPage`, `HistoryPage`, hooks/constantes/tipos/utilidades, no esos
  componentes).

### 5.3 Volver unificado (mismo estilo que el pipeline)

- Extraer el `BackButton` privado de `ExecutionPage.tsx:127-133` a un componente compartido
  `frontend/src/shared/components/BackButton.tsx` (nombre/ubicación en O-2):
  ```tsx
  export interface BackButtonProps { onBack: () => void; label: string; }
  export function BackButton({ onBack, label }: BackButtonProps) {
    return (
      <Tooltip title={label}>
        <IconButton onClick={onBack} aria-label={label} edge="start">
          <ArrowBackRoundedIcon />
        </IconButton>
      </Tooltip>
    );
  }
  ```
  (misma estructura visual que el actual del pipeline: `Tooltip` + `IconButton` +
  `ArrowBackRoundedIcon`, `edge="start"`; el `aria-label` y el tooltip usan el mismo `label`).
- `ExecutionPage`: sustituir la función local por el import compartido con
  `label="Volver al historial de generaciones"`; el resultado visual y de accesibilidad
  queda idéntico. Conservar los botones CTA de `EmptyState` (`ExecutionPage.tsx:318-319`)
  como están: no son el control de volver de cabecera.
- `TraceabilityPage`: usar `<BackButton onBack={onBack} label="Volver a resultados" />` en
  la fila de cabecera junto al H1, en lugar del `Button` de texto con `startIcon` y `mb: 2`
  (`TraceabilityPage.tsx:41-50`). Eliminar el import de `ArrowBackRoundedIcon` de esa página.

### 5.4 Decisiones cerradas (responsable, 2026-12-14)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se retira «Editar» de la columna Acciones de Resultados (no hay nada que editar; era estorbo). | Cerrada (responsable) |
| D-2 | Pulsar «Ver resultados» lleva a `/results/:id`, que se titula «Trazabilidad de los resultados» y queda en blanco por ahora; su contenido se definirá en otro d-X. | Cerrada (responsable) |
| D-3 | El control de volver de la ficha usa el mismo estilo que el del pipeline (botón de icono con flecha y tooltip, no botón de texto); se comparte un solo componente. | Cerrada (responsable) |
| D-4 | Los componentes de contenido de la ficha (`ExecutionDetailHeader`, `ExecutionFailureCard`, `TraceabilityResults`) no se borran: quedan sin renderizar para el d-X de trazabilidad. | Cerrada |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Quitar `ActionButton` Editar, import `EditOutlinedIcon`, prop `onEdit` y comentario |
| 2 | `frontend/src/features/history/pages/HistoryPage.tsx` | Quitar `onEdit` de props/destructuración/paso a la tabla; ajustar comentario |
| 3 | `frontend/src/features/history/utils/selection.ts` | Comentario: quitar mención a «Editar» |
| 4 | `frontend/src/features/history/pages/TraceabilityPage.tsx` | Ficha reducida a `BackButton` + H1 `TRACEABILITY_LABEL` + cuerpo vacío; conservar carga/error/404; quitar render e imports de los componentes de contenido |
| 5 | `frontend/src/features/history/constants.ts` | `TRACEABILITY_LABEL = 'Trazabilidad de los resultados'` |
| 6 | `frontend/src/shared/components/BackButton.tsx` | **NUEVO**: botón de volver compartido (Tooltip + IconButton + flecha) |
| 7 | `frontend/src/features/generation/pages/ExecutionPage.tsx` | Usar el `BackButton` compartido (sin cambio visual); quitar función local e import de flecha si queda sin uso |

**No se toca**

- `features/history/components/ExecutionDetailHeader.tsx`,
  `ExecutionFailureCard.tsx`, `TraceabilityResults.tsx` (quedan en el repo, sin renderizar;
  no se borran ni se rediseñan).
- `backend/**`, `docs/openapi.yaml`, `.env`, fixtures de `__fixtures__/`.
- La comparación (d-06 la borra), `features/generation` salvo el uso del `BackButton` en
  `ExecutionPage`, el Historial de generaciones (d-07).
- `historyService.ts`, `downloadMocks.ts`, `ConfirmDownloadDialog.tsx`,
  `useDownloadExecutions.ts` y la lógica de selección/acciones de Resultados más allá de
  quitar Editar.
- `history/index.ts`, rutas y redirecciones (`/results/:id`, `/history/:id` → `/results/:id`).

## 7. Pruebas

No hay runner en el frontend: evidencia = build + lint + checklist manual con los servicios
levantados por el responsable.

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual:

1. **Acciones de Resultados:** la columna Acciones muestra Ver resultados (ojo),
   Descargar y Eliminar; no hay icono de lápiz ni acción «Editar»; con 2+ seleccionadas,
   Ver resultados sigue gris con tooltip y Descargar/Eliminar siguen operando sobre la
   selección.
2. **Ver resultados → ficha:** pulsar el ojo en filas completada, fallida, cancelada y en
   curso navega a `/results/:id`; la página muestra la flecha de volver + H1 «Trazabilidad
   de los resultados» y **nada más** (cuerpo vacío; sin tarjetas, tabla, resumen, avisos ni
   texto de error); sin errores de consola.
3. **Volver unificado:** la flecha de la ficha es igual a la del pipeline (`/generations/:id`):
   solo icono, tooltip y `aria-label` «Volver a resultados», en la fila de la cabecera a la
   izquierda del H1; clic → `/results`. El pipeline conserva su flecha y su tooltip «Volver
   al historial de generaciones»; sus botones de `EmptyState` no cambian.
4. **Estados de la ficha:** `/results/<id-inexistente>` muestra el bloque «no encontrada»
   (sin romper); con backend caído o error de red se ve el `Alert` con «Reintentar»; F5 y
   enlace directo a `/results/:id` funcionan.
5. **Pipeline:** «Ver resultados» sigue navegando a la misma ficha en blanco; «Descargar»,
   «Cancelar» y el carril no cambian.
6. **Build:** `npm run lint` y `npm run build` verdes; grep en `history` de `Editar`/`onEdit`
   sin resultados; grep de `'Resultado de la ejecución'` sin resultados; anotar en §13
   módulos/chunks reales si cambian.

### 7.1 Orden de trabajo y de commits

1. **Commit base de documentación** (si los .md de la serie aún no están commiteados).
2. **d-06** ya implementado (borra comparación y toca `HistoryPage`/`ExecutionHistoryTableCard`).
3. **Implementación d-08 en commit propio** (o sub-commits que compilen) — después de d-07
   para no mezclar diffs con `features/generation`.
4. Después d-09 (último de la serie).

## 8. Decisiones abiertas

- **O-1 — Estados de carga/error/404 de la ficha en blanco.** Recomendado conservarlos
  mínimos (skeleton bajo el H1, `Alert` con Reintentar y bloque «no encontrada») para que un
  enlace roto no dé una página en blanco indistinguible de un fallo; alternativa: dejar solo
  el H1 siempre. Implementador aplica la recomendación salvo indicación.
- **O-2 — Nombre/ubicación del botón compartido.** Recomendado
  `frontend/src/shared/components/BackButton.tsx` con props `{ onBack, label }`; alternativa:
  `shared/components/AppBackButton.tsx`. No bloqueante.
- **O-3 — Ubicación del `BackButton` en la ficha.** Recomendado: misma fila flex que el H1
  (como el pipeline, `edge="start"`), con `mb: 3` en la cabecera; no repetir el `mb: 2` del
  botón de texto anterior. Ajuste fino permitido anotándolo en §13.

## 9. Riesgos

- **Evidencia de d-05 que queda sin objeto:** su checklist §7 punto 13 mencionaba «el
  buscador de la ficha `/results/:id`» y su §13.4 daba por verificada la ficha cancelada con
  resumen parcial. Con D-2 esa ficha queda vacía: anotarlo al cerrar la revisión de d-05
  para que nadie lo lea como regresión.
- **Componentes sin renderizar:** `ExecutionDetailHeader`, `ExecutionFailureCard` y
  `TraceabilityResults` quedan sin uso; no borrarlos en este issue (se retoman en el d-X de
  trazabilidad). Verificar que no queden imports muertos en `TraceabilityPage`.
- **Pipeline:** al mover `BackButton` a `shared`, comprobar que el pipeline no cambia de
  tamaño, alineación ni tooltip; no confundir con los CTA de `EmptyState`.
- **Rutas y redirecciones:** `/results/:id` sigue siendo el destino de `Ver resultados` y de
  `/history/:id` → `/results/:id`; no tocar `paths.ts`/`routes.tsx`.
- **Choque con d-09:** d-09 reescribe textos de `TraceabilityPage` («Ejecución no
  encontrada» → «Generación no encontrada») y de otros archivos; ejecutar después.

## 10. Criterios de cierre

- [x] Objetivos §3 (1-7) verificados; evidencia en §13.
- [x] `npm run lint` y `npm run build` verdes; salida real en §13.
- [x] Diff acotado a §6; «No se toca» intacto (`git show --stat` / `git diff --stat`).
- [x] Checklist §7 corrido (acciones de Resultados, ficha en blanco en sus estados, volver
      comparado con el pipeline). API simulada, ver §13.3.
- [x] Cabecera a 🟡 y §13 lleno (quien implementa), con el commit/rama entregado para
      revisión (si trabaja en otra máquina, commit y push antes de devolver). Commit en
      `issue_d-01`, **sin push**.
- [ ] Revisión visual del responsable; solo él pasa a ✅.

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Editar | `history/components/ExecutionHistoryTableCard.tsx:21,57,214,223,531-547` · `history/pages/HistoryPage.tsx:26,30,178-180` · `history/utils/selection.ts:9` · `app/HistoryRoute.tsx:15-24` |
| Ver resultados y ruta | `history/components/ExecutionHistoryTableCard.tsx:514-530` · `app/HistoryRoute.tsx:22` · `app/ExecutionDetailRoute.tsx` · `app/ExecutionRoute.tsx:16` |
| Ficha actual | `history/pages/TraceabilityPage.tsx:36-40,41-50,52-109` · `history/constants.ts:8` · `history/components/ExecutionDetailHeader.tsx` · `ExecutionFailureCard.tsx` · `TraceabilityResults.tsx` |
| Volver (pipeline vs ficha) | `generation/pages/ExecutionPage.tsx:127-133,318-319,331,356` · `history/pages/TraceabilityPage.tsx:41-50` |
| Sin runner | `frontend/package.json:6-11` |

## 12. Pendientes para la serie (d-09+; NO en este issue)

- d-09: vocabulario «generación» vs «ejecución» (incluye «Ejecución no encontrada» de la
  ficha y demás textos).
- Contenido de la ficha «Trazabilidad de los resultados»: otro d-X posterior (queda en
  blanco a propósito).
- Enlazar en ese d-X futuro los componentes conservados (`ExecutionDetailHeader`,
  `ExecutionFailureCard`, `TraceabilityResults`) según el nuevo diseño.

## 13. Estado de implementación

**2026-12-14: implementado en `issue_d-01` (sin push). Pendiente de revisión del responsable.**

### 13.1 Commits

| Paso §7.1 | Commit | Contenido |
|---|---|---|
| 1. Base | no se repite | Los .md de la serie ya estaban en `00829a3`. |
| 2. d-06 | `ceccd51` | Retiro de la Comparación (toca `HistoryPage` y `ExecutionHistoryTableCard`). |
| d-07 | `64451a4` | Historial de generaciones (solo `features/generation`). |
| 3. d-08 | este commit | Quitar «Editar», ficha en blanco, `BackButton` compartido y este §13. |

Tras d-06, las líneas de `HistoryPage` y `ExecutionHistoryTableCard` se habían desplazado y se localizaron por texto. Todo lo descrito en §2 seguía presente; ninguna diferencia de contenido.

### 13.2 Build y lint (salida real)

`npm run lint` → `eslint .` sin avisos ni errores.

`npm run build` → `✓ 797 modules transformed`, `✓ built in 749ms` (tras d-07: 800). Salen del grafo los módulos de `ExecutionDetailHeader`, `ExecutionFailureCard` y `TraceabilityResults`, que ya no se renderizan, y entra `BackButton`.

| Chunk | Tras d-07 kB / gzip | Después kB / gzip |
|---|---|---|
| history | 26.69 / 8.59 | 20.23 / 6.85 |
| vendor-mui | 368.63 / 113.52 | 368.39 / 113.40 |
| generation | 29.98 / 9.30 | 29.93 / 9.29 |
| index (inicial) | 26.80 / 9.84 | 26.80 / 9.84 |
| resto | sin cambio | sin cambio |

### 13.3 Cómo se verificó

Montaje de d-06 §13.3: Vite 5173, Chrome headless con `playwright-core` y la API simulada con `__fixtures__`. Resultado: 28/28 comprobaciones en verde. Los únicos errores de consola fueron los 404 y fallos de red provocados.

### 13.4 Checklist §7

- [x] 1. **Acciones de Resultados:** cada fila tiene exactamente tres botones (Ver resultados, Descargar, Eliminar), sin «Editar» ni `EditOutlinedIcon`. Con 2 marcadas, «Ver resultados» queda gris con el tooltip «Disponible solo con una ejecución a la vez» y Descargar/Eliminar anuncian el lote. `grep -rn "Editar\|onEdit" src/features/history` no da resultados.
- [x] 2. **Ver resultados → ficha:** desde filas completada, fallida, cancelada y en curso navega a `/results/:id`. El texto de `<main>` es exactamente «Trazabilidad de los resultados»: un solo H1, sin tablas, alertas, chips ni tarjetas.
- [x] 3. **Volver unificado:**
  - En la ficha, `IconButton` sin texto con `aria-label` y tooltip «Volver a resultados», en la fila del H1 y a su izquierda. Clic → `/results`.
  - El pipeline conserva el aria y el tooltip «Volver al historial de generaciones».
  - Las clases MUI y el estilo calculado (40×40 px, `edgeStart`, margen −12 px, color y padding) son idénticos en ambas vistas.
  - El CTA de texto del `EmptyState` del pipeline sigue igual.
- [x] 4. **Estados de la ficha:**
  - Un id inexistente muestra el H1 + el bloque «Ejecución no encontrada» / «La ejecución ya no existe.».
  - Con la red cortada, `Alert` con «Reintentar»; al reintentar con red vuelve la ficha en blanco.
  - F5 en `/results/:id` funciona, y `/history/:id` redirige a `/results/:id`.
- [x] 5. **Pipeline:** «Ver resultados» lleva a la misma ficha en blanco. Descargar y Cancelar del pipeline no se tocaron. El modal de descarga del pipeline se probó en d-07 §13.4.
- [x] 6. **Build y greps:** lint y build verdes; los greps de `Editar`/`onEdit` en `history` y de `'Resultado de la ejecución'` en `src` no dan resultados.

### 13.5 Desviaciones y decisiones (consultables)

- **O-1:** se conservan los estados mínimos: skeleton bajo el H1, `Alert` con Reintentar y bloque «no encontrada».
  - El título del bloque «no encontrada» pasa de `h1` a `h2` (variante `h6`), para que la página no tenga dos H1 ahora que el H1 fijo es `TRACEABILITY_LABEL`.
  - Sus textos («Ejecución no encontrada»…) quedan para d-09.
- **O-2:** `shared/components/BackButton.tsx` con props `{ onBack, label }`.
- **O-3:** el botón va en la misma fila flex que el H1 (`gap: 1.5`, `mb: 3`), sin el `mb: 2` anterior.
- **`ExecutionPage`:**
  - el texto del pipeline se guarda en la constante `BACK_LABEL`;
  - `ArrowBackRoundedIcon`, `IconButton` y `Tooltip` siguen importados porque los usan el CTA del `EmptyState` y otros controles.
- **`ExecutionHistoryTableCard`:** además de lo de §5.1, se quitó `"warning"` del tipo `color` de `ActionButton` y «amarillo = editar» de su comentario, porque solo servían a «Editar».
- **Componentes conservados sin renderizar (D-4):** `ExecutionDetailHeader`, `ExecutionFailureCard` y `TraceabilityResults` siguen en el repo. `toExecutionDetail` (`history/utils/executionDetail.ts`) también queda sin consumidor, porque solo lo usaba la ficha; se conserva para el d-X de trazabilidad.
- **Comportamiento heredado:** la ficha sigue usando `useExecutionProgress`, que para una generación en curso continúa sondeando aunque no se pinte nada. Es lo mismo que antes; se revisará con el contenido de trazabilidad.
- **d-05:** su checklist §7 punto 13 (buscador de la ficha) y su §13.4 punto 10 (ficha cancelada con resumen parcial) quedan sin objeto con D-2. Anotarlo al cerrar la revisión de d-05.
- **«No se toca»:** intacto. 7 archivos, todos de §6.
