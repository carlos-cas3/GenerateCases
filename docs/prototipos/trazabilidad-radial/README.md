# Explorador radial de trazabilidad

Prototipo funcional (React + TypeScript + Cytoscape.js) para recorrer la trazabilidad entre los artefactos generados al analizar un documento de requisitos:

```
Documento → Clusters semánticos → Casos de prueba → Requisitos funcionales (RF) → Historias de usuario (HU)
```

La visualización es radial tipo sistema solar: el artefacto seleccionado queda al centro y sus relaciones directas se distribuyen en órbitas. Al profundizar, las órbitas de los niveles anteriores se conservan hacia el exterior, de modo que el recorrido de origen permanece visible y navegable sin depender de un breadcrumb.

## Cómo ejecutarlo

Requisitos: Node.js 18 o superior.

```bash
cd trazabilidad-radial
npm install
npm run dev
```

Abrir la URL que imprime Vite (por defecto http://127.0.0.1:5173).

Para compilar la versión de producción:

```bash
npm run build
npm run preview
```

## Qué incluye

- **Nodos con identificador y conteo**: las cajas muestran el ID y el número de relaciones del siguiente nivel; el foco se pinta en blanco y el resto usa una paleta intensa por tipo (azul, violeta, verde, ámbar y rosa), sin emojis. Los nombres completos están en el tooltip y el drawer.
- **Órbitas identificables por nivel**: cada circunferencia tiene color, grosor y patrón de línea propios (sólido, discontinuo, punteado, etc.); el nivel se reconoce por el color de sus nodos y su anillo, sin etiquetas ni leyenda.
- **Cambio de foco sin deslizamiento**: al seleccionar una caja, los nodos aparecen directamente en su posición final y un fundido breve cubre el reordenamiento; no hay animación de acomodo que provoque saltos.
- **Navegación radial por los cinco niveles**: documento, clusters, casos de prueba, RF y HU. Al seleccionar un nodo este pasa al centro: el siguiente nivel se distribuye en la órbita interior y las órbitas exteriores conservan el recorrido de origen con un nodo por nivel. La relación se lee por la posición orbital, sin flechas ni líneas de conexión.
- **Acceso directo a cualquier nivel visitado**: cada nodo de las órbitas exteriores representa un nivel anterior y puede seleccionarse para volver a él; el foco se mantiene centrado.
- **Enfoque en la primera circunferencia**: al navegar, el zoom encuadra el nodo enfocado y su primera órbita interior, sin alejarse para mostrar toda la estructura; el conjunto completo se consulta en el minimapa.
- **Detalle bajo demanda**: cada caja lleva un botón «i» que abre el drawer de ese artefacto; el nodo central añade «Inicio» a su izquierda para volver al documento de origen. Si el drawer ya estaba abierto, sigue al nuevo foco.
- **Tooltip de identificación**: al pasar el cursor se muestra el ID, el tipo y el nombre del artefacto, siempre dentro del lienzo: si no cabe arriba se voltea y se desplaza.
- **Minimapa de navegación**: vista general en la esquina inferior derecha; al hacer clic o arrastrar se desplaza rápidamente el encuadre, con controles de zoom y ajuste.
- **Zoom con rueda acelerado**: el zoom sigue al puntero con una sensibilidad mayor que la predeterminada.
- **Relaciones de muchos a muchos**: un caso de prueba puede verificar varios RF, un RF puede derivar de varias HU y una HU puede originar varios RF. No se duplican artefactos.
- **Buscador global** (`/` para enfocar): busca por identificador, nombre o descripción en los cinco tipos; cada resultado muestra tipo, identificador, nombre y ruta de trazabilidad, y abre directamente el artefacto.
- **Diagnóstico de huecos**: chip en el header con el número de artefactos que incumplen las relaciones esperadas (documento→clusters→casos→RF→HU y el origen inverso: RF con casos que lo verifiquen, HU con RF que deriven). El panel los lista agrupados («Caso de prueba sin RF que verifique», «Requisito sin casos de prueba»…) y cada fila lleva el artefacto al centro del grafo. Los nodos con hueco se dibujan con borde rojo discontinuo y la leyenda lo indica. El escenario base incluye 5 huecos de ejemplo; el grande está completo (chip verde «Trazabilidad completa»).
- **Drawer de información**: detalles por tipo de artefacto, relaciones directas clicables, ruta de trazabilidad, copiado de identificador y carga simulada del contenido completo.
- **Agrupación visual**: cuando un nodo tiene más de 12 relaciones del mismo tipo, se muestran grupos («10 casos de prueba · expandir») que no alteran la estructura real y pueden expandirse con un clic.
- **Carga progresiva**: al enfocar un artefacto solo se consultan sus relaciones directas; los resultados se guardan en caché. La latencia está simulada para representar la carga remota.
- **Tres escenarios de datos**: base con 5 huecos (10 casos de prueba, 15 RF, 8 HU), base completa (el mismo contenido sin huecos, para comparar el diagnóstico) y grande (148 casos, 60 RF, 30 HU, incluido un cluster de 40 casos para probar la agrupación).

## Interacciones

- Clic en un nodo → se convierte en el centro; el siguiente nivel queda en la órbita interior y el recorrido de origen se conserva en las órbitas exteriores. El drawer no se abre automáticamente.
- Botón «i» de una caja → abre el drawer de ese artefacto.
- Botón «Inicio» (a la izquierda del nodo central) → vuelve al documento de origen.
- Clic en un nodo agrupado → se expande el grupo.
- Rueda del ratón → zoom siguiendo el puntero; arrastrar el fondo → desplazamiento.
- Clic o arrastre en el minimapa → mueve la vista a esa zona.
- Botones `+`, `−` y `⤢` del minimapa → zoom y reencuadre del foco.
- Clic en la ruta de trazabilidad del drawer → regresar a ese contexto.
- `Esc` → cierra el drawer.

## Estructura del proyecto

```
src/
  types.ts                  Modelo de artefactos, relaciones y metadatos visuales
  data/mockData.ts          Escenarios de datos simulados (base y grande)
  data/repository.ts        Índices, carga progresiva, caché, búsqueda y rutas
  layout/radial.ts          Cálculo de órbitas, recorrido de origen, agrupaciones y etiquetas
  components/GraphView.tsx  Render de Cytoscape, encuadre centrado, minimapa y órbitas SVG
  components/Minimap.tsx    Vista general interactiva del grafo
  components/SearchBar.tsx  Búsqueda global
  components/Drawer.tsx     Panel lateral de detalles
  App.tsx                   Composición, estado de navegación y escenarios
  styles.css                Tema visual
```

El modelo de artefactos, el de relaciones, la navegación, la búsqueda, la visualización y el panel de información están desacoplados en módulos independientes.

## Datos en un servicio real

El prototipo trabaja con datos locales, pero el flujo está pensado para no multiplicar consultas:

- Al enfocar un artefacto se piden únicamente sus relaciones directas con los campos mínimos (id, tipo y nombre). El grafo dibuja las cajas con el ID y el conteo de relaciones directas de inmediato.
- Los contadores que se muestran en las cajas salen de esa misma respuesta o de una consulta agregada por lote para los IDs visibles; no se hace una consulta por nodo. En el prototipo los datos son locales, por eso están disponibles al instante.
- Para relaciones grandes se pagina o se agrupa en el servidor (`LIMIT`/`OFFSET`), devolviendo el total del grupo. El cliente mantiene una caché por artefacto y por foco; el prototipo ya simula esa caché y la carga progresiva.
- Los nombres y descripciones se hidratan por lotes o bajo demanda; el ID es suficiente para pintar la caja y mantener la navegación fluida.
- El diagnóstico de huecos no se calcula en el cliente: una consulta agregada por tipo (anti-join sobre la tabla de relaciones) devuelve el resumen y la lista paginada de artefactos con relaciones faltantes; el flag por nodo viaja dentro de la respuesta de vecinos, de modo que el grafo se pinta sin consultas adicionales. En conjunto, la vista hace una llamada por acción del usuario (enfocar un artefacto, buscar, abrir el detalle), nunca una por nodo visible, y no hay sondeo constante: los datos se invalidan al terminar una generación.

## Notas

- Los datos son simulados y se generan localmente; no hay backend.
- Para retomar el trabajo en otra sesión, leer `ESTADO.md`; resume el estado funcional, las decisiones de diseño y los siguientes ajustes.
- El foco y las transiciones usan Cytoscape.js con posiciones radiales calculadas; el encuadre mantiene siempre el nodo enfocado en el centro del lienzo. Al cambiar de foco, las posiciones se aplican instantáneamente y un fundido breve oculta el reordenamiento, sin animar el desplazamiento de los nodos. Las órbitas y el brillo central se dibujan con SVG sincronizado al zoom y al desplazamiento. No se dibujan aristas: los niveles se representan con la órbita interior (siguiente nivel) y las exteriores (recorrido de origen). La ruta completa permanece disponible en el drawer; el breadcrumb se eliminó al quedar representado por las órbitas.
- La aplicación está pensada como prototipo de validación del comportamiento, no como producto final.
