# Issue d-24 — Nueva generación: colores de los iconos del archivo elegido (vista previa, reemplazar y eliminar)

> **Estado:** ✅ cerrado (2026-12-29): confirmado por el responsable en chat («ya está comprobado que sí funcionan correctamente»); implementación mergeada en `main` con la PR #195 (`740e91f`); evidencia y cierre en §13.
> **Rama:** el `.md` y la implementación viven en `main`: la PR #186 (`1a28a60`, 2026-12-28) trajo
> los issues d-24 a d-29 y la PR #195 (`740e91f`, 2026-12-29) la implementación de d-24; la rama de
> este cierre (`docs/cierre-d-13-d-24-a-d-29`) solo actualiza la documentación.
> **Numeración:** d-24. **NO consume** d-23 (🔲 redactado en `main`), d-25, d-26, d-27, d-28 ni d-29
> (redactados en esta misma tanda); el siguiente libre es d-30. Comprobado el 2026-12-28 en
> todas las ramas remotas y locales (`origin/main` es la única rama y `frontend/docs/issues/`
> llega hasta d-23) y en GitHub (`gh issue list -R carlos-cas3/GenerateCases --state all`): no
> existía d-24.
> **Prioridad:** baja · **Depende de:** nada funcional · **Tipo:** frontend (tres props `color`
> en `DocumentUploadCard` y tests); sin backend, sin contrato, sin dependencias nuevas
> **Relacionado en GitHub:** **#184** (CLOSED, «Vista 'Nueva Generación' en 'Nueva Generación'»):
> al subir un documento aparecen tres iconos sin color; la vista previa debe ser verde,
> reemplazar archivo azul y eliminar archivo rojo.
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `58ab92d` el
> 2026-12-28. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide (p. ej. cambia `DocumentUploadCard`), lo anota en §13 y lo consulta, no lo corrige en
> silencio. Sin sistema de fases (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive
> solo en esta cabecera.
> **Decisiones fijadas por #184 (2026-12-28):** D-1 vista previa en verde, D-2 reemplazar en
> azul, D-3 eliminar en rojo; D-4 se aplican con la prop `color` de MUI `IconButton`
> (`success`, `primary`, `error`), la misma convención que las acciones de fila de Documentos.

## 1. Qué hay que hacer (resumen ejecutivo)

En la tarjeta «Nueva generación» (`DocumentUploadCard`), cuando ya hay un documento elegido,
la caja del archivo muestra tres botones con solo icono: vista previa (ojo), reemplazar
archivo (flechas) y eliminar archivo (papelera). Hoy los tres salen con el color neutro por
defecto de MUI. Hay que darles el color del tema que corresponde a su acción, igual que ya se
hace en las acciones de fila de las tablas:

- **Vista previa** → verde (`color="success"`, `#16794C`).
- **Reemplazar archivo** → azul (`color="primary"`, `#3459B8`).
- **Eliminar archivo** → rojo (`color="error"`, `#B42318`).

El cambio es solo la prop `color` de los tres `IconButton` (`DocumentUploadCard.tsx:218-243`).
No cambian tooltips, `aria-label`, orden, tamaño, handlers ni el comportamiento deshabilitado
(MUI pinta gris un botón deshabilitado aunque tenga color). Los tests afirman las tres clases
de color de MUI.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `58ab92d` el 2026-12-28.

### 2.1 Dónde están los tres botones

- Con archivo elegido, `DocumentUploadCard` pinta la caja del archivo
  (`DocumentUploadCard.tsx:196-244`): icono de tipo `DescriptionOutlinedIcon` en `primary`
  (`:209`), nombre y meta (`:210-217`) y tres acciones a la derecha:
  - **Vista previa**: `Tooltip` «Vista previa» (`:218`) + `IconButton`
    `aria-label={\`Ver vista previa de ${file.name}\`}` (`:220-227`), icono
    `VisibilityOutlinedIcon` (`:226`), sin prop `color`.
  - **Reemplazar**: `Tooltip` «Reemplazar archivo» (`:230`) + `IconButton`
    `aria-label="Reemplazar archivo"` (`:232`), icono `SwapHorizRoundedIcon` (`:233`), sin
    prop `color`; llama a `openPicker` (`:135`).
  - **Eliminar**: `Tooltip` «Eliminar archivo» (`:237`) + `IconButton`
    `aria-label="Eliminar archivo"` (`:239`), icono `DeleteOutlineRoundedIcon` (`:240`), sin
    prop `color`; llama a `handleRemove` (`:162-166`).
- `locked = disabled || isSubmitting` (`:131`) deshabilita los tres (`disabled={locked}` en
  las líneas `:223`, `:232`, `:239`). El factor común de estilos lo pone la tarjeta
  (`BaseCard` `:169-173`).

### 2.2 Convención de color vigente (para no inventar otra)

- `RowActionButton.tsx:17` documenta la convención del repo: «Verde = ver, azul = descargar,
  rojo = eliminar o cancelar. Al deshabilitarse, MUI lo pinta gris.» El componente pasa la
  prop `color` al `IconButton` (`RowActionButton.tsx:33-40`) y su tipo `RowActionColor`
  admite `default | primary | success | error` (`:5`).
- En la tabla de Documentos se usa exactamente así: vista previa `color="success"`
  (`DocumentsTableCard.tsx:190-198`), descargar `color="primary"` (`:199-225`) y eliminar
  `color="error"` (`:226-236`).
- Tokens del tema: `primary` `#3459B8`, `success` `#16794C`, `error` `#B42318`
  (`theme.ts:12-14`).
- `RowActionButton.test.tsx:30-35` ya afirma el color por clase de MUI
  (`MuiIconButton-colorError`); es el patrón de aserción que se sigue en este issue.

### 2.3 Lo que ya está cubierto por tests

- `DocumentUploadCard.test.tsx` prueba reemplazar (`:48-63`), eliminar (`:65-95`), el estado
  deshabilitado (`:176-192`) y la vista previa (`:342-400`) buscando por rol y nombre
  accesible; añadir `color` no rompe ninguna expectativa existente.
- No hay ningún test que hoy compruebe el color de estos tres botones.

### 2.4 Restricciones del repo que la implementación debe respetar

- Sin componentes nuevos ni reemplazar los `IconButton` por `RowActionButton`: el
  `RowActionButton` envuelve con su propio `Tooltip` `describeChild` + `span`
  (`RowActionButton.tsx:33-40`) y estas tres acciones ya tienen su `Tooltip` + `span`
  (`DocumentUploadCard.tsx:218-243`); cambiar la pieza altera el DOM sin necesidad.
- Sin cambios de textos ni de accesibilidad: los `aria-label` y tooltips actuales se quedan.
- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` y `perf:check` en verde
  (`frontend/package.json`).

## 3. Objetivos medibles

1. Con archivo elegido, el botón de vista previa se pinta con `color="success"` y el de
   reemplazar con `color="primary"` y el de eliminar con `color="error"`.
2. Los tres conservan sus `aria-label`, `Tooltip`, orden, tamaño `small`, handlers y el
   `disabled={locked}` actual.
3. Deshabilitados (`disabled` o `isSubmitting`) se ven grises como hoy (comportamiento de MUI,
   no se sobrescribe).
4. `DocumentUploadCard.test.tsx` gana aserciones del color de los tres botones; el resto de
   tests de la tarjeta pasan sin editar expectativas.
5. `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
   `npm run perf:check` en verde; sin cambios de dependencias ni de presupuesto.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/components/DocumentUploadCard.tsx`: agregar `color` a los
  tres `IconButton` de la caja del archivo (`:220-227`, `:232`, `:239`).
- `frontend/src/features/generation/components/DocumentUploadCard.test.tsx`: nuevo caso de
  color para los tres botones.
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- `RowActionButton`, `DocumentsTableCard` y demás tablas: ya están coloreadas.
- Cambiar iconos, literales de tooltips/`aria-label`, tamaños, orden de los botones o la
  lógica de `openPicker`/`handleRemove`/vista previa.
- El icono de tipo del archivo (`:209`) y la zona de arrastre (`:246-291`).
- Tema (`theme.ts`) y dependencias.

## 5. Diseño

### 5.1 Cambio puntual (D-1..D-4)

En la caja del documento elegido, añadir `color` a cada `IconButton`:

```tsx
<IconButton
  aria-label={`Ver vista previa de ${file.name}`}
  color="success"
  onClick={() => setPreviewFile(file)}
  disabled={locked}
  size="small"
>
  <VisibilityOutlinedIcon />
</IconButton>

<IconButton
  aria-label="Reemplazar archivo"
  color="primary"
  onClick={openPicker}
  disabled={locked}
  size="small"
>
  <SwapHorizRoundedIcon />
</IconButton>

<IconButton
  aria-label="Eliminar archivo"
  color="error"
  onClick={handleRemove}
  disabled={locked}
  size="small"
>
  <DeleteOutlineRoundedIcon />
</IconButton>
```

Nada más cambia en el bloque: mismos `Tooltip`, mismos `span`, mismo orden.

### 5.2 Por qué esos tokens (D-4)

- **Verde = ver**: `success` (`#16794C`), igual que «Vista previa» en Documentos
  (`DocumentsTableCard.tsx:190-198`).
- **Azul = acción sobre el archivo**: `primary` (`#3459B8`), coherente con el icono de la zona
  de carga y con «Descargar» de Documentos (`:199-225`).
- **Rojo = eliminar**: `error` (`#B42318`), igual que «Eliminar» de Documentos
  (`:226-236`).
- MUI aplica el color al icono y al halo de hover con los tokens del tema; al estar
  `disabled`, el estilo deshabilitado de MUI prevalece y se pinta gris (misma regla escrita en
  `RowActionButton.tsx:17`).

### 5.3 Decisiones fijadas

| D | Decisión | Estado |
|---|---|---|
| D-1 | El botón de vista previa del archivo elegido usa `color="success"` (verde). | Fijada (issue #184) |
| D-2 | El botón de reemplazar archivo usa `color="primary"` (azul). | Fijada (issue #184) |
| D-3 | El botón de eliminar archivo usa `color="error"` (rojo). | Fijada (issue #184) |
| D-4 | Se aplica con la prop `color` de MUI `IconButton` (`success`, `primary`, `error`), sin cambiar la estructura DOM ni reutilizar `RowActionButton`. | Fijada (redacción, 2026-12-28; convención `RowActionButton.tsx:17`) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | `color="success"`, `color="primary"` y `color="error"` en los tres `IconButton` de la caja del archivo (`:218-243`); nada más |
| 2 | `frontend/src/features/generation/components/DocumentUploadCard.test.tsx` | Nuevo caso que afirma `MuiIconButton-colorSuccess/Primary/Error` en los tres botones con archivo elegido; los tests existentes no se editan |
| 3 | `frontend/docs/issues/issue_d-24_colores_iconos_documento.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- `frontend/src/shared/components/RowActionButton.tsx`, `DataTable.tsx`,
  `DocumentsTableCard.tsx` ni otras vistas (ya usan la convención).
- `frontend/src/app/providers/theme.ts` (los tres tokens ya existen).
- `DocumentUploadCard.tsx` fuera de los tres `IconButton`: textos, tooltips, `aria-label`,
  `openPicker`, `handleRemove`, `Switch`, botón de envío y vista previa local.
- `frontend/src/features/generation/pages/GenerationPage.tsx`,
  `RecentExecutionsCard.tsx` y el resto de la feature.
- `package.json`, `package-lock.json`, configuración de Vite/Vitest/ESLint.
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

Caso nuevo en `DocumentUploadCard.test.tsx` (nombre orientativo: «pinta los iconos del archivo
con su color»):

- Renderizar con un archivo válido (mismo `makeFile`/`baseProps` de los tests actuales) y
  afirmar:
  - `screen.getByRole('button', { name: 'Ver vista previa de historia.txt' })` tiene clase
    `MuiIconButton-colorSuccess` (el nombre accesible incluye el archivo,
    `DocumentUploadCard.tsx:221`).
  - `screen.getByRole('button', { name: 'Reemplazar archivo' })` tiene
    `MuiIconButton-colorPrimary`.
  - `screen.getByRole('button', { name: 'Eliminar archivo' })` tiene
    `MuiIconButton-colorError`.
- Sin archivo elegido, los tres botones no existen (comportamiento actual; no hay que
  cambiar los tests de `:344-347`).
- Los tests de deshabilitado (`:176-192`) siguen pasando sin cambios.
- Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts`.

### 7.2 Checklist manual (navegador)

1. `npm run dev`, entrar a «Nueva generación» y subir un PDF, DOCX o TXT (o arrastrarlo): en
   la caja del archivo, el ojo se ve verde, las flechas azules y la papelera roja, con su
   tooltip y hover en el mismo tono.
2. Pasar el ratón por cada icono: el halo de hover corresponde al color de cada uno; el
   tooltip no cambia.
3. Iniciar una subida o cualquier estado que bloquee el formulario (`isSubmitting`): los tres
   iconos se ven grises y no responden; al terminar recuperan su color.
4. Abrir la vista previa y reemplazar/eliminar el archivo: todo sigue funcionando igual.
5. Comprobar en 390 px que los tres iconos siguen alineados en la misma fila y legibles;
   consola sin errores.
6. Anotar el tamaño de la carga inicial que imprime `perf:check` (no debe cambiar).

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issues-d-24-a-d-28` (este `.md`; no
   resuelve la conducta).
2. Crear la rama `issue_d-24` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-24_colores_iconos_documento.md` e impleméntalo según su tabla
§6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-4. Al terminar actualiza
el issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los comandos y del
checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1..D-4 están fijadas en §5.3.

## 9. Riesgos

- **Clases de MUI en tests:** afirmar `MuiIconButton-colorSuccess` y similares acopla el test
  a la implementación de MUI; es el mismo patrón aceptado en
  `RowActionButton.test.tsx:30-35` y no hay una vía mejor sin añadir `data-*` innecesarios.
- **Contraste:** los tres tokens ya se usan como color de icono en las tablas; no introducir
  tonos ni estilos propios de hover.
- **Deshabilitado:** no añadir `sx={{ color }}` que pise el gris de deshabilitado; usar la
  prop `color` de MUI (D-4).
- **Alcance:** no aprovechar para recolorear el icono del documento (`DocumentUploadCard.tsx:209`)
  ni la zona de arrastre; no está pedido.

## 10. Criterios de cierre

- [x] Vista previa en `success`, reemplazar en `primary` y eliminar en `error` en la caja del
      archivo (`DocumentUploadCard.tsx:218-243`), con tooltips, `aria-label` y handlers
      intactos.
- [x] Deshabilitados se ven grises y la lógica `locked` no cambia.
- [x] Test nuevo de colores en `DocumentUploadCard.test.tsx`; resto de tests sin editar.
- [x] `npm run lint`, `npm run build`, `npm run test`, `npm run test:coverage` y
      `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); sin dependencias nuevas.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `58ab92d` (2026-12-28) |
|---|---|
| Botones en la caja del archivo | `frontend/src/features/generation/components/DocumentUploadCard.tsx:169-173,196-244` |
| Vista previa / reemplazar / eliminar | `DocumentUploadCard.tsx:218-229,230-236,237-243,131-135,162-166` |
| Convención de color de acciones | `frontend/src/shared/components/RowActionButton.tsx:5,17,33-40` · `DocumentsTableCard.tsx:190-198,199-225,226-236` |
| Tokens del tema | `frontend/src/app/providers/theme.ts:12-14` |
| Tests actuales de la tarjeta | `DocumentUploadCard.test.tsx:48-63,65-95,176-192,342-400` · `RowActionButton.test.tsx:30-35` |
| Issue de GitHub | #184 (OPEN, «Vista 'Nueva Generación' en 'Nueva Generación'») |

## 12. Pendientes para la serie (d-30+; NO en este issue)

- Resto de la tanda de hoy: d-25 (estado duplicado en el pipeline y su detalle), d-26 (aviso
  superior de generación en curso en Nueva generación), d-27 (textos de descripción
  redundantes), d-28 (atajos de teclado de vista y tablas) y d-29 (aviso uniforme del tope
  de 100 en las tablas); siguen el número tras d-23 🔲.
- Ampliar colores de acciones en otras tarjetas si aparece alguna con iconos neutros (al
  redactar no se encontró otra fuera de las tablas y esta tarjeta).
- El siguiente número libre tras la tanda es d-30.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2026-12-29). Rama `issue_d-24`; mergeada en `main` con la PR #195 (`740e91f`, 2026-12-29).

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2 (`frontend/src` no cambió entre `58ab92d` y `20b3a0d`, base de la rama). Sin
desviaciones respecto a §5: solo se añade `color` a los tres `IconButton`.

### 13.2 Evidencia de pruebas

Con Node 24.24.0: con la 22.12 instalada en el equipo `jsdom` no arranca, tampoco en `main`. Por falta de
RAM, las dos suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 2 workers) unidos con
`--merge-reports`, y en parte de ellos con `--testTimeout=20000`: con el equipo cargado, algunos tests pasaban
por poco de los 5 s por defecto. Los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 85 passed (85) · Tests 851 passed (851)
npm run test:coverage   Test Files 85 passed (85) · Tests 851 passed (851)
                        Statements 98.81 % · Branches 96.84 % · Functions 98.92 % · Lines 99.27 %
npm run perf:check      inicial 224.2 kB gzip (≤ 250) · chunk más pesado 147.4 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×850 y 390×850, con las
respuestas de la API simuladas. No se probó contra un backend real.

| # | Resultado |
|---|---|
| 1 | ✔ Colores calculados: ojo `rgb(22, 121, 76)`, flechas `rgb(52, 89, 184)`, papelera `rgb(180, 35, 24)`; con su tooltip |
| 2 | ✔ Los tooltips no cambian. El tono del halo de hover lo pone MUI con la prop `color`; no se midió aparte |
| 3 | ✔ Durante el envío los tres quedan deshabilitados y del mismo gris (`rgba(0, 0, 0, 0.26)`). La vuelta al color no se probó en navegador |
| 4 | ✔ Vista previa y eliminar funcionan. Reemplazar, solo con los tests |
| 5 | ✔ A 390 px, los tres en la misma fila y sin desborde. Consola sin errores |
| 6 | ✔ Ver §13.2 |

### 13.4 Revisión y cierre (2026-12-29)

El responsable confirmó en chat que el cambio funciona correctamente («ya está comprobado que sí
funcionan correctamente», 2026-12-29); la implementación ya estaba en `main` con la PR #195
(`740e91f`, 2026-12-29). Este cierre es documental: cabecera a ✅ y §13; sin cambios de código.
Los pendientes de la serie siguen en §12 y no bloquean el cierre.
