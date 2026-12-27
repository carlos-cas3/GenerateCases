# Issue d-22 — Historial de generaciones: encabezados visibles en el vacío, «Limpiar filtros» siempre presente y textos homogéneos

> **Estado:** ✅ cerrado (2026-12-27): revisión y prueba del responsable en local, conformes;
> evidencia en §13 y cierre en §13.4. Implementación mergeada en `main` con la PR #173 (`3307408`).
> **Rama:** este `.md` vive en la rama `issue_d-22` (base `origin/main` `3b63d6e`), empujada a
> `origin/issue_d-22` con la PR #169 (solo documentación) → `main`, y se mergea a `main` antes de
> implementar. La implementación va en una rama `issue_d-22` nueva creada desde `main` una vez
> mergeada la PR de docs (el nombre queda libre al borrarse la rama del PR). Detalle en §7.3.
> **Numeración:** d-22. **NO consume** d-21 (ya redactado en `main`, pendiente de implementación
> y atado a F12-02) ni números anteriores; el siguiente libre es d-23. Comprobado el 2026-12-24
> en todas las ramas remotas (`git ls-tree --name-only origin/<rama> frontend/docs/issues/`;
> hoy el remoto solo tiene `origin/main`) y en GitHub (`gh issue list --state all`): no existe
> d-22 en ninguna rama.
> **Prioridad:** baja-media — homogeneiza la vista «Historial de generaciones» con «Documentos»
> y «Resultados»; sin lógica de negocio ni datos nuevos.
> **Depende de:** d-20 ✅ (`DataTable` compartida ya en `main`; su prop `empty` existe,
> `DataTable.tsx:85-86,252-258`) y nada funcional nuevo.
> **Tipo:** frontend (textos, estado vacío dentro de la tabla, botón de filtros y tests); sin
> backend, sin contrato, sin dependencias nuevas.
> **Relacionado en GitHub:** **#168** (OPEN, «Tabla de historial de generaciones», 2026-12-24).
> **Encabezados confirmados por el responsable (2026-12-24, chat):** «los encabezados» de #168
> son los **nombres de las columnas**, que deben seguir presentes aunque haya 0 filas, como en
> Resultados. En Historial el vacío se pinta hoy FUERA de la tabla
> (`GenerationListCard.tsx:400-432`) y hace desaparecer la fila de cabeceras; en Documentos y
> Resultados el vacío es una fila de la `DataTable` (prop `empty`) y los nombres de las columnas
> siguen visibles. Este issue traslada el vacío de Historial dentro de la tabla (D-1).
> **Nota de uso:** §2 y §5 son la recolección hecha al redactar sobre `main` `3b63d6e` el
> 2026-12-24. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.

## 1. Qué hay que hacer (resumen ejecutivo)

Alinear la vista **Historial de generaciones** (`/generations`, `GenerationsPage` +
`GenerationListCard`) con **Documentos** y **Resultados** en cuatro puntos que pide GitHub #168:

1. **Vacío dentro de la tabla (D-1):** pasar el contenido del vacío a la prop `empty` de la
   `DataTable` compartida para que, con 0 filas (sin generaciones o con filtros sin
   coincidencias), la tabla siga pintando su fila de cabeceras —casilla, Documento, Fecha,
   Estado, Progreso, Clustering y Acciones— con el mensaje vacío como única fila del cuerpo;
   igual que Documentos (`DocumentsTableCard.tsx:308`) y Resultados
   (`ExecutionHistoryTableCard.tsx:310`). El error sigue fuera de la tabla como hoy.
2. **Texto del vacío sin filtros (D-2):** «Aún no hay generaciones registradas.» en lugar de
   «Aún no hay generaciones.», el mismo literal que usa Resultados
   (`ExecutionHistoryTableCard.tsx:257`).
3. **«Limpiar filtros» siempre en la barra (D-3):** el botón al costado de «Estado» se pinta
   siempre (deshabilitado sin filtros activos), con `variant="text"`, icono
   `FilterAltOffOutlinedIcon` y `flexShrink: 0`, como en Documentos
   (`DocumentFiltersCard.tsx:83-91`) y Resultados (`ExecutionFiltersCard.tsx:96-104`); hoy solo
   aparece cuando hay filtros.
4. **Label de búsqueda (D-4):** «Buscar por nombre del documento» en lugar de «Buscar por
   documento», el mismo texto de las otras dos vistas.

No hay backend, contrato, datos ni dependencias: son textos, ubicación del vacío y tests.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `main` `3b63d6e` el 2026-12-24.

### 2.1 La vista y su tabla

