# Issue d-14 — Atajos de teclado nativos de la SPA, panel de ayuda (`?`) y vista «Ajustes»

> **Estado:** ✅ cerrado (2026-12-27): revisión y prueba del responsable en local, conformes; ajustes
> de revisión en §13.4 y cierre en §13.5. Implementación mergeada en `main` con la PR #175
> (`561cc6f`); README y captura actualizados en la PR #176 (`aa1d38a`).
> **Nota (2027-01-02):** las decisiones D-3 y D-7 de esta ficha (no usar letras sueltas para no
> chocar con Vimium) quedan reemplazadas por d-36 (`issue_d-36_atajos_pistas_teclado.md`), que
> usa `f`, `/`, `j`/`k` como teclas sueltas y resuelve la convivencia con el interruptor «Atajos
> de la página» o excluyendo el sitio en Vimium. El resto de d-14 sigue vigente.
> **Rama:** este `.md` vive en la rama `issue_d-14` (base `origin/main` `4da4e09`,
> 2026-12-24), empujada a `origin/issue_d-14` con la PR #170 (solo de documentación) → `main`,
> y se mergea a `main` antes de implementar. La implementación va en una rama `issue_d-14` nueva
> creada desde `main` una vez mergeada la PR de docs (el nombre queda libre al borrarse la
> rama del PR). Detalle en §7.3.
> **Numeración:** d-14. **NO consume** d-15+ (pendientes de la serie); el siguiente libre es
> d-23. Comprobado el 2026-12-24 en todas las ramas remotas (`git ls-tree --name-only
> origin/<rama> frontend/docs/issues/`; hoy el remoto solo tiene `origin/main` y
> `origin/issue_d-22`) y en GitHub (`gh issue list -R carlos-cas3/GenerateCases --state
> all`): no existe otro issue de atajos de teclado. Relacionados en GitHub: ninguno
> específico; el atajo `/` de la vista de Trazabilidad (d-10) se conserva sin regresión (§2.2)
> y no se amplía la accesibilidad de esa vista (D-8).
> **Prioridad:** media · **Depende de:** nada funcional (se apoya en `NAV_ITEMS`, `ROUTES`,
> `AppShell`, `SettingsPage`/`SettingsRoute` y el router ya existentes) · **Tipo:** frontend
> (sistema de atajos de teclado, panel de ayuda, vista «Ajustes» con «Acceso» y
> «Preferencias», almacén de preferencias del navegador y tests); sin backend, sin contrato,
> sin dependencias nuevas
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar, refrescada y verificada
> sobre `main` (`4da4e09`) el 2026-12-24. Quien implementa contrasta §2 con el árbol vivo
> antes de tocar; si algo no coincide (p. ej. cambian `NAV_ITEMS` o las rutas), lo anota en
> §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del
> frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones del responsable fijadas (2026-12-22):** D-1 atajos nativos de la SPA (sin
> extensión ni librería de hotkeys); D-2 `?` (Shift+/) abre un panel de ayuda con la lista
> de atajos, al estilo de la documentación; D-3 convivencia con Vimium (no depender de la
> extensión ni chocar con sus teclas); D-4 sin detección automática de extensiones: el
> panel de ayuda lleva un interruptor manual «Atajos de la página» (activado por defecto,
> persistido en `localStorage`) para desactivar o reactivar todos los atajos del sitio. El
> atajo `/` de la vista de Trazabilidad (d-10) se conserva sin regresión.
> **Decisiones del responsable fijadas (2026-12-24):** D-5 la vista hoy titulada
> «Configuración» se llama «Ajustes» en todos los textos visibles (título, tooltip,
> aria-label, ayuda y referencias de la SPA); la URL `/settings` y los nombres internos de
> archivos/rutas no cambian, para no romper enlaces guardados. «Ajustes» se organiza en dos
> columnas: «Acceso» (la clave de acceso actual, con su comportamiento intacto) y
> «Preferencias» (donde vive el interruptor «Atajos de la página», el mismo del panel de
> ayuda). D-6 las preferencias se guardan en el navegador (`localStorage`) con el mismo
> patrón tolerante a fallos que la clave de acceso, en un almacén separado del token (la
> clave nunca entra en las preferencias). D-7 el mapa de teclas sigue el uso convencional
> de los sitios de documentación (para que lo aprendido sea transferible): `?` ayuda,
> `Ctrl/Cmd+/` ayuda alternativa, `Alt+1`…`Alt+4` vistas, `Alt+5` Ajustes, `Alt+/` búsqueda
> de la vista y `/` en Trazabilidad; nada de letras sueltas ni secuencias `g`+letra que
> peleen con Vimium. D-8 la accesibilidad por teclado del grafo de Trazabilidad (foco entre
> nodos, grupos, minimapa) queda fuera: se decide cuando se cierre la presentación de los
> resultados; no se toca esa vista salvo el registro del `/` existente en el sistema de
> atajos para que respete el interruptor.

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
escritura (D-7). No se detecta ninguna extensión: el responsable descartó esa vía (una
página no puede saber de forma fiable qué extensiones tiene el navegador; §5.5) y prefirió
un interruptor de encendido/apagado. No cambia el backend ni la lógica de las vistas; todas
las acciones siguen disponibles con ratón y teclado estándar.

Además, la vista hoy llamada «Configuración» pasa a titularse **«Ajustes»** en los textos
visibles (la URL `/settings` no cambia, D-5) y se divide en dos columnas: **«Acceso»** (la
clave de acceso actual, sin cambios de comportamiento) y **«Preferencias»**, donde vive el
mismo interruptor «Atajos de la página» que el panel de ayuda; las preferencias se guardan
en el navegador con el mismo patrón que la clave, en almacén separado (D-6, O-9). La
accesibilidad por teclado del grafo de Trazabilidad queda fuera de este issue (D-8): solo se
integra su atajo `/` existente para que respete el interruptor.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `f2aa847` el 2026-12-22.

### 2.1 Navegación y shell

- Las rutas están en `frontend/src/app/paths.ts:4-12`: `/` (Nueva generación),
  `/generations`, `/generations/:executionId`, `/results`, `/results/:executionId`,
  `/documents`, `/settings`.
- `NAV_ITEMS` (`frontend/src/app/navigation.tsx:9-34`) define las cuatro opciones del
  topbar: Nueva generación, Historial de generaciones, Resultados y Documentos.
  La vista de Configuración (nombre visible que este issue cambia a «Ajustes», D-5) **no**
  está en `NAV_ITEMS`: es un `IconButton` aparte en `AppShell`
  (`frontend/src/app/AppShell.tsx:83-91`, Tooltip y `aria-label` «Configuración»).
