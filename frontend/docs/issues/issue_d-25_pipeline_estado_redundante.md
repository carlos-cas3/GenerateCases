# Issue d-25 — Pipeline: quitar el estado duplicado en la tarjeta de etapa y en el detalle

> **Estado:** ✅ cerrado (2026-12-29): confirmado por el responsable en chat («ya está comprobado que sí funcionan correctamente»); implementación mergeada en `main` con la PR #196 (`bead890`); evidencia y cierre en §13.
> **Rama:** el `.md` y la implementación viven en `main`: la PR #186 (`1a28a60`, 2026-12-28) trajo
> los issues d-24 a d-29 y la PR #196 (`bead890`, 2026-12-29) la implementación de d-25; la rama de
> este cierre (`docs/cierre-d-13-d-24-a-d-29`) solo actualiza la documentación.
> **Numeración:** d-25. **NO consume** d-23 (🔲 redactado en `main`), d-24, d-26, d-27, d-28 ni d-29
> (redactados en esta misma tanda); el siguiente libre es d-30. Comprobado el 2026-12-28 en
> todas las ramas remotas y locales y en GitHub: no existía d-25.
> **Prioridad:** baja · **Depende de:** nada funcional · **Tipo:** frontend (`StageRail`, el
> bloque «Resumen» de `StageDetailDialog` y sus tests); sin backend, sin contrato, sin
> dependencias nuevas
> **Relacionado en GitHub:** **#181** (CLOSED, «Ver pipeline - Vista de 'Historial de
> Generaciones'»): al abrir el pipeline desde el Historial, la cabecera de cada etapa «PX» ya
> muestra el estado a la izquierda y abajo se repite con texto; y al abrir «Ver detalle» la
> etiqueta «Estado: Completado» repite el chip que ya está arriba a la derecha.
> **Interpretación de #181 (2026-12-28):** la duplicación está (1) en la tarjeta de etapa del
> carril (`StageRail`): icono de estado en la cabecera + `StatusChip` con el texto debajo; y
> (2) en el diálogo de detalle (`StageDetailDialog`): `StatusChip` en la cabecera + métrica
> «Estado» del bloque «Resumen». Se quita la repetición y se conserva **un** indicador por
> sitio (el icono en la tarjeta; el chip en la cabecera del diálogo), sin perder el estado
> para lectores de pantalla. El responsable confirmó esta lectura en chat el 2026-12-28.
> **Nota de uso:** §2 y §5 son la recolección verificada sobre `origin/main` `58ab92d` el
> 2026-12-28. Quien implementa contrasta §2 con el árbol vivo antes de tocar; si algo no
> coincide, lo anota en §13 y lo consulta, no lo corrige en silencio. Sin sistema de fases
> (convención del frontend, 2026-12-10): el estado 🔲/🟡/✅ vive solo en esta cabecera.
> **Decisiones de redacción (2026-12-28; D-1 y D-3 confirmadas por el responsable en chat el
> 2026-12-28):** D-1 en la tarjeta de etapa se quita la fila de estado entera (`StatusChip` +
> duración, `StageRail.tsx:144-151`) y el texto de estado pasa a un `span` oculto asociado
> con `aria-describedby` (el icono de la cabecera se queda como única señal visual); D-2 en
> el diálogo se quita solo la métrica «Estado» del bloque «Resumen» (nada más del diálogo) y
> el chip de la cabecera queda como única señal; D-3 la duración se coloca en la cabecera de
> la tarjeta, entre paréntesis tras el código `PX` (`P1 (12 s)`); D-4 etiquetas de estado
> sin cambios (`statusConfig`).

## 1. Qué hay que hacer (resumen ejecutivo)

En la vista de seguimiento de una generación (`ExecutionPage`), el carril de etapas
(`StageRail`) muestra el estado de cada etapa **dos veces**: el icono con color y forma en la
cabecera (`StatusIcon`) y, debajo del título, un `StatusChip` con el texto («Completada»,
«En ejecución», «Omitida»…). Como el icono ya identifica el estado, sobra el chip con texto.

En el diálogo de detalle de una etapa (`StageDetailDialog`), el estado también sale dos
veces: el `StatusChip` de la cabecera (arriba a la derecha) y la fila «Estado» del bloque
«Resumen» (`MetricGrid`).

