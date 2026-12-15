# Estado del proyecto — Explorador radial de trazabilidad

Actualizado: 2026-12-13

## Ubicación y ejecución

- Proyecto: `C:\Users\ca\OneDrive\Desktop\test\trazabilidad-radial`
- Arranque: `cd C:\Users\ca\OneDrive\Desktop\test\trazabilidad-radial && npm run dev`
- URL local: http://127.0.0.1:5173/
- Build: `npm run build`
- Stack: Vite 5 + React 18 + TypeScript + Cytoscape.js. Datos simulados, sin backend.

## Estado funcional actual

- Navegación radial por cinco niveles: documento → clusters → casos de prueba → RF → HU.
- El artefacto enfocado queda al centro; el siguiente nivel va en la órbita interior y el recorrido de origen se conserva en órbitas exteriores (un nodo por nivel anterior), distribuidas en espiral.
- El zoom encuadra solo el foco y la primera circunferencia, no toda la estructura; el minimapa muestra el conjunto.
- Sin flechas ni aristas: la relación se lee por la posición orbital.
- Sin breadcrumb. Hay «i» por caja para el drawer y «Inicio» a la izquierda del nodo central; la ruta canónica completa está en el drawer.
- El drawer no se abre al seleccionar una caja: se abre con el «i» de cada caja; si está abierto, sigue al nuevo foco.
- Cajas con identificador y conteo directo (`CL-002` / `4 casos`, `RF-004` / `1 HU`). El foco es blanco; el resto usa paleta intensa por tipo (azul #3B82F6, violeta #8B5CF6, verde #10B981, ámbar #F59E0B, rosa #EC4899). Sin emojis en la interfaz.
- Cada circunferencia tiene color, grosor y patrón de línea propios; las etiquetas de nivel y la leyenda se eliminaron: el nivel se distingue por el color.
- El cambio de foco no anima posiciones: aplica el layout final y lo cubre con un fundido breve (`.graph-fade`). Se eliminó la animación de acomodo porque producía saltos raros.
- Agrupación visual cuando un tipo supera 12 relaciones; se puede expandir. Escenarios: base (10 CP, con 5 huecos), base completa (mismo contenido sin huecos) y grande (148 CP, con un cluster de 40 casos).
- Búsqueda global por ID, nombre o descripción, con ruta canónica y apertura directa.
- Zoom con rueda acelerado (~1.24× por muesca) siguiendo al cursor; minimapa con clic/arrastre para mover el encuadre.
- Carga progresiva simulada y caché por artefacto en `src/data/repository.ts`.
- Navbar del host replicado en esta carpeta (`src/components/HostNav.tsx`): marca TestGen, ítems Generación · Historial · Comparación · Trazabilidad (activo, subrayado azul #3459B8) y drawer en pantallas < 900 px. El explorador radial sigue debajo ocupando el resto del viewport; los demás ítems del navbar no tienen pantalla en este prototipo. Paleta y tipografía tomadas del tema de GenerateCases (primary #3459B8, texto #172033/#64748B, divisoria #E2E8F0, Inter).
- Tema claro estilo TestGen: fondo #F8FAFC, tarjetas blancas con borde #E2E8F0 y radio 16, sombras suaves, tipografía Inter. El antiguo topbar oscuro se sustituyó por un header de página («Trazabilidad de artefactos» + buscador + escenarios) y el grafo vive dentro de una tarjeta blanca; minimapa, leyenda, chips y drawer son superficies blancas translúcidas. Los badges de tipo usan la variante `strong` de `ARTIFACT_META` (color oscuro para texto legible sobre fondos claros); los nodos, anillos y puntos usan la variante intensa.
- Diagnóstico de huecos (`src/components/IssuesPanel.tsx` + `computeGaps` en el repositorio): chip «N huecos» en el header (verde «Trazabilidad completa» cuando no hay), panel agrupado por tipo de hueco con salto directo al artefacto, y nodos con hueco marcados con borde rojo discontinuo. Reglas: documento→clusters→casos→RF→HU hacia abajo y origen inverso (RF con casos que lo verifiquen, HU con RF que deriven); un artefacto sin ninguna relación se reporta como aislado. El escenario base incluye 5 huecos de ejemplo (CP-006 sin RF, RF-007 y RF-015 sin casos, RF-012 sin HU, HU-008 aislada); el grande no tiene huecos.
- Marcadores sobre los nodos: cada caja lleva un botón «i» superpuesto (sincronizado con pan y zoom) que abre su drawer; el nodo central añade «Inicio» a su izquierda cuando no es el documento. El tooltip muestra ID, tipo y nombre y queda siempre dentro del lienzo (se voltea o desplaza si no cabe).

## Decisiones de diseño ya cerradas

- No usar gris para nodos no enfocados: fue probado y rechazado.
- No usar emojis en el canvas; el identificador es el texto principal.
- Los conteos sí se muestran en las cajas. En el prototipo salen del índice local; en un backend real deben venir de una consulta agregada por lote o de contadores denormalizados, nunca de una consulta por nodo.
- No duplicar el recorrido con breadcrumb: las órbitas y el drawer cubren esa función.
- El encuadre no debe alejarse para mostrar toda la estructura; el minimapa es la vista general.

## Archivos clave

- `src/types.ts` — modelo, metadatos, paleta pastel, variantes `strong` para tema claro y códigos de tipo.
- `src/data/mockData.ts` — escenarios base y grande.
- `src/data/repository.ts` — índices, vecinos directos, caché, búsqueda, rutas, conteos y diagnóstico de huecos.
- `src/layout/radial.ts` — órbitas, recorrido de origen, agrupación, etiquetas y estilos de anillo.
- `src/components/GraphView.tsx` — Cytoscape, encuadre centrado, fundido, rueda, órbitas SVG y minimapa.
- `src/components/Minimap.tsx` — proyección, viewport y navegación del minimapa.
- `src/components/Drawer.tsx`, `SearchBar.tsx` — detalle y búsqueda.
- `src/components/IssuesPanel.tsx` — panel de diagnóstico de huecos de trazabilidad.
- `src/components/HostNav.tsx` — réplica del topbar de GenerateCases (navbar con marca, ítems, activo y drawer móvil).
- `src/App.tsx` — estado de navegación, trail, drawer y escenarios.
- `README.md` — documentación funcional y estrategia para un servicio real.

## Verificación hecha en esta etapa

- `npx tsc --noEmit` y `npm run build` sin errores.
- Navegación por los cinco niveles, búsqueda por ID y texto, drawer manual, minimapa, agrupación/expansión y salto a ancestros probados en navegador.
- Sin aristas (`cy.edges().length === 0`), sin emojis, foco centrado y encuadre limitado a `ringIndex <= 1`.
- La selección de nodos no llama a `cy.animate` y usa el fundido.

## Próximos ajustes posibles

- Conectar un backend real con contrato de vecinos mínimos y conteos por lote.
- Afinar el modo responsive del minimapa y las etiquetas de anillo en pantallas pequeñas.
- Revisar hover/tooltips y accesibilidad de teclado si se requiere.
- Ajustar la estrategia de conteos según el volumen real de la base de datos.

## Continuar en otra sesión

Abrir una sesión nueva y pedir: «Lee `ESTADO.md` y `README.md` del proyecto trazabilidad-radial y continúa desde ahí». El proyecto, la configuración y este resumen persisten; no hace falta volver a cargar toda la conversación.
