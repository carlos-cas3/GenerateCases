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
> spinner mudo («Comprobando acceso…»): debe explicar qué está pasando y dar señales de vida
> —texto que cambia, contador, animación ligera y/o un preview de lo que viene— para que el
> usuario no pierda la paciencia ni piense que la app se colgó. Este issue recoge solo esa parte
> visual/de espera, separada de d-36 (que queda solo para teclado).
> **Nota de uso:** §2 y §11 están verificados sobre `origin/main` `a7c00ea` el 2027-01-02. Quien
> implementa contrasta §2 con el árbol vivo antes de tocar; si algo no coincide, lo anota en §13
> y lo consulta, no lo corrige en silencio. Sin sistema de fases (convención del frontend,
> 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones:** D-1 fijada por el responsable en chat (2027-01-02): pantalla de espera
> informativa (explicar qué ocurre mientras se comprueba el acceso/arranca el servidor, sin
> dejar solo un spinner). D-2..D-5 son **margen de diseño delegado al implementador**
> (2027-01-02: el responsable no exige un copy ni una animación concretos; quiere que la espera
> se sienta viva, como las páginas «waking up» de plataformas de despliegue). La ficha fija
> objetivos, límites y ejemplos; el implementador elige textos, umbrales, animaciones y si
> incluye preview, y documenta en §13 lo que decidió.

## 1. Qué hay que hacer (resumen ejecutivo)

Al abrir la SPA, `AuthProvider` arranca en `status = "checking"` y lanza `probeAccess`
(`GET /documents?limit=1`). Mientras tanto `AppShell` sustituye la vista por `AccessCheck`:
un spinner con el texto «Comprobando acceso…» o, si el sondeo falla por red, un `Alert` con
«Reintentar». En Render (o con el backend dormido/caído) el sondeo puede tardar o quedarse
pendiente sin timeout: la pantalla parece colgada y no dice que el servidor puede estar
arrancando. Si d-36 está implementado, además `Alt+1..5` cambia la ruta durante `checking`,
pero el contenido sigue siendo el mismo spinner.

Este issue cambia solo esa pantalla de espera inicial:

1. **Mensaje claro y con vida mientras se espera (D-1/D-2):** mientras `status === "checking"` y
   no hay error, un título que diga qué está pasando y una línea de apoyo que explique que, si
   el servidor está arrancando, puede tardar. A lo largo de la espera debe haber **señal de
   vida**: mensajes que escalonan (p. ej. a los pocos segundos y más tarde), contador de segundos
   transcurridos, puntos animados o una animación ligera; el implementador elige la combinación
   y los textos (ver §5.2). El error de conexión y «Reintentar» se conservan tal cual.
2. **Preview de lo que viene (D-3, opcional y a criterio del implementador):** debajo del
   mensaje puede mostrarse un esqueleto inerte con la forma de la vista seleccionada (p. ej. dos
   tarjetas en Nueva generación; cabecera + filtros + tabla en Historial, Resultados y Documentos;
   dos tarjetas en Ajustes), sin datos reales, sin interacción y `aria-hidden`; puede animarse
   con un barrido suave (shimmer) o aparición escalonada si el usuario no pide menos movimiento.
   Si la ruta cambia durante `checking` (d-36 D-5), el preview sigue la ruta elegida.
3. **Sin tocar la lógica de acceso:** `AuthProvider`, `probeAccess`, el guard de `AppShell`, la
   redirección a Ajustes y los textos del error no cambian. Tampoco se tocan atajos, datos ni
   vistas reales.

No se añade backend, contrato ni dependencias. Las animaciones son ligeras (CSS/MUI ya
presentes), opcionales, y las elige el implementador dentro de los límites de §5.4 y §9.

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
  importar features ni librerías nuevas. La espera no puede saturar la página: animaciones
  ligeras solo con CSS/MUI ya presentes y medidas en `perf:check` (ver §5.7).
- **`react-hooks/set-state-in-effect` es error de ESLint en este repo:** un `setState` síncrono
  dentro de `useEffect` no pasa; para el aviso por tiempo, usar `setTimeout` dentro del efecto
  con su `cleanup` (o inicializar el estado en el montaje y programar el cambio en el callback).
- El guard de acceso de `AppShell` (`:83-89`) y `AuthProvider` (`:36-55`, `:69-73`) no cambian:
  la redirección a Ajustes con `needs_token` y el error con «Reintentar» siguen igual.
- jsdom no tiene layout real: el preview y su responsividad se validan a mano; los tests usan
  fake timers y roles/aria.

## 3. Objetivos medibles

1. **Espera informada y con señal de vida (D-1/D-2):** con `status === "checking"` y sin
   `connectionError`, la zona de contenido muestra un título que explica qué está pasando y una
   línea de apoyo; nunca queda solo el spinner mudo. Durante la espera hay **al menos una señal
   de vida que cambia con el tiempo** (mensaje escalonado, contador de segundos, puntos animados
   o animación ligera; combinación a elección del implementador en §5.2), y a partir de un
   umbral razonable el mensaje avisa de que el servidor puede seguir arrancando y tardar; no se
   inventan porcentajes, etapas ni tiempos restantes.
2. **Preview (D-3, opcional):** si el implementador decide incluirlo, mientras no hay error se
   ve debajo del mensaje un esqueleto inerte con la forma de la vista de la ruta actual, sin
   datos reales, sin controles enfocables, `aria-hidden="true"` y sin lanzar peticiones ni
   montar vistas de feature; puede animarse (p. ej. `Skeleton` con `animation="wave"` o
   aparición escalonada) siempre que `prefers-reduced-motion` lo desactive. Si la ruta cambia
   durante la espera (d-36 D-5), el preview cambia a la nueva ruta.
3. **Error y reintento sin cambios:** con `connectionError` se ve el `Alert` actual con el mismo
   texto y «Reintentar»; al pulsar «Reintentar» se vuelve al estado de espera inicial (título y
   texto base, temporizador reiniciado). El guard de `needs_token` sigue redirigiendo a Ajustes.
4. **Accesibilidad:** el texto de espera está en una región `role="status"` con
   `aria-live="polite"` (sin spam de anuncios); el spinner es `aria-hidden`; el error mantiene
   `role="alert"`; el preview es `aria-hidden` y no entra en el orden de Tab; ningún foco se
   mueve solo; los botones de la barra superior siguen operativos; con
   `prefers-reduced-motion: reduce` no hay animación ni movimiento.
5. **Calidad y rendimiento:** tests nuevos/actualizados de §7.1; `npm run lint`, `npm run build`,
   `npm run test`, `npm run test:coverage` (umbrales globales 95/90/95/95) y `npm run perf:check`
   en verde, con el Δ del chunk inicial anotado en §13. Sin dependencias nuevas. Animaciones
   ligeras (CSS/MUI, solo `transform`/`opacity`), sin bucles JS por frame y sin peticiones
   extra (límites en §5.7).
6. **Sin regresiones:** no cambian `AuthProvider`, `probeAccess`, el guard de acceso, los textos
   del error, las rutas ni los atajos; con `status` `ready`/`disabled` la vista real se monta
   igual que hoy; el estado activo de la barra superior sigue saliendo de `pathname`.

## 4. Alcance

**Dentro**

- `frontend/src/app/AppShell.tsx` (montar el nuevo estado de espera y pasarle ruta, error y
  `retry`; guard de acceso intacto).
- Componentes nuevos del estado de espera en `frontend/src/app/accessCheck/`: mensaje,
  señales de vida y temporizador (`AccessCheck.tsx`) y, si el implementador decide incluirlo,
  preview con esqueletos (`AccessCheckPreview.tsx`, opcional).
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

**Cómo leer esta sección (2027-01-02):** fija lo que la pantalla debe cumplir y los límites
técnicos; el detalle creativo (textos, umbrales, animaciones, si hay preview) es del
implementador. Las propuestas concretas se dan como ejemplos orientativos, no como contrato.

### 5.1 Estados y ciclo de vida (D-4, límite técnico)

`AccessCheck` recibe `error: string | null`, `onRetry: () => void` y `pathname` (para el
preview). Estados visuales:

- `error` presente → el `Alert` actual con «Reintentar» (sin preview ni mensaje de espera).
- `error` nulo → panel de espera: título + texto de apoyo + spinner, más la señal de vida
  elegida (aviso escalonado, contador o animación); al superar el umbral elegido se activa el
  aviso reforzado (el umbral exacto y cuántos niveles haya los decide el implementador). El
  temporizador es local del componente (`useEffect` + `setTimeout` + `clearTimeout` en el
  cleanup); se reinicia al remontar o al volver de un error tras «Reintentar». Evitar el
  `setState` síncrono dentro del efecto (regla `react-hooks/set-state-in-effect`); programar el
  cambio en el callback del timeout.
- No se aborta ni se reinicia el `probeAccess` desde la UI de espera; no hay reintento
  automático; si el sondeo falla, es `AuthProvider` quien pone `connectionError` y se pinta el
  `Alert` con «Reintentar» (cambia `error` de nulo a texto y se desmonta el panel de espera).
- Si `pathname` cambia durante `checking` (d-36 D-5), el panel y el preview se actualizan sin
  reiniciar el temporizador de espera (el componente no se remonta; solo cambia la ruta).
- Se puede animar el propio panel o el preview (transiciones, shimmer, puntos) siempre que la
  animación sea ligera y se apague con `prefers-reduced-motion: reduce` (ver §5.4).

### 5.2 Copy y señales de vida (D-2, margen del implementador)

- Los textos exactos, el número de niveles y los umbrales los elige el implementador; deben
  cumplir: español neutro, frases cortas (título + una o dos líneas de apoyo), no prometer un
  tiempo exacto («puede tardar»), no inventar porcentajes, cuentas atrás ni etapas que la app no
  pueda observar (el navegador solo sabe que el sondeo tarda: no sabe si el servidor está
  «cargando datos»).
- Ejemplos orientativos (se pueden mezclar, acortar o sustituir): título «Conectando con el
  servidor…» + apoyo «Estamos comprobando el acceso. Si el servidor está arrancando, puede
  tardar unos segundos.»; pasado un umbral (~5-10 s) un aviso del tipo «El servidor sigue
  arrancando. Puede tardar hasta un minuto; no hace falta recargar.»; contador de segundos
  transcurridos que avanza («12 s»), puntos animados en el título o una segunda línea que
  cambia una vez.
- También se puede añadir una línea breve de «mientras tanto» con algo útil de la app (p. ej.
  qué se podrá hacer en la ruta actual) o una pista corta que rote, siempre que no distraiga ni
  sustituya el estado principal; es opcional.
- El bloque de mensaje usa `role="status"` + `aria-live="polite"` y no se actualiza más de una
  vez cada pocos segundos (sin anuncios por segundo; ver §5.4).
- **Error de conexión:** se mantiene el texto actual de `AuthProvider.tsx:15` («No se pudo
  conectar con el servidor. Puede estar arrancando; reintenta en unos segundos.») con
  «Reintentar». No se cambia su copy en este issue.

### 5.3 Preview de lo que viene (D-3, opcional)

- El implementador decide si lo incluye. Si lo incluye: componente `AccessCheckPreview`
  (`aria-hidden="true"`, `pointer-events: none`, sin `tabIndex`, sin botones/enlaces/inputs
  reales; nada de hooks de datos ni importaciones de features). Se pinta debajo del mensaje
  dentro de la misma zona de contenido, con baja opacidad.
- Puede ser estático o animado a elección del implementador: esqueleto con barrido suave
  (p. ej. `Skeleton` de MUI con `animation="wave"`), aparición escalonada de bloques (fade-in
  con retardos CSS) o una mezcla; la animación debe ser sutil, de un solo sentido y apagarse
  con `prefers-reduced-motion: reduce` (§5.4). Sin bucles rápidos ni destellos.
- Formas sugeridas por ruta (ejemplos, no obligatorios):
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
- Si no se incluye preview, se retiran §5.3, la fila del preview en §6 y sus pruebas; el issue
  queda con el mensaje, las señales de vida y el temporizador.

### 5.4 Accesibilidad y movimiento (D-5, límites)

- El bloque de mensaje de espera usa `role="status"` y `aria-live="polite"` (un solo nodo que
  cambia de texto cuando toca; nada de anuncios por segundo). El spinner existente
  (`CircularProgress`) sigue `aria-hidden="true"`.
- El `Alert` de error conserva `role="alert"` y su botón «Reintentar» accesible por teclado.
- El preview es completamente decorativo: `aria-hidden="true"`, sin elementos enfocables ni
  controles; no altera el orden de Tab de la barra superior ni de los botones.
- **Animación permitida con límites:** se admiten animaciones ligeras (barrido/shimmer del
  esqueleto, puntos suspensivos animados, fade-in de bloques, pulso suave del icono) hechas con
  CSS o componentes MUI ya presentes; no se añaden librerías de animación. Deben ser sutiles
  (sin parpadeos ni movimiento brusco) y **apagarse con `prefers-reduced-motion: reduce`**
  (esqueleto estático, sin transiciones). Lo que no está permitido es falsear progreso: nada de
  barras que avancen sin base ni porcentajes inventados; un contador de segundos transcurridos
  sí vale porque es un dato real.
- No mover el foco automáticamente al montar ni al cambiar de estado. Contraste de textos con
  el tema actual (`text.primary`/`text.secondary` como el resto de la app).

### 5.5 Composición visual (orientativa)

- Zona de contenido centrada con ancho máximo legible (~560 px) para el mensaje; debajo, el
  preview (si hay) ocupando el ancho disponible del área de contenido (contenedor con padding
  similar al de las vistas, sin `Container` nuevo si no hace falta).
- Jerarquía sugerida: spinner pequeño + título destacado + apoyo (`body2`, `text.secondary`);
  aviso posterior en el mismo bloque (p. ej. `body2` con `text.secondary` o `warning` suave, sin
  alarma). Se puede animar la aparición del aviso o del preview sin que se mueva la barra
  superior.
- Mantener `Stack`/`Box` y los componentes MUI ya usados en `AppShell`; sin CSS global nuevo.

### 5.6 Decisiones

| D | Decisión | Estado |
|---|---|---|
| D-1 | La pantalla de espera inicial (mientras se comprueba el acceso/arranca el servidor) explica qué ocurre en llano, da señal de vida y no deja solo un spinner; se separa de d-36 (atajos). | Fijada (responsable, chat 2027-01-02) |
| D-2 | Mensaje y señales de espera que cambian con el tiempo (texto escalonado, contador de segundos, puntos/animación ligera o pista breve); textos, umbrales y combinación los elige el implementador dentro de los límites de §5.2 y §5.4 (español neutro, sin prometer tiempos ni inventar progreso). | Margen de diseño delegado al implementador (2027-01-02) |
| D-3 | Preview de esqueletos por ruta, decorativo y opcional: el implementador decide si lo incluye y si lo anima (barrido `wave`, aparición escalonada); `aria-hidden`, sin datos ni interacción, `prefers-reduced-motion` lo apaga. | Margen de diseño delegado al implementador (2027-01-02) |
| D-4 | Timer y estado local del componente de espera (sin `setState` síncrono en efecto, con cleanup y reinicio al remontar/volver del error); `AuthProvider` y `probeAccess` intactos; sin timeout ni reintento automático nuevos. | Margen de diseño delegado al implementador (límite técnico, 2027-01-02) |
| D-5 | Accesibilidad y movimiento: `role="status"` + `aria-live="polite"` en el mensaje, spinner y preview `aria-hidden`, `Alert role="alert"` intacto, sin foco automático; animación ligera permitida solo si `prefers-reduced-motion` la apaga; nunca progreso inventado. | Margen de diseño delegado al implementador (límite, 2027-01-02) |

**Cierre de decisiones:** el responsable no exige un copy ni una animación concretos: delega el
detalle en el implementador (2027-01-02). El implementador elige y documenta en §13 qué textos,
umbrales, animación(es) y si incluyó preview, con una línea de por qué encaja con estos límites.

### 5.7 Rendimiento y peso (límite)

- **Va en la carga inicial:** `AccessCheck` y el preview se importan desde `AppShell`, así que
  cualquier import cuenta en el chunk inicial. Solo MUI ya usado en la app (imports con nombre,
  sin importar `@mui/material` completo ni iconos nuevos sin medir) y nada de `features/**` ni
  librerías de animación (lottie, framer-motion, GSAP, canvas/WebGL, vídeo o GIF animado no).
- **Presupuesto:** `npm run perf:check` debe quedar en verde (≤ 250 kB gzip inicial y ≤ 200 kB
  por chunk diferido) y hay que medir antes/después y anotar en §13 el tamaño inicial y el Δ que
  aportan los componentes nuevos. Si el Δ es notable, se simplifica el preview antes que subir
  el presupuesto.
- **Animación barata:** solo propiedades compositadas (`transform`, `opacity`) o el `wave`/pulse
  de `Skeleton` de MUI; nunca animar `width`, `height`, `top`, `left`, `margin` o `filter`/blur
  grande, ni usar `requestAnimationFrame`/`setInterval` para mover cosas, ni `backdrop-filter`.
  Nada de `will-change` permanente. La animación corre solo mientras dura la espera y se apaga
  al desmontar (el `useEffect` limpia `clearTimeout`/`clearInterval`; sin timers huérfanos).
- **Pocos nodos animados:** el esqueleto se limita a las filas/tarjetas descritas (p. ej. ~5
  filas de tabla), sin decenas de bloques parpadeando; el spinner `CircularProgress` actual es
  el único spinner (no añadir otro) y el shimmer es uno solo por bloque/esqueleto.
- **Sin tráfico extra:** la espera no hace `fetch` ni polling adicional (el único sondeo es el
  `probeAccess` existente); no cargar imágenes, fuentes ni scripts externos.
- **Menos movimiento = menos CPU:** con `prefers-reduced-motion: reduce` no se anima nada (ya es
  límite de §5.4) y la pantalla queda estática.
- **Comprobación en vivo:** en DevTools → Performance/Rendering, con la espera en curso, la
  animación debe verse en la capa composite sin recálculos de layout continuos ni picos de CPU
  sostenidos; anotarlo en §13.3.

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/app/AppShell.tsx` | Importar y montar `AccessCheck` nuevo en la rama `status === "checking"`; pasar `connectionError`, `retry` y `pathname`; guard y layout sin cambios |
| 2 | `frontend/src/app/accessCheck/AccessCheck.tsx` (NUEVO) | Estado de espera y error: título, apoyo, señales de vida (texto escalonado, contador, animación ligera; a elección), timer con cleanup, spinner `aria-hidden`, `role="status"`, `Alert` + «Reintentar»; recibe `error`, `onRetry`, `pathname` |
| 3 | `frontend/src/app/accessCheck/AccessCheckPreview.tsx` (NUEVO, opcional) | Si decide incluir preview: esqueletos decorativos por ruta (`aria-hidden`, sin interacción ni datos; animación opcional que respete `prefers-reduced-motion`); se actualiza con `pathname` |
| 4 | `frontend/src/app/accessCheck/AccessCheck.test.tsx` (NUEVO) | Tests de la conducta implementada: mensaje/señales de espera y cambios por tiempo (fake timers), cleanup del timer, error/Reintentar, preview por ruta si existe, aria/roles, `prefers-reduced-motion` si hay animación y ausencia de controles enfocables |
| 5 | `frontend/src/app/AppShell.test.tsx` | Actualizar el test de `checking` (`:60-68`) al copy/estructura reales y al preview si existe; mantener que la vista no se monta y que «Ajustes» está; comprobar error/Reintentar y ruta durante `checking` |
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

Casos que deben quedar cubiertos (sobre la conducta que el implementador elija; si elige otros
textos o umbrales, los tests usan los suyos y, a ser posible, una constante para el umbral):

- **`AccessCheck.test.tsx` (NUEVO):**
  - Estado sin error: se ven título y apoyo (`getByRole('status')` con el texto elegido),
    spinner `aria-hidden`, y **no** hay `Alert` ni botón «Reintentar».
  - Con fake timers: al superar el umbral elegido aparece el aviso/segundo nivel (o cambia la
    señal de vida programada); el temporizador se limpia al desmontar (sin estados tras
    unmount). Si hay contador de segundos, afirmar que avanza con `advanceTimersByTime`.
  - Error: se pinta `role="alert"` con el mensaje y «Reintentar»; clic llama `onRetry`; no se
    muestra el panel de espera ni el preview; al pasar de error a nulo se reinicia el timer.
  - Preview (si existe): con cada ruta de §5.3 que se implemente se pinta el esqueleto
    correspondiente (`aria-hidden="true"`, sin `button`/`a`/`input`/`tabindex` internos);
    cambiar `pathname` cambia el preview; ninguna llamada a hooks de datos/servicios (los tests
    no montan providers de features). Si hay animación, comprobar que con
    `prefers-reduced-motion: reduce` (matchMedia simulado) se apaga o se pinta estático.
- **`AppShell.test.tsx`:**
  - Actualizar `:60-68`: con `status: 'checking'` se ve «TestGen», el `role="status"` con el
    texto elegido, el preview si existe, el botón «Ajustes» y **no** la vista real (mismo
    contrato que hoy).
  - `:70-83` se mantiene: error de conexión → `Alert` + «Reintentar» → llama `retry`.
  - Nuevo caso: con `checking` y `MemoryRouter` en `/results`, el preview es el de tabla (si
    existe); en `/settings`, el de dos tarjetas; navegar por la barra superior (o cambiar
    `pathname` si d-36 está implementado) actualiza el preview sin montar la vista.
- **Cobertura:** ramas del temporizador/señales, error/no error, todas las formas de preview (o
  al menos la genérica), cambio de ruta, `prefers-reduced-motion` si hay animación. No bajar los
  umbrales globales de `frontend/vitest.config.ts`.
- **Presupuesto y animación:** `perf:check` verde (≤ 250 kB gzip inicial / 200 kB por chunk
  diferido), sin importar features en los componentes nuevos (solo MUI compartido) y anotando
  en §13 el tamaño inicial y su Δ; la animación usa CSS/MUI con `transform`/`opacity`, sin
  librerías, sin bucles JS por frame ni `fetch` extra (ver §5.7).
- **Barrido de literales:** buscar `Comprobando acceso` en `frontend/src` antes y después
  (hoy solo `AppShell.tsx:38` y `AppShell.test.tsx:65`); actualizar todos los tests que lo
  afirmen.

### 7.2 Checklist manual (navegador)

1. **Espera normal:** con el backend dormido o lento (DevTools → Network → Slow 4G, o Render
   despertando), recargar en `/`: se ve el título y el apoyo, el spinner, y la señal de vida
   elegida va cambiando (texto, contador o animación) sin que la pantalla parezca congelada; si
   hay preview, aparece debajo; al superar el umbral se ve el aviso reforzado; al responder el
   backend se monta la vista real sin errores.
2. **Error y reintento:** con el backend caído (sin arrancar), recargar hasta que aparezca el
   `Alert` con «Reintentar»; no debe verse el preview ni el panel de espera; pulsar «Reintentar»
   vuelve al estado de espera inicial y el temporizador/señales arrancan de nuevo.
3. **Preview por ruta (si existe):** con el backend lento, abrir `/generations`, `/results`,
   `/documents`, `/settings`, `/generations/<id>` y `/results/<id>` (URL directa) y comparar la
   forma del esqueleto con la vista que aparece al cargar; en `xs` (390 px) no hay scroll
   horizontal ni se tapa la barra superior.
4. **Cambio de ruta en espera (si d-36 está implementado):** durante `checking`, pulsar
   `Alt+2`, `Alt+3`, `Alt+4`: la barra superior cambia de ítem activo y el preview (si hay)
   cambia a la vista elegida; al cargar se abre esa misma vista.
5. **Accesibilidad y movimiento:** con lector de pantalla (o inspector de accesibilidad), el
   mensaje se anuncia como `status` sin repetirse cada segundo; el preview no aparece en el
   árbol accesible ni en Tab; el `Alert` de error es `alert`; con
   `prefers-reduced-motion: reduce` no hay animación ni movimiento; no hay cambios de foco
   inesperados.
6. **Rendimiento en vivo:** con la espera en curso (backend lento), en DevTools → Network no
   debe haber peticiones nuevas ni polling extra; en Performance/Rendering la animación va por
   composición (sin recalcular layout cada frame) y la CPU no se dispara; el chunk inicial
   medido con `perf:check` queda dentro de presupuesto (anotar cifras y Δ en §13).
7. **Navegadores:** Chrome, Edge y Firefox con ventana; consola sin errores; `perf:check` tras
   el build; anotar cifras en §13.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs con esta ficha.
2. Crear la rama `issue_d-37` desde `main` y aplicar solo §6 (con sus tests).
3. Actualizar esta ficha en sitio (cabecera a 🟡, §10, §13 con el output real) y devolver el
   resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa `frontend/docs/issues/issue_d-37_pantalla_espera_inicio.md` e
impleméntalo según la tabla §6 y las pruebas §7; el margen de diseño D-2..D-5 es tuyo: elige
copy, umbrales, animaciones y si incluyes preview dentro de los límites de §5.4 y §9. Respeta
el «No se toca» y deja D-1, D-4 (`AuthProvider` intacto) y §5.4 como límites. Al terminar
actualiza la ficha en sitio (cabecera a 🟡, checklist §10, §13 con el output real y lo que
elegiste) y devuélveme el resultado.»

## 8. Decisiones abiertas

- **Sin decisiones bloqueantes:** D-1 está fijada; D-2..D-5 quedan como margen de diseño
  delegado al implementador (2027-01-02). El implementador elige copy, umbrales, si anima y si
  incluye preview, y lo documenta en §13; el responsable no necesita confirmarlo antes y valida
  el resultado en vivo (o al revisar el `.md`).
- Si el responsable quiere después un umbral distinto, un copy concreto o quitar el preview, se
  ajusta en el componente (constante/§5) y sus tests sin reabrir la ficha.

## 9. Riesgos

- **Guard de acceso:** `AppShell.tsx:83-89` decide `AccessCheck` / redirección / `Outlet`; no
  cambiar esas condiciones ni montar vistas reales durante `checking`. El preview debe ser DOM
  decorativo, no componentes de feature (que podrían lanzar peticiones o romper por providers).
- **Lint de hooks:** `react-hooks/set-state-in-effect` es error; el cambio de nivel a un tiempo
  debe ir en el callback de `setTimeout` dentro del `useEffect` con `clearTimeout`; nada de
  `setState` síncrono en el efecto. Probar con fake timers que no quedan timers al desmontar.
- **No inventar progreso:** el navegador solo sabe que el sondeo tarda; no puede conocer la
  etapa real del backend. Se permiten señales honestas (texto escalonado, contador de segundos,
  animación), nunca porcentajes, barras que avancen solas ni etapas inventadas («cargando
  datos»). El texto debe decir «puede tardar», no dar por hecho un tiempo; el error real sigue
  siendo el `Alert` con «Reintentar».
- **Preview y accesibilidad:** cualquier botón/checkbox esqueleto debe ser un `Box`/`Skeleton`
  no interactivo; si se usan `<Button>` falsos, `aria-hidden` no basta para evitar foco: no
  usarlos. Sin `tabIndex` ni `role` de control. No debe esconder el mensaje ni mover el foco.
- **Animación y recursos:** solo ligera (shimmer/barrido, puntos, fade, pulso suave) con
  MUI/CSS ya presentes; sin librerías nuevas, sin parpadeos ni movimiento brusco; con
  `prefers-reduced-motion: reduce` todo queda estático. Para no saturar la página: animar solo
  `transform`/`opacity` (compositado), nada de layout ni `requestAnimationFrame`/`setInterval`
  por frame, pocos nodos animados (≤ ~5 filas/tarjetas, un shimmer por bloque), sin canvas,
  vídeo ni fondo animado, y limpiar timers al desmontar. El contador, si se usa, no debe
  saturar al lector de pantalla (no reanunciar cada segundo).
- **CLS/maquetación:** el preview puede tener otra altura que la vista real; no fijar alturas
  rígidas que recorten la vista; en `xs` comprobar que no hay scroll horizontal (el preview
  debe poder ocultarse o simplificarse).
- **Tests con literales:** `AppShell.test.tsx:65` afirma «Comprobando acceso…»; actualizarlo
  junto con el copy elegido. Si el copy final conserva el literal como título, el cambio de
  test es mínimo.
- **Presupuesto:** `AppShell` es carga inicial; el preview con MUI Skeleton/Box no debe arrastrar
  imports de features ni iconos nuevos sin medir; `perf:check` puede subir por los componentes
  nuevos: medir antes/después y anotar el tamaño inicial y el Δ en §13; si se acerca al tope, se
  simplifica el preview o se acorta el copy/estructura, no se sube el límite.
- **Coordinación con d-36:** si d-36 aún no está implementado, la ruta no cambia durante
  `checking`; el preview funciona con `pathname` actual y no depende de esa rama. Si d-36 se
  implementa, no tocar sus atajos.
- **Pruebas de tiempo:** usar `vi.useFakeTimers()` y `act`/`advanceTimersByTime`; restaurar
  timers reales en `afterEach` para no afectar al resto de la suite.

## 10. Criterios de cierre

- [ ] Estado de espera (D-1/D-2): con `checking` y sin error se ven título y apoyo claros y al
      menos una señal de vida que cambia con el tiempo (texto escalonado, contador o animación);
      nunca queda solo el spinner mudo ni se inventa progreso/porcentaje.
- [ ] Error y reintento: el `Alert` actual con «Reintentar» se conserva con su texto; al
      reintentar se vuelve a la espera inicial y el temporizador/señales se reinician.
- [ ] Preview (si el implementador lo incluye): esqueleto decorativo por ruta, `aria-hidden`,
      sin controles enfocables ni datos/peticiones, cambia con `pathname` (incluido d-36 D-5 si
      aplica), animación opcional apagada por `prefers-reduced-motion`, sin scroll horizontal en
      390 px.
- [ ] Accesibilidad (D-5): `role="status"` + `aria-live="polite"`, spinner/preview
      `aria-hidden`, error `role="alert"`, sin foco automático; `prefers-reduced-motion`
      respetado.
- [ ] Rendimiento (§5.7): `perf:check` en verde dentro de 250/200 kB con el Δ del chunk inicial
      anotado en §13; animación solo CSS/MUI con `transform`/`opacity`, pocos nodos, sin
      librerías, bucles por frame ni peticiones extra; timers limpiados al desmontar.
- [ ] `AuthProvider`, `probeAccess`, guard, atajos, rutas y textos ajenos intactos; solo
      archivos de §6 más tests.
- [ ] Tests nuevos/actualizados de §7.1; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [ ] Ficha actualizada en sitio (cabecera 🟡, §10, §13 con evidencia, texto/umbral/animación y
      si hubo preview); el responsable revisa en vivo y pasa la cabecera a ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `a7c00ea` (2027-01-02) |
|---|---|
| Sondeo de acceso | `frontend/src/app/providers/AuthProvider.tsx:15,29-55,69-73` · `frontend/src/app/providers/authContext.ts:3-10` · `frontend/src/shared/api/http.ts:180-204` |
| Pantalla de espera y guard | `frontend/src/app/AppShell.tsx:19-44,68-90,91-115` |
| Rutas y Suspense | `frontend/src/app/routes.tsx:18-31,33-48` |
| Tests actuales | `frontend/src/app/AppShell.test.tsx:60-68,70-83` · literal `Comprobando acceso` en `AppShell.tsx:38` y `AppShell.test.tsx:65` |
| Relación con d-36 | `frontend/docs/issues/issue_d-36_atajos_pistas_teclado.md` (D-5: `Alt+1..5` durante `checking`) · PR #227 mergeada (docs) |
| GitHub | #185 (OPEN, origen) · PR #199 (CLOSED sin mergear) · PR #227 (MERGED, docs d-36) |

**Patrones públicos de espera (contexto para el implementador; no verificados en el repo, consultar si aportan):**
- Render (interstitial 503): el texto avanza con el estado («Incoming HTTP request detected…» → «Service waking up…» → «Application loading») y la página recarga sola al responder — captura documentada en https://github.com/bex-co/bex/blob/main/docs/render-artifacts/wake-interstitial.md.
- Glitch: pantalla «Waking up…» con puntos animados por CSS, fondo que se dibuja solo y la nota «inactive projects go to sleep and wake up on request» — https://gist.github.com/jakejarvis/c21bf37343f7f20788f55f04301622d0.
- Dormeto (waiting page): barra que se llena hacia un tiempo típico de despertar (tope 95 %), contador de segundos y aviso «Taking longer» — https://dormeto.com/waiting-page.html.
- server-active-indicator (npm): banner «waking» solo si el backend tarda más de 3 s, con contador de segundos y respeto a `prefers-reduced-motion` — https://kashif-rezwi.github.io/work/server-active-indicator/.
- Mensajes rotativos con carácter: Slack («Warming up the hamsters…») y Discord (líneas y tips de carga) — https://gist.github.com/ClintonLang/399a539046e21083ffe99cd7f5369788 y https://gist.github.com/wavedevgit/0ee5b85f2aa63f716f70f01e14165c9e.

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

Pendiente al implementar: el implementador documenta en §13.2/§13.3 lo que eligió (textos,
umbral, animación y si hubo preview); el responsable revisa en vivo y pasa la cabecera a ✅ (no
hay decisiones bloqueantes: D-2..D-5 son margen de diseño delegado, ver §5.6).