El cambio:

1. **Tarjeta de etapa (`StageRail`)**: se elimina la fila de estado que va bajo el título
   (`StatusChip` y duración, `StageRail.tsx:144-151`); se queda el `StatusIcon` de la
   cabecera. La duración (`durationLabel`) sube a la cabecera, entre paréntesis a
   continuación del código `PX` (`P1 (12 s)`). Para no perder el estado para lectores de
   pantalla (el icono es `aria-hidden`), se añade un texto solo-para-lectores con la
   etiqueta del estado y el botón de la tarjeta lo referencia con `aria-describedby`.
2. **Diálogo de etapa (`StageDetailDialog`)**: se quita solo la métrica «Estado» del bloque
   «Resumen» (quedan Duración, Inicio y Fin); el `StatusChip` de la cabecera se mantiene y
   nada más del diálogo cambia.

Sin cambios de comportamiento, de textos visibles de estado ni del contrato de componentes
compartidos (`StatusChip`, `StatusIcon`, `statusConfig`).

## 2. Contexto del problema (qué hace hoy el código)

Refs verificadas sobre `origin/main` `58ab92d` el 2026-12-28.

### 2.1 Tarjeta de etapa en el carril (`StageRail`)

- Cada etapa es un `li` con un `ButtonBase` (`StageRail.tsx:56-223`) cuyo nombre accesible es
  `Ver detalle de la etapa ${position}: ${stage.title}` (`:61-64`).
- **Cabecera** (`:100-127`): `StatusIcon status={stage.status}` (`:101`) + el código `PX`
  (`:102-107`) + advertencias si las hay (`:108-126`).
- **Título** (`:129-142`).
- **Fila de estado** (`:144-151`): `<StatusChip status={stage.status} />` (`:145`) y, si
  existe, `stage.durationLabel` como `caption` (`:146-150`). El chip compone icono +
  etiqueta de texto (`StatusChip.tsx:16-40`; etiquetas en `statusConfig.ts:21-24`).
- **Conteos / resumen** (`:153-183`), error si falló (`:185-200`) y el texto «Ver detalle»
  (`:202-204`).
- `StatusIcon` pinta el icono (forma + color) con `aria-hidden` en todas sus ramas
  (`StatusIcon.tsx:12-41`), de modo que hoy el único texto accesible del estado es la etiqueta
  del `StatusChip`.

### 2.2 Diálogo de detalle (`StageDetailDialog`)

- La cabecera (`StageDetailDialog.tsx:620-632`) lleva el título `N. Etapa` (`:622-624`), el
  `StatusChip` a la derecha (`:625`) y, si existe, el `summary` debajo (`:627-631`).
- La pestaña «Resumen» renderiza `SummaryBlock` (`:298-311`), que arma un `MetricGrid`
  (`:251-294`) con cuatro filas: **Estado** con otro `StatusChip` (`:304`), Duración
  (`:305`), Inicio (`:306`) y Fin (`:307`). El comentario de `:300` ya anota que descripción
  y posición viven en la cabecera; falta retirar aquí el estado.

### 2.3 Tests que miran esto hoy

- `StageRail.test.tsx:95-99` afirma los textos de estado de las cinco etapas de ejemplo
  (`Completada`, `En ejecución`, `Omitida`, `Fallida`, `Cancelada`) y `:100` la duración
  (`12 s`); `:111-118` busca las tarjetas por su nombre accesible
  (`Ver detalle de la etapa 1: Segmentación`, etc.).
- `StageDetailDialog.test.tsx:71-80`: el heading «1. Segmentación» se comprueba en `:71` y el
  summary en `:72`; `:73` afirma que hay **dos** «Completada» (`getAllByText('Completada')` con longitud 2: chip de
  cabecera + chip de Resumen); `:74` busca la etiqueta `Estado`; `:75-80` comprueban Duración,
  Inicio y Fin.
- `ExecutionPage.test.tsx:201,370,527` buscan tarjetas por el mismo nombre accesible; nada
  más del test depende del chip de la tarjeta. `ExecutionPage.test.tsx:279,471` miran el chip
  de la cabecera de la página (no se toca).

### 2.4 Restricciones del repo que la implementación debe respetar

