# Issue d-14 — Atajos de teclado nativos de la SPA y panel de ayuda (`?`)

> **Estado:** 🔲 redactado (2026-12-22; pendiente de implementar)
> **Rama:** este .md vive en `issue_d-14`, empujada a `origin/issue_d-14` (base `main`
> `f2aa847`, 2026-12-21). La implementación parte de esta rama (o de una nueva creada desde
> ella) para que el .md y el código viajen juntos; `main` no se toca.
> **Numeración:** d-14. **NO consume** d-15+ (pendientes de la serie). Comprobado el
> 2026-12-22 en todas las ramas remotas (`git ls-tree --name-only origin/<rama>
> frontend/docs/issues/`) y en GitHub (`gh issue list -R carlos-cas3/GenerateCases --state
> all`): no existe d-14 ni otro issue de atajos de teclado. Relacionados en GitHub: ninguno
> específico; el atajo `/` de la vista de Trazabilidad (d-10) se conserva sin regresión (§2.2).
> **Prioridad:** media · **Depende de:** nada funcional (se apoya en `NAV_ITEMS`, `ROUTES`,
> `AppShell` y el router ya existentes) · **Tipo:** frontend (sistema de atajos de teclado,
> panel de ayuda y tests); sin backend, sin contrato, sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar, con refs verificadas sobre
> `main` (`f2aa847`) el 2026-12-22. Quien implementa contrasta §2 con el árbol vivo antes de
> tocar; si algo no coincide (p. ej. cambian `NAV_ITEMS` o las rutas), lo anota en §13 y lo
> consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones del responsable fijadas (2026-12-22):** D-1 atajos nativos de la SPA (sin
> extensión ni librería de hotkeys); D-2 `?` (Shift+/) abre un panel de ayuda con la lista
> de atajos, al estilo de la documentación; D-3 convivencia con Vimium (no depender de la
> extensión ni chocar con sus teclas); D-4 sin detección automática de extensiones: el
> panel de ayuda lleva un interruptor manual «Atajos de la página» (activado por defecto,
> persistido en `localStorage`) para desactivar o reactivar todos los atajos del sitio. El
> atajo `/` de la vista de Trazabilidad (d-10) se conserva sin regresión.

## 1. Qué hay que hacer (resumen ejecutivo)

Añadir a la SPA un sistema **nativo** de atajos de teclado y un **panel de ayuda** que
liste los atajos disponibles. El responsable lo pidió así el 2026-12-22: quiere lo mismo
que da la extensión Vimium (letras y atajos mapeados), pero integrado en la página y sin
depender de ninguna extensión; al pulsar `?` (Shift+/) en cualquier vista debe abrirse la
lista de atajos, como en una página de documentación.

Hoy la SPA no tiene un sistema de atajos global: solo existe `/` en la vista de
Trazabilidad (`SearchBar`) y el manejo puntual de `Escape` en dos paneles y en los diálogos
MUI. Se construye sin dependencias nuevas: un catálogo de atajos (fuente única), un
proveedor con el listener `keydown`, un hook para atajos de página, un diálogo MUI de ayuda,
un módulo pequeño de preferencias del navegador (reutilizable para futuras preferencias;
O-9) que guarda el interruptor manual para activar o desactivar los atajos del sitio en
este navegador (D-4), y tests en vitest. Los atajos de navegación usan `NAV_ITEMS` y
`ROUTES` como fuente
única y llevan modificador (`Alt+1..5`), salvo `?`, para no chocar con Vimium ni con la
escritura. No se detecta ninguna extensión: el responsable descartó esa vía (una página no
puede saber de forma fiable qué extensiones tiene el navegador; §5.5) y prefirió un
interruptor de encendido/apagado. No cambia el backend ni la lógica de las vistas; todas
las acciones siguen disponibles con ratón y teclado estándar.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `f2aa847` el 2026-12-22.

### 2.1 Navegación y shell

- Las rutas están en `frontend/src/app/paths.ts:4-12`: `/` (Nueva generación),
  `/generations`, `/generations/:executionId`, `/results`, `/results/:executionId`,
  `/documents`, `/settings`.
- `NAV_ITEMS` (`frontend/src/app/navigation.tsx:9-34`) define las cuatro opciones del
  topbar: Nueva generación, Historial de generaciones, Resultados y Documentos.
  Configuración **no** está en `NAV_ITEMS`: es un `IconButton` aparte en `AppShell`
  (`frontend/src/app/AppShell.tsx:83-91`).
- `AppShell` (`AppShell.tsx:48-97`) es la ruta «layout»: topbar + `Outlet`. `handleNavigate`
  (`:61-65`) busca el `href` en `NAV_ITEMS` y navega; el guard de acceso (`:67-74`) monta
  `AccessCheck` en `checking`, redirige a Configuración si `status === "needs_token"` y no
  se está ya en `/settings`, y en el resto monta `Outlet`. El layout se renderiza con
  `AppLayout` (`:76-96`) y sus `actions` llevan el botón de Configuración.
- `AppLayout` (`frontend/src/components/layout/AppLayout.tsx:81-172`) pinta el topbar con
  la navegación (`:117-167`), el hueco de `actions` (`:170`) y el drawer móvil (`:174-228`).
- `App` (`frontend/src/app/App.tsx:6-10`) monta `AppProviders` y `RouterProvider`. Los
  providers globales (`frontend/src/app/providers/AppProviders.tsx:8-14`) están **fuera**
  del router: solo `ThemeProvider`, `CssBaseline` y `AuthProvider`; no pueden usar
  `useNavigate`.
- No hay ningún sistema de atajos, `useHotkeys`, `aria-keyshortcuts` ni panel de ayuda en
  el código.

### 2.2 Lo único que hoy responde al teclado

- **Trazabilidad (`/results/:id`):** `SearchBar` (`frontend/src/features/traceability/
  components/SearchBar.tsx`) registra un listener propio en `window` (`:25-42`): con `/`
  (sin Ctrl/Meta/Alt y sin foco en campo de escritura, `isTypingTarget` `:11-13`) hace
  `preventDefault()` y enfoca la búsqueda global. Muestra la pista `<kbd>/</kbd>` (`:113`)
  y su navegación interna con flechas/Enter/Escape está en `:51-74`. Se monta en
  `TraceabilityExplorer.tsx:196`. Test del atajo: `SearchBar.test.tsx:181-210`.
- **Escape:** cierra `ArtifactDrawer` (`ArtifactDrawer.tsx:100-104`) y `IssuesPanel`
  (`IssuesPanel.tsx:22-26`), ambos con listener propio en `window`. Los diálogos MUI cierran
  con Escape por su `onClose` por defecto (p. ej. `ConfirmDeleteDocumentDialog.tsx:51-62`,
  sin `disableEscapeKeyDown`).
- **Teclado estándar de accesibilidad:** la zona de arrastre/subida responde a Enter y
  Espacio (`DocumentUploadCard.tsx:143-148`), el nombre truncado se expande con Enter
  (`TruncatedFileName.tsx:35-40`), y botones, enlaces y `IconButton` de MUI responden a
  Enter/Espacio y Tab.
- **Campos de búsqueda que un atajo de búsqueda podría enfocar:**
  - Historial de generaciones: `TextField` «Buscar por documento» en
    `GenerationsPage.tsx:189-195` (filtros inline, `role="search"`).
  - Resultados: `ExecutionFiltersCard.tsx:34-40` (`TextField` «Buscar por nombre del
    documento»).
  - Documentos: `DocumentFiltersCard.tsx:34-40` (`TextField` «Buscar por nombre del
    documento»).
  - Trazabilidad: `SearchBar` (búsqueda global de artefactos).

