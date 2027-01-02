# Issue d-36 — Atajos de teclado por pistas (`f`) para todas las vistas

> **Estado:** 🔲 redactado (2027-01-02; pendiente de implementar).
> **Rama:** este `.md` vive en la rama de docs `docs/issue-d-36` (base `origin/main` `35579be`,
> 2027-01-02), empujada al remoto con una PR solo de documentación (PR #227) → `main`; se mergea
> antes de implementar. La implementación va en una rama `issue_d-36` nueva creada desde `main`
> tras ese merge (el nombre queda libre al borrarse la rama del PR).
> **Numeración:** d-36. **NO consume** d-35 (reservado en la rama `issue_d-35`, vista de
> presentación de Resultados, aún no en `main`). **Reemplaza a d-28** (🔲 en `main`): su
> implementación en la rama `issue_d-28` (PR #199) se cerró sin mergear el 2027-01-02 porque el
> enfoque de atajos cambia por este. Comprobado el 2027-01-02 en `main`, en todas las ramas
> remotas y en GitHub: no existía d-36.
> **Prioridad:** media · **Depende de:** nada pendiente (se apoya en el catálogo, provider, hook
> y panel de ayuda de d-14, ya en `main` ✅; reemplaza decisiones de d-14 y de d-28) ·
> **Tipo:** frontend (modo de pistas sobre lo disponible, catálogo y provider de atajos, panel de
> ayuda, estado de carga de `AppShell`, componentes de Nueva generación, Historial, Resultados,
> Documentos, pipeline/etapa, Ajustes y sus modales, y tests); sin backend, sin contrato, sin
> dependencias nuevas.
> **Relacionado en GitHub:** **#185** (OPEN, «Mejorar los atajos del teclado»). La PR #199
> (`Closes #185`) se cerró sin mergear el 2027-01-02; el comentario del responsable en la PR fue:
> «Se redactará otra forma para poder mapear los atajos de teclado de una forma que sea más
> intuitiva o fácil de manejar centralizado en un activador con la tecla 'f' y que muestre las
> posibles combinaciones y resalte lo que se puede activar». Esta ficha concreta esa otra forma;
> #185 sigue abierta y la cerrará la PR de implementación con `Closes #185`.
> **Interpretación de #185 (actualizada 2027-01-02):** después de probar los atajos, el
> responsable fijó en chat el mapa completo de §5.4: un modo de pistas que se activa con `f` y
> muestra la combinación junto a cada control disponible (solo habilitado y visible), `Esc`
> cancela, teclas fijas fuera de `f` (`?` y `Ctrl/Cmd+/` para la ayuda, `Alt+1..5` para las
> vistas, `/` para la búsqueda de Historial/Resultados/Documentos, `j`/`k` para los comboboxes y
> el scroll de los modales, `Alt+H`/`Alt+L` para anterior/siguiente en el pipeline y lateral en
> Documentos), cobertura de todas las vistas y de sus modales (la vista de Trazabilidad de
> resultados queda fuera), y un estado de carga que explique qué pasa y deje navegar. Esto
> reemplaza D-1/D-2 de d-28 y D-3/D-7 de d-14 (`f`, `j`, `k`, `/` pasan a ser teclas sueltas).
> **Nota de uso:** §2 y §11 están verificados sobre `origin/main` `35579be` el 2027-01-02. Quien
> implementa contrasta §2 con el árbol vivo antes de tocar; si algo no coincide, lo anota en §13
> y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones:** D-1..D-5 fijadas por el responsable en chat (2027-01-02): D-1 modo pistas con
> `f`; D-2 teclas fijas fuera de `f`; D-3 alcance por vista y modales; D-4 convivencia con Vimium
> con el interruptor «Atajos de la página» y la exclusión del sitio; D-5 estado de carga con
> mensaje claro y navegación viva. D-6..D-9 son propuestas de redacción (2027-01-02; confirmar al
> revisar el `.md`): D-6 esquema de etiquetas de las pistas; D-7 `Alt+H`/`Alt+L` en Documentos;
> D-8 foco y scroll con `j`/`k` en los modales; D-9 copy y mecánica de la espera. O-1 (mapa final
> de letras) se propone en §13 al implementar.

## 1. Qué hay que hacer (resumen ejecutivo)

La SPA ya tiene atajos nativos (d-14): `Alt+1..5` para las vistas, `?`/`Ctrl/Cmd+/` para la ayuda,
`Alt+/` para enfocar la búsqueda y `/` en Trazabilidad. El resto de acciones se alcanza con Tab,
Enter y Espacio, y las tablas no tienen navegación rápida entre filas ni acciones. La PR #199
(d-28) añadía `Alt+U/A/G`, `Alt+6..8` y `Alt+↓/↑`, pero se cerró sin mergear porque el responsable
prefiere un modelo centralizado en `f`, al estilo de Vimium, que pinte las combinaciones sobre lo
que de verdad se puede usar en cada momento.

Esta ficha reemplaza d-28 y sustituye las decisiones de d-14 sobre teclas sueltas. Añade:

1. **Modo de pistas (`f`, D-1):** al pulsar `f` se muestran recuadros amarillos junto a todos los
   controles disponibles de la pantalla (o solo los del modal abierto); cada uno lleva una
   etiqueta corta y única que, al pulsarla, ejecuta la acción. `Esc` cancela. Los controles
   deshabilitados u ocultos no tienen pista; la ayuda (`?`) y la barra superior no se mapean con
   `f`; la preferencia «Atajos de la página» sigue apagando todo.
2. **Teclas fijas fuera de `f` (D-2):** `?`/`Ctrl/Cmd+/` (ayuda), `Alt+1..5` (vistas, también
   durante la carga), `/` (búsqueda en Historial, Resultados y Documentos), `j`/`k` (cambiar
   comboboxes sin abrirlos y desplazar el contenido de los modales) y `Alt+H`/`Alt+L`
   (anterior/siguiente en el pipeline y lateral en Documentos).
3. **Cobertura de vistas y modales (D-3):** Nueva generación, Historial de generaciones,
   Resultados, Documentos, Ajustes, la vista «Ver pipeline» (incluido el modal de etapa) y los
   modales de confirmar/descargar/eliminar de esas vistas. Trazabilidad de resultados queda fuera.
4. **Estado de carga (D-5):** mientras `status === "checking"` (por ejemplo, Render despertando)
   se explica en llano qué está pasando y la navegación (`Alt+1..5` y la barra superior) sigue
   respondiendo: cambia la vista seleccionada y, cuando el acceso queda listo, se muestra esa
   vista en vez de quedar todo muerto.

No cambia nada más: backend, contrato, datos, filtros, orden, paginación, lógica de selección ni
textos/aria existentes (salvo el copy del estado de carga y la ayuda de atajos que sí se amplía).

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `35579be` el 2027-01-02.

### 2.1 Sistema de atajos actual (d-14)

- `frontend/src/app/shortcuts/shortcuts.ts:8` define `ShortcutGroup = "Navegación" | "Ayuda" |
  "Búsqueda"`; `:16-33` los tipos `ShortcutAction`/`ShortcutDefinition` (con `action: { type:
  "page" }` para atajos de vista) y `:35-65` los helpers de matcher (`altDigit`, `isAltSlash`,
  `isCtrlSlash`; los modificadores son exactos para que AltGr no dispare).
- Catálogo `SHORTCUTS` (`frontend/src/app/shortcuts/shortcuts.ts:68-103`): navegación derivada de
  `NAV_ITEMS` + «Ajustes» en `Alt+1..5` (`:69-76`), ayuda `?`/`Ctrl/Cmd+/` (`:77-84`), `Alt+/`
  enfoca la búsqueda visible (`:85-93`) y `/` de Trazabilidad (`:94-102`). No hay modo pistas ni
  teclas sueltas `f`, `j`, `k`, `/` fuera de Trazabilidad.
- Reglas de resolución: `isEditableTarget` (`:109-114`) bloquea todo enquanto se escribe en
  input/textarea/select/contenteditable; `hasOpenModal` (`:117-119`) detecta
  `[role="dialog"][aria-modal="true"]`; `resolveShortcut` (`:125-129`) ignora `defaultPrevented`,
  `repeat` y editables; `focusPageSearch` (`:132-138`) enfoca el primer
  `[data-shortcut-search]` visible.
- `frontend/src/app/shortcuts/ShortcutsProvider.tsx:14-47`: listener global, lee
  `shortcutsEnabled` con `usePreference` (`:17`), ignora acciones `page` (`:25-26`), no actúa a
  espaldas de un modal salvo para la ayuda (`:28`) y **no navega mientras `status ===
  "checking"`** (`:32`). Monta el panel de ayuda (`:57`).
- `frontend/src/app/shortcuts/usePageShortcut.ts:10-27`: los atajos de vista se registran en el
  componente montado; mismo filtro de editables/modales/repeat y dependen del interruptor.
- `frontend/src/app/shortcuts/shortcutsContext.ts:3-10`: el contexto comparte
  `shortcutsEnabled`, `setShortcutsEnabled` y `openHelp`.
- Panel de ayuda: `frontend/src/app/shortcuts/ShortcutsHelpDialog.tsx:13` fija los grupos
  (`GROUPS`) y `:77-116` pinta la lista desde el catálogo; el test del panel exige que no haya
  interruptor ni texto de Vimium (`frontend/src/app/shortcuts/ShortcutsProvider.test.tsx:58-74`).

### 2.2 Estado de carga actual (`checking`)

- `frontend/src/app/providers/AuthProvider.tsx:29-51` arranca en `status = "checking"` y lanza
  `probeAccess`; si falla la red fija `connectionError` con el texto de `:15` («No se pudo conectar
  con el servidor. Puede estar arrancando; reintenta en unos segundos.») y deja `status` en
  `"checking"`; «Reintentar» (`:69-74`) limpia el error y relanza el sondeo.
- `frontend/src/app/AppShell.tsx:19-46` (`AccessCheck`) muestra un spinner y «Comprobando
  acceso…» (`:36-39`) o el `Alert` con «Reintentar» (`:24-31`). Con `status === "checking"` el
  contenido de la ruta se sustituye por `AccessCheck` (`:83-90`): la barra superior se ve, pero
  las vistas no se montan. El atajo `Alt+2..4` no navega por el guard de `ShortcutsProvider.tsx:32`
  y, aunque se cambiara la ruta, `AppShell` seguiría pintando `AccessCheck` hasta resolver el
  acceso.
- La barra superior (`frontend/src/app/AppShell.tsx:92-115`) ya envía `navigate` desde sus
  botones; el estado activo sale de `pathname` (`:68-79`).

### 2.3 Controles existentes por vista (lo que se va a mapear)

- **Nueva generación** (`frontend/src/features/generation/pages/GenerationPage.tsx:76-95`): dos
  tarjetas, `DocumentUploadCard` y `RecentExecutionsCard` con `maxItems = 4`
  (`GenerationPage.tsx:14`), y el `ReuseRequirementsDialog` (`:98-104`).
  - `DocumentUploadCard`: guardas `locked`/`canSubmit` y `openPicker` (`DocumentUploadCard.tsx:134-140`);
    botón «Generar casos de prueba» (`:173-186`, `:390-400`); botones de archivo «Vista previa»,
    «Reemplazar archivo» y «Eliminar archivo» (`:290-331`); `Switch` «Agrupación semántica»
    (`:379-387`); «Cancelar» de la generación en curso cuando `showCancel` (`:401-413`); diálogo
    `LocalFilePreviewDialog` (`:350`).
  - `RecentExecutionsCard`: `visible = executions.slice(0, maxItems)` (`RecentExecutionsCard.tsx:38`);
    filas con «Ver detalles» (`:83-120`, botón en `:116-119`); la tarjeta tiene estados de carga,
    error y vacío (`:42-81`).
- **Historial de generaciones** (`frontend/src/features/generation/pages/GenerationsPage.tsx`):
  filtros inline con búsqueda marcada `data-shortcut-search` (`:203-224`), `TextField select`
  «Estado» (`:225-240`) y «Limpiar filtros» deshabilitado sin filtros (`:242-250`); la tarjeta
  recibe filtros y selección (`:266-271`).
  - `GenerationListCard`: cabecera con `BulkActions` («Limpiar selección», «Descargar todo (N)»,
    «Eliminar todo (N)») y `RefreshButton` (`GenerationListCard.tsx:237-251`); columnas sin
    `sortKey` (`:146-206`); acciones por fila «Ver pipeline», «Descargar configuración y
    resultados», «Cancelar generación» y «Eliminar» con sus `disabled` (`:330-382`); `DataTable`
    con selección y paginación `LIST_PAGE_SIZES` (`:437-476`), sin first/last.
- **Resultados** (`frontend/src/features/history/components/ExecutionFiltersCard.tsx:34-105`):
  búsqueda marcada (`:46`), «Estado» (`:72`), «Clustering», «Limpiar filtros» deshabilitado sin
  filtros (`:100-104`).
  - `ExecutionHistoryTableCard`: columnas ordenables con `sortKey` Documento, Fecha, Duración,
    HU, RF y CP (`ExecutionHistoryTableCard.tsx:120-189`), `sort` en `DataTable` (`:428`);
    selección con checkbox de cabecera (`:429-440`); acciones por fila «Ver resultados»,
    «Descargar resultados», «Cancelar generación» y «Eliminar» (`:285-331`); `BulkActions` +
    `RefreshButton` (`:365-376`); paginación con first/last y etiquetas (`:445-460`).
- **Documentos** (`frontend/src/features/documents/components/DocumentFiltersCard.tsx:34-93`):
  búsqueda marcada (`:46`), «Tipo» (`:60-80`), «Limpiar filtros» deshabilitado sin filtros
  (`:85-92`). `DocumentsTableCard`: acciones por fila «Vista previa», «Descargar» y «Eliminar»
  (`DocumentsTableCard.tsx:185-238`); `BulkActions` (`:265`); `DataTable` con selección y
  paginación sin first/last (`:307-338`), sin orden. `DocumentsPage` abre
  `DocumentPreviewDialog` y los diálogos de borrar/descargar (`DocumentsPage.tsx:220-244`).
- **Ajustes** (`frontend/src/features/settings/pages/SettingsPage.tsx:93-152`): tarjeta «Acceso»
  con `TextField` «Clave de acceso» (`:109-120`), «Salir» solo si `hasToken` (`:127-131`) y
  «Guardar y probar» deshabilitado con el campo vacío o enviando (`:132-138`); si
  `mode === "disabled"` solo hay un `Alert` (`:94-95`). Tarjeta «Preferencias» con el
  `PreferenceSwitch` «Atajos de la página» (`:145-151`), preferencia en
  `frontend/src/shared/preferences/preferences.ts:6-13` (`shortcutsEnabled: true` por defecto).
- **Ver pipeline** (`frontend/src/features/generation/pages/ExecutionPage.tsx`): cabecera con
  «Volver al historial de generaciones» (`:297`), acciones «Ver resultados» (solo si no está
  activa), «Descargar» y «Cancelar» deshabilitado si no está activa o cancelando (`:134-183`,
  usadas en `:345-350`); carril `StageRail` (`:380`) con tarjetas `ButtonBase`
  (`StageRail.tsx:73-75`, `aria-label` en `:75`); `GenerationNavigation` «Anterior»/«Siguiente»
  con `disabled` en los extremos (`GenerationNavigation.tsx:27-44`, montada en
  `ExecutionPage.tsx:382`); `StageDetailDialog` y diálogos de descarga/cancelación
  (`ExecutionPage.tsx:483-503`).
  - `StageDetailDialog`: pestañas generadas de `stageBlocks` (`stageDetail.ts:354-364`: Resumen,
    Resultados, Advertencias (N), Error si falló, Modelo si la etapa usa modelo, Parámetros y
    Configuración) en `Tabs` (`StageDetailDialog.tsx:643-668`); panel `role="tabpanel"` con
    `tabIndex={0}` y `overflowY: "auto"` (`:669-685`); acordeones `Disclosure`
    (`StageDetailDialog.tsx:94-107`); pie con «Cerrar» (`:687-689`).
- **Documentos · vista previa** (`DocumentPreviewDialog.tsx:46-102`): `Dialog` con
  `scroll="paper"` (`:51`), contenido (`:84-85`) con `PreviewBody` (visor PDF en `iframe` o texto
  en `<pre tabIndex={0}>`; error con «Reintentar» en `PreviewBody.tsx:36-52`), pie con «Cerrar»
  (`:88-90`) y «Descargar» deshabilitado si `isDownloading` (`:91-101`).
- **Modales de confirmación y descarga** (todos con pie `DialogActions`): Historial
  `ConfirmDeleteGenerationDialog` («Cancelar»/«Eliminar» o «Eliminar (N)»,
  `:97-108`), `GenerationDownloadDialog` (checkboxes «Todo» y secciones por etapa,
  `:55-160`; pie `:166-178`), `ConfirmCancelGenerationDialog` («Volver»/«Cancelar generación»,
  `:92-104`), Resultados: `ConfirmDeleteDialog` (`:97-110`), `ResultsDownloadDialog`
  (checkboxes de artefactos y pie `:121-133`), Documentos: `ConfirmDeleteDocumentDialog`
  (`:133-146`), `ConfirmDownloadDocumentsDialog` (`:89-101`), y `LocalFilePreviewDialog`
  («Cerrar», `:72-76`), `ReuseRequirementsDialog` («Cancelar» y decisiones,
  `ReuseRequirementsDialog.tsx:78-96`).
- **Compartidos**: `DataTable` con checkbox de cabecera (`DataTable.tsx:228`), checkbox por fila
  y acciones (`:264-279`) y `TablePagination` con «Filas por página» (`:287-301`);
  `BulkActions` (`BulkActions.tsx:69-127`), `RefreshButton` (`:16-34`) y `RowActionButton`
  (`:22-42`).

### 2.4 Lo que ya cubre Tab y las reglas que se mantienen

- Tab/Enter/Espacio ya recorren y activan checkboxes, cabeceras ordenables, filtros, botones de
  acción, paginación, botones de lote, «Actualizar» y «Limpiar filtros». La implementación **no**
  cambia ese orden ni esos roles; las pistas son un camino adicional.
- Se mantienen las reglas de d-14: ignorar `event.defaultPrevented`, `repeat` y teclas en campos
  editables (`isEditableTarget`), y no actuar a espaldas de un modal salvo la ayuda. Cambia que
  ahora sí se usan teclas sueltas (`f`, `/`, `j`, `k`) y que el modo pistas es un estado propio.
- **Decisiones reemplazadas:** d-14 D-3/D-7 («nada de letras sueltas ni `g`+letra» para no chocar
  con Vimium) quedan superadas por D-1/D-2/D-4 de esta ficha; d-28 D-1/D-2 (`Alt+U/A/G`,
  `Alt+6..8`, `Alt+↓/↑`) quedan reemplazadas por completo. d-14 sigue vigente en lo demás
  (`Alt+1..5`, `?`, `Ctrl/Cmd+/`, `Alt+/`, preferencia e interruptor).

### 2.5 Tests existentes que se tocan

- `frontend/src/app/shortcuts/shortcuts.test.ts:17-66` (catálogo y tabla de «no activa nada»:
  incluye `g` suelto, que ahora convive con las teclas nuevas; habrá que ajustar negativos y
  añadir casos).
- `frontend/src/app/shortcuts/ShortcutsProvider.test.tsx:58-74` (grupos del panel: hoy exige
  exactamente «Navegación», «Ayuda» y «Búsqueda», y ausencia de Vimium/interruptor) y `:130-137`
  (mientras `checking` no navega, conducta que D-5 invierte).
- `frontend/src/app/AppShell.test.tsx:61-81` (estado `checking` con «Comprobando acceso…» y
  «Reintentar»; el primer texto cambia).
- Tests de los componentes tocados (§6): deberán seguir pasando sin cambios de DOM/roles salvo los
  nuevos casos de pistas y el copy de carga.

## 3. Objetivos medibles

1. **Modo pistas (D-1):** con la preferencia activada y el foco fuera de un campo editable,
   pulsar `f` pinta un recuadro amarillo con una etiqueta junto a cada control habilitado y
   visible del contexto activo (página o modal abierto). Pulsar una etiqueta ejecuta la misma
   acción que el clic del control; `Esc` cancela sin ejecutar nada; una tecla que no es prefijo
   válido de ninguna etiqueta cancela el modo. Los controles deshabilitados, ocultos o
   `aria-disabled` no reciben etiqueta; las pistas se recalculan en cada `f`. Con un modal
   abierto solo se mapean los controles del modal. La ayuda (`?`), la barra superior y las
   cabeceras de navegación no llevan pista.
2. **Teclas fijas (D-2):** `?` (la tecla que produce `?`) y `Ctrl/Cmd+/` abren/cierran la ayuda;
   `Alt+1..5` navegan a las vistas y Ajustes; `/` (Shift+7 en teclado español) enfoca la búsqueda
   en Historial, Resultados y Documentos (se mantiene `Alt+/`); `j`/`k` cambian el valor de un
   combobox seleccionado con `f` sin abrir el desplegable y desplazan el contenido con scroll de
   los modales; `Alt+H`/`Alt+L` activan «Anterior»/«Siguiente» en el pipeline y la navegación
   lateral de Documentos (D-7). En los campos de escritura, `j`/`k`/`/`/`f` escriben normalmente.
3. **Cobertura (D-3):** cada control listado en §5.4 es objetivo de pista cuando está disponible
   y deja de serlo cuando está deshabilitado, oculto o no existe (p. ej. «Generar» sin archivo,
   «Cancelar» de una generación terminada, «Limpiar filtros» sin filtros, «Eliminar todo» con la
   selección en curso bloqueada, «Ver detalles» de una reciente inexistente). Todos los modales
   de las vistas de alcance mapean sus controles habilitados.
4. **Estado de carga (D-5):** mientras `status === "checking"` se ve un mensaje que explica qué
   ocurre y que el servidor puede tardar; `Alt+1..5` y la barra superior cambian la vista
   seleccionada; al pasar a `ready`/`disabled` se muestra la vista elegida; si falla la conexión
   sigue el error actual con «Reintentar».
5. **Ayuda y preferencia:** el panel `?` lista las teclas y el modo pistas (sin nota de Vimium,
   que vive en Ajustes); el interruptor «Atajos de la página» apagado desactiva todo lo nuevo
   (incluidos `f`, `/`, `j`, `k`, `Alt+H/L` y la ayuda).
6. **Calidad:** tests nuevos/actualizados de §7.1; `npm run lint`, `npm run build`, `npm run test`,
   `npm run test:coverage` (umbrales globales 95/90/95/95) y `npm run perf:check` en verde
   (inicial ≤ 250 kB gzip, diferido ≤ 200 kB gzip). Sin dependencias nuevas.
7. **Sin regresiones:** `Alt+1..5`, `?`, `Ctrl/Cmd+/`, `Alt+/` y el `/` de Trazabilidad conservan su
   conducta; Tab/Enter/Espacio siguen recorriendo y activando todo como hoy; no cambian textos,
   roles ni `aria-label` existentes fuera de los añadidos de pistas y del copy de carga.

## 4. Alcance

**Dentro**

- `frontend/src/app/shortcuts/` (catálogo, provider, contexto, hook de vista, panel de ayuda y
  piezas nuevas del modo pistas: registro, overlay y asignación pura de etiquetas).
- `frontend/src/app/AppShell.tsx` (copy del estado de carga y vista activa durante `checking`).
- Componentes de Nueva generación, Historial, Resultados, Documentos (incluida vista previa),
  pipeline/etapa, Ajustes, sus modales y los compartidos (`DataTable`, `BulkActions`,
  `RefreshButton`, `RowActionButton` si hace falta exponer el elemento).
- Tests de esos componentes y del sistema de atajos.
- Esta ficha (cabecera a 🟡 y §13 al implementar).

**Fuera**

- Vista de Trazabilidad de resultados (`features/traceability/**`, `TraceabilityPage.tsx`,
  `SearchBar.tsx`): no se mapea; su `/` actual sigue igual. Cualquier accesibilidad del grafo
  sigue en el pendiente de la serie (d-35).
- Backend, contrato, datos, filtros, orden, paginación, lógica de selección y servicios/hooks de
  carga; no se cambia qué hace cada control.
- Detección de extensiones (Vimium u otras): nunca; la convivencia es manual (D-4).
- Cambiar textos, tooltips o `aria-label` existentes; solo se añade el copy de carga (§5.4) y las
  filas nuevas del panel de ayuda. La descripción de Ajustes sobre Vimium se queda como está.
- Nuevas dependencias o cambios en `package.json`, Vite, Vitest, ESLint y estilos globales.

## 5. Diseño

### 5.1 Modo pistas con `f` (D-1)

- **Activación:** `f` sin modificadores (matcher por `event.code === "KeyF"` o `event.key ===
  "f"`; decidir uno y probar teclado español/inglés) con la preferencia activada, sin modal de
  ayuda abierto y fuera de campo editable. Si el modo ya está activo, `f` no hace nada (no se
  asigna como etiqueta de ningún objetivo). `event.repeat` y `defaultPrevented` se ignoran como
  en d-14.
- **Contexto:** si hay un modal abierto (`hasOpenModal()`), los objetivos son solo los controles
  del diálogo modal activo (el último `[role="dialog"][aria-modal="true"]`); si no, los de la
  página montada. El panel `ShortcutsHelpDialog` no se mapea: con la ayuda abierta `f` no hace
  nada (se cierra con `?`, `Ctrl/Cmd+/` o `Esc`).
- **Disponibilidad:** solo se registran/pintan objetivos visibles y habilitados (`disabled` no,
  `aria-disabled="true"` no, ocultos por `hidden`/`aria-hidden`/`display:none` no). Los controles
  que aparecen condicionalmente (X de limpiar búsqueda, «Cancelar» en curso, botones de lote con
  2+ seleccionadas, «Limpiar selección» con 1+, etc.) solo existen cuando la UI los pinta. Antes
  de cada `f` se recalcula la lista; si un estado cambia, la etiqueta desaparece o aparece.
- **Etiquetas:** se asignan a partir de una función pura (D-6, §5.5) con las preferencias de
  mnemónico; son únicas en el contexto activo y ninguna es prefijo de otra en la misma tanda (si
  hacen falta dos teclas, todas las de esa tanda usan dos o se garantiza que la tecla inicial no
  sea ya una etiqueta completa). La etiqueta de un objetivo no cambia al cambiar su estado (p.
  ej. orden ascendente/descendente; texto de lote con contador). `Esc` cancela siempre; una tecla
  que no corresponde a ninguna etiqueta (ni a un prefijo válido) cancela el modo sin ejecutar
  nada. Al ejecutar una acción o abrir un modal, el modo se cierra antes de actuar.
- **Ejecución:** cada objetivo expone la misma acción que su control (onClick/handler de React,
  sin simular un clic DOM cuando se pueda evitar; para checkbox/switch, el mismo `onChange`;
  para formularios, el mismo `onSubmit`). No se mueve el foco al control salvo cuando la acción
  lo requiera (p. ej. enfocar un campo). Los modales abiertos por una acción se comportan como
  hoy.
- **Presentación:** recuadro amarillo (`warning` o color propio, contraste AA) con la etiqueta en
  texto oscuro, junto al control (esquina superior derecha o izquierda del elemento, sin tapar
  su texto ni desplazar el layout); `pointer-events: none`; `aria-hidden="true"` y fuera del
  orden de tabulación. Se renderiza en un portal superpuesto (`position: fixed` calculado con
  `getBoundingClientRect()`), no envuelve ni modifica el DOM de los controles. Si hay scroll o
  cambia el viewport mientras están activas, se recalcula la posición o se cierra el modo, pero
  nunca quedan etiquetas desalineadas. El botón/control que abre/fecha no cambia de estilo salvo
  un estado visible discreto si se quiere indicar el objetivo en edición (opcional).
- **Salida:** `Esc`, etiqueta ejecutada, tecla inválida, apertura/cierre de modal, navegación de
  ruta, cambio de vista o desactivación de la preferencia cierran el modo y limpian overlay y
  estado.

### 5.2 Teclas fijas fuera de `f` (D-2)

| Tecla | Acción | Ámbito / condiciones |
|---|---|---|
| `?` (la que produzca `event.key === "?"`) y `Ctrl/Cmd+/` | Abrir/cerrar el panel «Atajos de teclado» | Todo el sitio; no se mapea con `f`; se mantiene tal cual d-14 |
| `Alt+1` … `Alt+5` | Ir a Nueva generación, Historial, Resultados, Documentos y Ajustes | Todo el sitio; **también durante `checking`** (D-5); la barra superior no se mapea con `f` |
| `/` (en teclado es Shift+7) | Enfocar la búsqueda de la vista | Historial, Resultados, Documentos; también en Trazabilidad (su `/` actual); se mantiene `Alt+/` como alternativa; sin Ctrl/Alt/Meta y fuera de campos editables |
| `j` / `k` | Bajar / subir | (a) Con un combobox elegido con `f`: siguiente/anterior opción, aplicada al momento, sin abrir el desplegable; `Enter` o `Esc` salen del ajuste. (b) En un modal con contenido desplazable y sin ajuste activo: desplaza el contenido ± un paso (D-8). Fuera de esos casos no hace nada |
| `Alt+H` / `Alt+L` | Anterior / siguiente o izquierda / derecha | Pipeline: «Anterior»/«Siguiente» de la navegación entre generaciones (si existen y están habilitados) y, propuesta D-7, entre tarjetas de etapa; Documentos: movimiento lateral por la tabla (D-7); no se mapea con `f` |

- Mientras el modo pistas está activo, las teclas de etiqueta tienen prioridad sobre cualquier
  atajo fijo; `Esc` cancela primero. Con el modo inactivo, `j`/`k` solo actúan en los contextos
  anteriores.
- `j`/`k` nunca actúan si el foco está en un campo editable (el atajo no se dispara; la tecla
  escribe).
- Los matchers de `Alt+…` exigen modificadores exactos (`altKey && !ctrlKey && !metaKey &&
  !shiftKey`), como d-14; `/` y `?` se resuelven por `event.key` para teclado español.

### 5.3 Motor de pistas y arquitectura propuesta (el implementador puede ajustar nombres)

La propuesta es un registro explícito, no raspar el DOM a ciegas:

- `frontend/src/app/shortcuts/hints.ts` (NUEVO): tipos de objetivo (`id`, `kind` botón/checkbox/
  select/campo, `action` mnemónico, `rowIndex?`, `label?`, `disabled?`), asignador puro de
  etiquetas y funciones de prefijo/consumo de teclas. Testeable sin React.
- `frontend/src/app/shortcuts/hintContext.ts` y `useHintTarget.ts` (NUEVOS): contexto y hook con
  el que un componente registra un objetivo (con `ref` al elemento, `action`, `onTrigger`,
  `onAdjust` si es combobox y `disabled`/`available`). Al desmontarse o quedar deshabilitado, se
  desregistra; el `id` es estable por control (p. ej. `row-<id>-delete`).
- `frontend/src/app/shortcuts/HintOverlay.tsx` (NUEVO): portal fijo que pinta los recuadros
  amarillos junto a los rectángulos de los objetivos activos; sin interacción de puntero.
- `ShortcutsProvider.tsx` (modificado): dueño del estado del modo (`idle` / `hints` / `adjust`),
  del buffer de etiqueta y del objetivo en ajuste; escucha `keydown` y resuelve `f`, teclas de
  etiqueta, `Esc`, `j`/`k` de ajuste y scroll, y coordina los atajos de página (`Alt+H/L`) a
  través del contexto. Mantiene las reglas de d-14 y el interruptor.
- `shortcuts.ts`: añade `f` y `/` al catálogo/acciones, amplía `ShortcutGroup` y las filas del
  panel; los atajos contextuales (`j`/`k`, `Alt+H/L`) se listan en el panel y los atiende el
  provider/el hook de la vista.
- Para los controles de `DataTable` (checkbox de cabecera y de fila, orden, paginación) se
  recomienda registrar los objetivos desde la propia tabla usando sus props (`columns.sortKey`,
  `sort`, `selection.headerCheckbox`, `pagination` y el `row` de `actions.render`), no buscar
  botones por texto. Cada tarjeta conserva la lógica de sus acciones de fila y de lote.

Cualquier alternativa de implementación es válida si cumple §5.1-§5.2, pasa los tests y no
cambia el DOM/roles existentes; si el implementador elige otra organización de archivos, la anota
en §13 y la refleja en §6 al actualizar la ficha.

### 5.4 Cobertura por vista (D-3)

**Global / barra superior.** No se mapean con `f`: la ayuda (`?`), los enlaces del topbar
(`Alt+1..5`), el botón de Ajustes (`Alt+5`) ni la búsqueda (se va con `/` o `Alt+/`). El panel de
ayuda no es objetivo de `f`.

**Carga inicial (D-5, D-9).** `AccessCheck` (`AppShell.tsx:19-46`) cambia el spinner mudo por un
mensaje en dos partes: título que diga qué está pasando (p. ej. «Conectando con el servidor…» en
lugar de «Comprobando acceso…») y una línea de apoyo que explique que el servidor puede tardar
unos segundos en arrancar; a los pocos segundos sin respuesta se añade/refuerza el aviso de que
sigue arrancando (sin alarmar). Si llega `connectionError`, se mantiene el `Alert` actual con
«Reintentar». Mientras `status === "checking"`:

- `Alt+1..5` y los botones del topbar navegan de verdad: se actualiza la ruta y el ítem activo
  de la barra superior (quitar el corte de `ShortcutsProvider.tsx:32`); el contenido sigue siendo
  `AccessCheck` hasta que el acceso se resuelve, y entonces se pinta la vista elegida (no una
  ruta por defecto). Si se quiere, el mensaje puede nombrar la vista seleccionada («Preparando
  Historial de generaciones…»); no es obligatorio. No se exige esqueleto de la vista.

**Nueva generación.**

- Tarjeta «Nueva generación» (`DocumentUploadCard`): zona de subir/elegir documento (el `role=
  "button"` que abre el selector) o, con archivo elegido, «Reemplazar archivo»; «Vista previa» y
  «Eliminar archivo» si el archivo está elegido y no `locked`; switch «Agrupación semántica»;
  «Generar casos de prueba» solo si `canSubmit`; «Cancelar» si `showCancel` y no está cancelando.
  Si `locked` (subiendo/iniciando) o el botón está deshabilitado, esas pistas no aparecen.
- Tarjeta «Generaciones recientes»: una pista por cada «Ver detalles» de las visibles (hoy 4;
  si hay menos, solo las existentes); con la tarjeta cargando o en error, ninguna. Propuesta:
  etiquetas `1`, `2`, `3`, `4` (o `1v`… si se prefiere el patrón de fila).
- Modal `LocalFilePreviewDialog`: «Cerrar» (y su contenido no editable). Modal
  `ReuseRequirementsDialog`: «Cancelar» y las decisiones que ofrezca, solo habilitadas.

**Historial de generaciones.**

- `/` enfoca «Buscar por nombre del documento»; `Alt+/` sigue funcionando.
- «Estado»: se elige con `f` + etiqueta; al elegirlo no se abre el menú: entra en ajuste y
  `j`/`k` pasan a la opción siguiente/anterior aplicándola al momento (mismo `onChange` que el
  select); `Enter`/`Esc` salen del ajuste. La X de limpiar búsqueda, si está visible, es objetivo
  de pista («limpiar búsqueda»).
- «Limpiar filtros» con `f` + etiqueta, solo si `hasActiveFilters`.
- Tabla: checkbox de cada fila (seleccionar), checkbox de cabecera («Seleccionar todas» /
  «Deseleccionar todas»), y por fila las acciones disponibles «Ver pipeline», «Descargar»
  (configuración y resultados), «Cancelar generación» (si la fila está en curso y no hay
  multiselección) y «Eliminar» (si no está bloqueada por estar en curso o borrando). Con
  multiselección, «Ver pipeline» y «Cancelar» quedan deshabilitados y no llevan pista.
- Cabecera de la tarjeta: «Limpiar selección» si hay 1+, «Descargar todo (N)» y «Eliminar todo
  (N)» si hay 2+ (y habilitados), «Actualizar» (`RefreshButton`).
- «Filas por página» (combobox de `TablePagination`): con `f` + etiqueta entra en ajuste y
  `j`/`k` cambian el tamaño aplicándolo; botones de página anterior/siguiente (los que pinte la
  tabla) con pista si están habilitados.
- No hay cabeceras ordenables en esta tabla; si en el futuro se añaden, se aplica la regla de
  Resultados.
- Detalle observado con Tab: al activar «Limpiar filtros» con teclado el foco se pierde/reinicia;
  si es simple conservar el foco en la búsqueda o en el primer filtro, hacerlo; si no, se acepta
  (no bloquea).

**Resultados.**

- `/` enfoca la búsqueda; «Estado» y «Clustering» con `f` + etiqueta y ajuste `j`/`k` sin abrir
  el desplegable; «Limpiar filtros» si está habilitado; X de limpiar búsqueda si existe.
- Cabeceras ordenables (Documento, Fecha, Duración, HU, RF, CP): cada una tiene una etiqueta
  estable; `f` + etiqueta ordena por esa columna y **repetir `f` + la misma etiqueta invierte la
  dirección** (ascendente/descendente), sin que la etiqueta cambie con la dirección. La misma
  preferencia de letra se reutiliza en columnas equivalentes de otras tablas.
- Tabla y cabecera: checkbox de fila y de cabecera, acciones de fila («Ver resultados»,
  «Descargar resultados», «Cancelar generación» si está en curso y sin multiselección,
  «Eliminar» si no está bloqueada), botones de lote, «Actualizar», «Filas por página» con
  `j`/`k` y paginación (primera/anterior/siguiente/última) con pista cuando esté habilitada.
- «Ver resultados» abre Trazabilidad: la acción de fila sí es objetivo, pero la vista de
  Trazabilidad no se mapea (fuera de alcance).

**Documentos.**

- `/` enfoca la búsqueda; «Tipo» con `f` + etiqueta y `j`/`k` sin abrir; «Limpiar filtros» si
  está habilitado; X de limpiar búsqueda si existe.
- Tabla y cabecera igual que Historial: checkbox de fila y de cabecera; acciones de fila «Vista
  previa», «Descargar» y «Eliminar» (con sus `disabled` por multiselección o descarga en curso);
  botones de lote; «Filas por página» con `j`/`k` y paginación. No hay orden en esta tabla.
- **Navegación lateral (D-7, propuesta):** `Alt+H` / `Alt+L` mueven el foco entre los controles
  enfocables de la fila actual (checkbox y acciones habilitadas, de izquierda a derecha); si el
  foco está fuera de la tabla, entran por la primera fila (H por el primer control, L por el
  último) o por la fila si ya hay una con foco. No cambia página ni selección. Si el responsable
  prefiere que sea entre columnas/celdas o un desplazamiento horizontal del contenedor, se ajusta
  antes de implementar (se anota en §13).
- **Vista previa (`DocumentPreviewDialog`):** «Cerrar» y «Descargar» (si no está descargando)
  con pista; «Reintentar» si `PreviewBody` muestra el error reintentable; `j`/`k` desplazan el
  contenido del modal. Al abrir, el foco debe quedar en el contenido desplazable o en un lugar
  desde el que `j`/`k` funcionen sin clic (D-8); para PDF en `iframe` se documenta la limitación
  si el visor nativo se queda con las teclas.
- **Modales de borrar/descargar (individual y en lote):** objetivos para las opciones
  seleccionables (checkbox «Todo» y secciones por etapa en `GenerationDownloadDialog`; artefactos
  en `ResultsDownloadDialog`; sin opciones en los de documentos) y para «Cancelar» y el botón de
  confirmar («Eliminar», «Eliminar (N)», «Descargar (N)», «Descargar ZIP», etc.), solo si están
  habilitados. Misma regla para `ConfirmDeleteDocumentDialog`,
  `ConfirmDownloadDocumentsDialog`, `ConfirmDeleteDialog` y `ConfirmDeleteGenerationDialog`.

**Ajustes.**

- Tarjeta «Acceso» (solo en `mode !== "disabled"`): «Clave de acceso» (objetivo que enfoca el
  campo; al escribir, los atajos se comportan como hoy), «Salir» solo si `hasToken` y no
  enviando, «Guardar y probar» solo si hay texto en el campo (el mismo `disabled` actual). En
  `mode === "disabled"` no hay controles que mapear.
- Tarjeta «Preferencias»: «Atajos de la página» es objetivo y activa/desactiva la preferencia.
  Con los atajos apagados el modo `f` no funciona: para volver a activarlos se usa Tab o el
  ratón en esta tarjeta (se documenta en el panel/descripción actual).

**Ver pipeline (`/generations/:executionId`).**

- «Volver al historial de generaciones» (botón de `BackButton`), «Ver resultados» si se muestra
  (generación no activa), «Descargar» y «Cancelar» solo si está habilitado (en curso y sin
  cancelación pendiente).
- Tarjetas de etapa (`StageRail`): cada tarjeta es objetivo de pista y abre su
  `StageDetailDialog`; con el modal abierto, `Alt+H`/`Alt+L` cambian a la etapa anterior/siguiente
  si existe (propuesta D-7; si se prefiere, solo entre generaciones con «Anterior»/«Siguiente»).
- «Anterior»/«Siguiente» de `GenerationNavigation` (entre generaciones del Historial) se activan
  con `Alt+H`/`Alt+L` cuando están habilitados (en los extremos no hacen nada).
- Modal de etapa (`StageDetailDialog`): pistas para las pestañas que existan (Resumen,
  Resultados, Advertencias (N), Error si falló, Modelo si aplica, Parámetros, Configuración),
  para los acordeones que despliegan más información (`Disclosure`, estado cerrado/abierto) y
  para «Cerrar»; `j`/`k` desplazan el contenido de la pestaña actual (D-8). Al cambiar de
  pestaña el scroll vuelve arriba (ya pasa por la `key` del panel).
- Diálogos de descargar y cancelar generación: mismas reglas de modales (checkboxes de secciones
  y botones «Cancelar»/«Descargar ZIP» o «Volver»/«Cancelar generación», solo habilitados).

**Otros modales de las vistas de alcance.** Cualquier diálogo modal de Nueva generación,
Historial, Resultados, Documentos, pipeline y Ajustes sigue la regla general: con el modal
abierto, `f` solo mapea sus controles habilitados (botones, checkboxes, selects, campos); los
textos/avisos no son objetivos; `Esc` cancela primero las pistas/ajuste y después cierra el
modal como hoy. Los modales de Trazabilidad no se tocan.

### 5.5 Etiquetas de las pistas (D-6, propuesta; O-1)

Criterios fijados por el responsable (D-1): cortas, únicas en la pantalla, intuitivas, mismas
ideas reutilizadas entre vistas y estables ante cambios de estado. Propuesta de redacción:

- **Acciones de fila:** `{n}` + letra de la acción, con `n` = número de fila de la página (1..N,
  en el orden pintado y solo filas de datos) y letra mnemónica por acción: `v` ver/abrir
  (Ver pipeline, Ver resultados, Vista previa), `d` descargar, `c` cancelar, `e` eliminar, `s`
  seleccionar (checkbox de la fila). Ejemplos: fila 3 → `3v`, `3d`, `3c`, `3e`, `3s`; fila 10 →
  `10d`. La misma letra significa lo mismo en las tres tablas.
- **Acciones sueltas** (filtros, cabecera de tarjeta, modales, etapas, Ajustes): una o dos teclas
  con mnemónico; preferencias orientativas: `l` limpiar filtros, `a` actualizar, `t` seleccionar
  todas, `s`/varios para seleccionar, `v` ver/abrir, `d` descargar, `c` cancelar, `e` eliminar,
  `x` limpiar selección (cuando coexiste con `l` de limpiar filtros), filtros por su nombre
  (p. ej. `e` Estado, `c` Clustering, `t` Tipo, `p` Filas por página) y los botones de página
  anterior/siguiente con letras fijas (`<`/`>` no; letras tipo `n`/`p` o las que no choquen).
  Si dos mnemónicos chocan en una misma pantalla, se resuelve en la asignación (se prefiere la
  acción principal o la que ya tiene la letra en otra vista y se le da a la otra la siguiente
  libre o una segunda letra); no se cambia la letra de una acción cuando aparece/desaparece un
  control.
- **Encabezados ordenables:** etiqueta fija por columna (p. ej. `o` + inicial de la columna:
  `od` Documento, `of` Fecha, `ou` Duración, `oh` HU, `or` RF, `oc` CP, o letras únicas que no
  choquen y se reutilicen en tablas equivalentes). Al repetir `f` + la misma etiqueta se invierte
  la dirección; la etiqueta nunca cambia por la dirección.
- **Recientes:** una acción por fila; `1`..`4` (o `1v`..) para las visibles.
- **Restricciones de forma:** mismas etiquetas para la misma acción donde se repita; sin
  etiquetas que sean prefijo de otra en la misma tanda; no se asigna `f`; letras en minúscula y
  dígitos para el número de fila; si el número de objetivos obliga a más de 2 teclas, usar el
  patrón de fila y anotarlo; si hay 25/50 filas, las etiquetas de fila de 2 cifras son de 3
  teclas (`25d`), asumido.
- **O-1:** el mapa final de letras sueltas de cada pantalla se propone en §13 al implementar y el
  responsable lo confirma antes de cerrar; no bloquea empezar por el motor, las teclas fijas y
  las acciones de fila.

### 5.6 `j` / `k` en los modales y foco al abrirlos (D-8, propuesta)

- Los contenedores con scroll de los modales de alcance son el panel de pestañas de
  `StageDetailDialog` (`StageDetailDialog.tsx:669-685`, ya `tabIndex={0}` y `overflowY: auto`) y
  el contenido de `DocumentPreviewDialog` (`scroll="paper"`, `:46-60`; para texto el `<pre>` con
  `tabIndex={0}` en `PreviewBody.tsx:85-86`; para PDF el `iframe` del visor nativo).
- Al abrir el modal (o cambiar de pestaña), se lleva el foco al contenedor desplazable (o se
  enfoca el primer elemento útil si no hay scroll) sin cambiar el orden de Tab del resto; así
  `j`/`k` funcionan sin clic. `j` baja y `k` sube un paso (~40-60 px o una línea de texto) con
  `scrollBy`/`scrollTop`; en el bloque/pestaña activa. `PageDown`/`PageUp`/flechas siguen
  funcionando de forma nativa. Si el foco está en un campo editable o en un control que consume
  las letras, `j`/`k` no interceptan. En el PDF embebido, si el visor captura las teclas, se
  documenta y se acepta (el contenedor `DialogContent` sigue desplazándose si el iframe no tiene
  foco; el implementador recomienda la mejor forma en §13).
- El mismo manejador de scroll se puede usar en cualquier modal con contenido largo (p. ej.
  diálogos de descarga con muchas secciones), pero el mínimo obligatorio es la etapa y la vista
  previa.

### 5.7 Estado de carga (D-5, D-9)

- En `AccessCheck` (`AppShell.tsx:19-46`): título/estado «Conectando con el servidor…» (o
  «Comprobando acceso…» mantenido si se prefiere, pero acompañado) y una línea de apoyo que
  explique que si el servidor está arrancando puede tardar unos segundos; pasados ~5 s sin
  respuesta, el texto lo recuerda (temporizador local del componente, sin tocar `AuthProvider`).
  El error con `connectionError` conserva el texto actual y «Reintentar».
- `ShortcutsProvider.tsx:32`: quitar el corte `if (status === "checking") return;` para que la
  navegación (`Alt+1..5`) funcione; el guard de acceso de `AppShell` (`:83-90`) sigue sin montar
  la vista hasta que el estado deja de ser `checking`, pero la ruta y el ítem activo de la barra
  superior sí cambian; al resolverse, se pinta la vista seleccionada. Si la ruta elegida es
  Ajustes, se respeta el guard existente (`needs_token` redirige a Ajustes).
- No se inventa una vista previa ni se simulan datos: es un estado de espera informado, no una
  pantalla de contenido.

### 5.8 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | Modo de pistas con `f`: recuadros amarillos junto a cada control visible y habilitado del contexto (página o modal), etiqueta corta y única que ejecuta la acción, `Esc` cancela, sin pistas en deshabilitados/ocultos, en la ayuda ni en la barra superior, `f` no es etiqueta, modales aislados y recálculo en cada `f`. | Fijada (responsable, chat 2027-01-02) |
| D-2 | Teclas fijas fuera de `f`: `?`/`Ctrl/Cmd+/` ayuda, `Alt+1..5` vistas (también en carga), `/` (Shift+7 en español) búsqueda en Historial/Resultados/Documentos manteniendo `Alt+/`, `j`/`k` en comboboxes (sin abrir) y scroll de modales, `Alt+H`/`Alt+L` anterior/siguiente en pipeline y lateral en Documentos; la ayuda y las cabeceras no se mapean con `f`; Trazabilidad fuera. | Fijada (responsable, chat 2027-01-02) |
| D-3 | Alcance por vista y modales de §5.4: Nueva generación, Historial, Resultados, Documentos, Ajustes, «Ver pipeline» (etapas y su modal) y todos los modales de esas vistas; incluye checkboxes, acciones de fila disponibles, lote, actualizar, orden, filtros y paginación. | Fijada (responsable, chat 2027-01-02) |
| D-4 | El interruptor «Atajos de la página» sigue apagando todos los atajos del sitio (incluido lo nuevo). La convivencia con Vimium pasa a ser manual: excluir el sitio en Vimium o desactivar la extensión; si se apagan los atajos de la página, se reactivan con ratón/Tab en Ajustes. Reemplaza d-14 D-3/D-7 y d-28 D-1/D-2. | Fijada (responsable, chat 2027-01-02) |
| D-5 | Mientras `status === "checking"` se muestra un estado de espera que explica qué pasa y la navegación (`Alt+1..5` y barra superior) sigue viva; al resolver el acceso se abre la vista elegida; el error de conexión mantiene «Reintentar». | Fijada (responsable, chat 2027-01-02) |
| D-6 | Esquema de etiquetas de §5.5: fila = número de fila + letra de acción (`3v`, `3d`, `3c`, `3e`, `3s`); acciones sueltas con mnemónico; orden con etiqueta fija por columna que no cambia con la dirección; únicas, estables y sin prefijos entre sí. El mapa final se anota en §13 (O-1). | Propuesta de redacción (2027-01-02; confirmar al revisar el `.md`) |
| D-7 | `Alt+H`/`Alt+L` en Documentos mueven el foco por los controles enfocables de la fila actual (checkbox y acciones habilitadas), entrando por la primera fila si el foco está fuera; en el pipeline activan «Anterior»/«Siguiente» de generaciones y, con el modal de etapa abierto, cambian de etapa si existe la vecina. | Propuesta de redacción (2027-01-02; confirmar al revisar el `.md`) |
| D-8 | `j`/`k` en modales: el foco entra al contenedor con scroll al abrir/cambiar pestaña; desplaza el contenido con `scrollBy`/`scrollTop` (~40-60 px o una línea); no intercepta en campos editables; `PageDown`/`PageUp`/flechas siguen nativos; en PDF embebido se documenta la limitación. | Propuesta de redacción (2027-01-02; confirmar al revisar el `.md`) |
| D-9 | Copy y mecánica de la espera: «Conectando con el servidor…» + línea de apoyo («El servidor puede tardar unos segundos en arrancar»), aviso reforzado tras ~5 s, y navegación viva durante `checking`; sin esqueleto de vista. | Propuesta de redacción (2027-01-02; confirmar al revisar el `.md`) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/app/shortcuts/shortcuts.ts` | Catálogo/acciones: tecla `f` (modo pistas), `/` de búsqueda (global, sin quitar `Alt+/`), grupos y filas nuevas del panel; matchers exactos; sin tocar `Alt+1..5`, `?`, `Ctrl/Cmd+/`, `/` de Trazabilidad |
| 2 | `frontend/src/app/shortcuts/hints.ts` (NUEVO) | Tipos de objetivos y asignación pura de etiquetas (D-6): únicas, cortas, estables, sin prefijos; helpers de buffer/prefijo |
| 3 | `frontend/src/app/shortcuts/hintContext.ts` (NUEVO) | Contexto del registro de objetivos de pista (alta/baja, disponibilidad, ajuste, overlay) |
| 4 | `frontend/src/app/shortcuts/useHintTarget.ts` (NUEVO) | Hook para registrar un control como objetivo (`ref`, acción, `onTrigger`, `onAdjust`, `disabled`); desregistro al desmontar |
| 5 | `frontend/src/app/shortcuts/HintOverlay.tsx` (NUEVO) | Portal de recuadros amarillos junto a los rectángulos de los objetivos activos; `aria-hidden`, sin captura de puntero |
| 6 | `frontend/src/app/shortcuts/ShortcutsProvider.tsx` | Estado del modo (`idle`/`hints`/`adjust`), resolución de `f`/etiquetas/`Esc`/`j`/`k`/scroll, coordinación de `Alt+H/L` con la vista, quitar el corte de navegación en `checking`, montar overlay |
| 7 | `frontend/src/app/shortcuts/shortcutsContext.ts` | Ampliar el valor del contexto si hace falta para el registro de pistas y el ajuste; mantener `shortcutsEnabled` como única fuente |
| 8 | `frontend/src/app/shortcuts/usePageShortcut.ts` | Reutilizar o ampliar para atajos contextuales (`Alt+H/L`) y que respete el modo pistas; sin cambiar su conducta actual |
| 9 | `frontend/src/app/shortcuts/ShortcutsHelpDialog.tsx` | Filas/grupos nuevos del catálogo (pistas, `/`, `j`/`k`, `Alt+H/L`); sin interruptor ni nota de Vimium |
| 10 | `frontend/src/app/AppShell.tsx` | `AccessCheck`: copy de espera en dos niveles y aviso tras unos segundos; mantener `Reintentar` y el guard de vistas; estado activo según ruta durante `checking` |
| 11 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | Objetivos de pista: subir/elegir o reemplazar archivo, vista previa y eliminar archivo, switch de agrupación, generar (si `canSubmit`), cancelar en curso (si `showCancel`) |
| 12 | `frontend/src/features/generation/components/RecentExecutionsCard.tsx` | Objetivo por «Ver detalles» visible (1..N); nada en carga/error ni para posiciones inexistentes |
| 13 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Objetivos: «Estado» (ajuste `j`/`k`), «Limpiar filtros» (si activo), X de búsqueda; la búsqueda se enfoca con `/`/`Alt+/` |
| 14 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Objetivos de acciones de fila (con sus `disabled`), `BulkActions` (limpiar/descargar/eliminar todo), «Actualizar» |
| 15 | `frontend/src/features/history/components/ExecutionFiltersCard.tsx` | Objetivos: «Estado», «Clustering» (ajuste `j`/`k`), «Limpiar filtros», X de búsqueda |
| 16 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Objetivos de acciones de fila, lote y «Actualizar»; el orden se registra desde `DataTable` con `columns.sortKey`/`sort` |
| 17 | `frontend/src/features/documents/components/DocumentFiltersCard.tsx` | Objetivos: «Tipo» (ajuste `j`/`k`), «Limpiar filtros», X de búsqueda |
| 18 | `frontend/src/features/documents/components/DocumentsTableCard.tsx` | Objetivos de acciones de fila y lote |
| 19 | `frontend/src/features/documents/pages/DocumentsPage.tsx` | Registro/coordinación de `Alt+H/L` de la tabla (D-7) y paso de objetivos a la vista previa si hace falta |
| 20 | `frontend/src/features/documents/components/DocumentPreviewDialog.tsx` | Objetivos «Cerrar» y «Descargar» (si habilitado); foco inicial al contenido desplazable; scroll `j`/`k` (D-8) |
| 21 | `frontend/src/features/documents/components/PreviewBody.tsx` | Objetivo «Reintentar» en el error reintentable; marcar el contenido desplazable (`<pre>`/contenedor) para foco/scroll |
| 22 | `frontend/src/features/documents/components/ConfirmDeleteDocumentDialog.tsx` | Objetivos «Cancelar» y «Eliminar»/«Eliminar (N)» con sus `disabled` |
| 23 | `frontend/src/features/documents/components/ConfirmDownloadDocumentsDialog.tsx` | Objetivos «Cancelar» y «Descargar (N)» con sus `disabled` |
| 24 | `frontend/src/features/documents/components/LocalFilePreviewDialog.tsx` | Objetivo «Cerrar» |
| 25 | `frontend/src/features/generation/pages/ExecutionPage.tsx` | Objetivos «Volver», «Ver resultados» (si se pinta), «Descargar», «Cancelar» (si habilitado); coordinación de `Alt+H/L` (generaciones y etapas) |
| 26 | `frontend/src/features/generation/components/StageRail.tsx` | Cada tarjeta de etapa como objetivo de pista que abre su detalle |
| 27 | `frontend/src/features/generation/components/StageDetailDialog.tsx` | Objetivos para pestañas, acordeones y «Cerrar»; foco/scroll `j`/`k` del panel (D-8) |
| 28 | `frontend/src/features/generation/components/GenerationNavigation.tsx` | Sin cambio funcional si `ExecutionPage` escucha `Alt+H/L`; añadir ref/estado si hace falta para habilitar/deshabilitar |
| 29 | `frontend/src/features/generation/components/GenerationDownloadDialog.tsx` | Objetivos de checkboxes de secciones, «Cancelar» y «Descargar ZIP» con sus `disabled` |
| 30 | `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx` | Objetivos «Volver» y «Cancelar generación» con sus `disabled` |
| 31 | `frontend/src/features/generation/components/ConfirmDeleteGenerationDialog.tsx` | Objetivos «Cancelar» y «Eliminar»/«Eliminar (N)» con sus `disabled` |
| 32 | `frontend/src/features/generation/components/ReuseRequirementsDialog.tsx` | Objetivos de sus botones habilitados («Cancelar» y decisiones) |
| 33 | `frontend/src/features/history/components/ConfirmDeleteDialog.tsx` | Objetivos «Cancelar» y «Eliminar»/«Eliminar (N)» |
| 34 | `frontend/src/features/history/components/ResultsDownloadDialog.tsx` | Objetivos de checkboxes de artefactos, «Cancelar» y «Descargar ZIP» |
| 35 | `frontend/src/features/settings/pages/SettingsPage.tsx` | Objetivos: «Clave de acceso» (enfoca), «Salir» si `hasToken`, «Guardar y probar» si habilitado, switch «Atajos de la página»; nada en `mode === "disabled"` |
| 36 | `frontend/src/shared/components/DataTable.tsx` | Objetivos de checkbox de cabecera y de fila, cabeceras ordenables (`sortKey`, etiqueta fija), acciones con índice de fila, «Filas por página» (ajuste `j`/`k`) y botones de página; sin cambiar DOM/roles |
| 37 | `frontend/src/shared/components/BulkActions.tsx` | Objetivos de «Limpiar selección», «Descargar todo (N)» y «Eliminar todo (N)» con sus `disabled` |
| 38 | `frontend/src/shared/components/RefreshButton.tsx` | Objetivo «Actualizar» |
| 39 | `frontend/src/shared/components/RowActionButton.tsx` | Exponer ref/atributos de objetivo si `DataTable`/las tarjetas no lo pueden envolver sin cambiar el DOM |
| 40 | `frontend/src/app/shortcuts/hints.test.ts` (NUEVO) | Tests puros de asignación de etiquetas: unicidad, fila+letra, prefijos, estabilidad, orden, conjuntos grandes |
| 41 | `frontend/src/app/shortcuts/shortcuts.test.ts` | Catálogo/grupos nuevos; `f`, `/`, `?`, `Alt+…`; positivos/negativos; editar la tabla de «no activa nada» |
| 42 | `frontend/src/app/shortcuts/ShortcutsProvider.test.tsx` | Modo pistas (apertura, etiqueta, `Esc`, modal, deshabilitado, preferencia), `/`, `j`/`k`, `Alt+H/L`, navegación durante `checking`, grupos del panel |
| 43 | `frontend/src/app/AppShell.test.tsx` | Copy nuevo de espera, aviso tras tiempo, error/Reintentar y navegación durante `checking` |
| 44 | `frontend/src/features/generation/components/DocumentUploadCard.test.tsx` | Pistas con/sin archivo, `locked`, `canSubmit`, switch, cancelar; modal |
| 45 | `frontend/src/features/generation/components/RecentExecutionsCard.test.tsx` | Pistas de 1..N visibles; nada en carga/error o si faltan |
| 46 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | `/`, «Estado» con ajuste `j`/`k`, limpiar filtros, X; foco tras limpiar |
| 47 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` | Pistas de acciones de fila con `disabled`, lote y actualizar; página |
| 48 | `frontend/src/features/history/components/ExecutionFiltersCard.test.tsx` | `f` + filtros con `j`/`k`, limpiar, X |
| 49 | `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx` | Orden por `f` + etiqueta y alternancia de dirección, acciones/lote/página |
| 50 | `frontend/src/features/documents/components/DocumentFiltersCard.test.tsx` | `f` + «Tipo» con `j`/`k`, limpiar, X |
| 51 | `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` | Acciones de fila/lote, página; sin orden |
| 52 | `frontend/src/features/documents/pages/DocumentsPage.test.tsx` | `Alt+H/L` lateral y flujo de vista previa/eliminar/descargar |
| 53 | `frontend/src/features/documents/components/DocumentPreviewDialog.test.tsx` | Pistas cerrar/descargar/reintentar; foco y scroll `j`/`k` |
| 54 | `frontend/src/features/generation/pages/ExecutionPage.test.tsx` | Pistas de cabecera, `Alt+H/L` en generaciones/etapas, modales |
| 55 | `frontend/src/features/generation/components/StageDetailDialog.test.tsx` | Pestañas, acordeones, cerrar, scroll `j`/`k` |
| 56 | `frontend/src/features/generation/components/StageRail.test.tsx` | Pistas por tarjeta y selección |
| 57 | `frontend/src/features/settings/pages/SettingsPage.test.tsx` | Pistas de acceso (solo disponibles) y switch |
| 58 | Tests de diálogos de §6 (#22-23, #29-34, #24, #32) | Casos de pistas/disabled en `ConfirmDeleteDocumentDialog`, `ConfirmDownloadDocumentsDialog`, `LocalFilePreviewDialog`, `GenerationDownloadDialog`, `ConfirmCancelGenerationDialog`, `ConfirmDeleteGenerationDialog`, `ReuseRequirementsDialog`, `ConfirmDeleteDialog` y `ResultsDownloadDialog` |
| 59 | `frontend/src/shared/components/DataTable.test.tsx` | Checkbox cabecera/fila, orden con etiqueta estable, paginación con `j`/`k` y botones |
| 60 | `frontend/src/shared/components/BulkActions.test.tsx` y `RefreshButton.test.tsx` | Pistas/available en sus botones (si cambian) |
| 61 | `frontend/docs/issues/issue_d-36_atajos_pistas_teclado.md` | Esta ficha (cabecera 🟡 y §13 al implementar) |

**No se toca**

- `frontend/src/features/traceability/**`, `frontend/src/features/history/pages/TraceabilityPage.tsx`
  y `frontend/src/features/traceability/components/SearchBar.tsx` (fuera de alcance; su `/`
  sigue igual).
- Backend (`backend/**`), contrato, `ai_service/**`, `supabase/**`, dependencias y configuración
  de Vite/Vitest/ESLint.
- Lógica de datos: hooks de carga, servicios, mappers, filtros, orden, paginación, selección y
  diálogos más allá de registrar objetivos de pista; no cambiar labels/aria/tooltips existentes
  ni textos de la UI salvo `AccessCheck` (D-9).
- `frontend/src/shared/preferences/**` (la preferencia `shortcutsEnabled` ya existe; no se añade
  otra) y `frontend/src/app/providers/AuthProvider.tsx` (el estado y el error actuales bastan;
  el temporizador de espera vive en `AppShell`).
- `frontend/src/app/navigation.tsx`, `frontend/src/app/paths.ts`, `frontend/src/app/routes.tsx`.
- Documentos ajenos de `frontend/docs/issues/` salvo las notas de d-28 y d-14 de la PR de docs
  inicial (no en la implementación).

## 7. Pruebas

### 7.1 Automáticas (vitest + CI)

Comandos (desde `frontend/`):

```bash
npm run lint
npm run build
npm run test
npm run test:coverage
npm run perf:check        # sobre el dist/ recién construido
```

En este host Windows `npm run build` puede fallar por el `tsc` preview (`@typescript/native`);
la validación local equivalente es `npx tsc6 -b --force` + `npx vite build`. En CI (Ubuntu) el
`build` es el gate.

Casos que deben quedar cubiertos:

- **`hints.test.ts` (NUEVO):** asignación de etiquetas única y sin prefijos; patrón de fila
  (`3v`, `10d`); acciones sueltas con mnemónico; etiqueta estable al alternar dirección de orden;
  conjuntos de 0, 1, 26 y 50+ objetivos; reasignación cuando aparece/desaparece un objetivo;
  nunca `f` como etiqueta.
- **`shortcuts.test.ts`:** catálogo con grupos y entradas nuevas (`f`, `/` global, filas de
  ayuda/pistas); `f` negado en campo editable, con `repeat`, con `defaultPrevented`; `/` por
  `event.key` y en teclado español; `Alt+/` sigue; `?`, `Ctrl/Cmd+/`, `Alt+1..5` sin cambios;
  actualizar la tabla de «no activa nada» sin dejar letras que ahora sí actúan.
- **`ShortcutsProvider.test.tsx`:** `f` abre pistas solo con la preferencia activa; pinta solo
  objetivos disponibles; etiqueta ejecuta la acción; `Esc` cancela; tecla inválida cancela; con
  modal abierto solo objetivos del modal; con la ayuda abierta `f` no hace nada; `j`/`k` en
  combobox (sin abrir; cambia el valor y en los extremos no pasa nada; `Enter`/`Esc` salen); `j`/
  `k` hacen scroll en un modal con scroll; `Alt+H`/`Alt+L` llaman al manejador de la vista
  solo si está registrado; `Alt+1` navega también con `auth.status = 'checking'` (cambia la
  expectativa actual de `:130-137`); grupos nuevos del panel y sin Vimium/interruptor.
- **`AppShell.test.tsx`:** copy nuevo de `checking` (título + apoyo), aviso reforzado tras
  tiempo (fake timers), error con `Reintentar`, navegación `Alt+2` durante `checking` actualiza
  ruta/ítem activo y, al pasar a `ready`, se ve la vista elegida.
- **Nueva generación:** `DocumentUploadCard` pistas solo con `!locked`: subir/reemplazar,
  vista previa/eliminar si hay archivo, switch, «Generar» solo con `canSubmit`, «Cancelar» si
  `showCancel` y habilitado; `RecentExecutionsCard`: 1..4 visibles (con 4 ejecuciones y
  `maxItems=4`), con menos no aparecen las que faltan, en carga/error ninguna; `LocalFilePreview`
  y `ReuseRequirements` con sus botones habilitados.
- **Historial:** `GenerationsPage` `/` enfoca la búsqueda (y `Alt+/` sigue); «Estado» con
  `f` + etiqueta entra en ajuste y `j`/`k` cambia el filtro sin abrir el menú; «Limpiar filtros»
  solo con filtros activos; `GenerationListCard`: acciones de fila con sus `disabled` reales,
  lote (1 y 2+ seleccionadas, bloqueos), «Actualizar»; foco tras limpiar (si se decide
  conservarlo).
- **Resultados:** filtros igual que Historial; cabeceras ordenables con etiqueta estable: primer
  `f`+etiqueta ordena, repetir invierte la dirección y la etiqueta no cambia; acciones de fila,
  lote, actualizar, paginación.
- **Documentos:** filtros igual; acciones de fila/lote; `Alt+H/L` (D-7) mueve entre controles de
  la fila y no sale de la página; vista previa: `Cerrar`, `Descargar` (deshabilitado si
  descargando), `Reintentar` en error, foco inicial y scroll `j`/`k` (jsdom no implementa
  `scrollBy`: espiar/mockear `scrollTop`/`scrollBy`); modales de borrar/descargar.
- **Ajustes:** «Clave de acceso» enfoca el campo; «Salir» solo con `hasToken`; «Guardar y
  probar» solo con texto y sin enviar; switch de atajos; `mode="disabled"` sin objetivos.
- **Pipeline:** `ExecutionPage`/`StageRail`/`StageDetailDialog`: objetivos de cabecera según
  estado; tarjetas de etapa; `Alt+H/L` (generaciones; etapas si D-7 se confirma); pestañas
  (incluidas Error/Modelo solo cuando aplican), acordeones, «Cerrar»; `j`/`k` en el panel;
  diálogos de descarga (checkboxes) y cancelación.
- **Shared:** `DataTable` (checkbox cabecera/fila, orden, paginación «Filas por página» en ajuste
  y botones de página), `BulkActions`, `RefreshButton`, `RowActionButton` (si cambia).
- **Cobertura:** cubrir ramas nuevas (estado `idle`/`hints`/`adjust`, objetivo deshabilitado,
  modal vs página, prefijo/consumo, `j`/`k` en extremos, scroll sin contenedor, preferencia
  apagada) sin bajar los umbrales globales de `frontend/vitest.config.ts`.
- **Presupuesto:** `perf:check` no debe pasar de 250 kB gzip inicial / 200 kB por chunk
  diferido; el motor y el overlay viven en la carga inicial (provider): mantenerlos pequeños y
  sin imports pesados; si el overlay se puede cargar perezosamente sin parpadeo, medirlo.

### 7.2 Checklist manual (navegador)

1. **Modo pistas básico:** con la preferencia activada, en cada vista pulsar `f`: aparecen
   recuadros amarillos solo en controles habilitados/visibles; `Esc` los quita; una tecla que no
   existe cancela sin ejecutar; `f` no abre ayuda ni pistas en la barra superior; `?` abre el
   panel y con él abierto `f` no hace nada. Comprobar que `f` escrito dentro de la búsqueda o de
   la clave de acceso escribe una `f` normal.
2. **Nueva generación:** sin archivo, «Generar» no tiene pista; con archivo aparecen
   vista previa/reemplazar/eliminar; switch de agrupación; con generación en curso «Cancelar»;
   «Ver detalles» de las 4 recientes (con 2, solo 1 y 2); cargando/error sin pistas; modal de
   vista previa local y reuse dialog.
3. **Historial:** `/` enfoca la búsqueda; «Estado» con `f` + etiqueta y `j`/`k` cambia el filtro
   sin abrir el desplegable; «Limpiar filtros» solo activo; checkbox de fila/cabecera, acciones
   de fila habilitadas (probar una cancelable, una terminada y una selección múltiple),
   «Limpiar selección», «Descargar todo (N)»/«Eliminar todo (N)», «Actualizar», «Filas por
   página» con `j`/`k` y paginación; observar si «Limpiar filtros» pierde el foco.
4. **Resultados:** filtros «Estado»/«Clustering» con `f` + `j`/`k`; ordenar con `f` + etiqueta
   una columna y repetir para invertir (etiqueta igual); acciones de fila, lote, actualizar y
   paginación con primera/última; «Ver resultados» no mapea Trazabilidad.
5. **Documentos:** filtro «Tipo» con `j`/`k`; acciones de fila, lote y paginación; `Alt+H`/`Alt+L`
   se mueven por los controles de la fila; abrir vista previa (TXT, PDF y error si se fuerza),
   `j`/`k` hacen scroll del contenido, `Cerrar`, `Descargar`, `Reintentar`; modal de borrar y
   descargar en lote con opciones y confirmaciones deshabilitadas si aplica.
6. **Ajustes:** en `ready`, `f` mapea campo, «Salir», «Guardar y probar» (solo con texto) y el
   switch; en `needs_token` sin clave guardada no aparece «Salir»; en `disabled` no hay controles
   de acceso; apagar «Atajos de la página» y comprobar que `f`, `/`, `j`/`k`, `?` y `Alt+1..5` no
   responden, y que se pueden reactivar con Tab/ratón en Ajustes.
7. **Pipeline:** «Volver», «Ver resultados» (solo si terminó), «Descargar», «Cancelar» (solo en
   curso); tarjetas de etapa con `f`; `Alt+H`/`Alt+L` en «Anterior»/«Siguiente» (extremos
   deshabilitados) y entre etapas; modal de etapa: pestañas (con Error/Modelo solo si aplican),
   desplegables, «Cerrar», `j`/`k` en el panel; diálogos de descarga (marcar/desmarcar secciones)
   y cancelación.
8. **Carga inicial:** con el backend parado o lento (DevTools → Network → Slow 4G, o Render
   despertando), recargar: se ve el mensaje de espera; pulsar `Alt+2`, `Alt+3`, `Alt+4`: la barra
   superior cambia de ítem activo y la ruta cambia; al levantarse el backend se muestra la vista
   elegida; si falla, aparece el error y «Reintentar» funciona; `?` sigue disponible.
9. **Navegadores y teclado:** Chrome, Edge y Firefox con ventana; teclado español (`/` con
   Shift+7, `?` con su tecla); con Vimium activo, excluir el sitio en Vimium (o desactivarlo) y
   repetir 1-3; comprobar que `Alt+H`/`Alt+L` no abren menús del navegador; consola sin errores.
10. **Presupuesto:** `npm run perf:check` tras el build; anotar cifras en §13.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs con esta ficha (y las notas de reemplazo de d-28/d-14).
2. Crear la rama `issue_d-36` desde `main` y aplicar solo §6 (con sus tests).
3. Actualizar esta ficha en sitio (cabecera a 🟡, §10, §13 con el output real y el mapa de
   etiquetas de O-1) y devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa `frontend/docs/issues/issue_d-36_atajos_pistas_teclado.md` e impleméntalo
según la tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-9 (D-1..D-5
fijadas; D-6..D-9 propuestas a confirmar al revisar el .md). Al terminar actualiza la ficha en
sitio (cabecera a 🟡, checklist §10, §13 con el output real y el mapa final de etiquetas O-1) y
devuélveme el resultado.»

## 8. Decisiones abiertas

- **O-1 · Mapa final de letras de las pistas sueltas.** D-6 fija el esquema (fila = número +
  letra; acciones sueltas con mnemónico; orden con letra fija por columna; únicas, estables y sin
  prefijos) y da preferencias de letras. El implementador propone en §13 el mapa completo de las
  pantallas con más controles (filtros, encabezados ordenables, paginación, botones de lote y
  modales) siguiendo D-6; el responsable lo confirma antes de cerrar. No bloquea empezar por el
  motor, las teclas fijas ni las acciones de fila.
- **D-6..D-9** son propuestas de redacción (2027-01-02; se confirman al revisar el `.md`): el
  resto de D-1..D-5 está fijado. Si el responsable prefiere que `Alt+H/L` en Documentos sea otra
  cosa (columnas/celdas o scroll horizontal del contenedor), se ajusta D-7 antes de implementar.

## 9. Riesgos

- **Vimium/browser con teclas sueltas (D-4):** `f`, `j`, `k`, `/` y `?` chocan con los mapeos por
  defecto de Vimium; con la extensión activa en el sitio las teclas pueden quedar capturadas por
  ella. La salida es manual: excluir el dominio en Vimium o desactivar la extensión; el
  interruptor «Atajos de la página» apaga el lado de la app. Probar con y sin Vimium y con teclado
  español. `?` puede abrir la ayuda de Vimium; `Ctrl/Cmd+/` sigue como alternativa.
- **`Alt+H`/`Alt+L` y menús del navegador:** `Alt+←/→` son atrás/adelante y no se usan; `Alt+H`
  puede abrir el menú de Ayuda en Firefox (Windows). Probar Chrome/Edge/Firefox con ventana; si
  un navegador la captura, documentarlo y proponer alternativa en §13 (no cambiarla en silencio).
- **Cantidad de pistas en páginas de 25/50 filas:** hasta ~250 objetivos (5 por fila) y etiquetas
  de 3 teclas (`10d`…); comprobar legibilidad y rendimiento del overlay en la página más grande;
  si molesta, proponer en §13 limitar a filas visibles en el viewport (decisión del responsable),
  no recortar en silencio.
- **Foco/scroll en jsdom:** no hay layout ni `scrollBy` real; los tests deben mockear
  `getBoundingClientRect`, `scrollTop`/`scrollBy`; la posición del overlay y el scroll de PDF solo
  se validan a mano.
- **MUI Select / TablePagination:** no abrir el desplegable al elegir el filtro; usar el valor y
  el `onChange` reales para que el filtro y la tabla respondan igual; no romper la apertura por
  clic ni la navegación con Tab. `TablePagination` pinta sus controles por dentro: registrar los
  objetivos desde `DataTable` o desde sus handlers, sin depender de textos visibles.
- **Interferencia con foco/teclado:** el overlay no debe robar foco ni cambiar el orden de Tab;
  tras cerrar un modal, MUI devuelve el foco a su manera y no debe romperse; `j`/`k` no deben
  interceptar teclas en campos editables.
- **Navegación durante `checking`:** al quitar el corte de `ShortcutsProvider.tsx:32`, la ruta
  cambia aunque `AccessCheck` siga en pantalla; al resolver el acceso debe verse la vista
  elegida (no la por defecto). Cubrirlo con test de `AppShell`/provider y con el caso de error/
  Reintentar.
- **Tests que cambian por diseño:** `ShortcutsProvider.test.tsx:130-137` espera que no se navegue
  en `checking`; el catálogo tiene negativos con letras sueltas; el panel niega texto de Vimium
  (`:58-74`) y debe seguir sin él; `AppShell.test.tsx:65` fija el literal «Comprobando acceso…».
  Actualizarlos en el mismo commit que la conducta, no silenciar fallos.
- **Presupuesto:** el provider es carga inicial; el motor de pistas y el overlay no deben pasar
  de 250 kB gzip inicial / 200 kB por chunk diferido (`perf:check`); sin dependencias nuevas.
- **Alcance:** el motor puede tocar muchos componentes; mantener el cambio acotado a §§5-6, sin
  rediseñar tablas ni cambiar lógica de filtros/orden/paginación. Si un control no está en §5.4,
  no se mapea sin consultar.

## 10. Criterios de cierre

- [ ] Modo pistas (D-1/D-6): `f` pinta recuadros amarillos solo en controles disponibles del
      contexto (página o modal), etiquetas únicas/estables, `Esc` cancela, tecla inválida cancela,
      `f` no es etiqueta, modal aislado, ayuda/barra superior sin pistas, recálculo por apertura.
- [ ] Teclas fijas (D-2): `/` enfoca búsqueda en Historial/Resultados/Documentos (Shift+7 incluido)
      y `Alt+/` sigue; `j`/`k` cambian comboboxes sin abrir y hacen scroll en modales; `Alt+H/L`
      activan «Anterior»/«Siguiente» del pipeline y la lateral de Documentos (D-7); `?`,
      `Ctrl/Cmd+/` y `Alt+1..5` intactos.
- [ ] Cobertura §5.4: todos los controles listados son objetivo cuando están disponibles y
      ninguno cuando están deshabilitados/ocultos/ausentes; todos los modales de alcance mapean
      sus controles habilitados; Trazabilidad sin tocar.
- [ ] Carga inicial (D-5/D-9): copy de espera claro + aviso tras unos segundos; `Alt+1..5` y la
      barra superior navegan durante `checking` y se abre la vista elegida al resolver; error con
      «Reintentar» se conserva.
- [ ] Ajustes: «Acceso» mapea solo lo presente/habilitado (campo, «Salir» si `hasToken`,
      «Guardar y probar» con texto); «Preferencias» mapea el switch; `mode="disabled"` sin
      controles de acceso; apagar la preferencia desactiva todo lo nuevo.
- [ ] Panel `?` lista las teclas/filas nuevas sin nota de Vimium ni interruptor; tests actualizados.
- [ ] Tests nuevos/actualizados de §7.1; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [ ] Solo archivos de §6 (más tests) y este `.md`; sin tocar backend, contrato, dependencias ni
      Trazabilidad; sin cambiar DOM/roles/textos existentes fuera de lo indicado.
- [ ] Ficha actualizada en sitio por quien implementa (cabecera a 🟡, checklist, §13 con output
      real y mapa final de etiquetas O-1); el responsable revisa y adapta D-6..D-9/O-1 y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `35579be` (2027-01-02) |
|---|---|
| Catálogo, matchers y reglas | `frontend/src/app/shortcuts/shortcuts.ts:8,16-33,35-65,68-103,109-114,117-119,125-129,132-138` |
| Provider, hook, contexto y ayuda | `frontend/src/app/shortcuts/ShortcutsProvider.tsx:14-47,28,32,57` · `usePageShortcut.ts:10-27` · `shortcutsContext.ts:3-10` · `ShortcutsHelpDialog.tsx:13,77-116` |
| Preferencia e interruptor | `frontend/src/shared/preferences/preferences.ts:6-13` · `frontend/src/features/settings/pages/SettingsPage.tsx:145-151` · `frontend/src/shared/preferences/PreferenceSwitch.tsx:18-35` |
| Carga y navegación | `frontend/src/app/AppShell.tsx:19-46,38,68-79,83-90,92-115` · `frontend/src/app/providers/AuthProvider.tsx:15,29-51,69-74` |
| Nueva generación | `frontend/src/features/generation/pages/GenerationPage.tsx:14,76-95,98-104` · `DocumentUploadCard.tsx:134-140,173-186,290-331,379-387,390-413` · `RecentExecutionsCard.tsx:38,42-120` |
| Historial | `frontend/src/features/generation/pages/GenerationsPage.tsx:203-250,266-271` · `GenerationListCard.tsx:146-206,237-251,330-382,437-476` |
| Resultados | `frontend/src/features/history/components/ExecutionFiltersCard.tsx:34-105` · `ExecutionHistoryTableCard.tsx:120-189,285-331,365-376,424-460` |
| Documentos | `frontend/src/features/documents/components/DocumentFiltersCard.tsx:34-93` · `DocumentsTableCard.tsx:185-238,265,307-338` · `DocumentPreviewDialog.tsx:46-60,84-102` · `PreviewBody.tsx:36-52` |
| Compartidos | `frontend/src/shared/components/DataTable.tsx:228,264-279,287-301` · `BulkActions.tsx:72-127` · `RefreshButton.tsx:16-34` · `RowActionButton.tsx:22-42` |
| Ajustes | `frontend/src/features/settings/pages/SettingsPage.tsx:93-152` |
| Pipeline y etapa | `frontend/src/features/generation/pages/ExecutionPage.tsx:134-183,297,369-384,483-503` · `StageRail.tsx:73-75,245` · `GenerationNavigation.tsx:27-44` · `StageDetailDialog.tsx:619-631,643-689,704` · `stageDetail.ts:354-364` |
| Diálogos | `ConfirmDeleteGenerationDialog.tsx:96-109` · `GenerationDownloadDialog.tsx:55-178` · `ConfirmCancelGenerationDialog.tsx:92-104` · `ConfirmDeleteDialog.tsx:97-110` · `ResultsDownloadDialog.tsx:121-133` · `ConfirmDeleteDocumentDialog.tsx:133-146` · `ConfirmDownloadDocumentsDialog.tsx:89-101` · `LocalFilePreviewDialog.tsx:72-76` · `ReuseRequirementsDialog.tsx:78-96` |
| Tests actuales | `frontend/src/app/shortcuts/shortcuts.test.ts:17-66` · `ShortcutsProvider.test.tsx:58-74,130-137` · `frontend/src/app/AppShell.test.tsx:61-81` |
| GitHub | #185 (OPEN) · PR #199 (CLOSED sin mergear, 2027-01-02) · d-28 reemplazada · d-14 D-3/D-7 reemplazadas |

## 12. Pendientes para la serie (d-37+; NO en este issue)

- La presentación de Resultados (mapa/lectura, d-35) y su accesibilidad de teclado del grafo de
  Trazabilidad: fuera de alcance; se decide con d-35.
- `Alt+H/L` en Documentos (D-7) y el copy exacto de la espera (D-9) quedan a confirmación al
  revisar el `.md`; si el responsable pide cambios, se ajustan aquí antes de implementar.
- No se incluye detección de extensiones ni atajos configurables por el usuario; el interruptor
  de la página es la única preferencia.
- Otros atajos no pedidos (scroll de la página con `j`/`k` fuera de modales, `g`+letra, etc.) no
  se añaden; si se quieren, en un issue posterior.
- El siguiente número libre tras d-36 es d-37 (d-35 sigue reservado en su rama).

## 13. Estado de implementación

**Estado:** 🔲 redactado (2027-01-02); pendiente de implementar.

### 13.1 Contraste de §2 con el árbol vivo

Pendiente al implementar.

### 13.2 Evidencia de pruebas

Pendiente al implementar.

### 13.3 Checklist manual

Pendiente al implementar.

### 13.4 Mapa de etiquetas (O-1) y cierre

Pendiente al implementar: el implementador anota aquí el mapa final de etiquetas (O-1) para
confirmación del responsable y, al cerrar, pasa la cabecera a ✅.
