# Issue d-26 — Nueva generación: quitar el aviso superior de «generación en curso»

> **Estado:** ✅ cerrado (2026-12-29): confirmado por el responsable en chat («ya está comprobado que sí funcionan correctamente»); implementación mergeada en `main` con la PR #197 (`0169738`); evidencia y cierre en §13.
> **Rama:** el `.md` y la implementación viven en `main`: la PR #186 (`1a28a60`, 2026-12-28) trajo
> los issues d-24 a d-29 y la PR #197 (`0169738`, 2026-12-29) la implementación de d-26; la rama de
> este cierre (`docs/cierre-d-13-d-24-a-d-29`) solo actualiza la documentación.
> **Numeración:** d-26. **NO consume** d-23 (🔲 redactado en `main`), d-24, d-25, d-27, d-28 ni d-29
> (redactados en esta misma tanda); el siguiente libre es d-30. Comprobado el 2026-12-28 en
> todas las ramas remotas y locales y en GitHub: no existía d-26.
> **Prioridad:** baja · **Depende de:** nada funcional · **Tipo:** frontend (`GenerationPage`
> sin el `Alert`; prop opcional `submitDisabledReason` en `DocumentUploadCard`; tests); sin
> backend, sin contrato, sin dependencias nuevas
> **Relacionado en GitHub:** **#182** (CLOSED, «Vista Nueva generación aviso parte superior»):
> al entrar a una nueva generación sale un aviso «Hay una generación en curso («…»). Podrás
> iniciar otra cuando termine.» que se considera redundante porque la tarjeta «Generaciones
> recientes» ya permite ir a ver el detalle.
> **Interpretación de #182 (2026-12-28):** se elimina el `Alert` superior de `GenerationPage`
> con su botón «Ver generación»; la información de la generación activa y el acceso a su
> detalle quedan en la tarjeta «Generaciones recientes» (fila activa con `StatusChip` y «Ver
> detalles»). Como el botón «Generar casos de prueba» sigue deshabilitado mientras hay una
> activa, el motivo pasa a un tooltip sobre el botón deshabilitado (sin texto visible nuevo);
> D-2 confirmada por el responsable en chat el 2026-12-28.
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `58ab92d` el
> 2026-12-28. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones:** D-1 fijada por #182 (quitar el aviso superior); D-2 confirmada por el
> responsable en chat el 2026-12-28 (motivo en tooltip del botón deshabilitado); D-3 el
> bloqueo del envío y la tarjeta de recientes no cambian; D-4 `Button` fuera, `Alert` se
> queda (lo usa `generation.notice`).

## 1. Qué hay que hacer (resumen ejecutivo)

En «Nueva generación» (`GenerationPage`), cuando hay una generación activa, la página pinta
arriba del contenido un `Alert` informativo:

> Hay una generación en curso («documento»). Podrás iniciar otra cuando termine.
> [Ver generación]

Esa misma información ya está en la tarjeta «Generaciones recientes» (`RecentExecutionsCard`),
que lista la generación activa con su `StatusChip` y un botón «Ver detalles» que abre su
seguimiento; además, la lista se refresca sola mientras hay una activa. El `Alert` es
redundante y se quita (junto con su botón).

Para no dejar sin explicación al botón «Generar casos de prueba» deshabilitado, se añade un
tooltip con el motivo sobre el botón (patrón ya usado en el botón «Cancelar» deshabilitado de
`ExecutionPage`): no añade texto visible a la página. Todo lo demás —bloqueo del envío,
tarjeta de recientes, avisos de error/arranque— sigue igual.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `58ab92d` el 2026-12-28.

### 2.1 El aviso superior y de dónde sale

- `GenerationPage` deduce si hay una generación activa de la lista de recientes:
  `runningExecution = recentExecutions.find(isActiveStatus)` (`GenerationPage.tsx:48-50`).
