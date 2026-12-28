# Issue d-27 — Vistas y tarjetas: retirar los textos de descripción redundantes

> **Estado:** 🔲 redactado (2026-12-28; pendiente de implementar).
> **Rama:** este `.md` vive en la rama de docs compartida `docs/issues-d-24-a-d-28` (base
> `origin/main` `58ab92d`, 2026-12-28), empujada al remoto con una PR solo de documentación (PR #186) →
> `main`; se mergea antes de implementar. La implementación va en una rama `issue_d-27` nueva
> creada desde `main` tras ese merge. En la misma rama de docs se redactan d-24, d-25, d-26 y
> d-28.
> **Numeración:** d-27. **NO consume** d-23 (🔲 redactado en `main`), d-24, d-25, d-26 ni d-28
> (redactados en esta misma tanda); el siguiente libre es d-29. Comprobado el 2026-12-28 en
> todas las ramas remotas y locales y en GitHub: no existía d-27.
> **Prioridad:** baja · **Depende de:** nada funcional (independiente de d-26, aunque ambas
> tocan `GenerationPage.tsx` y `GenerationPage.test.tsx`: ramas separadas) · **Tipo:** frontend
> (retirar textos de descripción en 4 vistas y sus tests); sin backend, sin contrato, sin
> dependencias nuevas
> **Relacionado en GitHub:** **#183** (OPEN, «Revisar texto que parece innecesario»): en
> vistas, títulos, tarjetas o apartados hay párrafos (`<p>`) que parecen innecesarios porque
> con lo que ya está en pantalla se entiende qué hace cada cosa.
> **Interpretación de #183 (2026-12-28):** se retiran los textos descriptivos de página y de
> tarjeta que **repiten el título o duplican en la misma pantalla lo que ya dice otra pieza**
> (descripciones de `BaseCard`, subtítulos de página). **No** se tocan ayudas de controles,
> estados vacíos, mensajes de error, límites informativos ni metadatos. La lista concreta
> propuesta está en §5.1 (8 textos en 4 vistas) y los que se conservan en §5.2; si el
> responsable quiere conservar alguno de los 8, se ajusta antes de implementar.
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `58ab92d` el
> 2026-12-28. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones de redacción (2026-12-28; confirmar al revisar el `.md`):** D-1 criterio de
> retiro (repite título o duplica en la misma pantalla); D-2 lista exacta de los 8 textos que
> se quitan (§5.1); D-3 se conservan ayudas, estados y metadatos (§5.2); D-4 el subtítulo de
> «Ajustes» se conserva.

## 1. Qué hay que hacer (resumen ejecutivo)

El responsable anotó (#183) que en varias vistas hay párrafos descriptivos que sobran porque
el título de la página o de la tarjeta ya dice lo mismo (o lo dice otra tarjeta de la misma
pantalla). El caso más claro es «Resultados»: el subtítulo de la página y la descripción de
la tarjeta «Generaciones» son literalmente la misma frase dos veces.

Se propone retirar **8 textos** repartidos en 4 vistas (Nueva generación, Historial de
generaciones, Resultados y Documentos; en tres de ellas también en sus tarjetas):

1. Subtítulo de página en Nueva generación (`GenerationPage.tsx:63-66`).
2. Descripción de la tarjeta «Nueva generación» (`DocumentUploadCard.tsx:171`).
3. Descripción de la tarjeta «Generaciones recientes» (`RecentExecutionsCard.tsx:42`).
4. Subtítulo de página en Historial de generaciones (`GenerationsPage.tsx:200-202`).
5. Subtítulo de página en Resultados (`HistoryPage.tsx:156-158`).
6. Descripción de la tarjeta «Generaciones» en Resultados
   (`ExecutionHistoryTableCard.tsx:270`; duplica el n.º 5).
7. Subtítulo de página en Documentos (`DocumentsPage.tsx:181-182`).
8. Descripción de la tarjeta «Documentos subidos» (`DocumentsTableCard.tsx:264`).

No cambian títulos, jerarquía de encabezados, ayudas de controles (p. ej. el texto de
«Agrupación semántica»), estados vacíos, mensajes de error ni metadatos. Se conserva el
subtítulo de «Ajustes» (aclara qué es «Ajustes»: acceso a la API y preferencias del
navegador). Solo se borran props `description` de `BaseCard` y bloques `<Typography>` de
subtítulo; los componentes compartidos (`BaseCard`, `CardHeader`) no cambian.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `58ab92d` el 2026-12-28.

### 2.1 Cómo se pintan hoy los textos descriptivos

- **Subtítulos de página**: un `<Typography variant="body2" color="text.secondary">` justo
  debajo del `h5`/`h1` en el `<Box component="header">` de la página.
- **Descripciones de tarjeta**: la prop `description` de `BaseCard`
  (`BaseCard.tsx:46`, `:72-75`) pasa a `CardHeader`, que la pinta como `body2` secundario si
  existe (`CardHeader.tsx:53-61`); si no se pasa `description`, no se renderiza nada (no hay
  hueco ni cambio de layout).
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

Otros textos parecidos que **no** son candidatos (se conservan; ver §5.2):

- `SettingsPage.tsx:90-91`: subtítulo de «Ajustes» («Acceso a la API y preferencias de este
  navegador.»).
- `SettingsPage.tsx:153`: descripción del interruptor «Atajos de la página» (explica `?` y
  Vimium).
- `DocumentUploadCard.tsx:317-319`: ayuda del interruptor «Agrupación semántica» (ligada por
  `aria-describedby` en `:328`).
- `GenerationListCard.tsx:234-235`: «Se muestran hasta 100 generaciones, de la más reciente a
  la más antigua.» (límite informativo de la tabla).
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
  (subtítulo de Ajustes; se conserva, su test no cambia).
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

1. Los 8 textos de §5.1 dejan de estar en el DOM (búsqueda literal en `src` sin resultados en
   código no-test y sin aparición en las vistas).
2. Títulos, `h1`/`h2`, ayudas de controles, estados vacíos, errores y metadatos quedan
   exactamente como están.
3. `SettingsPage` conserva su subtítulo y su descripción del interruptor de atajos; el test
   de Settings no cambia.
4. Tests actualizados: se retiran las 5 aserciones que fijaban textos eliminados
   (`GenerationPage.test.tsx:100`, `GenerationsPage.test.tsx:92`, `HistoryPage.test.tsx:120`,
   `DocumentsPage.test.tsx:87`, `DocumentsTableCard.test.tsx:54`) y el resto sigue verde.
5. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; sin cambios de estructura de `BaseCard`.

## 4. Alcance

**Dentro**

- Retirar los 8 textos de §5.1 en `GenerationPage.tsx`, `DocumentUploadCard.tsx`,
  `RecentExecutionsCard.tsx`, `GenerationsPage.tsx`, `HistoryPage.tsx`,
  `ExecutionHistoryTableCard.tsx`, `DocumentsPage.tsx` y `DocumentsTableCard.tsx`.
- Ajustar los 5 tests que afirman esos literales (§2.3).
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- `SettingsPage.tsx` (subtítulo y descripción de atajos se conservan).
- `BaseCard.tsx`, `CardHeader.tsx` y otros componentes compartidos.
- Ayudas de controles, estados vacíos, mensajes de error, avisos, tooltips, textos de
  diálogos, metadatos, `aria-label`/`aria-describedby`.
- Títulos de páginas/tarjetas y cualquier colspan/estructura de tabla.
- README y capturas (no listan estos textos; si alguna captura los muestra, se anota en §12).
- La propuesta de atajos (d-28), los colores (d-24), el pipeline (d-25) y el aviso de
  generación en curso (d-26).

## 5. Diseño

### 5.1 Criterio de retiro (D-1) y lista propuesta (D-2)

Criterio: **fuera** el subtítulo de página o la descripción de tarjeta que (a) repite en
otras palabras el título que tiene justo encima o (b) duplica dentro de la misma pantalla lo
que ya dice otra tarjeta; **se conserva** todo lo que explica cómo usar un control, qué
significa un estado/límite o aporta un dato.

Lista propuesta a quitar:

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

Implementación:

- Subtítulos (1, 4, 5, 7): borrar el bloque `<Typography variant="body2"
  color="text.secondary">…</Typography>`; el `h5` queda como único hijo del header (el
  `sx={{ mb: 3 }}` del contenedor no cambia; en `SettingsPage` no se toca).
- Descripciones (2, 3, 6, 8): borrar la prop `description="…"` de `BaseCard`. `CardHeader`
  solo pinta el bloque de descripción si existe (`CardHeader.tsx:53-61`), así que la cabecera
  queda con título + `headerAction` (si lo hay) sin huecos.

### 5.2 Qué se conserva (D-3, D-4)

- **Ayudas ligadas a controles:** «Agrupación semántica» (`DocumentUploadCard.tsx:317-319`,
  ligada con `aria-describedby` en `:328`) y descripción del interruptor «Atajos de la
  página» (`SettingsPage.tsx:153`).
- **Límite informativo de tabla:** «Se muestran hasta 100 generaciones…»
  (`GenerationListCard.tsx:234-235`).
- **Metadatos y datos:** `stage.summary` en la cabecera del diálogo de etapa
  (`StageDetailDialog.tsx:628-629`), línea «Generación · creada …» de `ExecutionPage.tsx:306-308`,
  texto de estado sin resultados de `TraceabilityExplorer.tsx:80-82`.
- **Estados y diálogos:** vacíos (`RecentExecutionsCard.tsx:34`, `DataTable`),
  `ReuseRequirementsDialog.tsx:65-72`, textos de vista previa (`PreviewBody.tsx:29-31`,
  `:80-81`), errores y `Alert`.
- **Subtítulo de Ajustes** (`SettingsPage.tsx:90-91`): aclara qué hay en «Ajustes» (clave de
  API y preferencias de este navegador) y su test (`SettingsPage.test.tsx:31`) sigue
  afirmándolo.

### 5.3 Tests a ajustar (resumen)

| Test | Cambio |
|---|---|
| `GenerationPage.test.tsx:100` | Quitar la aserción del subtítulo (el test sigue validando heading, esqueleto y botón deshabilitado) |
| `GenerationsPage.test.tsx:92` | Quitar la aserción del subtítulo; conservar el resto |
| `HistoryPage.test.tsx:120` | Quitar la aserción del texto; si se quiere, afirmar que el heading «Resultados» está |
| `DocumentsPage.test.tsx:87` | Quitar la aserción del subtítulo |
| `DocumentsTableCard.test.tsx:54` | Quitar la aserción de la descripción de la tarjeta |

Ningún test debe pasar a afirmar la ausencia con el texto viejo (basta con no esperarlo);
las pruebas de comportamiento existentes no cambian.

### 5.4 Decisiones (confirmar al revisar el `.md`)

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se retiran los subtítulos/descripciones que repiten el título o duplican en la misma pantalla; se conservan ayudas, estados, límites y metadatos. | Propuesta de redacción (2026-12-28; confirmar) |
| D-2 | Lista exacta de 8 textos de §5.1 (los 2 y 6 son los casos más claros: título redundante y frase duplicada). | Propuesta de redacción (2026-12-28; confirmar) |
| D-3 | Ayudas de controles, estados vacíos, errores, mensajes de diálogos, límites y metadatos quedan intactos. | Fijada (criterio de #183: «en algunas cosas») |
| D-4 | `SettingsPage` conserva su subtítulo «Acceso a la API y preferencias de este navegador.» y la descripción del interruptor de atajos. | Propuesta de redacción (2026-12-28; confirmar) |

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
| 9 | `frontend/src/features/generation/pages/GenerationPage.test.tsx` | Quita la aserción de `:100` |
| 10 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | Quita la aserción de `:92` |
| 11 | `frontend/src/features/history/pages/HistoryPage.test.tsx` | Quita la aserción de `:120` |
| 12 | `frontend/src/features/documents/pages/DocumentsPage.test.tsx` | Quita la aserción de `:87` |
| 13 | `frontend/src/features/documents/components/DocumentsTableCard.test.tsx` | Quita la aserción de `:54` |
| 14 | `frontend/docs/issues/issue_d-27_textos_descripcion_redundantes.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- `frontend/src/features/settings/pages/SettingsPage.tsx` y `SettingsPage.test.tsx`
  (subtítulo y descripción del interruptor se conservan).
- `frontend/src/shared/components/{BaseCard,CardHeader}.tsx`.
- Ayudas y textos listados en §5.2: `DocumentUploadCard.tsx:313-321`,
  `GenerationListCard.tsx:234-235`, `StageDetailDialog.tsx:628-629`,
  `ExecutionPage.tsx:306-308`, `TraceabilityExplorer.tsx:80-82`,
  `ReuseRequirementsDialog.tsx:65-72`, `PreviewBody.tsx:29-31`, `:80-81`.
- Estructura de encabezados, `aria-label`, `aria-describedby`, tablas y paginación.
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

- Búsqueda literal de los 8 textos en `frontend/src` (sin contar tests): solo deben quedar en
  el histórico de `docs/issues` (y, si acaso, en comentarios); p. ej.
  `grep -rn "Consulta los resultados de tus generaciones" frontend/src` sin resultados.
- Tests actualizados según §5.3; el resto de la suite pasa sin cambios.
- `SettingsPage.test.tsx:31` sigue afirmando el subtítulo de Ajustes.
- Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts`.

### 7.2 Checklist manual (navegador)

1. **Nueva generación**: bajo el `h1` no hay subtítulo; las tarjetas «Nueva generación» y
   «Generaciones recientes» muestran solo su título (más la ayuda de agrupación semántica,
   que sigue). El flujo de subir/generar no cambia.
2. **Historial de generaciones**: el encabezado queda con el `h1` y el buscador; la tabla y
   sus acciones igual.
3. **Resultados**: el encabezado queda con «Resultados» y la tarjeta con «Generaciones» (sin
   la frase repetida); filtros, tabla y acciones igual.
4. **Documentos**: el encabezado queda con «Documentos» y la tarjeta con «Documentos
   subidos»; filtros, tabla, paginación y diálogos igual.
5. **Ajustes**: el subtítulo «Acceso a la API y preferencias de este navegador.» y la
   descripción del interruptor de atajos siguen visibles.
6. Revisar 390 px en las 4 vistas: sin huecos ni saltos raros tras quitar los párrafos;
   consola sin errores.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issues-d-24-a-d-28` (este `.md`).
2. Crear la rama `issue_d-27` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-27_textos_descripcion_redundantes.md` e impleméntalo según su
tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-4. Al terminar
actualiza el issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los
comandos y del checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

- **O-1 — ¿Se retiran los 8 textos de §5.1 tal cual?** Recomendado: sí; son los que repiten
  el título o duplican una frase en la misma pantalla (el n.º 6 duplica al n.º 5). Alternativa:
  conservar alguno (p. ej. el subtítulo del Historial, n.º 4) y quitarlo de la lista; anotarlo
  en §13. No bloquea: la implementación sigue la lista que confirme el responsable.

## 9. Riesgos

- **Tests que fijan literales:** los 5 señalados en §2.3 fallan por diseño al quitar los
  textos; se actualizan en el mismo commit.
- **Pérdida de orientación en Ajustes:** por eso D-4 conserva su subtítulo; no aplicar el
  mismo criterio a ciegas.
- **Ayudas funcionales:** no confundir la descripción del interruptor de agrupación semántica
  (`DocumentUploadCard.tsx:317-319`, ligada por `aria-describedby`) con una descripción de
  tarjeta; no se toca.
- **Solapamiento con d-26:** ambas tocan `GenerationPage.tsx` y
  `GenerationPage.test.tsx:100`/`:116-134` en ramas separadas; el merge de una no invalida la
  otra (una borra el aviso, la otra el subtítulo). Si se implementan en el mismo árbol, notar
  que `GenerationPage.test.tsx` recibe cambios de las dos.
- **Layout:** `BaseCard` sin `description` no añade contenedor vacío (`CardHeader.tsx:53`);
  el `Stack` de Ajustes no se toca.
- **Cobertura:** sin lógica nueva; no bajar umbrales.

## 10. Criterios de cierre

- [ ] Los 8 textos de §5.1 ya no aparecen en el DOM de sus vistas (y no quedan literales en
      `frontend/src`).
- [ ] Títulos, ayudas de controles, estados vacíos, errores, metadatos y el subtítulo de
      Ajustes quedan intactos (§5.2).
- [ ] Los 5 tests de §5.3 ajustados; el resto de la suite pasa.
- [ ] `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
      `npm run perf:check` en verde con output real en §13.
- [ ] Solo archivos de §6 (`git show --stat` acotado); `BaseCard`/`CardHeader` sin tocar.
- [ ] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `58ab92d` (2026-12-28) |
|---|---|
| Cómo se pinta la descripción de tarjeta | `frontend/src/shared/components/BaseCard.tsx:46,72-75` · `CardHeader.tsx:27,42-61` |
| Subtítulos a quitar | `frontend/src/features/generation/pages/GenerationPage.tsx:59-67` · `GenerationsPage.tsx:196-203` · `HistoryPage.tsx:148-159` · `DocumentsPage.tsx:177-184` |
| Descripciones a quitar | `DocumentUploadCard.tsx:169-173` · `RecentExecutionsCard.tsx:40-44` · `ExecutionHistoryTableCard.tsx:268-270` · `DocumentsTableCard.tsx:262-264` |
| Textos que se conservan | `SettingsPage.tsx:86-92,149-154` · `DocumentUploadCard.tsx:313-321,328` · `GenerationListCard.tsx:232-236` · `StageDetailDialog.tsx:628-629` · `ExecutionPage.tsx:306-308` · `TraceabilityExplorer.tsx:80-82` · `ReuseRequirementsDialog.tsx:65-72` · `PreviewBody.tsx:29-31,80-81` |
| Tests a ajustar | `GenerationPage.test.tsx:100` · `GenerationsPage.test.tsx:92` · `HistoryPage.test.tsx:120` · `DocumentsPage.test.tsx:87` · `DocumentsTableCard.test.tsx:54` · `SettingsPage.test.tsx:31` |
| Issue de GitHub | #183 (OPEN, «Revisar texto que parece innecesario») |

## 12. Pendientes para la serie (d-29+; NO en este issue)

- Resto de la tanda: d-24 (colores de los iconos del archivo), d-25 (estado duplicado en el
  pipeline), d-26 (quitar el aviso superior de generación en curso) y d-28 (atajos de teclado
  de vista y tablas).
- Revisar en una pasada posterior textos de ayuda o tooltips que resulten innecesarios (no se
  tocan aquí: este issue solo quita descripciones de página/tarjeta).
- Si alguna captura del README muestra los textos retirados, actualizarla en su rama de docs
  cuando se pida (hoy README no lista esos literales).
- El siguiente número libre tras la tanda es d-29.

## 13. Estado de implementación

Pendiente de implementar (🔲). Quien implementa actualiza este bloque: §13.1 contraste de §2
con el árbol vivo, §13.2 output real de los comandos, §13.3 checklist manual y §13.4 cierre.
