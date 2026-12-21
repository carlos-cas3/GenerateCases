# Rendimiento del frontend: línea base y presupuesto

Medición del 2026-12-17 sobre `bun run build` (Vite 8.3.4) servido con `bun run preview`
(gzip, HTTP/1.1) y abierto en Chromium headless. La red se simuló con CDP: **Slow 4G**
(1,6 Mbps de bajada, 150 ms de RTT) y **CPU 4×** más lenta (perfil móvil de Lighthouse).

## Resultados medidos

| Escenario | FCP | LCP | JS transferido |
|---|---:|---:|---:|
| Local sin límites, caché vacía | 0,07 s | 0,08 s | 222 kB |
| Slow 4G + CPU 4×, caché vacía | 1,57 s | 1,77 s | 222 kB |
| Segunda visita, Slow 4G + CPU 4× (caché) | 0,52 s | 0,72 s | 2 kB |

- El umbral de «bueno» para LCP es **≤ 2,5 s** y para el INP **≤ 200 ms** (Core Web Vitals).
  Con el peor perfil probado la primera carga queda en 1,8 s: dentro de «bueno».
- La medición usa gzip; Vercel sirve **brotli** (186,5 kB en vez de 219,4 kB en la carga
  inicial) sobre HTTP/2, así que el caso real es algo mejor que la tabla.
- En `vite preview` no hay backend (`/api` devuelve 404), por eso el elemento LCP de la
  prueba es el aviso «No se pudo conectar…». En producción será el texto
  «Comprobando acceso…» del guard de `AppShell`, de tamaño parecido.
- Backend en Render (medido desde Lima, instancia caliente): TTFB de 0,14–0,18 s en
  `GET /api/v1/documents?limit=1`. En frío (plan gratuito) la instancia puede tardar
  decenas de segundos en despertar: eso pesa mucho más en la «lentitud percibida» que el
  tamaño del bundle, porque `AuthProvider` no pinta la vista hasta que responde el sondeo.

## Qué se descarga al abrir «/»

Seis archivos JS (702,9 kB crudos / **219,4 kB gzip** / 186,5 kB brotli), sin CSS bloqueante
(los estilos los inyecta Emotion desde el JS):

| Archivo | gzip | % |
|---|---:|---:|
| `vendor-mui` (MUI + Emotion) | 111,6 kB | 51 % |
| `vendor-react` (React + router) | 95,2 kB | 43 % |
| `index` (código propio: shell, router, vista índice) | 9,8 kB | 4,5 % |
| `useAsyncData`, `statusConfig`, runtime | 2,7 kB | 1,2 % |

Las demás vistas ya van por ruta con `React.lazy` (`src/app/lazyRoutes.tsx`): al navegar
se descargan `generation` (9,7 kB gzip), `DocumentsRoute` (8,2 kB), `history` (7,0 kB),
`browser` (6,3 kB), `GenerationsRoute` (5,2 kB), `stageProgress` (3,6 kB) y
`SettingsRoute` (1,2 kB). El chunk más pesado de la app es `traceability` (cytoscape,
**148,7 kB gzip**), y ni siquiera está en la ruta `/results`: `TraceabilityPage` lo carga
con un `lazy()` propio (`TraceabilityExplorer`), así que solo se descarga al abrir el
explorador de trazabilidad.

## MUI frente a CSS: qué cuesta de verdad

- La comparación honesta no es «MUI contra una página HTML con CSS» (esa página pesaría
  20–50 kB en total y no hace lo mismo), sino contra **otra app React** hecha con CSS
  Modules o Tailwind: React + router siguen costando ~95 kB gzip, y el CSS de utilidades
  añade ~10–20 kB gzip. Total ~110 kB gzip frente a ~220 kB: se ahorra aproximadamente
  la mitad del JS inicial, a cambio de reescribir los 49 componentes de MUI y 34 iconos que
  la app usa hoy.
- Ese costo fijo de MUI (~110 kB gzip) corresponde solo a los componentes que la app
  importa: los imports son por ruta (`@mui/material/Button`, `@mui/icons-material/X`),
  no el barril de la librería, así que el tree-shaking ya está aprovechado. No hay
  «una librería pesada» que arreglar con una config de Vite: lo que queda es el precio
  de la librería en sí.
- Lo que la mayoría de páginas reales hace con esto: (1) acepta la librería si el
  calendario de entrega manda y el presupuesto de carga se cumple —es este caso—;
  (2) parte por ruta y por vista pesada, que también es este caso; (3) separa los
  vendor chunks con hash para que el navegador los conserve en caché entre despliegues
  (`vite.config.ts` ya lo hace: `vendor-react` y `vendor-mui`); (4) cuando el negocio
  exige un primer render más liviano, migra a Tailwind/CSS Modules o a una librería de
  primitivas sin estilos (Radix + Tailwind); (5) añade presupuestos en CI para que el
  peso no crezca sin que nadie lo note — eso es `scripts/perf-budget.mjs`.

## Presupuesto automático

`bun run perf:budget` (compila y comprueba) o `bun run perf:check` (solo comprueba, sobre un
`dist/` ya compilado) reconstruyen la carga inicial desde `dist/index.html` (entrada +
`modulepreload` + imports estáticos; ignora los `import()` dinámicos) y fallan si:

- carga inicial > **250 kB gzip** (hoy 219,4 kB, ~14 % de margen);
- algún chunk diferido > **200 kB gzip** (hoy 148,7 kB).

La CI del frontend (`.github/workflows/frontend-ci.yml`) ejecuta `bun run perf:check` en el
job `ci`, justo después de «Build application». Si falla, el job `ci` queda en rojo y el job
`deploy` no se lanza, porque depende de él (`needs: ci`); en un PR el check aparece en rojo.
Para que además impida fusionar el PR, la rama `main` debe exigir ese check en su
protección/ruleset (hoy `main` no está protegida: GitHub permite fusionar en rojo).

Para repetir la medición en el navegador: `bun run build && bun run preview` y luego abrir
la pestaña Red o Lighthouse en el perfil móvil. Si llega el caso de querer bajar de
~110 kB gzip, la palanca es la capa de UI (Tailwind/CSS Modules), no una optimización
puntual de Vite; el resto de la app (rutas lazy, vendor cacheable, iconos por ruta) ya
está en el estado recomendable.