### 2.3 Lo que no existe

- No hay panel de ayuda de atajos, ni pista visible de que existan (salvo el `/` de
  Trazabilidad).
- No hay librería de hotkeys en `package.json`: dependencias en `package.json:16-25`
  (`react`, `react-dom`, `react-router-dom`, MUI, Emotion, `cytoscape`, `fflate`).
- No hay un módulo de preferencias del navegador: el único uso de `localStorage` del
  frontend es el token de acceso (`frontend/src/shared/api/accessToken.ts:8-32`); una
  preferencia nueva debería nacer con un almacén común (O-9).
- No hay atajos de navegación entre vistas ni de foco de búsqueda fuera de Trazabilidad.

### 2.4 Restricciones del repo que la implementación debe respetar

- **Tests y cobertura:** hay runner vitest (`package.json:13-14`: `npm run test` y
  `npm run test:coverage`; `vitest.config.ts:10-29`, umbrales globales 95 % sentencias,
  90 % ramas, 95 % funciones y 95 % líneas en `:22-27`).
- **CI del frontend:** `.github/workflows/frontend-ci.yml:52-65` corre `npm run lint`,
  `npm run build`, `npm run perf:check` y `npm run test:coverage` (y SonarCloud).
- **Presupuesto de rendimiento:** `frontend/scripts/perf-budget.mjs:31-34` fija 250 kB gzip
  para la carga inicial y 200 kB para el chunk diferido más pesado; lo medido es 219,4 kB
  inicial, del que `index` (shell, router, vista índice) son 9,8 kB (`docs/performance.md`
  `:29-36,75`). El código nuevo entra en el chunk inicial al montarse en `AppShell`: debe
  ser pequeño y sin imports pesados; no importar iconos por el barril.
- **ESLint:** `react-refresh/only-export-components` activo
  (`frontend/eslint.config.js:11-20`): la lógica pura va en `.ts` y los componentes en
  `.tsx`; no mezclar exports de helpers y componentes en el mismo archivo.
- **Idioma:** textos visibles, aria-labels y mensajes en español, como el resto de la SPA.

## 3. Objetivos medibles

1. En cualquier vista de la SPA (sin foco en campo de escritura y sin otro diálogo modal
   abierto), `?` (Shift+/) abre el diálogo «Atajos de teclado» con los atajos agrupados
   (Navegación, Ayuda, Búsqueda) y cada tecla en `<kbd>`. Se cierra con `?` otra vez, con
   Escape, con el botón Cerrar o con clic fuera.
2. Los atajos globales de navegación `Alt+1`…`Alt+5` llevan a Nueva generación, Historial
   de generaciones, Resultados, Documentos y Configuración usando `ROUTES`/`NAV_ITEMS` (sin
   URLs duplicadas) y respetan el guard de `AppShell`: con `checking` no navegan; con
   `needs_token` no se sale de Configuración.
3. Existe un atajo con modificador para abrir el panel de ayuda, `Ctrl+/` (`Cmd+/` en
   macOS), que no colisiona con los mapeos por defecto de Vimium; el propio panel explica
   la convivencia con Vimium (§5.5).
4. Los atajos no se disparan cuando el foco está en `input`, `textarea`, `select` o un
   elemento `contenteditable`; ni cuando hay un diálogo modal abierto (salvo que sea el
   propio panel de ayuda, donde `?`/`Ctrl+/` lo cierran); ni cuando el evento ya fue
   manejado (`defaultPrevented`); ni con modificadores extra no previstos; ni con
   `event.repeat` (mantener pulsada la tecla no repite la acción).
5. `Alt+/` enfoca el campo de búsqueda de la vista activa cuando existe (Historial de
   generaciones, Resultados, Documentos y Trazabilidad); en vistas sin búsqueda no hace
   nada. En Trazabilidad, `/` sigue enfocando la búsqueda global de artefactos igual que
   hoy.
6. El botón de ayuda del topbar (aria-label «Atajos de teclado», con Tooltip) abre el mismo
   panel y funciona con ratón y con teclado; no es la única vía (el atajo y el botón
   conviven).
7. Tests nuevos en vitest cubren el matcher y las exclusiones, el panel, las preferencias
   del navegador, la navegación y la búsqueda; los tests existentes (en particular
   `SearchBar.test.tsx:181-210`) siguen en verde. `npm run lint`, `npm run build`,
   `npm run test`, `npm run test:coverage` y `npm run perf:check` pasan.
8. Sin dependencias nuevas (`package.json`/`package-lock.json` intactos), sin cambios de
   backend ni de contrato, sin errores de consola en la prueba manual.
9. El panel de ayuda tiene un interruptor «Atajos de la página» (D-4): activado por
   defecto; su estado se guarda como preferencia del navegador mediante el módulo de
   preferencias (O-9, no una clave ad hoc por consumidor). Desactivado, ningún atajo del
   sitio se ejecuta (incluidos `?`, `Ctrl/Cmd+/`, `Alt+1..5`, `Alt+/` y el `/` de
   Trazabilidad); el botón del topbar sigue abriendo el panel (es un clic) y desde ahí se
   reactivan; con preferencia ausente o corrupta se asume activado sin errores de consola.

## 4. Alcance

**Dentro**

- Módulo nuevo de atajos del frontend (ubicación recomendada `frontend/src/app/shortcuts/`,
  ver O-2): catálogo/definición, utilidades puras de coincidencia y exclusión, provider
  con el listener global, hook de atajos de página, diálogo de ayuda y sus tests.
- `AppShell`: montar el provider y añadir el botón de ayuda en `actions`.
- Módulo de preferencias del navegador (`frontend/src/shared/preferences/`, O-9) con la
  preferencia `shortcutsEnabled` (por defecto activada) e interruptor «Atajos de la
  página» en el panel de ayuda, cableado al provider y a `SearchBar` (D-4, §5.2 y §5.4).
- Integración de la búsqueda: marcar los cuatro campos de búsqueda y registrar el atajo de
  foco (`Alt+/`); integrar `SearchBar` (Trazabilidad) con el registro común conservando `/`.
- Tests vitest y actualización de este issue en sitio.

**Fuera (NO hacerlo aquí)**

- Reasignación o personalización tecla por tecla (distinta del interruptor global de D-4),
  paleta de comandos (`Ctrl+K` u otra), atajos de selección/edición en tablas, atajos para
  descargar/cancelar/eliminar ni navegación por el grafo de Trazabilidad (§12).
- Cualquier cambio en backend, API, `openapi.yaml`, `schema.sql` o despliegues.
- Dependencias nuevas en `package.json`/`package-lock.json` (ni librerías de hotkeys ni
  iconos importados por el barril).
- Cambiar rutas, `NAV_ITEMS` o el comportamiento actual de Escape de los diálogos, drawers
  y paneles existentes; renombrar vistas o etiquetas.
- Traducir textos a otro idioma. Detectar extensiones de mapeo (Vimium, Vimium C,
  Surfingkeys, Tridactyl u otras) o interactuar con ellas (DOM, `chrome-extension://`,
  heurísticas de teclado): no es fiable y queda excluido por D-4; la vía es el interruptor
  manual.

