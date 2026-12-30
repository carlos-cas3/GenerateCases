# Issue d-27 — Vistas y tarjetas: retirar los textos de descripción redundantes

> **Estado:** ✅ cerrado (2026-12-29): confirmado por el responsable en chat («ya está comprobado que sí funcionan correctamente»); implementación mergeada en `main` con la PR #198 (`2599ba8`); evidencia y cierre en §13.
> **Rama:** el `.md` y la implementación viven en `main`: la PR #186 (`1a28a60`, 2026-12-28) trajo
> los issues d-24 a d-29 y la PR #198 (`2599ba8`, 2026-12-29) la implementación de d-27; la rama de
> este cierre (`docs/cierre-d-13-d-24-a-d-29`) solo actualiza la documentación.
> **Numeración:** d-27. **NO consume** d-23 (🔲 redactado en `main`), d-24, d-25, d-26, d-28 ni d-29
> (redactados en esta misma tanda); el siguiente libre es d-30. Comprobado el 2026-12-28 en
> todas las ramas remotas y locales y en GitHub: no existía d-27.
> **Prioridad:** baja · **Depende de:** nada funcional (independiente de d-26, aunque ambas
> tocan `GenerationPage.tsx` y `GenerationPage.test.tsx`: ramas separadas) · **Tipo:** frontend
> (retirar textos de descripción en 5 vistas y sus tests); sin backend, sin contrato, sin
> dependencias nuevas
> **Relacionado en GitHub:** **#183** (CLOSED, «Revisar texto que parece innecesario»): en
> vistas, títulos, tarjetas o apartados hay párrafos (`<p>`) que parecen innecesarios porque
> con lo que ya está en pantalla se entiende qué hace cada cosa.
> **Interpretación de #183 (2026-12-28):** se retiran los textos descriptivos de página y de
> tarjeta que **repiten el título o duplican en la misma pantalla lo que ya dice otra pieza**
> (descripciones de `BaseCard`, subtítulos de página); por decisión del responsable se retiran
> además el subtítulo de «Ajustes» (n.º 9) y el texto de límite de la tabla del Historial
> (n.º 10). **No** se tocan ayudas de controles, estados vacíos, mensajes de error, metadatos
> ni los `h1` de las vistas. La lista confirmada está en §5.1 (10 textos en 5 vistas) y los
> que se conservan en §5.2.
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `58ab92d` el
> 2026-12-28. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones (responsable, chat 2026-12-28):** D-1 criterio de retiro (repite título,
> duplica en la misma pantalla o es el texto de límite de la tabla del Historial); D-2 lista
> exacta de los 10 textos que se quitan (§5.1); D-3 se conservan ayudas, estados, errores y
> metadatos (§5.2); D-4 «Ajustes» conserva el `h1` y pierde el subtítulo; D-5 los `h1` de las
> 5 vistas se conservan.

## 1. Qué hay que hacer (resumen ejecutivo)

