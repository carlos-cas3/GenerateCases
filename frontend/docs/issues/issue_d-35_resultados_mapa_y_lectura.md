# Issue d-35 — Resultados: mapa de cobertura y lectura continua en `/results/:id`

> **Estado:** 🟡 implementada sin revisar (2026-12-30).
> **Rama:** `issue_d-35`, creada desde `origin/main` `b17edba`.
> **Tipo:** frontend, sin cambios de backend ni dependencias nuevas.
> **Sustituye en pantalla a:** el explorador radial de d-10.
> **Decisión:** el responsable eligió en chat las propuestas 2 y 3 de
> `docs/prototipos/trazabilidad-resultados/` (2026-12-30).

## 1. Problema

La vista radial muestra un artefacto y sus vecinos. El panorama hay que reconstruirlo nodo a nodo:
en una generación real de 34 HU, 41 RF y 67 CP, 13 RF se quedaron sin casos porque P4 no los asignó
a ningún clúster, y eso solo se veía abriendo el panel de huecos.

## 2. Solución

- **Mapa** (entrada): recorrido HU → RF → clúster → RF con casos → CP y una tarjeta por RF. Se
  agrupa por clúster o actor y se colorea por casos, calidad de la historia o afinidad. Los RF sin
  clúster van primero. Al elegir uno, el panel muestra la cadena completa con los pasos.
- **Lectura**: cada HU junto a sus RF y CP, con los pasos desplegables en el sitio, índice por actor
  y filtros. Los RF sin historia y los CP sin requisito tienen sección propia: nada se oculta.
- **URL**: `?vista=lectura&sel=<id>`. La selección se conserva al cambiar de modo y no añade
  entradas al historial del navegador.

## 3. Decisiones técnicas

- Los datos salen de `GET /generations/{id}/results-bundle`: una petición con los pasos incluidos,
  en vez de cinco listas y una petición por CP.
- `services/coverageModel.ts` (puro) enlaza la cadena. `TraceabilityGraph` se conserva para la
  búsqueda global.
- El título corto del RF solo quita «El sistema debe permitir al <actor>» cuando el actor coincide
  con el rol de la historia; el texto completo está en el panel y en el tooltip.

## 4. Pendiente de decidir

`GraphView`, `Minimap`, `layout/radial`, `ArtifactDrawer`, `IssuesPanel`, `getBundle`, `getTestCase`
y la dependencia `cytoscape` ya no se usan en pantalla. Se dejan en el repo hasta que el responsable
confirme su retirada.