- `AppShell` (`AppShell.tsx:48-97`) es la ruta «layout»: topbar + `Outlet`. `handleNavigate`
  (`:61-65`) busca el `href` en `NAV_ITEMS` y navega; el guard de acceso (`:67-74`) monta
  `AccessCheck` en `checking`, redirige a Configuración (→ «Ajustes», D-5) si
  `status === "needs_token"` y no se está ya en `/settings`, y en el resto monta `Outlet`.
  El layout se renderiza con `AppLayout` (`:76-96`) y sus `actions` llevan el botón de esa
  vista.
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

### 2.5 Vista actual «Configuración» (pasa a «Ajustes», D-5/D-6)

- `SettingsPage` (`frontend/src/features/settings/pages/SettingsPage.tsx:32-115`) es una
  vista presentacional con props (`mode`, `notice`, `hasToken`, `onSubmit`, `onSignOut`,
  `onSignedIn`): `Container maxWidth="sm"` (`:52`), H1 «Configuración» (`:54-56`), subtítulo
  «Acceso a la API de esta instancia.» (`:57-59`) y un único `Paper` con el aviso de acceso
  desactivado (`:63-65`) o el formulario de la clave (`:66-110`). No tiene preferencias ni
  interruptores.
- `SettingsRoute` (`frontend/src/app/SettingsRoute.tsx:6-22`) compone la vista con
  `useAuth` y le pasa esas props; al entrar navega a `ROUTES.generation`. Al montarse dentro
  de `AppShell` quedará dentro del router y del `ShortcutsProvider`.
- El botón del topbar tiene Tooltip y `aria-label` «Configuración»
  (`frontend/src/app/AppShell.tsx:83-91`); guard y comentarios usan ese nombre.
- Tests que fijan el texto viejo: `SettingsPage.test.tsx:27-28` (H1 «Configuración» y
  subtítulo) y `AppShell.test.tsx:66,131-135` (botón accesible «Configuración»);
  `routes.test.tsx:328-370` prueba `SettingsRoute` con un `SettingsPage` sustituido y sin
  `ShortcutsProvider`, así que al cablear la preferencia hay que actualizar esas pruebas.
- README raíz (líneas 176, 236-240 y 316) y la captura `docs/img/captura-acceso-clave.png` hablan de
  «Configuración» y de una sola columna: quedan fuera de este issue (§12).

## 3. Objetivos medibles

1. En cualquier vista de la SPA (sin foco en campo de escritura y sin otro diálogo modal
   abierto), `?` (Shift+/) abre el diálogo «Atajos de teclado» con los atajos agrupados
   (Navegación, Ayuda, Búsqueda) y cada tecla en `<kbd>`. Se cierra con `?` otra vez, con
   Escape, con el botón Cerrar o con clic fuera.
2. Los atajos globales de navegación `Alt+1`…`Alt+5` llevan a Nueva generación, Historial
   de generaciones, Resultados, Documentos y Ajustes (`/settings`) usando
   `ROUTES`/`NAV_ITEMS` (sin URLs duplicadas) y respetan el guard de `AppShell`: con
   `checking` no navegan; con `needs_token` no se sale de Ajustes.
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
   del navegador, la navegación, la búsqueda y la vista «Ajustes»; los tests existentes que
   afirman «Configuración» (`SettingsPage.test.tsx:27-28`, `AppShell.test.tsx:66,131-135`)
   se actualizan a «Ajustes» y `routes.test.tsx:328-370` se ajusta al estado de atajos;
   `SearchBar.test.tsx:181-210` sigue en verde. `npm run lint`, `npm run build`,
   `npm run test`, `npm run test:coverage` y `npm run perf:check` pasan.
8. Sin dependencias nuevas (`package.json`/`package-lock.json` intactos), sin cambios de
   backend ni de contrato, sin errores de consola en la prueba manual.
9. El panel de ayuda tiene un interruptor «Atajos de la página» (D-4): activado por
   defecto; su estado se guarda como preferencia del navegador mediante el módulo de
   preferencias (O-9, no una clave ad hoc por consumidor). Desactivado, ningún atajo del
   sitio se ejecuta (incluidos `?`, `Ctrl/Cmd+/`, `Alt+1..5`, `Alt+/` y el `/` de
   Trazabilidad); el botón del topbar sigue abriendo el panel (es un clic) y desde ahí se
   reactivan; con preferencia ausente o corrupta se asume activado sin errores de consola.
   El mismo interruptor está en Ajustes → Preferencias y refleja el mismo estado: cambiar en
   un sitio se ve en el otro sin recargar (D-5, D-6).
10. La vista hoy «Configuración» se llama «Ajustes» (H1, Tooltip y `aria-label` del botón
    del topbar; D-5) y conserva la URL `/settings`; muestra dos columnas, «Acceso» (los
    mismos avisos, formulario y botones que hoy, sin cambios de comportamiento) y
    «Preferencias» (interruptor «Atajos de la página» con estado «Activados»/«Desactivados»),
    apiladas en pantallas estrechas. El título «Ajustes» y las dos columnas son visibles en
    todos los modos de acceso (`disabled`, `needs_token`, `ready`). El token sigue en
    `testgen.access_token` y las preferencias en su almacén separado (D-6).

## 4. Alcance

**Dentro**

- Módulo nuevo de atajos del frontend (ubicación recomendada `frontend/src/app/shortcuts/`,
  ver O-2): catálogo/definición, utilidades puras de coincidencia y exclusión, provider
  con el listener global, hook de atajos de página, diálogo de ayuda y sus tests.
- `AppShell`: montar el provider, añadir el botón de ayuda en `actions` y renombrar a
  «Ajustes» el Tooltip/`aria-label` del botón de la vista (D-5).
- Módulo de preferencias del navegador (`frontend/src/shared/preferences/`, O-9) con la
  preferencia `shortcutsEnabled` (por defecto activada); interruptor «Atajos de la página»
  en el panel de ayuda y en la tarjeta «Preferencias» de Ajustes, ambos cableados al mismo
  estado del provider y a `SearchBar` (D-4, D-6, §5.2, §5.4 y §5.7).
- Vista «Ajustes» (antes «Configuración», misma ruta `/settings`): H1 y textos visibles con
  el nombre nuevo y dos columnas «Acceso» (formulario actual intacto) y «Preferencias» (el
  interruptor), apiladas en pantallas estrechas (D-5, §5.7).
- Integración de la búsqueda: marcar los cuatro campos de búsqueda y registrar el atajo de
  foco (`Alt+/`); integrar `SearchBar` (Trazabilidad) con el registro común conservando `/`.
- Tests vitest (nuevos y actualización de los que citan «Configuración») y actualización de
  este issue en sitio.

