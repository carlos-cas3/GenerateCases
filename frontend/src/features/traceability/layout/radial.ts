/**
 * Layout radial (módulo puro, portado del prototipo): el foco al centro, sus hijos en la órbita
 * interior y el recorrido de origen en órbitas exteriores (un ancestro por órbita, en espiral).
 * Más de `MAX_PER_GROUP` vecinos del mismo tipo se agrupan en nodos «N … · expandir».
 */
import { ARTIFACT_META, type Artifact, type ArtifactType, type NeighborLink } from "../types";

/** Conteo que se muestra bajo el código de la caja («3 CP · 1 HU»; vacío en hojas). */
export type SummaryResolver = (id: string) => string;

export const NODE_WIDTH = 164;
export const NODE_HEIGHT = 54;
export const CENTER_WIDTH = 228;
export const CENTER_HEIGHT = 92;
export const MAX_PER_GROUP = 12;

const NODE_GAP = 26;
const FIRST_RING_RADIUS = 230;
const RING_GAP_FIRST = 145;
const RING_GAP_NEXT = 115;
const TOOLTIP_NAME_MAX = 140;

export interface LayoutNode {
    id: string;
    kind: "center" | "artifact" | "group";
    artifactType: ArtifactType;
    artifactId?: string;
    groupKey?: string;
    label: string;
    tooltip: string;
    direction: "self" | "down" | "up";
    /** 0 = foco, 1 = primera circunferencia, 2+ = órbitas de origen. */
    ringIndex: number;
    x: number;
    y: number;
}

/** next → siguiente nivel · origin → niveles del recorrido de origen. */
export type OrbitRole = "next" | "origin";

export interface LayoutRing {
    radius: number;
    role: OrbitRole;
    artifactType: ArtifactType;
}

export interface RadialLayout {
    centerId: string;
    nodes: LayoutNode[];
    rings: LayoutRing[];
}

interface RenderItem {
    kind: "artifact" | "group";
    nodeId: string;
    artifactType: ArtifactType;
    direction: "down" | "up";
    label: string;
    tooltip: string;
    artifactId?: string;
    groupKey?: string;
    x: number;
    y: number;
}

const shorten = (value: string, max: number) =>
    value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;

export const boxLabel = (artifact: Artifact, summary: string) =>
    summary ? `${artifact.code}\n${summary}` : artifact.code;

export function tooltipFor(artifact: Artifact, summary: string, origin = false): string {
    const meta = ARTIFACT_META[artifact.type];
    const name = artifact.name && artifact.name !== artifact.code ? ` · ${shorten(artifact.name, TOOLTIP_NAME_MAX)}` : "";
    let tooltip = `${artifact.code}\n${meta.label}${name}`;
    if (summary) tooltip += `\n${summary}`;
    if (origin) tooltip += "\nNivel de origen · clic para volver";
    return tooltip;
}

function artifactItem(
    artifact: Artifact,
    direction: "down" | "up",
    summaryFor: SummaryResolver,
): RenderItem {
    const summary = summaryFor(artifact.id);
    return {
        kind: "artifact",
        nodeId: artifact.id,
        artifactType: artifact.type,
        direction,
        label: boxLabel(artifact, summary),
        tooltip: tooltipFor(artifact, summary, direction === "up"),
        artifactId: artifact.id,
        x: 0,
        y: 0,
    };
}

function groupItem(
    size: number,
    type: ArtifactType,
    direction: "down" | "up",
    groupKey: string,
): RenderItem {
    const meta = ARTIFACT_META[type];
    return {
        kind: "group",
        nodeId: `group:${groupKey}`,
        artifactType: type,
        direction,
        label: `${size} ${meta.plural} · expandir`,
        tooltip: `Grupo de ${size} ${meta.plural}\nClic para expandirlo`,
        groupKey,
        x: 0,
        y: 0,
    };
}

function groupLinksByType(links: NeighborLink[]): Map<ArtifactType, NeighborLink[]> {
    const byType = new Map<ArtifactType, NeighborLink[]>();
    for (const link of links) {
        const list = byType.get(link.artifact.type);
        if (list) list.push(link);
        else byType.set(link.artifact.type, [link]);
    }
    return byType;
}

function addChunkItems(
    items: RenderItem[],
    type: ArtifactType,
    chunk: NeighborLink[],
    index: number,
    expanded: ReadonlySet<string>,
    summaryFor: SummaryResolver,
): void {
    const groupKey = `grp:down:${type}:${index}`;
    if (!expanded.has(groupKey)) {
        items.push(groupItem(chunk.length, type, "down", groupKey));
        return;
    }
    for (const link of chunk) items.push(artifactItem(link.artifact, "down", summaryFor));
}

function pushBucketItems(
    items: RenderItem[],
    type: ArtifactType,
    bucket: NeighborLink[],
    expanded: ReadonlySet<string>,
    summaryFor: SummaryResolver,
): void {
    if (bucket.length <= MAX_PER_GROUP) {
        for (const link of bucket) items.push(artifactItem(link.artifact, "down", summaryFor));
        return;
    }
    const chunkCount = Math.ceil(bucket.length / MAX_PER_GROUP);
    const chunkSize = Math.ceil(bucket.length / chunkCount);
    for (let index = 0; index < chunkCount; index += 1) {
        const chunk = bucket.slice(index * chunkSize, (index + 1) * chunkSize);
        if (chunk.length === 0) continue;
        addChunkItems(items, type, chunk, index, expanded, summaryFor);
    }
}

