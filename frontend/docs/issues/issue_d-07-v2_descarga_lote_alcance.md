# Issue d-07-v2 — Descarga en lote: alcance visible por sección con contador resumido X/Y

> **Estado:** ✅ cerrado (2026-12-15; revisión de cierre del agente + revisión manual del responsable). Ver §13.
> **Rama:** la documentación vive en `issue_d-01-docs` (provisional, empujada a
> `origin/issue_d-01-docs`; el responsable la fusionará en `issue_d-01`). El commit base
> `6348bff` trae las cabeceras ✅ de d-06…d-09, este issue y d-01-v4; `0d474b4` añade d-12.
> El código de esta rama es idéntico al de `issue_d-01` (`501fbfe`). Implementar sobre
> `issue_d-01-docs` (o una rama que la incluya) con el commit de implementación encima; el
> commit base de documentación ya existe, no se rehace (§7.1).
> **Numeración:** d-07-v2 es la segunda iteración del ajuste de descarga de d-07 (cerrado
> ✅ en la revisión de 2026-12-14). NO consume d-11 (reservado en `d-10` §12 para la
> limpieza de componentes huérfanos) ni d-12 (vista Documentos, redactado en esta misma
> rama). Comprobado el 2026-12-14 en todas las ramas remotas: no
> existe d-07-v2. Relacionado: issue GitHub **#92** («Agregar que al descargar cada etapa
> si están en diferentes poder diferenciar las descargas cuando sea múltiple»), mismo
> pedido; este issue lo cubre y puede enlazarse al cerrar.
> **Prioridad:** media · **Depende de:** d-07 (✅ cerrado; define la unión y la descarga
> honesta) y d-05 (modal de descarga). No depende de backend.
> **Tipo:** presentación (sin backend; sin cambios en el ZIP ni en la lógica de datos)
> **Nota de uso:** §2 es la recolección hecha al redactar (refs verificadas sobre la base
> `501fbfe`, código idéntico al de esta rama, el 2026-12-14). Quien implementa contrasta §2
> con el árbol
> vivo antes de tocar; si algo no coincide, lo anota en §13 y lo consulta, no lo corrige en
> silencio. Sin sistema de fases (convención del frontend, 2026-12-10): el estado
> 🔲/🟡/✅ vive solo en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

En el modal de **Descargar** (Historial de generaciones y pipeline), hacer explícito a qué
etapas llegó cada generación sin llenar el modal de información cuando se descargan muchas:

1. **Se mantiene la variante A:** el checklist sigue ofreciendo la unión de secciones
   alcanzadas por al menos una generación seleccionada (Configuración + etapas alcanzadas).
   No se cambia a intersección ni se toca el ZIP: `generationFiles` ya escribe en cada
   carpeta solo las etapas que alcanzó su generación y lo anota en
   `manifest.includedSections`.
2. **Cobertura por sección con contador resumido «X/Y»:** en cada sección que **no**
   tienen todas las generaciones seleccionadas se muestra, en texto secundario discreto,
   `X/Y` (X = generaciones de la selección que incluyen esa etapa; Y = total de
   seleccionadas). Las secciones que tienen todas no llevan contador.
3. **Solo cuando hay mezcla de alcances:** si todas las seleccionadas llegaron a las mismas
   etapas (`hasMixedReach` es falso), no aparece ningún contador y el modal queda igual que
   hoy. Si todas tienen lo mismo, nada cambia.
4. **La lista de generaciones no se toca:** sigue mostrando hasta 5 nombres con fecha y
   «y N más…»; no se añaden etiquetas ni chips por generación en la lista.
5. **Texto de apoyo breve:** la nota actual del modal explica que cada carpeta incluye solo
   lo que alcanzó su generación y que `X/Y` es cuántas generaciones incluyen esa etapa.
