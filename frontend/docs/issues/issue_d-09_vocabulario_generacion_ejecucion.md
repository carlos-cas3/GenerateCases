# Issue d-09 — Vocabulario visible: unificar «generación» y «ejecución»

> **Estado:** 🔲 redactado (2026-12-14; programación por decidir)
> **Rama:** escrito sobre `issue_d-01` (HEAD `feb0d3f`), junto a d-06, d-07 y d-08; implementar
> en esta misma rama (un solo `git pull` para la serie). La rama no se asume: confirmar con
> `git branch -r --contains <commit>`.
> **Numeración:** d-08/d-09 de la tanda actual; comprobado el 2026-12-14 en todas las ramas
> remotas: no existe d-06…d-09. NO consume d-02 (reservado por `issue-innecestext`).
> **Prioridad:** baja-media (cosmético, transversal) · **Depende de:** d-06, d-07 y d-08
> (tocan los mismos textos/archivos; ejecutar **último**, en orden). · **Tipo:** presentación
> (solo textos; sin backend, sin lógica)
> **Nota de uso:** refs verificadas sobre `issue_d-01` HEAD `feb0d3f` el 2026-12-14. Como
> d-06…d-08 se implementan antes, algunos números de línea de `history/**` y
> `features/generation/**` se habrán desplazado y ciertos textos ya no existirán (p. ej.
> «compáralas» en d-06, «Editar» en d-08): localizar cada cadena con grep por su texto, no
> por el número; los archivos son los mismos. Si algo no coincide, anotarlo en §13 y
> consultarlo. Sin sistema de fases (convención del frontend, 2026-12-10): el estado vive en
> esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

La UI llama a la misma entidad de dos maneras: **«generación/generaciones»** (Nueva
generación, Historial de generaciones, «Cancelar esta generación», «Generación eliminada»…)
y **«ejecución/ejecuciones»** (tabla «Ejecuciones» de Resultados, «Ejecuciones recientes»,
«Ver ejecución», «Ejecución no disponible», «Eliminar ejecución», «No existe una ejecución…»,
etc.). El responsable lo ve como redundancia/confusión y pide unificarlo.

- Se unifica el sustantivo visible de la entidad a **«generación/generaciones»** en toda la
  presentación (títulos, subtítulos, botones, tooltips, aria-labels, encabezados de tabla,
  diálogos, snackbars, errores de UI y el `.txt` de la descarga simulada).
- Las **etiquetas de estado** «En espera» y «En ejecución» se conservan (describen el estado
  `in_progress`, no nombran la entidad).
- No se tocan backend, contrato, rutas, identificadores internos (`ExecutionPage`,
  `ExecutionRecord`, `executionId`, `useExecutions`…), ni se renombran archivos.
- Sin cambios de comportamiento ni de diseño: solo textos.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (HEAD `feb0d3f`) el 2026-12-14.

### 2.1 Dos nombres para el mismo objeto

- El modelo del backend es `Generation` (`backend/ai_service/schemas/generations.py`) y las
  vistas/navegación dicen «Nueva generación», «Historial de generaciones», «Cancelada»,
  «Generación eliminada»… Pero en Resultados, Inicio y el pipeline aparecen «ejecución /
  ejecuciones» para el mismo objeto `Generation` (`Generation`/`GenerationDto` →
  `ExecutionRecord` en la UI). No hay diferencia funcional: es el mismo registro; solo cambia
  la palabra.
- Recuento al redactar: más de 30 cadenas visibles con «ejecución/ejecuciones» repartidas
  en 17 archivos de `frontend/src` (tabla completa en §5.2). Ejemplos: título de la tarjeta y
  `aria-label` «Ejecuciones» en Resultados, «Ejecuciones recientes» en Inicio, «Ver
  ejecución», «Iniciando ejecución…», «Ejecución no disponible», «No se pudo cargar la
  ejecución», «Error en la ejecución», «Eliminar ejecución(es)», «No se encontraron
  ejecuciones para descargar.», «Filtros de ejecuciones», «Disponible solo con una ejecución
  a la vez», el texto del `.txt` simulado (`Ejecución: <id>`, `ejecuciones_N_documentos.txt`).
- El título de la ficha `/results/:id` queda en «Trazabilidad de los resultados» por decisión
  de d-08; no contiene «ejecución» y aquí solo se comprueba que no reaparezca.

### 2.2 Lo que se conserva: estados `En espera` / `En ejecución`