- El estado no puede desaparecer para lectores de pantalla: el icono es `aria-hidden`
  (`StatusIcon.tsx:22-39`) y el `aria-label` actual del botón de la tarjeta no incluye el
  estado (`StageRail.tsx:63`).
- El patrón de texto solo para lectores ya existe en el repo (`visuallyHidden` en
  `DataTable.tsx:101-108`); se reproduce localmente o se comparte sin tocar `DataTable`.
- `StatusChip`, `StatusIcon` y `statusConfig` son compartidos y los usan otras vistas
  (cabecera de `ExecutionPage`, tablas, `TraceabilityExplorer`): no se cambian.
- Sin dependencias nuevas; `lint`, `build`, `test`, `test:coverage` y `perf:check` en verde.

## 3. Objetivos medibles

1. En cada tarjeta de etapa del carril hay **un solo** indicador visual de estado (el
   `StatusIcon` de la cabecera): no se renderiza ningún `.MuiChip-root` ni la fila de estado
   bajo el título (`StageRail.tsx:144-151`).
2. El estado sigue disponible para lectores de pantalla: cada botón de tarjeta tiene una
   descripción accesible con la etiqueta del estado (`STAGE_STATUS_CONFIG`) y su nombre
   accesible actual no cambia.
3. La duración de la etapa, cuando existe (`durationLabel`), se muestra en la cabecera de la
   tarjeta entre paréntesis tras el código `PX` (`P1 (12 s)`) y en ningún otro lugar.
4. En el bloque «Resumen» del diálogo ya no aparece la etiqueta «Estado» ni un segundo chip;
   el chip de la cabecera del diálogo permanece, el estado se lee una sola vez dentro del
   diálogo y nada más del diálogo cambia.
5. Tests actualizados: `StageRail.test.tsx` (sin chip ni fila de estado dentro de la
   tarjeta, duración en la cabecera como `P1 (12 s)`, descripción accesible),
   `StageDetailDialog.test.tsx` (una sola «Completada», «Estado» ausente,
   Duración/Inicio/Fin presentes); comandos de §7.1 en verde.

## 4. Alcance

**Dentro**

- `frontend/src/features/generation/components/StageRail.tsx`: quitar la fila de estado
  entera (`StatusChip` + duración, `:144-151`), añadir el texto oculto de estado +
  `aria-describedby` en el `ButtonBase` (`:61-64`) y poner la duración entre paréntesis tras
  el código `PX` en la cabecera (`:102-107`).
- `frontend/src/features/generation/components/StageDetailDialog.tsx`: quitar solo la
  métrica de estado de `SummaryBlock` (`:304`) y el import de `StatusChip` si queda sin uso
  (ojo: sigue usándose en la cabecera, `:625`).
- `frontend/src/features/generation/components/StageRail.test.tsx` y
  `StageDetailDialog.test.tsx`: expectativas y casos nuevos.
- Este `.md` (cabecera a 🟡 y §13 al implementar).

**Fuera**

- `StatusIcon.tsx`, `StatusChip.tsx`, `statusConfig.ts` y cualquier otro uso del chip
  (`ExecutionPage.tsx:333`, tablas, `TraceabilityExplorer`).
- `ExecutionPage.tsx` (no hace falta tocarlo; los nombres accesibles no cambian) ni
  `ProgressBand`/`SummaryChips`.
- Cambiar etiquetas de estado, colores, iconos, textos de conteos, orden de bloques del
  diálogo o añadir estados nuevos.
- El diálogo de detalle de Trazabilidad u otras vistas.

## 5. Diseño

### 5.1 Tarjeta de etapa: un solo indicador visual (D-1, D-3)

- En `StageRail.tsx:144-151`, eliminar la fila entera (el `Box` con `StatusChip` y
  `durationLabel`): la tarjeta no pinta nada entre el título y los conteos.
- En la cabecera (`StageRail.tsx:100-127`), poner la duración entre paréntesis tras el
  código `PX`, dentro de la misma `Typography` del código:

```tsx
<Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
    <StatusIcon status={stage.status} />
    <Typography
        variant="caption"
        sx={{ fontWeight: 700, color: "text.secondary", letterSpacing: 0.5 }}
    >
        {stage.id.toUpperCase()}
        {stage.durationLabel ? ` (${stage.durationLabel})` : ""}
    </Typography>
    ...
```

  El texto queda `P1 (12 s)` cuando hay duración y `P2` cuando no la hay.
