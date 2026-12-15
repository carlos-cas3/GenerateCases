# Issue d-10 — Trazabilidad radial de resultados: vista real en `/results/:id`

> **Estado:** 🔲 redactado (2026-12-14; programación por decidir)
> **Rama:** escrito sobre `issue_d-01` (HEAD `d8fa1d0`, con d-06…d-09 implementados), junto a
> la serie d-01…d-09; implementar en esta misma rama. La rama no se asume: confirmar con
> `git branch -r --contains <commit>`.
> **Numeración:** d-10 es el siguiente libre tras d-09. Comprobado el 2026-12-14 en todas las
> ramas remotas: no existe d-10…d-19. NO consume d-02 (reservado por `issue-innecestext`).
> **Prioridad:** alta · **Depende de:** d-08 (🟡 implementado: ficha en blanco y `BackButton`
> compartido), d-09 (🟡 implementado: vocabulario «generación») y **F12-01** del backend
> (`backend/docs/prompts_fases/Fase 12/issue_f12-01_api_lectura_resultados.md`, 🔲 redactado en
> la rama `inicio_fase12`): sin los 6 GET de lectura no hay datos reales. Implementar cuando
> F12-01 esté integrado y desplegado. · **Tipo:** presentación + vista nueva (consume API de
> lectura; sin cambios de backend)
> **Nota de uso:** este issue es también la guía de la recolección hecha al redactarlo. §2 y
> las refs se verificaron sobre `issue_d-01` HEAD `d8fa1d0` el 2026-12-14. El prototipo de
> referencia está copiado en `docs/prototipos/trazabilidad-radial/` (misma rama): es
> **referencia visual y de comportamiento, no fuente de verdad ni código a copiar tal cual**.
> Si el árbol vivo difiere de las citas, anotarlo en §13 y consultarlo. Sin sistema de fases
> en el frontend: el estado vive en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

La ficha `/results/:id` quedó en blanco tras d-08 (solo `BackButton` + H1 «Trazabilidad de los
resultados»). d-10 le da contenido con un **explorador radial de trazabilidad** modelado sobre
el prototipo `docs/prototipos/trazabilidad-radial/`: el artefacto enfocado al centro, sus
relaciones directas en órbita, el recorrido de origen en órbitas exteriores, minimapa,
buscador, drawer por artefacto y diagnóstico de huecos. La vista se alimenta **solo con datos
reales** de la API de lectura (F12-01): sin mocks, sin escenarios y sin latencias simuladas.
El modelo real es **Documento → Clúster → RF → {CP, HU}** (no la cadena del prototipo; ver
§5.2), los clústeres se llaman «Cluster N» tal cual los persiste P4 y los huecos siguen las
reglas de §5.7 (D-F12-2). El CSS del prototipo es propio y se porta **scopeado** bajo una
clase wrapper (no se reescribe en MUI); el navbar replicado, el chrome de escenarios y los
datos mock del prototipo se descartan. Como el prototipo es solo referencia de diseño, el
agente del implementador debe **verificar en navegador** los defectos visuales conocidos
(marcadores/iconos del nodo central) y la calidad visual (sin aire «IA slop»), según §7 y §10.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `issue_d-01` (HEAD `d8fa1d0`) el 2026-12-14.

### 2.1 Estado actual de la ficha

- `TraceabilityPage.tsx:35-44` renderiza `Container maxWidth="xl"` + fila de cabecera
  (`BackButton` con `label="Volver a resultados"` + H1 con `TRACEABILITY_LABEL`); a partir de
  ahí solo estados: carga (`Skeleton`, :46-51), error con «Reintentar» (:53-66), «Generación
  no encontrada» (:68-81). Cuerpo vacío a propósito (d-08, §5.2).
- `TRACEABILITY_LABEL = 'Trazabilidad de los resultados'` en `history/constants.ts:8`.
- La página la monta `ExecutionDetailRoute.tsx:1-18` (`/results/:id`, `ROUTES.resultDetail` en
  `paths.ts:8`, ruta lazily cargada en `routes.tsx:39-42`); `useExecutionProgress`
  (`features/generation/hooks/useExecutionProgress.ts:21-61`) ya entrega `generation`
  (`Generation` en `features/generation/types.ts:70-82`: `status`, `documentName`,
  `documentId`, `semanticGrouping`, `stages`, `summary`, fechas) y gestiona 404/400.
- `AppLayout.tsx:231`: `<Box component="main" sx={{ flex: 1, minWidth: 0 }}>` — hoy sin
  `position`; para una vista de lienzo a pantalla completa hay que anclarla (ver §5.1).