- `statusConfig.ts` define `in_progress: { label: 'En ejecución', tone: 'primary' }`
  (`shared/components/statusConfig.ts:14`) y la opción de filtro «En ejecución» (`:39`);
  `d-04` unificó las etiquetas de estado con esos textos. Son etiquetas de **estado**, no el
  sustantivo de la entidad: se quedan como están (chip, filtros, estados de etapa).
- También se conservan expresiones de estado como «en curso» y los nombres internos
  (`Execution*`, `executionId`, rutas `/generations`, `/results`).

### 2.3 Sin runner de pruebas

`frontend/package.json:6-11` no tiene script `test` ni hay `*.test.*`/`*.spec.*`. Evidencia
= build + lint + checklist manual.

## 3. Objetivos medibles

1. En toda la UI visible la entidad se nombra «generación/generaciones»; un grep de literales
   en `frontend/src` (`['"`]...ejecuci...['"`]`, ver §7) solo devuelve las etiquetas de estado
   «En ejecución» de `statusConfig.ts` (2 apariciones) — ninguna otra cadena visible usa
   «ejecución/ejecuciones» para la entidad.
2. Se aplica la tabla §5.2 completa (títulos, subtítulos, botones, tooltips, aria-labels,
   encabezados/aria de tabla, diálogos de borrado, mensajes de error de UI, vacíos, y el
   contenido/nombre del `.txt` simulado según O-2).
3. No cambian: etiquetas de estado «En espera»/«En ejecución» (chip y filtros), rutas/slugs,
   identificadores/tipos/nombres de archivo internos, backend, contrato ni lógica.
4. `npm run lint` y `npm run build` verdes; sin cambios de layout ni de comportamiento; el
   diff se limita a §6 y el «No se toca» queda intacto.

## 4. Alcance

**Dentro**

- Literales visibles y accesibles (texto, `label`, `title`, `description`, `aria-label`,
  `emptyMessage`, `errorMessage` de UI, mensajes de diálogo/snackbar)
  de las pantallas de Inicio/Nueva generación, Historial de generaciones, pipeline
  (`/generations/:id`), Resultados (`/results`) y ficha (`/results/:id`), más la descarga
  simulada de Resultados (mock).

**Fuera (NO hacerlo aquí)**

- Backend (`backend/**`, `docs/openapi.yaml`), `.env`, fixtures.
- Renombrar rutas (`/generations`, `/results`), archivos, tipos, componentes, hooks o
  variables internas (`ExecutionPage`, `ExecutionRecord`, `useExecutions`,
  `ExecutionHistoryTableCard`, `executionId`…).
- Cambiar las etiquetas de estado `En espera` / `En ejecución` (`statusConfig.ts`).
- Borrar comparación (d-06), cambios funcionales del Historial (d-07) o la ficha en blanco
  (d-08).
- Reescribir issues/documentos históricos que mencionan «ejecución» (d-01…d-08).

## 5. Diseño

### 5.1 Regla de vocabulario

- **Entidad:** «generación» (singular) / «generaciones» (plural), con concordancia femenina
  («la generación», «las generaciones», «generaciones seleccionadas»).
- **Estados:** «En espera», «En ejecución», «Completada», «Fallida», «Cancelada», «Omitida»
  se conservan (son valores de estado, no nombres de la entidad).
- **Frases de estado:** «en curso» se prefiere cuando se habla de una generación activa
  («La generación ya no está en curso.»), pero no se reescribe la lógica de estados.
- **No confundir con backend:** los mensajes que llegan del backend (`generation.errorMessage`,
  `errorMessage` de API) se muestran tal cual; no se reescriben.
- **Accesibilidad:** al cambiar `aria-label`/`label`/`title`, mantener el mismo contenido
  informativo (documento/fecha/cantidad) y solo sustituir la palabra.

### 5.2 Tabla de cambios (archivo:línea sobre `feb0d3f`; verificar por texto tras d-06…d-08)

| Archivo:línea | Texto actual | Propuesta |
|---|---|---|
| `generation/pages/GenerationPage.tsx:61-62` | «Carga un documento y configura la ejecución. La nueva generación aparecerá en «Ejecuciones recientes»; abre su detalle desde ahí.» | «Carga un documento y configura la generación. La nueva generación aparecerá en «Generaciones recientes»; abre su detalle desde ahí.» |
| `generation/pages/GenerationPage.tsx:73` | «Ver ejecución» | «Ver generación» |
| `generation/pages/GenerationPage.tsx:77` | «Hay una ejecución en curso («{doc}»). Podrás iniciar otra cuando termine.» | «Hay una generación en curso («{doc}»). Podrás iniciar otra cuando termine.» |
| `generation/components/DocumentUploadCard.tsx:272` | «Iniciando ejecución…» | «Iniciando generación…» |
| `generation/components/RecentExecutionsCard.tsx:40` | title «Ejecuciones recientes» | «Generaciones recientes» |
| `generation/components/RecentExecutionsCard.tsx:33` | «Todavía no hay ejecuciones. Cuando generes casos de prueba aparecerán aquí.» | «Todavía no hay generaciones. Cuando generes casos de prueba aparecerán aquí.» |
| `generation/hooks/useRecentExecutions.ts:21` | «No se pudieron cargar las ejecuciones recientes.» | «No se pudieron cargar las generaciones recientes.» |
| `generation/hooks/useExecutionProgress.ts:33` | «No se pudo consultar el progreso de la ejecución.» | «No se pudo consultar el progreso de la generación.» |
| `generation/hooks/useExecutionProgress.ts:43` | «La ejecución ya no existe.» | «La generación ya no existe.» |
| `generation/hooks/useExecutionProgress.ts:45` | «El enlace de la ejecución no es válido.» | «El enlace de la generación no es válido.» |
| `generation/pages/ExecutionPage.tsx:263` | `(generation.errorMessage ?? "La ejecución falló.")` | `"La generación falló."` |
| `generation/pages/ExecutionPage.tsx:315` | title «Ejecución no disponible» | «Generación no disponible» |
| `generation/pages/ExecutionPage.tsx:335` | title «No se pudo cargar la ejecución» | «No se pudo cargar la generación» |
| `generation/pages/ExecutionPage.tsx:370` | «Ejecución · creada {fecha}» | «Generación · creada {fecha}» |
| `generation/pages/ExecutionPage.tsx:377` | fallback del título «Ejecución» | «Generación» |
| `generation/utils/stageDetail.ts:421` | «La etapa se omitió en esta ejecución.» | «La etapa se omitió en esta generación.» |
| `generation/components/ConfirmCancelGenerationDialog.tsx:66` | «La generación ya no está en ejecución.» | «La generación ya no está en curso.» |
| `history/components/ConfirmDeleteDialog.tsx:66` | «Eliminar ejecución» / «Eliminar ejecuciones» | «Eliminar generación» / «Eliminar generaciones» |
| `history/components/ConfirmDeleteDialog.tsx:73` | «¿Deseas eliminar la ejecución del documento…?» | «¿Deseas eliminar la generación del documento…?» |
| `history/components/ConfirmDeleteDialog.tsx:83` | «{n} ejecuciones» | «{n} generaciones» |
| `history/components/ExecutionFiltersCard.tsx:35` | aria-label «Filtros de ejecuciones» | «Filtros de generaciones» |
| `history/components/ExecutionHistoryTableCard.tsx:225` | «Disponible solo con una ejecución a la vez» | «Disponible solo con una generación a la vez» |
| `history/components/ExecutionHistoryTableCard.tsx:229` | title «Ejecuciones» | «Generaciones» |
| `history/components/ExecutionHistoryTableCard.tsx:230` | «Consulta los resultados de tus ejecuciones y adminístralas.» (tras d-06) | «Consulta los resultados de tus generaciones y adminístralas.» |
| `history/components/ExecutionHistoryTableCard.tsx:293` | aria-label «Ejecuciones» | «Generaciones» |
| `history/components/ExecutionHistoryTableCard.tsx:391` | «No se encontraron ejecuciones con los filtros aplicados.» | «No se encontraron generaciones con los filtros aplicados.» |
| `history/components/ExecutionHistoryTableCard.tsx:392` | «Aún no hay ejecuciones registradas.» | «Aún no hay generaciones registradas.» |
| `history/components/ExecutionHistoryTableCard.tsx:586` | «Eliminar las {n} ejecuciones seleccionadas» | «Eliminar las {n} generaciones seleccionadas» |
| `history/pages/HistoryPage.tsx:135` | «Consulta los resultados de tus ejecuciones y adminístralas.» (tras d-06) | «Consulta los resultados de tus generaciones y adminístralas.» |
| `history/components/ExecutionFailureCard.tsx:20` | title «Error en la ejecución» | «Error en la generación» |
| `history/components/ExecutionFailureCard.tsx:21` | «La ejecución se detuvo antes de terminar.» | «La generación se detuvo antes de terminar.» |
| `history/components/TraceabilityResults.tsx:117` | «La ejecución no publicó resumen.» | «La generación no publicó resumen.» |
| `history/pages/TraceabilityPage.tsx:80` | «Ejecución no encontrada» | «Generación no encontrada» |
| `history/pages/TraceabilityPage.tsx:84` | «No existe una ejecución con el identificador «{id}».» | «No existe una generación con el identificador «{id}».» |
| `history/services/historyService.ts:43` | «No se encontraron ejecuciones para descargar.» | «No se encontraron generaciones para descargar.» |
| `history/mocks/downloadMocks.ts:12` | `Ejecución: ${r.id}` | `Generación: ${r.id}` (O-2) |
| `history/mocks/downloadMocks.ts:23` | `` `ejecuciones_${records.length}_documentos.txt` `` | `` `generaciones_${records.length}_documentos.txt` `` (O-2) |

Notas: `ExecutionFailureCard` y `TraceabilityResults` quedan sin renderizar tras d-08, pero
se actualizan igual (los retomará el d-X de trazabilidad). Si al ejecutar d-06/d-08 ya no
existe alguno de los textos «compáralas»/«Editar», se omite esa fila y se anota en §13.

### 5.3 Lo que NO se cambia

- `statusConfig.ts:14,39` («En ejecución» etiqueta de estado y opción de filtro) y cualquier
  `StatusChip` que las use (`En espera`, `Completada`, `Fallida`, `Cancelada`, `Omitida`).
- Identificadores/tipos/rutas/archivos internos con `Execution*` (`ExecutionPage`,
  `ExecutionRecord`, `ExecutionHistoryTableCard`, `useExecutionProgress`, `executionId`,
  `ExecutionDetailRoute`, etc.) y comentarios internos (salvo los que se limpian de paso;
  O-3).
- Mensajes de error que provienen del backend o de `ApiError` ya en español con «generación»
  (p. ej. `GenerationInProgress`: «La generación está en procesamiento…»).
- `TRACEABILITY_LABEL` («Trazabilidad de los resultados», fijado en d-08) y «Ver resultados».

### 5.4 Decisiones cerradas (responsable, 2026-12-14)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Unificar el vocabulario visible de la entidad: hoy alterna «ejecución» y «generación» para el mismo objeto y confunde. | Cerrada (responsable) |
| D-2 | La unificación aplica solo a la presentación (textos visibles y accesibles); no se renombran backend, contrato, rutas ni identificadores internos. | Cerrada |

### 5.5 Decisiones abiertas (recomendación, no bloqueantes)

- **O-1 — Término unificado.** Recomendado: **«generación/generaciones»** en toda la UI;
  «En ejecución»/«En espera» se conservan como etiquetas de estado. Alternativa (si el
  responsable lo pide): «ejecución» en todo, pero las vistas ya usan «Historial de
  generaciones»/«Nueva generación» y el backend habla de `Generation`. El implementador
  aplica la recomendación salvo indicación.
- **O-2 — Descarga simulada de Resultados (`downloadMocks.ts`).** Recomendado cambiarla
  también (`Generación: <id>` y `generaciones_<n>_documentos.txt`) para que el archivo
  descargado no reintroduzca «Ejecución»; alternativa: dejarla intacta por ser mock de #27 y
  anotarlo en §13. Se adopta la recomendación salvo indicación.
- **O-3 — Comentarios internos.** Opcional: limpiar comentarios que digan «ejecución» en los
  archivos que ya se tocan; no es requisito de cierre ni afecta a la UI.

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/pages/GenerationPage.tsx` | Textos de cabecera, botón «Ver generación» y aviso de generación en curso |
| 2 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | «Iniciando generación…» |
| 3 | `frontend/src/features/generation/components/RecentExecutionsCard.tsx` | Título «Generaciones recientes» y vacío |
| 4 | `frontend/src/features/generation/hooks/useRecentExecutions.ts` | Error «generaciones recientes» |
| 5 | `frontend/src/features/generation/hooks/useExecutionProgress.ts` | Tres mensajes (progreso, ya no existe, enlace no válido) |
| 6 | `frontend/src/features/generation/pages/ExecutionPage.tsx` | Título «Generación · creada…», fallback, «generación falló», estados «no disponible» / «no se pudo cargar» |
| 7 | `frontend/src/features/generation/utils/stageDetail.ts` | «La etapa se omitió en esta generación.» |
| 8 | `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx` | «ya no está en curso» |
| 9 | `frontend/src/features/history/components/ConfirmDeleteDialog.tsx` | Títulos y textos con «generación/generaciones» |
| 10 | `frontend/src/features/history/components/ExecutionFiltersCard.tsx` | aria-label «Filtros de generaciones» |
| 11 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Título, descripción, aria, vacíos, tooltip de multiselección y aria de eliminar |
| 12 | `frontend/src/features/history/pages/HistoryPage.tsx` | Subtítulo «…de tus generaciones…» |
| 13 | `frontend/src/features/history/components/ExecutionFailureCard.tsx` | Título/descripción con «generación» (sin renderizar tras d-08) |
| 14 | `frontend/src/features/history/components/TraceabilityResults.tsx` | «La generación no publicó resumen.» (sin renderizar tras d-08) |
| 15 | `frontend/src/features/history/pages/TraceabilityPage.tsx` | «Generación no encontrada» y mensaje de id inexistente |
| 16 | `frontend/src/features/history/services/historyService.ts` | Error «…generaciones para descargar.» |
| 17 | `frontend/src/features/history/mocks/downloadMocks.ts` | `Generación: <id>` y nombre `generaciones_…txt` (O-2) |

**No se toca**

- `backend/**`, `docs/openapi.yaml`, `backend/docs/**`, `.env`, fixtures.
- `shared/components/statusConfig.ts` (etiquetas de estado «En ejecución»/«En espera»),
  `shared/components/StatusIcon.tsx`, `StatusChip.tsx` (salvo nada; no se toca).
- `app/**`, rutas, slugs y redirecciones.
- Identificadores internos, tipos, nombres de archivos/hooks/componentes.
- Lógica de selección, acciones, descarga ZIP real, cancelación, borrado o rutas.
- Issues históricos ni documentación de fases.

## 7. Pruebas

No hay runner en el frontend: evidencia = build + lint + checklist manual.

```bash
cd C:/Users/ca/OneDrive/Desktop/GenerateCases/frontend
npm run lint
npm run build
# Al terminar, este grep solo debe devolver las etiquetas de estado «En ejecución»:
grep -rnE "['\"\`][^'\"\`]*[Ee]jecuci[^'\"\`]*['\"\`]" src --include=*.ts --include=*.tsx
```

Checklist manual (con los servicios levantados por el responsable):

1. **Inicio (`/`):** el texto de cabecera dice «…configura la generación… «Generaciones
   recientes»…»; el aviso de activa dice «Hay una generación en curso…» y su botón «Ver
   generación»; el botón de subida dice «Iniciando generación…» mientras envía; la tarjeta
   se titula «Generaciones recientes» y su vacío dice «Todavía no hay generaciones…»; con
   backend caído el error dice «generaciones recientes».
2. **Historial de generaciones (`/generations`):** sin cambios de textos con «ejecución»
   (ya usaba «generación»); navegación y acciones intactas.
3. **Pipeline (`/generations/:id`):** el título muestra «Generación · creada …»; con
   generación inexistente, «Generación no disponible»; con error de carga, «No se pudo
   cargar la generación»; el detalle de etapa omitida dice «…en esta generación.»; el
   diálogo de cancelar con 404/409 dice «La generación ya no está en curso.».
4. **Resultados (`/results`):** la tarjeta se titula «Generaciones», la tabla tiene
   `aria-label` «Generaciones», descripción/subtítulo «Consulta los resultados de tus
   generaciones y adminístralas.»; el filtro accesible es «Filtros de generaciones»; los
   vacíos dicen «generaciones»; con 2+ seleccionadas el tooltip dice «Disponible solo con
   una generación a la vez»; el diálogo de eliminar dice «Eliminar generación(es)» y «¿Deseas
   eliminar la generación del documento…?» / «N generaciones»; el aria de eliminar lote dice
   «Eliminar las N generaciones seleccionadas».
5. **Descarga simulada de Resultados:** el `.txt` descargado dice `Generación: <id>` y el
   archivo de lote se llama `generaciones_<n>_documentos.txt` (si se adopta O-2).
6. **Ficha (`/results/:id`):** sigue en blanco con H1 «Trazabilidad de los resultados»; un id
   inexistente dice «Generación no encontrada» / «No existe una generación con el
   identificador «…»».
7. **Estados:** los chips y filtros siguen diciendo «En espera» / «En ejecución» /
   «Completada» / «Fallida» / «Cancelada»; no cambió ningún color, layout ni lógica.
8. **Grep y build:** el grep de §7 solo devuelve `statusConfig.ts:14,39` («En ejecución»);
   `npm run lint` y `npm run build` verdes; anotar en §13.

### 7.1 Orden de trabajo y de commits

1. **Commit base de documentación** (si los .md de la serie aún no están commiteados).
2. Implementar **después** de d-06, d-07 y d-08 (en ese orden); d-09 en commit propio.
3. No mezclar d-09 con los commits de implementación de d-06…d-08: así `git show --stat`
   de cada uno se compara limpio contra su §6.

## 8. Decisiones abiertas

- Ver §5.5 (O-1 término unificado, O-2 descarga simulada, O-3 comentarios). Las tres tienen
  recomendación; el implementador aplica la recomendación salvo indicación del responsable y
  anota la elección en §13.

## 9. Riesgos

- **Líneas desplazadas:** d-06/d-08 quitan textos y botones en `HistoryPage`,
  `ExecutionHistoryTableCard` y `TraceabilityPage`; localizar por texto, no por línea.
- **No tocar etiquetas de estado:** «En ejecución» está en `statusConfig.ts` y la usan chips,
  filtros y evidencia de d-04; cambiarla sería otro cambio funcional y quedaría fuera de
  este issue.
- **Mensajes del backend:** no se reescriben; si un mensaje del backend dijera «ejecución»,
  se deja como llega y se anota (hoy los revisados dicen «generación»).
- **Descarga simulada:** cambiarla altera el nombre del `.txt` de lote; si algún flujo
  dependiera de ese nombre (no se encontró ninguno), revisarlo antes; es mock de #27.
- **Accesibilidad:** al cambiar aria-labels/tooltips no perder la información de contexto
  (documento, fecha, cantidad).

## 10. Criterios de cierre

- [ ] Objetivos §3 (1-4) verificados; evidencia en §13, incluido el grep de §7 reducido a
      `statusConfig.ts:14,39`.
- [ ] `npm run lint` y `npm run build` verdes; salida real en §13.
- [ ] Diff acotado a §6; «No se toca» intacto (`git show --stat` / `git diff --stat`).
- [ ] Checklist §7 corrido en todas las vistas (Inicio, Historial, pipeline, Resultados,
      ficha, descarga simulada, estados).
- [ ] Cabecera a 🟡 y §13 lleno (quien implementa), con el commit/rama entregado para
      revisión (si trabaja en otra máquina, commit y push antes de devolver).
- [ ] Revisión visual del responsable; solo él pasa a ✅.

## 11. Referencias

| Tema | Referencias verificadas |
|---|---|
| Inicio / subida / recientes | `generation/pages/GenerationPage.tsx:61-62,73,77` · `generation/components/DocumentUploadCard.tsx:272` · `generation/components/RecentExecutionsCard.tsx:33,40` · `generation/hooks/useRecentExecutions.ts:21` |
| Pipeline | `generation/pages/ExecutionPage.tsx:263,315,335,370,377` · `generation/hooks/useExecutionProgress.ts:33,43,45` · `generation/utils/stageDetail.ts:421` · `generation/components/ConfirmCancelGenerationDialog.tsx:66` |
| Resultados | `history/pages/HistoryPage.tsx:135` · `history/components/ExecutionHistoryTableCard.tsx:225,229,230,293,391-392,586` · `history/components/ExecutionFiltersCard.tsx:35` · `history/components/ConfirmDeleteDialog.tsx:66,73,83` |
| Ficha / componentes retenidos | `history/pages/TraceabilityPage.tsx:80,84` · `history/components/ExecutionFailureCard.tsx:20-21` · `history/components/TraceabilityResults.tsx:117` |
| Descarga simulada | `history/services/historyService.ts:43` · `history/mocks/downloadMocks.ts:12,23` |
| Estados que se conservan | `shared/components/statusConfig.ts:14,39` |
| Sin runner | `frontend/package.json:6-11` |

## 12. Pendientes para la serie (d-10+; NO en este issue)

- Contenido de «Trazabilidad de los resultados» (anunciado en d-08).
- Polling de la lista, cancelación masiva y descarga real de Resultados (#27), según d-05
  §12 / d-07 §12.
- Si el responsable prefiere otro término distinto de «generación», se reabre un ajuste de
  textos con esa tabla §5.2 como base.

## 13. Estado de implementación

_(La añade quien implemente al terminar: fecha, archivos tocados, salida real de `npm run
build` y `npm run lint`, resultado del grep de §7, checklist de §7 marcado y cualquier
desviación o brecha respecto al diseño.)_