- Si existe, pinta el `Alert` `severity="info"` `variant="outlined"` con el texto «Hay una
  generación en curso («{runningExecution.documentName}»). Podrás iniciar otra cuando
  termine.» y la acción «Ver generación» que llama a `onOpenExecution(runningExecution.id)`
  (`GenerationPage.tsx:69-83`). Es el único uso de `Button` en la página (`:4`, `:75-77`).
- El mismo `runningExecution` se pasa como `submitDisabled={!!runningExecution || ...}` a
  `DocumentUploadCard` (`:112`), que deshabilita el envío (`DocumentUploadCard.tsx:52-54`,
  `:131-133`, `:334-345`).
- `Alert` también se usa para `generation.notice` (`GenerationPage.tsx:85-94`), que no se
  toca.

### 2.2 La tarjeta de recientes ya muestra la activa y su detalle

- `useRecentExecutions(3)` pide las últimas generaciones y **sondea mientras alguna siga
  activa** (`useRecentExecutions.ts:11-16`, `:17-29`); `GenerationPage` la monta con
  `RECENT_EXECUTIONS_LIMIT = 3` y `onViewDetails={onOpenExecution}` (`:14`, `:115-122`).
- `RecentExecutionsCard` pinta la lista (`RecentExecutionsCard.tsx:27-38`, `:84-123`): cada
  fila lleva el `StatusChip` del estado (`:111`) y el botón «Ver detalles»
  (`:112-119`, nombre accesible `Ver detalles de ${documentName}`) que llama a
  `onViewDetails(execution.id)`. La generación activa es siempre la más reciente mientras no
  se pueda iniciar otra.
- La tarjeta vacía/error/cargando tiene sus propios estados (`:45-83`).

### 2.3 Patrón de tooltip en botón deshabilitado (precedente en el repo)

- `ExecutionPage.tsx:159-177`: para explicar por qué «Cancelar» está deshabilitado usa
  `Tooltip` con `describeChild` + `span` que envuelve al `Button` deshabilitado (el comentario
  `:163` recuerda que un botón deshabilitado no emite eventos y el `span` sostiene el
  tooltip). Es exactamente el caso del envío bloqueado por generación en curso.

### 2.4 Tests que miran esto hoy

- `GenerationPage.test.tsx:116-134` («avisa de una generación en curso, bloquea el envío y
  permite abrirla»): con una reciente `in_progress`, espera el texto del aviso
  (`:124-126`), pulsa «Ver generación» (`:128-129`) y comprueba que el envío queda
  deshabilitado tras subir un archivo (`:131-133`). Este test se reescribe en §7.
- `GenerationPage.test.tsx:100` afirma el subtítulo de la página
  (`/La nueva generación aparecerá en/`); ese texto pertenece a d-27 y no se toca aquí.
- `DocumentUploadCard.test.tsx` no tiene hoy ningún caso de `submitDisabled` con motivo.
- `GenerationPage.tsx` importa `Button` solo para el aviso (`:4`, `:75-77`).

### 2.5 Restricciones del repo que la implementación debe respetar

- No dejar `Button` importado sin uso en `GenerationPage.tsx` (lint).
- No quitar el bloqueo del envío ni el `runningExecution`: sigue haciendo falta para
  `submitDisabled` (y para el motivo de D-2).