**Fuera (NO hacerlo aquí)**

- Reasignación o personalización tecla por tecla (distinta del interruptor global de D-4),
  paleta de comandos (`Ctrl+K` u otra), atajos de selección/edición en tablas y atajos para
  descargar/cancelar/eliminar.
- Accesibilidad por teclado del grafo de Trazabilidad (nodos, grupos, minimapa, foco de sus
  paneles de detalle y huecos): fuera por D-8; se decide cuando se cierre la presentación
  de resultados (§12). De esa vista solo se toca `SearchBar` para que su `/` existente
  respete el interruptor.
- Cualquier cambio en backend, API, `openapi.yaml`, `schema.sql` o despliegues.
- Dependencias nuevas en `package.json`/`package-lock.json` (ni librerías de hotkeys ni
  iconos importados por el barril).
- Cambiar rutas, `NAV_ITEMS` o el comportamiento actual de Escape de los diálogos, drawers
  y paneles existentes; renombrar otras vistas o etiquetas fuera del paso «Configuración» →
  «Ajustes» (D-5). La URL `/settings` se conserva; no hay redirección.
- Actualizar `README.md` o las capturas (hablan de «Configuración» y de una sola columna):
  es documentación del repo y va aparte (§12).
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
  activarlos. El mismo interruptor está en Ajustes → Preferencias (D-5) y ambos comparten
  el estado del provider (§5.7).

Cómo se dispara, en corto: un `keydown` global comprueba primero si los atajos están
activados (D-4); después, si el objetivo es editable, si hay un modal abierto y si
`event.defaultPrevented`; luego busca una coincidencia en el catálogo activo (global + los
atajos registrados por la vista montada). Si coincide, `preventDefault()` y ejecuta la
acción; si no, no toca el evento (el navegador o la extensión siguen con lo suyo).

### 5.2 Arquitectura recomendada (nombres orientativos; ver O-2/O-3)

- `frontend/src/app/shortcuts/shortcuts.ts` (**NUEVO**, `.ts` puro, testeable sin React):
  - tipos del catálogo (`ShortcutGroup`, `ShortcutDefinition`, acción/contexto);
  - lista de atajos globales: los cuatro de navegación derivados de `NAV_ITEMS` en su orden
    (Alt+1…Alt+4), Ajustes (Alt+5, ruta `/settings`; la ayuda lo llama «Ajustes»), ayuda
    (`?` y Ctrl/Cmd+/), búsqueda de la vista (`Alt+/`) y el `/` de Trazabilidad;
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
  sale sin hacer nada (el botón del topbar y los interruptores del diálogo y de Ajustes
  funcionan porque son clics, no atajos).
  Monta `ShortcutsHelpDialog` y expone el contexto a las vistas: el propio diálogo y
  `SettingsRoute` consumen `shortcutsEnabled`/`setShortcutsEnabled` de esta única fuente,
  de modo que el interruptor de Ajustes y el del panel reflejan el mismo estado.
- `frontend/src/app/shortcuts/ShortcutsHelpDialog.tsx` (**NUEVO**): diálogo MUI de ayuda
  (§5.4), con el interruptor «Atajos de la página» cableado al contexto.
- `frontend/src/app/shortcuts/usePageShortcut.ts` (**NUEVO**): hook para que una vista
  registre un atajo propio mientras está montada (`useEffect` con alta/baja); lo usa
  `SearchBar` para su `/`.
- `frontend/src/app/AppShell.tsx`: envuelve el contenido con `ShortcutsProvider` (dentro
  del router, que es donde viven `useNavigate` y `useLocation`) y añade a `actions`
  (`:82-92`) el `IconButton` de ayuda con `KeyboardOutlinedIcon` (o `KeyboardRounded`),
  `aria-label="Atajos de teclado"` y Tooltip «Atajos de teclado (?)». El `IconButton` de la
  vista pasa de Tooltip/`aria-label` «Configuración» a «Ajustes» (D-5). No se reimplementa
  el guard: los handlers de navegación usan el mismo `navigate` que el menú.
- `frontend/src/features/settings/pages/SettingsPage.tsx` y
  `frontend/src/app/SettingsRoute.tsx` (modificados): H1 «Ajustes», dos columnas «Acceso» y
  «Preferencias» (§5.7). `SettingsPage` sigue siendo presentacional: recibe
  `shortcutsEnabled` y `onShortcutsChange` (props nuevas) desde `SettingsRoute`, que los
  toma del contexto de `ShortcutsProvider` (o del hook de preferencias si se opta por un
  store con suscriptores; O-9); el interruptor de Ajustes y el del panel de ayuda deben
  compartir estado en caliente.
- `frontend/src/app/shortcuts/index.ts` (opcional): barrel de la carpeta; no es necesario
  si las importaciones directas son cortas.
- `SearchBar.tsx`: sustituir el listener propio por `usePageShortcut` conservando
  `isTypingTarget`, la condición de `/` sin modificadores y la pista `<kbd>/</kbd>` (o
  dejarlo como está y solo listarlo; O-4). Si se conserva el listener propio, debe leer el
  mismo estado del interruptor D-4 para que `/` también se apague con los atajos.
- Campos de búsqueda: añadir `data-shortcut-search` (p. ej. en `slotProps.htmlInput` del
  `TextField` o en el `<input>` de `SearchBar`) y que el handler de `Alt+/` enfoque el
  primer `[data-shortcut-search]` visible (`.focus()`); sin coincidencia, no hace nada.

### 5.3 Mapa de atajos (D-7: convencional, para que sea transferible)

| Grupo | Atajo | Acción | Notas |
|---|---|---|---|
| Navegación | `Alt+1` | Ir a Nueva generación (`/`) | derivado de `NAV_ITEMS[0]` |
| Navegación | `Alt+2` | Ir a Historial de generaciones (`/generations`) | derivado de `NAV_ITEMS[1]` |
| Navegación | `Alt+3` | Ir a Resultados (`/results`) | derivado de `NAV_ITEMS[2]` |
| Navegación | `Alt+4` | Ir a Documentos (`/documents`) | derivado de `NAV_ITEMS[3]` |
| Navegación | `Alt+5` | Ir a Ajustes (`/settings`) | botón de `AppShell`, fuera de `NAV_ITEMS` |
| Ayuda | `?` (Shift+/) | Abrir/cerrar «Atajos de teclado» | D-2; con Vimium puede capturarlo Vimium |
| Ayuda | `Ctrl+/` (`Cmd+/` en macOS) | Abrir «Atajos de teclado» | alternativa con modificador para Vimium |
| Búsqueda | `Alt+/` | Enfocar la búsqueda de la vista activa | en Trazabilidad, la búsqueda global |
| Trazabilidad | `/` | Enfocar la búsqueda global de artefactos | comportamiento actual (d-10); no regresión |