## 5. Diseño

### 5.1 Principios y mecanismo nativo

- **Nativo:** eventos de teclado del navegador (`keydown` en `window`, en fase de burbuja),
  con React y MUI ya presentes. Sin librería de hotkeys (D-1) y sin extensión.
- **Una sola fuente de verdad:** `shortcuts.ts` define cada atajo (id, grupo, teclas,
  descripción y acción) y de ahí salen tanto el listener como el panel de ayuda; así la
  ayuda no puede mentir sobre lo que el teclado hace.
- **Seguro con la escritura y los modales:** el listener ignora campos editables, eventos ya
  consumidos, combinaciones con modificadores inesperados, `event.repeat` y cualquier
  acción de fondo cuando hay un diálogo modal abierto.
- **No pelear con el navegador ni con Vimium:** solo se llama a `preventDefault()` cuando el
  atajo corresponde y se ejecuta de verdad; no se usan listeners en fase de captura ni
  `stopImmediatePropagation()`.
- **Progresivo y accesible:** todas las acciones siguen teniendo botón/enlace; el teclado
  es una vía adicional. El panel tiene título asociado (`aria-labelledby`), foco visible y
  cierre con Escape (comportamiento estándar de MUI); el botón del topbar tiene Tooltip y
  `aria-label`.
- **Control del usuario, sin detección (D-4):** no se intenta detectar Vimium ni otra
  extensión. El panel de ayuda ofrece un interruptor manual para activar o desactivar los
  atajos del sitio en el navegador; con el interruptor apagado el listener no ejecuta nada
  (ni `?` ni `Ctrl/Cmd+/`), pero el botón del topbar sigue abriendo el panel para volver a
  activarlos.

Cómo se dispara, en corto: un `keydown` global comprueba primero si los atajos están
activados (D-4); después, si el objetivo es editable, si hay un modal abierto y si
`event.defaultPrevented`; luego busca una coincidencia en el catálogo activo (global + los
atajos registrados por la vista montada). Si coincide, `preventDefault()` y ejecuta la
acción; si no, no toca el evento (el navegador o la extensión siguen con lo suyo).

### 5.2 Arquitectura recomendada (nombres orientativos; ver O-2/O-3)

- `frontend/src/app/shortcuts/shortcuts.ts` (**NUEVO**, `.ts` puro, testeable sin React):
  - tipos del catálogo (`ShortcutGroup`, `ShortcutDefinition`, acción/contexto);
  - lista de atajos globales: los cuatro de navegación derivados de `NAV_ITEMS` en su orden
    (Alt+1…Alt+4), Configuración (Alt+5), ayuda (`?` y Ctrl/Cmd+/), búsqueda de la vista
    (`Alt+/`) y el `/` de Trazabilidad;
  - helpers puros: `matchesShortcut(eventLike, shortcut)` (o normalización de evento),
    `isEditableTarget(element)`, `hasOpenModal(document)`, `isRepeat`/comprobación de
    `defaultPrevented`, y el matcher de `?` y de `Alt+…`/`Ctrl+…`. La preferencia de
    activación (D-4) no vive aquí: va en el módulo compartido de preferencias (siguiente).
- `frontend/src/shared/preferences/preferences.ts` y `usePreference.ts` (**NUEVOS**, `.ts`
  y hook): almacén de preferencias del navegador (O-9). Tipo `AppPreferences` con
  `shortcutsEnabled: boolean` y `DEFAULT_PREFERENCES` (`shortcutsEnabled: true`); un solo
  objeto JSON versionado en `localStorage` (clave propuesta `testgen.preferences`, p. ej.
  `{"version":1,"values":{"shortcutsEnabled":true}}`), leído con `try/catch` y fusionado
  con los defaults (clave ausente, JSON corrupto o valor de tipo incorrecto → default de
  ese campo sin perder los demás); `readPreferences()`, `writePreference(key, value)`
  (lectura-modificación-escritura) y `usePreference(key)` como hook de estado + guardado.
  Añadir una preferencia nueva es añadir su campo al tipo, su default y (si aplica) su
  control; la lectura/escritura no cambia. Patrón de `try/catch`:
  `frontend/src/shared/api/accessToken.ts:8-32` (el token NO entra en las preferencias:
  es un secreto y conserva su clave).
- `frontend/src/app/shortcuts/ShortcutsProvider.tsx` (**NUEVO**): contexto React
  (`helpOpen`, `openHelp`, `closeHelp`, `toggleHelp`, `registerPageShortcut`,
  `shortcutsEnabled`, `setShortcutsEnabled`), estado del panel, `useNavigate`/`useLocation`,
  listener global en `window` montado una vez con limpieza; resuelve la navegación con
  `NAV_ITEMS`/`ROUTES` y el guard de acceso. Lee `shortcutsEnabled` del módulo de
  preferencias (O-9) y lo guarda al cambiarlo; con `shortcutsEnabled === false` el listener
  sale sin hacer nada (el botón del topbar y el propio interruptor del diálogo funcionan
  porque son clics, no atajos).
  Monta `ShortcutsHelpDialog` y expone el contexto a las vistas.
- `frontend/src/app/shortcuts/ShortcutsHelpDialog.tsx` (**NUEVO**): diálogo MUI de ayuda
  (§5.4), con el interruptor «Atajos de la página» cableado al contexto.
- `frontend/src/app/shortcuts/usePageShortcut.ts` (**NUEVO**): hook para que una vista
  registre un atajo propio mientras está montada (`useEffect` con alta/baja); lo usa
  `SearchBar` para su `/`.
- `frontend/src/app/AppShell.tsx`: envuelve el contenido con `ShortcutsProvider` (dentro
  del router, que es donde viven `useNavigate` y `useLocation`) y añade a `actions`
  (`:82-92`) el `IconButton` de ayuda con `KeyboardOutlinedIcon` (o `KeyboardRounded`),
  `aria-label="Atajos de teclado"` y Tooltip «Atajos de teclado (?)». No se reimplementa el
  guard: los handlers de navegación usan el mismo `navigate` que el menú.
- `frontend/src/app/shortcuts/index.ts` (opcional): barrel de la carpeta; no es necesario
  si las importaciones directas son cortas.
- `SearchBar.tsx`: sustituir el listener propio por `usePageShortcut` conservando
  `isTypingTarget`, la condición de `/` sin modificadores y la pista `<kbd>/</kbd>` (o
  dejarlo como está y solo listarlo; O-4). Si se conserva el listener propio, debe leer el
  mismo estado del interruptor D-4 para que `/` también se apague con los atajos.
- Campos de búsqueda: añadir `data-shortcut-search` (p. ej. en `slotProps.htmlInput` del
  `TextField` o en el `<input>` de `SearchBar`) y que el handler de `Alt+/` enfoque el
  primer `[data-shortcut-search]` visible (`.focus()`); sin coincidencia, no hace nada.

### 5.3 Mapa de atajos recomendado (O-1: propuesta; el responsable no fijó las teclas)

