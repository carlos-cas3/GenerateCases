import { useEffect, useRef, useState } from 'react';
import cytoscape, {
  type Core,
  type ElementDefinition,
  type NodeSingular,
} from 'cytoscape';
import { ARTIFACT_META, type Artifact } from '../types';
import type { TraceabilityRepository } from '../data/repository';
import {
  computeRadialLayout,
  type LayoutRing,
  type RadialLayout,
} from '../layout/radial';
import Minimap, { type MiniNode, type MiniViewport } from './Minimap';

interface GraphViewProps {
  repo: TraceabilityRepository;
  focusId: string;
  trail: Artifact[];
  onSelect: (artifactId: string) => void;
  onShowDetails: (artifactId: string) => void;
  onHome: () => void;
}

interface RingState {
  center: { x: number; y: number };
  zoom: number;
  rings: LayoutRing[];
  visible: boolean;
  miniNodes: MiniNode[];
  viewport: MiniViewport;
}

interface TooltipState {
  x: number;
  y: number;
  text: string;
}

/** Marcador HTML superpuesto a un nodo (botón «i» o «Inicio» del centro). */
interface NodeMarker {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  size: number;
  center: boolean;
}

interface GraphStylesheet {
  selector: string;
  style: Record<string, string | number>;
}

type CytoscapeStyleOption = NonNullable<cytoscape.CytoscapeOptions['style']>;

const RING_STYLES: Array<{ width: number; dash?: string; opacity: number }> = [
  { width: 1.4, opacity: 0.95 },
  { width: 1.6, dash: '10 6', opacity: 0.9 },
  { width: 1.8, dash: '2 6', opacity: 0.9 },
  { width: 2.1, dash: '12 4 3 4', opacity: 0.9 },
  { width: 2.4, dash: '1 8', opacity: 0.9 },
];

/** Encuadra el foco y la primera circunferencia; el resto queda en el minimapa. */
function frameWithFocus(cy: Core, duration = 0) {
  const container = cy.container();
  if (!container) return;
  const width = container.clientWidth;
  const height = container.clientHeight;
  if (width < 10 || height < 10) return;

  const focusRing = cy.nodes().filter((node) => Number(node.data('ringIndex') ?? 0) <= 1);
  const nodes = focusRing.length > 0 ? focusRing : cy.nodes();
  if (nodes.length === 0) return;

  const box = nodes.boundingBox({ includeLabels: true, includeOverlays: false });
  const padding = 56;
  const horizontalExtent = Math.max(Math.abs(box.x1), Math.abs(box.x2), 140);
  const verticalExtent = Math.max(Math.abs(box.y1), Math.abs(box.y2), 140);
  const zoom = Math.max(
    0.12,
    Math.min(
      (width / 2 - padding) / horizontalExtent,
      (height / 2 - padding) / verticalExtent,
      1.8,
    ),
  );
  const pan = { x: width / 2, y: height / 2 };

  if (duration > 0) {
    cy.animate({ zoom, pan }, { duration, easing: 'ease-in-out-cubic' });
  } else {
    cy.zoom(zoom);
    cy.pan(pan);
  }
}

function graphStyles(): GraphStylesheet[] {
  return [
    {
      selector: 'node',
      style: {
        'background-color': 'data(color)',
        'background-opacity': 1,
        'border-width': 1,
        'border-color': 'rgba(11, 18, 32, 0.38)',
        'label': 'data(label)',
        'color': '#101827',
        'font-family': '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        'font-size': 11,
        'font-weight': 600,
        'text-wrap': 'wrap',
        'text-max-width': 148,
        'text-valign': 'center',
        'text-halign': 'center',
        'width': 164,
        'height': 54,
        'shape': 'round-rectangle',
        'overlay-opacity': 0,
        'shadow-blur': 22,
        'shadow-color': 'data(color)',
        'shadow-opacity': 0.28,
        'shadow-offset-x': 0,
        'shadow-offset-y': 5,
        'transition-property': 'opacity, border-width, background-color, width, height, color, border-color',
        'transition-duration': 220,
      },
    },
    {
      selector: 'node.center',
      style: {
        'background-color': '#f7faff',
        'border-width': 2.5,
        'border-color': 'data(color)',
        'width': 228,
        'height': 92,
        'font-size': 13,
        'font-weight': 700,
        'color': '#0b1220',
        'text-max-width': 196,
        'shadow-color': 'data(color)',
        'shadow-blur': 46,
        'shadow-opacity': 0.55,
      },
    },
    {
      selector: 'node.group',
      style: {
        'background-color': 'data(color)',
        'background-opacity': 0.72,
        'border-style': 'dashed',
        'border-width': 1.4,
        'border-color': 'rgba(11, 18, 32, 0.55)',
        'color': '#101827',
        'font-size': 11,
      },
    },
    {
      selector: 'node.origin',
      style: {
        'border-color': 'rgba(11, 18, 32, 0.55)',
        'background-opacity': 0.95,
      },
    },
    {
      selector: 'node.hover',
      style: {
        'border-width': 2.4,
        'border-color': '#0b1220',
        'color': '#05090f',
        'shadow-color': 'data(color)',
        'shadow-opacity': 0.6,
      },
    },
    {
      selector: 'node.gap',
      style: {
        'border-color': '#b42318',
        'border-style': 'dashed',
        'border-width': 2,
      },
    },
  ];
}