- `/generations` monta `GenerationsPage` (`frontend/src/app/GenerationsRoute.tsx:7-10`).
- `GenerationsPage.tsx`: cabecera `:196-203`; barra de filtros en una `BaseCard` `:206-250`
  (`role="search"`, `aria-label="Filtros de generaciones"`, caja `:207-211`); buscador
  `:212-227` con `label="Buscar por documento"` (`:214`); select «Estado» `:228-243`; botón
  «Limpiar filtros» condicional `:244-248`. `hasActiveFilters = hasActiveListFilters(filters)`
  en `:121`; `changeFilters`/`clearFilters` en `:188-192`.
- `GenerationListCard.tsx`: columnas en `COLUMNS` (`:139-206`): Documento, Fecha, Estado,
  Progreso, Clustering; `ListHeader` (`:212-270`) con «Generaciones», subtítulo y controles de
  lote; `headerCheckbox` (`:273-284`); tabla `DataTable` (`:434-467`) con `selection`,
  `actions`, `ariaBusy` y paginación `:453-466`.
- La `DataTable` compartida pinta la cabecera en `TableHead` (`DataTable.tsx:226-238`), cuenta
  las columnas en `columnCount` (`:214-215`) y pinta el nodo `empty` en una fila del cuerpo con
  `TableCell colSpan={columnCount}` (`:252-258`); la prop está declarada en `:85-86`.
- La paginación se pinta si se pasa el prop (`DataTable.tsx:287-303`).

### 2.2 Qué difiere de las otras dos tablas (las tres de d-20)

| Aspecto | Documentos | Resultados | Historial hoy |
|---|---|---|---|
| Vacío | dentro de la tabla: `empty` en `DocumentsTableCard.tsx:308`, contenido `:127-146,241-259` | dentro de la tabla: `empty` en `ExecutionHistoryTableCard.tsx:310`, contenido `:241-265` | **fuera** de la tabla: rama `errorMessage \|\| isEmpty` en `GenerationListCard.tsx:400-432`; no se pinta la `DataTable` |
| Texto sin filtros | «Aún no hay documentos subidos.» (`:245`) | «Aún no hay generaciones registradas.» (`ExecutionHistoryTableCard.tsx:257`) | «Aún no hay generaciones.» (`GenerationListCard.tsx:419`) |
| Vacío con filtros | «No se encontraron documentos con los filtros aplicados.» + «Limpiar filtros» (`:250-258`) | «No se encontraron generaciones con los filtros aplicados.» + «Limpiar filtros» (`:254-263`) | mismo texto + «Limpiar filtros» (`:417-418,426-430`) |
| «Limpiar filtros» en la barra | siempre; `disabled={!hasActiveFilters}` (`DocumentFiltersCard.tsx:83-91`) | siempre; `disabled={!hasActiveFilters}` (`ExecutionFiltersCard.tsx:96-104`) | solo con filtros activos (`GenerationsPage.tsx:244-248`) |
| Label de búsqueda | «Buscar por nombre del documento» (`DocumentFiltersCard.tsx:40`) | «Buscar por nombre del documento» (`ExecutionFiltersCard.tsx:40`) | «Buscar por documento» (`GenerationsPage.tsx:214`) |
| Paginación | solo si `!isLoading && filteredCount > 0` (`:325-336`) | solo si `totalCount > 0` (`:328-343`) | siempre que `!isLoading` (`GenerationListCard.tsx:453-466`); hoy no se nota porque el vacío no pinta tabla |

- **Por qué desaparecen las cabeceras:** `isEmpty = !isLoading && rows.length === 0`
  (`GenerationListCard.tsx:314`) y la rama `errorMessage || isEmpty` (`:400`) decide entre la
  caja `role="status"` y la `DataTable` (`:434`). Con 0 filas no hay `role="table"` ni
  encabezados de columna.
- **Checkbox de cabecera:** sigue existiendo en la `DataTable` y ya sale deshabilitado con 0
  objetivos (`disabled: targets.length === 0`, `GenerationListCard.tsx:280`, con `targets`
  en `:318`).
- **Error:** en Historial es una caja `role="status"` fuera de la tabla con
  `CloudOffRoundedIcon`, el mensaje y «Reintentar» (`:414-424`); en Documentos y Resultados es
  un `Alert` con «Reintentar» que también sustituye a la tabla
  (`DocumentsTableCard.tsx:278-292`; `ExecutionHistoryTableCard.tsx:284-302`). Ese estado no
  está en #168 y queda fuera (§4, §12).

### 2.3 Tests que dependen del comportamiento actual