El responsable anotó (#183) que en varias vistas hay párrafos descriptivos que sobran porque
el título de la página o de la tarjeta ya dice lo mismo (o lo dice otra tarjeta de la misma
pantalla). El caso más claro es «Resultados»: el subtítulo de la página y la descripción de
la tarjeta «Generaciones» son literalmente la misma frase dos veces.

Se retiran **10 textos** repartidos en 5 vistas (Nueva generación, Historial de generaciones,
Resultados, Documentos y Ajustes; en cuatro de ellas también en sus tarjetas):

1. Subtítulo de página en Nueva generación (`GenerationPage.tsx:63-66`).
2. Descripción de la tarjeta «Nueva generación» (`DocumentUploadCard.tsx:171`).
3. Descripción de la tarjeta «Generaciones recientes» (`RecentExecutionsCard.tsx:42`).
4. Subtítulo de página en Historial de generaciones (`GenerationsPage.tsx:200-202`).
5. Subtítulo de página en Resultados (`HistoryPage.tsx:156-158`).
6. Descripción de la tarjeta «Generaciones» en Resultados
   (`ExecutionHistoryTableCard.tsx:270`; duplica el n.º 5).
7. Subtítulo de página en Documentos (`DocumentsPage.tsx:181-182`).
8. Descripción de la tarjeta «Documentos subidos» (`DocumentsTableCard.tsx:264`).
9. Subtítulo de página en Ajustes (`SettingsPage.tsx:90-91`).
10. Límite informativo en la cabecera de la tabla del Historial de generaciones
    («Se muestran hasta 100 generaciones, de la más reciente a la más antigua.»,
    `GenerationListCard.tsx:234-235`).

No cambian los títulos (`h1`/`h2`), las ayudas de controles (p. ej. el texto de «Agrupación
semántica» y la descripción del interruptor de atajos), los estados vacíos, los mensajes de
error ni los metadatos. Se conservan los `h1` de las 5 vistas (D-5): aunque el navbar de
escritorio repita su nombre, son el encabezado de nivel 1 y en móvil la única referencia
visible de la vista. Solo se borran props `description` de `BaseCard`, bloques `<Typography>`
de subtítulo y el texto de límite de la tabla; los componentes compartidos (`BaseCard`,
`CardHeader`) no cambian.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `58ab92d` el 2026-12-28.

### 2.1 Cómo se pintan hoy los textos descriptivos

- **Subtítulos de página**: un `<Typography variant="body2" color="text.secondary">` justo
  debajo del `h5`/`h1` en el `<Box component="header">` de la página (en `SettingsPage`, dentro
  del `Stack` que encabeza la vista).
- **Descripciones de tarjeta**: la prop `description` de `BaseCard`
  (`BaseCard.tsx:46`, `:72-75`) pasa a `CardHeader`, que la pinta como `body2` secundario si
  existe (`CardHeader.tsx:53-61`); si no se pasa `description`, no se renderiza nada (no hay
  hueco ni cambio de layout).
- **Cabecera propia de `GenerationListCard`**: no usa `BaseCard`; pinta a mano un `h2`
  «Generaciones» y debajo el texto del límite (`GenerationListCard.tsx:228-236`).
- **Ayudas y estados** (no son «descripción de tarjeta»): textos vinculados a un control con
  `aria-describedby`, avisos, estados vacíos, metadatos, etc.

### 2.2 Inventario de los textos candidatos (verificados en el árbol)

| # | Archivo:línea | Texto actual | Dónde |
|---|---|---|---|
| 1 | `GenerationPage.tsx:63-66` | «Carga un documento y configura la generación. La nueva generación aparecerá en «Generaciones recientes»; abre su detalle desde ahí.» | Subtítulo de Nueva generación |
| 2 | `DocumentUploadCard.tsx:171` | «Sube un documento con historias de usuario y genera casos de prueba funcionales con un modelo de lenguaje.» | Descripción de la tarjeta «Nueva generación» |
| 3 | `RecentExecutionsCard.tsx:42` | «Consulta rápidamente tus últimas generaciones.» | Descripción de la tarjeta «Generaciones recientes» |
| 4 | `GenerationsPage.tsx:200-202` | «Busca una generación por su documento, abre su pipeline, descárgala, cancélala o elimínala.» | Subtítulo del Historial de generaciones |
| 5 | `HistoryPage.tsx:156-158` | «Consulta los resultados de tus generaciones y adminístralas.» | Subtítulo de Resultados |
| 6 | `ExecutionHistoryTableCard.tsx:270` | «Consulta los resultados de tus generaciones y adminístralas.» | Descripción de la tarjeta «Generaciones» (Resultados); **literal idéntico al n.º 5** |
| 7 | `DocumentsPage.tsx:181-182` | «Consulta, descarga o elimina los documentos que se subieron para generar casos de prueba.» | Subtítulo de Documentos |
| 8 | `DocumentsTableCard.tsx:264` | «Archivos originales que se usaron para generar casos de prueba.» | Descripción de la tarjeta «Documentos subidos» |
| 9 | `SettingsPage.tsx:90-91` | «Acceso a la API y preferencias de este navegador.» | Subtítulo de Ajustes |
| 10 | `GenerationListCard.tsx:234-235` | «Se muestran hasta 100 generaciones, de la más reciente a la más antigua.» | Límite informativo en la cabecera de la tabla del Historial de generaciones |

Otros textos parecidos que **no** son candidatos (se conservan; ver §5.2):

- Títulos de página (`h1`) y de tarjeta (`h2`), incluidos «Generación de casos de prueba»,
  «Historial de generaciones», «Resultados», «Documentos» y «Ajustes» (D-5).
- `SettingsPage.tsx:153`: descripción del interruptor «Atajos de la página» (explica `?` y
  Vimium).
- `DocumentUploadCard.tsx:317-319`: ayuda del interruptor «Agrupación semántica» (ligada por
  `aria-describedby` en `:328`).
- `StageDetailDialog.tsx:628-629`: `stage.summary` (dato de la etapa).
- `ExecutionPage.tsx:306-308`: línea de metadatos de la generación (creada, agrupación).
- `TraceabilityExplorer.tsx:80-82`: texto de estado sin resultados.
- Estados vacíos, `Alert` de error/aviso, textos de diálogos (`ReuseRequirementsDialog.tsx:65-72`)
  y textos de vista previa (`PreviewBody.tsx:29-31`, `:80-81`).

### 2.3 Tests que fijan esos literales hoy

- `GenerationPage.test.tsx:100`: `getByText(/La nueva generación aparecerá en/)` (n.º 1).
- `GenerationsPage.test.tsx:92`: `getByText(/Busca una generación por su documento/)` (n.º 4).
- `HistoryPage.test.tsx:120`: texto exacto «Consulta los resultados de tus generaciones y
  adminístralas.» buscado con `within(header)` (n.º 5; el n.º 6 es el mismo literal en la
  tarjeta, fuera de ese header).
- `DocumentsPage.test.tsx:87`: texto exacto del subtítulo de Documentos (n.º 7).
- `DocumentsTableCard.test.tsx:54`: texto exacto «Archivos originales que se usaron para
  generar casos de prueba.» (n.º 8).
- `SettingsPage.test.tsx:31`: texto exacto «Acceso a la API y preferencias de este navegador.»
  (n.º 9). Los tests `:30` y `:188`-`:189` afirman el `h1` «Ajustes» y los `h2` «Acceso» y
  «Preferencias», que se conservan (D-5).
- `GenerationListCard.test.tsx:72`: texto exacto «Se muestran hasta 100 generaciones, de la
  más reciente a la más antigua.» (n.º 10).
- No hay tests que afirmen los n.º 2, 3 ni 6 (la descripción de recientes
  `RecentExecutionsCard.test.tsx` no la busca).

### 2.4 Restricciones del repo que la implementación debe respetar

- `BaseCard`/`CardHeader` son compartidos y no se tocan: `description` es opcional y sin ella
  la cabecera queda solo con título (`CardHeader.tsx:27`, `:42-61`).
- Los `h1`/`h2` y sus `aria-labelledby` no cambian; no se toca `aria-label` alguno.
- El texto de error/ayuda de controles está ligado por `aria-describedby`
  (`DocumentUploadCard.tsx:328`): no es decorativo y no se quita.
- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` y `perf:check` en verde.

## 3. Objetivos medibles

1. Los 10 textos de §5.1 dejan de estar en el DOM (búsqueda literal en `src` sin resultados en
   código no-test y sin aparición en las vistas).
2. Títulos (`h1`/`h2`), ayudas de controles, estados vacíos, errores y metadatos quedan
   exactamente como están.
3. `SettingsPage` conserva el `h1` «Ajustes» y la descripción del interruptor de atajos y
   pierde el subtítulo; su test deja de afirmar el subtítulo y sigue afirmando el `h1` y el
   interruptor.
4. Tests actualizados: se retiran las 7 aserciones que fijaban textos eliminados
   (`GenerationPage.test.tsx:100`, `GenerationsPage.test.tsx:92`, `HistoryPage.test.tsx:120`,
   `DocumentsPage.test.tsx:87`, `DocumentsTableCard.test.tsx:54`,
   `GenerationListCard.test.tsx:72`, `SettingsPage.test.tsx:31`) y el resto sigue verde.
5. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; sin cambios de estructura de `BaseCard`.

## 4. Alcance

**Dentro**

- Retirar los 10 textos de §5.1 en `GenerationPage.tsx`, `DocumentUploadCard.tsx`,
  `RecentExecutionsCard.tsx`, `GenerationsPage.tsx`, `HistoryPage.tsx`,
  `ExecutionHistoryTableCard.tsx`, `DocumentsPage.tsx`, `DocumentsTableCard.tsx`,
  `GenerationListCard.tsx` y `SettingsPage.tsx`.
- Ajustar los 7 tests que afirman esos literales (§2.3).
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- Los `h1` de las 5 vistas y los títulos `h2` de las tarjetas (D-5).
- `BaseCard.tsx`, `CardHeader.tsx` y otros componentes compartidos.
- Ayudas de controles (incluida la descripción del interruptor de atajos de `SettingsPage` y
  la ayuda de «Agrupación semántica»), estados vacíos, mensajes de error, avisos, tooltips,
  textos de diálogos, metadatos, `aria-label`/`aria-describedby`.
- Cualquier colspan/estructura de tabla.
- README y capturas (no listan estos textos; si alguna captura los muestra, se anota en §12).
- La propuesta de atajos (d-28), los colores (d-24), el pipeline (d-25) y el aviso de
  generación en curso (d-26).

## 5. Diseño

### 5.1 Criterio de retiro (D-1) y lista confirmada (D-2)

Criterio: **fuera** el subtítulo de página o la descripción de tarjeta que (a) repite en
otras palabras el título que tiene justo encima o (b) duplica dentro de la misma pantalla lo
que ya dice otra tarjeta; por decisión del responsable, **también fuera** el texto de límite
de la tabla del Historial (n.º 10) y el subtítulo de «Ajustes» (n.º 9); **se conserva** todo
lo que explica cómo usar un control, qué significa un estado o aporta un dato, y **se
conservan los títulos** (`h1`/`h2`, D-5).

Lista confirmada a quitar:

| # | Archivo:línea a borrar | Texto a retirar | Motivo |
|---|---|---|---|
| 1 | `GenerationPage.tsx:63-66` | «Carga un documento y configura la generación. La nueva generación aparecerá en «Generaciones recientes»; abre su detalle desde ahí.» | El título «Generación de casos de prueba» y las propias tarjetas («Nueva generación», «Generaciones recientes») ya lo dicen |
| 2 | `DocumentUploadCard.tsx:171` | «Sube un documento con historias de usuario y genera casos de prueba funcionales con un modelo de lenguaje.» | Título de la tarjeta «Nueva generación» + zona de arrastre con su pista PDF/DOCX/TXT |
| 3 | `RecentExecutionsCard.tsx:42` | «Consulta rápidamente tus últimas generaciones.» | El título «Generaciones recientes» ya lo dice |
| 4 | `GenerationsPage.tsx:200-202` | «Busca una generación por su documento, abre su pipeline, descárgala, cancélala o elimínala.» | Enumera lo que la propia tabla y sus acciones muestran |
| 5 | `HistoryPage.tsx:156-158` | «Consulta los resultados de tus generaciones y adminístralas.» | Repite el título de la vista y el de la tarjeta «Generaciones» |
| 6 | `ExecutionHistoryTableCard.tsx:270` | «Consulta los resultados de tus generaciones y adminístralas.» | **Literal idéntico** al subtítulo de la página (n.º 5) en la misma pantalla |
| 7 | `DocumentsPage.tsx:181-182` | «Consulta, descarga o elimina los documentos que se subieron para generar casos de prueba.» | Repite el título de la vista y el de la tabla |
| 8 | `DocumentsTableCard.tsx:264` | «Archivos originales que se usaron para generar casos de prueba.» | Repite el título «Documentos subidos» y la columna «Documento» |
| 9 | `SettingsPage.tsx:90-91` | «Acceso a la API y preferencias de este navegador.» | Decisión del responsable (uniformidad con el resto de vistas); quedan el `h1` «Ajustes» y las tarjetas «Acceso» y «Preferencias» |
| 10 | `GenerationListCard.tsx:234-235` | «Se muestran hasta 100 generaciones, de la más reciente a la más antigua.» | Decisión del responsable (uniformidad con el resto de tarjetas); el texto era un límite informativo (`LIST_LIMIT = 100`, `useGenerationList.ts:6`) |

Implementación:

- Subtítulos (1, 4, 5, 7, 9): borrar el bloque `<Typography variant="body2"
  color="text.secondary">…</Typography>`; el `h5` queda como único hijo del header (el
  `sx={{ mb: 3 }}` del contenedor no cambia). En `SettingsPage` el `h1` queda como único hijo
  del `Stack` (mismo `sx={{ mb: 3 }}`; el `Stack` no se toca).
- Descripciones (2, 3, 6, 8): borrar la prop `description="…"` de `BaseCard`. `CardHeader`
  solo pinta el bloque de descripción si existe (`CardHeader.tsx:53-61`), así que la cabecera
  queda con título + `headerAction` (si lo hay) sin huecos.
- Límite de tabla (10): borrar el `<Typography variant="body2" color="text.secondary"
  sx={{ mt: 0.5 }}>…</Typography>` de la cabecera propia de `GenerationListCard`; quedan el
  `h2` «Generaciones» y `BulkActions`.

### 5.2 Qué se conserva (D-3, D-5)

- **Títulos (D-5):** los `h1` de las 5 vistas («Generación de casos de prueba», «Historial de
  generaciones», «Resultados», «Documentos» y «Ajustes») y los `h2` de las tarjetas. El navbar
  de escritorio repite el nombre de la vista, pero el `h1` es el encabezado de nivel 1, el
  nombre accesible de la página y en móvil (navegación en menú hamburguesa) la única
  referencia visible de dónde se está.
- **Ayudas ligadas a controles:** «Agrupación semántica» (`DocumentUploadCard.tsx:317-319`,
  ligada con `aria-describedby` en `:328`) y descripción del interruptor «Atajos de la
  página» (`SettingsPage.tsx:153`).
- **Metadatos y datos:** `stage.summary` en la cabecera del diálogo de etapa
  (`StageDetailDialog.tsx:628-629`), línea «Generación · creada …» de `ExecutionPage.tsx:306-308`,
  texto de estado sin resultados de `TraceabilityExplorer.tsx:80-82`.
- **Estados y diálogos:** vacíos (`RecentExecutionsCard.tsx:34`, `DataTable`),
  `ReuseRequirementsDialog.tsx:65-72`, textos de vista previa (`PreviewBody.tsx:29-31`,
  `:80-81`), errores y `Alert`.

### 5.3 Tests a ajustar (resumen)

| Test | Cambio |
|---|---|
| `GenerationPage.test.tsx:100` | Quitar la aserción del subtítulo (el test sigue validando heading, esqueleto y botón deshabilitado) |
| `GenerationsPage.test.tsx:92` | Quitar la aserción del subtítulo; conservar el resto |
| `HistoryPage.test.tsx:120` | Quitar la aserción del texto; el heading «Resultados» de `:117` se mantiene |
| `DocumentsPage.test.tsx:87` | Quitar la aserción del subtítulo |
| `DocumentsTableCard.test.tsx:54` | Quitar la aserción de la descripción de la tarjeta |
| `GenerationListCard.test.tsx:72` | Quitar la aserción del texto de límite (el test sigue validando la cabecera «Generaciones» y la tabla) |
| `SettingsPage.test.tsx:31` | Quitar la aserción del subtítulo (siguen las del `h1` «Ajustes» en `:30` y `:188` y la del interruptor de atajos) |

Ningún test debe pasar a afirmar la ausencia con el texto viejo (basta con no esperarlo);
las pruebas de comportamiento existentes no cambian.

### 5.4 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se retiran los subtítulos/descripciones que repiten el título o duplican en la misma pantalla, y además el texto de límite de la tabla del Historial; se conservan ayudas, estados, errores y metadatos. | Fijada (responsable, chat 2026-12-28) |
| D-2 | Lista exacta de 10 textos de §5.1 (los 6 y 8 son los casos más claros de duplicado/redundancia; 9 y 10 por decisión del responsable). | Fijada (responsable, chat 2026-12-28) |
| D-3 | Ayudas de controles, estados vacíos, errores, mensajes de diálogos y metadatos quedan intactos. | Fijada (criterio de #183: «en algunas cosas») |
| D-4 | «Ajustes» conserva el `h1` «Ajustes» y la descripción del interruptor de atajos, y pierde el subtítulo «Acceso a la API y preferencias de este navegador.». | Fijada (responsable, chat 2026-12-28) |
| D-5 | Los `h1` de las 5 vistas se conservan (no se quitan aunque el navbar de escritorio repita el nombre). | Fijada (responsable, chat 2026-12-28) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/pages/GenerationPage.tsx` | Quita el subtítulo de página (`:63-66`) |
| 2 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | Quita `description` de `BaseCard` (`:171`) |
| 3 | `frontend/src/features/generation/components/RecentExecutionsCard.tsx` | Quita `description` de `BaseCard` (`:42`) |
| 4 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Quita el subtítulo de página (`:200-202`) |
| 5 | `frontend/src/features/history/pages/HistoryPage.tsx` | Quita el subtítulo de página (`:156-158`) |
| 6 | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx` | Quita `description` de `BaseCard` (`:270`) |
| 7 | `frontend/src/features/documents/pages/DocumentsPage.tsx` | Quita el subtítulo de página (`:181-182`) |
| 8 | `frontend/src/features/documents/components/DocumentsTableCard.tsx` | Quita `description` de `BaseCard` (`:264`) |
| 9 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Quita el texto de límite de la cabecera de la tabla (`:234-235`) |
| 10 | `frontend/src/features/settings/pages/SettingsPage.tsx` | Quita el subtítulo de página (`:90-91`); el `h1` y el `Stack` no cambian |
| 11 | `frontend/src/features/generation/pages/GenerationPage.test.tsx` | Quita la aserción de `:100` |
| 12 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | Quita la aserción de `:92` |
| 13 | `frontend/src/features/history/pages/HistoryPage.test.tsx` | Quita la aserción de `:120` |
| 14 | `frontend/src/features/documents/pages/DocumentsPage.test.tsx` | Quita la aserción de `:87` |
| 15 | `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` | Quita la aserción de `:54` |
| 16 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` | Quita la aserción de `:72` |
| 17 | `frontend/src/features/settings/pages/SettingsPage.test.tsx` | Quita la aserción de `:31` |
| 18 | `frontend/docs/issues/issue_d-27_textos_descripcion_redundantes.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- Los `h1` de las 5 vistas y los `h2` de las tarjetas (D-5), ni sus `aria-labelledby`.
- `frontend/src/shared/components/{BaseCard,CardHeader}.tsx`.
- Ayudas y textos listados en §5.2: `DocumentUploadCard.tsx:313-321`, `SettingsPage.tsx:149-154`,
  `StageDetailDialog.tsx:628-629`, `ExecutionPage.tsx:306-308`, `TraceabilityExplorer.tsx:80-82`,
  `ReuseRequirementsDialog.tsx:65-72`, `PreviewBody.tsx:29-31`, `:80-81`.
- `aria-label`, `aria-describedby`, tablas y paginación.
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

Comprobaciones:

- Búsqueda literal de los 10 textos en `frontend/src` (sin contar tests): solo deben quedar en
  el histórico de `docs/issues` (y, si acaso, en comentarios); p. ej.
  `grep -rn "Consulta los resultados de tus generaciones" frontend/src` y
  `grep -rn "Se muestran hasta 100 generaciones" frontend/src` sin resultados.
- Tests actualizados según §5.3; el resto de la suite pasa sin cambios.
- `SettingsPage.test.tsx` sigue afirmando el `h1` «Ajustes» (`:30`, `:188`) y el interruptor de
  atajos, y ya no el subtítulo.
- Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts`.

### 7.2 Checklist manual (navegador)

1. **Nueva generación**: bajo el `h1` «Generación de casos de prueba» no hay subtítulo; las
   tarjetas «Nueva generación» y «Generaciones recientes» muestran solo su título (más la
   ayuda de agrupación semántica, que sigue). El flujo de subir/generar no cambia.
2. **Historial de generaciones**: el encabezado queda con el `h1` y el buscador; la cabecera
   de la tabla muestra solo «Generaciones» y sus acciones, sin «Se muestran hasta 100
   generaciones…»; la tabla y sus acciones igual.
3. **Resultados**: el encabezado queda con el `h1` «Resultados» sin subtítulo; la tarjeta con
   «Generaciones» sin descripción; filtros, tabla y acciones igual.
4. **Documentos**: el encabezado queda con el `h1` «Documentos» sin subtítulo; la tarjeta con
   «Documentos subidos» sin descripción; filtros, tabla, paginación y diálogos igual.
5. **Ajustes**: se ve el `h1` «Ajustes» sin el subtítulo; la descripción del interruptor de
   atajos sigue visible; las tarjetas «Acceso» y «Preferencias» igual.
6. Revisar 390 px en las 5 vistas: sin huecos ni saltos raros tras quitar los párrafos; los
   `h1` siguen visibles; consola sin errores.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issues-d-24-a-d-28` (este `.md`).
2. Crear la rama `issue_d-27` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-27_textos_descripcion_redundantes.md` e impleméntalo según su
tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-5. Al terminar
actualiza el issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los
comandos y del checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1 a D-5 están fijadas en §5.4. El responsable confirmó en chat el
2026-12-28 la lista de 10 textos (§5.1), retirar el subtítulo de «Ajustes» (D-4) y conservar
los `h1` de las 5 vistas (D-5).

## 9. Riesgos

- **Tests que fijan literales:** los 7 señalados en §2.3 fallan por diseño al quitar los
  textos; se actualizan en el mismo commit.
- **Pérdida de orientación en Ajustes:** se retira el subtítulo (D-4); quedan el `h1`
  «Ajustes» (D-5) y los títulos de tarjeta «Acceso» y «Preferencias»; la descripción del
  interruptor de atajos no se toca.
- **Ayudas funcionales:** no confundir la descripción del interruptor de agrupación semántica
  (`DocumentUploadCard.tsx:317-319`, ligada por `aria-describedby`) con una descripción de
  tarjeta; no se toca.
- **Límite de la tabla del Historial (n.º 10):** por decisión del responsable se retira el
  aviso de que el listado muestra hasta 100 generaciones (`LIST_LIMIT = 100`,
  `useGenerationList.ts:6`); no queda otra pieza en pantalla que lo indique.
- **Solapamiento con d-26:** ambas tocan `GenerationPage.tsx` y
  `GenerationPage.test.tsx:100`/`:116-134` en ramas separadas; el merge de una no invalida la
  otra (una borra el aviso, la otra el subtítulo). Si se implementan en el mismo árbol, notar
  que `GenerationPage.test.tsx` recibe cambios de las dos.
- **Layout:** `BaseCard` sin `description` no añade contenedor vacío (`CardHeader.tsx:53`);
  en Ajustes el `Stack` queda con el solo `h1` (mismo `mb: 3`).
- **Cobertura:** sin lógica nueva; no bajar umbrales.

## 10. Criterios de cierre

- [x] Los 10 textos de §5.1 ya no aparecen en el DOM de sus vistas (y no quedan literales en
      `frontend/src`).
- [x] Títulos (`h1`/`h2`), ayudas de controles, estados vacíos, errores y metadatos quedan
      intactos (§5.2); los `h1` de las 5 vistas siguen visibles (D-5).
- [x] Los 7 tests de §5.3 ajustados; el resto de la suite pasa.
- [x] `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
      `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); `BaseCard`/`CardHeader` sin tocar.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `58ab92d` (2026-12-28) |