Mapa cerrado por D-7 (2026-12-24): son las teclas usuales en documentación y navegación por
teclado (`?`, `/`, modificador + dígito) y las que no chocan con el navegador ni con
Vimium; no se usan letras sueltas ni secuencias `g`+letra. Si en el futuro se cambia alguna
tecla se actualiza el catálogo (la ayuda sale de él) y se prueba en los cuatro navegadores.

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
  `needs_token` el guard existente de `AppShell` (`AppShell.tsx:67-74`) redirige a Ajustes.
  No se duplica esa lógica.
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
  (decisión del responsable: solo activar/desactivar). El mismo `Switch` con la etiqueta
  «Atajos de la página» y los estados «Activados»/«Desactivados» está en Ajustes →
  Preferencias (§5.7), cableado al mismo estado del provider.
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
  reservadas en Chrome/Edge/Firefox actuales; si en el futuro se cambia el mapa, comprobar antes
  en los cuatro navegadores.
- **Teclado español/latinoamericano y AltGr:** usar `event.code` para dígitos y `/`, y
  `event.key === "?"` para la ayuda; exigir modificadores exactos para que AltGr
  (`Ctrl+Alt`) no dispare `Alt+…`; probar el checklist §7.2 con y sin Shift.
- El atajo `/` de `SearchBar` mantiene su condición actual: `key === "/"`, sin
  Ctrl/Meta/Alt y con `isTypingTarget` (`SearchBar.tsx:29-35`).

### 5.6 Decisiones cerradas (responsable, 2026-12-22 y 2026-12-24)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Atajos de teclado **nativos** de la SPA (eventos de teclado + React; sin Vimium ni librería de hotkeys). | Cerrada (responsable) |
| D-2 | `?` (Shift+/) abre/cierra un panel de ayuda con la lista de atajos, al estilo de la documentación. | Cerrada (responsable) |
| D-3 | Convivencia con Vimium: los atajos del sitio no chocan con sus mapeos por defecto (nada de letras sueltas sin modificador), hay alternativa con modificador para la ayuda y el panel documenta la convivencia; no se depende de la extensión. | Cerrada (responsable) |
| D-4 | Sin detección automática de extensiones. El panel de ayuda lleva un interruptor manual «Atajos de la página» (activado por defecto, guardado como preferencia del navegador en `localStorage`) que apaga o reactiva todos los atajos del sitio en este navegador; desactivado, el botón del topbar sigue abriendo el panel para reactivarlos. Sin notificación aparte: el estado del interruptor es la señal. | Cerrada (responsable, 2026-12-22) |
| D-5 | La vista hoy «Configuración» pasa a llamarse «Ajustes» en todos los textos visibles (H1, Tooltip/`aria-label` del botón, ayuda); la URL `/settings` y los nombres internos no cambian. Se organiza en dos columnas: «Acceso» (clave de acceso actual, comportamiento intacto) y «Preferencias» (interruptor «Atajos de la página», mismo estado que el del panel de ayuda). | Cerrada (responsable, 2026-12-24) |
| D-6 | Las preferencias se guardan en el navegador (`localStorage`) con el mismo patrón tolerante a fallos que la clave de acceso, en un almacén separado del token (`testgen.preferences` frente a `testgen.access_token`); la clave nunca entra en las preferencias. | Cerrada (responsable, 2026-12-24) |
| D-7 | Mapa de teclas convencional para que sea transferible: `?` ayuda, `Ctrl/Cmd+/` ayuda alternativa, `Alt+1`…`Alt+4` vistas, `Alt+5` Ajustes, `Alt+/` búsqueda de la vista y `/` en Trazabilidad; sin letras sueltas ni `g`+letra. | Cerrada (responsable, 2026-12-24) |
| D-8 | La accesibilidad por teclado del grafo de Trazabilidad (foco entre nodos, expansión de grupos, minimapa, foco de drawer/panel) queda fuera; se decide cuando se cierre la presentación de resultados (d-10 §12). De esa vista solo se adapta el `/` existente de `SearchBar` al interruptor. | Cerrada (responsable, 2026-12-24) |

### 5.7 Vista «Ajustes»: «Acceso» y «Preferencias» (D-5, D-6)

- **Nombre visible:** «Ajustes» en el H1, en el Tooltip y el `aria-label` del `IconButton`
  del topbar (`AppShell.tsx:83-91`) y en cualquier texto/ayuda que nombre la vista (p. ej.
  la fila `Alt+5` del panel). La ruta `/settings` (`ROUTES.settings`, `paths.ts:11`) y los
  nombres internos (`SettingsPage`, `SettingsRoute`, `features/settings`) no cambian: no hay
  redirección ni URL nueva (D-5). Subtítulo propuesto: «Acceso a la API y preferencias de
  este navegador.».
- **Maquetación en dos columnas:** ampliar el `Container` actual (`maxWidth="sm"`, `:52`)
  a uno que quepa en dos columnas (p. ej. `maxWidth="md"`) y usar un `Stack`
  `direction={{ xs: "column", md: "row" }}` con `spacing={2}` (o grid equivalente) y dos
  `Paper variant="outlined"` que crecen por igual (`flex: 1`): «Acceso» a la izquierda y
  «Preferencias» a la derecha en escritorio; apiladas en pantallas estrechas, conservando
  el orden del DOM (título, Acceso, Preferencias). Cada tarjeta lleva un encabezado
  semántico `h2` («Acceso» y «Preferencias»); el H1 de la página es «Ajustes». Si se usan
  `<section>`, asociarlas a su título con `aria-labelledby`.
- **Columna «Acceso»:** la actual, sin cambios de comportamiento: aviso de acceso
  desactivado (`mode === "disabled"`), avisos de clave requerida/expirada, formulario de
  clave, «Salir» y «Guardar y probar» con sus estados (`SettingsPage.tsx:62-112`). La clave
  sigue guardándose en `testgen.access_token` (`shared/api/accessToken.ts:8-32`), fuera de
  las preferencias.
- **Columna «Preferencias»:** visible en todos los modos de acceso (`disabled`,
  `needs_token`, `ready`). Contiene el interruptor «Atajos de la página»: `Switch` MUI con
  `FormControlLabel` (nombre accesible), estados «Activados»/«Desactivados», activado por
  defecto, y una línea breve que explica qué controla (los atajos de la página y que `?` o
  el botón de teclado del topbar abren la ayuda). Es la misma preferencia `shortcutsEnabled`
  del panel de ayuda (D-4): ambos controles muestran el mismo estado y cambiarlo en uno se
  ve en el otro sin recargar (estado único en `ShortcutsProvider`); al cambiarlo se aplica
  al instante y se guarda en el navegador. Sin Snackbar ni aviso adicional. La tarjeta
  queda preparada para sumar más preferencias (cada una: campo en `AppPreferences`, default
  y su control).