- `package.json` no tiene `cytoscape` ni `@types/cytoscape` (:12-30).
- Ya existen en el host: `BackButton` (`shared/components/BackButton.tsx:1-20`), tokens del
  tema (`app/providers/theme.ts:12-23`: primary #3459B8, fondo #F8FAFC, texto #172033/#64748B,
  divisor #E2E8F0, Inter, `shape.borderRadius: 12`), `request()` en `shared/api/http.ts`
  (único lugar donde puede vivir un `fetch`) y `features/generation` como dependencia de
  `history` (precedente de import entre features).

### 2.2 El contrato real que alimenta la vista (F12-01)

`backend/docs/openapi.yaml:497-676` define los 6 GET y sus esquemas; los consume F12-01 (aún
no implementado; el frontend no debe simularlos):

| GET `/api/v1/generations/{id}/…` | Devuelve | YAML |
|---|---|---|
| `user-stories` | HU con `code`, `original_text`, `role`, `action`, `goal`, `validation_status`, `classification`, `classification_rationale`, `clarification_items`, `position`, `requirement_ids`; orden por `position` (nulos al final) | :497 |
| `requirements` | RF con `code`, `description`, `source_text`, `user_story_ids` | :524 |
| `clusters` | `items[]` (`name` = «Cluster N», `description`, `cluster_label`, `requirements[]` con `requirement_id`, `code`, `description`, `similarity_to_centroid`) + `unassigned_requirement_ids`; sin paginar | :548 |
| `test-cases` | resumen de CP: `code`, `title`, `objective`, `expected_result`, `steps_count`, `requirement_ids`, `created_at`; paginado (`limit` ≤100) | :573 |
| `test-cases/{test_case_id}` | CP completo: `preconditions`, `test_data`, `steps[]`, `requirements[]` (`requirement_code`, `relation_status`, `validation_method`, `validation_notes`) | :603 |
| `traceability` | una fila por RF: `requirement {id, code, description}`, `user_stories [{id, code}]`, `test_cases [{id, code, title, relation_status, validation_method, validation_notes}]`, `covered` | :639 |

Convenciones del contrato que afectan a la vista: resultados parciales (una generación `failed`
o `cancelled` puede traer filas; `cancelled`/`failed`/`completed` son las finales), `limit`
máximo 100 y paginación `total` (`openapi.yaml:825-834`), `relation_status` ∈ `pending`,
`validated`, `rejected` (hoy todo sale `pending`; el PATCH de validación está como propuesto en
`:679-683` y no existe). La definición operativa de trazabilidad/huecos acordada para la fase
12 está en `backend/docs/prompts_fases/Fase 12/fase12.md` §4 (D-F12-2, rama `inicio_fase12`) y
se reproduce íntegra en §5.7 de este issue para que sea autónomo.

### 2.3 El prototipo de referencia (`docs/prototipos/trazabilidad-radial/`)

- Stack: Vite 5 + React 18 + TS + Cytoscape.js directo (sin wrapper) + CSS propio (1.653
  líneas); datos simulados en `src/data/mockData.ts` (3 escenarios, 64 relaciones); sin
  backend. Módulos de runtime: `types.ts` (161), `data/repository.ts` (418), `layout/radial.ts`
  (298), `components/GraphView.tsx` (659), `Minimap.tsx` (139), `SearchBar.tsx` (152),
  `Drawer.tsx` (344), `IssuesPanel.tsx` (91), `App.tsx` (159). Capturas en `capturas/`.
- Qué es **solo del prototipo y no se porta**: `src/components/HostNav.tsx` (144: navbar
  replicado; el host ya tiene el suyo), `src/data/mockData.ts` (escenarios base/base
  completa/grande y selector de escenarios de `App.tsx`), `main.tsx`/`index.html`/configs de
  Vite y lockfile, las latencias simuladas (`repository.ts:115,124,159`).
- **El modelo del prototipo no es el real**: asume una cadena estricta con un solo tipo hijo
  por nodo (`CHILD_TYPE`, `repository.ts:25`; `levelOf`, `:353-355`; `summaryFor`, `:301-315`;
  `computeGaps`, `:363-417`) Documento→Clúster→CP→RF→HU. En lo persistido el clúster agrupa
  RF (no CP) y el RF tiene dos familias de hijos: CP que lo verifican y HU de las que deriva
  (ver §5.2).
- CSS global: `src/styles.css:1-30` estiliza `:root`, `*`, `html/body/#root`, `body`; los
  keyframes `spin`, `pop-in`, `drawer-in`, `shimmer` están en `:1186-1220`; hay `@media` en
  `:1225-1653`. Un import directo contaminaría todo el tema del host (ver §5.9).
- Defectos visuales conocidos que el prototipo arrastra y hay que corregir: los marcadores
  superpuestos («i» e «Inicio») en el nodo central no quedan bien alineados/escalados con el
  zoom (ver capturas `captura-marcadores*.png` y `captura-cambios-centro.png`); se verifican y
  corrigen en la vista real (§7, §10).

## 3. Objetivos medibles

1. Abrir `/results/<uuid>` de una generación final con artefactos muestra el explorador con el
   documento al centro y sus clústeres en la primera órbita (o sus HU si no hay clústeres), sin
   scroll vertical de página (el lienzo ocupa el resto del viewport).
2. Las peticiones al abrir son un número fijo: 4 listas paginadas (`user-stories`,
   `requirements`, `clusters`, `test-cases`; con `limit=100` y páginas sucesivas hasta agotar
   `pagination.total`) y ninguna por nodo; `test-cases/{id}` solo al abrir el drawer de un CP;
   la caché de detalle vive en memoria de la página.
3. Navegación: clic en nodo lo enfoca (centro), su órbita interior muestra los vecinos del
   nivel siguiente según §5.2 y las órbitas exteriores conservan el recorrido; «Inicio» vuelve
   al documento; `Esc` cierra el drawer; «i» de cada caja abre su drawer; si el drawer está
   abierto, sigue al nuevo foco.
4. Búsqueda global por código/identificador, nombre/descripción en los 5 tipos, con ruta de
   trazabilidad y apertura directa del artefacto; atajo `/` para enfocar el buscador.
5. Diagnóstico de huecos según §5.7: chip con el conteo en la cabecera de la tarjeta (verde
   «Trazabilidad completa» si es 0), panel agrupado por motivo con salto al artefacto y nodos
   con hueco con borde rojo discontinuo. Sin doble conteo por artefacto.
6. Agrupación visual: cuando un nodo tiene más de 12 vecinos del mismo tipo, se dibuja un grupo
   «N <plural> · expandir» que se expande con un clic sin alterar las relaciones reales.
7. Sin mocks en `src/`: un grep de `mockData`, `Escenarios`/`escenario`, `setTimeout` de carga
   simulada y constantes de escenarios no devuelve nada en la feature nueva (las pruebas con
   fixtures van en `__fixtures__` solo si hicieran falta para dev; la vista se valida contra
   el backend local real).
8. `npm run build` y `npm run lint` verdes; el chunk de `/results/:id` incluye Cytoscape y no
   aparece en el chunk inicial (ruta ya lazy); peso anotado en §13.
9. Estados: carga (skeleton), error de API (Alert + «Reintentar»), 404/400 de la generación
   (lo actual), generación `queued`/`running` (aviso «Aún no hay resultados…»), generación
   final sin artefactos (estado vacío). Ningún caso muestra una pantalla en blanco o un grafo
   vacío sin explicación.

## 4. Alcance

**Dentro**

- Feature nueva `frontend/src/features/traceability/` (tipos, servicio/adaptador de la API de
  lectura, layout radial, grafo, minimapa, buscador, drawer, panel de huecos, CSS scopeado,
  barrel).
- Integración en `TraceabilityPage` (shell de d-08 + explorador) y una línea en `AppLayout`
  para el anclaje a pantalla completa.
- Dependencias `cytoscape` y `@types/cytoscape`.
- Verificación visual en navegador (checklist §7) y corrección de los defectos visuales del
  prototipo.

**Fuera**

- Backend, `docs/openapi.yaml`, `schema.sql` (todo eso es F12-01).
- Mocks, escenarios, fixtures de producción, latencia simulada o cualquier endpoint simulado.
- Validación de relaciones (`relation_status` solo se muestra); renombrado de clústeres
  (D-F12-3: «Cluster N» tal cual); métricas P7; endpoints de `metrics`/`findings`.
- Retirar `ExecutionDetailHeader`, `ExecutionFailureCard` y `TraceabilityResults` (quedan sin
  uso tras este issue; su retiro va como pendiente de la serie, ver §12).
- Cambios de rutas/URLs o de navegación (`/results/:id` se conserva).

## 5. Diseño

### 5.1 Montaje y ruta

- Se conserva `/results/:id` (`ROUTES.resultDetail`) y `TraceabilityPage` como dueña de la
  ficha: `BackButton` + H1 `TRACEABILITY_LABEL` (fila actual `:36-44`) y los estados
  existentes (carga/error/404). Con `generation` presente:
  - `queued`/`running` → `<Alert severity="info" variant="outlined">Aún no hay resultados. El
    seguimiento en vivo está en la vista de Generación.</Alert>` (no se pinta el explorador).
  - `completed`/`failed`/`cancelled` → `<TraceabilityExplorer generationId={generation.id} />`
    (se importa del barrel `@/features/traceability`).
- La página pasa de `Container maxWidth="xl"` a un Box raíz anclado para que el lienzo llene el
  alto: `position: "absolute", inset: 0, display: "flex", flexDirection: "column"` y padding
  propio (`p: { xs: 2, md: 3 }`); la cabecera (fila `BackButton`+H1) queda arriba y el
  explorador ocupa `flex: 1, minHeight: 0`. Requiere añadir `position: "relative"` al `<Box
  component="main">` de `AppLayout.tsx:231` (una línea, inocua para las demás páginas). No usar
  `calc(100dvh - <const>)` ni `height: 100%` (el topbar real no mide la constante
  `TOPBAR_HEIGHT = 56` de `AppLayout.tsx:36`).
- Estructura interna de la feature (propuesta de organización, no obligatoria si se respeta la
  separación): `types.ts`, `services/traceabilityDto.ts`, `services/traceabilityService.ts`
  (llamadas `request()` de `@/shared/api`), `services/traceabilityMapper.ts` (DTO → `Dataset`),
  `layout/radial.ts`, `components/GraphView.tsx`, `Minimap.tsx`, `SearchBar.tsx`,
  `ArtifactDrawer.tsx`, `IssuesPanel.tsx`, `TraceabilityExplorer.tsx`, `styles/traceability.css`,
  `index.ts` (barrel que expone `TraceabilityExplorer` y sus props).

### 5.2 Modelo de artefactos y relaciones reales (sustituye al del prototipo)

- Cinco tipos y paleta del prototipo (color intenso para nodos/anillos, `strong` para texto
  sobre claro; ver `docs/prototipos/trazabilidad-radial/src/types.ts:17-97`):
  `document` (Documento), `cluster` (Clúster semántico), `requirement` (Requisito funcional),
  `testcase` (Caso de prueba), `story` (Historia de usuario).
- Aristas reales que se dibujan (las 3 primeras salen de la API; la del documento la crea el
  adaptador porque no está almacenada):
  - Documento → Clúster (pertenencia por generación). **Fallback**: si la generación no tiene
    clústeres (clustering desactivado o P4 sin grupos), Documento → HU.
  - Clúster → RF (`cluster_requirements`; un RF puede estar en un clúster).
  - RF → CP (`requirement_test_cases`; se guarda el `relation_status` de cada vínculo para el
    drawer; **no** se pinta color por estado).
  - RF → HU (`user_story_requirements`; la HU es el origen del RF).
- **Dirección para el layout** (equivale al antiguo `CHILD_TYPE` de un solo tipo →
  `CHILD_TYPES` como lista; adaptar `summaryFor`, `levelOf` y `computeGaps`):
  | Tipo | Hijos (órbita interior al enfocarlo) | Texto de la caja | Conteo en la caja |
  |---|---|---|---|
  | documento | clústeres; si no hay, HU | nombre corto del documento («Documento» si no cabe) | «N clústeres» / «N HU» |
  | clúster | RF | `name` tal cual («Cluster N») | «N RF» |
  | RF | CP y HU | `code` (p. ej. `RF-004`) | «N CP · N HU» (omitir lo que sea 0) |
  | CP | — (hoja) | `code` (`CP-001`) | sin conteo |
  | HU | — (hoja) | `code` (`HU-003`) | sin conteo |
  Niveles: documento 0, clúster 1, RF 2, CP 3, HU 3. Si un nodo hoja se enfoca (por búsqueda,
  panel de huecos o clic en la órbita de un RF), la órbita interior queda vacía, el recorrido
  exterior conserva los ancestros y el drawer lista sus vecinos clicables.
- Identificadores: los códigos vienen de la API (`HU-xxx`, `RF-xxx`, `CP-xxx`); el clúster no
  tiene código: su etiqueta visible es `name` («Cluster N», D-F12-3) y el `id` UUID se usa solo
  internamente. Si una HU trae `code = null`, la caja muestra el `position` o un texto neutro
  («HU s/c»); nunca inventar códigos.
- Ruta de trazabilidad (`getPath`): camino canónico desde el documento hasta el foco. Para un
  CP/HU: Documento → (Clúster) → RF → foco. Si un RF perteneciera a más de un clúster, elegir
  uno determinista (menor `cluster_label`). Si el grafo no tiene clusters, Documento → HU → RF.

### 5.3 Carga y adaptador de datos

- `traceabilityService` usa `request()` de `@/shared/api` (único cliente HTTP) con
  `API_PREFIX`: rutas `/generations/{id}/user-stories`, `/requirements`, `/clusters`,
  `/test-cases` (helper paginado: `limit=100&offset=n` en bucle hasta cubrir `total`; tope de
  seguridad 20 páginas y error visible si se supera) y `/test-cases/{testCaseId}`.
- `traceabilityMapper` arma un `Dataset` equivalente al del prototipo (`artifacts`, `relations`,
  `rootId`), pero con datos reales:
  - documento: nodo raíz con `generation.documentName` y metadatos de `generation` (estado,
    fechas, `summary`).
  - HU de `user-stories` (description = `original_text`; campos extra para el drawer:
    role/action/goal, classification, clarification_items, validation_status).
  - RF de `requirements` (description; `source_text`).
  - Clústeres de `clusters` + `unassigned_requirement_ids` (se marca el RF sin clúster para
    R4; no crea nodo clúster extra).
  - CP de `test-cases` (title, objective, `steps_count`); la relación RF–CP y su estado salen
    de `traceability` (mapa `(requirement_id, test_case_id) → relation_status` y `covered` por
    RF). Si un CP aparece en `test-cases` sin fila en `traceability`, se enlaza por
    `requirement_ids`.
  - Detalle de CP (`preconditions`, `test_data`, `steps`, `requirements`) se pide con
    `test-cases/{id}` al abrir su drawer y se cachea en memoria por `id`.
- Una sola carga al abrir la vista (sin latencia simulada ni carga progresiva por foco como el
  prototipo); las interacciones posteriores no consultan la red salvo el detalle de CP.
- Errores: `ApiError` del cliente; si falla la carga de listas, Alert + «Reintentar»; si la
  generación no existe lo resuelve `useExecutionProgress` (estado actual de la página).
- Estado vacío: si las 4 listas vienen vacías (generación final sin artefactos), mensaje
  «La generación no tiene resultados para mostrar.»; no se dibuja el grafo.

### 5.4 Motor radial (portado del prototipo, adaptado)

- Se porta `layout/radial.ts` y `GraphView.tsx` con las posiciones radiales, el foco en el
  centro, las órbitas SVG sincronizadas al pan/zoom, el encuadre limitado al foco + primera
  órbita (`ringIndex <= 1`), el cambio de foco sin animación de posiciones (aplica layout y
  cubre con un fundido breve, `.graph-fade`), zoom con rueda ~1.24× siguiendo al cursor,
  arrastre del fondo, minimapa interactivo (clic/arrastre) con botones `+`, `−` y
  reencuadre, sin aristas ni flechas y sin breadcrumb (la ruta está en el drawer y en las
  órbitas exteriores).
- Cada órbita tiene color, grosor y patrón por nivel/tipo; sin leyenda ni etiquetas de nivel.
- Agrupación >12 vecinos del mismo tipo: nodo grupo «N <plural> · expandir» en la misma órbita;
  al expandir se sustituye por los nodos reales. Un grupo no altera las relaciones.
- Tooltip al pasar el cursor: código/ID, tipo y nombre, renderizado `position: absolute` dentro
  del lienzo (nunca `fixed`), clampeado contra `clientWidth/Height` con volteo si no cabe, y
  oculto durante pan/zoom.

### 5.5 Marcadores superpuestos («i» e «Inicio») — corregir el defecto del prototipo

El prototipo posiciona los botones HTML sobre las cajas con `renderedPosition()` y los
recalcula en `viewport`, tras cada layout y en el `ResizeObserver`; aun así, en el nodo
central se ven desalineados/desproporcionados (ver `capturas/captura-marcadores.png`,
`captura-marcadores-zoom.png`, `captura-cambios-centro.png`). En la vista real:

- «i» por caja arriba a la derecha, tangente a la esquina de la caja, **escalado con
  `cy.zoom()`** y con clamp de tamaño (ni gigante al acercar ni invisible al alejar); nunca
  tapa el texto del nodo.
- «Inicio» a la izquierda del nodo central cuando el foco no es el documento; misma regla de
  escala y anclaje.
- Ambos con `pointer-events` desactivado durante el fundido de re-layout, ocultos en pan/zoom
  intermedio si hace falta (recalcular al terminar) y con foco visible por teclado
  (`:focus-visible`).
- Hoy no hay aristas: la posición de los marcadores se recalcula desde el rect del nodo.

### 5.6 Drawer de artefacto (campos reales)

- Cabecera: tipo (badge con la variante `strong`), código/ID, nombre; botón copiar
  identificador; botón cerrar; `Esc` cierra.
- Relaciones directas clicables (enfocan el artefacto) y ruta de trazabilidad completa.
- Por tipo, con los campos que devuelve la API:
  - **Documento**: nombre, estado, subida/terminada (fechas de `generation`), resumen
    (`summary`: HU, RF, clústeres, CP, unidades fallidas), ID de la generación.
  - **Clúster**: `name` («Cluster N»), `description` (o «—»), `cluster_label`, lista de RF
    (código + descripción) clicables.
  - **RF**: `code`, `description`, `source_text` (si hay); «Historias de origen» (HU
    clicables); «Casos de prueba» con su estado («Pendiente» / «Validada» / «Rechazada» a
    partir de `relation_status`) y `covered` («Con cobertura validada» / «Sin cobertura
    validada»); clúster al que pertenece (si alguno).
  - **CP**: `code`, `title`, `objective`, `preconditions`, `test_data`, `expected_result`,
    `steps[]` y `requirements[]` con estado — los últimos se hidratan con `test-cases/{id}` al
    abrir el drawer (mientras carga, skeleton en esa sección).
  - **HU**: `code`, `original_text`, `role`/`action`/`goal`, `validation_status`,
    `classification` + `classification_rationale`, `clarification_items` (lista), RF
    derivados clicables.
- «Ver contenido completo»: en CP carga los pasos (api real); en el resto el contenido ya está
  en el drawer (no hay endpoint de más).

### 5.7 Diagnóstico de huecos (definición operativa, D-F12-2)

Se calcula en el cliente sobre el `Dataset` (§5.3), una vez tras la carga. Un **hueco** es una
relación esperada que falta; todas pasan por el RF. Precedencia por artefacto: «aislado»
primero; una fila por artefacto (sin doble conteo).

| Regla | Condición | Texto del panel |
|---|---|---|
| R1 | HU `classification = candidata_funcional` sin ningún RF que la referencie | «Historia sin requisitos derivados» |
| R2 | Clúster sin ningún RF | «Clúster sin requisitos» |
| R3 | RF sin ninguna HU de origen | «Requisito sin historia de origen» |
| R4 | RF en `unassigned_requirement_ids` (sin clúster) | «Requisito sin clúster (no genera casos)» |
| R5 | RF con clúster (no R4) y sin ningún CP relacionado, en cualquier estado | «Requisito sin casos de prueba» |
| R6 | CP sin ningún RF relacionado | «Caso de prueba sin requisito que verifique» |
| R7 | Artefacto sin ninguna relación (ni entrante ni saliente) | «Artefacto sin ninguna relación» |

- **No es hueco**: HU `requiere_aclaracion`, `no_aplicable`, `invalid` o con
  `classification = null`; `relation_status` (un vínculo `pending` cuenta como tener CP; el
  estado solo se muestra en el drawer); generaciones sin clústeres por clustering desactivado
  (no se marca «sin clúster»); el documento raíz.
- Presentación: chip en la barra superior de la tarjeta con «N huecos» (o verde «Trazabilidad
  completa» si 0) que abre el `IssuesPanel`; el panel lista los huecos agrupados por texto de
  la regla, cada fila salta al artefacto (lo enfoca); los nodos con hueco llevan borde rojo
  discontinuo (el selector de marcado va después de `hover` en Cytoscape para que el resalte no
  lo pise).
- El estado de `failure`/parcial de la generación no altera las reglas: se diagnostica sobre lo
  que la API devuelve.

### 5.8 Búsqueda global

- Índice en memoria sobre los 5 tipos: coincide por código/ID (normalizado, sin acentos) y por
  texto (descripción/título/`original_text`/nombre de clúster/documento). Cada resultado
  muestra tipo, código y nombre; al hacer clic enfoca el artefacto (y centra el grafo).
- Atajo `/` para enfocar el input cuando el foco no está en un campo; `Esc` limpia/cierra.
- Sin resultados → «Sin coincidencias para «…»».

### 5.9 Estilos y encapsulado

- El CSS del prototipo (`docs/prototipos/trazabilidad-radial/src/styles.css`, 1.653 líneas) se
  porta a `features/traceability/styles/traceability.css` **scopeado** bajo la clase wrapper
  de la raíz del explorador (p. ej. `.traceability-root`): prefijar todos los selectores
  (también dentro de `@media`), trasladar `:root`/`body` a la clase wrapper, eliminar `html`/
  `#root` y reglas de `*` globales, y renombrar los keyframes con prefijo
  (`traceability-spin`, `-pop-in`, `-drawer-in`, `-shimmer`). Existe una receta de prefijado
  automático (script `scope_css.py` de la skill de portes) que el implementador puede usar y
  revisar a mano; un import directo del CSS sin scoping está prohibido.
- El look debe vestirse con los tokens del host (`theme.ts:12-23`): Inter, fondos #F8FAFC,
  tarjetas blancas con borde #E2E8F0, texto #172033/#64748B, primary #3459B8, radios del tema.
  Nada de gradientes/glow decorativos, emojis ni sombras excesivas (evitar el aire «IA slop»).
- El CSS del prototipo para `HostNav` (navbar replicado) se descarta; no se estiliza el navbar
  del host desde esta vista.

### 5.10 Dependencias y TypeScript del host

- Añadir a `frontend/package.json`: `cytoscape` (^3.30.2) en `dependencies` y
  `@types/cytoscape` (^3.21.8) en `devDependencies`, y actualizar `package-lock.json`.
- El host compila con TS 6 y flags más estrictos que el prototipo (`tsconfig.app.json`):
  `verbatimModuleSyntax` (usar `import type` en los tipos), `noUnusedLocals`,
  `noUnusedParameters`, `erasableSyntaxOnly` (sin enums; el prototipo no los usa), `jsx:
  react-jsx`. React 19 (el prototipo es 18; usa Cytoscape directo, sin wrapper, así que no
  debería haber incompatibilidad). No reescribir los archivos portados de más: adaptar imports
  y tipos; aislar la lógica en módulos puros (`layout/radial.ts`, mapper) para poder corregir
  sin tocar el render.

### 5.11 Decisiones cerradas (responsable, 2026-12-14)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Destino: `/results/:id`, cuerpo de la ficha tras d-08; cabecera `BackButton` + H1 `TRACEABILITY_LABEL`; el explorador añade buscador y chip de huecos en la barra de su tarjeta. No se reutilizan `ExecutionDetailHeader`/`TraceabilityResults`. | Cerrada |
| D-2 | Modelo real **Documento → Clúster → RF → {CP, HU}** (HU y CP hojas); sustituye la cadena del prototipo. | Cerrada |
| D-3 | Clúster visible como «Cluster N» (`clusters.name` tal cual; D-F12-3); sin nombre semántico. | Cerrada |
| D-4 | Solo datos reales: sin mocks, sin escenarios, sin latencia simulada; depende de F12-01. | Cerrada |
| D-5 | Huecos por las reglas R1–R7 de §5.7; `relation_status` no decide; «Trazabilidad completa» con 0. | Cerrada |
| D-6 | CSS propio del prototipo **scopeado** bajo wrapper; no reescritura en MUI; fuera el `HostNav` y el chrome de escenarios. | Cerrada |
| D-7 | El prototipo es referencia, no verdad: el implementador verifica en navegador y corrige los defectos visuales (marcadores del nodo central) y la calidad visual (§7, §10). | Cerrada |
| D-8 | Sin F12-01 integrado no se entrega la vista: prohibido simular los endpoints en código de producción. | Cerrada |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/package.json`, `frontend/package-lock.json` | `cytoscape` (^3.30.2) y `@types/cytoscape` (^3.21.8) |
| 2 | `frontend/src/features/traceability/**` | **NUEVO**: `types.ts`, `services/traceabilityDto.ts`, `services/traceabilityService.ts`, `services/traceabilityMapper.ts`, `layout/radial.ts`, `components/TraceabilityExplorer.tsx`, `GraphView.tsx`, `Minimap.tsx`, `SearchBar.tsx`, `ArtifactDrawer.tsx`, `IssuesPanel.tsx`, `styles/traceability.css`, `index.ts` |
| 3 | `frontend/src/features/history/pages/TraceabilityPage.tsx` | Montar el explorador para generaciones finales; estados de no terminada/vacío; layout anclado a pantalla completa; conservar carga/error/404 |
| 4 | `frontend/src/components/layout/AppLayout.tsx` | `position: "relative"` en `<Box component="main">` (:231) |
| 5 | `frontend/docs/issues/issue_d-10_trazabilidad_radial.md` | Este issue (cabecera y §13 al implementar) |
| — | `docs/prototipos/trazabilidad-radial/**` | Copia de referencia ya presente en el árbol; no se importa ni se compila |

**No se toca**

- `backend/**` (F12-01 es otro issue y otra rama), `docs/openapi.yaml`, `schema.sql`.
- `history/components/ExecutionDetailHeader.tsx`, `ExecutionFailureCard.tsx`,
  `TraceabilityResults.tsx` (quedan sin uso; se retiran en un issue posterior, §12).
- `useExecutionProgress`, `shared/api/http.ts`, `shared/components/*`, `features/generation/**`.
- Rutas y navegación (`paths.ts`, `routes.tsx`, `lazyRoutes.tsx`, `navigation.tsx`): `/results/:id`
  no cambia de URL.
- Otras vistas (Historial de generaciones, Generación, Resultados) y sus pruebas visuales.

## 7. Pruebas

Sin runner en el frontend: la evidencia es build + lint + checklist visual en navegador.

```bash
cd frontend
npm install
npm run build   # tsc -b && vite build
npm run lint    # eslint .
```

Checklist manual (con backend local real y F12-01 implementado: `venv/Scripts/python.exe -m
uvicorn ai_service.main:app --host 127.0.0.1 --port 8000` y SPA con `npm run dev` apuntando a
`/api/v1`, o el mock de fixtures en el mismo origen solo para reproducir estados):

1. `/results/<uuid>` de generación `completed` con clústeres → título, explorador con documento
   al centro, primera órbita de clústeres, chip de huecos visible; sin scroll vertical de
   página (rect de la raíz: top + height = alto del viewport).
2. Clic en clúster → pasa al centro, órbita de RF, recorrido exterior con el documento; clic en
   RF → órbita con CP y HU (colores por tipo); clic en CP/HU (hoja) → centro, órbita vacía,
   ancestros en el exterior.
3. «i» abre el drawer del artefacto correcto en cada caja; «Inicio» (a la izquierda del central)
   vuelve al documento y desaparece cuando el foco es el documento; `Esc` cierra; si el drawer
   está abierto, sigue al nuevo foco.
4. Drawer con campos reales por tipo (§5.6): RF con estados de sus CP; CP con pasos cargados
   por `test-cases/{id}` (verificar en Network: 1 llamada por CP abierto y caché al reabrir).
5. Búsqueda por `RF-00x`, por texto de una HU y por «Cluster»; abre el artefacto; `/` enfoca el
   input; sin coincidencias muestra el mensaje.
6. Huecos (§5.7): generación con al menos un caso de R1, R4 y R5 (p. ej. una real que los
   tenga) → chip «N huecos», panel agrupado, clic en fila enfoca el nodo, borde rojo
   discontinuo; con 0 huecos → «Trazabilidad completa» verde. Un RF sin clúster no cuenta doble.
7. Generación con clustering desactivado → órbita del documento con HU, sin nodos clúster y sin
   huecos «sin clúster».
8. Estados: `queued`/`running` → aviso «Aún no hay resultados…»; generación final sin
   artefactos → estado vacío; backend caído → Alert + «Reintentar» funciona.
9. Agrupación: forzar >12 vecinos del mismo tipo (p. ej. clúster con muchos CP) → grupo «N … ·
   expandir»; expandir deja los nodos reales en la órbita.
10. Zoom/pan/minimapa: rueda sigue al cursor (~1.24×/muesca), arrastre desplaza, minimapa
    mueve el encuadre, botones `+`/`−`/reencuadre funcionan; tooltip se voltea y no sale del
    lienzo; oculto durante pan/zoom.
11. Marcadores (§5.5): a zoom 0.6×, 1× y 2×, «i» e «Inicio» siguen pegados a la caja, con
    tamaño legible y sin tapar el nodo central; capturas antes/después en la evidencia.
12. Fugas de CSS: visitar Resultados, Historial de generaciones y Generación tras abrir la
    ficha: fondo, tipografía, tablas y scroll intactos; `getComputedStyle(document.body)`
    mantiene los valores del host; ningún nodo del DOM del host tiene la clase wrapper.
13. Chunk: en la salida de `npm run build`, el módulo de Cytoscape cae en el chunk de
    `ExecutionDetailRoute`/`/results/:id` (lazy), no en el inicial; anotar tamaño.

### 7.1 Orden de trabajo y de commits

- Si al empezar hay archivos sin commitear (la copia del prototipo en `docs/prototipos/` y este
  issue), hacer primero un **commit base** con ellos, separado de la implementación.
- La implementación (feature, página, deps) en su propio commit que compile.
- El backend (F12-01) va en otra rama (`inicio_fase12`) y otro commit; no se mezcla aquí.
- Entregar rama/commits para revisión; el estado del issue se actualiza en sitio (cabecera a
  🟡 y §13 con evidencia).

## 8. Decisiones abiertas (con recomendación)

- **O-1 — Retiro de los tres componentes de la ficha vieja** (`ExecutionDetailHeader`,
  `ExecutionFailureCard`, `TraceabilityResults`): recomendación **no tocarlos en d-10** y
  retirarlos en un d-11 de limpieza (junto con sus estilos/sin consumidores), para no mezclar
  borrado con la vista nueva.
- **O-2 — Ubicación de la feature**: `src/features/traceability/` (recomendado; el motor
  Cytoscape y su CSS son un dominio propio) vs dentro de `features/history/`. Si se elige
  history, el barrel y la página quedan en la misma feature; el resto del issue no cambia.
- **O-3 — Posición de buscador y chip de huecos**: barra superior dentro de la tarjeta del
  explorador (recomendado, como el prototipo) vs en la cabecera de la página junto al H1.
- **O-4 — Visibilidad de los marcadores «i»/«Inicio»**: siempre visibles (recomendado, el
  prototipo lo hace) vs solo al hover/focus de la caja.
- **O-5 — Foco inicial**: el documento (recomendado) vs el primer clúster.

## 9. Riesgos

- **Dependencia dura de F12-01**: sin los GET de lectura no hay datos. Se implementa después
  de que F12-01 esté integrado; no se aceptan mocks en producción (D-8).
- **Volumen**: el layout radial del prototipo se probó con hasta 148 CP/60 RF/30 HU; una
  generación con cientos de nodos puede degradar el layout. Mitigación: la agrupación >12 por
  tipo ya acota la órbita; medir con una generación grande real (o fixture local temporal, no
  commiteado) y anotar en §13.
- **Paginación**: el helper debe recorrer todas las páginas; un fallo de página parcial
  produciría un grafo incompleto. Mostrar error si alguna página falla (no pintar a medias en
  silencio).
- **CSS del prototipo**: si se porta sin scoping, contamina `body`, fuentes y fondos del host;
  la verificación del punto 12 del checklist es obligatoria.
- **TS estricto/React 19**: el prototipo compila con TS 5.6 y React 18; los ajustes deberían
  ser de tipos e imports (`verbatimModuleSyntax`), sin cambios de comportamiento.
- **Marcadores y zoom**: es el defecto visual conocido; la verificación en navegador a varios
  zooms debe quedar registrada en §13 (capturas antes/después).
- **Sin runner**: no hay tests automáticos; toda la evidencia es checklist manual con backend
  real y capturas.

## 10. Criterios de cierre

- [ ] `features/traceability/` implementada y montada en `TraceabilityPage`; `/results/:id`
      pinta el explorador con datos reales y estados de carga/error/404/no terminada/vacía.
- [ ] Modelo real Documento → Clúster → RF → {CP, HU} con la tabla de hijos y conteos de §5.2;
      clúster «Cluster N»; códigos de la API sin inventar.
- [ ] Solo datos reales: sin mocks, escenarios ni latencias simuladas en `src/`; helper de
      paginación completando `total`; detalle de CP on demand conectado a
      `test-cases/{id}` con caché.
- [ ] Huecos R1–R7 con panel, chip, borde rojo discontinuo y precedencia; sin doble conteo.
- [ ] Búsqueda, minimapa, zoom con rueda, agrupación >12, tooltip clampeado, «Inicio» y «i»
      funcionando.
- [ ] Marcadores corregidos y verificados a varios zooms con capturas; estética con tokens del
      host y sin adornos «IA slop».
- [ ] CSS scopeado; ninguna fuga del tema del host en las otras vistas (checklist 12).
- [ ] `npm run build` y `npm run lint` verdes; chunk de Cytoscape fuera del inicial; peso
      anotado en §13.
- [ ] `git show --stat`: solo archivos de §6 (más los docs del commit base); sin cambios de
      backend.
- [ ] Cabecera del issue a 🟡 y §13 «Estado de implementación» con fecha, archivos, comandos,
      resultado de build/lint, capturas y desviaciones.

## 11. Referencias

| Tema | Archivo:línea |
|---|---|
| Ficha actual en blanco (shell de d-08) | `frontend/src/features/history/pages/TraceabilityPage.tsx:23-85` |
| Título de la ficha | `frontend/src/features/history/constants.ts:8` |
| Botón volver compartido | `frontend/src/shared/components/BackButton.tsx:1-20` |
| Ruta `/results/:id` y su wrapper | `frontend/src/app/paths.ts:8`, `routes.tsx:39-42`, `ExecutionDetailRoute.tsx:1-18` |
| Layout: `main` sin `position` | `frontend/src/components/layout/AppLayout.tsx:231` |
| Hook de generación (404/400, polling) | `frontend/src/features/generation/hooks/useExecutionProgress.ts:21-61` |
| Tipos `Generation`/`GenerationSummary` | `frontend/src/features/generation/types.ts:60-82` |
| Tokens del tema | `frontend/src/app/providers/theme.ts:12-23` |
| Cliente HTTP único | `frontend/src/shared/api/http.ts`; `@/shared/api` |
| Contrato de los 6 GET | `backend/docs/openapi.yaml:497-676` |
| Convenciones y paginación del YAML | `backend/docs/openapi.yaml:44-53,825-834` |
| PATCH de validación (propuesto, fuera) | `backend/docs/openapi.yaml:679-683` |
| Definición operativa de huecos (D-F12-2) | `backend/docs/prompts_fases/Fase 12/fase12.md` §4 (rama `inicio_fase12`) |
| Issue backend de los GET | `backend/docs/prompts_fases/Fase 12/issue_f12-01_api_lectura_resultados.md` |
| Prototipo: modelo y repositorio | `docs/prototipos/trazabilidad-radial/src/types.ts`, `src/data/repository.ts:25,120-153,301-315,353-355,363-417` |
| Prototipo: layout y grafo | `docs/prototipos/trazabilidad-radial/src/layout/radial.ts`, `src/components/GraphView.tsx` |
| Prototipo: minimapa, búsqueda, drawer, huecos | `docs/prototipos/trazabilidad-radial/src/components/{Minimap,SearchBar,Drawer,IssuesPanel}.tsx` |
| Prototipo: CSS global a scopear | `docs/prototipos/trazabilidad-radial/src/styles.css:1-30,1186-1220` |
| Prototipo: capturas de referencia/defecto | `docs/prototipos/trazabilidad-radial/capturas/*.png` |
| Prototipo: estado y decisiones de diseño | `docs/prototipos/trazabilidad-radial/ESTADO.md` |

## 12. Pendientes para la serie (d-11+; NO en este issue)

- d-11 (limpieza): retirar `ExecutionDetailHeader.tsx`, `ExecutionFailureCard.tsx`,
  `TraceabilityResults.tsx` y cualquier constante/estilo sin consumidor tras d-10 (O-1).
- Backend (fase 12+): flujo de validación RF–CP (PATCH propuesto), nombre semántico de
  clústeres (D-F12-3), endpoints de métricas/hallazgos si la vista los necesitara.
- Si el volumen de generaciones grandes degrada el layout: paginación/lazy de la órbita o
  solicitar un endpoint agregado de vecinos/huecos (fase 12, semillero).
- Accesibilidad ampliada (navegación por teclado entre nodos del grafo) si el responsable lo
  pide tras revisar la vista.

## 13. Estado de implementación

_(vacío: lo llena quien implementa)_
