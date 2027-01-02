# Issue d-37 — Pantalla de espera al inicio: explicar la carga y mostrar lo que viene

> **Estado:** 🔲 redactado (2027-01-02; pendiente de implementar).
> **Rama:** este `.md` vive en la rama de docs `docs/issue-d-37` (base `origin/main` `a7c00ea`,
> 2027-01-02), empujada al remoto con una PR solo de documentación (PR #228) → `main`; se mergea
> antes de implementar. La implementación va en una rama `issue_d-37` nueva creada desde `main`
> tras ese merge (el nombre queda libre al borrarse la rama del PR).
> **Numeración:** d-37. **NO consume** d-35 (reservado en `issue_d-35`, vista de presentación de
> Resultados, aún no en `main`) ni d-36 (atajos por pistas, ya redactado en `main` con la PR #227
> del 2027-01-02). Comprobado el 2027-01-02 en `main`, en las ramas remotas y en GitHub: no
> existía d-37.
> **Prioridad:** media · **Depende de:** nada funcional. Coordinación con d-36: su D-5 hace que
> `Alt+1..5` cambie la ruta durante `checking`; si d-36 ya está implementado, esta pantalla sigue
> la ruta/ítem activo elegidos (el preview de §5.3 usa `pathname`). Si no, funciona igual con la
> ruta actual. · **Tipo:** frontend (`AppShell`, componentes nuevos del estado de espera, su
> preview y tests); sin backend, sin contrato, sin dependencias nuevas.
> **Relacionado en GitHub:** **#185** (OPEN, «Mejorar los atajos del teclado») como origen de la
> conversación; al separar los atajos (d-36) del estado de espera inicial, esta ficha nace en
> chat (2027-01-02) y no tiene issue de GitHub propio. La PR #199 (d-28) quedó cerrada sin
> mergear; d-36 (PR #227) ya está en `main` como documentación.
> **Interpretación (2027-01-02):** al revisar los atajos, el responsable pidió que la pantalla
> que se ve al inicio mientras el servidor arranca o se comprueba el acceso no sea solo un
> spinner mudo («Comprobando acceso…»): debe explicar qué está pasando y, si se quiere, enseñar
> de forma anticipada lo que se va a poder hacer. Este issue recoge solo esa parte visual/de
> espera, separada de d-36 (que queda solo para teclado). Si se refería a otra cosa, se corrige
> antes de implementar.
> **Nota de uso:** §2 y §11 están verificados sobre `origin/main` `a7c00ea` el 2027-01-02. Quien
> implementa contrasta §2 con el árbol vivo antes de tocar; si algo no coincide, lo anota en §13
> y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones:** D-1 fijada por el responsable en chat (2027-01-02): pantalla de espera
> informativa (explicar qué ocurre mientras se comprueba el acceso/arranca el servidor, sin
> dejar solo un spinner). D-2..D-5 son propuestas de redacción (2027-01-02; confirmar al revisar
> el `.md`): D-2 copy en dos niveles y aviso tras ~8 s; D-3 preview con esqueletos según la ruta;
> D-4 alcance técnico (timer local, `AuthProvider` intacto); D-5 accesibilidad y movimiento.

## 1. Qué hay que hacer (resumen ejecutivo)

Al abrir la SPA, `AuthProvider` arranca en `status = "checking"` y lanza `probeAccess`
(`GET /documents?limit=1`). Mientras tanto `AppShell` sustituye la vista por `AccessCheck`:
un spinner con el texto «Comprobando acceso…» o, si el sondeo falla por red, un `Alert` con
«Reintentar». En Render (o con el backend dormido/caído) el sondeo puede tardar o quedarse
pendiente sin timeout: la pantalla parece colgada y no dice que el servidor puede estar
arrancando. Si d-36 está implementado, además `Alt+1..5` cambia la ruta durante `checking`,
pero el contenido sigue siendo el mismo spinner.

Este issue cambia solo esa pantalla de espera inicial:

1. **Mensaje claro en dos niveles (D-1/D-2):** mientras `status === "checking"` y no hay error,
   título que diga qué está pasando («Conectando con el servidor…») y una línea de apoyo que
   explique que, si el servidor está arrancando, puede tardar unos segundos. Pasados ~8 s sin
   respuesta se refuerza el aviso («El servidor sigue arrancando. Puede tardar hasta un minuto;
   no hace falta recargar.»). El error de conexión y «Reintentar» se conservan tal cual.
2. **Preview de lo que viene (D-3, propuesta):** debajo del mensaje, un esqueleto inerte con la
   forma de la vista seleccionada (dos tarjetas en Nueva generación; cabecera + filtros + tabla
   en Historial, Resultados y Documentos; dos tarjetas en Ajustes), sin datos reales, sin
   interacción, `aria-hidden` y sin animación. Si la ruta cambia durante `checking` (d-36 D-5),
   el preview sigue la ruta elegida.
3. **Sin tocar la lógica de acceso:** `AuthProvider`, `probeAccess`, el guard de `AppShell`, la
   redirección a Ajustes y los textos del error no cambian. Tampoco se tocan atajos, datos ni
   vistas reales.

No se añade backend, contrato, dependencias ni animaciones nuevas.

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `a7c00ea` el 2027-01-02.

### 2.1 El sondeo inicial de acceso

- `frontend/src/app/providers/AuthProvider.tsx:29-55`: estado inicial `status = "checking"`;
  `probeAccess(stored)` se lanza en un efecto con `AbortController`; si responde `ok` pasa a
  `ready`/`disabled` (`:41-43`), si no `needs_token` (`:44-48`), y si la promesa falla por red
  guarda `connectionError` con el texto de `:15` y deja `status` en `"checking"` (`:50-53`).
  «Reintentar» (`:69-73`) limpia el error, vuelve a `checking` y relanza el sondeo con otro
  `attempt`.
- `frontend/src/shared/api/http.ts:180-204` (`probeAccess`): `fetch` a
  `${API_BASE_URL}${API_PREFIX}/documents?limit=1` con el `signal` recibido; no impone timeout
  propio ni acción de abandono. En Render, un backend dormido puede tardar decenas de segundos
  en responder; mientras tanto la promesa sigue pendiente y `status` permanece en `"checking"`.
- `frontend/src/app/providers/authContext.ts:3-10`: documenta los estados (`checking`,
  `disabled`, `needs_token`, `ready`) y que `checking` también cubre el sondeo fallido por red
  (`connectionError`).

### 2.2 La pantalla de espera actual (`AccessCheck`)

- `frontend/src/app/AppShell.tsx:19-44` (`AccessCheck`): si `error` (mensaje de conexión) pinta
  un `Alert severity="error" role="alert"` con acción «Reintentar» (`:22-33`); si no, un
  `Stack` centrado con `CircularProgress size={28} aria-hidden` (spinner) y una
  `Typography role="status"` con «Comprobando acceso…» (`:35-40`). Es todo lo que se ve en la
  zona de contenido mientras se comprueba el acceso.
- `frontend/src/app/AppShell.tsx:83-84`: con `status === "checking"` el contenido es
  `<AccessCheck error={connectionError} onRetry={retry} />`, sea cual sea la ruta; las vistas no
  se montan. Con `needs_token` y fuera de Ajustes redirige (`:85-86`); si no, `Outlet` (`:87-89`).
- La barra superior y el botón de Ajustes sí se pintan (`:91-115`); el ítem activo se calcula
  desde `pathname` (`:68-79`). Sin d-36, `Alt+1..5` no navega en `checking`
  (`ShortcutsProvider.tsx:32`); con d-36 D-5 la ruta cambia pero el contenido sigue siendo
  `AccessCheck`.
- Tests actuales: `frontend/src/app/AppShell.test.tsx:60-68` afirma que con `checking` se ve
  «TestGen», el `role="status"` con «Comprobando acceso…», que la vista no se monta y que el
  botón «Ajustes» está; `:70-83` prueba el `Alert` de error y que «Reintentar» llama a `retry`.

### 2.3 Por qué se percibe como colgado

- El spinner y «Comprobando acceso…» no explican que el servidor puede estar arrancando ni que
  puede tardar; no hay ningún aviso por tiempo transcurrido.
- No hay timeout en `probeAccess`: si el backend duerme, la pantalla puede quedarse en
  `checking` mucho rato sin pasar al error con «Reintentar». El mensaje de error de `:15` sí
  menciona «Puede estar arrancando; reintenta en unos segundos», pero solo aparece cuando el
  `fetch` ya falló.
- La zona de contenido queda casi vacía (solo el spinner centrado), así que no hay pista visual
  de qué parte de la app se abrirá ni de que la app está viva.
- Solo el texto «Comprobando acceso…» está en el test de `AppShell` (`:65`); no hay más
  ocurrencias del literal en `frontend/src`.

### 2.4 Qué se podrá hacer cuando responda (rutas del preview)

- Rutas en `frontend/src/app/routes.tsx:33-48`: `/` (Nueva generación, tarjeta de subida +
  Generaciones recientes), `/generations` (Historial: búsqueda/Estado/limpiar + tabla con
  paginación), `/generations/:executionId` (pipeline: cabecera, avance y etapas),
  `/results` (Resultados: búsqueda/Estado/Clustering + tabla + paginación),
  `/results/:executionId` (Trazabilidad), `/documents` (Documentos: búsqueda/Tipo + tabla) y
  `/settings` (Ajustes: tarjetas Acceso y Preferencias).
- Las rutas se cargan con `Suspense` y barra fina superior (`routes.tsx:18-31`); el preview
  **no** debe importar ni montar las vistas reales ni sus hooks de datos (evita peticiones y
  peso en la carga inicial): solo pinta esqueletos.

### 2.5 Restricciones del repo que deben respetarse

- `AppShell` está en la carga inicial y el presupuesto es 250 kB gzip inicial / 200 kB por chunk
  diferido (`perf:check`): cualquier componente nuevo va a ese chunk y debe ser ligero, sin
  importar features ni librerías nuevas.
- **`react-hooks/set-state-in-effect` es error de ESLint en este repo:** un `setState` síncrono
  dentro de `useEffect` no pasa; para el aviso por tiempo, usar `setTimeout` dentro del efecto
  con su `cleanup` (o inicializar el estado en el montaje y programar el cambio en el callback).
- El guard de acceso de `AppShell` (`:83-89`) y `AuthProvider` (`:36-55`, `:69-73`) no cambian:
  la redirección a Ajustes con `needs_token` y el error con «Reintentar» siguen igual.
- jsdom no tiene layout real: el preview y su responsividad se validan a mano; los tests usan
  fake timers y roles/aria.

## 3. Objetivos medibles

1. **Espera informada (D-1/D-2):** con `status === "checking"` y sin `connectionError`, la
   zona de contenido muestra un título que explica qué está pasando y una línea de apoyo; nunca
   queda solo el spinner. Pasados 8 s (umbral propuesto) sin respuesta, el mensaje se refuerza
   con el aviso de que el servidor sigue arrancando y que puede tardar; no se inventan
   porcentajes ni segundos restantes.
2. **Preview (D-3, si se confirma):** mientras no hay error, debajo del mensaje se ve un
   esqueleto inerte con la forma de la vista de la ruta actual, sin datos reales, sin controles
   enfocables, `aria-hidden="true"`, sin animación y sin lanzar peticiones ni montar vistas de
   feature. Si la ruta cambia durante la espera (d-36 D-5), el preview cambia a la nueva ruta.
3. **Error y reintento sin cambios:** con `connectionError` se ve el `Alert` actual con el mismo
   texto y «Reintentar»; al pulsar «Reintentar» se vuelve al estado de espera inicial (título y
   texto base, temporizador reiniciado). El guard de `needs_token` sigue redirigiendo a Ajustes.
4. **Accesibilidad:** el texto de espera está en una región `role="status"` con
   `aria-live="polite"` (sin spam de anuncios); el spinner es `aria-hidden`; el error mantiene
   `role="alert"`; el preview es `aria-hidden` y no entra en el orden de Tab; ningún foco se
   mueve solo; los botones de la barra superior siguen operativos.
5. **Calidad:** tests nuevos/actualizados de §7.1; `npm run lint`, `npm run build`, `npm run test`,
   `npm run test:coverage` (umbrales globales 95/90/95/95) y `npm run perf:check` en verde.
   Sin dependencias nuevas.
6. **Sin regresiones:** no cambian `AuthProvider`, `probeAccess`, el guard de acceso, los textos
   del error, las rutas ni los atajos; con `status` `ready`/`disabled` la vista real se monta
   igual que hoy; el estado activo de la barra superior sigue saliendo de `pathname`.

## 4. Alcance

**Dentro**

- `frontend/src/app/AppShell.tsx` (montar el nuevo estado de espera y pasarle ruta, error y
  `retry`; guard de acceso intacto).
- Componentes nuevos del estado de espera en `frontend/src/app/accessCheck/`: mensaje y
  temporizador (`AccessCheck.tsx`) y preview con esqueletos (`AccessCheckPreview.tsx`).
- Tests nuevos de esos componentes y actualización de `frontend/src/app/AppShell.test.tsx`.
- Esta ficha (cabecera a 🟡 y §13 al implementar).

**Fuera**

- `frontend/src/app/providers/AuthProvider.tsx`, `authContext.ts`, `frontend/src/shared/api/http.ts`
  y `probeAccess`: no se añade timeout, no se cambia el fetch, el error ni el reintento.
- Atajos de teclado (`frontend/src/app/shortcuts/**`): el cambio de ruta con `Alt+1..5` en
  `checking` es d-36 y no se toca aquí.
- Vistas, datos, hooks, servicios, filtros, tablas, `routes.tsx`, `navigation.tsx`, `paths.ts`,
  `AppLayout`: no se importan features en el preview ni se montan vistas reales.
- Textos fuera de esta pantalla; el mensaje de error de `AuthProvider.tsx:15` se conserva tal
  cual. No se añaden animaciones nuevas, splash screen, PWA ni cambios de tema.
- Backend, contrato, dependencias, `package.json`, configuración de Vite/Vitest/ESLint.

## 5. Diseño

### 5.1 Estados y ciclo de vida (D-4, propuesta)

`AccessCheck` recibe `error: string | null`, `onRetry: () => void` y `pathname` (para el
preview). Estados visuales:

- `error` presente → el `Alert` actual con «Reintentar» (sin preview ni mensaje de espera).
- `error` nulo → panel de espera: título + texto de apoyo + spinner; a los 8 s de montaje se
  activa el aviso reforzado. El temporizador es local del componente (`useEffect` + `setTimeout`
  + `clearTimeout` en el cleanup); se reinicia al remontar o al volver de un error tras
  «Reintentar». Evitar el `setState` síncrono dentro del efecto (regla
  `react-hooks/set-state-in-effect`); programar el cambio en el callback del timeout.
- No se aborta ni se reinicia el `probeAccess` desde la UI de espera; no hay reintento
  automático; si el sondeo falla, es `AuthProvider` quien pone `connectionError` y se pinta el
  `Alert` con «Reintentar» (cambia `error` de nulo a texto y se desmonta el panel de espera).
- Si `pathname` cambia durante `checking` (d-36 D-5), el panel y el preview se actualizan sin
  reiniciar el temporizador de espera (el componente no se remonta; solo cambia la ruta).

### 5.2 Copy en dos niveles (D-2, propuesta)

- **Instante 0 (mientras se comprueba):**
  - Título/estado: «Conectando con el servidor…» (sustituye o acompaña a «Comprobando acceso…»;
    si se conserva el literal actual como título, el test de `AppShell` se ajusta igual).
  - Apoyo: «Estamos comprobando el acceso. Si el servidor está arrancando, puede tardar unos
    segundos.»
- **A partir de ~8 s sin respuesta (umbral propuesto):** se muestra/actualiza el aviso:
  «El servidor sigue arrancando. Puede tardar hasta un minuto; no hace falta recargar.»
  (mismo bloque `role="status"`; sin contador ni porcentaje).
- **Error de conexión:** se mantiene el texto actual de `AuthProvider.tsx:15` («No se pudo
  conectar con el servidor. Puede estar arrancando; reintenta en unos segundos.») con
  «Reintentar». No se cambia su copy en este issue.
- El copy exacto se puede ajustar en la revisión del `.md`; debe quedar en español neutro y sin
  prometer un tiempo exacto (por eso «puede tardar»).

### 5.3 Preview de lo que viene (D-3, propuesta)

- Componente `AccessCheckPreview` (`aria-hidden="true"`, `pointer-events: none`, sin
  `tabIndex`, sin botones/enlaces/inputs reales; nada de hooks de datos ni importaciones de
  features). Se pinta debajo del mensaje dentro de la misma zona de contenido, con baja
  opacidad y **sin animación** (esqueletos estáticos; si se usa `Skeleton` de MUI, con
  `animation={false}`) para respetar `prefers-reduced-motion` y no añadir movimiento.
- Formas por ruta (con `Box`/`Skeleton` de MUI; sin texto real salvo, si acaso, títulos
  genéricos de la sección que ya existen en la app):
  - `/` (Nueva generación): dos tarjetas lado a lado en escritorio (una con bloque de arrastre y
    botón; otra con lista de filas).
  - `/generations` (Historial): cabecera de título + barra de filtros (campo y selector) + tabla
    con cabecera y ~5 filas esqueleto + paginación.
  - `/results` (Resultados): igual que Historial pero con dos selectores y columnas de tabla.
  - `/documents` (Documentos): igual con campo y selector.
  - `/generations/:executionId` (pipeline): cabecera + barra de progreso + fila de tarjetas de
    etapa.
  - `/results/:executionId` (Trazabilidad): tarjeta grande central (no se detalla el grafo).
  - `/settings` (Ajustes): dos tarjetas (Acceso y Preferencias) con campos/controles esqueleto.
  - Cualquier otra ruta: tarjeta genérica con cabecera y líneas.
- Responsive: en pantallas estrechas (xs) el preview se simplifica (p. ej. una tarjeta o las
  barras de tabla sin columnas) o se oculta si molesta; no debe provocar scroll horizontal ni
  desplazar la barra superior. Al montarse la vista real el layout cambia de forma natural
  (sin exigir una altura exacta).
- Si el responsable prefiere no incluir preview, quitar D-3 y este bloque deja solo el mensaje
  de D-2 (ver §8).

### 5.4 Accesibilidad y movimiento (D-5, propuesta)

- El bloque de mensaje de espera usa `role="status"` y `aria-live="polite"` (un solo nodo que
  cambia de texto una vez a los 8 s; nada de anuncios por segundo). El spinner existente
  (`CircularProgress`) sigue `aria-hidden="true"`.
- El `Alert` de error conserva `role="alert"` y su botón «Reintentar» accesible por teclado.
- El preview es completamente decorativo: `aria-hidden="true"`, sin elementos enfocables ni
  controles; no altera el orden de Tab de la barra superior ni de los botones.
- Sin animaciones nuevas: spinner actual (no se añade otro) y esqueletos estáticos; no usar
  `animation="wave"`/`pulse` de MUI Skeleton. No mover el foco automáticamente al montar ni al
  cambiar de estado.
- Contraste de textos con el tema actual (usar `text.primary`/`text.secondary` como el resto
  de la app).

### 5.5 Composición visual (propuesta)

- Zona de contenido centrada con ancho máximo legible (~560 px) para el mensaje; debajo, el
  preview ocupando el ancho disponible del área de contenido (contenedor con padding similar al
  de las vistas, sin `Container` nuevo si no hace falta).
- Jerarquía: spinner pequeño + título (`h?`/Typography destacada) + apoyo (`body2`,
  `text.secondary`); aviso a los 8 s en el mismo bloque (p. ej. `body2` con color `text.secondary`
  o `warning` suave, sin alarma).
- Mantener `Stack`/`Box` y los componentes MUI ya usados en `AppShell`; no añadir CSS global.

### 5.6 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | La pantalla de espera inicial (mientras se comprueba el acceso/arranca el servidor) explica qué ocurre en llano y no deja solo un spinner; se separa de d-36 (atajos). | Fijada (responsable, chat 2027-01-02) |
| D-2 | Copy en dos niveles: título «Conectando con el servidor…» + apoyo sobre el arranque; a los ~8 s se refuerza con «El servidor sigue arrancando…»; sin porcentajes ni cuentas atrás; error y «Reintentar» con el copy actual. | Propuesta de redacción (2027-01-02; confirmar al revisar el `.md`) |
| D-3 | Preview con esqueletos estáticos según la ruta (`/`, listas, pipeline, Trazabilidad, Ajustes), `aria-hidden`, sin datos ni interacción ni fetch; se actualiza si cambia la ruta durante `checking`. | Propuesta de redacción (2027-01-02; confirmar al revisar el `.md`) |
| D-4 | Timer local de 8 s en el estado de espera (sin `setState` síncrono en efecto, con cleanup y reinicio al remontar/volver del error); `AuthProvider` y `probeAccess` intactos; sin timeout ni reintento automático nuevos. | Propuesta de redacción (2027-01-02; confirmar al revisar el `.md`) |
| D-5 | Accesibilidad: `role="status"` `aria-live="polite"` en el mensaje, spinner y preview `aria-hidden`, `Alert role="alert"` intacto, esqueletos sin animación y sin foco automático. | Propuesta de redacción (2027-01-02; confirmar al revisar el `.md`) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/app/AppShell.tsx` | Importar y montar `AccessCheck` nuevo en la rama `status === "checking"`; pasar `connectionError`, `retry` y `pathname`; guard y layout sin cambios |
| 2 | `frontend/src/app/accessCheck/AccessCheck.tsx` (NUEVO) | Estado de espera y error: título, apoyo, aviso a los 8 s con timer limpio, spinner `aria-hidden`, `role="status"`, `Alert` + «Reintentar»; recibe `error`, `onRetry`, `pathname` |
| 3 | `frontend/src/app/accessCheck/AccessCheckPreview.tsx` (NUEVO) | Esqueletos estáticos por ruta (`aria-hidden`, sin interacción ni datos, sin animación); se actualiza con `pathname` |
| 4 | `frontend/src/app/accessCheck/AccessCheck.test.tsx` (NUEVO) | Tests de copy inicial/aviso a los 8 s, cleanup del timer, error/Reintentar, preview por ruta, aria/roles y ausencia de controles enfocables |
| 5 | `frontend/src/app/AppShell.test.tsx` | Actualizar el test de `checking` (`:60-68`) al copy nuevo y al preview; mantener que la vista no se monta y que «Ajustes» está; comprobar error/Reintentar y ruta durante `checking` |
| 6 | `frontend/docs/issues/issue_d-37_pantalla_espera_inicio.md` | Esta ficha (cabecera 🟡 y §13 al implementar) |

**No se toca**

- `frontend/src/app/providers/AuthProvider.tsx`, `frontend/src/app/providers/authContext.ts`,
  `frontend/src/shared/api/http.ts` (sin timeout ni cambios de fetch/error/reintento).
- `frontend/src/app/shortcuts/**` (d-36; el atajo `Alt+1..5` durante `checking` no se toca aquí),
  `frontend/src/app/navigation.tsx`, `frontend/src/app/paths.ts`, `frontend/src/app/routes.tsx`,
  `frontend/src/app/lazyRoutes.tsx` y `frontend/src/components/layout/**`.
- Vistas, hooks, servicios, filtros, tablas y datos de `frontend/src/features/**`: el preview no
  los importa ni los monta; no se añaden peticiones durante la espera.
- Textos, tooltips y `aria-label` existentes fuera de esta pantalla; el mensaje de error de
  `AuthProvider.tsx:15` queda igual. Backend, contrato, dependencias y configuración.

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

- **`AccessCheck.test.tsx` (NUEVO):**
  - Estado sin error: se ven título y apoyo (`getByRole('status')` con el texto propuesto),
    spinner `aria-hidden`, y **no** hay `Alert` ni botón «Reintentar».
  - Con fake timers: antes de 8 s no aparece el aviso reforzado; a los 8 s(`vi.advanceTimersByTime`)
    cambia el texto; el temporizador se limpia al desmontar (sin estados tras unmount).
  - Error: se pinta `role="alert"` con el mensaje y «Reintentar»; clic llama `onRetry`; no se
    muestra el panel de espera ni el preview; al pasar de error a nulo se reinicia el timer.
  - Preview: con cada ruta de §5.3 se pinta el esqueleto correspondiente (`aria-hidden="true"`,
    sin `button`/`a`/`input`/`tabindex` internos); cambiar `pathname` cambia el preview; ninguna
    llamada a hooks de datos/servicios (los tests no montan providers de features).
- **`AppShell.test.tsx`:**
  - Actualizar `:60-68`: con `status: 'checking'` se ve «TestGen», el `role="status"` con el
    título nuevo y el apoyo, el preview `aria-hidden`, el botón «Ajustes» y **no** la vista
    real (mismo contrato que hoy).
  - `:70-83` se mantiene: error de conexión → `Alert` + «Reintentar» → llama `retry`.
  - Nuevo caso: con `checking` y `MemoryRouter` en `/results`, el preview es el de tabla; en
    `/settings`, el de dos tarjetas; navegar por la barra superior (o cambiar `pathname` si
    d-36 está implementado) actualiza el preview sin montar la vista.
- **Cobertura:** ramas del temporizador, error/no error, todas las formas de preview (o al menos
  la genérica), cambio de ruta, `prefers-reduced-motion` si se añade (no obligatorio si los
  esqueletos son estáticos). No bajar los umbrales globales de `frontend/vitest.config.ts`.
- **Presupuesto:** `perf:check` dentro de 250 kB gzip inicial / 200 kB por chunk diferido; no
  importar features en los componentes nuevos (solo MUI compartido); anotar cifras en §13.
- **Barrido de literales:** buscar `Comprobando acceso` en `frontend/src` antes y después
  (hoy solo `AppShell.tsx:38` y `AppShell.test.tsx:65`); actualizar todos los tests que lo
  afirmen.

### 7.2 Checklist manual (navegador)

1. **Espera normal:** con el backend dormido o lento (DevTools → Network → Slow 4G, o Render
   despertando), recargar en `/`: se ve el título y el apoyo, el spinner y (si D-3 se confirma)
   el preview de Nueva generación; a los ~8 s aparece el aviso reforzado; al responder el
   backend se monta la vista real sin errores.
2. **Error y reintento:** con el backend caído (sin arrancar), recargar hasta que aparezca el
   `Alert` con «Reintentar»; no debe verse el preview ni el panel de espera; pulsar «Reintentar»
   vuelve al estado de espera inicial y el temporizador arranca de nuevo.
3. **Preview por ruta:** con el backend lento, abrir `/generations`, `/results`, `/documents`,
   `/settings`, `/generations/<id>` y `/results/<id>` (URL directa) y comparar la forma del
   esqueleto con la vista que aparece al cargar; en `xs` (390 px) no hay scroll horizontal ni se
   tapa la barra superior.
4. **Cambio de ruta en espera (si d-36 está implementado):** durante `checking`, pulsar
   `Alt+2`, `Alt+3`, `Alt+4`: la barra superior cambia de ítem activo y el preview cambia a la
   vista elegida; al cargar se abre esa misma vista.
5. **Accesibilidad y movimiento:** con lector de pantalla (o inspector de accesibilidad), el
   mensaje se anuncia como `status` una vez y el aviso a los 8 s no se repite; el preview no
   aparece en el árbol accesible ni en Tab; el `Alert` de error es `alert`; con
   `prefers-reduced-motion: reduce` los esqueletos no se mueven; no hay cambios de foco
   inesperados.
6. **Navegadores:** Chrome, Edge y Firefox con ventana; consola sin errores; `perf:check` tras
   el build; anotar cifras en §13.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs con esta ficha.
2. Crear la rama `issue_d-37` desde `main` y aplicar solo §6 (con sus tests).
3. Actualizar esta ficha en sitio (cabecera a 🟡, §10, §13 con el output real) y devolver el
   resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa `frontend/docs/issues/issue_d-37_pantalla_espera_inicio.md` e
impleméntalo según la tabla §6 y las pruebas §7; respeta el «No se toca» y las decisiones
D-1..D-5 (D-1 fijada; D-2..D-5 propuestas a confirmar al revisar el .md). Al terminar actualiza
la ficha en sitio (cabecera a 🟡, checklist §10, §13 con el output real y la decisión sobre el
preview D-3) y devuélveme el resultado.»

## 8. Decisiones abiertas

- **Sin decisiones bloqueantes:** D-1 está fijada; D-2..D-5 son propuestas de redacción
  (2027-01-02) y se confirman al revisar el `.md`. Si el responsable no quiere el preview de
  esqueletos (D-3), se retira §5.3, la fila del preview en §6 y sus pruebas, y el issue queda
  solo con el copy y el temporizador (D-2/D-4/D-5).
- Si quiere un umbral de aviso distinto de 8 s, se cambia en un solo sitio (constante del
  componente de espera) y se ajustan §5.2 y los tests.

## 9. Riesgos

- **Guard de acceso:** `AppShell.tsx:83-89` decide `AccessCheck` / redirección / `Outlet`; no
  cambiar esas condiciones ni montar vistas reales durante `checking`. El preview debe ser DOM
  decorativo, no componentes de feature (que podrían lanzar peticiones o romper por providers).
- **Lint de hooks:** `react-hooks/set-state-in-effect` es error; el cambio a los 8 s debe ir en
  el callback de `setTimeout` dentro del `useEffect` con `clearTimeout`; nada de `setState`
  síncrono en el efecto. Probar con fake timers que no quedan timers al desmontar.
- **No prometer de más:** el texto debe decir «puede tardar» y no dar por hecho que a los 60 s
  ya está; no mostrar porcentajes ni tiempo restante falso. El error real sigue siendo el
  `Alert` con «Reintentar».
- **Preview y accesibilidad:** cualquier botón/checkbox esqueleto debe ser un `Box`/`Skeleton`
  no interactivo; si se usan `<Button>` falsos, `aria-hidden` no basta para evitar foco: no
  usarlos. Sin `tabIndex` ni `role` de control. No debe esconder el mensaje ni mover el foco.
- **CLS/maquetación:** el preview puede tener otra altura que la vista real; no fijar alturas
  rígidas que recorten la vista; en `xs` comprobar que no hay scroll horizontal (el preview
  debe poder ocultarse o simplificarse).
- **Tests con literales:** `AppShell.test.tsx:65` afirma «Comprobando acceso…»; actualizarlo
  junto con el copy. Si se elige conservar el literal como título, el cambio de test es mínimo.
- **Presupuesto:** `AppShell` es carga inicial; el preview con MUI Skeleton/Box no debe arrastrar
  imports de features; `perf:check` puede subir por los componentes nuevos: medir y anotar.
- **Coordinación con d-36:** si d-36 aún no está implementado, la ruta no cambia durante
  `checking`; el preview funciona con `pathname` actual y no depende de esa rama. Si d-36 se
  implementa, no tocar sus atajos.
- **Pruebas de tiempo:** usar `vi.useFakeTimers()` y `act`/`advanceTimersByTime`; restaurar
  timers reales en `afterEach` para no afectar al resto de la suite.

## 10. Criterios de cierre

- [ ] Estado de espera (D-1/D-2): con `checking` y sin error se ven título y apoyo claros; a
      los ~8 s aparece el aviso reforzado; nunca queda solo el spinner.
- [ ] Error y reintento: el `Alert` actual con «Reintentar» se conserva con su texto; al
      reintentar se vuelve a la espera inicial y el temporizador se reinicia.
- [ ] Preview (si D-3 se confirma): esqueleto estático por ruta, `aria-hidden`, sin controles
      enfocables ni datos/peticiones, cambia con `pathname` (incluido d-36 D-5 si aplica), sin
      animación y sin scroll horizontal en 390 px.
- [ ] Accesibilidad (D-5): `role="status"` + `aria-live="polite"`, spinner/preview
      `aria-hidden`, error `role="alert"`, sin foco automático.
- [ ] `AuthProvider`, `probeAccess`, guard, atajos, rutas y textos ajenos intactos; solo
      archivos de §6 más tests.
- [ ] Tests nuevos/actualizados de §7.1; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [ ] Ficha actualizada en sitio (cabecera 🟡, §10, §13 con evidencia y decisión sobre D-3); el
      responsable revisa y pasa la cabecera a ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `a7c00ea` (2027-01-02) |
|---|---|
| Sondeo de acceso | `frontend/src/app/providers/AuthProvider.tsx:15,29-55,69-73` · `frontend/src/app/providers/authContext.ts:3-10` · `frontend/src/shared/api/http.ts:180-204` |
| Pantalla de espera y guard | `frontend/src/app/AppShell.tsx:19-44,68-90,91-115` |
| Rutas y Suspense | `frontend/src/app/routes.tsx:18-31,33-48` |
| Tests actuales | `frontend/src/app/AppShell.test.tsx:60-68,70-83` · literal `Comprobando acceso` en `AppShell.tsx:38` y `AppShell.test.tsx:65` |
| Relación con d-36 | `frontend/docs/issues/issue_d-36_atajos_pistas_teclado.md` (D-5: `Alt+1..5` durante `checking`) · PR #227 mergeada (docs) |
| GitHub | #185 (OPEN, origen) · PR #199 (CLOSED sin mergear) · PR #227 (MERGED, docs d-36) |

## 12. Pendientes para la serie (d-38+; NO en este issue)

- d-36 (atajos por pistas) sigue su implementación aparte; este issue no toca teclado.
- Si más adelante se quiere un timeout real para el sondeo o un reintento automático, va en un
  issue de `AuthProvider`/API aparte (aquí se conserva la conducta actual).
- No se incluye splash screen, PWA, animaciones de marca ni i18n.
- El siguiente número libre tras d-37 es d-38 (d-35 sigue reservado en su rama).

## 13. Estado de implementación

**Estado:** 🔲 redactado (2027-01-02); pendiente de implementar.

### 13.1 Contraste de §2 con el árbol vivo

Pendiente al implementar.

### 13.2 Evidencia de pruebas

Pendiente al implementar.

### 13.3 Checklist manual

Pendiente al implementar.

### 13.4 Cierre

Pendiente al implementar: el responsable revisa, confirma D-2..D-5 (en especial D-3) y pasa la
cabecera a ✅.