- En `StageTile`, añadir un `span` solo para lectores con el texto del estado, generado con
  `STAGE_STATUS_CONFIG[stage.status].label` (`statusConfig.ts:21-24`) —cubre también
  `skipped` = «Omitida»—, y asociarlo al botón con `aria-describedby`:

```tsx
const statusHelpId = useId();
const statusLabel = STAGE_STATUS_CONFIG[stage.status].label;
// ...
<ButtonBase
    onClick={onSelect}
    aria-label={`Ver detalle de la etapa ${position}: ${stage.title}`}
    aria-describedby={statusHelpId}
    ...
>
    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <StatusIcon status={stage.status} />
        <Typography ...>
            {stage.id.toUpperCase()}
            {stage.durationLabel ? ` (${stage.durationLabel})` : ""}
        </Typography>
        <Box component="span" id={statusHelpId} sx={visuallyHidden}>
            {statusLabel}
        </Box>
        ...
```

- `visuallyHidden` es el mismo objeto de `DataTable.tsx:101-108` (se copia como constante
  local del módulo o se comparte en `shared/` si se prefiere; no es obligatorio tocar
  `DataTable`). El `span` va dentro del `ButtonBase` para que la referencia sea válida.
- Se mantiene el `aria-label` actual (los tests que buscan las tarjetas por nombre no
  cambian); el estado se anuncia como descripción. El icono y el borde de estado
  (`StageRail.tsx:75-89`) siguen siendo la señal visual.
- Eliminar el import de `StatusChip` en `StageRail.tsx` si queda sin uso.

### 5.2 Diálogo: quitar la métrica «Estado» (D-2)

- En `StageDetailDialog.tsx:298-311`, quitar la fila `{ key: "status", ... }` (`:304`).
  `SummaryBlock` queda con Duración, Inicio y Fin; `MetricGrid` (`:251-294`) no cambia.
- La cabecera (`:620-632`) conserva su `StatusChip` (`:625`) como único estado del diálogo.
- No se toca el comentario de `:300` (sigue siendo cierto: descripción y posición en la
  cabecera) ni los textos de las otras métricas.

### 5.3 Decisiones fijadas

| D | Decisión | Estado |
|---|---|---|
| D-1 | En la tarjeta de etapa se elimina la fila de estado bajo el título (`StatusChip` + duración); el icono de la cabecera queda como única señal visual y el texto del estado se ofrece como descripción accesible (`span` oculto + `aria-describedby`), conservando el `aria-label` actual. | Fijada (responsable, chat 2026-12-28) |
| D-2 | En el diálogo de etapa se elimina solo la métrica «Estado» del bloque «Resumen»; el `StatusChip` de la cabecera se conserva y nada más del diálogo cambia. | Fijada por #181; confirmada (responsable, chat 2026-12-28) |
| D-3 | La duración de la etapa (`durationLabel`) se coloca en la cabecera de la tarjeta, entre paréntesis tras el código `PX` (`P1 (12 s)`). | Ajustada (responsable, chat 2026-12-28) |
| D-4 | Etiquetas, colores y componentes de estado (`statusConfig`, `StatusIcon`, `StatusChip`) no cambian. | Fijada (redacción, 2026-12-28) |

## 6. Archivos que cambian

| # | Archivo | Cambio |
|---|---|---|
| 1 | `frontend/src/features/generation/components/StageRail.tsx` | Quita la fila de estado entera (`StatusChip` + duración, `:144-151`); sube la duración a la cabecera entre paréntesis tras el código `PX` (`:102-107`, texto `P1 (12 s)`); añade `span` oculto con el estado y `aria-describedby` en el `ButtonBase` (`:61-64`); import de `useId`/`STAGE_STATUS_CONFIG`; retira import de `StatusChip` si sobra |
| 2 | `frontend/src/features/generation/components/StageDetailDialog.tsx` | Quita solo la fila «Estado» de `SummaryBlock` (`:304`); `StatusChip` sigue usándose en la cabecera (`:625`); nada más cambia |
| 3 | `frontend/src/features/generation/components/StageRail.test.tsx` | Ajusta/amplía: sin chip ni fila de estado dentro de la tarjeta, duración en la cabecera (`P1 (12 s)`), estado como descripción accesible, nombres accesibles intactos |
| 4 | `frontend/src/features/generation/components/StageDetailDialog.test.tsx` | «Completada» pasa de 2 a 1 ocurrencia (`:73`); «Estado» ausente (`:74`); Duración/Inicio/Fin siguen (`:75-80`) |
| 5 | `frontend/docs/issues/issue_d-25_pipeline_estado_redundante.md` | Este issue (cabecera 🟡, §10, §13 al implementar) |