6. El **estilo visual fino** del contador (tipografía, color, posición exacta) queda a
   criterio del implementador: debe integrarse como texto secundario discreto, sin chips
   ni etiquetas de color; el contenido mínimo obligatorio es `X/Y`.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre la base `501fbfe` (código idéntico en `issue_d-01` y `issue_d-01-docs`) el 2026-12-14.

- **El modal** (`features/generation/components/GenerationDownloadDialog.tsx`):
  - Lista de generaciones a descargar: nombres + fecha, hasta `MAX_LISTED = 5` y luego «y
    N más…» (`:21`, `:90-104`). No dice a qué etapas llegó cada una.
  - Secciones: `exportSections(generations)` (`generationExport.ts:31-40`) devuelve
    «Configuración de la generación» + la unión ordenada de las etapas alcanzadas por al
    menos una generación (`reachedStages`: estado distinto de `pending`,
    `generationExport.ts:20-23`). El checklist las pinta todas marcadas por defecto
    (`GenerationDownloadDialog.tsx:127-142`, maestro «Todo» en `:114-126`).
  - Nota actual (`:145-154`): «Solo se ofrecen las etapas hasta donde llegó cada
    generación; las etapas en espera quedan fuera del ZIP.» y, si
    `hasMixedReach(generations)` (`generationExport.ts:43-46`), añade «Las generaciones
    elegidas llegaron a etapas distintas: cada carpeta incluye solo las suyas.». No hay
    ninguna marca de cuántas generaciones tienen cada sección.
  - El problema que reportó el responsable: al seleccionar generaciones con alcances
    distintos, la lista de secciones (unión P1–P6, todo marcado) hace parecer que todas
    tienen la etapa más alta; el aviso de letra pequeña es fácil de pasar por alto. Está
    también el issue GitHub #92.
- **Por qué las marcas por generación no sirven para lotes grandes:** con 2–3 generaciones
  se podría anotar el alcance junto a cada nombre, pero la lista solo muestra 5 y resume el
  resto en «y N más…»; con 12 o 100 generaciones (la selección puede llegar a 100) esas
  etiquetas se acumulan, no caben y convierten el modal en ruido. Un contador por sección
  ocupa un ancho fijo por fila (máximo 7 filas: Configuración + P1…P6) y no crece con N.
- **El ZIP ya es correcto** (`generationExport.ts:94-121`): `generationFiles` usa
  `reachedStages` por generación (`:97`) y escribe `includedSections` con lo que realmente
  se incluyó en esa carpeta (`:111`); una generación en cola solo lleva configuración y
  manifest; nunca hay `pN.json` de etapas `pending`. Este issue no cambia esa lógica ni
  `buildGenerationsZip` (`:125-131`) ni `useGenerationDownload`.
- **Datos disponibles para el contador:** cada `Generation` ya trae sus `stages` visibles
  con `status` (mapeadas en `generationMappers.ts:98-99` con `visibleStages`, P7 fuera),
  y `reachedStages`/`exportSections` ya calculan la unión. Basta contar, por `id` de
  sección, en cuántas generaciones está presente.
- **Fixtures con alcances distintos para probar:** `generation-completed-clustering.json`
  (P1–P6), `generation-failed-p4.json` (P1–P3 completed, P4 failed, P5–P6 pending),
  `generation-completed-no-clustering.json` (P1, P2, P5, P6; P3/P4 `skipped` → alcanzadas
  igual: `isReachedStage` es `status !== "pending"`), `generation-queued.json` (todo
  `pending`). Para lotes grandes se pueden duplicar los fixtures con ids distintos en el
  mock de la revisión.
- **Selección:** en el Historial, la selección puede ser hasta 100 generaciones; el modal
  recibe `generations` ya cargadas completas (con `stages`), no vuelve a pedir nada para la
  cobertura.

## 3. Objetivos medibles

1. En una selección con alcances mixtos, cada sección cuyo contador `X` sea menor que `Y`
   muestra `X/Y` (p. ej. `1/2`, `10/12`, `7/12`); las secciones con `X = Y` no muestran
   contador; si todas las generaciones tienen exactamente las mismas secciones alcanzadas,
   no se muestra ningún contador (igual que hoy).
