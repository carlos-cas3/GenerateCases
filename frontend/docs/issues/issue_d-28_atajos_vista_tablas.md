# Issue d-28 — Atajos de teclado: acciones de Nueva generación y navegación por las tablas

> **Estado:** 🟡 implementado en la rama `issue_d-28` (2026-12-28; pendiente de revisión del responsable).
> **Rama:** este `.md` vive en la rama de docs compartida `docs/issues-d-24-a-d-28` (base
> `origin/main` `58ab92d`, 2026-12-28), empujada al remoto con una PR solo de documentación (PR #186) →
> `main`; se mergea antes de implementar. La implementación va en una rama `issue_d-28` nueva
> creada desde `main` tras ese merge. En la misma rama de docs se redactan d-24, d-25, d-26, d-27 y
> d-29.
> **Numeración:** d-28. **NO consume** d-23 (🔲 redactado en `main`), d-24, d-25, d-26, d-27 ni d-29
> (redactados en esta misma tanda); el siguiente libre es d-30. Comprobado el 2026-12-28 en
> todas las ramas remotas y locales y en GitHub: no existía d-28.
> **Prioridad:** media · **Depende de:** nada pendiente (se apoya en el catálogo, provider y
> panel de ayuda de d-14, ya en `main` ✅; no lo reabre) · **Tipo:** frontend (catálogo de
> atajos, panel de ayuda, `DocumentUploadCard`, `RecentExecutionsCard`, `DataTable` y tests);
> sin backend, sin contrato, sin dependencias nuevas
> **Relacionado en GitHub:** **#185** (OPEN, «Mejorar los atajos del teclado»): faltan atajos
> para, en Nueva generación, subir un archivo/abrir la ventana, activar o desactivar la
> agrupación semántica, pulsar «Generar casos de prueba» y abrir rápido una de las 3
> generaciones recientes; en Historial de generaciones, buscar rápido; y en Historial,
> Resultados y Documentos poder desplazarse/usar la tabla y sus opciones de forma rápida.
> Excluye la vista «Ver resultados».
> **Interpretación de #185 (2026-12-28) y evaluación pedida en el propio issue:** el issue
> pide evaluar qué falta mapear y qué ya resuelve Tab. Estado: `Alt+/` ya enfoca la búsqueda
> en Historial, Resultados, Documentos y Trazabilidad (d-14) y Tab/Enter/Espacio ya recorren
> y activan checkboxes, cabeceras ordenables, acciones, paginación, filtros y botones de
> lote. Lo que de verdad falta es (a) atajos de acción de la vista en **Nueva generación**
> (selector de archivo, agrupación semántica, generar y abrir las 3 recientes) y (b) un salto
> rápido **entre filas** de la tabla en Historial, Resultados y Documentos. Este issue añade
> justo eso y no duplica lo que ya cubren `Alt+/` y Tab (§5.5). El responsable confirmó en
> chat (2026-12-28) este alcance y el mapa de teclas de §5.1 (D-1).
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `58ab92d` el
> 2026-12-28. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones (responsable, chat 2026-12-28):** D-1 mapa de teclas
> (Alt+U selector de documento, Alt+A agrupación semántica, Alt+G generar, Alt+6/7/8 abrir
> las recientes 1.ª/2.ª/3.ª); D-2 Alt+↓ / Alt+↑ mueven el foco entre filas en las tres tablas
> (primer botón de acciones habilitado de la fila; si no hay, su checkbox); D-3 lo que ya
> cubren `Alt+/` y Tab no se duplica; D-4 dos grupos nuevos en el panel de ayuda («Vista» y
> «Tablas»); D-5 sin cambios en provider, hook de vista, reglas de interrupción ni
> interruptor de Ajustes.

## 1. Qué hay que hacer (resumen ejecutivo)

Ampliar el sistema de atajos nativos de d-14 (mismo catálogo `shortcuts.ts`, mismo
`usePageShortcut`, mismo panel `?`) con:

**Nueva generación** (atajos de vista, activos solo con la vista montada):

- `Alt+U`: abre el selector de archivo (hoy la zona de arrastre / «Reemplazar archivo»). Con
  un archivo ya elegido, abre el mismo selector para reemplazarlo.
- `Alt+A`: activa o desactiva el interruptor «Agrupación semántica».
- `Alt+G`: pulsa «Generar casos de prueba» (solo si el botón está habilitado; si no, no hace
  nada).
- `Alt+6`, `Alt+7`, `Alt+8`: abren la 1.ª, 2.ª y 3.ª generación de «Generaciones recientes»
  (las visibles de la tarjeta; si no existe esa posición, no hace nada).

**Tablas** (Historial de generaciones, Resultados y Documentos; viven en la `DataTable`
compartida):

- `Alt+↓`: pasa el foco a la fila siguiente (si el foco está fuera de la tabla, entra por la
  primera fila).
- `Alt+↑`: pasa el foco a la fila anterior (si el foco está fuera de la tabla, entra por la
  última fila).
- El foco cae en el primer botón de acciones habilitado de la fila; si la fila no tiene
  ninguno, en su checkbox. En los extremos no hace nada (sin volver al inicio). Solo recorre
  las filas de la página visible.

Lo que **no** se añade porque ya existe (evaluación pedida por #185, §5.5): `Alt+/` enfoca la
búsqueda de las cuatro vistas (incluido Historial), y Tab/Enter/Espacio ya recorren y activan
checkboxes, cabeceras de orden, paginación, filtros, «Seleccionar todo» y botones de lote.
La vista «Ver resultados» (Trazabilidad) queda fuera del alcance por el propio #185.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `58ab92d` el 2026-12-28.

### 2.1 Catálogo, provider y hook de atajos (d-14, ya en `main`)

- `shortcuts.ts:8` define `ShortcutGroup = "Navegación" | "Ayuda" | "Búsqueda"`.
  `ShortcutAction` incluye `{ type: "page" }` para atajos de vista (`:16-21`); cada
  `ShortcutDefinition` lleva `id`, `group`, `description`, `keys`, `note?`, `matches` y
  `action` (`:23-33`).
- Catálogo `SHORTCUTS` (`:68-103`): navegación derivada de `NAV_ITEMS` + «Ajustes» en
  `Alt+1..5` (`:68-76`), ayuda `?`/`Ctrl/Cmd+/` (`:77-84`), `Alt+/` enfoca la búsqueda de la
  vista (`:85-93`, con `note` que lista Historial, Resultados, Documentos y Trazabilidad) y
  `/` de Trazabilidad (`:94-102`).
- Matchers puros (`:41-61`): `onlyAlt` exige `altKey && !ctrlKey && !metaKey`);
  `altDigit(n)` exige además `!shiftKey` y `event.code === "DigitN"`; `Alt+/` acepta Shift;
  `/` de Trazabilidad sin modificadores. Reglas de resolución: `isEditableTarget` (`:109-114`),
  `hasOpenModal` (`:117-119`), `resolveShortcut` ignora `defaultPrevented` y `repeat`
  (`:125-129`) y `focusPageSearch` enfoca el primer `[data-shortcut-search]` visible
  (`:132-138`).
- `ShortcutsProvider.tsx:21-47`: listener global; los `page` se ignoran ahí (`:25-26`) y los
  atiende `usePageShortcut` (`usePageShortcut.ts:10-27`): escucha en `window`, resuelve el
  atajo y solo actúa si su `id` coincide, no hay modal abierto y el interruptor está activo;
  hace `preventDefault()` cuando coincide y ejecuta la última versión del callback (`:12-15`,
  `:20-22`). Fuera de `ShortcutsProvider` funciona igual (`:11`).
- Búsquedas marcadas con `data-shortcut-search`: `GenerationsPage.tsx:219`,
  `ExecutionFiltersCard.tsx:46`, `DocumentFiltersCard.tsx:46` y `SearchBar.tsx:91` (este
  último con su atajo `/` vía `usePageShortcut`, `SearchBar.tsx:31`).
- Panel de ayuda: `ShortcutsHelpDialog.tsx` pinta las secciones en el orden fijo de
  `GROUPS = ["Navegación", "Ayuda", "Búsqueda"]` (`:13`); cada fila muestra descripción,
  `note` y teclas (`:50-68`), y el contenido se genera del catálogo (`:95`).
  El botón del topbar (`AppShell.tsx:48-53`) abre el mismo panel.

### 2.2 Qué atajos existen hoy por vista

| Vista | Propios de la vista | Globales que aplican |
|---|---|---|
| Nueva generación (`/`) | Ninguno | `Alt+1..5`, `?`, `Ctrl/Cmd+/`; `Alt+/` no hace nada (no hay campo marcado) |
| Historial de generaciones (`/generations`) | Ninguno (usa el global de búsqueda) | `Alt+/` enfoca «Buscar por nombre del documento» (`GenerationsPage.tsx:219`); `Alt+1..5`, ayuda |
| Resultados (`/results`) | Ninguno | `Alt+/` enfoca la búsqueda (`ExecutionFiltersCard.tsx:46`); `Alt+1..5`, ayuda |
| Documentos (`/documents`) | Ninguno | `Alt+/` enfoca la búsqueda (`DocumentFiltersCard.tsx:46`); `Alt+1..5`, ayuda |
| Ver resultados (`/results/:id`, Trazabilidad) | `/` enfoca la búsqueda global (`SearchBar.tsx:31`, `:91`) | `Alt+1..5`, ayuda; **fuera de alcance de #185** |

### 2.3 Qué cubre ya Tab en cada vista (evaluación pedida por el issue)

- **Nueva generación**: la zona de carga es un `Box role="button" tabIndex=0` que abre el
  selector con Enter o Espacio o clic (`DocumentUploadCard.tsx:155-160`, `:246-291`); el
  `Switch` de agrupación semántica se alterna con Espacio (`:322-330`); el botón «Generar
  casos de prueba» (`:334-345`) y los botones «Ver detalles» / «Reintentar» de recientes
  (`RecentExecutionsCard.tsx:112-119`, `:55-61`) son alcanzables con Tab. Lo que falta es
  salto directo: no hay atajo para el selector, el interruptor, el envío ni las recientes.
- **Historial de generaciones**: búsqueda ya cubierta con `Alt+/`
  (`GenerationsPage.tsx:219`); Tab llega a select de estado, «Limpiar filtros», checkbox de
  cabecera, checkboxes de fila, acciones (Ver pipeline / Cancelar / Descargar / Eliminar vía
  `RowActionButton`), paginación y «Actualizar». Falta moverse rápido entre filas.
- **Resultados**: búsqueda con `Alt+/` (`ExecutionFiltersCard.tsx:46`); Tab llega a filtros,
  cabeceras ordenables (`TableSortLabel`), checkboxes, acciones (Ver resultados / Cancelar /
  Descargar / Eliminar) y paginación. Falta moverse rápido entre filas.
- **Documentos**: búsqueda con `Alt+/` (`DocumentFiltersCard.tsx:46`); Tab llega a filtros,
  checkbox de cabecera, acciones (vista previa / descargar / eliminar) y paginación. Falta
  moverse rápido entre filas.

### 2.4 La `DataTable` compartida (donde vive la navegación por filas)

- `DataTable.tsx:199-306`: cabecera con checkbox opcional + columnas + «Acciones»
  (`:226-238`); cuerpo (`:240-283`) con filas de esqueleto (`:241-250`), fila de vacío con
  `colSpan` (`:252-258`) y filas de datos (`:260-282`): `<TableRow key={row.id}>` con checkbox
  de selección (`:266-272`, `aria-label` por fila), celdas de columnas y `ActionsCell`
  (`:279`, `:180-193`). Las acciones de fila son botones (`RowActionButton` en las tres
  tarjetas: `DocumentsTableCard.tsx:190-240`, `GenerationListCard.tsx:331-385`,
  `ExecutionHistoryTableCard.tsx:204-239`).
- Las tres tablas la usan: `DocumentsTableCard.tsx:301`, `GenerationListCard.tsx:420`,
  `ExecutionHistoryTableCard.tsx:303`. Las tarjetas le pasan las filas de la página visible
  (p. ej. `GenerationsPage.tsx:120` con `paginateGenerations`, y en Resultados
  `useHistoryQuery.ts:39-40` + `historyQuery.ts:124`).
- `DataTable.test.tsx` monta la tabla con filas/columnas de prueba (`:11-43`), checkbox de
  selección (`:42-46`) y acciones; es el sitio natural para los tests de Alt+↓/↑.

### 2.5 Reglas de d-14 que la ampliación debe respetar

- **D-3 y D-7 de d-14**: nada de letras sueltas ni secuencias `g`+letra (chocan con Vimium);
  el mapa es con modificador (`Alt+1..5`, `Alt+/`, `?`, `Ctrl/Cmd+/`). Los mapeos `Alt` de
  Vimium son pocos (`Alt+F/P/M`); no usar esas letras.
- Matcher exacto: `Alt+letra` / `Alt+dígito` exigen `altKey && !ctrlKey && !metaKey` y
  `!shiftKey` (AltGr es Ctrl+Alt en Windows); el teclado español se resuelve por `event.code`
  para letras y dígitos; las flechas por `event.key` (`ArrowUp`/`ArrowDown`).
- Reglas de disparo ya resueltas por `resolveShortcut`/`usePageShortcut`: no actúa si se
  escribe en un campo (input de texto, textarea, select, contenteditable), ni con modal
  abierto, ni con tecla mantenida (`repeat`); `preventDefault()` solo cuando coincide un atajo
  con atajo de vista montado.
- Interruptor «Atajos de la página»: apagado, ningún atajo del sitio se ejecuta (ya lo
  cubren provider y hook); el botón del topbar sigue abriendo el panel.
- Reservados a evitar: `Ctrl+K/L/T/W/N/R`, `Ctrl+1..9`, `Alt+F4/Tab/←/→`, `F1/F5` y los
  menús del navegador (`Alt+F/E/D` en Chrome/Edge); `Alt+Shift` cambia el idioma de entrada en
  Windows (no usar `Alt+Shift+…`).

### 2.6 Tests que cambian o se amplían

- `shortcuts.test.ts:56` incluye `Alt+6` entre los casos que **no** deben activar nada; al
  añadir `Alt+6..8` hay que moverlo a los casos positivos y dejar otro negativo (p. ej.
  `Alt+9` o `Alt+Shift+6`). El resto del catálogo (`:17-30`) sigue pasando (filtra por grupo
  «Navegación»).
- `ShortcutsProvider.test.tsx:58-66` recorre `["Navegación", "Ayuda", "Búsqueda"]`; hay que
  sumar «Vista» y «Tablas» (o iterar los grupos presentes). El comportamiento genérico de
  atajo de vista ya está probado (`:148-157`) y el del interruptor (`:158-193`).
- `DocumentUploadCard.test.tsx:160-173` muestra cómo espiar el `click()` del input de archivo
  (para `Alt+U`); `RecentExecutionsCard.test.tsx:80-101` monta 4 ejecuciones con `maxItems` 3 y
  «Ver detalles»; `DataTable.test.tsx` tiene helpers `setup`, `selectionOf`, `bodyRows`
  (`:11-53`).

## 3. Objetivos medibles

1. **Nueva generación**: con la vista montada y sin modal abierto,
   - `Alt+U` dispara el mismo `click()` del `<input type="file">` que la zona de carga y
     «Reemplazar archivo» (respetando `locked`: deshabilitado/subiendo no hace nada);
   - `Alt+A` invierte «Agrupación semántica» (respetando `locked`);
   - `Alt+G` llama a `onSubmit` solo cuando `canSubmit` es verdadero;
   - `Alt+6`/`Alt+7`/`Alt+8` abren la 1.ª/2.ª/3.ª reciente visible llamando a
     `onViewDetails(id)`; si la posición no existe, o la tarjeta está cargando o en error, no
     hacen nada.
2. **Tablas** (Historial, Resultados, Documentos): con filas en pantalla,
   - `Alt+↓` desde fuera de la tabla enfoca el primer botón habilitado de la primera fila;
   - repetido, baja una fila por pulsación hasta la última y ahí no hace nada;
   - `Alt+↑` desde fuera enfoca la última fila y sube una por pulsación hasta la primera y ahí
     no hace nada;
   - si una fila no tiene botones habilitados, el foco cae en su checkbox; durante carga o
     vacío no hace nada; las filas de esqueleto y la de vacío no se recorren.
3. **Panel de ayuda**: muestra los grupos «Vista» y «Tablas» con las nuevas filas (teclas,
   descripción y `note`), generados del catálogo; el interruptor de atajos sigue apagando
   todo.
4. Tests nuevos/actualizados de §7.1; `npm run lint`, `npm run build`, `npm run test`,
   `npm run test:coverage` y `npm run perf:check` en verde; sin dependencias nuevas.
5. Nada de lo existente cambia de teclas ni de comportamiento (`Alt+1..5`, `?`,
   `Ctrl/Cmd+/`, `Alt+/`, `/` de Trazabilidad, Tab/Enter/Espacio nativos).

## 4. Alcance

**Dentro**

- `frontend/src/app/shortcuts/shortcuts.ts`: tipo `ShortcutGroup` ampliado, constantes de ids,
  helpers de matcher (`Alt+letra` por `code`, `Alt+flecha` por `key`), entradas nuevas en
  `SHORTCUTS`.
- `frontend/src/app/shortcuts/ShortcutsHelpDialog.tsx`: `GROUPS` con los dos grupos nuevos.
- `frontend/src/features/generation/components/DocumentUploadCard.tsx`: tres
  `usePageShortcut` (`Alt+U`, `Alt+A`, `Alt+G`).
- `frontend/src/features/generation/components/RecentExecutionsCard.tsx`: tres
  `usePageShortcut` (`Alt+6..8`).
- `frontend/src/shared/components/DataTable.tsx`: `ref` de la tabla + `data-row` en las filas
  de datos + dos `usePageShortcut` (`Alt+↓`, `Alt+↑`) con la lógica de salto entre filas.
- Tests: `shortcuts.test.ts`, `ShortcutsProvider.test.tsx`, `DocumentUploadCard.test.tsx`,
  `RecentExecutionsCard.test.tsx`, `DataTable.test.tsx`.
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- `ShortcutsProvider.tsx`, `usePageShortcut.ts`, `shortcutsContext.ts`, `AppShell.tsx`,
  `navigation.tsx`, `paths.ts` y el sistema de preferencias (`preferences.ts`,
  `usePreference.ts`, `SettingsPage.tsx`).
- Vista «Ver resultados» / Trazabilidad (`features/traceability/**`, `SearchBar.tsx`,
  `TraceabilityPage.tsx`) y el `/` existente.
- Nuevos atajos para filtros, «Seleccionar todo», orden, paginación, botones de lote,
  «Limpiar filtros», «Actualizar» o «Reintentar» (ya accesibles con Tab).
- Cambiar teclas o comportamiento de los atajos existentes (`Alt+1..5`, `?`, `Ctrl/Cmd+/`,
  `Alt+/`, `/`).
- Cambiar textos, tooltips o `aria-label` existentes; backend; dependencias.

## 5. Diseño

### 5.1 Catálogo nuevo (D-1, D-2, D-4)

Grupos nuevos y entradas (nota y descripción son las que verá el panel de ayuda):

| Grupo | id | Teclas | Descripción (panel) | Nota (panel) | Matcher |
|---|---|---|---|---|---|
| Vista | `generation-upload` | `Alt+U` | «Abrir el selector de documento» | «Nueva generación; con un archivo elegido, lo reemplaza» | `onlyAlt && !shiftKey && code === "KeyU"` |
| Vista | `generation-toggle-grouping` | `Alt+A` | «Activar o desactivar la agrupación semántica» | «Nueva generación» | `code === "KeyA"` |
| Vista | `generation-submit` | `Alt+G` | «Pulsar «Generar casos de prueba»» | «Nueva generación; solo si el botón está habilitado» | `code === "KeyG"` |
| Vista | `generation-open-recent-1` | `Alt+6` | «Abrir la 1.ª generación reciente» | «Nueva generación; si existe» | `altDigit(6)` |
| Vista | `generation-open-recent-2` | `Alt+7` | «Abrir la 2.ª generación reciente» | «Nueva generación; si existe» | `altDigit(7)` |
| Vista | `generation-open-recent-3` | `Alt+8` | «Abrir la 3.ª generación reciente» | «Nueva generación; si existe» | `altDigit(8)` |
| Tablas | `table-next-row` | `Alt+↓` | «Mover el foco a la fila siguiente» | «Historial de generaciones, Resultados y Documentos» | `onlyAlt && !shiftKey && key === "ArrowDown"` |
| Tablas | `table-prev-row` | `Alt+↑` | «Mover el foco a la fila anterior» | «Historial de generaciones, Resultados y Documentos» | `onlyAlt && !shiftKey && key === "ArrowUp"` |

- `ShortcutGroup` pasa a `"Navegación" | "Ayuda" | "Búsqueda" | "Vista" | "Tablas"`
  (`shortcuts.ts:8`); `GROUPS` en `ShortcutsHelpDialog.tsx:13` añade «Vista» y «Tablas» al
  final.
- Helpers: generalizar `altDigit` (`shortcuts.ts:44-45`) o añadir
  `altLetter = (code: string) => (e) => onlyAlt(e) && !e.shiftKey && e.code === code` y
  reutilizarlo para `KeyU/KeyA/KeyG`; `altDigit(6..8)` sirve tal cual para las recientes;
  para flechas `isAltArrow(key)` con `onlyAlt && !shiftKey && e.key === key`.
- Exportar constantes de ids (`GENERATION_UPLOAD_SHORTCUT`, `GENERATION_TOGGLE_GROUPING_SHORTCUT`,
  `GENERATION_SUBMIT_SHORTCUT`, `generationOpenRecentShortcut(n)` o tres constantes, y
  `TABLE_NEXT_ROW_SHORTCUT`/`TABLE_PREV_ROW_SHORTCUT`) al estilo de
  `TRACEABILITY_SEARCH_SHORTCUT` (`shortcuts.ts:35`).
- Por qué esas teclas: mnemotécnicos en español (**U** de subir/upload, **A** de agrupación,
  **G** de generar), por posición física (`code`, como `Alt+1..5`); `Alt+6..8` continúa la
  serie de dígitos ya usada para vistas; flechas para moverse por filas; todas con `Alt` para
  no chocar con Vimium (D-3 de d-14) y evitando `Alt+F/P/M`, reservados del navegador y
  `Alt+Shift+…` (cambio de idioma en Windows).

### 5.2 Cableado en Nueva generación

- **`DocumentUploadCard`** (`DocumentUploadCard.tsx`): tres llamadas a `usePageShortcut` con
  los ids de §5.1:
  - `generation-upload` → `openPicker()` (`:135`; ya no hace nada si `locked`).
  - `generation-toggle-grouping` → `if (!locked) onSemanticGroupingChange(!semanticGrouping)`
    (mismo guard que el `Switch` deshabilitado, `:322-330`).
  - `generation-submit` → `if (canSubmit) onSubmit()` (`canSubmit` en `:132`: exige archivo,
    sin error de validación, `!locked` y `!submitDisabled`; sin él no hace nada).
  El hook conserva el callback fresco de cada render (`usePageShortcut.ts:12-15`), así que
  los guards leen el estado actual.
- **`RecentExecutionsCard`** (`RecentExecutionsCard.tsx:37`): `visible = executions.slice(0, maxItems)`
  (hoy 3 desde `GenerationPage.tsx:14`). Tres `usePageShortcut` con `generation-open-recent-1..3`:
  `const item = visible[n]; if (!isLoading && !errorMessage && item) onViewDetails(item.id);`
  (con la tarjeta en carga o error, no hace nada; el botón «Ver detalles» de cada fila es
  `:112-119`).
- Con un modal abierto (vista previa local, `ReuseRequirementsDialog`, diálogo de ayuda) el
  hook ignora el atajo (`usePageShortcut.ts:20`); con el foco en un campo de escritura
  tampoco actúa (`resolveShortcut` → `isEditableTarget`).

### 5.3 Navegación entre filas de la `DataTable` (D-2)

- En `DataTable.tsx`: `const tableRef = useRef<HTMLTableElement>(null)` aplicado al `<Table>`
  (`:220-225`); añadir `data-row` al `<TableRow key={row.id}>` de datos (`:264`) para
  distinguir las filas reales del esqueleto (`:243`) y de la fila de vacío (`:253`).
- Dos `usePageShortcut` con `TABLE_NEXT_ROW_SHORTCUT` / `TABLE_PREV_ROW_SHORTCUT` que llaman
  a una función interna `moveRowFocus(delta: 1 | -1)`:
  1. Si no hay tabla o no hay filas `tbody tr[data-row]`, no hace nada.
  2. Calcula el índice de la fila que contiene el foco actual (`document.activeElement.closest("tr")`
     dentro de la tabla), o `-1` si el foco está fuera.
  3. Destino: si `-1` → `delta > 0 ? 0 : última`; si no →
     `clamp(índice + delta, 0, última)`. Si el destino es el mismo índice (ya en el extremo),
     no mueve el foco.
  4. En la fila destino enfoca el primer control habilitado dentro de
     `button:not([disabled]), a[href]` (hoy son las acciones de fila; primer botón de
     `ActionsCell`) y, si la fila no tiene ninguno, `input[type="checkbox"]:not([disabled])`
     (checkbox de selección). Si tampoco hay, la fila se salta (buscar siguiente en la
     dirección pedida o quedarse si no hay más).
- Solo recorre las filas que la `DataTable` tiene pintadas (página visible); no cambia de
  página ni de orden. No envuelve en los extremos.
- La navegación nativa no se pisa: Tab sigue pasando del checkbox a las acciones y al resto de
  controles; Enter/Espacio activan el botón/checkbox enfocado; Shift+Tab va hacia atrás. El
  `Alt+↓/↑` solo da el salto entre filas.
- `usePageShortcut` hace `preventDefault()` al coincidir (evita scroll o gestos del
  navegador); con modal abierto o foco en campo de escritura no coincide y el comportamiento
  del navegador queda igual (el input de búsqueda con `Alt+↓` no hace nada en la tabla).

### 5.4 Panel de ayuda

- `ShortcutsHelpDialog` genera las secciones con `GROUPS` (`:13`, `:95`); añadir «Vista» y
  «Tablas» al tipo y a la lista. Cada fila nueva muestra `description`, `note` y `<kbd>` de
  sus teclas (`:50-68`) sin tocar el diálogo.
- El interruptor «Atajos de la página» (Ajustes y panel) sigue apagando los nuevos atajos sin
  cambios adicionales (`usePageShortcut.ts:11`, `:18`).

### 5.5 Evaluación explícita de lo que NO se mapea (respuesta a «evaluar cuáles falta»)

| Vista | Pedido en #185 | Estado / decisión |
|---|---|---|
| Historial | «buscar rápidamente» | Ya cubierto por `Alt+/` (d-14, `shortcuts.ts:85-93`, campo marcado en `GenerationsPage.tsx:219`); no se añade otro atajo de búsqueda |
| Historial / Resultados / Documentos | «desplazarse o usar la tabla y acceder a sus opciones» | Se añade el salto entre filas con `Alt+↓/↑` (§5.3). El resto de opciones (checkbox de cabecera y de fila, cabeceras ordenables, paginación, filtros, botones de lote, «Limpiar filtros», «Actualizar»/«Reintentar») ya se recorren con Tab y se activan con Enter/Espacio; no se les asigna tecla para no engordar el catálogo ni chocar con Vimium (D-3/D-7 de d-14) |
| Nueva generación | subir archivo, agrupación semántica, generar y 3 recientes | Se añaden `Alt+U`, `Alt+A`, `Alt+G`, `Alt+6..8` (§5.1-§5.2) |
| Ver resultados (Trazabilidad) | — | Excluida por el propio issue; conserva su `/` |

### 5.6 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | Mapa de Nueva generación: `Alt+U` abre el selector de documento (o reemplaza si hay archivo), `Alt+A` alterna agrupación semántica, `Alt+G` pulsa Generar solo si está habilitado, `Alt+6/7/8` abren las recientes 1.ª/2.ª/3.ª si existen. | Fijada (responsable, chat 2026-12-28) |
| D-2 | En las tres tablas, `Alt+↓`/`Alt+↑` mueven el foco entre filas: entra por la primera/última si el foco está fuera, salta al primer botón habilitado de la fila (o su checkbox si no hay), sin envolver y solo en la página visible. | Fijada (responsable, chat 2026-12-28) |
| D-3 | No se duplica lo que ya cubren `Alt+/` (búsqueda en las 4 vistas) ni Tab/Enter/Espacio (checkboxes, orden, paginación, filtros, lote). | Fijada (evaluación de #185 + d-14 D-7) |
| D-4 | El panel de ayuda y el tipo de grupo crecen con dos grupos nuevos: «Vista» (solo Nueva generación) y «Tablas» (Historial, Resultados y Documentos); el resto del panel no cambia. | Fijada (responsable, chat 2026-12-28) |
| D-5 | Sin cambios en provider, hook de atajo de vista, interrupciones (campos de escritura, modales, `repeat`) ni interruptor de Ajustes. | Fijada (reutiliza d-14) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/app/shortcuts/shortcuts.ts` | `ShortcutGroup` con «Vista» y «Tablas»; helpers `altLetter`/`isAltArrow` (o generalizar `altDigit`); constantes de ids; 8 entradas nuevas en `SHORTCUTS` (§5.1) |
| 2 | `frontend/src/app/shortcuts/ShortcutsHelpDialog.tsx` | `GROUPS` con «Vista» y «Tablas» (`:13`) |
| 3 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | Tres `usePageShortcut` (`generation-upload`, `generation-toggle-grouping`, `generation-submit`) con sus guards (`:131-135`, `:322-330`) |
| 4 | `frontend/src/features/generation/components/RecentExecutionsCard.tsx` | `visible` (`:37`) + tres `usePageShortcut` (`generation-open-recent-1..3`) que llaman a `onViewDetails(item.id)` si hay item y la tarjeta no está cargando/en error |
| 5 | `frontend/src/shared/components/DataTable.tsx` | `tableRef` en `<Table>` (`:220-225`); `data-row` en la fila de datos (`:264`); función de salto entre filas y dos `usePageShortcut` (`table-next-row`, `table-prev-row`) |
| 6 | `frontend/src/app/shortcuts/shortcuts.test.ts` | Mueve `Alt+6` de los negativos (`:56`) a positivos; nuevos casos para Alt+U/A/G, Alt+6..8, Alt+↓/↑ y sus negativos (AltGr, Alt+Shift, sin Alt); catálogo con ids únicos y grupos nuevos |
| 7 | `frontend/src/app/shortcuts/ShortcutsProvider.test.tsx` | Lista de grupos del panel (`:58-66`) con «Vista» y «Tablas»; comprueba que se ven sus filas |
| 8 | `frontend/src/features/generation/components/DocumentUploadCard.test.tsx` | `Alt+U` abre el input (patrón de espía de `:160-173`); `Alt+A` llama a `onSemanticGroupingChange(!semanticGrouping)`; `Alt+G` llama a `onSubmit` solo con archivo válido y sin bloqueo; deshabilitado/`isSubmitting` no hacen nada |
| 9 | `frontend/src/features/generation/components/RecentExecutionsCard.test.tsx` | `Alt+6/7/8` abren r1/r2/r3 (con 4 ejecuciones solo las 3 visibles); con menos de 3 no hace nada para la posición inexistente; en carga/error no hace nada |
| 10 | `frontend/src/shared/components/DataTable.test.tsx` | Alt+↓/↑: entrada por primera/última desde fuera; recorrido sucesivo; extremos sin cambio; fila con botones deshabilitados cae al checkbox; fila sin controles se salta; con `isLoading` o vacío no hace nada; esqueleto y fila de vacío no se recorren; con selección y acciones reales |
| 11 | `frontend/docs/issues/issue_d-28_atajos_vista_tablas.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- `frontend/src/app/shortcuts/ShortcutsProvider.tsx`, `usePageShortcut.ts`,
  `shortcutsContext.ts`, `AppShell.tsx`, `navigation.tsx`, `paths.ts`.
- `frontend/src/shared/preferences/**` y `frontend/src/features/settings/**`.
- `frontend/src/features/traceability/**`, `SearchBar.tsx`, `TraceabilityPage.tsx` y el atajo
  `/`.
- Los atajos existentes (`Alt+1..5`, `?`, `Ctrl/Cmd+/`, `Alt+/`, `/`), sus textos y matchers.
- `GenerationPage.tsx` (los atajos viven en las dos tarjetas; en particular no se toca el
  `Alert` ni el subtítulo, que son d-26/d-27), `ExecutionPage.tsx`, `GenerationsPage.tsx`,
  `HistoryPage.tsx`, `DocumentsPage.tsx`, filtros y tarjetas de tabla (salvo lo listado en §6
  para `DataTable`).
- Backend, `package.json`/`package-lock.json`, configuración de Vite/Vitest/ESLint.
- Documentos de otros issues (`frontend/docs/issues/*.md`).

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

Casos a cubrir:

- `shortcuts.test.ts`:
  - Catálogo: ids únicos y grupos nuevos con sus entradas y teclas; la navegación
    `Alt+1..5` sigue igual (`:18-29`).
  - Positivos con `resolve` (patrón `:33-50`): `Alt+U` (`code: 'KeyU'`, `key: 'u'`),
    `Alt+A`, `Alt+G`; variante macOS (`key` distinto, mismo `code`); `Alt+6/7/8` con `Digit6/7/8`;
    `Alt+ArrowDown`/`Alt+ArrowUp`.
  - Negativos (patrón `:52-66`): AltGr+U/A/G, `Alt+Shift+U/A/G`, `Alt+Ctrl+U`, `Alt+9`,
    `Alt+Shift+ArrowDown`, letras sin Alt (`g`, `u`, `a`), tecla mantenida (`repeat`), y que
    `Alt+6` ya no está entre los negativos (`:56`).
- `ShortcutsProvider.test.tsx`: el panel lista «Navegación», «Ayuda», «Búsqueda», «Vista» y
  «Tablas», con «Abrir el selector de documento» y «Mover el foco a la fila siguiente»; los
  atajos de vista nuevos no actúan sin la vista montada (comportamiento genérico ya probado
  en `:148-157`); con el interruptor apagado no responden (cubierto por `:158-193`).
- `DocumentUploadCard.test.tsx`:
  - `Alt+U` dispara `click` del input (espía como `:160-173`); con `disabled` o
    `isSubmitting` no lo dispara.
  - `Alt+A` llama a `onSemanticGroupingChange` con `false`/`true` según el estado actual; con
    `disabled`/`isSubmitting` no llama.
  - `Alt+G` llama a `onSubmit` con archivo válido y sin bloqueo; sin archivo, con error de
    validación o con `submitDisabled`/`disabled`/`isSubmitting` no lo llama.
  - Los atajos no actúan con un diálogo modal abierto (p. ej. vista previa abierta).
  - Usar `fireEvent.keyDown(window, { key: 'u', code: 'KeyU', altKey: true })` (o
    `userEvent.keyboard('{Alt>}u{/Alt}')` si se comprueba que envía `code`).
- `RecentExecutionsCard.test.tsx`: con 4 ejecuciones y `maxItems` 3 (`:80-103`), `Alt+6`,
  `Alt+7` y `Alt+8` llaman a `onViewDetails` con los ids 1.º, 2.º y 3.º; con 2 ejecuciones,
  `Alt+8` no llama; con `isLoading` o `errorMessage`, ninguno llama.
- `DataTable.test.tsx` (helpers `:11-53`; acciones con botones y selección):
  - Desde fuera de la tabla: `Alt+↓` enfoca el primer botón habilitado de la fila 1;
    `Alt+↑` enfoca el de la última.
  - `Alt+↓` repetido baja fila a fila hasta la última y una pulsación más no mueve el foco;
    `Alt+↑` hace lo simétrico.
  - Fila con todos los botones deshabilitados (o sin acciones): el foco cae en su checkbox.
  - Durante `isLoading` o con la tabla vacía no hace nada; las filas de esqueleto y la de
    vacío no se recorren (`data-row`).
  - Al cambiar de fila, el foco no sale de la tabla (no pasa al documento/body).
- Cobertura: cubrir las ramas nuevas (uploads/toggles/submit con y sin guard; recientes con
  0/1/3 ítems y con error; navegación con 0/1/varias filas, extremos, fallback a checkbox,
  fila saltable). No bajar los umbrales globales de `frontend/vitest.config.ts`.

### 7.2 Checklist manual (navegador)

1. Abrir `?`: el panel muestra los nuevos grupos «Vista» y «Tablas» con sus teclas y notas;
   con el interruptor de Ajustes apagado, ningún atajo nuevo responde y el botón del topbar
   sigue abriendo el panel.
2. **Nueva generación**: `Alt+U` abre el diálogo de selección de archivo; con archivo
   elegido vuelve a abrir para reemplazar. `Alt+A` enciende/apaga «Agrupación semántica».
   `Alt+G` con archivo y sin generación activa inicia el envío; sin archivo no hace nada.
   `Alt+6/7/8` abren la 1.ª/2.ª/3.ª de «Generaciones recientes»; si solo hay 2, `Alt+8` no
   hace nada. Mientras se está subiendo/iniciando o con la vista previa abierta, nada
   dispara.
3. **Historial de generaciones**, **Resultados** y **Documentos**: con una lista de varias
   filas, dejar el foco fuera de la tabla y pulsar `Alt+↓` (entra por la primera) y `Alt+↑`
   (entra por la última); moverse con `Alt+↓`/`Alt+↑` fila a fila; en la primera/última ya no
   hay salto; Tab desde la acción entra al checkbox; Espacio marca/desmarca; Enter abre la
   acción enfocada (p. ej. vista previa, ver pipeline, ver resultados).
4. Repetir con la tabla cargando, vacía o en la página 2: los atajos no rompen nada y solo
   recorren las filas visibles de esa página.
5. Escribir en la búsqueda y pulsar `Alt+↓` o `Alt+U`: no debe robar el foco mientras se
   escribe; `Alt+/` sigue enfocando la búsqueda en las cuatro vistas.
6. Probar en Chrome, Edge y Firefox (Windows, teclado en español e inglés): `Alt+U/A/G` y
   `Alt+↓/↑` no abren menús ni gestos del navegador mientras la vista está activa; la consola
   sin errores.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issues-d-24-a-d-28` (este `.md`).
2. Crear la rama `issue_d-28` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-28_atajos_vista_tablas.md` e impleméntalo según su tabla §6 y
las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-5. Al terminar actualiza el
issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los comandos y del
checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1 a D-5 están fijadas en §5.6. El responsable confirmó en chat el
2026-12-28 el mapa de teclas de §5.1 (D-1), la navegación entre filas (D-2) y los dos grupos
nuevos del panel de ayuda (D-4).

## 9. Riesgos

- **Teclas del navegador o del sistema:** `Alt+letra` puede abrir menús de Firefox/Chrome en
  Windows si el navegador la captura antes y, cuando la vista no está montada, no hay quien
  llame a `preventDefault()` (el hook solo existe con la vista montada). Elegidas letras sin
  acceso directo conocido (`U`, `A`, `G`) y evitadas `Alt+F/P/M` (Vimium) y `Alt+F4/Tab/←/→`;
  aun así la checklist manual pide probar Chrome, Edge y Firefox y, si alguna letra abre un
  menú, cambiarla en el catálogo (una línea de `keys`/matcher).
- **Vimium:** con el interruptor del sitio activado, Vimium puede seguir capturando `?` y `/`
  (d-14); los nuevos usan `Alt` y no chocan con sus mapeos `Alt` documentados.
- **Test negativo existente:** `Alt+6` está hoy en la lista de «no activa nada»
  (`shortcuts.test.ts:56`); debe moverse a positivos o el test fallará por diseño.
- **Foco en filas:** un botón deshabilitado no es enfocable; por eso el fallback al checkbox
  y luego saltar la fila. La fila de vacío puede contener un botón («Limpiar filtros») dentro
  de la celda `colSpan`; por eso se seleccionan solo `tbody tr[data-row]` y no cualquier `tr`.
- **Página y filtros:** los atajos operan sobre las filas ya pintadas (página actual); si la
  página queda sin filas al paginar con foco dentro, el atajo simplemente no hace nada; no
  cambiar de página ni de filtro.
- **Campos de escritura:** `resolveShortcut` ignora todo mientras se escribe en un input de
  texto/textarea/select/contenteditable; es la regla de d-14 y se documenta en el `note` de la
  ayuda para que no sorprenda.
- **Doble listener:** el hook registra un `keydown` por atajo y por componente montado; los
  componentes de generación y la `DataTable` se montan una vez por vista, no hay duplicados;
  limpiar en el cleanup lo hace el propio hook (`usePageShortcut.ts:24-25`).
- **Presupuesto:** sin dependencias; los componentes de generación ya son de carga inicial y
  `DataTable` ya está en el chunk compartido; `perf:check` no debe moverse (anotarlo).
- **Solapamientos de la tanda:** d-26 (aviso) y d-27 (subtítulo) tocan `GenerationPage.tsx`;
  este issue no, así que sus ramas no chocan en ese archivo; las tres tocan
  `GenerationPage.test.tsx` por lados distintos (d-26 el aviso, d-27 el subtítulo, este no).

## 10. Criterios de cierre

- [x] `Alt+U`, `Alt+A`, `Alt+G` y `Alt+6/7/8` funcionan en Nueva generación con los guards de
      §5.2 y no hacen nada con modales abiertos, en campos de escritura o en estados
      bloqueados.
- [x] `Alt+↓`/`Alt+↑` mueven el foco entre las filas visibles de las tres tablas según §5.3
      (entrada por primera/última, fallback a checkbox, extremos sin cambio, solo página
      actual, nada en carga/vacío).
- [x] El panel `?` muestra los grupos «Vista» y «Tablas» con descripciones, notas y teclas
      correctas; el interruptor apaga todo; los atajos existentes no cambian.
- [x] Tests de §7.1 actualizados/nuevos (incluido `Alt+6` movido de negativos); `npm run
      lint`, `npm run build`, `npm run test`, `npm run test:coverage` y `npm run perf:check`
      en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); sin tocar provider, preferences,
      Trazabilidad ni dependencias.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `58ab92d` (2026-12-28) |
|---|---|
| Catálogo, matchers y reglas | `frontend/src/app/shortcuts/shortcuts.ts:8,16-33,35-45,51-61,63-103,105-138` |
| Provider y hook de vista | `shortcuts/ShortcutsProvider.tsx:21-47` · `shortcuts/usePageShortcut.ts:10-27` |
| Panel de ayuda y botón | `shortcuts/ShortcutsHelpDialog.tsx:13,50-68,77-95` · `app/AppShell.tsx:48-53` |
| Búsquedas con `data-shortcut-search` | `features/generation/pages/GenerationsPage.tsx:219` · `ExecutionFiltersCard.tsx:46` · `DocumentFiltersCard.tsx:46` · `traceability/components/SearchBar.tsx:31,91` |
| Nueva generación | `features/generation/components/DocumentUploadCard.tsx:131-135,155-160,246-291,322-330,334-345` · `RecentExecutionsCard.tsx:27-38,80-123` · `pages/GenerationPage.tsx:14,104-122` |
| Tablas y acciones | `shared/components/DataTable.tsx:101-108,180-193,199-306` · `DocumentsTableCard.tsx:190-240,301` · `GenerationListCard.tsx:331-385,420` · `ExecutionHistoryTableCard.tsx:204-239,303` |
| Paginación que reciben las tablas | `features/generation/pages/GenerationsPage.tsx:120` · `history/hooks/useHistoryQuery.ts:39-40` · `history/utils/historyQuery.ts:124` |
| Tests actuales | `shortcuts/shortcuts.test.ts:17-66` · `ShortcutsProvider.test.tsx:58-66,139-157,158-193` · `DocumentUploadCard.test.tsx:160-173` · `RecentExecutionsCard.test.tsx:80-101` · `DataTable.test.tsx:11-53` |
| Issue de GitHub | #185 (OPEN, «Mejorar los atajos del teclado») |

## 12. Pendientes para la serie (d-30+; NO en este issue)

- Resto de la tanda: d-24 (colores de los iconos del archivo), d-25 (estado duplicado en el
  pipeline), d-26 (quitar el aviso superior de generación en curso), d-27 (textos de
  descripción redundantes) y d-29 (aviso uniforme del tope de 100 en las tablas).
- Atajos para filtros/orden/paginación o botones de lote si, tras probar estos, el
  responsable pide más (hoy se consideran cubiertos por Tab; ver §5.5).
- Accesibilidad por teclado del grafo de Trazabilidad y de la vista «Ver resultados» (fuera
  por d-14 D-8 y por #185; se decidirá con la presentación de resultados).
- El siguiente número libre tras la tanda es d-30.

## 13. Estado de implementación

**Estado:** 🟡 implementado (2026-12-28), en la rama `issue_d-28`; pendiente de revisión.

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2 (`frontend/src` no cambió entre `58ab92d` y `20b3a0d`, base de la rama). Sin
desviaciones respecto a §5. `altDigit` se generaliza en `altCode`, que también usan `Alt+U/A/G`. Con el foco
en la cabecera de la tabla se entra por la primera o la última fila, igual que desde fuera.

### 13.2 Evidencia de pruebas

Con Node 24.24.0: con la 22.12 instalada en el equipo `jsdom` no arranca, tampoco en `main`. Por falta de
RAM, las dos suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 2 workers) unidos con
`--merge-reports`, y en parte de ellos con `--testTimeout=20000`: con el equipo cargado, algunos tests pasaban
por poco de los 5 s por defecto. Los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 85 passed (85) · Tests 892 passed (892)
npm run test:coverage   Test Files 85 passed (85) · Tests 892 passed (892)
                        Statements 98.83 % · Branches 96.83 % · Functions 98.94 % · Lines 99.28 %
npm run perf:check      inicial 225.4 kB gzip (≤ 250) · chunk más pesado 147.3 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×850, con las
respuestas de la API simuladas. No se probó contra un backend real.

| # | Resultado |
|---|---|
| 1 | ✔ Grupos «Vista» (6 filas) y «Tablas» (2). Con el interruptor apagado no responden `Alt+A` ni `Alt+6`, y el botón del topbar abre el panel |
| 2 | ✔ `Alt+U` con y sin archivo, `Alt+A`, `Alt+G`, `Alt+6/7/8`; sin archivo o sin 3.ª reciente no hacen nada; con la vista previa abierta tampoco. Bloqueo durante la subida, solo con los tests |
| 3 | ✔ En las tres tablas: entrada por la primera y la última, fila a fila y tope en el extremo. Tab, Espacio y Enter nativos no se probaron aparte |
| 4 | ✔ Tabla vacía y página 2: solo recorre las filas visibles. Cargando, solo con los tests |
| 5 | ✔ Escribiendo en la búsqueda `Alt+↓` no roba el foco; `Alt+/` sigue enfocándola en las tres vistas con tabla. En Trazabilidad no se probó |
| 6 | ◐ Solo Edge sin ventana, sin errores de consola. **Falta probar a mano Chrome, Edge y Firefox con ventana** (menús del navegador y teclado en español) |

### 13.4 Cierre

Pendiente: el responsable revisa y pasa la cabecera a ✅.