**No se toca**

- `frontend/src/shared/components/{StatusIcon,StatusChip,statusConfig}.ts(x)` ni
  `DataTable.tsx`.
- `frontend/src/features/generation/pages/ExecutionPage.tsx` (el chip de la cabecera de la
  página y el resto de la vista quedan igual; los nombres accesibles de las tarjetas no
  cambian).
- `ExecutionPage.test.tsx` (salvo que algún test dependiera del chip de la tarjeta; a la
  fecha de redacción no lo hace).
- `frontend/src/features/traceability/**`, `history/**` y demás vistas.
- `package.json`/`package-lock.json`, configuración de Vite/Vitest/ESLint.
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

- `StageRail.test.tsx`:
  - En el test existente (`:31-…`), las tarjetas no contienen ningún chip ni la fila de
    estado: `expect(p2Tile.querySelector('.MuiChip-root')).toBeNull()` (o `queryByRole`
    equivalente) y la duración aparece una sola vez, dentro de la cabecera:
    `within(p1Tile).getByText('P1 (12 s)')`.
  - Las aserciones del código `P1` (`:122-123`) se ajustan: `P1` pasa a ser `P1 (12 s)`;
    `P4` (sin duración) sigue siendo `P4`. `screen.getByText('12 s')` (`:100`) ya no es el
    texto exacto de ningún nodo y se sustituye por la comprobación anterior.
  - Cada tarjeta tiene descripción accesible con su estado:
    `expect(screen.getByRole('button', { name: 'Ver detalle de la etapa 2: Requisitos' })).toHaveAccessibleDescription('En ejecución')`
    (y otro caso con una etapa `skipped` → «Omitida»).
  - Los nombres accesibles `Ver detalle de la etapa N: Título` se conservan (`:111-118`).
  - Si se copia `visuallyHidden` local, el texto oculto no debe aparecer como contenido
    visible (el estilo se aplica; no se exige comprobar estilos en jsdom).
- `StageDetailDialog.test.tsx`:
  - `getAllByText('Completada')` pasa a longitud 1 (solo cabecera).
  - `expect(screen.queryByText('Estado')).not.toBeInTheDocument()`.
  - Duración (`5 min`), Inicio y Fin se siguen mostrando (`:75-80`); los tabs no cambian.
- Resto de tests del pipeline (`ExecutionPage.test.tsx`) sin cambios.
- Cobertura: no bajar los umbrales globales de `frontend/vitest.config.ts`.

### 7.2 Checklist manual (navegador)

1. Con backend local o mock, abrir el historial y pulsar «Ver pipeline» de una generación:
   en el carril, cada etapa muestra icono de estado + `PX` (+ duración entre paréntesis, si
   la hay) + título + conteos; **no** hay fila de estado ni chip de texto debajo del título.
2. Probar con etapas en varios estados (completada, en ejecución, omitida, fallida,
   cancelada): el color/forma del icono se distingue en cada caso; el borde de activa/fallida
   sigue como antes.
3. Pulsar una tarjeta: el diálogo abre en «Resumen» con Duración, Inicio y Fin; no aparece
   «Estado» en la rejilla; el chip de la cabecera sigue visible arriba a la derecha; nada
   más del diálogo cambia.
4. Con lector de pantalla o inspección de accesibilidad: el botón de cada tarjeta anuncia
   nombre (`Ver detalle de la etapa N: …`) y descripción (estado).
5. Revisar 390 px: `PX (duración)` cabe en la cabecera junto al icono y, si las hay, las
   advertencias; la tarjeta queda algo más baja al desaparecer la fila de estado.
6. Comandos de §7.1 en verde; consola sin errores.

### 7.3 Orden de trabajo, commits y handoff