| Grupo | Atajo | Acción | Notas |
|---|---|---|---|
| Navegación | `Alt+1` | Ir a Nueva generación (`/`) | derivado de `NAV_ITEMS[0]` |
| Navegación | `Alt+2` | Ir a Historial de generaciones (`/generations`) | derivado de `NAV_ITEMS[1]` |
| Navegación | `Alt+3` | Ir a Resultados (`/results`) | derivado de `NAV_ITEMS[2]` |
| Navegación | `Alt+4` | Ir a Documentos (`/documents`) | derivado de `NAV_ITEMS[3]` |
| Navegación | `Alt+5` | Ir a Configuración (`/settings`) | botón de `AppShell`, fuera de `NAV_ITEMS` |
| Ayuda | `?` (Shift+/) | Abrir/cerrar «Atajos de teclado» | D-2; con Vimium puede capturarlo Vimium |
| Ayuda | `Ctrl+/` (`Cmd+/` en macOS) | Abrir «Atajos de teclado» | alternativa con modificador para Vimium |
| Búsqueda | `Alt+/` | Enfocar la búsqueda de la vista activa | en Trazabilidad, la búsqueda global |
| Trazabilidad | `/` | Enfocar la búsqueda global de artefactos | comportamiento actual (d-10); no regresión |

Reglas de resolución:

- Para letras, dígitos y `/` se usa `event.code` (`Digit1`…`Digit5`, `Slash`, `Key…`), que
  no depende del layout del teclado; para `?` se usa `event.key === "?"` (en teclados
  español/latinoamericano Shift+`'` u otra tecla pueden producir `?`; `event.key` lo
  cubre sin asumir la posición física).
- Modificadores exactos: `Alt+1..5` exige `altKey && !ctrlKey && !metaKey && !shiftKey`;
  `Alt+/` exige `altKey && !ctrlKey && !metaKey` (acepta `shiftKey` porque en varios
  layouts `/` está en Shift+7); `Ctrl/Cmd+/` exige `(ctrlKey || metaKey) && !altKey`
  (acepta `shiftKey`); `?` exige `event.key === "?"` sin Ctrl/Alt/Meta. Así AltGr
  (Ctrl+Alt en Windows) no activa `Alt+…` por accidente.
- Si `event.repeat`, `event.defaultPrevented` o el objetivo es editable, no se hace nada.
- Si los atajos de la página están desactivados (D-4), el listener no ejecuta nada, ni
  siquiera `?` ni `Ctrl/Cmd+/`; el botón del topbar sigue abriendo el panel (es un clic) y
  el interruptor del panel los reactiva. El `/` de `SearchBar` también debe apagarse.
- Si hay un diálogo modal abierto (`[role="dialog"][aria-modal="true"]` en el DOM, o un
  contador de diálogos del provider), no se ejecutan navegación ni búsqueda ni se abre el
  panel; si el modal abierto es el propio panel de ayuda, `?`, `Ctrl/Cmd+/` y Escape lo
  cierran (toggle). Escape se deja siempre al diálogo MUI correspondiente.
- Guard de acceso: si `status === "checking"`, los atajos de navegación no hacen nada; con
  `needs_token` el guard existente de `AppShell` (`AppShell.tsx:67-74`) redirige a
  Configuración. No se duplica esa lógica.
- El listener se registra una sola vez al montar el provider y se retira al desmontar; los
  atajos de página se quitan al desmontar la vista.

### 5.4 Panel de ayuda

- Diálogo MUI (`Dialog` con `open`, `onClose`, `aria-labelledby`, `aria-describedby`,
  `maxWidth="sm"` o `"md"`, `fullWidth`), con `DIALOG_BACKDROP_SX` y `DIALOG_PAPER_SX` de
  `frontend/src/shared/components/dialogStyles.ts` (patrón de los diálogos existentes,
  p. ej. `ConfirmDeleteDocumentDialog.tsx:51-62`).
- Título «Atajos de teclado». Subtítulo breve: «Pulsa `?` en cualquier momento para abrir
  esta ayuda.»
- Secciones por grupo («Navegación», «Ayuda», «Búsqueda»). Cada fila: descripción a la
  izquierda y teclas a la derecha en `<kbd>` (p. ej. `Alt` + `1`), con estilos de borde,
  fondo y tipografía monoespaciada tomados del tema (`theme.ts:8-36`) sin CSS global nuevo.
- Al final, una nota «Con Vimium» (§5.5) y el botón «Cerrar» (con `autoFocus` o foco en el
  diálogo). Cierra con Escape, con clic fuera (MUI `onClose`), con `?`/`Ctrl/Cmd+/` y con
  el botón.
- Contenido generado desde el mismo catálogo de §5.2 (no una lista duplicada a mano). Los
  atajos de contexto (p. ej. `/` de Trazabilidad) pueden ir con una nota de dónde aplican.
- **Interruptor «Atajos de la página» (D-4):** `Switch` de MUI con `FormControlLabel`
  (o `role="switch"` con nombre accesible), activado por defecto. Al cambiarlo se aplica
  al instante, se guarda en las preferencias del navegador (O-9) y el texto junto al
  interruptor indica «Activados»/«Desactivados»; si está desactivado, una línea explica
  que el botón de teclado del topbar seguirá abriendo este panel para volver a activarlos.
  Solo se muestra el estado del interruptor; no hace falta Snackbar ni aviso adicional
  (decisión del responsable: solo activar/desactivar).
- Accesibilidad: `aria-labelledby` al título, ids con `useId()`, teclas sin `aria-hidden`,
  foco atrapado por MUI; el botón del topbar (`aria-label="Atajos de teclado"`, Tooltip)
  abre el mismo panel.

### 5.5 Convivencia con Vimium y con el navegador

- Vimium, con sus mapeos por defecto, captura teclas **sin modificador** (`?` para su
  ayuda, `/` para su modo de búsqueda en página, `j/k`, `g` + letra, `f`, `d`, `u`, etc.).
  Por eso:
  - salvo el `/` ya existente de Trazabilidad, el sitio **no** asigna acciones a teclas
    sueltas ni a secuencias tipo `g` + letra (eso duplicaría a Vimium y chocaría con él);
  - todos los atajos globales del sitio llevan `Alt` o `Ctrl/Cmd` en combinaciones que
    Vimium no mapea por defecto (sus mapeos con `Alt` son un puñado, p. ej. `Alt+F`,
    `Alt+P` y `Alt+M`, ninguno un dígito ni `/`); Vimium deja pasar las teclas que no tiene
    mapeadas;
  - `?` sigue siendo el atajo pedido (D-2) y funciona en navegadores sin Vimium; con
    Vimium activo suele abrir la ayuda de Vimium, así que el panel ofrece `Ctrl/Cmd+/`
    como alternativa y explica cómo añadir el dominio de la SPA a «Excluded URLs» de
    Vimium si se prefiere que `?` llegue a la página. No se detecta la extensión ni se
    intenta robarle teclas;
  - el `/` de Trazabilidad se conserva tal cual (no regresión): con Vimium activo puede quedar
    capturado por la extensión; su alternativa con modificador es `Alt+/`.
- **Sin detección de extensiones (D-4):** una página web no puede saber de forma fiable qué
  extensiones tiene el navegador. Los content scripts (Vimium y similares) corren aislados
  del JS de la página, no hay una API para enumerar extensiones, su rastro en el DOM solo
  aparece cuando actúan y, si capturan `?` o `/` con `preventDefault`/`stopPropagation`, la
  página ni se entera de la pulsación. Los trucos de `chrome-extension://ID/...` dependen
  del ID de cada extensión, de que exponga recursos web y cambian por navegador (en Firefox
  el ID es un UUID por perfil); además habría que cubrir Vimium C, Surfingkeys, Tridactyl…
  Por eso no se detecta nada: la salida es el interruptor manual de D-4 y, para `?`, la
  alternativa `Ctrl/Cmd+/` y la nota de exclusión en Vimium.