function buildItems(
    links: NeighborLink[],
    expanded: ReadonlySet<string>,
    summaryFor: SummaryResolver,
): RenderItem[] {
    const items: RenderItem[] = [];
    // `links` ya viene ordenado (tipo y código): el orden de inserción del Map lo conserva.
    for (const [type, bucket] of groupLinksByType(links)) {
        pushBucketItems(items, type, bucket, expanded, summaryFor);
    }
    return items;
}

function nextRingRadius(count: number): number {
    if (count === 0) return 0;
    const base = count <= 2 ? 240 : count <= 4 ? 290 : 350;
    const needed = (count * (NODE_WIDTH + NODE_GAP)) / (2 * Math.PI);
    return Math.max(base, needed);
}

function placeOnRing(items: RenderItem[], radius: number, phase: number): void {
    const count = items.length;
    if (count === 0) return;
    const step = (2 * Math.PI) / count;
    items.forEach((item, index) => {
        const angle = -Math.PI / 2 + phase + step * index;
        item.x = Math.round(Math.cos(angle) * radius);
        item.y = Math.round(Math.sin(angle) * radius);
    });
}

/** Ancestros del foco según el recorrido, del más cercano al más lejano. */
function ancestorsFromTrail(trail: Artifact[], centerId: string): Artifact[] {
    const index = trail.findIndex((artifact) => artifact.id === centerId);
    if (index <= 0) return [];
    return trail.slice(0, index).reverse();
}

interface RingPlan {
    role: OrbitRole;
    artifactType: ArtifactType;
    items: RenderItem[];
    radius: number;
}

export function computeRadialLayout(
    center: Artifact,
    links: NeighborLink[],
    trail: Artifact[],
    expanded: ReadonlySet<string>,
    summaryFor: SummaryResolver,
): RadialLayout {
    const ancestors = ancestorsFromTrail(trail, center.id);
    const ancestorIds = new Set(ancestors.map((artifact) => artifact.id));
    // Hijos del foco; un ancestro del recorrido nunca se repite en la órbita interior.
    const downLinks = links.filter(
        (link) => link.direction === "down" && !ancestorIds.has(link.artifact.id),
    );
    const nextItems = buildItems(downLinks, expanded, summaryFor);
    const originItems = ancestors.map((artifact) => artifactItem(artifact, "up", summaryFor));

    const plans: RingPlan[] = [];
    if (nextItems.length > 0) {
        plans.push({ role: "next", artifactType: nextItems[0].artifactType, items: nextItems, radius: 0 });
    }
    for (const item of originItems) {
        plans.push({ role: "origin", artifactType: item.artifactType, items: [item], radius: 0 });
    }

    let previousRadius = 0;
    plans.forEach((plan, index) => {
        const needed = plan.role === "next" ? nextRingRadius(plan.items.length) : FIRST_RING_RADIUS;
        if (index === 0) {
            plan.radius = Math.max(FIRST_RING_RADIUS, needed);
        } else {
            const gap =
                plan.role === "origin" && plans[index - 1]?.role === "origin"
                    ? RING_GAP_NEXT
                    : RING_GAP_FIRST;
            plan.radius = Math.max(previousRadius + gap, needed);
        }
        previousRadius = plan.radius;
    });

    const originPhase = nextItems.length > 0 ? Math.PI / Math.max(nextItems.length, 1) : Math.PI / 4;
    let originIndex = 0;
    for (const plan of plans) {
        let phase = 0;
        if (plan.role === "origin") {
            // Recorrido en espiral para equilibrar la composición.
            phase = originPhase + originIndex * (Math.PI / 2);
            originIndex += 1;
        }
        placeOnRing(plan.items, plan.radius, phase);
    }

    const centerSummary = summaryFor(center.id);
    const nodes: LayoutNode[] = [
        {
            id: center.id,
            kind: "center",
            artifactType: center.type,
            artifactId: center.id,
            label: boxLabel(center, centerSummary),
            tooltip: tooltipFor(center, centerSummary),
            direction: "self",
            ringIndex: 0,
            x: 0,
            y: 0,
        },
    ];
    plans.forEach((plan, planIndex) => {
        for (const item of plan.items) {
            nodes.push({
                id: item.nodeId,
                kind: item.kind,
                artifactType: item.artifactType,
                artifactId: item.artifactId,
                groupKey: item.groupKey,
                label: item.label,
                tooltip: item.tooltip,
                direction: item.direction,
                ringIndex: planIndex + 1,
                x: item.x,
                y: item.y,
            });
        }
    });

    return {
        centerId: center.id,
        nodes,
        rings: plans.map((plan) => ({
            radius: plan.radius,
            role: plan.role,
            artifactType: plan.artifactType,
        })),
    };
}