1. Mergear en `main` la PR de docs de la rama `docs/issues-d-24-a-d-28` (este `.md`).
2. Crear la rama `issue_d-25` desde `main` y aplicar solo §6.
3. Actualizar este `.md` en sitio (cabecera a 🟡, checklist §10 y §13 con el output real) y
   devolver el resultado; el responsable revisa y cierra.

Línea de handoff: «Revisa
`frontend/docs/issues/issue_d-25_pipeline_estado_redundante.md` e impleméntalo según su tabla
§6 y las pruebas §7; respeta el «No se toca» y las decisiones D-1..D-4. Al terminar actualiza
el issue en sitio (cabecera a 🟡, checklist §10, §13 con el output real de los comandos y del
checklist manual) y devuélveme el resultado.»

## 8. Decisiones abiertas

Sin decisiones abiertas: D-1, D-2, D-3 y D-4 están fijadas en §5.3. El responsable confirmó
en chat el 2026-12-28 quitar la fila de estado de la tarjeta y poner la duración entre
paréntesis junto a `PX`, y en el diálogo quitar solo la métrica «Estado».

## 9. Riesgos

- **Accesibilidad:** si se quita el chip sin poner la descripción accesible, el estado deja de
  existir para lectores de pantalla (el icono es `aria-hidden`). No omitir D-1.
- **`aria-describedby` con ids duplicados:** usar `useId` por tarjeta; no reutilizar el mismo
  id en varias filas.
- **Tests existentes:** `StageRail.test.tsx:95-99` sigue encontrando los textos de estado
  aunque estén ocultos (el texto existe en el DOM); no convertirlos en `aria-label` dentro del
  texto del botón sin actualizar los nombres que buscan `:111-118` y
  `ExecutionPage.test.tsx:201,370,527`. `:100` (`12 s`) y `:122-123` (`P1`) cambian de texto
  al pasar a `P1 (12 s)`; ajustar esas aserciones.
- **Cabecera sin `flexWrap`:** el `Box` de `:100` no envuelve; con duración y advertencias en
  pantallas estrechas vigilar 390 px y, si hace falta, añadir `flexWrap: "wrap"` solo a ese
  `Box`.
- **Import sobrante:** al quitar el `StatusChip` de `StageRail.tsx`, retirar el import (lint).
- **Grid de métricas:** el `MetricGrid` pasa de 4 a 3 elementos; la rejilla de dos columnas
  (`StageDetailDialog.tsx:258`) no cambia y no requiere ajustes de alto.
- **Cobertura:** los cambios son pequeños; no bajar umbrales globales.

## 10. Criterios de cierre

- [x] Ninguna tarjeta de etapa renderiza `StatusChip` ni la fila de estado (`:144-151`);
      cada tarjeta conserva icono, título, duración y conteos.
- [x] La duración se muestra en la cabecera de la tarjeta entre paréntesis tras el código
      `PX` (`P1 (12 s)`) y en ningún otro sitio de la tarjeta.
- [x] Cada tarjeta expone su estado como descripción accesible y conserva su nombre accesible
      actual.
- [x] El bloque «Resumen» del diálogo ya no muestra la métrica «Estado»; el chip de la
      cabecera sigue y el resto del diálogo no cambia.
- [x] Tests de §7.1 actualizados/nuevos; `npm run lint`, `npm run build`, `npm run test`,
      `npm run test:coverage` y `npm run perf:check` en verde con output real en §13.
- [x] Solo archivos de §6 (`git show --stat` acotado); sin tocar compartidos ni dependencias.
- [x] Issue actualizado en sitio por quien implementa (cabecera 🟡, checklist, §13); el
      responsable revisa y cierra ✅.

## 11. Referencias