- **No usar combinaciones reservadas:** `Ctrl+K` (omnibox/búsqueda del navegador),
  `Ctrl+L`, `Ctrl+T`, `Ctrl+W`, `Ctrl+N`, `Ctrl+1..9` (pestañas), `Alt+F4`, `Alt+Tab`,
  `Alt+←/→` (atrás/adelante), `F1`, `F5`, `Ctrl+R`. `Alt+1..5` y `Alt+/` no están
  reservadas en Chrome/Edge/Firefox actuales; si se cambia el mapa (O-1), comprobar antes
  en los cuatro navegadores.
- **Teclado español/latinoamericano y AltGr:** usar `event.code` para dígitos y `/`, y
  `event.key === "?"` para la ayuda; exigir modificadores exactos para que AltGr
  (`Ctrl+Alt`) no dispare `Alt+…`; probar el checklist §7.2 con y sin Shift.
- El atajo `/` de `SearchBar` mantiene su condición actual: `key === "/"`, sin
  Ctrl/Meta/Alt y con `isTypingTarget` (`SearchBar.tsx:29-35`).

### 5.6 Decisiones cerradas (responsable, 2026-12-22)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Atajos de teclado **nativos** de la SPA (eventos de teclado + React; sin Vimium ni librería de hotkeys). | Cerrada (responsable) |
| D-2 | `?` (Shift+/) abre/cierra un panel de ayuda con la lista de atajos, al estilo de la documentación. | Cerrada (responsable) |
| D-3 | Convivencia con Vimium: los atajos del sitio no chocan con sus mapeos por defecto (nada de letras sueltas sin modificador), hay alternativa con modificador para la ayuda y el panel documenta la convivencia; no se depende de la extensión. | Cerrada (responsable) |
| D-4 | Sin detección automática de extensiones. El panel de ayuda lleva un interruptor manual «Atajos de la página» (activado por defecto, guardado como preferencia del navegador en `localStorage`) que apaga o reactiva todos los atajos del sitio en este navegador; desactivado, el botón del topbar sigue abriendo el panel para reactivarlos. Sin notificación aparte: el estado del interruptor es la señal. | Cerrada (responsable, 2026-12-22) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/app/shortcuts/shortcuts.ts` (**NUEVO**) | Catálogo/definición de atajos (grupos, teclas, descripción) y helpers puros: coincidencia, exclusión de campos editables/modales y modificadores exactos. |
| 2 | `frontend/src/app/shortcuts/ShortcutsProvider.tsx` (**NUEVO**) | Contexto, listener global `keydown`, estado del panel y del interruptor (`shortcutsEnabled`, vía módulo de preferencias O-9), registro de atajos de página, navegación con `useNavigate` y `ROUTES`/`NAV_ITEMS`; con el interruptor apagado el listener no ejecuta nada. |
| 3 | `frontend/src/app/shortcuts/ShortcutsHelpDialog.tsx` (**NUEVO**) | Diálogo MUI «Atajos de teclado» agrupado, `<kbd>`, nota de Vimium, interruptor «Atajos de la página» (D-4) y botón Cerrar. |
| 4 | `frontend/src/app/shortcuts/usePageShortcut.ts` (**NUEVO**) | Hook para registrar un atajo de vista mientras está montada (lo usa `SearchBar`). |
| 5 | `frontend/src/shared/preferences/preferences.ts` y `frontend/src/shared/preferences/usePreference.ts` (**NUEVOS**) | Almacén de preferencias del navegador (O-9): tipo `AppPreferences` + defaults (`shortcutsEnabled: true`), lectura/escritura JSON tolerante a fallos en `localStorage` y hook `usePreference`; base para futuras preferencias. |
| 6 | `frontend/src/app/AppShell.tsx` | Monta `ShortcutsProvider`; añade el `IconButton` de ayuda en `actions` (`:82-92`) con Tooltip/aria-label. Guard y navegación intactos. |
| 7 | `frontend/src/features/traceability/components/SearchBar.tsx` | Registra su `/` en el provider (sustituyendo el listener propio o coexistiendo; O-4); conserva `isTypingTarget` y `<kbd>/</kbd>`; respeta el interruptor D-4. |
| 8 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Marca `data-shortcut-search` en el `TextField` «Buscar por documento» (`:189-195`). |
| 9 | `frontend/src/features/history/components/ExecutionFiltersCard.tsx` | Marca `data-shortcut-search` en el `TextField` de búsqueda (`:38-40`). |
| 10 | `frontend/src/features/documents/components/DocumentFiltersCard.tsx` | Marca `data-shortcut-search` en el `TextField` de búsqueda (`:38-40`). |
| 11 | `frontend/src/features/traceability/components/SearchBar.tsx` | `data-shortcut-search` en el `<input>` de la búsqueda global (si se adopta O-5). |
| 12 | `frontend/src/app/shortcuts/shortcuts.test.ts`, `ShortcutsProvider.test.tsx` / `ShortcutsHelpDialog.test.tsx`, `frontend/src/shared/preferences/preferences.test.ts` (**NUEVOS**) y `frontend/src/app/AppShell.test.tsx` | Tests de matcher, exclusiones, panel, preferencias/interruptor (D-4), navegación, búsqueda y botón de ayuda. |
| 13 | `frontend/docs/issues/issue_d-14_atajos_teclado_ayuda.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- `frontend/package.json`, `frontend/package-lock.json` (sin dependencias nuevas),
  `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`.
- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render y README raíz.
- `frontend/src/app/navigation.tsx` (`NAV_ITEMS`), `frontend/src/app/paths.ts` y
  `frontend/src/app/routes.tsx` (solo se consumen; no se renombran vistas ni rutas).
- `frontend/src/components/layout/AppLayout.tsx` (salvo que se decida otro punto de
  montaje, O-3), `frontend/src/app/providers/AppProviders.tsx` (está fuera del router),
  `AuthProvider` y `shared/api/**`.
- Los diálogos, drawers y paneles existentes (`Confirm*Dialog`, `StageDetailDialog`,
  `DocumentPreviewDialog`, `ArtifactDrawer`, `IssuesPanel`): no se cambia su Escape, su
  foco ni su comportamiento.
- La lógica de negocio de generación, resultados, documentos, historial y trazabilidad
  (solo la marca del campo de búsqueda y el registro de `/` en `SearchBar`).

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

Casos que deben cubrir los tests nuevos (los nombres son orientativos):

- `shortcuts.test.ts` (puro, sin React): `?` con `event.key === "?"` sin modificadores;
  `Alt`+`Digit1..5` con y sin Shift; `Alt`+`Slash` con y sin Shift; `Ctrl/Cmd`+`Slash`;
  no coincide con `Ctrl+Alt` (AltGr), ni con un modificador extra, ni con
  `defaultPrevented`, ni con `repeat`; `isEditableTarget` para `input`, `textarea`,
  `select`, `contenteditable` y no para `button`/`div`; `hasOpenModal` con
  `[role="dialog"][aria-modal="true"]`.
- `ShortcutsHelpDialog.test.tsx` / `ShortcutsProvider.test.tsx` (Testing Library +
  `fireEvent.keyDown(window, …)`): `?` abre el diálogo «Atajos de teclado» con secciones y
  `<kbd>`; `?` de nuevo, Escape, Cerrar y clic fuera lo cierran; `?` con foco en un
  `<input>` no lo abre; con un `div[role="dialog"][aria-modal="true"]` ajeno no lo abre;
  los botones del panel se pueden activar por teclado.