- `Alert` sigue importado en `GenerationPage.tsx` por `generation.notice`.
- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` y `perf:check` en verde.

## 3. Objetivos medibles

1. En «Nueva generación» con una generación activa ya no se renderiza el `Alert` «Hay una
   generación en curso…» ni el botón «Ver generación»: el texto y el botón no están en el DOM.
2. La tarjeta «Generaciones recientes» sigue listando la activa con su `StatusChip` y el botón
   «Ver detalles» abre su seguimiento (`onOpenExecution(id)`).
3. Tras elegir un archivo con una generación activa, «Generar casos de prueba» sigue
   deshabilitado; el botón deshabilitado explica el motivo mediante tooltip accesible (D-2).
4. Sin generación activa, o cuando la lista se está refrescando, nada cambia respecto a hoy
   (salvo que no existe el aviso).
5. Tests actualizados: `GenerationPage.test.tsx` reescrito (sin aviso, bloqueo, detalle desde
   la tarjeta) y `DocumentUploadCard.test.tsx` con el tooltip del motivo; comandos de §7.1 en
   verde.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/pages/GenerationPage.tsx`: eliminar el `Alert` y su
  `Button` (`:69-83`); retirar el import `Button` (`:4`); calcular el motivo del bloqueo a
  partir de `runningExecution` y pasarlo como `submitDisabledReason` a `DocumentUploadCard`.
- `frontend/src/features/generation/components/DocumentUploadCard.tsx`: nueva prop opcional
  `submitDisabledReason?: string`; con envío bloqueado por fuera (`submitDisabled && !locked`)
  y motivo presente, envolver el `Button` con `Tooltip title={…} describeChild` + `span`
  (patrón `ExecutionPage.tsx:159-177`).
- `frontend/src/features/generation/pages/GenerationPage.test.tsx` y
  `DocumentUploadCard.test.tsx`: tests de §7.1.
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- `RecentExecutionsCard.tsx`, `useRecentExecutions.ts`, `useStartGeneration.ts` y la lógica de
  subida/cancelación.
- `generation.notice` (`GenerationPage.tsx:85-94`), los avisos de error/validación y la vista
  previa local.
- Resultados y el trabajo de d-23 (que no toca esta vista).
- El subtítulo de la página (`GenerationPage.tsx:63-66`): lo trata d-27.
- Backend, contrato, dependencias.

## 5. Diseño

### 5.1 Quitar el aviso superior (D-1, D-3)

- Borrar el bloque `{runningExecution && (<Alert …>…</Alert>)}` de `GenerationPage.tsx:69-83`.
- Retirar el import `Button` de `GenerationPage.tsx:4` si queda sin uso (hoy solo lo usa esa
  acción). `Alert` se conserva por `generation.notice`.
- `runningExecution` (`:50`) se mantiene; se sigue usando para `submitDisabled` (`:112`) y
  para el motivo de D-2.

### 5.2 Motivo en el botón deshabilitado (D-2)

- `GenerationPage` calcula:

```tsx
const submitDisabledReason = runningExecution
  ? `Hay una generación en curso («${runningExecution.documentName}»). Podrás iniciar otra cuando termine.`
  : undefined;
```

  y lo pasa junto a `submitDisabled` (`GenerationPage.tsx:104-114`).
- En `DocumentUploadCard`:
  - Prop nueva opcional `submitDisabledReason?: string` (junto a `submitDisabled` en la
    interfaz `:52-54`).
  - `const blockedReason = submitDisabled && !locked ? submitDisabledReason : undefined;`
    (cuando `locked` hay fase de envío y el propio botón ya muestra «Subiendo documento…» /
    spinner; el motivo externo no aplica).
  - Si `blockedReason` existe, envolver el `Button` de envío con
    `<Tooltip title={blockedReason} describeChild><span>…</span></Tooltip>` como en
    `ExecutionPage.tsx:159-177`; el `span` debe conservar el `flex: 1` del botón dentro del
    `Box` flex de `:333` (p. ej. `Box component="span" sx={{ flex: 1, display: "flex" }}` y el
    `Button` con `sx={{ flex: 1 }}`). Sin `blockedReason`, el `Button` se renderiza igual que
    hoy (mismo DOM).
  - Sin cambios en `submitLabel`, `showSpinner`, `disabled={!canSubmit}` ni en «Cancelar».
- Accesibilidad: el tooltip es la explicación del botón deshabilitado; con ENTER/Espacio no
  se dispara nada porque sigue `disabled`. No se añade texto visible ni `Alert`.
