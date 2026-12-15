import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import cytoscape, { type Core, type ElementDefinition, type NodeSingular } from "cytoscape";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import { ARTIFACT_META, type Artifact } from "../types";
import type { TraceabilityGraph } from "../services/traceabilityGraph";
import { computeRadialLayout, type LayoutRing, type RadialLayout } from "../layout/radial";
import { Minimap, type MiniNode, type MiniViewport } from "./Minimap";

interface GraphViewProps {
    graph: TraceabilityGraph;
    focusId: string;
    trail: Artifact[];
    onSelect: (artifactId: string) => void;
    onShowDetails: (artifactId: string) => void;
    onHome: () => void;
}

interface ViewState {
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

/** Marcador HTML superpuesto a una caja: posición y tamaño ya en píxeles del lienzo. */
interface NodeMarker {
    artifactId: string;
    code: string;
    /** Esquina superior derecha visible de la caja (centro de la insignia «i»). */
    cornerX: number;
    cornerY: number;
    /** Borde izquierdo de la caja a media altura (ancla de «Inicio»). */
    leftX: number;
    midY: number;
    center: boolean;
}

interface ExpandedState {
    focusId: string;
    keys: ReadonlySet<string>;
}

type CytoscapeStyle = NonNullable<cytoscape.CytoscapeOptions["style"]>;

const MIN_ZOOM = 0.12;
const MAX_ZOOM = 2.6;
const EMPTY_KEYS: ReadonlySet<string> = new Set();

const RING_STYLES: Array<{ width: number; dash?: string; opacity: number }> = [
    { width: 1.4, opacity: 0.95 },
    { width: 1.6, dash: "10 6", opacity: 0.9 },
    { width: 1.8, dash: "2 6", opacity: 0.9 },
    { width: 2.1, dash: "12 4 3 4", opacity: 0.9 },
    { width: 2.4, dash: "1 8", opacity: 0.9 },
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Tamaño de los marcadores escalado con el zoom y acotado: legible al alejar y sin crecer de
 * más al acercar (§5.5).
 */
const markerSize = (zoom: number) => Math.round(clamp(18 * zoom, 14, 22));
const homeFontSize = (zoom: number) => Math.round(clamp(12 * zoom, 10, 14));

/** Encuadra el foco y la primera circunferencia; el resto queda en el minimapa. */
function frameWithFocus(cy: Core, duration = 0) {
    const container = cy.container();
    if (!container) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width < 10 || height < 10) return;

    const focusRing = cy.nodes().filter((node) => Number(node.data("ringIndex") ?? 0) <= 1);
    const nodes = focusRing.length > 0 ? focusRing : cy.nodes();
    if (nodes.length === 0) return;

    const box = nodes.boundingBox({ includeLabels: true, includeOverlays: false });
    const padding = 56;
    const horizontalExtent = Math.max(Math.abs(box.x1), Math.abs(box.x2), 140);
    const verticalExtent = Math.max(Math.abs(box.y1), Math.abs(box.y2), 140);
    const zoom = clamp(
        Math.min((width / 2 - padding) / horizontalExtent, (height / 2 - padding) / verticalExtent),
        MIN_ZOOM,
        1.8,
    );
    const pan = { x: width / 2, y: height / 2 };
    if (duration > 0) {
        cy.animate({ zoom, pan }, { duration, easing: "ease-in-out-cubic" });
    } else {
        cy.zoom(zoom);
        cy.pan(pan);
    }
}

const FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function graphStyles() {
    return [
        {
            selector: "node",
            style: {
                "background-color": "data(color)",
                "border-width": 1,
                "border-color": "rgba(23, 32, 51, 0.32)",
                label: "data(label)",
                color: "#101827",
                "font-family": FONT,
                "font-size": 11,
                "font-weight": 600,
                "text-wrap": "wrap",
                "text-max-width": 148,
                "text-valign": "center",
                "text-halign": "center",
                width: 164,
                height: 54,
                shape: "round-rectangle",
                "overlay-opacity": 0,
                "transition-property": "border-width, border-color",
                "transition-duration": 160,
            },
        },
        {
            selector: "node.center",
            style: {
                "background-color": "#ffffff",
                "border-width": 2.5,
                "border-color": "data(color)",
                width: 228,
                height: 92,
                "font-size": 13,
                "font-weight": 700,
                color: "#172033",
                "text-max-width": 196,
            },
        },
        {
            selector: "node.group",
            style: {
                "background-opacity": 0.72,
                "border-style": "dashed",
                "border-width": 1.4,
                "border-color": "rgba(23, 32, 51, 0.55)",
            },
        },
        {
            selector: "node.origin",
            style: { "border-color": "rgba(23, 32, 51, 0.55)" },
        },
        {
            selector: "node.hover",
            style: { "border-width": 2.4, "border-color": "#172033" },
        },
        // Después de `hover`: el resalte no pisa el borde de hueco.
        {
            selector: "node.gap",
            style: { "border-color": "#b42318", "border-style": "dashed", "border-width": 2 },
        },
    ];
}

const EMPTY_VIEW: ViewState = {
    center: { x: 0, y: 0 },
    zoom: 1,
    rings: [],
    visible: false,
    miniNodes: [],
    viewport: { x1: -400, y1: -300, x2: 400, y2: 300 },
};

/** Lienzo radial (Cytoscape) con órbitas SVG, marcadores, tooltip y minimapa. */
export function GraphView({ graph, focusId, trail, onSelect, onShowDetails, onHome }: GraphViewProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const tooltipRef = useRef<HTMLDivElement | null>(null);
    const cyRef = useRef<Core | null>(null);
    const layoutRef = useRef<RadialLayout | null>(null);

    const [switching, setSwitching] = useState(true);
    const [panning, setPanning] = useState(false);
    const [view, setView] = useState<ViewState>(EMPTY_VIEW);
    const [tooltip, setTooltip] = useState<TooltipState | null>(null);
    const [markers, setMarkers] = useState<NodeMarker[]>([]);
    const [zoom, setZoom] = useState(1);
    const [expanded, setExpanded] = useState<ExpandedState>({ focusId, keys: EMPTY_KEYS });
    const expandedKeys = expanded.focusId === focusId ? expanded.keys : EMPTY_KEYS;

    /** Órbitas, minimapa y marcadores siguen al pan/zoom actual de Cytoscape. */
    const syncView = useEffectEvent(() => {
        const cy = cyRef.current;
        if (!cy || cy.destroyed()) return;
        const layout = layoutRef.current;
        const pan = cy.pan();
        const extent = cy.extent();
        const currentZoom = cy.zoom();
        setZoom(currentZoom);
        setView({
            center: { x: pan.x, y: pan.y },
            zoom: currentZoom,
            rings: layout?.rings ?? [],
            visible: Boolean(layout),
            miniNodes:
                layout?.nodes.map((node) => ({
                    id: node.id,
                    x: node.x,
                    y: node.y,
                    color: node.kind === "center" ? "#ffffff" : ARTIFACT_META[node.artifactType].color,
                    kind: node.kind,
                })) ?? [],
            viewport: { x1: extent.x1, y1: extent.y1, x2: extent.x2, y2: extent.y2 },
        });

        const list: NodeMarker[] = [];
        cy.nodes().forEach((node) => {
            const data = node.data();
            if (data.kind === "group" || !data.artifactId) return;
            const position = node.renderedPosition();
            const w = node.renderedOuterWidth();
            const h = node.renderedOuterHeight();
            // Cytoscape redondea las esquinas con radio min(w, h) / 4: la insignia se apoya en la
            // curva visible y no en la esquina del rectángulo envolvente.
            const inset = (Math.min(w, h) / 4) * (1 - Math.SQRT1_2);
            list.push({
                artifactId: String(data.artifactId),
                code: String(data.code ?? data.artifactId),
                cornerX: position.x + w / 2 - inset,
                cornerY: position.y - h / 2 + inset,
                leftX: position.x - w / 2,
                midY: position.y,
                center: data.kind === "center",
            });
        });
        setMarkers(list);
    });

    const toggleGroup = useEffectEvent((groupKey: string) => {
        setExpanded((previous) => {
            const keys = new Set(previous.focusId === focusId ? previous.keys : EMPTY_KEYS);
            if (keys.has(groupKey)) keys.delete(groupKey);
            else keys.add(groupKey);
            return { focusId, keys };
        });
    });

    const selectArtifact = useEffectEvent((artifactId: string) => onSelect(artifactId));

    /** Mantiene el tooltip dentro del lienzo: lo voltea o lo desplaza si no cabe (antes de pintar). */
    useLayoutEffect(() => {
        const el = tooltipRef.current;
        const container = containerRef.current;
        if (!el || !container || !tooltip) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const left = clamp(tooltip.x, w / 2 + 8, width - w / 2 - 8);
        const above = tooltip.y - h - 14;
        const top = above >= 8 ? above : Math.min(tooltip.y + 18, height - h - 8);
        el.style.left = `${left}px`;
        el.style.top = `${Math.max(8, top)}px`;
    }, [tooltip]);

    // Instancia única de Cytoscape para la vida del componente.
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const cy = cytoscape({
            container,
            elements: [],
            style: graphStyles() as unknown as CytoscapeStyle,
            minZoom: MIN_ZOOM,
            maxZoom: MAX_ZOOM,
            boxSelectionEnabled: false,
            autoungrabify: true,
            userPanningEnabled: true,
            // La rueda la gestiona el manejador propio (más rápido y siguiendo al cursor).
            userZoomingEnabled: false,
        });
        cyRef.current = cy;
        if (import.meta.env.DEV) {
            (window as unknown as Record<string, unknown>).__traceabilityGraph = cy;
        }

        cy.on("tap", "node", (event) => {
            const data = (event.target as NodeSingular).data();
            if (data.kind === "group" && data.groupKey) {
                toggleGroup(String(data.groupKey));
                return;
            }
            if (data.artifactId) selectArtifact(String(data.artifactId));
        });
        cy.on("mouseover", "node", (event) => {
            const node = event.target as NodeSingular;
            node.addClass("hover");
            const position = node.renderedPosition();
            setTooltip({ x: position.x, y: position.y, text: String(node.data("tooltip") ?? "") });
        });
        cy.on("mouseout", "node", (event) => {
            (event.target as NodeSingular).removeClass("hover");
            setTooltip(null);
        });
        cy.on("viewport", () => syncView());
        cy.on("pan zoom", () => setTooltip(null));
        // Arrastre del fondo: los marcadores se ocultan mientras dura y se recalculan al soltar.
        cy.on("tapstart", (event) => {
            if (event.target === cy) setPanning(true);
        });
        cy.on("tapend", () => {
            setPanning(false);
            syncView();
        });

        const resizeObserver = new ResizeObserver(() => {
            cy.resize();
            if (cy.nodes().length > 0) frameWithFocus(cy);
            syncView();
        });
        resizeObserver.observe(container);

        const wheelTarget = container.parentElement ?? container;
        const handleWheel = (event: WheelEvent) => {
            if ((event.target as HTMLElement | null)?.closest(".minimap-panel")) return;
            event.preventDefault();
            event.stopPropagation();
            let delta = event.deltaY;
            if (event.deltaMode === 1) delta *= 16;
            if (event.deltaMode === 2) delta *= 400;
            if (!delta) return;
            // ~1.24× por muesca (deltaY ≈ 120) siguiendo al cursor.
            const factor = Math.exp(-delta * 0.0018);
            const rect = container.getBoundingClientRect();
            cy.zoom({
                level: clamp(cy.zoom() * factor, MIN_ZOOM, MAX_ZOOM),
                renderedPosition: { x: event.clientX - rect.left, y: event.clientY - rect.top },
            });
        };
        wheelTarget.addEventListener("wheel", handleWheel, { passive: false, capture: true });

        return () => {
            wheelTarget.removeEventListener("wheel", handleWheel, true);
            resizeObserver.disconnect();
            cy.destroy();
            cyRef.current = null;
        };
    }, []);

    // Cambio de foco o de grupos expandidos: layout final cubierto por un fundido breve.
    useEffect(() => {
        const cy = cyRef.current;
        if (!cy) return;
        const timers: number[] = [];
        const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));

        later(() => {
            setSwitching(true);
            setTooltip(null);
        }, 0);
        later(() => {
            if (cy.destroyed()) return;
            const center = graph.get(focusId);
            if (!center) return;
            const layout = computeRadialLayout(
                center,
                graph.neighbors(focusId),
                trail,
                expandedKeys,
                (id) => graph.summaryFor(id),
            );
            layoutRef.current = layout;

            const definitions: ElementDefinition[] = layout.nodes.map((node) => {
                const base = node.kind === "center" ? "center" : node.kind === "group" ? "group orbit" : "orbit";
                const origin = node.direction === "up" ? " origin" : "";
                const gap = node.artifactId && graph.hasGap(node.artifactId) ? " gap" : "";
                const artifact = node.artifactId ? graph.get(node.artifactId) : undefined;
                return {
                    group: "nodes",
                    data: {
                        id: node.id,
                        label: node.label,
                        tooltip: node.tooltip,
                        kind: node.kind,
                        artifactId: node.artifactId ?? "",
                        code: artifact?.code ?? "",
                        groupKey: node.groupKey ?? "",
                        color: ARTIFACT_META[node.artifactType].color,
                        ringIndex: node.ringIndex,
                    },
                    position: { x: node.x, y: node.y },
                    classes: `${base}${origin}${gap}`,
                };
            });
            cy.batch(() => {
                cy.elements().remove();
                cy.add(definitions);
            });
            frameWithFocus(cy);
            syncView();
            later(() => setSwitching(false), 40);
        }, 90);

        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, [graph, focusId, trail, expandedKeys]);

    const zoomBy = (factor: number) => {
        const cy = cyRef.current;
        const container = containerRef.current;
        if (!cy || !container) return;
        cy.zoom({
            level: clamp(cy.zoom() * factor, MIN_ZOOM, MAX_ZOOM),
            renderedPosition: { x: container.clientWidth / 2, y: container.clientHeight / 2 },
        });
    };

    const panToModelPoint = (x: number, y: number) => {
        const cy = cyRef.current;
        const container = containerRef.current;
        if (!cy || !container) return;
        const currentZoom = cy.zoom();
        cy.pan({
            x: container.clientWidth / 2 - x * currentZoom,
            y: container.clientHeight / 2 - y * currentZoom,
        });
    };

    const hideMarkers = switching || panning;
    const size = markerSize(zoom);
    const centerMarker = markers.find((marker) => marker.center) ?? null;
    const showHome = centerMarker !== null && focusId !== graph.rootId;

    return (
        <div className="graph-shell">
            <svg className="orbit-svg" aria-hidden="true">
                {view.visible &&
                    view.rings.map((ring, index) => {
                        const style = RING_STYLES[Math.min(index, RING_STYLES.length - 1)];
                        return (
                            <circle
                                key={`${ring.role}-${ring.artifactType}-${ring.radius}`}
                                cx={view.center.x}
                                cy={view.center.y}
                                r={Math.max(0, ring.radius * view.zoom)}
                                fill="none"
                                stroke={ARTIFACT_META[ring.artifactType].color}
                                strokeOpacity={style.opacity}
                                strokeWidth={style.width}
                                strokeDasharray={style.dash}
                            />
                        );
                    })}
            </svg>

            <div ref={containerRef} className="cy-canvas" data-testid="graph-canvas" />
            <div className={`graph-fade${switching ? " active" : ""}`} aria-hidden="true" />

            {markers.map((marker) => (
                <button
                    key={`marker-${marker.artifactId}`}
                    type="button"
                    className={`node-marker${hideMarkers ? " hidden" : ""}`}
                    style={{
                        left: marker.cornerX,
                        top: marker.cornerY,
                        width: size,
                        height: size,
                        fontSize: Math.round(size * 0.62),
                    }}
                    aria-label={`Ver detalles de ${marker.code}`}
                    title={`Detalles de ${marker.code}`}
                    onClick={(event) => {
                        event.stopPropagation();
                        onShowDetails(marker.artifactId);
                    }}
                >
                    i
                </button>
            ))}

            {showHome && (
                <button
                    type="button"
                    className={`node-home${hideMarkers ? " hidden" : ""}`}
                    style={{
                        left: centerMarker.leftX - Math.round(clamp(10 * zoom, 6, 12)),
                        top: centerMarker.midY,
                        fontSize: homeFontSize(zoom),
                    }}
                    aria-label="Inicio: volver al documento"
                    title="Volver al documento"
                    onClick={(event) => {
                        event.stopPropagation();
                        onHome();
                    }}
                >
                    <HomeRoundedIcon aria-hidden="true" sx={{ fontSize: "1.15em" }} />
                    Inicio
                </button>
            )}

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
                            onClick={() => cyRef.current && frameWithFocus(cyRef.current, 320)}
                            title="Centrar el foco y la primera circunferencia"
                            aria-label="Centrar foco"
                        >
                            ⤢
                        </button>
                    </div>
                </div>
                <Minimap
                    nodes={view.miniNodes}
                    rings={view.rings}
                    viewport={view.viewport}
                    onNavigate={panToModelPoint}
                />
                <div className="minimap-foot">Rueda: zoom · arrastra: mover</div>
            </div>

            {tooltip && (
                <div
                    className="graph-tooltip"
                    ref={tooltipRef}
                    style={{ left: tooltip.x, top: tooltip.y }}
                >
                    {tooltip.text}
                </div>
            )}
        </div>
    );
}