- Navegación (ampliación de `AppShell.test.tsx` o test propio con `MemoryRouter`): `Alt+1`
  … `Alt+5` cambian de vista y marcan `aria-current` en el menú; con `status: "checking"`
  no navegan; con `status: "needs_token"` desde `/results` el guard existente mantiene la
  vista de Configuración; el botón «Atajos de teclado» del topbar abre el panel.
- Búsqueda: `Alt+/` enfoca el campo con `data-shortcut-search` (en las cuatro vistas); sin
  campo visible no pasa nada; `/` en Trazabilidad sigue enfocando la búsqueda global (test
  existente `SearchBar.test.tsx:181-210` en verde).
- Módulo de preferencias (`preferences.test.ts`, puro): `readPreferences()` devuelve los
  defaults con la clave ausente o JSON corrupto; ignora claves desconocidas y valores de
  tipo incorrecto sin tirar las demás; `writePreference()` hace round-trip, no pisa otras
  preferencias y no lanza si `localStorage` falla; añadir una segunda preferencia al tipo y
  a los defaults no requiere tocar la lectura/escritura (`usePreference` se puede probar
  con `renderHook` o a través del panel).
- Interruptor y persistencia (D-4): por defecto los atajos están activados; al apagar el
  interruptor del panel se guarda `shortcutsEnabled: false` en las preferencias y `?`,
  `Ctrl/Cmd+/`, `Alt+1..5`, `Alt+/` y el `/` de `SearchBar` dejan de ejecutarse; el botón
  «Atajos de teclado» del topbar sigue abriendo el panel y desde ahí se reactivan; con
  preferencia ausente/corrupta o `localStorage` que lanza excepción se asume activado y la
  UI no rompe.
- Cobertura: los archivos nuevos deben quedar cubiertos para no romper los umbrales de
  `vitest.config.ts:22-27` (hoy 95/90/95/95).

### 7.2 Checklist manual (navegador; con y sin Vimium)

1. Abrir la SPA (local con `npm run dev` o `npm run preview`) y pulsar `?`: se abre el
   diálogo «Atajos de teclado» con «Navegación», «Ayuda» y «Búsqueda», las teclas en
   `<kbd>` y la nota «Con Vimium»; Escape, `?`, Cerrar y clic fuera lo cierran.
2. Con foco en un campo de búsqueda (p. ej. Resultados → «Buscar por nombre del
   documento»), pulsar `?`: se escribe `?` en el campo; no se abre el diálogo. Igual en
   `textarea`/`contenteditable` si se prueba.
3. `Alt+1`…`Alt+5` cambian de vista (Nueva generación, Historial de generaciones,
   Resultados, Documentos, Configuración) y el menú marca la opción activa; probar en
   teclado español o latinoamericano, con y sin Shift.
4. `Alt+/` enfoca la búsqueda en Historial de generaciones, Resultados, Documentos y
   Trazabilidad; en una vista sin búsqueda (p. ej. Configuración) no hace nada; en
   Trazabilidad, `/` sigue enfocando «Búsqueda global de artefactos».
5. Con un diálogo existente abierto (p. ej. confirmar eliminación en Documentos): `Alt+1`
   no navega a espaldas del modal y `?` no abre la ayuda encima; Escape sigue cerrando el
   modal como hasta ahora.
6. En Configuración con clave pendiente (`needs_token`): `Alt+3` no saca de la vista de
   acceso; el guard mantiene la redirección a Configuración.
7. Botón de ayuda del topbar: visible, con Tooltip y `aria-label`; abre y cierra el mismo
   panel; en ancho móvil (390 px) sigue siendo accesible; no solapa el botón de
   Configuración.
8. Con Vimium activo (si está disponible): `?` abre la ayuda de Vimium; `Ctrl+/` abre el
   panel del sitio; `Alt+1..5` y `Alt+/` funcionan; con el dominio en Excluded URLs de
   Vimium, `?` abre el panel del sitio. El `/` de Trazabilidad se comporta como antes (si
   Vimium lo captura, es de Vimium; no hay regresión del código).
9. Sin errores ni advertencias en consola; al cerrar el panel el foco vuelve de forma
   razonable; no hay scroll inesperado.
10. Interruptor «Atajos de la página»: en el panel de ayuda, desactivarlo → `?`, `Ctrl+/`,
    `Alt+1..5`, `Alt+/` y el `/` de Trazabilidad dejan de responder al instante; el botón
    del topbar sigue abriendo el panel (con el interruptor visiblemente apagado); recargar
    mantiene los atajos desactivados; reactivarlo desde el panel devuelve el
    funcionamiento normal y persiste tras recargar; sin errores de consola.
11. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
    `npm run perf:check` en verde; anotar en §13 el tamaño de la carga inicial.

### 7.3 Orden de trabajo, commits y handoff

1. El implementador parte de `origin/issue_d-14` (donde vive este .md) o de una rama nueva
   creada desde ella; **no trabaja en `main`**.
2. Implementación en commits que compilen: (a) módulo de preferencias (O-9), módulo de
   atajos y tests; (b) integración en `AppShell`, búsqueda y `SearchBar` + tests;
   actualizar este .md en sitio (cabecera 🟡, checklist, §13 con evidencia real) en el
   mismo push.
3. Handoff: `git show --stat` con el diff acotado a §6; pegar en §13 el output real de
   `npm run test`, `npm run test:coverage`, `npm run lint`, `npm run build` y
   `npm run perf:check`, más el resultado del checklist manual §7.2.
4. El responsable revisa visualmente y con el teclado (con y sin Vimium) y cierra (✅);
   nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

- **O-1 — Mapa exacto de teclas.** Recomendado: el de §5.3 (`Alt+1..5` navegación, `?`
  ayuda, `Ctrl/Cmd+/` ayuda alternativa, `Alt+/` búsqueda de la vista, `/` en
  Trazabilidad). Alternativas descartadas en la recomendación: `g` + letra (choca con
  Vimium), `Ctrl+K` (reservada por el navegador), `Alt+S` (en Firefox abre el menú
  Historial). Si se cambia alguna tecla, actualizar §5.3, el catálogo y la ayuda (salen de
  la misma definición) y anotarlo en §13.
- **O-2 — Ubicación del módulo.** Recomendado: `frontend/src/app/shortcuts/` (el provider
  necesita router/shell; los atajos son de la aplicación, no de una feature). Alternativa:
  `frontend/src/shared/` si se prevé reutilizarlo fuera de la app; no ponerlo en
  `features/`.
- **O-3 — Punto de montaje del provider.** Recomendado: dentro de `AppShell.tsx`,
  envolviendo `AppLayout` (tiene `useNavigate`, `useLocation` y `useAuth`, y queda dentro
  del router). No en `AppProviders.tsx`: está fuera del router y no debe cambiar el orden
  de los guards. El botón de ayuda va en `actions` de `AppShell`, sin tocar `AppLayout`.
- **O-4 — Integración de `SearchBar` (`/`).** Recomendado: sustituir su listener propio
  por `usePageShortcut`, manteniendo las mismas reglas (ignora campos editables y
  modificadores) y el test existente; así `/` aparece en el catálogo y se pausa con
  modales. Alternativa conservadora: dejar `SearchBar` intacto y listar `/` en el panel
  como atajo exclusivo de esa vista sin registrarlo (menos consistente).
