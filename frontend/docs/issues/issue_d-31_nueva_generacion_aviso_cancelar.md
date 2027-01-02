# Issue d-31 — Nueva generación: quitar el aviso superior al cancelar el arranque

> **Estado:** ✅ cerrado (2027-01-02): revisado y probado en local por el responsable (2026-12-30, chat: «ya esta ya funciona como se desa») y mergeado en `main` con la PR #220 (`01d7542`, 2026-12-30); evidencia en §13 y cierre en §13.5.
> **Rama:** el `.md` se redactó en la rama `docs/issue-d-31` (PR #216, base `origin/main` `a3b0798`, 2026-12-30); la implementación va en la rama `issue_d-31`, creada desde `main` tras ese merge y mergeada en `main` con la PR #220 (`01d7542`, 2026-12-30). La rama de este cierre (`docs/cierre-d-31-a-d-34`) solo actualiza la documentación.
> **Numeración:** d-31. **NO consume** d-28 (🔲 redactado en `main`, atajos de teclado: ramas
> separadas); el siguiente libre es d-32. Comprobado el 2026-12-30 en todas las ramas remotas y
> locales y en GitHub: no existía d-31.
> **Prioridad:** baja · **Depende de:** nada funcional (independiente de d-28 🔲: toca
> `DocumentUploadCard` y no el aviso de `GenerationPage`) · **Tipo:** frontend (dejar de emitir
> los avisos neutros de cancelación en `useStartGeneration`; pasar las advertencias a `Snackbar`
> en `GenerationPage`; tests); sin backend, sin contrato, sin dependencias nuevas
> **Relacionado en GitHub:** **#208** (CLOSED el 2026-12-30 por la PR #220, «Cuando se cancela una generación sale una alert en
> la vista de 'Nueva generación' eliminar»): al cancelar el arranque de una generación en
> «Nueva generación» sale arriba un `Alert` con el aviso de la cancelación y se pide quitarlo
> (mismo tratamiento que #182 en d-26 para el aviso de «generación en curso»).
> **Interpretación de #208 (2026-12-30):** el aviso que sale al cancelar es el `Alert` superior
> de `GenerationPage`, alimentado por `generation.notice` (`GenerationPage.tsx:67-76`), que
> `useStartGeneration` emite con los textos neutros «Carga cancelada.» y «Cancelada. No se
> guardó nada.» (`useStartGeneration.ts:30-34`). El responsable confirmó en chat el 2026-12-30
> que el que vio es literalmente «Cancelada. No se guardó nada.», al pulsar «Cancelar» en la
> tarjeta «Nueva generación» de la vista «Nueva generación» (es `NOTICE_NOTHING_SAVED`,
> `useStartGeneration.ts:31-34`). Se retiran los dos avisos neutros: cancelar en el camino
> normal deja de mostrar ningún aviso. Se conservan las tres **advertencias**
> (`severity="warning"`), que solo salen si la cancelación deja un efecto que la vista no
> muestra por sí sola (generación ya registrada en el servidor, documento que no se pudo
> limpiar, registro sin confirmar); por decisión del responsable (chat 2026-12-30) dejan de
> pintarse como `Alert` inline arriba y pasan a mostrarse como aviso flotante (`Snackbar` +
> `Alert variant="filled"`, como el de la descarga), el patrón que ya usan las demás vistas. La
> alternativa de quitarlas también queda como O-1 (§8).
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `a3b0798` el
> 2026-12-30. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones:** D-1 fijada por #208 (quitar el aviso al cancelar el arranque); D-2..D-4
> propuestas de redacción (2026-12-30; confirmar al revisar el `.md`): el hook deja de emitir
> los avisos neutros, las tres advertencias pasan a `Snackbar` con `Alert` filled (se quita el
> `Alert` inline de `GenerationPage`) y la limpieza no cambia. O-1 abierta en §8 con
> recomendación.

## 1. Qué hay que hacer (resumen ejecutivo)

En «Nueva generación» (`GenerationPage`), al pulsar «Cancelar» durante el arranque de una
generación (fases «Comprobando documento…», «Subiendo documento…», «Creando ejecución…» o
mientras se espera la decisión del modal de reutilización), la página pinta arriba un `Alert`
informativo con «Carga cancelada.» y, en cuanto termina la limpieza, «Cancelada. No se guardó
nada.».

Ese aviso es el mismo `Alert` superior que en d-26 dejó de mostrar «Hay una generación en
curso…» (`GenerationPage.tsx:67-76`) y es el que el responsable pide eliminar en #208. Cancelar
es una acción del propio usuario: el formulario se desbloquea, el botón vuelve a «Generar
casos de prueba», «Cancelar» desaparece y el archivo sigue elegido, así que el aviso neutro
sobra.

Se dejan de emitir los dos avisos neutros en `useStartGeneration` (`NOTICE_CANCELLED` y
`NOTICE_NOTHING_SAVED`). Se conservan las tres **advertencias** de la cancelación (generación ya
registrada en el servidor, documento que no se pudo limpiar, registro sin confirmar), que solo
aparecen cuando la cancelación tiene un efecto que la vista no muestra por sí sola; en
`GenerationPage` dejan de pintarse como `Alert` inline arriba y pasan a mostrarse con el aviso
flotante (`Snackbar` abajo-centro + `Alert variant="filled"`) que ya usan Documentos, Historial,
Resultados y la vista de la generación —el mismo de «Descarga iniciada: …».

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `a3b0798` el 2026-12-30.

### 2.1 El `Alert` superior y de dónde sale

- `GenerationPage` monta `useStartGeneration(refreshRecent, refreshRecent)`
  (`frontend/src/features/generation/pages/GenerationPage.tsx:45`) y, si `generation.notice`
  existe, pinta encima de la rejilla un `Alert` `variant="outlined"` con su `severity`, el
  mensaje y botón de cierre (`onClose={generation.dismissNotice}`) en `:67-76`. Es el mismo
  sitio donde vivía el aviso de «generación en curso» que retiró d-26 (`Alert` importado en
  `:2`).
- `useStartGeneration` expone `notice: StartNotice | undefined` y `dismissNotice`
  (`frontend/src/features/generation/hooks/useStartGeneration.ts:24-28`, `:130`, `:280`,
  `:284-296`); `StartNotice` es `{ severity: "info" | "warning"; message: string }`.
- Los cinco textos que el hook puede poner en `notice` están en `:30-47`:
  - `:30` `NOTICE_CANCELLED` — `info` «Carga cancelada.»
  - `:31-34` `NOTICE_NOTHING_SAVED` — `info` «Cancelada. No se guardó nada.»
  - `:35-39` `NOTICE_ALREADY_REGISTERED` — `warning` «La ejecución ya se había registrado y
    continúa en el servidor; aparecerá en Recientes.»
  - `:40-43` `NOTICE_CLEANUP_FAILED` — `warning` «Cancelada, pero no se pudo limpiar el
    documento.»
  - `:44-47` `NOTICE_UNCONFIRMED` — `warning` «Cancelada, pero no se pudo confirmar si la
    generación se registró.»

### 2.2 Cuándo se pinta cada uno al cancelar

- «Cancelar» llama a `cancel()` (`useStartGeneration.ts:270-275`), que pasa `phase` a
  `cancelling` y aborta el `AbortController`; el aborto desemboca en `handleAbort`
  (`:201-205`):
  - `decided` (ya se respondió el modal de reutilización) → `handleReuseCancelled` (`:159-172`):
    pone `NOTICE_CANCELLED` y, tras `checkRegistered` (`:90-97`), `NOTICE_NOTHING_SAVED`
    (`nothing`), `NOTICE_ALREADY_REGISTERED` (`registered`) o `NOTICE_UNCONFIRMED`
    (`unconfirmed`).
  - `untouched` (aún no se ha subido nada) → `NOTICE_NOTHING_SAVED` (`:203`).
  - en otro caso → `handleCancelled` (`:140-157`): pone `NOTICE_CANCELLED` y, tras
    `cleanupDocument` (`:74-84`), `NOTICE_NOTHING_SAVED` (`deleted`),
    `NOTICE_ALREADY_REGISTERED` (`registered`, con `onRegisteredAfterCancel`) o
    `NOTICE_CLEANUP_FAILED` (`failed`).
- En el uso normal se ve el aviso neutro: cancelar en `uploading` (sin `documentId` aún) deja
  «Carga cancelada.» (`:143` corta); cancelar en `checking` o en el modal deja «Cancelada. No
  se guardó nada.»; cancelar en `creating` o tras subir deja «Carga cancelada.» y luego
  «Cancelada. No se guardó nada.» cuando la limpieza borra el documento.
- Las tres advertencias solo salen en carreras o fallos: la generación llegó a registrarse
  antes del aborto, la limpieza no pudo borrar el documento o no se pudo comprobar si se
  registró.

### 2.3 Por qué el aviso neutro sobra (lo que la vista ya muestra)

- Al abortar, `cancel()` deja `phase` en `cancelling` y la promesa de `start` vuelve a `idle`
  en su `finally` (`useStartGeneration.ts:263`). Con `phase` en `idle`, `DocumentUploadCard`
  vuelve a mostrar «Generar casos de prueba» y esconde «Cancelar»
  (`frontend/src/features/generation/components/DocumentUploadCard.tsx:107-114`), y el archivo
  elegido sigue en el estado de `GenerationPage` (cancelar no lo limpia).
- La limpieza del documento corre en segundo plano (`void cleanupDocument(...)`,
  `useStartGeneration.ts:144`) y no bloquea el formulario (decisión D-4 de d-02): el
  desbloqueo ocurre al abortar, no al terminar la limpieza.
- Si la generación llegó a registrarse, `onRegisteredAfterCancel` recarga «Generaciones
  recientes» (`GenerationPage.tsx:40-45`, `:98-105`) y la fila activa aparece allí.

### 2.4 Tests que fijan esto hoy

- `frontend/src/features/generation/hooks/useStartGeneration.test.ts`:
  - `:218-239` («cancelar durante la subida…») afirma `notice` `info` «Carga cancelada.»
    (`:236`).
  - `:241-272` («cancelar tras subir y borrar…») afirma `notice` `info` «Cancelada. No se
    guardó nada.» (`:258-263`) y `dismissNotice` (`:268-271`).
  - `:274-300` y `:302-322` afirman la advertencia `NOTICE_ALREADY_REGISTERED` (también por
    `DOCUMENT_IN_USE`).
  - `:324-347` afirma la advertencia `NOTICE_CLEANUP_FAILED`.
  - `:349-373` afirma `NOTICE_NOTHING_SAVED` cuando la creación resuelve después de cancelar
    (`:369-371`).
  - `:386` declara `nothingSaved` (`info`) y lo usan `:455`, `:480` y `:580`.
  - `:496-517` (`it.each` de tres filas) afirma `info` / «No se guardó nada» para la fila «no
    se registró» (`:498`) y `warning` para las otras dos.
- `frontend/src/features/generation/pages/GenerationPage.test.tsx:184-196` afirma el `Alert`
  de una advertencia («Aviso de arranque») y su botón «Close» → `dismissNotice`; `:24` tipa el
  mock `notice` como `{ severity: 'info' | 'warning'; message: string }`.
- No hay más literales «Carga cancelada.» ni «No se guardó nada.» en `frontend/src/` (grep).

### 2.5 Restricciones del repo que la implementación debe respetar

- `GenerationPage.tsx` cambia solo el bloque del aviso: se quita el `Alert` inline (`:67-76`) y
  entra el `Snackbar` con `Alert variant="filled"` (§5.2); el import `Alert` (`:2`) se conserva
  y se añade `Snackbar`. No se toca ningún otro elemento de la página ni sus estilos.
- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` (umbrales globales
  95/90/95/95 en `frontend/vitest.config.ts:22-27`) y `perf:check` en verde.
- No queda ninguna constante ni `setNotice` sin uso (lint) ni `StartNotice.severity` con
  `info` si se estrecha a `"warning"` (D-3).
- La limpieza (`cleanupDocument`, `checkRegistered`) y `onRegisteredAfterCancel` no cambian:
  los tests de `listByDoc`/`deleteDoc` siguen verdes sin tocar sus asserts.

## 3. Objetivos medibles

1. Cancelar el arranque en el camino normal (checking, modal de reutilización, uploading o
   creating con limpieza correcta) no pinta ningún `Alert` en «Nueva generación»: los
   literales «Carga cancelada.» y «Cancelada. No se guardó nada.» no existen en `src/` y
   `notice` queda `undefined` en esos casos.
2. Las tres advertencias siguen emitiéndose y, cuando ocurren, se pintan como aviso flotante
   (`Snackbar` abajo-centro + `Alert variant="filled"` en ámbar, 8 s) con su botón de cerrar
   (`dismissNotice`), igual que el resto de vistas; ya no hay `Alert` inline arriba.
3. La limpieza del documento y la comprobación de registro tras cancelar se comportan igual
   (mismas llamadas `listByDoc`/`deleteDoc`, mismos `onRegisteredAfterCancel`).
4. Tests de §7.1 adaptados; comandos de §7.1 en verde con output real en §13.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/hooks/useStartGeneration.ts`: borrar `NOTICE_CANCELLED`
  (`:30`) y `NOTICE_NOTHING_SAVED` (`:31-34`) y los `setNotice` que los usan (`:142`, `:147`,
  `:161`, `:165`, `:203`); ajustar `handleAbort` (`:201-205`), `handleCancelled` (`:140-157`) y
  `handleReuseCancelled` (`:159-172`); estrechar `StartNotice.severity` a `"warning"` (`:24-28`).
- `frontend/src/features/generation/hooks/useStartGeneration.test.ts`: adaptar los casos que
  enumera §7.1.
- `frontend/src/features/generation/pages/GenerationPage.tsx`: cambiar el `Alert` inline
  (`:67-76`) por un `<Snackbar>` abajo-centro con `<Alert variant="filled">` (§5.2); añadir el
  import `Snackbar` y quitar el `sx={{ mb: 3 }}` del `Alert` actual.
- `frontend/src/features/generation/pages/GenerationPage.test.tsx`: tipo del mock `notice`
  (`:24`) a `{ severity: 'warning'; message: string } | undefined`; `:184-196` pasa a afirmar
  el `Alert` filled dentro del `Snackbar` y su cierre.
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- `frontend/src/features/generation/components/DocumentUploadCard.tsx` y su test (su prop
  `notice` no la usa `GenerationPage`), y el texto/fase del botón «Cancelar»/«Cancelando…».
- La cancelación de una generación ya en ejecución desde Historial o Resultados
  (`ConfirmCancelGenerationDialog` y los avisos `CancelOutcome` de esas vistas): es otra
  acción y otro aviso, fuera de #208.
- La limpieza `cleanupDocument`, `checkRegistered`, `generationService`, `documentService` y
  `onRegisteredAfterCancel`.
- Los avisos de error de arranque (`error`), los de `RecentExecutionsCard` y el resto de
  `Alert` del repo.
- Backend, contrato, dependencias y configuración.
- d-28 (atajos de teclado; ramas separadas).

## 5. Diseño

### 5.1 El hook deja de emitir los avisos neutros (D-1, D-2)

En `useStartGeneration.ts`:

- Borrar las constantes `NOTICE_CANCELLED` (`:30`) y `NOTICE_NOTHING_SAVED` (`:31-34`).
- `StartNotice` (`:24-28`): `severity: "warning"` y comentario acorde (solo quedan las tres
  advertencias). `notice` y `dismissNotice` siguen en el valor de retorno (`:284-296`).
- `handleCancelled` (`:140-157`): quitar `setNotice(NOTICE_CANCELLED)` (`:142`); en el `.then`
  de `cleanupDocument`: `deleted` → no hacer nada; `registered` →
  `setNotice(NOTICE_ALREADY_REGISTERED)` y `onRegisteredAfterCancel?.()`; `failed` →
  `setNotice(NOTICE_CLEANUP_FAILED)`.
- `handleReuseCancelled` (`:159-172`): quitar `setNotice(NOTICE_CANCELLED)` (`:161`);
  `nothing` → no hacer nada; `registered` / `unconfirmed` → `setNotice(...)` como hoy.
- `handleAbort` (`:201-205`) queda:

  ```ts
  const handleAbort = () => {
      if (decided) void handleReuseCancelled(attempt, decided);
      else if (!untouched) handleCancelled(attempt, documentIdRef.current);
  };
  ```

  (cancelar antes de subir —`untouched`— ya no emite aviso).
- `setNotice(undefined)` al iniciar (`:208`) y el guard `attemptRef` (`:145`, `:163`) se
  conservan tal cual: el aviso de un arranque anterior no pisa el siguiente.

### 5.2 Las advertencias pasan al aviso flotante de las demás vistas (D-3)

Hoy `GenerationPage` pinta el aviso como `Alert` inline arriba del contenido (`:67-76`). Las
demás vistas ya usan el patrón de aviso flotante: `Snackbar` abajo-centro con
`<Alert variant="filled">` (`frontend/src/features/documents/pages/DocumentsPage.tsx:247-257`,
`frontend/src/features/generation/pages/GenerationsPage.tsx:303-313`,
`frontend/src/features/history/pages/HistoryPage.tsx:243-258`,
`frontend/src/features/generation/pages/ExecutionPage.tsx:503-513`; es el mismo de «Descarga
iniciada: …»). Las tres advertencias pasan a ese patrón y el `Alert` inline desaparece:

```tsx
{generation.notice && (
    <Snackbar
        open
        autoHideDuration={8000}
        onClose={(_, reason) => reason !== 'clickaway' && generation.dismissNotice()}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
        <Alert
            severity={generation.notice.severity}
            variant="filled"
            onClose={generation.dismissNotice}
        >
            {generation.notice.message}
        </Alert>
    </Snackbar>
)}
```

- Va al final del `Container` (después de `ReuseRequirementsDialog`), como en
  `DocumentsPage.tsx:247-257`; desaparece el bloque de `:67-76` y su `sx={{ mb: 3 }}`.
- `autoHideDuration={8000}` (como los avisos no `success` de `DocumentsPage.tsx:249`);
  `clickaway` no lo cierra, igual que el resto de vistas.
- `severity` se toma de `generation.notice.severity` (`"warning"` tras §5.1) y
  `variant="filled"` lo pinta en ámbar; no hay colores nuevos ni cambios de tema.
- Imports en `GenerationPage.tsx`: se añade `Snackbar` (`@mui/material/Snackbar`); el de `Alert`
  (`:2`) se conserva.
- `dismissNotice` no cambia: lo llaman el `onClose` del `Alert` (botón Close) y el del
  `Snackbar` (timeout o Escape).

### 5.3 Lo que no cambia (D-4)

- La fase `cancelling`, la etiqueta «Cancelando…», el `AbortController`, `cleanupDocument`,
  `checkRegistered`, `onRegisteredAfterCancel` e `isCreating` igual que hoy.
- `DocumentUploadCard` y `RecentExecutionsCard` no cambian.
- Los avisos de las demás vistas (`Snackbar` de Documentos, Historial, Resultados y Ejecución)
  no se tocan.

### 5.4 Efecto visible por situación

| Situación al pulsar «Cancelar» | Antes se veía | Después |
|---|---|---|
| En `checking` (comprobando) | `info` «Cancelada. No se guardó nada.» | nada |
| Esperando en el modal de reutilización | `info` «Carga cancelada.» → «Cancelada. No se guardó nada.» | nada |
| En `uploading` | `info` «Carga cancelada.» | nada |
| En `creating` y `cleanupDocument` → `deleted` | `info` «Carga cancelada.» → «Cancelada. No se guardó nada.» | nada |
| En `creating` y `cleanupDocument` → `registered` | «Carga cancelada.» → `warning` «La ejecución ya se había registrado…» | mismo `warning`, ahora en `Snackbar` |
| En `creating` y `cleanupDocument` → `failed` | «Carga cancelada.» → `warning` «Cancelada, pero no se pudo limpiar…» | mismo `warning`, ahora en `Snackbar` |
| Tras responder el modal y crear, el registro no se confirma | «Carga cancelada.» → `warning` «…no se pudo confirmar…» | mismo `warning`, ahora en `Snackbar` |

### 5.5 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | Se quita el aviso superior que «Nueva generación» muestra al cancelar el arranque en el camino normal: los `Alert` info «Carga cancelada.» y «Cancelada. No se guardó nada.» dejan de verse y de emitirse. | Fijada (issue #208) |
| D-2 | El cambio va en el hook: `useStartGeneration` deja de emitir los avisos neutros (se borran sus dos constantes y sus `setNotice`), en vez de filtrar en la página. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-3 | `StartNotice.severity` se estrecha a `"warning"`; las tres advertencias se conservan y pasan de `Alert` inline a aviso flotante con el patrón de las demás vistas (`Snackbar` abajo-centro + `Alert variant="filled"`, 8 s, cierre con `dismissNotice`). | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |
| D-4 | La limpieza best-effort (`cleanupDocument`), la comprobación (`checkRegistered`), `onRegisteredAfterCancel` y la fase de cancelación no cambian. | Propuesta de redacción (2026-12-30; confirmar al revisar el `.md`) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/hooks/useStartGeneration.ts` | Borra `NOTICE_CANCELLED` (`:30`) y `NOTICE_NOTHING_SAVED` (`:31-34`) y sus `setNotice` (`:142`, `:147`, `:161`, `:165`, `:203`); `handleAbort` sin la rama `untouched` (`:201-205`); `StartNotice.severity` a `"warning"` (`:24-28`) |
| 2 | `frontend/src/features/generation/hooks/useStartGeneration.test.ts` | Adapta las expectativas de §7.1: los casos `info` pasan a `notice === undefined`, las advertencias siguen, `dismissNotice` se comprueba sobre una advertencia |
| 3 | `frontend/src/features/generation/pages/GenerationPage.tsx` | Cambia el `Alert` inline (`:67-76`) por un `Snackbar` abajo-centro con `Alert variant="filled"` (§5.2); añade el import `Snackbar`; quita `sx={{ mb: 3 }}` |
| 4 | `frontend/src/features/generation/pages/GenerationPage.test.tsx` | Tipo del mock `notice` (`:24`) a `{ severity: 'warning'; message: string }` o `undefined`; `:184-196` afirma el `Alert` filled dentro del `Snackbar` y su cierre |
| 5 | `frontend/docs/issues/issue_d-31_nueva_generacion_aviso_cancelar.md` | Este issue (cabecera 🟡 y §13 al implementar) |

**No se toca**

- `frontend/src/features/generation/components/DocumentUploadCard.tsx` y
  `DocumentUploadCard.test.tsx`, `RecentExecutionsCard.tsx`, `ConfirmCancelGenerationDialog.tsx`.
- `frontend/src/features/generation/hooks/useRecentExecutions.ts`,
  `frontend/src/features/generation/services/generationService.ts` y `documentService.ts`.
- Las demás vistas y sus avisos (`Snackbar` de Documentos, Historial, Resultados y Ejecución).
- Backend, `frontend/package.json`/`package-lock.json`, configuración de Vite/Vitest/ESLint.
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

`useStartGeneration.test.ts`:

- `:218-239` («cancelar durante la subida…»): renombrar a «cancelar durante la subida no
  muestra aviso y no intenta limpiar»; `:236` → `expect(result.current.notice).toBeUndefined()`;
  se conservan `listByDoc` no llamado y `phase` `idle`.
- `:241-272` («cancelar tras subir y borrar el documento…»): renombrar a «cancelar tras subir
  borra el documento y no muestra aviso»; sustituir las expectativas `:258-263` por
  `expect(result.current.notice).toBeUndefined()` (tras esperar `deleteDoc`); conservar
  `listByDoc('doc-1')` y `deleteDoc('doc-1')`; el bloque `dismissNotice` (`:268-271`) se mueve
  al caso de limpieza fallida.
- `:274-300` y `:302-322`: sin cambios (advertencias `warning`).
- `:324-347` («avisa cuando la limpieza del documento falla»): añadir tras `:341-346`
  `act(() => result.current.dismissNotice())` y
  `expect(result.current.notice).toBeUndefined()`.
- `:349-373`: cambiar `:369-371` por `expect(result.current.notice).toBeUndefined()`.
- `:386`: borrar `const nothingSaved`.
- `:449-464` y `:466-483`: cambiar `notice: nothingSaved` por `notice: undefined` en las dos
  expectativas `toMatchObject`.
- `:496-517` (`it.each` de tres filas): la fila «no se registró» pasa a esperar
  `notice === undefined` (p. ej. mensaje esperado `null` y rama `if` en el cuerpo); «llegó a
  registrarse» y «no se pudo confirmar» siguen con `warning` y su texto; se conservan
  `onRegistered` (1/0/1), `listByDoc('doc-origen')` y `deleteDoc` no llamado.
- `:519-540`: sin cambios de expectativa (`notice` sigue `undefined`); mantiene el guard
  `attemptRef` para las advertencias.
- `:573-583`: cambiar `notice: nothingSaved` por `notice: undefined`.
- `:209-216` («cancelar sin arranque en curso…»): sin cambios.

`GenerationPage.test.tsx`:

- `:24`: tipo del mock `notice` a `{ severity: 'warning'; message: string } | undefined`.
- `:184-196`: adaptar al patrón nuevo: el texto «Aviso de arranque» sigue dentro de
  `.MuiAlert-root`, ahora con la clase `MuiAlert-filled` y dentro de `.MuiSnackbar-root` (como
  `GenerationsPage.test.tsx:66-69`, `closeSnackbar`, y `HistoryPage.test.tsx:554` con
  `MuiAlert-colorWarning`); el botón «Close» del `Alert` sigue llamando a `dismissNotice`.
- Nuevo, en el mismo bloque: con `notice` `undefined` no se renderiza `Snackbar` ni `Alert`.

Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts`.

### 7.2 Checklist manual (navegador)

1. Con backend local o mock, elegir un archivo, pulsar «Generar casos de prueba» y cancelar
   durante «Subiendo documento…» (throttling lento): **no** aparece ningún aviso (ni `Alert`
   ni `Snackbar`); el formulario se libera, el botón vuelve a «Generar casos de prueba»,
   «Cancelar» desaparece y el archivo sigue elegido.
2. Cancelar durante «Comprobando documento…» o en el modal de reutilización: sin aviso; el
   modal se cierra y se puede reintentar con el mismo archivo.
3. Cancelar durante «Creando ejecución…» con la generación ya registrada (red lenta en el
   `POST /generations`): sale la advertencia como `Snackbar` abajo-centro en ámbar (`Alert`
   filled), se puede cerrar con su X y se va sola a los 8 s; la fila activa aparece en
   «Generaciones recientes».
4. Cancelar tras la subida y esperar: sin aviso; en Network siguen viéndose el `GET` de
   comprobación y el `DELETE /documents/{id}` de limpieza.
5. Los errores de arranque y el aviso de error de «Generaciones recientes» siguen igual (esos
   son `Alert` inline de error, no avisos flotantes).
6. Consola sin errores; repetir con el mismo archivo funciona.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issue-d-31` (este `.md`).
2. Crear la rama `issue_d-31` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-31_nueva_generacion_aviso_cancelar.md` e impleméntalo según su
tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-4 (O-1 recomendada:
conservar las advertencias). Al terminar actualiza el issue en sitio (cabecera a 🟡, checklist
§10, §13 con el output real de los comandos y del checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones bloqueantes; D-1..D-4 están en §5.5. Queda una alternativa con recomendación:

- **O-1 — ¿Se quitan también las tres advertencias (`warning`) de la cancelación?**
  Recomendado: **no**. Solo se retiran los avisos neutros que salen en el camino normal (D-1);
  las advertencias informan de efectos que la vista no muestra por sí sola (generación que
  sigue en el servidor, documento que no se pudo borrar, registro sin confirmar) y solo salen
  en carreras o fallos; con D-3 pasan a un `Snackbar` discreto. Si el responsable prefiere
  silencio total, se amplía este issue antes de implementar: se borra el bloque `Snackbar` +
  `Alert` de §5.2 (y el import `Snackbar`; el import `Alert` de `:2` se iría también),
  `notice` y `dismissNotice` en el hook y los tests de advertencia.
  - Textos que se retiran: «Carga cancelada.» y «Cancelada. No se guardó nada.».
  - Textos que se conservan: «La ejecución ya se había registrado y continúa en el servidor;
    aparecerá en Recientes.», «Cancelada, pero no se pudo limpiar el documento.» y «Cancelada,
    pero no se pudo confirmar si la generación se registró.».

## 9. Riesgos

- **Cancelar sin confirmación visible:** con D-1, cancelar en el camino normal no deja texto
  nuevo; la señal es que «Cancelar» desaparece, el botón vuelve a «Generar casos de prueba» y
  el archivo sigue elegido (D-5 de d-02). No añadir otro aviso por esto.
- **Aviso intermedio durante la limpieza:** `NOTICE_CANCELLED` también se veía mientras
  corría `cleanupDocument`; al quitarlo, entre el aborto y el resultado de la limpieza no hay
  texto. El formulario ya queda libre al abortar (D-4 de d-02) y la limpieza no bloquea, así
  que no cambia la espera.
- **Tests:** los casos de §2.4 que afirman los literales `info` fallan por diseño; se adaptan
  en el mismo commit (lista en §7.1). No tocar los que afirman advertencias ni los de
  `listByDoc`/`deleteDoc`.
- **Aviso flotante que se va solo:** el `Snackbar` se cierra a los 8 s o con su X, como los de
  las demás vistas; es informativo y el efecto ya ocurrió (generación que sigue, documento que
  queda). No cambiar `autoHideDuration`, `anchorOrigin` ni `variant` sin pedirlo.
- **El `Snackbar` se monta en un portal:** los tests de la página lo encuentran con `screen`
  (como en `GenerationsPage.test.tsx:66-69`); no usar `within(container)` para buscarlo.
- **Cobertura:** al borrar dos constantes y sus ramas no se deben bajar los umbrales globales
  (`frontend/vitest.config.ts:22-27`, 95/90/95/95); `dismissNotice` debe seguir teniendo test
  (se comprueba en el caso de limpieza fallida, §7.1).
- **Tipo `StartNotice`:** si se estrecha `severity` a `"warning"` (D-3), actualizar el tipo del
  mock en `GenerationPage.test.tsx:24`; no hay otro consumidor (`grep StartNotice`: solo
  `useStartGeneration.ts`).

## 10. Criterios de cierre

- [x] Ningún `Alert` tras cancelar en el camino normal; los literales «Carga cancelada.» y
      «Cancelada. No se guardó nada.» no existen en `src/`.
- [x] Las tres advertencias siguen saliendo en su caso (tests) como `Snackbar` + `Alert`
      filled (8 s, cierre con `dismissNotice`); ya no hay `Alert` inline de avisos en la
      página.
- [x] La limpieza y la comprobación de registro siguen igual (mismos mocks y asserts).
- [x] Tests de §7.1 adaptados; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); sin tocar otras vistas, servicios ni
      dependencias.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `a3b0798` (2026-12-30) |
|---|---|
| Página y `Alert` inline actual | `frontend/src/features/generation/pages/GenerationPage.tsx:2,45,67-76,98-105` |
| Patrón de aviso flotante (Snackbar + `Alert` filled) | `frontend/src/features/documents/pages/DocumentsPage.tsx:247-257`, `frontend/src/features/generation/pages/GenerationsPage.tsx:303-313`, `frontend/src/features/history/pages/HistoryPage.tsx:243-258`, `frontend/src/features/generation/pages/ExecutionPage.tsx:503-513` |
| Tests del patrón flotante | `frontend/src/features/generation/pages/GenerationsPage.test.tsx:66-69`, `frontend/src/features/history/pages/HistoryPage.test.tsx:554` |
| Tarjeta de subida (fases del botón) | `frontend/src/features/generation/components/DocumentUploadCard.tsx:107-114` |
| Hook: tipos y textos de aviso | `frontend/src/features/generation/hooks/useStartGeneration.ts:24-47,130` |
| Hook: cancelación y limpieza | `frontend/src/features/generation/hooks/useStartGeneration.ts:74-97,140-172,201-205,270-296` |
| Tests del hook | `frontend/src/features/generation/hooks/useStartGeneration.test.ts:209-373,386,449-483,496-540,573-583` |
| Tests de la página | `frontend/src/features/generation/pages/GenerationPage.test.tsx:24,184-196` |
| Precedente del aviso retirado (d-26) | `frontend/docs/issues/issue_d-26_nueva_generacion_aviso_en_curso.md` |
| Cancelación de una ejecución en marcha (otra acción) | `frontend/src/features/generation/components/ConfirmCancelGenerationDialog.tsx` |
| Issue de GitHub | #208 (OPEN, «Cuando se cancela una generación sale una alert en la vista de 'Nueva generación' eliminar») · #182 (CLOSED) |

## 12. Pendientes para la serie (d-32+; NO en este issue)

- d-28 (🔲 redactado en `main`): atajos de teclado de vista y tablas; al llegar a «Nueva
  generación» convive con este cambio (no toca el aviso flotante de `GenerationPage` ni
  `useStartGeneration`).
- O-1: si el responsable decide quitar también las advertencias, se amplía este issue antes de
  implementar; no va como issue aparte.
- El siguiente número libre es d-32.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2027-01-02): prueba local del responsable (2026-12-30) y revisión de cierre del agente en sesión; implementación mergeada en `main` con la PR #220 (`01d7542`, 2026-12-30). O-1 aplicada según lo recomendado: las tres advertencias se conservan. Ver §13.5.

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2. Precisiones de la implementación:

- En `handleCancelled`, la rama de fallo queda como `else if (outcome === "failed")`, porque `deleted` ya no
  hace nada.
- Los tests que afirman `notice` `undefined` esperan antes a que termine la limpieza (`deleteDoc` /
  `listByDoc`): si no, pasarían aunque el aviso saliera después.

### 13.2 Evidencia de pruebas

Con Node 24.24.0 portátil: con la 22.12 instalada en el equipo `jsdom` no arranca. Por falta de RAM, las dos
suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 2 workers, `--testTimeout=20000`) unidos con
`--merge-reports`; los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 89 passed (89) · Tests 919 passed (919)
npm run test:coverage   Test Files 89 passed (89) · Tests 919 passed (919)
                        Statements 98.83 % · Branches 96.79 % · Functions 98.88 % · Lines 99.27 %
npm run perf:check      inicial 224.1 kB gzip (≤ 250) · chunk más pesado 147.4 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

`test:coverage` necesitó tres pasadas. La primera falló por el script de ejecución (los fragmentos compartían la
carpeta de cobertura). En la segunda, con el equipo cargado, el primer test de `useDownloadExecutions.test.ts`
agotó los 20 s y arrastró a los otros 3 del archivo; este issue no toca ese código, y el archivo pasó 3 de 3
veces aislado con cobertura y en la tercera pasada completa, que es la de arriba.

