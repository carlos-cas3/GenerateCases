# Issue d-34 — Nueva generación: la zona de carga mantiene su alto al subir o quitar el archivo

> **Estado:** ✅ cerrado (2027-01-02): revisado y probado en local por el responsable (2026-12-30, chat: «para mi me parece correcto», más el ajuste D-5 de tooltips) y mergeado en `main` con las PR #224 (`1f59920`) y #225 (`b17edba`, 2026-12-30); evidencia en §13 y cierre en §13.6.
> **Rama:** el `.md` y la implementación fueron juntos en la rama `issue_d-34` (desde `origin/main` `01d7542`, 2026-12-30), en una sola PR (#224, `1f59920`, 2026-12-30): así lo pidió el responsable tras ver la prueba en local. La prueba visual se hizo en la rama de ensayo `fix/altura-card-nueva-generacion`; su commit de código es el mismo que se aplicó aquí (`6672c28`). El ajuste D-5 de tooltips entró en la PR #225 (`b17edba`, 2026-12-30). No hubo PR de documentación previa ni rama `docs/issue-d-34`.
> **Numeración:** d-34. **NO consume** d-33 (🟡 en `issue_d-33`, navegación entre generaciones: sin
> relación) ni d-28 (🔲, atajos de teclado); el siguiente libre es d-35. Comprobado el 2026-12-30 en
> todas las ramas remotas y locales y en GitHub: no existía d-34.
> **Prioridad:** baja · **Depende de:** nada funcional · **Tipo:** frontend (geometría de la zona de
> carga y de la columna de acciones de `DocumentUploadCard`; sin backend, sin contrato, sin
> dependencias nuevas; 3 tests nuevos de posición de tooltips y los demás sin tocar)
> **Relacionado en GitHub:** ninguno (pedido en chat el 2026-12-30; no se abrió issue de GitHub).
> **Interpretación del pedido (2026-12-30):** el responsable reportó en chat que al subir un archivo
> en la tarjeta «Nueva generación» la tarjeta se achica y al borrarlo vuelve a otro tamaño; pidió
> mantener el tamaño. Tras ver la primera prueba en local pidió pasar los tres iconos (vista previa,
> reemplazar, eliminar) de fila horizontal a columna a la derecha, dejando el bloque en dos columnas
> ~90 % / ~10 %. Tras probar de nuevo en local (2026-12-30) pidió que el tooltip de esos tres
> iconos aparezca a la derecha y no debajo, porque al estar apilados tapaba los botones inferiores.
> **Nota de uso:** §2 y §11 están verificados sobre `origin/main` `01d7542` el 2026-12-30. Sin
> sistema de fases (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta
> cabecera.
> **Decisiones (responsable, chat 2026-12-30, tras probar la rama en local):** D-1 se reserva el
> alto del área de carga (los dos estados comparten una sola caja), no el de la tarjeta completa;
> D-2 con archivo, el bloque se reparte en dos columnas ~90/10 (datos / acciones); D-3 las tres
> acciones van apiladas en vertical a la derecha; D-4 los botones miden 28 px para que la columna
> (3×28 + 2×2 = 88 px) quepa en los 90 px de contenido sin estirar el bloque; D-5 los tooltips de
> las tres acciones se abren a la derecha (`placement="right"`) para no tapar los botones apilados.

## 1. Qué hay que hacer (resumen ejecutivo)

En la tarjeta «Nueva generación», la zona de carga intercambia dos bloques de alto muy distinto:
sin archivo es la zona de arrastre (`py: 4`, icono de 36 px y dos líneas, ~157 px); con archivo es
una fila compacta (`p: 1.5`, una línea de nombre y otra de tipo/tamaño, ~68 px). La tarjeta no fija
alto (`BaseCard` mide lo que mide su contenido) y la rejilla de la vista alinea arriba
(`alignItems: 'start'`), así que al subir un archivo la tarjeta encoge ~89 px y el interruptor de
«Agrupación semántica» y el botón «Generar casos de prueba» suben; al quitarlo vuelven a bajar.

El arreglo deja **una sola caja** para los dos estados, con el mismo padding, gap, icono de 36 px y
borde de 1.5 px. Con archivo, esa caja reparte su contenido en dos columnas (~90 % / ~10 %): a la
izquierda, icono, nombre y `EXT · tamaño` centrados; a la derecha, los tres botones de acción
(vista previa, reemplazar, eliminar) apilados en vertical. El alto del bloque y de la tarjeta no
cambia al subir, reemplazar o quitar el archivo.

No cambia nada más: textos, `aria-label`, roles, textos de los tooltips, colores, fases,
validaciones y el diálogo de vista previa quedan igual. Los tres tooltips de las acciones se abren
a la derecha (D-5) para no tapar los botones apilados.

## 2. Contexto del problema (qué hace hoy el código)

Verificado sobre `origin/main` `01d7542` (2026-12-30).

### 2.1 El salto de alto

`DocumentUploadCard.tsx` renderiza un bloque u otro con `{file ? … : …}` (`DocumentUploadCard.tsx:212`):

- **Con archivo** (`DocumentUploadCard.tsx:212-273`): `Box` con `p: 1.5` (12 px), borde de 1 px,
  icono de 24 px por defecto y dos líneas (`subtitle2` de ~22 px y `caption` de ~20 px). Alto
  aproximado: 24 + 22 + 20 + 2 = 68 px.
- **Sin archivo** (`DocumentUploadCard.tsx:275-319`): `Box` con `py: 4` (32 px por lado), icono de
  36 px, `gap: 0.75` (6 px por hueco), dos líneas y borde de 1.5 px. Alto aproximado:
  64 + 36 + 6 + 22 + 6 + 20 + 3 = 157 px.

La tarjeta no fija alto: `BaseCard.tsx:49-69` solo tiene `height: "100%"` de una celda que no se
estira porque la rejilla de `GenerationPage.tsx:68-75` usa `alignItems: 'start'`. El contenido de
la tarjeta es una columna con `gap: 2.5` (`DocumentUploadCard.tsx:190-195`) y la fila del botón
lleva `mt: 'auto'` (`DocumentUploadCard.tsx:362-386`), así que todo lo que va debajo de la zona de
carga se desplaza con ella: al subir el archivo la tarjeta y el botón suben ~89 px, y al quitarlo
vuelven.

### 2.2 Por qué no se arregla fijando el alto de la tarjeta

Poner `minHeight` en la tarjeta congela solo el borde inferior: el selector de «Agrupación
semántica» y el botón seguirían subiendo ~90 px dentro de la tarjeta. Además la tarjeta debe poder
crecer cuando aparece un `Alert` de error (`DocumentUploadCard.tsx:324-328`) o el aviso informativo
(`DocumentUploadCard.tsx:196-200`), que son contenido legítimo. Lo que se reserva es el **área de
carga**: los dos estados comparten una caja y solo cambia lo que hay dentro.

### 2.3 Lo que no debe cambiar

- Textos: «Arrastra tu documento aquí o selecciónalo», «PDF, DOCX o TXT · máximo N MB», nombre y
  `EXT · tamaño`.
- Roles y teclado: la zona vacía es `role="button"` con `tabIndex`, `aria-label`,
  `aria-describedby`, Enter/Espacio y arrastrar/soltar (`DocumentUploadCard.tsx:275-319`); con
  archivo no hay rol de botón y quedan los tres `IconButton` con sus `aria-label` y tooltips
  (`DocumentUploadCard.tsx:234-272`); sus textos no cambian y ahora se abren a la derecha (D-5).
- Colores: vista previa `success`, reemplazar `primary`, eliminar `error`; el resto con tokens de
  tema (`divider`, `background.default`, `text.secondary`).
- Fases y bloqueos (`locked`, `disabled`, `phase`), botón «Cancelar» (`DocumentUploadCard.tsx:362-386`)
  y diálogo de vista previa (`DocumentUploadCard.tsx:322`).
- Tests actuales: `DocumentUploadCard.test.tsx` (30 casos en `origin/main`; 33 en la rama, 3 de
  ellos del ajuste D-5) y `GenerationPage.test.tsx` (11 casos).

## 3. Objetivos medibles

1. El alto de la tarjeta «Nueva generación», el del bloque de carga y la posición del botón
   «Generar casos de prueba» son los mismos (±1 px) con archivo, sin archivo y tras eliminarlo.
   Medido en §13.3 a 1440, 800 y 390 px de ancho.
2. Con archivo, el bloque se ve en dos columnas: datos centrados a la izquierda (~90 %) y las tres
   acciones apiladas a la derecha (~10 %; 71 px de 748 en escritorio).
3. Cada botón mide 28 px (icono de 24 px + `sx={{ p: '2px' }}`) para que la columna
   (3×28 + 2×2 = 88 px) quepa en los 90 px del bloque sin estirarlo.
4. Sin cambios de conducta: los 30 tests previos de `DocumentUploadCard` (más 3 nuevos de
   posición de tooltips, 33 en total) y 11 de `GenerationPage` pasan; suite completa 924/924 y
   cobertura sobre los umbrales (95/90/95/95).
5. Sin test unitario nuevo de geometría: jsdom no calcula layout (`getBoundingClientRect` devuelve
   0), así que el alto se comprueba en navegador (medición de §13.3) y con el checklist §7.2. El
   único test nuevo es de posición del tooltip (`data-popper-placement`), que sí se puede afirmar
   en jsdom.

## 4. Alcance

**Dentro**

- `DocumentUploadCard.tsx`: una sola caja para la zona de carga y el archivo, con geometría común;
  con archivo, dos columnas ~90/10 y botones de acción en columna; los tres `Tooltip` de las
  acciones con `placement="right"` (D-5).
- `DocumentUploadCard.test.tsx`: 3 casos nuevos que afirman la posición a la derecha.

**Fuera**

- Alturas que añade contenido legítimo (`Alert` de error, aviso, «Cancelar»): no se reservan.
- `BaseCard.tsx`, la rejilla de `GenerationPage.tsx`, `RecentExecutionsCard`, el diálogo de vista
  previa y el resto de vistas.
- Textos, `aria-label`, roles, textos de los tooltips, colores, fases, validaciones, backend y
  contrato.
- Tests existentes: no se modifican; solo se añaden los 3 casos de posición de tooltips (ver §3.5).

## 5. Diseño

### 5.1 Una sola caja para los dos estados (D-1)

El `Box` que antes se elegía con `{file ? … : …}` pasa a ser uno solo (`DocumentUploadCard.tsx:214-348`
en la rama). Su `sx` es común salvo lo que depende de `file`:

| Propiedad | Sin archivo | Con archivo |
|---|---|---|
| `flexDirection` | `column` | `row` |
| `border` | `1.5px dashed` | `1.5px solid` |
| `borderColor` y `bgcolor` | `primary.main` al arrastrar; `divider` y `background.default` si no | `divider` y `background.default` |
| `cursor`, `opacity`, `:hover`, `:focus-visible` | los de la zona interactiva | sin interacción |

Comunes: `px: 2`, `py: 4`, `gap: 0.75`, `borderRadius: '12px'`, `textAlign: 'center'`,
`position: 'relative'` y ambas columnas centradas. Los props de interacción (`role="button"`,
`tabIndex`, `aria-describedby`, `aria-label`, `onClick`, `onKeyDown`, `onDragOver`, `onDragLeave`,
`onDrop`) se aplican solo sin archivo, con un spread condicional
(`{...(file ? {} : { … })}`).

### 5.2 Estado con archivo en dos columnas ~90/10 (D-2, D-3, D-4, D-5)

| Columna | Estilo | Contenido |
|---|---|---|
| Datos | `flex: '1 1 0'`, `minWidth: 0`, columna centrada, `gap: 0.75` | `DescriptionOutlinedIcon` de 36 px (`color="primary"`), nombre en `subtitle2` con `noWrap` y `title`, `EXT · tamaño` en `caption` |
| Acciones | `flex: '0 0 10%'`, `minWidth: 36`, columna centrada, `gap: 0.25` | vista previa, reemplazar y eliminar: los mismos `IconButton size="small"` con sus tooltips (`placement="right"`, D-5) y `aria-label`, con `sx={{ p: '2px' }}` (28 px) |

- Geometría: la columna de datos mide 36 + 6 + 22 + 6 + 20 = 90 px de contenido; la de acciones,
  28×3 + 2×2 = 88 px; la caja suma 64 px de `py` y 3 px de borde → ~157 px, igual que la zona de
  arrastre (medido: 155.9 px).
- Los `span` que envuelven cada `IconButton` llevan `style={{ display: 'flex' }}` para que la caja
  de línea no añada alto.
- Cada `Tooltip` de las acciones lleva `placement="right"`: al estar los botones en columna,
  abrirse debajo tapaba el botón siguiente e impedía pulsarlo. Popper lo voltea a la izquierda si
  no cabe a la derecha (p. ej. a 390 px).
- La columna de acciones toma el 10 % del ancho interior del bloque; `minWidth: 36` garantiza que
  el botón quepa en pantallas estrechas.
- Orden de tabulación: vista previa → reemplazar → eliminar → interruptor → «Generar casos de
  prueba» (el mismo de antes).

### 5.3 Lo que no cambia

Textos, roles y `aria-label`, textos de los tooltips (solo cambia su posición, D-5), colores de los iconos, validaciones (`validateFile`),
etiquetas de fase, botón «Cancelar», vista previa y comportamiento con `disabled`/`locked`. No se
toca `BaseCard` ni `GenerationPage`.

### 5.4 Decisiones

| # | Decisión | Origen |
|---|---|---|
| D-1 | Se reserva el alto del área de carga (una caja para ambos estados); no se fija el alto de la tarjeta. | Responsable, chat 2026-12-30 |
| D-2 | Con archivo, dos columnas ~90/10: datos a la izquierda y acciones a la derecha. | Responsable, chat 2026-12-30 |
| D-3 | Las tres acciones van apiladas en vertical (antes, en fila horizontal). | Responsable, chat 2026-12-30 |
| D-4 | Botones de 28 px con `sx={{ p: '2px' }}` para no estirar el bloque. | Implementación, sin objeción del responsable al revisar la rama |
| D-5 | Los tres tooltips de las acciones se abren a la derecha (`placement="right"`), para no tapar los botones apilados debajo. | Responsable, chat 2026-12-30, tras probar la rama en local |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | Una sola caja para los dos estados (`DocumentUploadCard.tsx:212-348`); con archivo, dos columnas ~90/10 y `IconButton` de 28 px (`sx={{ p: '2px' }}`); spans de los tooltips con `display: flex`; los tres `Tooltip` de acciones con `placement="right"` (D-5) |
| 2 | `frontend/src/features/generation/components/DocumentUploadCard.test.tsx` | 3 casos nuevos (`it.each` por acción, líneas 74-89) que afirman `data-popper-placement="right"` en los tooltips |
| 3 | `frontend/docs/issues/issue_d-34_altura_zona_carga_nueva_generacion.md` | Este issue (cabecera 🟡, D-5 y §13 con la evidencia) |

**No se toca**

- `frontend/src/shared/components/BaseCard.tsx` y `frontend/src/features/generation/pages/GenerationPage.tsx`.
- `frontend/src/features/generation/pages/GenerationPage.test.tsx` (se ejecuta sin cambios); los
  demás casos de `DocumentUploadCard.test.tsx` no se tocan.
- `LocalFilePreviewDialog`, `RecentExecutionsCard`, `useStartGeneration`, el resto de componentes y vistas.
- Backend, contrato, dependencias y configuración de Vite/Vitest/ESLint.

## 7. Pruebas

### 7.1 Automáticas (vitest + CI)

Comandos (desde `frontend/`):

```bash
npm run lint
npm run build
npm run test
npm run test:coverage
npm run perf:check
```

En este host (OneDrive) `npm run build` falla por el TypeScript 7 nativo de `node_modules/.bin/tsc`
(ver los issues anteriores): se usan `npx tsc6 -b --force` y `npx vite build`, y después
`npm run perf:check`. El build de CI (Ubuntu) sigue cubriendo `npm run build`.

- Se añaden 3 casos en `DocumentUploadCard.test.tsx` (un `it.each` por acción) que abren el tooltip
  con hover y afirman `data-popper-placement="right"` en el popper; los 30 casos previos no se
  tocan: quedan 33 en `DocumentUploadCard.test.tsx`, 11 en `GenerationPage.test.tsx` y 924 en la
  suite completa. La geometría sigue sin test unitario (jsdom no calcula layout): se comprueba en
  navegador. La cobertura global no debe bajar de los umbrales de `frontend/vitest.config.ts`.
- La prueba real de la geometría es la medición de §13.3 y el checklist manual de §7.2.

### 7.2 Checklist manual (navegador)

Backend local (`backend/venv/Scripts/python.exe -m ai_service.main`) y `npm run dev` en
`frontend/`; abrir `http://localhost:5173` y entrar a «Nueva generación».

1. Sin archivo: anotar la altura de la tarjeta y la posición del botón «Generar casos de prueba».
2. Subir un PDF, DOCX o TXT (con el botón o arrastrando): la tarjeta y el botón no se mueven; el
   bloque muestra icono de documento de 36 px, nombre, `EXT · tamaño` y, a la derecha, los tres
   iconos apilados (ojo verde, reemplazar azul, eliminar rojo).
3. Pulsar eliminar: vuelve la zona punteada con el mismo alto y el botón no se mueve.
4. Reemplazar el archivo y abrir la vista previa: siguen funcionando igual.
5. Pasar el cursor por cada uno de los tres iconos: el tooltip aparece a la derecha del icono y no
   tapa los otros dos botones, que se pueden pulsar con el tooltip abierto. En 390 px, si no cabe
   a la derecha, Popper lo voltea a la izquierda sin cubrir los botones apilados.
6. Intentar subir un formato no permitido: aparece el `Alert` de error debajo del bloque (el alto
   de la tarjeta crece por ese contenido; es esperado).
7. Arrancar una generación (`PIPELINE_STAGES=stub` o real): durante las fases, el botón «Cancelar»
   aparece a la derecha del envío sin cambiar el alto.
8. Repetir 1-3 en ancho estrecho (DevTools, 390 px): mismo comportamiento.
9. Consola sin errores y la vista de escritorio conserva la rejilla de dos tarjetas.

### 7.3 Orden de trabajo, commits y handoff

La ficha y la implementación van en la misma rama `issue_d-34` y la misma PR, en dos commits:
implementación (`6672c28`) y la ficha. El squash merge lo hace el responsable en la web; no hay
handoff a un tercero.

## 8. Decisiones abiertas

Ninguna: D-1..D-5 están fijadas en §5.4. Si más adelante se quieren botones más grandes o otra
proporción, va en un issue nuevo (ver §12).

## 9. Riesgos

- **Área de clic menor:** los botones pasan de 34 a 28 px (24 px de icono + 4 de padding). Cumple
  el mínimo de 24 px de WCAG 2.2 AA, pero es más pequeño que antes; con 34 px la columna mediría
  106 px y el bloque crecería ~17 px salvo reducir `py`.
- **Sin test unitario de geometría:** jsdom no calcula layout; una regresión futura en padding,
  gap o tamaño de icono no la detecta vitest. Quedan la medición manual y este registro.
- **Anchos muy estrechos:** por debajo de ~320 px el texto de la zona de arrastre puede partirse
  en dos líneas y ser ~22 px más alto que el bloque con archivo (a 390 px no ocurre). No se fuerza
  `minHeight`.
- **Alturas legítimas:** los `Alert` de error/aviso y el botón «Cancelar» siguen cambiando el alto
  (es contenido, no el intercambio de estados).
- **Nombres largos:** `noWrap` con `title` (como antes) evita que el nombre estire el bloque.
- **Tooltips:** los `span` pasan a `display: flex`; no cambian roles ni `aria-label`; los de las
  acciones se abren a la derecha (D-5) y Popper los voltea si no caben.

## 10. Criterios de cierre

- [x] Una sola caja para los dos estados; subir, reemplazar o quitar el archivo no cambia el alto
      de la tarjeta ni del bloque ni mueve el botón «Generar casos de prueba».
- [x] Con archivo, bloque en dos columnas ~90/10 con las tres acciones apiladas a la derecha y
      botones de 28 px.
- [x] Textos, `aria-label`, textos de los tooltips, colores, diálogo, validaciones y fases sin
      cambios; los tres tooltips de acciones se abren a la derecha sin tapar los otros botones
      (D-5).
- [x] `lint`, `tsc6`, tests (33 + 11, suite 924), cobertura y presupuesto en verde, con output
      real en §13.2 (histórico) y §13.5 (ajuste D-5).
- [x] Solo archivos de §6; sin backend, contrato, dependencias ni configuración.
- [x] Revisión visual del responsable en local (chat 2026-12-30: «para mí me parece correcto») y
      ficha actualizada en sitio; pendiente el squash merge de la PR.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `01d7542` (2026-12-30) |
|---|---|
| Tarjeta y estados de la zona de carga | `frontend/src/features/generation/components/DocumentUploadCard.tsx:188-195,212-273,275-319` |
| Fila del interruptor y del envío | `frontend/src/features/generation/components/DocumentUploadCard.tsx:330-360,362-386` |
| Errores y avisos de la tarjeta | `frontend/src/features/generation/components/DocumentUploadCard.tsx:196-200,324-328` |
| Caja de la tarjeta (sin alto fijo) | `frontend/src/shared/components/BaseCard.tsx:49-69,80-95` |
| Rejilla de «Nueva generación» | `frontend/src/features/generation/pages/GenerationPage.tsx:68-75,76-87` |
| Acciones del archivo | `frontend/src/features/generation/components/DocumentUploadCard.tsx:234-272` |
| Props y validación | `frontend/src/features/generation/components/DocumentUploadCard.tsx:34-63,69-76` |
| Tests existentes | `frontend/src/features/generation/components/DocumentUploadCard.test.tsx:48-72,74-102,185-246,293-391` |
| Antecedentes de flujo | `frontend/docs/issues/issue_d-31_nueva_generacion_aviso_cancelar.md`, `frontend/docs/issues/issue_d-32_chip_cancelando_estado.md` |

## 12. Pendientes para la serie (d-35+; NO en este issue)

- d-33 (🟡 en `issue_d-33`): navegación entre generaciones; sin relación.
- d-28 (🔲): atajos de teclado; sin relación.
- Botones de acción más grandes (34 px) o proporción distinta de columnas: si se pide, va en un
  issue nuevo; el siguiente libre es d-35.
- Reservar alto también para los estados con `Alert` de error o aviso: fuera de este issue.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2027-01-02): prueba local del responsable (2026-12-30, con el ajuste D-5 de §13.5) y revisión de cierre del agente en sesión; implementación mergeada en `main` con la PR #224 (`1f59920`, 2026-12-30) y la PR #225 (`b17edba`, 2026-12-30). Ver §13.6.

### 13.1 Contraste de §2 con el árbol vivo

Coincide con §2. `DocumentUploadCard.tsx` pasa de 390 a 418 líneas: la caja única queda en
`DocumentUploadCard.tsx:212-348` (columna de datos `DocumentUploadCard.tsx:258-277`, columna de
acciones `DocumentUploadCard.tsx:278-332`, zona de arrastre `DocumentUploadCard.tsx:335-346`); el
resto del archivo conserva sus líneas y los iconos de la fila de archivo pasan a la columna de
acciones sin cambiar textos ni atributos.

### 13.2 Evidencia de pruebas

```text
npm run lint                 exit 0, sin avisos
npx tsc6 -b --force          exit 0
npx vitest run DocumentUploadCard.test.tsx
                             Test Files 1 passed (1) · Tests 30 passed (30)
npx vitest run DocumentUploadCard.test.tsx GenerationPage.test.tsx
                             Test Files 2 passed (2) · Tests 41 passed (41)
npm run test:coverage -- --testTimeout=20000
                             Test Files 89 passed (89) · Tests 921 passed (921)
                             Statements 98.86 % (3412/3451) · Branches 96.78 % (2499/2582)
                             Functions 98.88 % (1060/1072) · Lines 99.32 % (2949/2969)
npx vite build               exit 0, built in 332 ms
npm run perf:check           inicial 224.6 kB gzip (≤ 250) · chunk más pesado 147.8 kB gzip (≤ 200)
                             Dentro del presupuesto.
```

### 13.3 Medición en el navegador

Chromium con el backend y Vite locales, archivo `historia_prueba.pdf` (2 KB), midiendo con
`getBoundingClientRect()`:

| Ancho | Estado | Tarjeta (alto px) | Bloque de carga (alto px) | Botón «Generar…» (top px) |
|---|---|---|---|---|
| 1440 | vacío | 422.4 | 155.9 | 516.0 |
| 1440 | con archivo | 422.4 | 155.9 | 516.0 |
| 1440 | tras eliminar | 422.4 | 155.9 | 516.0 |
| 800 | vacío y con archivo | 422.4 | 155.9 | 500.2 |
| 390 | vacío y con archivo | 449.8 | 155.9 | 559.6 |

Con archivo a 1440: columna de datos 636.6 px y columna de acciones 71.4 px (10 % del bloque de
748 px); los tres botones miden 28 px y la columna 88 px. Sobre `main`, el cálculo con los estilos
de §2 daba ~68 px (fila del archivo) frente a ~157 px (zona de arrastre): ~89 px de salto.

### 13.4 Alcance (`git show --stat` del commit de código)

```text
DocumentUploadCard.tsx | 242 +++++++++++++++++++++++++++++++--------------------
1 file changed, 135 insertions(+), 107 deletions(-)
```

Más este `.md` en el commit de documentación de la misma rama.

### 13.5 Revisión del agente y ajuste posterior: tooltips a la derecha (D-5, 2026-12-30)

**Pedido del responsable (chat 2026-12-30, tras probar la rama en local):** con los tres botones de
acción apilados, el tooltip se abría debajo del icono y tapaba los botones de abajo; pidió que en
esa tarjeta el tooltip aparezca a la derecha.

**Cambio en el árbol de trabajo (sin commit):**

- `DocumentUploadCard.tsx:290,304,318`: `placement="right"` en los tres `Tooltip` (vista previa,
  reemplazar, eliminar). No cambian textos, `aria-label`, roles ni el resto de la tarjeta; el
  archivo sigue en 418 líneas.
- `DocumentUploadCard.test.tsx:74-89`: 3 casos nuevos (`it.each` por acción) que abren el tooltip
  con hover y afirman `data-popper-placement="right"` en el popper; el archivo pasa de 459 a 476
  líneas.

**Evidencia (árbol de trabajo exportado con `tar` a una copia fuera de OneDrive, con
`node_modules` por junction; sin commit):**

```text
npm run lint                  exit 0, sin avisos
npm run build                 exit 0 (tsc -b + vite 8.4.4, 876 módulos, built in 258ms)
npx vitest run DocumentUploadCard.test.tsx
                              Test Files 1 passed (1) · Tests 33 passed (33)
npm run test -- --maxWorkers=3
                              Tests 924 passed (924)
npm run test:coverage -- --maxWorkers=3 --testTimeout=20000
                              Statements 98.86 % (3412/3451) · Branches 96.78 % (2499/2582)
                              Functions 98.88 % (1060/1072) · Lines 99.32 % (2949/2969)
npm run perf:check            inicial 224.6 kB gzip (≤ 250) · chunk más pesado 147.8 kB gzip (≤ 200)
                              Dentro del presupuesto.
```

Hashes y tamaños de los chunks del build nuevo: `index-BLp1nC-R.js` (47.09 kB, 16.47 kB gzip),
`generation-x_FW-plx.js` (31.13 kB, 9.94 kB gzip), `vendor-react-CX7guKTK.js` (310.39 kB),
`vendor-mui-BnviOgoY.js` (373.83 kB); los demás chunks lazy cambian en cascada por el compartido
(`traceability-DiteOdaj.js`, 147.8 kB gzip).

**Comprobación en navegador (Chromium sobre `dist` y un mock de `/api/v1/generations`):** a
1440 px, con `sample.txt` cargado, al pasar el cursor por cada icono el popper queda con
`data-popper-placement="right"`, empieza en el borde derecho del botón y `elementFromPoint` en el
centro de los otros dos botones devuelve esos botones (no el tooltip): se pueden pulsar con el
tooltip abierto. A 390 px, si no cabe a la derecha, Popper lo voltea a `left` (180-308 px) y los
otros dos botones siguen recibiendo el puntero.

Este bloque sustituye, para el estado actual de la rama, los recuentos de §13.2 (30/41/921,
históricos del commit `6672c28`): ahora son 33/44/924, con el mismo `lint`, cobertura y
presupuesto.

### 13.6 Revisión y cierre (2027-01-02)

El responsable revisó y probó d-34 en local el 2026-12-30 (chat: «para mi me parece correcto»),
pidió los tooltips a la derecha (§13.5) y la implementación quedó en `main` con la PR #224
(`1f59920`, 2026-12-30) y el ajuste en la PR #225 (`b17edba`, 2026-12-30). La revisión de cierre del
agente en sesión (2027-01-02) cotejó la ficha contra `main`: rigen §13.5 y el resto de §13; la
casilla de §10 que decía «pendiente el squash merge de la PR» quedó superada por esos merges (no se
toca). Este cierre es documental: cabecera a ✅ y §13; sin cambios de código. Límites que no
bloquean: los tooltips a la derecha se comprobaron con Chromium y un mock, no contra backend real;
los pendientes de §12 siguen fuera de este issue.