- `GenerationListCard.test.tsx:92-98` («muestra el vacío sin filtros») afirma el literal
  «Aún no hay generaciones.» y que **no** hay tabla (`:95,97`).
- `GenerationListCard.test.tsx:100-108` («muestra el vacío con filtros y limpia») afirma el
  texto con filtros y pulsa «Limpiar filtros» de la tarjeta (`:107`).
- `GenerationListCard.test.tsx:80-90` (error) afirma que no hay tabla (`:88`); debe seguir
  pasando.
- `GenerationListCard.test.tsx:355-369` ya comprueba las cabeceras cuando hay filas.
- `GenerationsPage.test.tsx`: label viejo en `:93,131,156,163,178,220,581`; «Limpiar filtros»
  ausente sin filtros en `:97`; clics en `:137,147,222`; en el vacío con filtros busca el botón
  dentro de `role="status"` (`:160-161`); test de error en `:112-120`.

### 2.4 Restricciones del repo que la implementación debe respetar

- **Tests y cobertura:** vitest con umbrales globales 95/90/95/95
  (`frontend/vitest.config.ts:10-29`); CI `Frontend CI/CD` corre `lint`, `build`, `perf:check`
  y `test:coverage` (`.github/workflows/frontend-ci.yml:52-65`).
- **Presupuesto:** 250 kB gzip inicial / 200 kB por chunk diferido
  (`frontend/scripts/perf-budget.mjs:31-34`); sin librerías nuevas.
- **Sin backend:** no hay contrato ni datos que cambien; `openapi.yaml` no se toca.

## 3. Objetivos medibles

1. Con 0 filas en Historial (sin generaciones o con filtros sin coincidencias), la vista pinta
   `role="table"` con nombre accesible «Generaciones» y su fila de cabeceras (checkbox de
   cabecera + Documento, Fecha, Estado, Progreso, Clustering + Acciones), y el mensaje vacío
   como única fila del cuerpo.
2. Sin filtros el texto del vacío es «Aún no hay generaciones registradas.»; con filtros es
   «No se encontraron generaciones con los filtros aplicados.» y conserva su botón «Limpiar
   filtros» dentro del vacío.
3. La barra de filtros muestra «Limpiar filtros» al costado de «Estado» siempre: deshabilitado
   sin filtros activos y habilitado con búsqueda o Estado; limpia los filtros y vuelve a la
   página 0 como hoy.
4. El campo de búsqueda se rotula «Buscar por nombre del documento».
5. Con la tabla vacía no aparece paginación («Filas por página» ni «0–0 de 0»); cargando se
   mantiene el esqueleto de 5 filas.
6. El estado de error no cambia: caja `role="status"` con «Reintentar» fuera de la tabla.
7. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde, con tests nuevos/actualizados según §7.1.

## 4. Alcance

**Dentro**

- `GenerationListCard.tsx`: rama de error/vacío (`:400-432`) y paginación condicionada
  (`:453-466`); textos del vacío (`:415-420`).
- `GenerationsPage.tsx`: botón «Limpiar filtros» siempre presente (`:244-248`); label del
  buscador (`:214`).
- Tests de `GenerationListCard.test.tsx` y `GenerationsPage.test.tsx`.
- Este `.md` actualizado en sitio por quien implementa.

**Fuera**

- Backend, contrato, `openapi.yaml`, `schema.sql`, `supabase/**`.
- Añadir `sort` / `TableSortLabel` o cambiar `COLUMNS` (`GenerationListCard.tsx:139-206`): las
  cabeceras siguen siendo las mismas y no ordenables (Documentos tampoco ordena).
- Placeholder («Ej.: historias_usuario») o icono «Limpiar búsqueda» (la X) en el buscador de
  Historial: los tienen Documentos y Resultados, pero #168 no los pide (§12).
- Convertir el estado de error de Historial en `Alert` o moverlo dentro de la tabla: no cambia
  respecto de hoy (§12).
- Paginación de Historial (first/last, etiquetas de 4 acciones, borde superior), `ListHeader`,
  `BulkActions`, diálogos, acciones por fila, filtros (`generationListQuery.ts`) y carga
  (`useGenerationList`).
- Las vistas Documentos y Resultados, sus componentes, sus tests y la `DataTable` compartida.
- d-15, d-16, d-21 y cualquier otro `.md` de la serie.

## 5. Diseño

### 5.1 El vacío pasa dentro de la tabla (D-1)