`grep -rnE "Carga cancelada|No se guardó nada" frontend/src`: sin resultados.

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×700, con la API simulada por
un servidor local con estado. **No se probó contra un backend real.**

| # | Resultado |
|---|---|
| 1 | ✔ Cancelar en «Subiendo documento…»: ni `Alert` ni `Snackbar`; formulario libre y archivo elegido |
| 2 | ✔ Igual en «Comprobando documento…» y en el modal de reutilización, que se cierra |
| 3 | ✔ Con la generación ya registrada: `Snackbar` ámbar abajo al centro, se va solo (8,2 s medidos) y la fila aparece en Recientes. La X se probó con la advertencia de limpieza fallida |
| 4 | ✔ Cancelar en «Creando ejecución…»: sin aviso; salen el `GET` de comprobación y el `DELETE /documents/{id}` |
| 5 | Sin probar en navegador; el error de arranque y el de Recientes los cubren los tests de `GenerationPage` |
| 6 | ✔ Reintentar con el mismo archivo crea la generación. En consola, solo el 500 provocado a propósito para la limpieza fallida |

La advertencia «no se pudo confirmar…» no se provocó en navegador; la cubren los tests del hook.

### 13.4 Alcance (`git show --stat` del commit de código)

```text
.../generation/hooks/useStartGeneration.test.ts    | 53 +++++++++++-----------
.../generation/hooks/useStartGeneration.ts         | 26 +++--------
.../generation/pages/GenerationPage.test.tsx       | 13 +++++-
.../features/generation/pages/GenerationPage.tsx   | 29 +++++++-----
4 files changed, 62 insertions(+), 59 deletions(-)
```

### 13.5 Revisión y cierre (2027-01-02)

El responsable probó d-31 en local sobre la rama `prueba/pr-220` (PR #220 + `main` mergeado) y
confirmó en chat el 2026-12-30: «ya esta ya funciona como se desa». La implementación ya estaba en
`main` con la PR #220 (`01d7542`, 2026-12-30), que cerró la issue #208 de GitHub (CLOSED). La
revisión de cierre del agente en sesión (2027-01-02) cotejó la ficha contra `main`: el alcance de
§13.4 y los literales retirados siguen vigentes. Este cierre es documental: cabecera a ✅ y §13; sin
cambios de código. Cita histórica fuera de rango en §11: `useStartGeneration.ts` líneas 270-296 (el archivo
tiene hoy 283 líneas); no se reescribe la tabla §11. Límites que no bloquean: el checklist manual de
§13.3 se hizo con API simulada, no contra backend real (la prueba del responsable en local fue la
validación en vivo); los pendientes de §12 siguen fuera de este issue.
