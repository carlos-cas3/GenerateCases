# Issue d-11 — Limpieza de código huérfano: ficha vieja de resultados y restos de Comparación en shared

> **Estado:** ✅ cerrado (2026-12-15; implementado en la rama `issue_d-11`, commit `13e99db`;
> revisado y probado en vivo; redactado 2026-12-15)
> **Rama:** implementado en `issue_d-11` (desde `main`, `aafa4d1`); el documento viaja con la
> rama y no depende de ella.
> **Numeración:** d-11 (reservado en `d-10` §12, `issue_d-10_trazabilidad_radial.md:545`). NO
> consume d-13+ ni d-12 (vista Documentos, pendiente de implementar).
> **Prioridad:** baja-media · **Depende de:** d-10 y d-06 (ambos ✅ cerrados) · **Tipo:** limpieza
> de código muerto sin cambio funcional, sin backend, sin contrato
> **Nota de uso:** la evidencia de §2 se verificó sobre `main` (`e45d5c4`) el 2026-12-15. Quien
> implementa vuelve a correr los `grep` de §7 antes de borrar; si algo no coincide, lo anota en
> §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases en el frontend (convención
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Cierre 2026-12-15:** revisión de código y build/lint conformes (detalle en §13, «Revisión y
> cierre»); prueba manual del responsable en vivo con backend real conforme (vistas, detalle,
> ficha radial y modal de etapa, sin errores en consola).

## 1. Qué hay que hacer (resumen ejecutivo)

Retirar el código que quedó sin consumidores tras d-08/d-10 y d-06, sin tocar nada que tenga
uso:

1. **Grupo A — ficha vieja de `/results/:id` (d-10 O-1):** borrar `ExecutionDetailHeader.tsx`,
   `ExecutionFailureCard.tsx` y `TraceabilityResults.tsx` (400 líneas, cero imports), y los
   restos que quedan muertos al borrarlos en archivos vivos: la función `toExecutionDetail` de
   `history/utils/executionDetail.ts` y los tipos `ExecutionDetail` / `ExecutionFailure` de
   `history/types.ts`. `toExecutionRecord` y el resto de `executionDetail.ts` se conservan
   (están en uso).
2. **Grupo B — restos de Comparación en `shared/` (d-06 §13):** borrar
   `shared/components/DifferenceValue.tsx` y `shared/utils/metricFormat.ts` (156 líneas, cero
   imports; hallazgo que d-06 dejó anotado por tener `shared/**` en su «No se toca»).

No cambia ninguna vista, ruta, comportamiento, contrato ni dependencia. Es solo retiro de
código muerto y de los símbolos que quedarían muertos al retirarlo.

## 2. Contexto del problema (qué hace hoy el código)

### 2.1 Grupo A — ficha antigua de resultados (reservada por d-10)

Archivos huérfanos (ninguno está exportado en `features/history/index.ts:1-14`, que solo
exporta `HistoryPage`, `TraceabilityPage`, `useExecutions`, `HISTORY_STATUS_LABEL`,
`ExecutionRecord` y `splitFileName`):

| Archivo | Líneas | Define |
|---|---|---|
| `frontend/src/features/history/components/ExecutionDetailHeader.tsx` | 75 | `ExecutionDetailHeader` (`:23`) |
| `frontend/src/features/history/components/ExecutionFailureCard.tsx` | 42 | `ExecutionFailureCard` (`:14`) |
| `frontend/src/features/history/components/TraceabilityResults.tsx` | 283 | `TraceabilityResults` (`:273`) |

- **Cero consumidores:** un `grep` de los tres nombres en `frontend/src/**/*.{ts,tsx}` solo
  devuelve sus propias definiciones. No hay import dinámico ni referencia desde rutas/hooks.
- **Cuándo quedaron huérfanos:** d-08 (`2360928`, «Resultados sin «Editar», ficha en blanco»)
  retiró su uso de `TraceabilityPage.tsx` al dejar la ficha en blanco; d-10 (`f205bc1`) montó la
  vista radial con `TraceabilityExplorer` (`features/traceability/**`) y no los reutilizó. Son
  la implementación tabular anterior de la ficha.
- **Decisión ya tomada:** d-10 O-1 (`issue_d-10_trazabilidad_radial.md:463-466`) recomendó no
  borrarlos dentro de d-10 y retirarlos en un d-11 de limpieza; d-10 §12 (`:545-546`) lo dejó
  reservado. Este issue es ese d-11.
- **Restos que quedan muertos al borrarlos (en archivos vivos, a editar con cuidado):**
  - `frontend/src/features/history/utils/executionDetail.ts:20-44`: `toExecutionDetail` no lo
    llama nadie (solo se definía en ese archivo). Su `import { formatDuration }` (`:1`) también
    queda sin uso. `toExecutionRecord` (`:6-18`) **sí está en uso** (`historyService.ts:9,23`)
    y no se toca.
  - `frontend/src/features/history/types.ts:41-57`: `ExecutionFailure` (`:42-48`) y
    `ExecutionDetail` (`:51-57`) solo los usaban los tres componentes muertos y
    `toExecutionDetail`. `ExecutionRecord` y el resto de tipos se quedan.
  - **Fuera de este issue (no tocar):** el export `stageModel` de
    `features/generation/index.ts:17` (definido en `utils/stageDetail.ts:437-445`) solo lo
    consume `TraceabilityResults.tsx:15,241`, pero vive en `features/generation/**` (módulo
    activo que d-01-v4 usa con `stageModelDetail`). Su retiro —y el renombrado del kind público
    `"bars"` a `"counts"`— se difiere a un issue posterior (§12) para no mezclar el borrado con
    código vivo.
- **Los .md históricos que los mencionan** (d-03, d-04, d-01-v4) son registro de su momento y no
  se editan.

### 2.2 Grupo B — restos de Comparación en `shared/` (hallazgo de d-06)

- `frontend/src/shared/components/DifferenceValue.tsx` (104 líneas) y
  `frontend/src/shared/utils/metricFormat.ts` (52 líneas) los consumían `comparison/**` y
  `metrics/**`, features retiradas en d-06 (`ceccd51`). d-06 §13
  (`issue_d-06_quitar_vista_comparacion.md:412`) los dejó anotados como huérfanos porque
  `shared/**` estaba en su «No se toca», y dijo que se podían borrar en un ajuste aparte si el
  responsable lo aprobaba.
- **Cero consumidores actuales:** `grep` de `DifferenceValue`, `metricFormat`,
  `computeDifference`, `formatDelta`, `formatPercentChange` y `getDifferenceTone` en
  `frontend/src/**` solo devuelve esas dos archivos (el componente importa el util; nadie más).
- No hay otros archivos que dependan de ellos (sus imports son MUI y el propio util).

### 2.3 Barrido de comprobación global

Un barrido de los 100 archivos `.ts/.tsx` de `frontend/src` buscando archivos sin ninguna
referencia desde otro archivo da, además de entradas/barrels (`main.tsx`, `vite-env.d.ts`,
`*/index.ts`), exactamente estos cinco archivos: los tres del Grupo A, `DifferenceValue.tsx` y
`metricFormat.ts`. No hay otros componentes huérfanos en `features/` ni en `shared/`.

### 2.4 Por qué importa

- No es un bug de runtime: al no estar importados, no forman parte del grafo de imports del SPA
  ni del bundle; `npm run lint` y `npm run build` están verdes hoy con ellos presentes.
- El coste es de mantenimiento y claridad: conviven dos implementaciones de la ficha de
  resultados (la tabular muerta y la radial viva) y quedan utilidades de una vista retirada que
  pueden inducir a editar código que no se ejecuta o a reutilizar contratos viejos
  (`stageModel`, `ExecutionDetail`).
- El riesgo de retirarlos es bajo: son hojas del grafo de imports, sin consumidores; el único
  borde es editar bien los dos archivos vivos del Grupo A para no dejar imports/tipos muertos.

## 3. Objetivos medibles

1. Los 5 archivos listados en §6 ya no existen en el árbol.
2. `toExecutionDetail` y los tipos `ExecutionDetail` / `ExecutionFailure` ya no existen; las
   búsquedas de §7 en `frontend/src` no devuelven ninguna referencia a ninguno de los símbolos
   retirados (excepto los nombres de ruta `ExecutionDetailRoute`/`executionDetailPath`, que son
   código vivo y no tienen relación).
3. `toExecutionRecord` y el resto de `history/utils/executionDetail.ts`, `history/types.ts` y
   `features/history/index.ts` siguen intactos en lo funcional.
4. `npm run lint` y `npm run build` verdes; la tabla de chunks de `dist` no cambia (los
   archivos retirados no estaban importados).
5. Ninguna ruta/vista se altera: `/`, `/generations`, `/results`, `/results/:id` (explorador
   radial de d-10) y el modal de etapa de d-01-v4 se comportan igual.
6. Diff acotado a los archivos de §6; «No se toca» intacto en `git show --stat`.

## 4. Alcance

**Dentro**

- Borrar `frontend/src/features/history/components/ExecutionDetailHeader.tsx`,
  `ExecutionFailureCard.tsx` y `TraceabilityResults.tsx`.
- Editar `frontend/src/features/history/utils/executionDetail.ts` para quitar
  `toExecutionDetail` y su import de `formatDuration`.
- Editar `frontend/src/features/history/types.ts` para quitar `ExecutionFailure` y
  `ExecutionDetail`.
- Borrar `frontend/src/shared/components/DifferenceValue.tsx` y
  `frontend/src/shared/utils/metricFormat.ts`.
- Este issue (`frontend/docs/issues/issue_d-11_limpieza_componentes_huerfanos.md`).

**Fuera**

- `frontend/src/features/generation/**` (en particular `stageModel` en `index.ts:17` y
  `stageDetail.ts:437-445`, y el `kind: "bars"` de `ResultSection`): cambio posterior (§12).
- Cualquier otro archivo de `features/history/**` (páginas, `HistoryPage`, `TraceabilityPage`,
  `ExecutionHistoryTableCard`, diálogos, hooks, constantes, `historyService`,
  `utils/executionDetail.ts` más allá de lo listado, `types.ts` más allá de lo listado).
- `features/traceability/**`, `app/**` (rutas/redirects), `shared/api/**`, `shared/hooks/**`,
  el resto de `shared/components/**` y `shared/utils/**`.
- Backend, contrato, fixtures, issues históricos (d-03, d-04, d-06, d-10, d-01-v4).

## 5. Diseño

### 5.1 Borrados

- Los tres componentes del Grupo A (archivos completos).
- Los dos archivos del Grupo B (archivos completos).

### 5.2 Ediciones en archivos vivos (mínimas, sin cambio de conducta)

1. `history/utils/executionDetail.ts`:
   - Quitar `export function toExecutionDetail(...)` (líneas 20-44) y su comentario.
   - Quitar el import `formatDuration` (línea 1), que solo usaba esa función.
   - Dejar `import type { ExecutionRecord } from "../types"` (quitar `ExecutionDetail` del
     import).
   - `toExecutionRecord` (líneas 6-18) queda exactamente igual.
2. `history/types.ts`:
   - Quitar los comentarios e interfaces `ExecutionFailure` (41-48) y `ExecutionDetail`
     (50-57); conservar `ExecutionRecord`, filtros, orden y `DownloadedFile`.
3. Verificar con grep (§7) que no quedan referencias antes de compilar.

### 5.3 Lo que se observa y se deja para después

- `stageModel` en `features/generation` queda sin consumidor tras borrar
  `TraceabilityResults`, pero su retiro toca la API pública de una feature viva usada por
  d-01-v4 (`StageDetailDialog` usa `stageModelDetail`); se deja anotado en §12 como issue
  aparte si el responsable quiere estrechar ese contrato.
- `TRACEABILITY_LABEL` sigue en uso por `TraceabilityPage`; no se toca.

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/history/components/ExecutionDetailHeader.tsx` | Borrar (75 líneas) |
| 2 | `frontend/src/features/history/components/ExecutionFailureCard.tsx` | Borrar (42 líneas) |
| 3 | `frontend/src/features/history/components/TraceabilityResults.tsx` | Borrar (283 líneas) |
| 4 | `frontend/src/shared/components/DifferenceValue.tsx` | Borrar (104 líneas; Grupo B) |
| 5 | `frontend/src/shared/utils/metricFormat.ts` | Borrar (52 líneas; Grupo B) |
| 6 | `frontend/src/features/history/utils/executionDetail.ts` | Quitar `toExecutionDetail` y el import `formatDuration`; conservar `toExecutionRecord` |
| 7 | `frontend/src/features/history/types.ts` | Quitar `ExecutionFailure` y `ExecutionDetail` |
| 8 | `frontend/docs/issues/issue_d-11_limpieza_componentes_huerfanos.md` | Este issue: cabecera a 🟡 y §13 al implementar |

**No se toca**

- `frontend/src/features/generation/**` (incluido `stageModel` y el `kind` de `ResultSection`).
- `frontend/src/features/history/pages/**`, `hooks/**`, `services/**`, `constants.ts`,
  `utils/` distinto de `executionDetail.ts`, `index.ts`, el resto de `components/**`.
- `frontend/src/features/traceability/**`, `frontend/src/app/**`, `frontend/src/shared/api/**`,
  `frontend/src/shared/hooks/**`, el resto de `frontend/src/shared/**`.
- Backend, fixtures, `frontend/package.json`, issues históricos.

## 7. Pruebas

No hay runner en el frontend: evidencia = grep + build + lint + humo manual.

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend

# Antes de borrar: confirmar que los 5 archivos siguen sin consumidores (solo deben
# aparecer sus propias definiciones).
grep -rnE "\b(ExecutionDetailHeader|ExecutionFailureCard|TraceabilityResults)\b" src --include='*.ts' --include='*.tsx'
grep -rnE "\b(DifferenceValue|metricFormat|computeDifference|formatDelta|formatPercentChange|getDifferenceTone)\b" src --include='*.ts' --include='*.tsx'

# Después de editar: no deben quedar referencias a símbolos retirados.
grep -rnE "\b(ExecutionDetailHeader|ExecutionFailureCard|TraceabilityResults|toExecutionDetail|ExecutionDetail|ExecutionFailure|DifferenceValue|metricFormat)\b" src --include='*.ts' --include='*.tsx'

npm run lint
npm run build
```

Notas del grep final:

- `ExecutionDetailRoute` y `executionDetailPath` son código vivo y **no** deben aparecer en el
  grep de símbolos retirados: el patrón con `\b` no los captura; si aparecen, revisar el patrón,
  no borrarlos.
- `toExecutionRecord` debe seguir apareciendo en `historyService.ts:9,23` y en
  `history/utils/executionDetail.ts`.

Checklist manual (con `npm run dev` o build + mock de fixtures):

1. `/` (Nueva generación): carga y documento OK.
2. `/generations` y `/generations/:id`: lista, acciones y modal de etapa (`Ver detalle`) sin
   cambios; el modal de etapa (d-01-v4) sigue mostrando Modelo/Parámetros/Configuración.
3. `/results` y `/results/:id`: la ficha muestra el explorador radial (d-10) o sus estados de
   carga/error/404; sin errores de consola.
4. `npm run build` produce la misma tabla de chunks/tamaños que antes del retiro (los archivos
   borrados no estaban importados); si algún chunk cambia de tamaño, investigar antes de cerrar.
5. Ningún archivo del «No se toca» aparece en `git show --stat`.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — ¿Incluir en este issue los restos que quedan muertos (`toExecutionDetail`,
  `ExecutionDetail`, `ExecutionFailure`)?** Recomendado: sí, en la misma pasada (evita dejar
  nuevo código muerto y el diff es pequeño en dos archivos vivos); alternativa: dejar solo los
  borrados y abrir otro issue.
- **O-2 — ¿Incluir el Grupo B (`DifferenceValue.tsx` + `metricFormat.ts`)?** Recomendado: sí,
  verificado sin consumidores y con el antecedente de d-06 §13; alternativa: dejar solo el
  Grupo A (d-10) y anotar el Grupo B para un ajuste posterior.
- **O-3 — ¿Tocar `stageModel` / `kind: "bars"` de generation?** Recomendado: no en este issue;
  va en un issue posterior si el responsable quiere estrechar la API de `features/generation`
  (toca código vivo que usa el modal de d-01-v4).

## 9. Riesgos

- **Falso positivo del barrido:** alguno de los archivos podría usarse mediante import dinámico
  no detectado por `grep`. Mitigación: el comando de §7 y `npm run build` lo delatan (import
  roto = build rojo); verificar también que no hay `import(` con esas rutas.
- **Dejar referencias a medias:** el borrado parcial de tipos/imports produce errores de `tsc`
  en el build; se corrige en el mismo commit antes de cerrar.
- **Confusión con docs históricos:** d-03, d-04, d-06, d-10 y d-01-v4 mencionan estos archivos
  como parte de su registro; no se reescriben (los issues cerrados no se reabren).
- **Alcance creep hacia generation:** `stageModel` queda sin consumidor, pero retirarlo toca
  `features/generation`; se difiere explícitamente (§12) para que este issue siga siendo solo
  historia/shared.
- **Sin runner:** la ausencia de tests del frontend hace que la verificación sea lint + build +
  checklist manual; no hay cobertura automática que pruebe que el borrado no afectó UI.

## 10. Criterios de cierre

- [x] Los 5 archivos de §6 eliminados; `git show --stat` sin archivos fuera de §6.
- [x] `executionDetail.ts` sin `toExecutionDetail` ni import `formatDuration`;
  `toExecutionRecord` intacto; `history/types.ts` sin `ExecutionFailure`/`ExecutionDetail`.
- [x] Greps de §7 sin referencias a símbolos retirados (solo rutas vivas `ExecutionDetailRoute`
  / `executionDetailPath`, que no se tocan).
- [x] `npm run lint` y `npm run build` verdes; chunks de `dist` iguales a los previos (mismos
  tamaños y mismos hashes de contenido).
- [x] Checklist manual §7 corrido (rutas principales y modal de etapa). _En la implementación se
  sustituyó por evidencia de bundle idéntico (§13); cumplido por el responsable en vivo el
  2026-12-15 con backend real y `npm run dev` (§13, «Revisión y cierre»)._
- [x] Cabecera a 🟡 y §13 lleno por quien implementa, con evidencia real y commit/rama.
- [x] Revisión visual del responsable (2026-12-15): `/`, `/generations` y `/generations/:id`
  (modal de etapa), `/results` y `/results/:id` (explorador radial) conformes, sin errores en
  consola; solo él pasa a ✅.

## 11. Referencias

| Tema | Referencia |
|---|---|
| Reserva de d-11 y decisión O-1 | `frontend/docs/issues/issue_d-10_trazabilidad_radial.md:463-466,543-546` |
| Origen del Grupo A (d-08 deja la ficha en blanco) | commit `2360928`; `features/history/pages/TraceabilityPage.tsx` actual usa `TraceabilityExplorer` (d-10, commit `f205bc1`) |
| Archivos Grupo A | `history/components/ExecutionDetailHeader.tsx:1-75` (export `:23`); `ExecutionFailureCard.tsx:1-42` (export `:14`); `TraceabilityResults.tsx:1-283` (export `:273`, uso de `stageModel` `:15,241`) |
| API pública de history | `frontend/src/features/history/index.ts:1-14` |
| Restos en archivos vivos | `history/utils/executionDetail.ts:1-44` (`toExecutionDetail` :20-44; `toExecutionRecord` :6-18 usado en `historyService.ts:9,23`); `history/types.ts:41-57` |
| Grupo B (d-06 §13) | `frontend/docs/issues/issue_d-06_quitar_vista_comparacion.md:412`; `shared/components/DifferenceValue.tsx:1-104`; `shared/utils/metricFormat.ts:1-52` |
| Acoplamiento que queda fuera | `features/generation/index.ts:17` (`stageModel`); `features/generation/utils/stageDetail.ts:437-445`; `StageDetailDialog` usa `stageModelDetail` |
| Sin runner de frontend | `frontend/package.json:6-11` |

## 12. Pendientes para la serie (d-13+; NO en este issue)

- Retirar de `features/generation` el export `stageModel` (hoy solo lo consumía
  `TraceabilityResults`) y decidir si el kind público `"bars"` de `ResultSection` pasa a
  `"counts"`; requiere tocar `stageDetail.ts`/`StageDetailDialog` y validar el modal d-01-v4.
- Revisar si `HISTORY_STATUS_LABEL` exportado en `history/index.ts:11` tiene consumidores fuera
  de la feature (d-06 §13 lo dejó anotado); solo si el responsable pide estrechar el barrel.
- Cualquier otro archivo no importado que aparezca en futuros barridos; este issue solo cubre
  los cinco verificados el 2026-12-15.

## 13. Estado de implementación

**Fecha:** 2026-12-15 · **Rama:** `issue_d-11` (desde `origin/main`, `aafa4d1`) ·
**Commit de código:** `13e99db` (este documento se actualiza en el commit siguiente).
**Decisiones §8:** O-1 sí (restos incluidos), O-2 sí (Grupo B incluido), O-3 no (`stageModel` y
`kind: "bars"` sin tocar).

### Archivos tocados

`git show --stat 13e99db`:

```
 .../history/components/ExecutionDetailHeader.tsx   |  75 ------
 .../history/components/ExecutionFailureCard.tsx    |  42 ---
 .../history/components/TraceabilityResults.tsx     | 283 ---------------------
 frontend/src/features/history/types.ts             |  18 --
 .../src/features/history/utils/executionDetail.ts  |  29 +--
 frontend/src/shared/components/DifferenceValue.tsx | 104 --------
 frontend/src/shared/utils/metricFormat.ts          |  52 ----
 7 files changed, 1 insertion(+), 602 deletions(-)
```

Solo los archivos 1-7 de §6 (más este issue, #8, en el commit de docs). Nada del «No se toca».

### Greps de §7 antes de borrar (sobre `aafa4d1`)

- Grupo A: solo las tres definiciones (`ExecutionDetailHeader.tsx:23`,
  `ExecutionFailureCard.tsx:14`, `TraceabilityResults.tsx:273`).
- Grupo B: solo apariciones dentro de `DifferenceValue.tsx` y `metricFormat.ts` (el componente
  importa el util; nadie más).
- `import(` dinámico con esas rutas: ninguno.
- Tamaños: 75 / 42 / 283 / 104 / 52 líneas, como en §6.
- Dependencias de los borrados (`BaseCard`, `formatDateTime`, `StatusChip`,
  `TRACEABILITY_LABEL`, `formatDuration`): siguen con consumidores tras el borrado (8, 8, 7, 2 y
  3 archivos respectivamente), así que no aparece ningún huérfano nuevo.

**Coincidencia con §2:** sin discrepancias. Solo dos precisiones que no cambian el alcance:

1. `stageModel` está definido en `generation/utils/stageDetail.ts:441`, dentro del rango
   `:437-445` que citan §2/§11. No se tocó (O-3).
2. `ExecutionDetail` (`history/types.ts:51-57`, comentario en `:50`) incluye además de `failure`
   los campos `cancelledAt` y `durationLabel`. Se borró la interfaz completa según §5.2; ningún
   archivo vivo los usaba a través de este tipo.

### Grep de §7 después de editar

```
grep -rnE "\b(ExecutionDetailHeader|ExecutionFailureCard|TraceabilityResults|toExecutionDetail|ExecutionDetail|ExecutionFailure|DifferenceValue|metricFormat)\b" src --include='*.ts' --include='*.tsx'
(sin resultados)
```

`toExecutionRecord` sigue en `historyService.ts:9,23` y en `history/utils/executionDetail.ts:5`.

### `npm run lint`

```
> generatecases@0.0.0 lint
> eslint .
```

(exit 0, sin avisos ni errores).

### `npm run build`

```
> generatecases@0.0.0 build
> tsc -b && vite build

vite v8.3.4 building client environment for production...
transforming...
✓ 812 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.65 kB │ gzip:   0.35 kB
dist/assets/traceability-2lQ3D9LQ.css          17.41 kB │ gzip:   3.67 kB
dist/assets/textSearch-DH7MpOtE.js              0.21 kB │ gzip:   0.18 kB
dist/assets/HistoryRoute-DxA_OPae.js            0.23 kB │ gzip:   0.19 kB
dist/assets/ExecutionDetailRoute-C7NF0Pou.js    0.28 kB │ gzip:   0.22 kB
dist/assets/ExecutionRoute-tDmaohPF.js          0.32 kB │ gzip:   0.24 kB
dist/assets/rolldown-runtime-WkwZ5CU-.js        0.59 kB │ gzip:   0.36 kB
dist/assets/stageProgress-8W8taC1j.js           8.93 kB │ gzip:   3.77 kB
dist/assets/browser-COvFJyPI.js                 9.29 kB │ gzip:   4.66 kB
dist/assets/GenerationsRoute-C5Kl_-sH.js       14.41 kB │ gzip:   5.33 kB
dist/assets/history-BOPYnxcP.js                21.22 kB │ gzip:   7.21 kB
dist/assets/index-CAWJZ9Uf.js                  26.85 kB │ gzip:   9.84 kB
dist/assets/generation-DAN5sn1a.js             31.41 kB │ gzip:   9.82 kB
dist/assets/vendor-react-BHoNP8NK.js          312.54 kB │ gzip:  98.70 kB
dist/assets/vendor-mui-BewO5n4g.js            368.62 kB │ gzip: 113.50 kB
dist/assets/traceability-BwzvVcwg.js          483.65 kB │ gzip: 153.49 kB

✓ built in 1.38s
```

**Comparación de chunks:** la tabla de `dist` es idéntica a la del build previo al borrado sobre
`aafa4d1`, incluidos los nombres con hash de contenido (`history-BOPYnxcP.js`,
`index-CAWJZ9Uf.js`, `generation-DAN5sn1a.js`, `traceability-BwzvVcwg.js`, …). Confirma que
ningún archivo retirado entraba en el bundle y que la conducta de `/`, `/generations`,
`/results` y `/results/:id` no puede haber cambiado.

### Revisión y cierre (2026-12-15)

- **Alcance:** diff de la rama contra `origin/main` (`aafa4d1`, también merge-base) = solo los 8
  archivos de §6 (5 borrados + 2 ediciones + este issue); `git show --stat 13e99db` = 7 archivos.
  «No se toca» intacto: diff vacío en `features/generation`, `features/traceability`, `app`,
  `shared/api` y `shared/hooks`.
- **Greps de §7** re-ejecutados en la revisión: sin resultados; `toExecutionRecord` sigue en
  `historyService.ts:9,23` y `history/utils/executionDetail.ts:5`; sin imports dinámicos.
- **Build y lint:** re-ejecutados en la revisión; verdes (lint exit 0; build 812 módulos con la
  misma tabla de chunks y hashes declarada arriba).
- **Prueba manual del responsable (2026-12-15, backend local en :8000 + `npm run dev`):** `/`,
  `/generations`, `/generations/:id` con modal de etapa (§7.2), `/results` y `/results/:id`
  (explorador radial, §7.3) conformes; sin errores en consola. §7 completo cumplido.
- **Cierre:** cabecera a ✅. `stageModel` sigue sin consumidor en `features/generation` por O-3
  (§12).