- En `GenerationListCard.tsx`, partir la rama actual `errorMessage || isEmpty` (`:400-432`):
  - **Con error** (`errorMessage`): se conserva tal cual la caja fuera de la tabla
    (`role="status"`, `CloudOffRoundedIcon aria-hidden`, mensaje y botón «Reintentar»,
    `:401-424`), sin tocar estilos ni textos.
  - **Sin error**: se pinta siempre la `DataTable` (`:434-467`) con el vacío en su prop
    `empty` (`DataTable.tsx:85-86`), reutilizando el contenido de la caja actual (`:401-431`):
    ```tsx
    <DataTable
        ... // props actuales sin cambios
        empty={
            <Box
                role="status"
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 1,
                    py: 5,
                    textAlign: "center",
                    color: "text.secondary",
                    "& > svg": { fontSize: 36 },
                }}
            >
                <SearchOffOutlinedIcon aria-hidden />
                <Typography variant="body2">
                    {hasActiveFilters
                        ? "No se encontraron generaciones con los filtros aplicados."
                        : "Aún no hay generaciones registradas."}
                </Typography>
                {hasActiveFilters && (
                    <Button size="small" onClick={onClearFilters}>
                        Limpiar filtros
                    </Button>
                )}
            </Box>
        }
    />
    ```
  - La `DataTable` ya decide cuándo pintar `empty` (`!isLoading && rows.length === 0`,
    `DataTable.tsx:252`): no hace falta condición externa y `isEmpty` (`:314`) se elimina si
    queda sin uso.
  - `DataTable` coloca el nodo dentro de `TableBody` como `<TableRow><TableCell colSpan=
    {columnCount} sx={{ border: 0 }}>` (`DataTable.tsx:252-258`), debajo de `TableHead`
    (`:226-238`), y suma la casilla de selección y la columna Acciones al `columnCount`
    (`:215`). Con 0 filas el resultado es: cabecera con checkbox (deshabilitado,
    `GenerationListCard.tsx:273-284,318`) + Documento, Fecha, Estado, Progreso, Clustering +
    Acciones; cuerpo con una fila y el mensaje.
  - Se conserva `role="status"` en la caja del vacío (y en la de error): es la que usa
    `GenerationsPage.test.tsx:160-161` para ubicar el botón de la tarjeta cuando hay dos
    «Limpiar filtros» en la página.
- **Paginación:** condicionar el prop `pagination` (`GenerationListCard.tsx:453-466`) a
  `!isLoading && totalCount > 0`, como Resultados (`ExecutionHistoryTableCard.tsx:328-343`) y
  Documentos (`DocumentsTableCard.tsx:325-336`); si no, con la tabla vacía aparecería el pie
  de `TablePagination` con «Filas por página» y «0–0 de 0» (`DataTable.tsx:287-303`). Cargando
  sigue sin paginación, como hoy.
- Sin cambios en columnas, orden, esqueleto (`skeletonRows={5}`), selección ni acciones.

### 5.2 «Limpiar filtros» siempre visible en la barra (D-3)

- En `GenerationsPage.tsx`, sustituir el render condicional de `:244-248` por el botón siempre
  presente, con la forma de las otras dos vistas:
  ```tsx
  <Button
      variant="text"
      startIcon={<FilterAltOffOutlinedIcon />}
      onClick={clearFilters}
      disabled={!hasActiveFilters}
      sx={{ flexShrink: 0 }}
  >
      Limpiar filtros
  </Button>
  ```
  (patrón: `DocumentFiltersCard.tsx:83-91`; `ExecutionFiltersCard.tsx:96-104`).
- Sin filtros: visible y deshabilitado. Con búsqueda o Estado activos: habilitado y limpia
  igual que hoy (`clearFilters` → `DEFAULT_LIST_FILTERS` y página 0, `:188-192`).
- El botón «Limpiar filtros» del vacío (`GenerationListCard.tsx:426-430`) se mantiene solo con
  `hasActiveFilters` (como `ExecutionHistoryTableCard.tsx:259-263`): con filtros y 0 filas hay
  dos botones con ese nombre (barra y vacío), igual que en Documentos y Resultados.

### 5.3 Textos (D-2, D-4)

- `GenerationsPage.tsx:214`: `label="Buscar por nombre del documento"` (mismo literal que
  `DocumentFiltersCard.tsx:40` y `ExecutionFiltersCard.tsx:40`).
- `GenerationListCard.tsx:419`: texto sin filtros «Aún no hay generaciones registradas.»
  (mismo literal que `ExecutionHistoryTableCard.tsx:257`). El texto con filtros no cambia.
- Resto de textos, `aria-label` (tabla «Generaciones», `role="search"` «Filtros de
  generaciones»), títulos y tooltips sin cambios.

### 5.4 Decisiones fijadas (responsable, 2026-12-24, issue #168)