- **Persistencia (D-6, O-9):** `localStorage` del origen, con el mismo patrón `try/catch`
  que `accessToken.ts:8-32` pero en un almacén propio (`testgen.preferences`, JSON
  versionado); la clave de acceso nunca entra en ese objeto. Sin usuarios/auth no hay
  sincronización entre navegadores; si un día hay cuentas se sustituye el lector/escritor
  por un adaptador backend sin cambiar los consumidores.

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/app/shortcuts/shortcuts.ts` (**NUEVO**) | Catálogo/definición de atajos (grupos, teclas, descripción) y helpers puros: coincidencia, exclusión de campos editables/modales y modificadores exactos. |
| 2 | `frontend/src/app/shortcuts/ShortcutsProvider.tsx` (**NUEVO**) | Contexto, listener global `keydown`, estado del panel y de la preferencia `shortcutsEnabled` (vía módulo de preferencias O-9), registro de atajos de página, navegación con `useNavigate` y `ROUTES`/`NAV_ITEMS`; expone `shortcutsEnabled`/`setShortcutsEnabled` para el panel y Ajustes; con el interruptor apagado el listener no ejecuta nada. |
| 3 | `frontend/src/app/shortcuts/ShortcutsHelpDialog.tsx` (**NUEVO**) | Diálogo MUI «Atajos de teclado» agrupado, `<kbd>`, nota de Vimium, interruptor «Atajos de la página» (D-4) y botón Cerrar. |
| 4 | `frontend/src/app/shortcuts/usePageShortcut.ts` (**NUEVO**) | Hook para registrar un atajo de vista mientras está montada (lo usa `SearchBar`). |
| 5 | `frontend/src/shared/preferences/preferences.ts` y `frontend/src/shared/preferences/usePreference.ts` (**NUEVOS**) | Almacén de preferencias del navegador (O-9, D-6): tipo `AppPreferences` + defaults (`shortcutsEnabled: true`), lectura/escritura JSON tolerante a fallos en `localStorage` y hook `usePreference`; base para futuras preferencias; sin la clave de acceso dentro. |
| 6 | `frontend/src/app/AppShell.tsx` | Monta `ShortcutsProvider`; añade el `IconButton` de ayuda en `actions` (`:82-92`) con Tooltip/aria-label; cambia «Configuración» por «Ajustes» en el Tooltip y el `aria-label` del `IconButton` de la vista (D-5). Guard y navegación intactos. |
| 7 | `frontend/src/features/traceability/components/SearchBar.tsx` | Registra su `/` en el provider (sustituyendo el listener propio o coexistiendo; O-4); conserva `isTypingTarget` y `<kbd>/</kbd>`; respeta el interruptor D-4. Nada más de la vista de Trazabilidad se toca (D-8). |
| 8 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Marca `data-shortcut-search` en el `TextField` «Buscar por documento» (`:189-195`). |
| 9 | `frontend/src/features/history/components/ExecutionFiltersCard.tsx` | Marca `data-shortcut-search` en el `TextField` de búsqueda (`:38-40`). |
| 10 | `frontend/src/features/documents/components/DocumentFiltersCard.tsx` | Marca `data-shortcut-search` en el `TextField` de búsqueda (`:38-40`). |
| 11 | `frontend/src/features/traceability/components/SearchBar.tsx` | `data-shortcut-search` en el `<input>` de la búsqueda global (si se adopta O-5). |
| 12 | `frontend/src/features/settings/pages/SettingsPage.tsx` | H1 «Ajustes», subtítulo nuevo y maquetación en dos columnas «Acceso» (formulario y avisos actuales intactos) y «Preferencias» (interruptor «Atajos de la página» cableado a la preferencia compartida); props nuevas para estado y cambio (D-5, D-6; §5.7). |
| 13 | `frontend/src/app/SettingsRoute.tsx` | Toma `shortcutsEnabled`/`setShortcutsEnabled` del contexto de `ShortcutsProvider` (o del hook de preferencias si se usa store con suscriptores; O-9) y los pasa a `SettingsPage`; actualiza el comentario «Configuración» → «Ajustes». |
| 14 | `frontend/src/app/shortcuts/shortcuts.test.ts`, `ShortcutsProvider.test.tsx` / `ShortcutsHelpDialog.test.tsx`, `frontend/src/shared/preferences/preferences.test.ts` (**NUEVOS**), `frontend/src/app/AppShell.test.tsx`, `frontend/src/features/settings/pages/SettingsPage.test.tsx` y `frontend/src/app/routes.test.tsx` | Tests de matcher, exclusiones, panel, preferencias/interruptor (D-4, D-6), navegación, búsqueda, botón de ayuda y vista «Ajustes» con sus dos columnas e interruptor; actualiza los que afirman «Configuración» (`AppShell.test.tsx:66,131-135`, `SettingsPage.test.tsx:27-28`) y el montaje de `SettingsRoute` sin provider (`routes.test.tsx:328-370`). |
| 15 | `frontend/docs/issues/issue_d-14_atajos_teclado_ayuda.md` | Este issue (actualización en sitio por quien implementa). |

**No se toca**

- `frontend/package.json`, `frontend/package-lock.json` (sin dependencias nuevas),
  `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`.
- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render y README raíz.
- `frontend/src/app/navigation.tsx` (`NAV_ITEMS`), `frontend/src/app/paths.ts` y
  `frontend/src/app/routes.tsx` no se tocan (la URL `/settings` se conserva; el paso a
  «Ajustes» es solo de textos visibles, D-5).
- `frontend/src/components/layout/AppLayout.tsx` (salvo que se decida otro punto de
  montaje, O-3), `frontend/src/app/providers/AppProviders.tsx` (está fuera del router),
  `AuthProvider` y `shared/api/**`.
- Los diálogos, drawers y paneles existentes (`Confirm*Dialog`, `StageDetailDialog`,
  `DocumentPreviewDialog`, `ArtifactDrawer`, `IssuesPanel`): no se cambia su Escape, su
  foco ni su comportamiento.
- La vista de Trazabilidad: `GraphView.tsx`, `Minimap.tsx`, `ArtifactDrawer.tsx`,
  `IssuesPanel.tsx`, `TraceabilityExplorer.tsx` y `traceability.css` quedan intactos (D-8);
  solo se toca `SearchBar.tsx` para el `/` y la marca de búsqueda.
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
  vista de Ajustes; el botón «Atajos de teclado» del topbar abre el panel.
- Búsqueda: `Alt+/` enfoca el campo con `data-shortcut-search` (en las cuatro vistas); sin
  campo visible no pasa nada; `/` en Trazabilidad sigue enfocando la búsqueda global (test
  existente `SearchBar.test.tsx:181-210` en verde).
- Vista «Ajustes» (`SettingsPage.test.tsx` actualizado; `AppShell.test.tsx` y
  `routes.test.tsx` ajustados): H1 «Ajustes» y subtítulo nuevo; encabezados «Acceso» y
  «Preferencias» visibles en los modos `disabled`, `needs_token` y `ready`; el formulario
  de acceso conserva sus casos actuales (avisos, «Probando…», «Salir», error); el
  interruptor «Atajos de la página» muestra «Activados»/«Desactivados», llama a
  `onShortcutsChange` con el valor contrario y no envía el formulario; el botón del topbar
  tiene nombre accesible «Ajustes» y `Alt+5` navega a `/settings`; `routes.test.tsx:328-370`
  actualiza el mock de `SettingsPage` con las props nuevas (o envuelve en
  `ShortcutsProvider`).
- Módulo de preferencias (`preferences.test.ts`, puro): `readPreferences()` devuelve los
  defaults con la clave ausente o JSON corrupto; ignora claves desconocidas y valores de
  tipo incorrecto sin tirar las demás; `writePreference()` hace round-trip, no pisa otras
  preferencias y no lanza si `localStorage` falla; añadir una segunda preferencia al tipo y
  a los defaults no requiere tocar la lectura/escritura (`usePreference` se puede probar
  con `renderHook` o a través del panel).
- Interruptor y persistencia (D-4, D-6): por defecto los atajos están activados; al apagar
  el interruptor (en el panel o en Ajustes → Preferencias) se guarda `shortcutsEnabled:
  false` en las preferencias y `?`, `Ctrl/Cmd+/`, `Alt+1..5`, `Alt+/` y el `/` de
  `SearchBar` dejan de ejecutarse; abrir el otro control muestra el mismo estado sin
  recargar; el botón «Atajos de teclado» del topbar sigue abriendo el panel y desde ahí se
  reactivan; con preferencia ausente/corrupta o `localStorage` que lanza excepción se asume
  activado y la UI no rompe; el token no aparece en `testgen.preferences`.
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
   Resultados, Documentos, Ajustes) y el menú marca la opción activa; probar en
   teclado español o latinoamericano, con y sin Shift.
4. `Alt+/` enfoca la búsqueda en Historial de generaciones, Resultados, Documentos y
   Trazabilidad; en una vista sin búsqueda (p. ej. Ajustes) no hace nada; en
   Trazabilidad, `/` sigue enfocando «Búsqueda global de artefactos».
5. Con un diálogo existente abierto (p. ej. confirmar eliminación en Documentos): `Alt+1`
   no navega a espaldas del modal y `?` no abre la ayuda encima; Escape sigue cerrando el
   modal como hasta ahora.
6. En Ajustes con clave pendiente (`needs_token`): `Alt+3` no saca de la vista de
   acceso; el guard mantiene la redirección a Ajustes.
7. Botón de ayuda del topbar: visible, con Tooltip y `aria-label`; abre y cierra el mismo
   panel; en ancho móvil (390 px) sigue siendo accesible; no solapa el botón de
   Ajustes.
8. Con Vimium activo (si está disponible): `?` abre la ayuda de Vimium; `Ctrl+/` abre el
   panel del sitio; `Alt+1..5` y `Alt+/` funcionan; con el dominio en Excluded URLs de
   Vimium, `?` abre el panel del sitio. El `/` de Trazabilidad se comporta como antes (si
   Vimium lo captura, es de Vimium; no hay regresión del código).
9. Sin errores ni advertencias en consola; al cerrar el panel el foco vuelve de forma
   razonable; no hay scroll inesperado.
10. Interruptor «Atajos de la página»: desactivarlo desde el panel de ayuda y desde Ajustes
    → Preferencias → `?`, `Ctrl+/`, `Alt+1..5`, `Alt+/` y el `/` de Trazabilidad dejan de
    responder al instante; el otro control muestra el mismo estado sin recargar; el botón
    del topbar sigue abriendo el panel (con el interruptor visiblemente apagado); recargar
    mantiene los atajos desactivados; reactivarlo devuelve el funcionamiento normal y
    persiste tras recargar; sin errores de consola.
11. Vista «Ajustes»: H1 y Tooltip/`aria-label` del botón dicen «Ajustes»; la URL sigue
    siendo `/settings`; en escritorio (p. ej. 1280 px) «Acceso» y «Preferencias» se ven
    lado a lado en dos columnas y en móvil (390 px) apiladas, sin desbordes; el formulario
    de acceso conserva su aspecto y comportamiento; el interruptor de Preferencias se ve
    también con la clave pendiente (`needs_token`) y con el acceso desactivado.
12. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
    `npm run perf:check` en verde; anotar en §13 el tamaño de la carga inicial.

### 7.3 Orden de trabajo, commits y handoff

1. El implementador parte de `main` una vez mergeada la PR de docs de `issue_d-14` (donde
   vive este .md) y crea una rama `issue_d-14` nueva desde `main`; **no trabaja en `main`**.
2. Implementación en commits que compilen: (a) módulo de preferencias (O-9), módulo de
   atajos y tests; (b) integración en `AppShell`, búsqueda y `SearchBar` + tests; (c) vista
   «Ajustes» (textos, dos columnas, interruptor, props de `SettingsRoute`) y tests
   actualizados (`SettingsPage.test.tsx`, `AppShell.test.tsx`, `routes.test.tsx`);
   (d) actualizar este .md en sitio (cabecera 🟡, checklist, §13 con evidencia real) en el
   mismo push.
3. Handoff: `git show --stat` con el diff acotado a §6; pegar en §13 el output real de
   `npm run test`, `npm run test:coverage`, `npm run lint`, `npm run build` y
   `npm run perf:check`, más el resultado del checklist manual §7.2.
4. El responsable revisa visualmente y con el teclado (con y sin Vimium) y cierra (✅);
   nadie cierra su propio issue.

## 8. Decisiones abiertas (no bloqueantes; con recomendación)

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
- **O-9 — Almacén de preferencias del navegador (D-4, D-6 y futuras preferencias).**
  D-6 ya fija `localStorage`, el patrón tolerante a fallos y el almacén separado del token;
  queda abierta la forma exacta (clave, envoltorio JSON) y si el estado compartido entre
  los dos interruptores se resuelve con el contexto de `ShortcutsProvider` o con un store
  con suscriptores. Recomendado: módulo pequeño y reutilizable en
  `frontend/src/shared/preferences/`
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
  - UI: `Switch` MUI con etiqueta «Atajos de la página» y texto de estado, en el panel de
    ayuda y en Ajustes → Preferencias (mismo estado en ambos); aplica al instante y no
    añade Snackbar (el propio interruptor es la señal).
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
  verificación manual con y sin Vimium. El mapa está fijado por D-7 (cambiable en un solo
  archivo si el responsable lo decide).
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
  Los dos interruptores (panel y Ajustes) deben compartir una sola fuente de estado; si
  cada uno lee/escribe `localStorage` por su cuenta, cambiar uno deja al otro desfasado.
- **Renombre parcial de la vista:** si se cambia el H1 pero no el Tooltip/`aria-label` del
  botón o los tests, quedan textos «Configuración» o la suite se pone roja. Mitigación:
  grep de «Configuración» en `frontend/src` antes de cerrar (solo deben quedar los
  comentarios históricos o ninguno visible); la URL `/settings` no cambia y no se tocan
  `paths.ts` ni `routes.tsx`.
- **Columna «Preferencias» en modo sin acceso:** si la vista solo pinta el formulario
  cuando hay clave, el interruptor desaparece en `disabled`/`needs_token`. Mitigación:
  «Preferencias» es independiente del modo; «Acceso» conserva su comportamiento actual.
- **README y captura desactualizados:** README raíz (líneas 176, 236-240 y 316) y
  `docs/img/captura-acceso-clave.png` siguen diciendo «Configuración» y muestran una sola
  columna. No es un fallo de este issue; queda anotado en §12.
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

- [x] Módulo de atajos en `frontend/src/app/shortcuts/` (o ubicación acordada) con
      catálogo único; listener global con filtros (editable, modal, `defaultPrevented`,
      modificadores extra, `repeat`); `?`, `Ctrl/Cmd+/`, `Alt+1..5` y `Alt+/` funcionan
      según §5.3, §5.5 y D-7.
- [x] Panel «Atajos de teclado» con secciones, `<kbd>`, nota «Con Vimium», `aria-labelledby`
      y foco; abre con `?`, `Ctrl/Cmd+/` y el botón del topbar; cierra con `?`, Escape,
      botón Cerrar y clic fuera; `?` no se dispara en campos de escritura ni con otro modal
      abierto.
- [x] Almacén de preferencias del navegador (O-9): tipo `AppPreferences` + defaults y
      lectura/escritura tolerante (clave ausente, JSON corrupto o valor inválido → default
      del campo sin perder los demás; `localStorage` que falla no lanza); añadir una
      preferencia nueva no obliga a tocar el almacén; la clave de acceso no entra en él
      (D-6: clave separada `testgen.access_token`).
- [x] Vista «Ajustes» (D-5): H1, Tooltip/`aria-label` del botón del topbar y ayuda dicen
      «Ajustes»; URL `/settings` sin cambios ni redirecciones; sin «Configuración» visible
      en la SPA; dos columnas «Acceso» (avisos, formulario, «Salir» y «Guardar y probar»
      con su comportamiento actual) y «Preferencias», lado a lado en escritorio y apiladas
      en móvil; «Preferencias» visible en los tres modos de acceso.
- [x] Interruptor «Atajos de la página» (D-4) en el panel y en Ajustes → Preferencias:
      activado por defecto, persiste como preferencia, ambos controles muestran el mismo
      estado y cambiarlo en uno se ve en el otro sin recargar; apagado, ningún atajo del
      sitio se ejecuta (incluido el `/` de Trazabilidad) y el botón del topbar permite
      reactivarlos; probado apagar → recargar → reactivar; tolerante a preferencia ausente
      o corrupta.
- [x] Navegación con `Alt+1..5` usando `ROUTES`/`NAV_ITEMS` (Alt+5 → Ajustes); respeta
      `checking` y `needs_token` (guard existente).
- [x] `Alt+/` enfoca la búsqueda en las cuatro vistas; `/` de Trazabilidad sigue igual
      (test existente en verde).
- [x] Tests nuevos (matcher/exclusión, panel, preferencias/interruptor, navegación,
      búsqueda, Ajustes con sus dos columnas e interruptor) y tests actualizados
      (`SettingsPage.test.tsx`, `AppShell.test.tsx`, `routes.test.tsx`); `npm run lint`,
      `npm run build`, `npm run test`, `npm run test:coverage` y `npm run perf:check`
      verdes, con output real en §13.
- [x] Sin cambios fuera de §6 (`git show --stat` acotado); sin dependencias nuevas; backend
      intacto; Trazabilidad intacta salvo `SearchBar` (D-8); sin errores de consola.
- [x] Checklist manual §7.2 corrido (teclado español/latinoamericano; con y sin Vimium si
      está disponible; vista Ajustes en escritorio y móvil) y anotado en §13, incluido el
      tamaño de la carga inicial.
- [x] Issue actualizado en sitio por quien implementa: cabecera 🟡, checklist marcado, §13
      con evidencia real, rama/commit empujados; el responsable revisa y cierra ✅ (nadie
      cierra su propio issue).

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `4da4e09` (2026-12-24) |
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
| Vista «Ajustes» actual | `frontend/src/features/settings/pages/SettingsPage.tsx:32-115` (H1 :54-56; subtítulo :57-59; Paper :62-112) · `frontend/src/app/SettingsRoute.tsx:6-22` · `frontend/src/app/AppShell.tsx:83-91` (Tooltip/`aria-label` «Configuración») · `frontend/src/app/paths.ts:11` (`/settings`) |
| Tests que cambian con D-5 | `frontend/src/features/settings/pages/SettingsPage.test.tsx:27-28` (H1 y subtítulo) · `frontend/src/app/AppShell.test.tsx:66,131-135` (botón «Configuración») · `frontend/src/app/routes.test.tsx:328-370` (`SettingsRoute` con `SettingsPage` simulado y sin provider) |
| Desfase documental (fuera de este issue) | README raíz (líneas 176, 236-240 y 316; dice «Configuración») · `docs/img/captura-acceso-clave.png` (una sola columna) |
| Rendimiento y CI | `frontend/scripts/perf-budget.mjs:31-34` · `frontend/docs/performance.md:29-36,75` · `.github/workflows/frontend-ci.yml:52-53,55-56,61-62,64-65` |
| Antecedentes | `frontend/docs/issues/issue_d-10_trazabilidad_radial.md:123,339` (atajo `/`) · `frontend/docs/issues/issue_d-01-v2_vista_generacion.md:560` (teclado en tabs) |

## 12. Pendientes para la serie (d-15+; NO en este issue)

- Accesibilidad por teclado del grafo de Trazabilidad (nodos, grupos, minimapa, foco de
  drawer/panel): fuera de este issue por D-8; se decide cuando se cierre la presentación
  de resultados (d-10 §12). No requiere cambios en las vistas convencionales.
- Atajos de tabla (seleccionar filas, abrir detalle, acciones primarias de la vista);
  requieren cuidar focos y confirmaciones.
- Paleta de comandos global y reasignación de atajos tecla por tecla; el interruptor
  global de D-4 y el mapa convencional de D-7 ya entran en este issue.
- Más preferencias del navegador en la tarjeta «Preferencias» de Ajustes (p. ej.
  confirmaciones de borrado) y, si algún día hay cuentas/auth, sincronizarlas por usuario
  mediante un adaptador de `shared/preferences` (hoy no hay usuarios; d-12).
- URL `/ajustes` con redirección `replace` desde `/settings` si el responsable decide
  renombrar también la ruta (hoy D-5 mantiene `/settings`).
- Actualizar `README.md` (menciona «Configuración» en `:176,236-240,316`) y la captura
  `docs/img/captura-acceso-clave.png` a la vista «Ajustes» con dos columnas; documento de
  repo, fuera de este issue.
- Documentar los atajos en el README del frontend o en una vista de ayuda si se pide.
- Atajos de acciones destructivas (eliminar/cancelar) solo si se decide con confirmación
  explícita; hoy quedan fuera a propósito.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2026-12-27). Rama `issue_d-14` desde `origin/main` `84650ef`; mergeada en
`main` con la PR #175 (`561cc6f`).

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2. Diferencias respecto a §5 y §6:

- **Dos archivos fuera de la tabla §6.** `app/shortcuts/shortcutsContext.ts`, porque ESLint
  (`react-refresh`) no admite el contexto en el mismo archivo que el provider; y
  `shared/preferences/PreferenceSwitch.tsx`, el interruptor común del panel y de Ajustes.
- **`Ctrl/Cmd+/` se detecta por carácter (`event.key`) y no por posición (O-7).** En los teclados en
  español la posición `Slash` lleva `-`, y `Ctrl+-` es el zoom del navegador. `Alt+/` acepta ambos.
- `/` de Trazabilidad ya no actúa con un modal abierto, como el resto de atajos.

### 13.2 Evidencia de pruebas

Con Node 24.24.0: la versión instalada en el equipo (22.12) es anterior a la que exige `jsdom` y con ella
la suite no arranca, tampoco en `main`.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 82 passed (82) · Tests 788 passed (788)
npm run test:coverage   Test Files 82 passed (82) · Tests 788 passed (788)
                        All files: Statements 98.81 % · Branches 96.77 % · Functions 98.89 % · Lines 99.31 %
npm run perf:check      inicial 224.6 kB gzip (≤ 250) · chunk más pesado 147.8 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Prueba manual

Build de producción en Chrome contra un backend local, con teclas simuladas de un teclado inglés.

| # | Resultado |
|---|---|
| 1 | ✔ Panel con sus grupos, teclas y nota de Vimium; se cierra con Escape, `?`, `Ctrl+/`, Cerrar y clic fuera |
| 2 | ✔ En un campo, `?` se escribe y no abre el panel |
| 3 | ✔ `Alt+1`…`Alt+5` navegan y marcan el menú; con Shift o AltGr no |
| 4 | ✔ `Alt+/` en las cuatro búsquedas, sin efecto en Ajustes; `/` en Trazabilidad |
| 5 | ✔ Con otro modal abierto no navega ni abre la ayuda; Escape lo cierra |
| 6 | ✔ Con clave pendiente, `Alt+3` no sale de Ajustes (respuesta 401 simulada) |
| 7 | ✔ Botón con Tooltip y teclado; a 390 px visible y sin solapes |
| 8 | **Sin probar:** no había Vimium en el navegador de prueba |
| 9 | ✔ Consola limpia; al cerrar, el foco vuelve al botón |
| 10 | ✔ Interruptor: apaga todo, persiste al recargar y coincide en el panel y en Ajustes |
| 11 | ✔ «Ajustes» en `/settings`, dos columnas a 1280 px y apiladas a 390 px |
| 12 | ✔ Comandos en verde; carga inicial 224.6 kB gzip |

**Falta comprobar a mano:** Vimium y un teclado físico en español o latinoamericano. Sus combinaciones
están cubiertas en `shortcuts.test.ts`.

### 13.4 Cambios tras la revisión (2026-12-27)

- El panel «Atajos de teclado» queda solo con la lista de atajos: se quitan el divisor, el
  interruptor «Atajos de la página» y la sección «Con Vimium». El interruptor ya está en
  Ajustes → Preferencias, así que en el panel era repetición.
- La advertencia de Vimium pasa a la descripción del interruptor en Ajustes → Preferencias:
  «Pulsa ? o el botón de teclado de la barra superior para ver la lista. Si una extensión como
  Vimium interfiere, desactívala para este sitio.»
- Tests actualizados: `ShortcutsProvider.test.tsx` (el panel abre sin divisor, interruptor ni
  nota; el apagado/encendido se prueba a través de la preferencia) y `SettingsPage.test.tsx`
  (texto de Vimium en «Preferencias»).
- Evidencia tras el cambio (Node 24.22.1): `npm run lint` exit 0; `npx tsc6 -b --force` exit 0;
  `npx vite build` exit 0; `npm run perf:check` 224.7 kB gzip inicial (≤ 250) y chunk más pesado
  147.8 kB gzip (≤ 200), dentro del presupuesto; `npm run test:coverage` Test Files 85 passed
  (85) · Tests 848 passed (848); Statements 98.85 % · Branches 96.8 % · Functions 98.92 % ·
  Lines 99.33 %.
- Comprobado en el navegador: el modal abre con las secciones Navegación, Ayuda y Búsqueda,
  sin divisor, sin interruptor y sin texto de Vimium; Ajustes muestra la nota de Vimium en
  «Preferencias».

### 13.5 Revisión y cierre (2026-12-27)

El responsable revisó y probó la implementación en local: el panel de atajos, la navegación con
`Alt+1..5`, `Alt+/`, la búsqueda de Trazabilidad, el interruptor «Atajos de la página» y la vista
«Ajustes». Los dos ajustes pedidos en revisión quedaron en §13.4 y en la rama `issue_d-14` antes
del merge. La PR #175 entró a `main` el 2026-12-27 (`561cc6f`) y la PR #176 actualizó el README
raíz, `backend/README.md` y la captura de Ajustes (`aa1d38a`). Este cierre es documental: cabecera
a ✅ y §13; sin cambios de código. Los pendientes de la serie siguen en §12 y no bloquean el
cierre.