const EMPTY_RINGS: RingState = {
  center: { x: 0, y: 0 },
  zoom: 1,
  rings: [],
  visible: false,
  miniNodes: [],
  viewport: { x1: -400, y1: -300, x2: 400, y2: 300 },
};

export default function GraphView({
  repo,
  focusId,
  trail,
  onSelect,
  onShowDetails,
  onHome,
}: GraphViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const layoutRef = useRef<RadialLayout | null>(null);
  const expandedRef = useRef<Set<string>>(new Set());
  const loadedFocusRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(true);
  const [tick, setTick] = useState(0);
  const [rings, setRings] = useState<RingState>(EMPTY_RINGS);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [markers, setMarkers] = useState<NodeMarker[]>([]);

  const syncRingsRef = useRef(() => {});
  syncRingsRef.current = () => {
    const cy = cyRef.current;
    if (!cy) return;
    const layout = layoutRef.current;
    const pan = cy.pan();
    const extent = cy.extent();
    setRings({
      center: { x: pan.x, y: pan.y },
      zoom: cy.zoom(),
      rings: layout?.rings ?? [],
      visible: Boolean(layout),
      miniNodes:
        layout?.nodes.map((node) => ({
          id: node.id,
          x: node.x,
          y: node.y,
          color:
            node.kind === 'center'
              ? '#f7faff'
              : ARTIFACT_META[node.artifactType].color,
          kind: node.kind,
        })) ?? [],
      viewport: { x1: extent.x1, y1: extent.y1, x2: extent.x2, y2: extent.y2 },
    });
  };

  const syncMarkersRef = useRef(() => {});
  syncMarkersRef.current = () => {
    const cy = cyRef.current;
    if (!cy) return;
    const zoom = cy.zoom();
    // Escala con el zoom para no quedar desproporcionado ni fuera de la caja.
    const size = Math.round(Math.min(24, Math.max(11, 16 * zoom)));
    const list: NodeMarker[] = [];
    cy.nodes().forEach((node) => {
      const data = node.data();
      if (data.kind === 'group' || !data.artifactId) return;
      const position = node.renderedPosition();
      list.push({
        id: String(data.artifactId),
        x: position.x,
        y: position.y,
        w: node.renderedOuterWidth(),
        h: node.renderedOuterHeight(),
        size,
        center: data.kind === 'center',
      });
    });
    setMarkers(list);
  };

  const tooltipRef = useRef<HTMLDivElement | null>(null);

  /** Mantiene el tooltip dentro del lienzo: lo voltea o lo desplaza si no cabe. */
  useEffect(() => {
    const el = tooltipRef.current;
    const container = containerRef.current;
    if (!el || !container || !tooltip) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.min(Math.max(tooltip.x, w / 2 + 8), width - w / 2 - 8);
    const above = tooltip.y - h - 14;
    const top = above >= 8 ? above : Math.min(tooltip.y + 18, height - h - 8);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [tooltip]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const cy = cytoscape({
      container,
      elements: [],
      style: graphStyles() as unknown as CytoscapeStyleOption,
      minZoom: 0.12,
      maxZoom: 2.6,
      wheelSensitivity: 0.85,
      boxSelectionEnabled: false,
      autoungrabify: true,
      userPanningEnabled: true,
    });
    cyRef.current = cy;
    (window as unknown as Record<string, unknown>).__radialGraph = cy;

    cy.on('tap', 'node', (event) => {
      const node = event.target as NodeSingular;
      const data = node.data();
      if (data.kind === 'group' && data.groupKey) {
        const expanded = expandedRef.current;
        if (expanded.has(data.groupKey)) expanded.delete(data.groupKey);
        else expanded.add(data.groupKey);
        setTick((value) => value + 1);
        return;
      }
      if (data.artifactId) onSelectRef.current(String(data.artifactId));
    });

    cy.on('mouseover', 'node', (event) => {
      const node = event.target as NodeSingular;
      node.addClass('hover');
      const position = node.renderedPosition();
      setTooltip({
        x: position.x,
        y: position.y,
        text: String(node.data('tooltip') ?? ''),
      });
    });

    cy.on('mouseout', 'node', (event) => {
      (event.target as NodeSingular).removeClass('hover');
      setTooltip(null);
    });

    cy.on('viewport', () => {
      syncRingsRef.current();
      syncMarkersRef.current();
    });
    cy.on('resize', () => syncRingsRef.current());
    cy.on('pan zoom', () => setTooltip(null));

    const resizeObserver = new ResizeObserver(() => {
      cy.resize();
      if (cy.nodes().length > 0) frameWithFocus(cy);
      syncRingsRef.current();
      syncMarkersRef.current();
    });
    resizeObserver.observe(container);

    const wheelTarget = container.parentElement ?? container;
    const handleWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.minimap-panel')) return;
      if (!cy.zoomingEnabled() || !cy.userZoomingEnabled()) return;
      event.preventDefault();
      event.stopPropagation();

      let delta = event.deltaY;
      if (event.deltaMode === 1) delta *= 16;
      if (event.deltaMode === 2) delta *= 400;
      if (!delta) return;

      const factor = Math.exp(-delta * 0.0018);
      const rect = container.getBoundingClientRect();
      const level = Math.min(2.6, Math.max(0.12, cy.zoom() * factor));
      cy.zoom({
        level,
        renderedPosition: {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        },
      });
      setTooltip(null);
      syncRingsRef.current();
    };
    wheelTarget.addEventListener('wheel', handleWheel, { passive: false, capture: true });

    return () => {
      wheelTarget.removeEventListener('wheel', handleWheel, true);
      resizeObserver.disconnect();
      setTooltip(null);
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    let cancelled = false;

    const isNewFocus = loadedFocusRef.current !== focusId;
    if (isNewFocus) {
      loadedFocusRef.current = focusId;
      expandedRef.current = new Set();
      setLoading(true);
      setTooltip(null);
    }
    setSwitching(true);

    // Pequeña pausa para que el fundido cubra el cambio antes de pintar el nuevo layout.
    const minimumPause = new Promise<void>((resolve) =>
      window.setTimeout(resolve, isNewFocus ? 90 : 50),
    );

    Promise.all([repo.getNeighbors(focusId), minimumPause]).then(([links]) => {
      if (cancelled) return;
      const center = repo.getArtifactSync(focusId);
      if (!center) return;

      const layout = computeRadialLayout(
        center,
        links,
        trail,
        expandedRef.current,
        (id) => repo.summaryFor(id),
      );
      layoutRef.current = layout;

      const targetIds = new Set(layout.nodes.map((node) => node.id));
      cy.nodes().forEach((node) => {
        if (!targetIds.has(node.id())) node.remove();
      });

      const definitions: ElementDefinition[] = [];
      const nodeById = new Map<string, NodeSingular>();
      cy.nodes().forEach((node) => {
        nodeById.set(node.id(), node);
      });

      for (const node of layout.nodes) {
        const meta = ARTIFACT_META[node.artifactType];
        const base =
          node.kind === 'center' ? 'center' : node.kind === 'group' ? 'group orbit' : 'orbit';
        const gapClass = node.artifactId && repo.hasGap(node.artifactId) ? ' gap' : '';
        const classes =
          (node.direction === 'up' ? `${base} origin` : base) + gapClass;
        const existing = nodeById.get(node.id);
        if (existing) {
          existing.data({
            label: node.label,
            tooltip: node.tooltip,
            kind: node.kind,
            artifactType: node.artifactType,
            artifactId: node.artifactId ?? '',
            groupKey: node.groupKey ?? '',
            color: meta.color,
            ringIndex: node.ringIndex,
          });
          existing.classes(classes);
          existing.position({ x: node.x, y: node.y });
        } else {
          definitions.push({
            group: 'nodes',
            data: {
              id: node.id,
              label: node.label,
              tooltip: node.tooltip,
              kind: node.kind,
              artifactType: node.artifactType,
              artifactId: node.artifactId ?? '',
              groupKey: node.groupKey ?? '',
              color: meta.color,
              ringIndex: node.ringIndex,
            },
            position: { x: node.x, y: node.y },
            classes,
          });
        }
      }

      cy.add(definitions);
      frameWithFocus(cy);
      syncRingsRef.current();
      syncMarkersRef.current();
      setLoading(false);

      window.setTimeout(() => {
        if (cancelled || cy.destroyed()) return;
        setSwitching(false);
      }, 40);
    });

    return () => {
      cancelled = true;
    };
  }, [repo, focusId, tick, trail]);

  const zoomBy = (factor: number) => {
    const cy = cyRef.current;
    if (!cy) return;
    const container = containerRef.current;
    const width = container?.clientWidth ?? 0;
    const height = container?.clientHeight ?? 0;
    cy.zoom({
      level: Math.min(2.6, Math.max(0.12, cy.zoom() * factor)),
      renderedPosition: { x: width / 2, y: height / 2 },
    });
  };

  const fitAll = () => {
    const cy = cyRef.current;
    if (!cy) return;
    frameWithFocus(cy, 320);
  };

  const panToModelPoint = (x: number, y: number) => {
    const cy = cyRef.current;
    const container = containerRef.current;
    if (!cy || !container) return;
    const zoom = cy.zoom();
    cy.pan({
      x: container.clientWidth / 2 - x * zoom,
      y: container.clientHeight / 2 - y * zoom,
    });
    syncRingsRef.current();
  };

  const centerMarker = markers.find((marker) => marker.center) ?? null;

  return (
    <div className="graph-shell">
      <div className="stars" aria-hidden="true" />
      <svg className="orbit-svg" aria-hidden="true">
        <defs>
          <radialGradient id="core-glow">
            <stop offset="0%" stopColor="rgba(52,89,184,0.10)" />
            <stop offset="60%" stopColor="rgba(52,89,184,0.03)" />
            <stop offset="100%" stopColor="rgba(52,89,184,0)" />
          </radialGradient>
        </defs>
        {rings.visible && (
          <>
            <circle
              cx={rings.center.x}
              cy={rings.center.y}
              r={210 * rings.zoom}
              fill="url(#core-glow)"
            />
            {rings.rings.map((ring, index) => {
              const meta = ARTIFACT_META[ring.artifactType];
              const style = RING_STYLES[Math.min(index, RING_STYLES.length - 1)];
              return (
                <circle
                  key={`${ring.role}-${ring.artifactType}-${ring.radius}`}
                  cx={rings.center.x}
                  cy={rings.center.y}
                  r={Math.max(0, ring.radius * rings.zoom)}
                  fill="none"
                  stroke={meta.color}
                  strokeOpacity={style.opacity}
                  strokeWidth={style.width}
                  strokeDasharray={style.dash}
                />
              );
            })}
          </>
        )}
      </svg>

      <div ref={containerRef} className="cy-canvas" data-testid="graph-canvas" />
      <div className={`graph-fade${switching ? ' active' : ''}`} aria-hidden="true" />

      {markers.map((marker) => (
        <button
          key={`marker-${marker.id}`}
          type="button"
          className={`node-marker${switching ? ' hidden' : ''}`}
          style={{
            width: marker.size,
            height: marker.size,
            fontSize: Math.max(9, Math.round(marker.size * 0.6)),
            left: marker.x + marker.w / 2 - marker.size / 2,
            top: marker.y - marker.h / 2 + marker.size / 2,
          }}
          aria-label={`Ver detalles de ${marker.id}`}
          title={`Detalles de ${marker.id}`}
          onClick={(event) => {
            event.stopPropagation();
            onShowDetails(marker.id);
          }}
        >
          i
        </button>
      ))}

      {centerMarker && focusId !== repo.rootId && (() => {
        const homeSize = Math.round(centerMarker.size * 1.4);
        return (
          <button
            type="button"
            className={`node-marker node-home${switching ? ' hidden' : ''}`}
            style={{
              width: homeSize,
              height: homeSize,
              fontSize: Math.round(homeSize * 0.6),
              left: centerMarker.x - centerMarker.w / 2 - homeSize * 0.75,
              top: centerMarker.y,
            }}
            aria-label="Volver al documento de origen"
            title="Volver al documento de origen"
            onClick={(event) => {
              event.stopPropagation();
              onHome();
            }}
          >
            ⌂
          </button>
        );
      })()}

      <div className="minimap-panel" aria-label="Vista general y navegación rápida">
        <div className="minimap-head">
          <span className="minimap-title">Vista general</span>
          <div className="minimap-actions">
            <button type="button" onClick={() => zoomBy(1.25)} title="Acercar" aria-label="Acercar">
              +
            </button>
            <button type="button" onClick={() => zoomBy(0.8)} title="Alejar" aria-label="Alejar">
              −
            </button>
            <button
              type="button"
              onClick={fitAll}
              title="Centrar el foco y la primera circunferencia"
              aria-label="Centrar foco"
            >
              ⤢
            </button>
          </div>
        </div>
        <Minimap
          nodes={rings.miniNodes}
          rings={rings.rings}
          viewport={rings.viewport}
          onNavigate={panToModelPoint}
        />
        <div className="minimap-foot">
          <span>Rueda: zoom · arrastra: mover</span>
        </div>
      </div>

      {loading && (
        <div className="graph-loading" role="status">
          <span className="spinner" />
          Cargando relaciones…
        </div>
      )}

      {tooltip && (
        <div className="graph-tooltip" ref={tooltipRef} style={{ left: tooltip.x, top: tooltip.y }}>
          {tooltip.text}
        </div>
      )}
    </div>
  );
}