|---|---|
| Cómo se pinta la descripción de tarjeta | `frontend/src/shared/components/BaseCard.tsx:46,72-75` · `CardHeader.tsx:27,42-61` |
| Subtítulos a quitar | `frontend/src/features/generation/pages/GenerationPage.tsx:59-67` · `GenerationsPage.tsx:196-203` · `HistoryPage.tsx:148-159` · `DocumentsPage.tsx:177-184` · `SettingsPage.tsx:86-92` |
| Descripciones y límite a quitar | `DocumentUploadCard.tsx:169-173` · `RecentExecutionsCard.tsx:40-44` · `ExecutionHistoryTableCard.tsx:268-270` · `DocumentsTableCard.tsx:262-264` · `GenerationListCard.tsx:228-236` |
| Textos que se conservan | `SettingsPage.tsx:149-154` · `DocumentUploadCard.tsx:313-321,328` · `StageDetailDialog.tsx:628-629` · `ExecutionPage.tsx:306-308` · `TraceabilityExplorer.tsx:80-82` · `ReuseRequirementsDialog.tsx:65-72` · `PreviewBody.tsx:29-31,80-81` |
| Tests a ajustar | `GenerationPage.test.tsx:100` · `GenerationsPage.test.tsx:92` · `HistoryPage.test.tsx:120` · `DocumentsPage.test.tsx:87` · `DocumentsTableCard.test.tsx:54` · `GenerationListCard.test.tsx:72` · `SettingsPage.test.tsx:31` (el `h1` de `:30` y `:188` se mantiene) |
| Issue de GitHub | #183 (OPEN, «Revisar texto que parece innecesario») |

