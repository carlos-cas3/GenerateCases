import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { ARTIFACT_META } from "../types";
import type { LayoutRing } from "../layout/radial";

export interface MiniNode {
    id: string;
    x: number;
    y: number;
    color: string;
    kind: "center" | "artifact" | "group";
}

export interface MiniViewport {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}

interface MinimapProps {
    nodes: MiniNode[];
    rings: LayoutRing[];
    viewport: MiniViewport;
    onNavigate: (x: number, y: number) => void;
}

const MAP_WIDTH = 220;
const MAP_HEIGHT = 116;
const MAP_PADDING = 8;

/** Vista general del layout: clic o arrastre mueven el encuadre del grafo. */
export function Minimap({ nodes, rings, viewport, onNavigate }: MinimapProps) {
    const svgRef = useRef<SVGSVGElement | null>(null);
    const draggingRef = useRef(false);

    const extent = Math.max(
        220,
        ...rings.map((ring) => ring.radius + 90),
        ...nodes.map((node) => Math.hypot(node.x, node.y) + 90),
    );
    const scale = Math.min(
        (MAP_WIDTH - MAP_PADDING * 2) / (extent * 2),
        (MAP_HEIGHT - MAP_PADDING * 2) / (extent * 2),
    );
    const centerX = MAP_WIDTH / 2;
    const centerY = MAP_HEIGHT / 2;
    const projectX = (x: number) => centerX + x * scale;
    const projectY = (y: number) => centerY + y * scale;

    const viewX = Math.min(projectX(viewport.x1), projectX(viewport.x2));
    const viewY = Math.min(projectY(viewport.y1), projectY(viewport.y2));
    const viewW = Math.max(1, Math.abs(projectX(viewport.x2) - projectX(viewport.x1)));
    const viewH = Math.max(1, Math.abs(projectY(viewport.y2) - projectY(viewport.y1)));

    const navigate = (event: ReactPointerEvent<SVGSVGElement>) => {
        const svg = svgRef.current;
        const matrix = svg?.getScreenCTM();
        if (!svg || !matrix) return;
        const point = svg.createSVGPoint();
        point.x = event.clientX;
        point.y = event.clientY;
        const local = point.matrixTransform(matrix.inverse());
        onNavigate((local.x - centerX) / scale, (local.y - centerY) / scale);
    };

    const stopDragging = (event: ReactPointerEvent<SVGSVGElement>) => {
        draggingRef.current = false;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
    };

    return (
        <svg
            ref={svgRef}
            className="minimap"
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            role="application"
            aria-label="Minimapa de navegación. Arrastra para mover la vista."
            onPointerDown={(event) => {
                event.preventDefault();
                draggingRef.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
                navigate(event);
            }}
            onPointerMove={(event) => {
                if (draggingRef.current) navigate(event);
            }}
            onPointerUp={stopDragging}
            onPointerCancel={stopDragging}
        >
            <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} rx="8" fill="#f1f5f9" />
            {rings.map((ring) => (
                <circle
                    key={`mini-ring-${ring.role}-${ring.artifactType}-${ring.radius}`}
                    cx={centerX}
                    cy={centerY}
                    r={Math.max(0, ring.radius * scale)}
                    fill="none"
                    stroke={ARTIFACT_META[ring.artifactType].color}
                    strokeOpacity="0.55"
                    strokeWidth="0.9"
                    strokeDasharray={ring.role === "origin" ? "2 3" : undefined}
                />
            ))}
            {nodes.map((node) => (
                <circle
                    key={`mini-node-${node.id}`}
                    cx={projectX(node.x)}
                    cy={projectY(node.y)}
                    r={node.kind === "center" ? 4.2 : 2.4}
                    fill={node.color}
                    fillOpacity={node.kind === "group" ? 0.7 : 1}
                    stroke="rgba(23, 32, 51, 0.6)"
                    strokeWidth={node.kind === "center" ? 0.9 : 0.4}
                />
            ))}
            <rect
                x={viewX}
                y={viewY}
                width={viewW}
                height={viewH}
                rx="2"
                fill="rgba(52, 89, 184, 0.08)"
                stroke="#3459b8"
                strokeWidth="1.2"
                pointerEvents="none"
            />
        </svg>
    );
}