- Nota: `isRefreshingRecent` (`GenerationPage.tsx:45`, `:112`) también bloquea el envío
  brevemente; sin `runningExecution` no hay motivo que mostrar (el bloqueo es transitorio).

### 5.3 Qué no cambia (D-3)

- El bloqueo del envío con una activa (`submitDisabled`), la tarjeta «Generaciones
  recientes» con su fila activa y «Ver detalles», el refresco en 0/2 s del hook, los avisos
  `generation.notice` y de error, y el resto de la página.

### 5.4 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se elimina el `Alert` «Hay una generación en curso…» y su botón «Ver generación» de `GenerationPage`; la información y el acceso quedan en «Generaciones recientes». | Fijada (issue #182) |
| D-2 | El botón «Generar casos de prueba» deshabilitado por generación en curso muestra el motivo en un `Tooltip` (mismo texto que el aviso, sin texto visible en la página), con `span` + `describeChild` como en `ExecutionPage.tsx:159-177`. | Fijada (responsable, chat 2026-12-28) |
| D-3 | Se conservan el bloqueo del envío, la tarjeta de recientes y todos los demás avisos de la vista. | Fijada (redacción, 2026-12-28) |
| D-4 | Se retira el import de `Button` de `GenerationPage` y se conserva `Alert` (lo usa `generation.notice`). | Fijada (redacción, 2026-12-28) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/pages/GenerationPage.tsx` | Quita el `Alert` con «Ver generación» (`:69-83`) y el import `Button` (`:4`); conserva `runningExecution` y calcula `submitDisabledReason` para `DocumentUploadCard` |
| 2 | `frontend/src/features/generation/components/DocumentUploadCard.tsx` | Prop opcional `submitDisabledReason`; `Tooltip` + `span` sobre el botón de envío cuando `submitDisabled && !locked` y hay motivo (`:52-54`, `:131-133`, `:333-345`) |
| 3 | `frontend/src/features/generation/pages/GenerationPage.test.tsx` | Reescribe el test del aviso (`:116-134`): sin aviso, bloqueo del envío, «Ver detalles» abre la activa; conserva las expectativas ajenas (p. ej. `:100`, que toca d-27) |
| 4 | `frontend/src/features/generation/components/DocumentUploadCard.test.tsx` | Caso nuevo: `submitDisabled` + `submitDisabledReason` muestra el motivo en tooltip y no cambia el resto; sin motivo, nada cambia |
| 5 | `frontend/docs/issues/issue_d-26_nueva_generacion_aviso_en_curso.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- `frontend/src/features/generation/components/RecentExecutionsCard.tsx`, `hooks/` y
  `services/` de generación.
- El subtítulo de la página (`GenerationPage.tsx:63-66`), que pertenece a d-27.
- `frontend/src/features/generation/pages/ExecutionPage.tsx` (se toma como patrón de tooltip,
  pero no se edita).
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

- `GenerationPage.test.tsx` (reescritura del caso de `:116-134`):
  - Con una reciente `in_progress`, **no** existe el texto `/Hay una generación en curso/` ni
    el botón `Ver generación`.
  - La tarjeta muestra la fila activa y `Ver detalles de en-curso.pdf` sigue llamando a
    `onOpenExecution('r1')`.
  - Tras subir un archivo, `Generar casos de prueba` está deshabilitado (mismo bloqueo que
    hoy).
  - No cambian los tests ajenos al aviso (subtítulo `:100`, envío con archivo, etc.).
- `DocumentUploadCard.test.tsx`:
  - `submitDisabled` con `submitDisabledReason="Hay una generación en curso…"`: el botón
    «Generar casos de prueba» está deshabilitado y al pasar el puntero por su contenedor
    aparece un `role="tooltip"` con el motivo (si el hover de MUI resulta frágil en jsdom,
    comprobar `aria-describedby` del `span`/botón tras el hover y el texto del tooltip).
  - `submitDisabled` sin motivo o sin `submitDisabled`: sin tooltip; el DOM es el de hoy.
  - `phase="uploading"` (locked) con `submitDisabledReason`: no muestra el tooltip del
    motivo; sigue mostrando «Subiendo documento…» y «Cancelar».
- Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts`.

### 7.2 Checklist manual (navegador)

1. Lanzar una generación (con backend local o mock) y volver a «Nueva generación»: **no** hay
   aviso superior ni botón «Ver generación»; la tarjeta «Generaciones recientes» muestra la
   generación activa con su chip y «Ver detalles» abre su seguimiento.
2. Elegir un archivo: «Generar casos de prueba» sigue deshabilitado; al pasar el ratón o
   enfocar con teclado se lee el motivo (tooltip) sin añadir texto visible a la página.
3. Pasado el bloqueo (la generación termina o se cancela), el envío se habilita solo sin
   recargar y el tooltip desaparece.
4. Durante el arranque de una generación (fases `checking`/`uploading`/`creating`) se ven las
   etiquetas y «Cancelar» como hoy; el motivo externo no aparece.
5. Errores de arranque y aviso `notice` siguen saliendo en su `Alert`; consola sin errores.
6. Comandos de §7.1 en verde; `perf:check` sin cambios.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issues-d-24-a-d-28` (este `.md`).
2. Crear la rama `issue_d-26` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-26_nueva_generacion_aviso_en_curso.md` e impleméntalo según su
tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-4. Al terminar
actualiza el issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los
comandos y del checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1, D-2, D-3 y D-4 están fijadas en §5.4. El responsable confirmó
en chat el 2026-12-28 el tooltip con el motivo sobre el botón «Generar casos de prueba»
deshabilitado (D-2).

## 9. Riesgos

- **Botón deshabilitado mudo:** con el aviso retirado, el motivo del bloqueo solo se ve en el
  tooltip (D-2); implementar el `span` + `describeChild` sin omitirlos.
- **Tooltip con botón deshabilitado:** MUI no dispara eventos en un `Button` `disabled`; hace
  falta el `span` contenedor (`ExecutionPage.tsx:159-177`). Si se envuelve siempre, cuidar el
  `flex: 1` para no mover el botón ni «Cancelar».
- **Imports:** quitar `Button` de `GenerationPage` (lint) y no tocar `Alert` (lo usa
  `generation.notice`).
- **Tests:** el caso actual de `GenerationPage.test.tsx:116-134` falla por diseño al quitar
  el aviso; se reescribe en el mismo commit. No tocar `:100` aquí (d-27).
- **Cobertura:** ramas nuevas (con/sin motivo, con/sin `submitDisabled`) cubiertas en §7.1.

## 10. Criterios de cierre

- [x] Sin `Alert` de generación en curso ni botón «Ver generación» en «Nueva generación»;
      ausencia confirmada en test.
- [x] La activa sigue visible en «Generaciones recientes» con «Ver detalles» funcional.
- [x] El envío sigue bloqueado con una activa y el botón deshabilitado muestra el motivo en
      tooltip (D-2); sin motivo o durante una subida no cambia nada.
- [x] Tests de §7.1 actualizados/nuevos; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); sin tocar recientes, hooks ni
      dependencias.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `58ab92d` (2026-12-28) |
|---|---|
| Página y aviso actual | `frontend/src/features/generation/pages/GenerationPage.tsx:4,14,45,48-50,69-94,104-122` |
| Tarjeta de recientes | `frontend/src/features/generation/components/RecentExecutionsCard.tsx:27-38,84-123` |
| Hook de recientes (sondeo) | `frontend/src/features/generation/hooks/useRecentExecutions.ts:11-16,17-29` |
| Tarjeta de subida | `frontend/src/features/generation/components/DocumentUploadCard.tsx:34-61,131-135,333-359,52-54` |
| Precedente de tooltip en deshabilitado | `frontend/src/features/generation/pages/ExecutionPage.tsx:159-177` |
| Tests | `GenerationPage.test.tsx:100,116-134` · `DocumentUploadCard.test.tsx:176-227` |
| Issue de GitHub | #182 (OPEN, «Vista Nueva generación aviso parte superior») |

## 12. Pendientes para la serie (d-30+; NO en este issue)

- Resto de la tanda: d-24 (colores de los iconos del archivo), d-25 (estado duplicado en el
  pipeline), d-27 (textos de descripción redundantes), d-28 (atajos de teclado de vista y
  tablas) y d-29 (aviso uniforme del tope de 100 en las tablas).
- Con D-2 confirmada, valorar en otra issue el mismo patrón de motivo para otros botones
  deshabilitados de la SPA que hoy no explican su bloqueo (hoy solo se cubre este envío).
- El siguiente número libre tras la tanda es d-30.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2026-12-29). Rama `issue_d-26`; mergeada en `main` con la PR #197 (`0169738`, 2026-12-29).

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2 (`frontend/src` no cambió entre `58ab92d` y `20b3a0d`, base de la rama). Sin
desviaciones respecto a §5.

**A consultar:** §7.2, punto 2, pide leer el motivo «al pasar el ratón o enfocar con teclado». Con el
patrón fijado en D-2 (`span` + `describeChild`, como en `ExecutionPage`) el tooltip solo sale con el ratón:
un botón `disabled` no recibe el foco y el `span` tampoco es enfocable. No se cambia sin decisión del
responsable; la alternativa sería `aria-disabled` en lugar de `disabled`.

### 13.2 Evidencia de pruebas

Con Node 24.24.0: con la 22.12 instalada en el equipo `jsdom` no arranca, tampoco en `main`. Por falta de
RAM, las dos suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 2 workers) unidos con
`--merge-reports`, y en parte de ellos con `--testTimeout=20000`: con el equipo cargado, algunos tests pasaban
por poco de los 5 s por defecto. Los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 85 passed (85) · Tests 853 passed (853)
npm run test:coverage   Test Files 85 passed (85) · Tests 853 passed (853)
                        Statements 98.81 % · Branches 96.85 % · Functions 98.92 % · Lines 99.27 %
npm run perf:check      inicial 224.3 kB gzip (≤ 250) · chunk más pesado 147.4 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×850 y 390×850, con las
respuestas de la API simuladas. No se probó contra un backend real.

| # | Resultado |
|---|---|
| 1 | ✔ Sin aviso ni «Ver generación»; la activa sale en recientes con su chip y «Ver detalles» abre su seguimiento |
| 2 | ◐ Deshabilitado y con el motivo al pasar el ratón, sin texto visible nuevo. **Con teclado no se lee** (ver §13.1) |
| 3 | ✔ Al terminar la generación el envío se habilita solo, sin recargar |
| 4 | ✔ Solo con los tests (fase `uploading`: etiqueta y «Cancelar» como antes, sin motivo) |
| 5 | ✔ `notice` y errores, solo con los tests. Consola sin errores |
| 6 | ✔ Ver §13.2. El botón conserva el ancho completo a 1366 y 390 px |

### 13.4 Revisión y cierre (2026-12-29)

El responsable confirmó en chat que el cambio funciona correctamente («ya está comprobado que sí
funcionan correctamente», 2026-12-29); la implementación ya estaba en `main` con la PR #197
(`0169738`, 2026-12-29). Este cierre es documental: cabecera a ✅ y §13; sin cambios de código.
Los pendientes de la serie siguen en §12 y no bloquean el cierre.

Citas históricas de §2/§5/§7 fuera de rango en `verify_refs.py` tras la implementación (no se reescriben):
`RecentExecutionsCard.tsx` tiene hoy 122 líneas (`:84-123` pedía 123) y `GenerationPage.tsx` 117 (`:104-122`
pedía 122).