| D | Decisión | Estado |
|---|---|---|
| D-1 | El vacío de «Historial de generaciones» se pinta dentro de la `DataTable` (prop `empty`), igual que Documentos y Resultados, para que la fila con los nombres de las columnas siga visible con 0 filas (sin generaciones o sin coincidencias); confirmado por el responsable en chat el 2026-12-24: se refiere a los nombres de las columnas, presentes con 0 filas como en Resultados. El error sigue fuera de la tabla. | Fijada (responsable, 2026-12-24) |
| D-2 | El texto sin filtros es «Aún no hay generaciones registradas.» (antes «Aún no hay generaciones.»). | Fijada (responsable, 2026-12-24) |
| D-3 | «Limpiar filtros» está siempre en la barra de filtros, al costado de «Estado», deshabilitado sin filtros activos, igual que en Documentos y Resultados. | Fijada (responsable, 2026-12-24) |
| D-4 | El label de búsqueda es «Buscar por nombre del documento» (antes «Buscar por documento»). | Fijada (responsable, 2026-12-24) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/GenerationListCard.tsx` | Ramas de error/vacío `:400-432`: el error se conserva como caja `role="status"` fuera de la tabla; sin error se pinta la `DataTable` con `empty` (misma caja `role="status"`, texto D-2, botón «Limpiar filtros» solo con filtros). Quitar `isEmpty` (`:314`) si queda sin uso. Paginación solo si `!isLoading && totalCount > 0` (`:453-466`). |
| 2 | `frontend/src/features/generation/pages/GenerationsPage.tsx` | Botón «Limpiar filtros» siempre presente junto a «Estado» (`:244-248`), `variant="text"`, `disabled={!hasActiveFilters}`, `flexShrink: 0`. Label de búsqueda (`:214`) → «Buscar por nombre del documento». |
| 3 | `frontend/src/features/generation/components/GenerationListCard.test.tsx` | Actualizar `:92-108`: literal nuevo, la tabla SÍ está en el vacío con sus cabeceras, y el botón del vacío solo con filtros. Añadir: 0 filas sin filtros ⇒ `role="table"` «Generaciones», 7 `columnheader` (checkbox + 5 columnas + Acciones), sin «Filas por página»; 0 filas con filtros ⇒ mismas cabeceras + texto con filtros + botón. El test de error `:80-90` debe seguir pasando. |
| 4 | `frontend/src/features/generation/pages/GenerationsPage.test.tsx` | Label en `:93,131,156,163,178,220,581`. `:97` pasa de «no está» a «está y deshabilitado». Caso nuevo: deshabilitado sin filtros → habilitado al escribir/elegir Estado → deshabilitado tras limpiar. Vacío con filtros (`:151-165`): conservar `within(status)` y comprobar 2 botones «Limpiar filtros» (barra + vacío). |
| 5 | `frontend/docs/issues/issue_d-22_historial_generaciones_encabezados_filtros.md` | Este issue (actualización en sitio por quien implementa: cabecera 🟡, §10 y §13). |

**No se toca**

- Backend completo (`backend/**`), `openapi.yaml`, `schema.sql`, `supabase/**`, workflows,
  Vercel/Render y README raíz.
- `frontend/package.json` / `package-lock.json` (sin dependencias nuevas), `vite.config.ts`,
  `vitest.config.ts`, `eslint.config.js`.
- `frontend/src/shared/components/DataTable.tsx`: ya tiene `empty` (`:85-86,252-258`) y calcula
  `colSpan` (`:215`); no hace falta cambiarla. Si algo lo exigiera, anotarlo en §13 y consultar.
- `frontend/src/features/generation/utils/generationListQuery.ts`,
  `hooks/useGenerationList.ts`, `services/generationService.ts`, `types.ts`, `ListHeader`,
  `BulkActions`, diálogos (`ConfirmCancelGenerationDialog`, `ConfirmDeleteGenerationDialog`,
  `GenerationDownloadDialog`): filtros, carga y diálogos no cambian.
- `ExecutionHistoryTableCard.tsx`, `ExecutionFiltersCard.tsx`, `DocumentsTableCard.tsx`,
  `DocumentFiltersCard.tsx` y sus tests: se toman como patrón, no se editan.
- `COLUMNS` (`GenerationListCard.tsx:139-206`), cabeceras de la tabla, tooltips, acciones por
  fila, `aria-label` de la tabla («Generaciones») y del buscador («Filtros de generaciones»).
- El estado de error de Historial (caja actual con «Reintentar») no se convierte en `Alert` ni
  entra en la tabla en este issue.
- `frontend/docs/issues/**` de otros números.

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

Casos que deben cubrir los tests nuevos o ampliados (nombres orientativos):

- `GenerationListCard.test.tsx`:
  - **Vacío sin filtros** (`:92-98`, reescribir): «Aún no hay generaciones registradas.»
    visible; `getByRole('table', { name: 'Generaciones' })` presente; las cabeceras
    `Documento`, `Fecha`, `Estado`, `Progreso`, `Clustering` y `Acciones` visibles;
    `getAllByRole('columnheader')` con 7 entradas (checkbox + 5 columnas + Acciones, como
    `ExecutionHistoryTableCard.test.tsx:138` cuenta 10); sin «Filas por página»;
    `queryByRole('button', { name: 'Limpiar filtros' })` ausente en la tarjeta (sin filtros
    el botón de la barra está en la página, no en la tarjeta).
  - **Vacío con filtros** (`:100-108`): las mismas cabeceras siguen visibles; texto con
    filtros; pulsar «Limpiar filtros» llama a `onClearFilters`.
  - **Error** (`:80-90`): sigue sin tabla; «Reintentar» llama a `onRetry`.
  - **Con filas** (`:355-369`) y el resto: sin cambios de expectativas.
- `GenerationsPage.test.tsx`:
  - Label nuevo en `:93` y en `:131,156,163,178,220,581`.
  - `:97`: el botón «Limpiar filtros» existe en la barra y está deshabilitado sin filtros.
  - Transición: al escribir o elegir Estado el botón de la barra se habilita; al pulsarlo se
    deshabilita otra vez y la búsqueda queda vacía.
  - Vacío con filtros (`:151-165`): el texto queda dentro de `role="status"` y el botón de la
    tarjeta limpia; en toda la página hay 2 botones «Limpiar filtros» (precedente
    `DocumentsPage.test.tsx:153-155`).
  - Error de carga (`:112-120`): sin cambios (caja con «Reintentar», sin tabla).
- Cobertura: mantener los umbrales de `frontend/vitest.config.ts:10-29`; cubrir las ramas
  nuevas (texto sin/con filtros, paginación condicionada, botón habilitado/deshabilitado).

### 7.2 Checklist manual (navegador)

1. En «Historial de generaciones» (`/generations`) sin generaciones (cuenta vacía o mock): se
   ve la tabla con su fila de cabeceras (checkbox, Documento, Fecha, Estado, Progreso,
   Clustering, Acciones) y debajo, como única fila, icono + «Aún no hay generaciones
   registradas.»; no aparece «Filas por página».
2. Sin filtros activos, «Limpiar filtros» se ve al costado de «Estado» y está deshabilitado.
3. Al escribir una búsqueda sin coincidencias (o elegir un Estado sin filas): las cabeceras
   siguen visibles, el cuerpo dice «No se encontraron generaciones con los filtros aplicados.»
   con su «Limpiar filtros»; el botón de la barra está habilitado; cualquiera de los dos limpia
   y restaura la lista.
4. El campo de búsqueda muestra la etiqueta «Buscar por nombre del documento».
5. Con filas: tabla, selección, acciones, paginación y «Actualizar» se comportan como antes;
   al activar filtros el botón de la barra se habilita y al limpiar se deshabilita.
6. Con error de carga se ve la caja de error con «Reintentar» y no la tabla (igual que hoy).
7. Comparar de lado con «Resultados» y «Documentos»: misma barra (buscador + select +
   «Limpiar filtros») y vacío dentro de la tabla.
8. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; anotar el tamaño de la carga inicial.

### 7.3 Orden de trabajo, commits y handoff

1. La PR de docs de esta rama (`issue_d-22`) mergea este `.md` a `main`; el implementador parte
   de `main` con el `.md` ya dentro y crea su rama `issue_d-22`
   (`git switch -c issue_d-22 origin/main`; `git branch --unset-upstream`). No se trabaja en
   `main`.
2. Un commit de implementación (código + tests) que compile y pase la suite; este `.md` se
   actualiza en sitio en la misma rama (cabecera 🟡, checklist §10, §13 con evidencia real) y
   se empuja.
3. Handoff: `git show --stat` acotado a §6; pegar en §13 el output real de `npm run lint`,
   `npm run build`, `npm run test`, `npm run test:coverage` y `npm run perf:check`, más el
   resultado del checklist manual §7.2.
4. El responsable revisa visualmente y cierra (✅); nadie cierra su propio issue.

Línea de handoff: «Revisa `frontend/docs/issues/issue_d-22_historial_generaciones_encabezados_filtros.md`
e impleméntalo según su tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones
D-1..D-4. Al terminar actualiza el issue en sitio (cabecera a 🟡, checklist §10, §13 con el
output real de los comandos y del checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: los cuatro puntos de #168 quedaron fijados como D-1, D-2, D-3 y D-4
(responsable, 2026-12-24; ver §5.4). Lo que podría derivarse de una revisión visual (orden en
las cabeceras, placeholder, estado de error como `Alert`) queda en §12, fuera de este issue.

## 9. Riesgos

- **Tests con expectativas viejas:** `GenerationListCard.test.tsx:95,97` (texto y ausencia de
  tabla en el vacío) y `GenerationsPage.test.tsx:93,97,131,156,163,178,220,581` (label y
  ausencia del botón) fallan por diseño; se actualizan en el mismo commit. Un rojo por «no hay
  tabla en el vacío» no se corrige volviendo atrás.
- **Dos «Limpiar filtros» con filtros y 0 filas:** barra + vacío (igual que Documentos y
  Resultados). Los tests deben usar `within(getByRole('status'))` o `getAllByRole` (precedente
  `DocumentsPage.test.tsx:153-155`); no ocultar el de la barra para evitarlo (D-3).
- **Pie de paginación fantasma:** si no se condiciona `pagination` a `totalCount > 0`, MUI
  `TablePagination` pinta «0–0 de 0» y «Filas por página» dentro del vacío; cubrirlo con test.
- **`colSpan` y columnas:** `DataTable` calcula el total (`DataTable.tsx:215`); no hardcodear
  7 en el código. El esqueleto de 5 filas (`skeletonRows={5}`) no cambia.
- **Accesibilidad:** mantener `role="status"` y los literales exactos; la tabla vacía conserva
  `aria-label="Generaciones"` y no debe quedar `aria-busy`.
- **Cobertura:** al quitar `isEmpty` y mover la rama del vacío, el umbral global
  (`vitest.config.ts:10-29`) puede caer si faltan tests; cubrir todos los caminos.
- **Presupuesto:** sin componentes, iconos ni dependencias nuevos; `perf:check` debe quedar
  igual (verificarlo y anotarlo).

## 10. Criterios de cierre

- [x] El vacío de «Historial de generaciones» se pinta dentro de la `DataTable` (`empty`); con
      0 filas (sin generaciones o sin coincidencias) la fila de cabeceras sigue visible.
- [x] Sin filtros el texto es «Aún no hay generaciones registradas.»; con filtros se mantiene
      «No se encontraron generaciones con los filtros aplicados.» y su botón «Limpiar filtros».
- [x] La barra de filtros muestra «Limpiar filtros» al costado de «Estado» siempre:
      deshabilitado sin filtros, habilitado con ellos; limpia como antes.
- [x] La búsqueda se rotula «Buscar por nombre del documento».
- [x] Con la tabla vacía no aparece paginación («Filas por página» / «0–0 de 0»); cargando se
      mantiene el esqueleto de 5 filas.
- [x] El estado de error queda como hoy (caja `role="status"` con «Reintentar» fuera de la
      tabla).
- [x] Tests de `GenerationListCard.test.tsx` y `GenerationsPage.test.tsx` actualizados y nuevos
      según §7.1; `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
      `npm run perf:check` en verde con output real en §13.
- [x] Sin cambios fuera de §6 (`git show --stat` acotado); sin dependencias nuevas; `DataTable`
      y las demás vistas intactas.
- [x] Checklist manual §7.2 corrido y anotado en §13.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); commit(s)
      en la rama `issue_d-22` empujados; el responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `main` `3b63d6e` (2026-12-24) |
|---|---|
| Vista Historial (página) | `frontend/src/features/generation/pages/GenerationsPage.tsx:106-112,121,188-192,196-203,206-250,214,244-248,252-287` · `frontend/src/app/GenerationsRoute.tsx:7-10` |
| Vista Historial (tarjeta) | `frontend/src/features/generation/components/GenerationListCard.tsx:139-206,212-270,273-284,314,318,400-432,415-420,426-430,434-467,453-466` |
| DataTable compartida (d-20) | `frontend/src/shared/components/DataTable.tsx:85-86,113-156,214-215,226-238,252-258,287-303` |
| Resultados (patrón) | `frontend/src/features/history/components/ExecutionHistoryTableCard.tsx:241-265,254-263,284-302,303-344,328-343` · `frontend/src/features/history/components/ExecutionFiltersCard.tsx:38-66,40,96-104` |
| Documentos (patrón) | `frontend/src/features/documents/components/DocumentsTableCard.tsx:127-146,241-259,278-292,301-337,325-336` · `frontend/src/features/documents/components/DocumentFiltersCard.tsx:38-66,40,83-91` |
| Tests de la vista | `frontend/src/features/generation/components/GenerationListCard.test.tsx:80-108,355-369` · `frontend/src/features/generation/pages/GenerationsPage.test.tsx:83-100,112-120,122-165,178,220-222,581` |
| Tests patrón / precedente | `frontend/src/features/documents/pages/DocumentsPage.test.tsx:153-155` · `frontend/src/features/history/components/ExecutionHistoryTableCard.test.tsx:138` |
| Tests y CI | `frontend/vitest.config.ts:10-29` · `.github/workflows/frontend-ci.yml:52-65` · `frontend/scripts/perf-budget.mjs:31-34` |
| Issue GitHub | #168 (OPEN): «Tabla de historial de generaciones» (2026-12-24) |

## 12. Pendientes para la serie (d-23+; NO en este issue)

- Cabeceras ordenables en «Historial de generaciones» (si se pide: Documentos tampoco ordena;
  #168 se refiere a los nombres de las columnas visibles con 0 filas, no a ordenar, ver
  cabecera).
- Placeholder «Ej.: historias_usuario» e icono «Limpiar búsqueda» en el buscador de Historial
  (los tienen Documentos y Resultados).
- Homogeneizar el estado de error de Historial con el `Alert` + «Reintentar» de Documentos y
  Resultados.
- Paginación de Historial con first/last, etiquetas de 4 acciones y borde superior como
  Resultados (d-20 lo anotó como configuración, no defecto).
- Columna «Duración» en Historial (reservada en d-16 §12).

## 13. Estado de implementación

**Estado:** ✅ cerrado (2026-12-27). Mergeada en `main` con la PR #173 (`3307408`).

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2 (`origin/main` `84650ef`). `DataTable` ya admite `empty`. La caja centrada de
error y vacío pasa a la constante `STATE_BOX_SX` de `GenerationListCard.tsx`, porque ahora se usa en
dos sitios. Sin desviaciones respecto a §5.

### 13.2 Evidencia de pruebas

Con Node 24.24.0. La versión instalada en el equipo (22.12) es anterior a la que exige `jsdom` y con
ella la suite no arranca, tampoco en `main`.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 79 passed (79) · Tests 716 passed (716)
npm run test:coverage   Test Files 79 passed (79) · Tests 716 passed (716)
                        Statements 98.76 % · Branches 96.7 % · Functions 98.83 % · Lines 99.28 %
npm run perf:check      inicial 220.9 kB gzip (≤ 250) · chunk más pesado 147.8 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Build de producción en Chrome, a 1366×768 y 390×800, con las respuestas de la API simuladas (lista
vacía, el fixture `generation-list.json` y error 500).

| # | Resultado |
|---|---|
| 1 | ✔ Vacío: 7 cabeceras visibles, el mensaje como única fila y sin «Filas por página» |
| 2 | ✔ «Limpiar filtros» al costado de «Estado», deshabilitado sin filtros |
| 3 | ✔ Sin coincidencias: cabeceras visibles y dos botones; cualquiera de los dos restaura la lista |
| 4 | ✔ Etiqueta «Buscar por nombre del documento» |
| 5 | ✔ Con filas: tabla, selección y paginación. Descargar, cancelar y eliminar, solo con los tests |
| 6 | ✔ Error: caja con «Reintentar» y sin tabla |
| 7 | ✔ «Resultados» y «Documentos»: misma barra y vacío dentro de la tabla |
| 8 | ✔ Comandos en verde (§13.2) |

A 390 px la página no se desborda. Consola sin errores, salvo los 500 provocados.

### 13.4 Revisión y cierre (2026-12-27)

El responsable revisó y probó la vista «Historial de generaciones» en local (vacío con cabeceras,
«Limpiar filtros» siempre presente, textos y búsqueda) y la PR #173 se mergeó en `main` el
2026-12-27 (`3307408`). Se revisó el diff contra §6: solo `GenerationListCard.tsx` y su test,
`GenerationsPage.tsx` y su test, y este `.md`; sin backend ni dependencias. La verificación local
en la rama de la PR coincidió con §13.2 (79 archivos, 716 tests; 98.76 % statements, 98.83 %
functions, 99.28 % lines; 220.9 kB gzip inicial y chunk de 147.8 kB) y los checks de la PR
quedaron en verde (Validate frontend, Validate backend, PR title, SonarCloud). Cierre documental:
cabecera a ✅ y este §13.4; sin cambios de código. Los pendientes de la serie siguen en §12 y no
bloquean el cierre.