- **O-5 — Cómo enfocar la búsqueda de la vista.** Recomendado: atributo
  `data-shortcut-search` en los `TextField`/inputs de búsqueda (GenerationsPage,
  ExecutionFiltersCard, DocumentFiltersCard, SearchBar) y que el handler global enfoque el
  primer elemento visible con ese atributo; sin `.select()` (para no seleccionar texto).
  Alternativa: hook `useSearchShortcut(ref)` por página con `usePageShortcut` (más código
  repetido).
- **O-6 — Botón de ayuda en la barra.** Recomendado: `IconButton` con
  `KeyboardOutlinedIcon` en `actions` de `AppShell`, Tooltip «Atajos de teclado (?)» y
  `aria-label="Atajos de teclado"`. Alternativa: no añadir botón (solo atajos); peor
  descubrimiento y no sirve en móvil/tablet sin teclado físico.
- **O-7 — Detección de teclas.** Recomendado: `event.code` para dígitos, `Slash` y letras;
  `event.key === "?"` para la ayuda; modificadores exactos (Alt solo para `Alt+…`;
  Ctrl/Cmd sin Alt para `Ctrl/Cmd+/`); aceptar `shiftKey` en `Alt+/` y `Ctrl/Cmd+/` según
  layout. Probar en teclado español/latinoamericano y con AltGr. Anotar en §13 si se usa
  `event.key` en algún caso.
- **O-8 — Textos y contenido del panel.** Recomendado: título «Atajos de teclado»,
  secciones «Navegación», «Ayuda» y «Búsqueda», descripciones cortas en español, teclas en
  `<kbd>`, interruptor «Atajos de la página» (D-4) y nota final «Con Vimium» (§5.4). No
  incluir atajos de tabla ni acciones destructivas.
- **O-9 — Almacén de preferencias del navegador (D-4 y futuras preferencias).**
  Recomendado: módulo pequeño y reutilizable en `frontend/src/shared/preferences/`
  (`preferences.ts` + `usePreference.ts`), sin dependencias:
  - tipo `AppPreferences` con las claves conocidas y `DEFAULT_PREFERENCES`
    (`shortcutsEnabled: true`); añadir una preferencia nueva es añadir su campo, su default
    y (si aplica) su control, sin tocar la lectura/escritura ni las demás preferencias
    (p. ej. una futura `confirmBeforeDelete: boolean` solo añade el campo y su
    `usePreference("confirmBeforeDelete")`);
  - un único objeto JSON versionado en `localStorage` (clave propuesta
    `testgen.preferences`; p. ej. `{"version":1,"values":{"shortcutsEnabled":true}}`),
    leído y escrito con `try/catch` y fusionado con los defaults: clave ausente, JSON
    corrupto o valor de tipo incorrecto caen al default de ese campo sin lanzar ni perder
    los demás;
  - `readPreferences()` / `writePreference(key, value)` / hook `usePreference(key)` con
    estado React y persistencia; el `ShortcutsProvider` consume `shortcutsEnabled` desde
    ahí;
  - la clave `testgen.access_token` (`frontend/src/shared/api/accessToken.ts:8-32`) NO
    entra en este objeto: es un secreto y sigue con su propia clave (mismo patrón de
    `try/catch`);
  - alcance: `localStorage` es por origen y navegador; no se sincroniza entre dispositivos
    ni entre navegadores. Sin usuarios/auth (d-12) no hay almacenamiento por persona; si
    el día de mañana hay cuentas, se sustituye solo el lector/escritor por un adaptador al
    backend manteniendo `AppPreferences` y `usePreference` en los consumidores;
  - UI: `Switch` MUI con etiqueta «Atajos de la página» y texto de estado; aplica al
    instante y no añade Snackbar (el propio interruptor es la señal).
  Alternativas: (a) una clave `localStorage` por preferencia
  (`testgen.shortcuts_enabled = "0"/"1"`), más simple para una sola pero repite
  `try/catch`, claves y validación con cada preferencia nueva (aceptable si se prefiere el
  mínimo); (b) guardar solo en memoria (se pierde al recargar; peor). El nombre exacto de
  la clave, el envoltorio JSON y los textos son del implementador; anotar en §13 si
  cambian.

## 9. Riesgos

- **Interceptar teclas de más:** sin filtros, un listener global puede robar `?` o `Alt+1`
  a un campo de escritura o a una extensión. Mitigación: reglas de §5.2 (editable,
  `defaultPrevented`, modal abierto, modificadores exactos, `repeat`) y tests de exclusión.
- **Conflicto con Vimium o el navegador:** Vimium captura `?`/`/` sin modificador y el
  navegador reserva `Ctrl+K`, `Ctrl+1..9`, `Alt+←/→`, etc. Mitigación: atajos globales con
  modificador, `?` como concesión consciente (D-2) con alternativa `Ctrl/Cmd+/`, y
  verificación manual con y sin Vimium. El mapa es O-1 (cambiable en un solo archivo).
- **AltGr y layout español:** Alt+/ con Alt derecho puede llegar como Ctrl+Alt (AltGr), y
  `?` puede requerir Shift con otra tecla. Mitigación: `event.code` y modificadores
  exactos; probar en teclado español y latinoamericano.
- **Foco y modales:** abrir la ayuda mientras hay un modal (borrado, descarga, etapa) puede
  superponer diálogos o robar el foco. Mitigación: no abrir con modal ajeno abierto y
  dejar Escape al modal correspondiente; cerrar el panel con Escape/`onClose` de MUI.
- **Preferencias e interruptor (D-4):** si `localStorage` no está disponible (modo
  privado, cuota) o el JSON guardado está corrupto, la lectura debe caer en los defaults
  («atajos activados») sin lanzar y sin tirar las demás preferencias válidas; el interruptor
  no puede dejar al usuario sin salida: el botón del topbar abre el panel con un clic y
  desde ahí se reactiva. Si `SearchBar` conserva su listener propio (O-4 conservadora),
  debe respetar el interruptor o `/` seguiría activo con los atajos apagados. Probar
  apagar → recargar → reactivar y añadir una segunda preferencia de prueba en los tests.
- **Saltarse el guard de acceso:** un atajo de navegación mal conectado podría mostrar una
  vista privada sin clave. Mitigación: usar el mismo `navigate`/guard de `AppShell`
  (`AppShell.tsx:67-74`) y probar `needs_token` y `checking`.
- **Presupuesto de rendimiento:** el provider y el diálogo entran al chunk inicial (hoy
  219,4 kB gzip de 250 kB, `docs/performance.md:29-36`). Mitigación: módulo pequeño,
  imports por ruta de MUI/iconos, sin dependencias; `npm run perf:check` tras el build y
  anotar el tamaño.
- **Cobertura:** los umbrales globales (95/90/95/95) hacen fallar `test:coverage` si los
  archivos nuevos quedan sin tests. Mitigación: tests puros del matcher y de exclusión,
  además de los de UI.
- **Regresión del `/` de Trazabilidad:** si se cambia `SearchBar` al provider, su test
  (`SearchBar.test.tsx:181-210`) debe seguir verde; si no se logra, aplicar O-4
  conservadora.
- **Tests frágiles con `userEvent.keyboard`:** jsdom no reproduce todos los layouts ni
  `event.code` con `userEvent.keyboard`; usar `fireEvent.keyDown(window, { key, code,
  altKey… })` cuando el caso dependa de `code`/modificadores y probar `click`/`focus` con
  `userEvent`.