## 12. Pendientes para la serie (d-30+; NO en este issue)

- Resto de la tanda: d-24 (colores de los iconos del archivo), d-25 (estado duplicado en el
  pipeline), d-26 (quitar el aviso superior de generación en curso), d-28 (atajos de teclado
  de vista y tablas) y d-29 (aviso uniforme del tope de 100 en las tablas).
- d-29 (🔲, misma rama de docs): su aviso dinámico en el Historial sustituye al texto fijo
  que aquí se retira (n.º 10); solo aparece cuando el backend informa de más de 100
  generaciones.
- Revisar en una pasada posterior textos de ayuda o tooltips que resulten innecesarios (no se
  tocan aquí: este issue solo quita descripciones, subtítulos y el límite del Historial).
- Si alguna captura del README muestra los textos retirados, actualizarla en su rama de docs
  cuando se pida (hoy README no lista esos literales).
- El siguiente número libre tras la tanda es d-30.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2026-12-29). Rama `issue_d-27`; mergeada en `main` con la PR #198 (`2599ba8`, 2026-12-29).

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2 (`frontend/src` no cambió entre `58ab92d` y `20b3a0d`, base de la rama). Sin
desviaciones respecto a §5.

### 13.2 Evidencia de pruebas

Con Node 24.24.0: con la 22.12 instalada en el equipo `jsdom` no arranca, tampoco en `main`. Por falta de
RAM, las dos suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 2 workers) unidos con
`--merge-reports`, y en parte de ellos con `--testTimeout=20000`: con el equipo cargado, algunos tests pasaban
por poco de los 5 s por defecto. Los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 85 passed (85) · Tests 848 passed (848)
npm run test:coverage   Test Files 85 passed (85) · Tests 848 passed (848)
                        Statements 98.81 % · Branches 96.76 % · Functions 98.92 % · Lines 99.27 %