| Tema | Referencias verificadas sobre `origin/main` `58ab92d` (2026-12-28) |
|---|---|
| Tarjetas de etapa | `frontend/src/features/generation/components/StageRail.tsx:56-64,100-107,144-151,202-204` |
| Icono / chip / etiquetas de estado | `frontend/src/shared/components/StatusIcon.tsx:12-41` · `StatusChip.tsx:16-40` · `statusConfig.ts:21-24` |
| Diálogo de detalle | `frontend/src/features/generation/components/StageDetailDialog.tsx:251-294,298-311,620-632` |
| Vista de seguimiento (no se toca) | `frontend/src/features/generation/pages/ExecutionPage.tsx:333,370` |
| Utilidad de texto solo para lectores | `frontend/src/shared/components/DataTable.tsx:101-108` |
| Tests actuales | `StageRail.test.tsx:31-118` · `StageDetailDialog.test.tsx:71-80` · `ExecutionPage.test.tsx:201,279,370,471,527` |
| Issue de GitHub | #181 (OPEN, «Ver pipeline - Vista de 'Historial de Generaciones'») |

## 12. Pendientes para la serie (d-30+; NO en este issue)

- Resto de la tanda: d-24 (colores de los iconos del archivo), d-26 (quitar el aviso superior
  de generación en curso), d-27 (textos de descripción redundantes), d-28 (atajos de teclado
  de vista y tablas) y d-29 (aviso uniforme del tope de 100 en las tablas).
- Unificar el resto de duplicaciones de estado que puedan quedar en otras vistas (p. ej.
  etiquetas «Estado:» dentro de `TraceabilityExplorer`, que son texto de datos y no se tocan
  aquí) si el responsable lo pide expresamente.
- El siguiente número libre tras la tanda es d-30.

## 13. Estado de implementación

**Estado:** ✅ cerrado (2026-12-29). Rama `issue_d-25`; mergeada en `main` con la PR #196 (`bead890`, 2026-12-29).

### 13.1 Contraste de §2 con el árbol vivo

El árbol coincide con §2 (`frontend/src` no cambió entre `58ab92d` y `20b3a0d`, base de la rama). Sin
desviaciones respecto a §5. `visuallyHidden` se copia como constante local de `StageRail.tsx`, sin tocar
`DataTable`. No hizo falta `flexWrap` en la cabecera (§9).

### 13.2 Evidencia de pruebas

Con Node 24.24.0: con la 22.12 instalada en el equipo `jsdom` no arranca, tampoco en `main`. Por falta de
RAM, las dos suites se ejecutaron en 3 fragmentos (`--shard`, `--pool=threads`, 2 workers) unidos con
`--merge-reports`, y en parte de ellos con `--testTimeout=20000`: con el equipo cargado, algunos tests pasaban
por poco de los 5 s por defecto. Los umbrales de cobertura se comprueban al unir. Sin cambios de configuración.

```text
npm run lint            exit 0, sin avisos
npm run build           exit 0
npm run test            Test Files 85 passed (85) · Tests 848 passed (848)
npm run test:coverage   Test Files 85 passed (85) · Tests 848 passed (848)
                        Statements 98.81 % · Branches 96.84 % · Functions 98.92 % · Lines 99.27 %
npm run perf:check      inicial 224.2 kB gzip (≤ 250) · chunk más pesado 147.4 kB gzip (≤ 200)
                        Dentro del presupuesto.
```

### 13.3 Checklist manual

Automatizado con Playwright sobre el build de producción en Edge sin ventana, a 1366×850 y 390×850, con las
respuestas de la API simuladas. No se probó contra un backend real.

| # | Resultado |
|---|---|
| 1 | ✔ Icono + `PX (duración)` + título + conteos; ningún chip en el carril |
| 2 | ✔ Completada, en ejecución, omitida, fallida y cancelada se distinguen por icono; el borde de activa y fallida sigue |
| 3 | ✔ «Resumen» con Duración, Inicio y Fin, sin «Estado»; una sola «Completada», la de la cabecera |
| 4 | ✔ Por inspección: cada botón referencia con `aria-describedby` el texto de su estado. No se probó con un lector de pantalla real |
| 5 | ✔ A 390 px la cabecera cabe, también con `P6 (1 min 38 s)` y advertencias; sin desborde |
| 6 | ✔ Comandos en §13.2. Consola sin errores |

### 13.4 Revisión y cierre (2026-12-29)

El responsable confirmó en chat que el cambio funciona correctamente («ya está comprobado que sí
funcionan correctamente», 2026-12-29); la implementación ya estaba en `main` con la PR #196
(`bead890`, 2026-12-29). Este cierre es documental: cabecera a ✅ y §13; sin cambios de código.
Los pendientes de la serie siguen en §12 y no bloquean el cierre.