## 10. Criterios de cierre

- [ ] Módulo de atajos en `frontend/src/app/shortcuts/` (o ubicación acordada) con
      catálogo único; listener global con filtros (editable, modal, `defaultPrevented`,
      modificadores extra, `repeat`); `?`, `Ctrl/Cmd+/`, `Alt+1..5` y `Alt+/` funcionan
      según §5.3 y §5.5.
- [ ] Panel «Atajos de teclado» con secciones, `<kbd>`, nota «Con Vimium», `aria-labelledby`
      y foco; abre con `?`, `Ctrl/Cmd+/` y el botón del topbar; cierra con `?`, Escape,
      botón Cerrar y clic fuera; `?` no se dispara en campos de escritura ni con otro modal
      abierto.
- [ ] Almacén de preferencias del navegador (O-9): tipo `AppPreferences` + defaults y
      lectura/escritura tolerante (clave ausente, JSON corrupto o valor inválido → default
      del campo sin perder los demás; `localStorage` que falla no lanza); añadir una
      preferencia nueva no obliga a tocar el almacén.
- [ ] Interruptor «Atajos de la página» (D-4) en el panel: activado por defecto, persiste
      como preferencia; apagado, ningún atajo del sitio se ejecuta (incluido el `/` de
      Trazabilidad) y el botón del topbar permite reactivarlos; probado apagar → recargar →
      reactivar; tolerante a preferencia ausente o corrupta.
- [ ] Navegación con `Alt+1..5` usando `ROUTES`/`NAV_ITEMS`; respeta `checking` y
      `needs_token` (guard existente).
- [ ] `Alt+/` enfoca la búsqueda en las cuatro vistas; `/` de Trazabilidad sigue igual
      (test existente en verde).
- [ ] Tests nuevos (matcher/exclusión, panel, preferencias/interruptor, navegación,
      búsqueda) y `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage`
      y `npm run perf:check` verdes, con output real en §13.
- [ ] Sin cambios fuera de §6 (`git show --stat` acotado); sin dependencias nuevas; backend
      intacto; sin errores de consola.
- [ ] Checklist manual §7.2 corrido (teclado español/latinoamericano; con y sin Vimium si
      está disponible) y anotado en §13, incluido el tamaño de la carga inicial.
- [ ] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado, §13
      con evidencia real, rama/commit empujados; el responsable revisa y cierra ✅ (nadie
      cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `f2aa847` (2026-12-22) |
|---|---|
| Rutas y navegación | `frontend/src/app/paths.ts:4-12` · `frontend/src/app/navigation.tsx:9-34` · `frontend/src/app/AppShell.tsx:48-97` (handleNavigate 61-65; guard 67-74; actions 82-92) · `frontend/src/app/routes.tsx:31-62` |
| Layout / topbar | `frontend/src/components/layout/AppLayout.tsx:81-172` (nav 117-167; actions 170) · `:174-228` (drawer móvil) |
| Providers y arranque | `frontend/src/main.tsx:5-8` · `frontend/src/app/providers/AppProviders.tsx:8-14` · `frontend/src/app/providers/theme.ts:8-36` |
| Atajo `/` existente (Trazabilidad) | `frontend/src/features/traceability/components/SearchBar.tsx:11-13,15,25-42,51-74,113` · `TraceabilityExplorer.tsx:196` · `SearchBar.test.tsx:181-210` |
| Escape y diálogos | `frontend/src/features/traceability/components/ArtifactDrawer.tsx:100-104` · `IssuesPanel.tsx:22-26` · `frontend/src/features/documents/components/ConfirmDeleteDocumentDialog.tsx:51-62` · `frontend/src/shared/components/dialogStyles.ts:2-7` |
| Teclado nativo en vistas | `frontend/src/features/generation/components/DocumentUploadCard.tsx:143-148,307-318` · `frontend/src/features/history/components/TruncatedFileName.tsx:35-40` |
| Campos de búsqueda | `frontend/src/features/generation/pages/GenerationsPage.tsx:189-195` · `frontend/src/features/history/components/ExecutionFiltersCard.tsx:34-40` · `frontend/src/features/documents/components/DocumentFiltersCard.tsx:34-40` |
| Títulos de vistas | `frontend/src/features/generation/pages/GenerationPage.tsx:59-60` · `GenerationsPage.tsx:179` · `frontend/src/features/history/pages/HistoryPage.tsx:124` · `frontend/src/features/documents/pages/DocumentsPage.tsx:195-196` · `frontend/src/features/settings/pages/SettingsPage.tsx:54-55` · `frontend/src/features/history/pages/TraceabilityPage.tsx:59-60` · `frontend/src/features/generation/pages/ExecutionPage.tsx:293-313` |
| Dependencias, scripts y tests | `frontend/package.json:8-14,16-25` · `frontend/vitest.config.ts:10-29` (umbrales 22-27) · `frontend/eslint.config.js:11-20` |
| Preferencias locales (patrón D-4/O-9) | `frontend/src/shared/api/accessToken.ts:8-32` (lectura/escritura de `localStorage` con `try/catch` y clave `testgen.*`; el token no es una preferencia y va aparte) |
| Rendimiento y CI | `frontend/scripts/perf-budget.mjs:31-34` · `frontend/docs/performance.md:29-36,75` · `.github/workflows/frontend-ci.yml:52-53,55-56,61-62,64-65` |
| Antecedentes | `frontend/docs/issues/issue_d-10_trazabilidad_radial.md:123,339` (atajo `/`) · `frontend/docs/issues/issue_d-01-v2_vista_generacion.md:560` (teclado en tabs) |

## 12. Pendientes para la serie (d-15+; NO en este issue)

- Atajos de tabla (seleccionar filas, abrir detalle, acciones primarias de la vista) y
  navegación por el grafo de Trazabilidad; requieren cuidar focos y confirmaciones.
- Paleta de comandos global y reasignación de atajos tecla por tecla (vista de
  configuración, almacenamiento local); el interruptor global de D-4 ya entra en este
  issue.
- Vista de Preferencias en Configuración que reúna las preferencias del navegador (hoy el
  interruptor vive en el panel de atajos) y, si algún día hay cuentas/auth, sincronizarlas
  por usuario mediante un adaptador de `shared/preferences` (hoy no hay usuarios; d-12).
- Documentar los atajos en el README del frontend o en una vista de ayuda si se pide.
- Atajos de acciones destructivas (eliminar/cancelar) solo si se decide con confirmación
  explícita; hoy quedan fuera a propósito.

## 13. Estado de implementación

<!-- Lo llena quien implementa. Cabecera a 🟡, checklist marcado, evidencia real de lint/build/
test/test:coverage/perf:check y rama/commit. Sin implementar: 🔲 redactado el 2026-12-22. -->

**Estado:** 🔲 pendiente de implementar.

### 13.1 Contraste de §2 con el árbol vivo

<!-- Anotar aquí cualquier diferencia encontrada antes de tocar código. -->

### 13.2 Evidencia de pruebas

<!-- Pegar output real de npm run lint, npm run build, npm run test, npm run test:coverage y
npm run perf:check, y el tamaño de la carga inicial. -->

### 13.3 Prueba manual (con y sin Vimium)

<!-- Resultado del checklist §7.2 y observaciones. -->