npm run perf:check      inicial 224.1 kB gzip (≤ 250) · chunk más pesado 147.4 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×850 y 390×850, con las
respuestas de la API simuladas. No se probó contra un backend real.

| # | Resultado |
|---|---|
| 1 | ✔ Sin subtítulo ni descripciones; la ayuda de «Agrupación semántica» sigue |
| 2 | ✔ Queda el `h1` y, en la tabla, «Generaciones» con sus acciones |
| 3 | ✔ `h1` «Resultados» y tarjeta «Generaciones» sin descripción |
| 4 | ✔ `h1` «Documentos» y tarjeta «Documentos subidos» sin descripción |
| 5 | ✔ `h1` «Ajustes» sin subtítulo; la descripción del interruptor de atajos sigue |
| 6 | ✔ A 390 px, las cinco vistas sin desborde y con su `h1`. Consola sin errores |

### 13.4 Revisión y cierre (2026-12-29)

El responsable confirmó en chat que el cambio funciona correctamente («ya está comprobado que sí
funcionan correctamente», 2026-12-29); la implementación ya estaba en `main` con la PR #198
(`2599ba8`, 2026-12-29). Este cierre es documental: cabecera a ✅ y §13; sin cambios de código.
Los pendientes de la serie siguen en §12 y no bloquean el cierre.