2. Los contadores son exactos para cualquier N (1…100) y cualquier combinación de
   estados: `X` = número de generaciones seleccionadas cuyas `stages` incluyen esa etapa
   como alcanzada; `Y` = `generations.length`. Configuración (sección `config`) no lleva
   contador.
3. La lista de generaciones y su comportamiento no cambian (nombres + fecha, hasta
  `MAX_LISTED = 5` + «y N más…»); no se añaden etiquetas por generación.
4. La lógica del ZIP no cambia: cada carpeta sigue incluyendo solo sus etapas alcanzadas y
   `manifest.includedSections` coincide con lo escrito; el checklist y «Todo» se comportan
   igual (marcar/desmarcar, indeterminado de «Todo», confirmar deshabilitado sin
   secciones).
5. La nota del modal explica en una frase qué significa `X/Y` (cuántas generaciones incluyen
   la etapa) y mantiene la explicación de que cada carpeta lleva solo lo que alcanzó su
   generación.
6. `npm run lint` y `npm run build` verdes.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/components/GenerationDownloadDialog.tsx` (contador
  `X/Y` por sección y ajuste del texto de apoyo).
- `frontend/src/features/generation/utils/generationExport.ts` (helper puro de cobertura
  por sección; las funciones existentes no cambian de comportamiento).
- Este issue (`frontend/docs/issues/issue_d-07-v2_descarga_lote_alcance.md`).

**Fuera**

- `generationFiles`, `buildGenerationsZip`, `zipFileName`, `exportSections`,
  `hasMixedReach`, `reachedStages` (se usan tal cual; si se añade un helper nuevo es
  aditivo).
- `hooks/useGenerationDownload.ts`, `GenerationsPage.tsx`, `GenerationListCard.tsx`,
  selección, descarga simulada de Resultados, `history/**`, `ExecutionPage.tsx`.
- Backend, contrato, fixtures, issues d-05/d-07 (cerrados; no se reabren).

## 5. Diseño

### 5.1 Cálculo de la cobertura

- Añadir en `generationExport.ts` una función pura, p. ej.:

  `export function exportSectionCounts(generations: Generation[]): Record<string, number>`

  que devuelva, para cada `id` de sección que aparece en `exportSections(generations)`,
  cuántas generaciones la incluyen:
  - `CONFIG_SECTION` (`config`) → `generations.length` (la configuración va siempre en
    todas las carpetas; no se muestra contador).
  - Para cada etapa: cuenta generaciones donde
    `reachedStages(generation).some((stage) => stage.id === id)`.
  - Orden/claves: puede devolver un `Map` o un objeto; lo importante es que el modal no
    recalcule la regla de «alcanzada» por su cuenta (usar `reachedStages`/`isReachedStage`).
- La regla de visibilidad del contador es una sola:
  `mostrar = id !== CONFIG_SECTION && counts[id] < generations.length`.
  Si no hay mezcla de alcances, todos los contadores de etapa son `Y` y no se muestra
  ninguno (no hace falta consultar `hasMixedReach`, aunque puede usarse como atajo).

### 5.2 Presentación en el modal

- La lista `generations.slice(0, MAX_LISTED)` + «y N más…» queda igual que hoy
  (`GenerationDownloadDialog.tsx:90-104`): sin etiquetas ni texto de alcance por fila.
- En cada fila de sección del checklist (`:127-142`), cuando corresponda mostrar contador,
  añadir un texto secundario discreto a la derecha de la etiqueta con `X/Y` (p. ej.
  `1/2`, `10/12`). Debe leerse como parte de esa fila (mismo `FormControlLabel`), con
  tamaño menor y color secundario del tema; sin `Chip`, sin fondo de color, sin iconos.
  El detalle de alineación/tipografía queda a criterio del implementador (O-2).
- «Todo» y «Configuración de la generación» no llevan contador. El contador no cambia el
  estado marcado/desmarcado ni el orden de las secciones.
- Se conserva el comportamiento actual de que cada sección se ofrece una sola vez (unión)
  y las etapas en espera no se ofrecen.

### 5.3 Texto de apoyo

- Mantener la primera nota actual:
  «Solo se ofrecen las etapas hasta donde llegó cada generación; las etapas en espera
  quedan fuera del ZIP.».
- Sustituir/ampliar la frase de alcance mixto (`:148-149`) por una que explique el
  contador, por ejemplo:
  «Las generaciones elegidas llegaron a etapas distintas: cada carpeta incluye solo las
  suyas. Junto a una etapa, X/Y indica cuántas generaciones de la selección la incluyen.».
- La frase debe ser corta y en español; si el implementador encuentra una redacción más
  breve que conserve las dos ideas (carpeta por generación + significado de X/Y), puede
  usarla y anotarlo en §13. No añadir párrafos nuevos largos.
- Aplicar el mismo criterio en todas las aperturas del modal (Historial y pipeline usan
  el mismo componente `GenerationDownloadDialog`; no hay textos duplicados por vista).

### 5.4 Decisiones cerradas (responsable, 2026-12-14)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se queda la variante A: unión de secciones alcanzadas en un solo clic; no se cambia a intersección ni se toca el ZIP. | Cerrada (responsable) |
| D-2 | La cobertura se muestra con un contador resumido `X/Y` (generaciones que incluyen la sección / total seleccionado) en vez de «solo en X de Y» o nombres de generaciones. | Cerrada (responsable) |
| D-3 | El contador aparece solo en secciones incompletas y solo si hay alcances mixtos; con alcance uniforme el modal queda igual que hoy. | Cerrada (responsable) |
| D-4 | No se añaden etiquetas ni chips por generación en la lista; la lista queda como hoy. | Cerrada (responsable) |
| D-5 | El estilo visual fino del contador (tipografía, color, posición) queda a criterio del implementador, como texto secundario discreto y sin etiquetas de color. | Cerrada (responsable) |
| D-6 | No se modifica la lógica de generación del ZIP ni los archivos que produce; solo presentación del modal y texto de apoyo. | Cerrada (responsable) |

### 5.5 Ejemplos de contadores esperados

Con las fixtures (una generación completada con clustering = P1–P6; una fallida en P4 =
P1–P4):

| Selección | Contadores visibles |
|---|---|
| 1 generación (cualquiera) | Ninguno (sin mezcla; `X/Y` no aporta) |
| completada + fallida P4 (Y=2) | `P5 — … 1/2` · `P6 — … 1/2`; P1–P4 y Configuración sin contador |
| 12 generaciones: 7 completas, 3 fallidas en P4, 2 fallidas en P2 (Y=12) | P3 10/12 · P4 10/12 · P5 7/12 · P6 7/12; P1, P2 y Configuración sin contador |
| 2 generaciones con el mismo alcance | Ninguno |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/GenerationDownloadDialog.tsx` | Calcular la cobertura con el helper y pintar `X/Y` en las secciones incompletas; ajustar la nota de apoyo (D-3, D-5); sin tocar lista, «Todo» ni acciones |
| 2 | `frontend/src/features/generation/utils/generationExport.ts` | Añadir el helper puro de conteo por sección (`exportSectionCounts`, nombre orientativo); funciones existentes intactas |
| 3 | `frontend/docs/issues/issue_d-07-v2_descarga_lote_alcance.md` | Este issue: cabecera a 🟡 y §13 al implementar |

**No se toca**

- `generationFiles`, `buildGenerationsZip`, `zipFileName`, `exportSections`,
  `hasMixedReach`, `reachedStages`, `documentSlug` y el formato del ZIP.
- `hooks/useGenerationDownload.ts`, `hooks/useGenerationDownload`/servicios, la selección
  de `GenerationsPage.tsx` y las acciones de `GenerationListCard.tsx`.
- `StageDetailDialog.tsx`, `stageDetail.ts` (son de d-01-v4), `history/**`, `app/**`,
  `shared/**`, `backend/**`, `backend/docs/**`, `.env`, fixtures.
- Los issues d-05 y d-07 (cerrados; no se reabren).

## 7. Pruebas

No hay runner en el frontend: evidencia = build + lint + checklist manual.

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
```

Checklist manual (con los fixtures y un mock de solo lectura, o backend local):

1. **Una generación:** abrir Descargar con una sola generación; el modal es igual al
   actual, sin ningún `X/Y`; las secciones y «Todo» funcionan igual.
2. **Dos con alcance mixto (completada + fallida P4):** el modal muestra `1/2` en P5 y P6
   (en texto secundario, sin chip de color); P1–P4 y Configuración sin contador; la lista
   mantiene nombres + fecha y el enlace de «y N más…» cuando aplique.
3. **Lote grande (12):** 7 completas, 3 fallidas en P4 y 2 fallidas en P2 (clones de
   fixtures con ids distintos) → P3 10/12, P4 10/12, P5 7/12, P6 7/12; P1/P2 sin contador;
   la lista muestra 5 nombres + «y 7 más…»; el ancho de las filas no crece con N.
4. **Alcance uniforme (2 completadas o 2 fallidas P4):** ningún contador; modal igual al
   de hoy.
5. **Selección con solo Configuración (en cola):** el checklist solo tiene «Configuración
   de la generación»; sin contadores; descarga correcta (manifest + configuracion).
6. **Interacción:** marcar/desmarcar secciones, «Todo» (marcado / indeterminado /
   desmarcado), confirmar deshabilitado si no hay secciones; «Descargar ZIP» genera el
   archivo; abrir el ZIP y comprobar que la carpeta de la fallida en P4 no tiene `p5.json`
   ni `p6.json` y que su `manifest.includedSections` coincide con lo escrito (la lógica ya
   existía; confirmar que no se rompió).
7. **Texto de apoyo:** la nota explica `X/Y` y «cada carpeta incluye solo lo que alcanzó su
   generación»; no hay textos largos añadidos; el modal se ve bien a 1366×768 y 390×800.
8. **Regresión:** el modal se abre igual desde el Historial de generaciones y desde el
   pipeline; Escape/Cancelar cierran; error de preparación del ZIP muestra el Alert de
   siempre; sin errores de consola; `npm run lint` y `npm run build` verdes y chunks
   anotados en §13.

### 7.1 Orden de trabajo y de commits

1. **Documentación ya commiteada en esta rama:** `6348bff` (cabeceras ✅ de d-06…d-09,
   este issue y d-01-v4) y `0d474b4` (d-12, de otra pasada). No crear otro commit base ni
   tocar esos .md, salvo este issue al pasar a 🟡 y llenar §13.
2. **Implementación d-07-v2 en commit propio** (o sub-commits que compilen), encima de
   `0d474b4`. `git show --stat` debe poder compararse contra §6/«No se toca».
3. **d-01-v4 va en commit aparte** (`StageDetailDialog.tsx`, `stageDetail.ts`; no se
   solapa con este issue). El orden entre ambos es indiferente, pero no se mezclan.

## 8. Decisiones abiertas

- **O-1 — Dónde vive el conteo.** Recomendado: función pura
  `exportSectionCounts(generations)` en `generationExport.ts` (cerca de `exportSections` y
  `hasMixedReach`, testable y reutilizable); alternativa: calcularlo dentro del modal con
  `reachedStages`. Anotar en §13.
- **O-2 — Posición y formato del `X/Y`.** Recomendado: a la derecha de la etiqueta de la
  sección, en texto secundario de tamaño 12 px y números tabulares; alternativa: detrás
  de la etiqueta separado por un punto. Cualquier opción legible y discreta vale.
- **O-3 — Mostrar también `Y/Y` en las secciones completas.** Recomendado: no (añade
  ruido y no aporta); solo se muestra cuando `X < Y`. Si el responsable pidiera verlo en
  todas, sería cambiar la condición de visibilidad.

## 9. Riesgos

- **Contar mal las etapas alcanzadas:** usar `reachedStages`/`isReachedStage`
  (`status !== "pending"`), no `status === "completed"`: una etapa `failed`, `skipped` o
  `cancelled` también se alcanzó y su sección se ofrece. Reutilizar la función existente
  evita divergencias.
- **P7 oculta:** las `stages` de `Generation` ya vienen sin P7 (`visibleStages` en
  `generationMappers.ts:98-99`); no inventar una etapa más ni contar `p7`.
- **Romper el ZIP:** el cambio es solo presentación; no tocar `generationFiles` ni el
  orden de `includedIds`. Verificar con un ZIP real de un lote mixto (checklist 6).
- **Volver a introducir etiquetas por generación:** el diseño escalable es el contador por
  sección; no añadir chips ni texto por fila en la lista aunque se vea con 2 generaciones.
- **Contadores con selecciones grandes:** el cálculo es O(secciones × N) con N ≤ 100, sin
  peticiones nuevas; si se memoiza, hacerlo por `generations` (referencia) para no
  recalcular en cada render.
- **Accesibilidad:** el contador debe leerse como parte de la etiqueta de la sección
  (`FormControlLabel`); si se pinta con `aria-hidden` se perdería para lector de pantalla;
  comprobar que el nombre accesible incluye el texto `X/Y` o una descripción equivalente.
- **No hay runner:** la evidencia es build + lint + checklist manual; anotar resultados
  reales en §13.

## 10. Criterios de cierre

- [ ] Objetivos §3 (1-6) verificados; evidencia en §13.
- [ ] `npm run lint` y `npm run build` verdes; salida real y chunks en §13.
- [ ] Diff acotado a §6; «No se toca» intacto (`git show --stat`).
- [ ] Checklist §7 corrido con 2 y 12 generaciones y con alcance uniforme; ZIP de lote
      mixto verificado (sin `pN.json` de etapas en espera).
- [ ] Cabecera a 🟡 y §13 lleno (quien implementa), con el commit/rama entregado para
      revisión (si trabaja en otra máquina, commit y push antes de devolver).
- [ ] Revisión visual del responsable; solo él pasa a ✅ (nadie cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Modal y lista | `features/generation/components/GenerationDownloadDialog.tsx:19-21,50-56,90-104` |
| Checklist y notas | `GenerationDownloadDialog.tsx:114-154` |
| Unión y alcanzadas | `features/generation/utils/generationExport.ts:20-46` |
| ZIP por generación | `generationExport.ts:94-121` (`includedSections` en `:111`), `:125-131` |
| Mapeo de etapas | `features/generation/services/generationMappers.ts:98-99` (`mapStages` + `visibleStages`) |
| Ocultar P7 | `features/generation/utils/stageVisibility.ts:1-6` |
| Fixtures de alcance | `features/generation/__fixtures__/generation-completed-clustering.json`, `generation-failed-p4.json`, `generation-completed-no-clustering.json`, `generation-queued.json` |
| Issue relacionado | GitHub #92 «Agregar que al descargar cada etapa si están en diferentes poder diferenciar las descargas cuando sea múltiple» |
| Sin runner | `frontend/package.json:6-11` |

## 12. Pendientes para la serie (d-13+; NO en este issue)

- Si más adelante se pide un resumen de alcance del lote (p. ej. «7 hasta P6 · 3 hasta P4 ·
  2 hasta P2»), va como issue nuevo; este issue solo añade el contador por sección.
- Un runner de pruebas del frontend (si se decide) es ajeno a este issue.
- Cualquier cambio en la descarga simulada de Resultados (`downloadMocks.ts`) o en la
  descarga real del backend está fuera de alcance.

## 13. Estado de implementación

<!-- Lo llena quien implementa: cabecera a 🟡, checklist marcado, evidencia real
(build/lint, checklist §7) y desviaciones. Sin implementar: 🔲 redactado el 2026-12-14. -->

**Estado:** 🟡 implementado el 2026-12-14 sobre `issue_d-01-docs`, en commit propio
`feat(frontend): d-07-v2 …` encima del de d-01-v4 (sin mezclar archivos). Falta la
revisión visual del responsable (§10).

### 13.1 Contraste de §2 con el árbol vivo

Refs de §2 y §11 coinciden (`GenerationDownloadDialog.tsx:21,90-104,114-154`;
`generationExport.ts:20-46`). Sin discrepancias.

### 13.2 Qué se hizo

- **O-1:** helper puro `exportSectionCounts(generations)` en `generationExport.ts`
  (aditivo). Recorre `exportSections` y cuenta con `reachedStages`; `config` = `Y`. Las
  funciones existentes no cambian.
- **Modal:** `counts` memoizado por `generations`; regla única
  `id !== CONFIG_SECTION && counts[id] < Y` → `X/Y` dentro del mismo `Typography` de la
  etiqueta del `FormControlLabel` (forma parte del nombre accesible), `ml: 1`, 12 px,
  `text.secondary`, números tabulares, `title` «Incluida en X de Y generaciones». Sin
  chips, fondos ni iconos. La lista de generaciones, «Todo», el checklist y las acciones
  no cambian.
- **O-2:** a la derecha de la etiqueta (recomendado). **O-3:** solo cuando `X < Y`.
- **Texto de apoyo:** la primera nota se mantiene; con alcance mixto se añade la redacción
  propuesta en §5.3: «Las generaciones elegidas llegaron a etapas distintas: cada carpeta
  incluye solo las suyas. Junto a una etapa, X/Y indica cuántas generaciones de la
  selección la incluyen.».

### 13.3 Evidencia de los contadores (función pura sobre los fixtures)

Script ad hoc fuera del repo (Node 22 `--experimental-strip-types` sobre una copia de
`generationExport.ts`; P7 filtrada como `visibleStages`; «fallida en P2» = clon de la
completada con P1 `completed`, P2 `failed` y el resto `pending`):

| Selección | Contadores |
|---|---|
| 1 completada / 1 fallida P4 | ninguno |
| completada + fallida P4 (Y=2) | P5 1/2 · P6 1/2 |
| 12: 7 completas, 3 fallidas P4, 2 fallidas P2 | P3 10/12 · P4 10/12 · P5 7/12 · P6 7/12 |
| 2 completadas / 2 fallidas P4 | ninguno |
| en cola | ninguno (solo «Configuración de la generación») |
| completada + sin clustering | ninguno (P3/P4 `skipped` cuentan como alcanzadas) |
| completada + en cola | P1…P6 1/2 |

Coincide con §5.5.

### 13.4 Build y lint (salida real, 2026-12-14)

```
> eslint .                      (sin errores ni avisos)
> tsc -b && vite build
✓ 797 modules transformed.
dist/assets/GenerationsRoute-*.js              14.41 kB │ gzip:   5.32 kB
dist/assets/generation-*.js                    31.41 kB │ gzip:   9.81 kB
✓ built
```

### 13.5 Checklist §7

- [x] 1–5 contadores y casos de selección: verificados sobre la función pura (§13.3).
- [x] Lint + build verdes.
- [ ] 6 ZIP real de lote mixto, 7 vista a 1366×768 / 390×800 y 8 regresión en navegador:
      **no corridos en navegador** en esta sesión. La lógica del ZIP
      (`generationFiles`, `buildGenerationsZip`) no se tocó. Quedan para la revisión visual
      del responsable.

### 13.6 Diff

`git show --stat` del commit: `GenerationDownloadDialog.tsx`, `generationExport.ts` y este
issue. «No se toca» intacto (ZIP, hook, páginas, d-01-v4, history, fixtures, backend).
