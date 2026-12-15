import { ARTIFACT_META, type Artifact, type ArtifactType, type NeighborLink } from '../types';
import type { ArtifactSummary } from '../data/repository';

export type SummaryResolver = (id: string) => ArtifactSummary | null;

export const NODE_WIDTH = 164;
export const NODE_HEIGHT = 54;
export const MAX_PER_GROUP = 12;

const NODE_GAP = 26;
const FIRST_RING_RADIUS = 230;
const RING_GAP_FIRST = 145;
const RING_GAP_NEXT = 115;

export interface LayoutNode {
  id: string;
  kind: 'center' | 'artifact' | 'group';
  artifactType: ArtifactType;
  artifactId?: string;
  groupKey?: string;
  label: string;
  tooltip: string;
  direction: 'self' | 'down' | 'up';
  /** 0 = foco, 1 = primera circunferencia, 2+ = órbitas de origen. */
  ringIndex: number;
  x: number;
  y: number;
}

/** next → siguiente nivel · origin → niveles del recorrido de origen. */
export type OrbitRole = 'next' | 'origin';

export interface LayoutRing {
  radius: number;
  role: OrbitRole;
  artifactType: ArtifactType;
  /** Ángulo (radianes) libre de nodos para colocar la etiqueta del nivel. */
  labelAngle: number;
}

export interface RadialLayout {
  centerId: string;
  nodes: LayoutNode[];
  rings: LayoutRing[];
}

interface RenderItem {
  kind: 'artifact' | 'group';
  nodeId: string;
  artifactType: ArtifactType;
  direction: 'down' | 'up';
  label: string;
  tooltip: string;
  artifact?: Artifact;
  groupKey?: string;
}

const countLine = (summary: ArtifactSummary | null): string =>
  summary && summary.count > 0 ? `${summary.count} ${summary.unit}` : '';

function artifactItem(
  artifact: Artifact,
  direction: 'down' | 'up',
  summaryFor: SummaryResolver,
): RenderItem {
  const meta = ARTIFACT_META[artifact.type];
  const summary = summaryFor(artifact.id);
  const count = countLine(summary);
  const label = count ? `${artifact.id}\n${count}` : artifact.id;

  let tooltip = `${artifact.id}\n${meta.label} · ${artifact.name}`;
  if (count) tooltip += `\n${count}`;
  if (direction === 'up') tooltip += '\nNivel de origen · clic para volver';

  return {
    kind: 'artifact',
    nodeId: artifact.id,
    artifactType: artifact.type,
    direction,
    label,
    tooltip,
    artifact,
  };
}

function groupItem(
  chunk: NeighborLink[],
  type: ArtifactType,
  direction: 'down' | 'up',
  groupKey: string,
): RenderItem {
  const meta = ARTIFACT_META[type];
  return {
    kind: 'group',
    nodeId: `group:${groupKey}`,
    artifactType: type,
    direction,
    label: `${chunk.length} ${meta.pluralShort}\n▸ expandir`,
    tooltip: `Grupo de ${chunk.length} ${meta.plural.toLowerCase()}\nClic para expandirlo`,
    groupKey,
  };
}

function buildItems(
  links: NeighborLink[],
  direction: 'down' | 'up',
  expanded: ReadonlySet<string>,
  summaryFor: SummaryResolver,
): RenderItem[] {
  const byType = new Map<ArtifactType, NeighborLink[]>();
  for (const link of links) {
    const list = byType.get(link.artifact.type);
    if (list) list.push(link);
    else byType.set(link.artifact.type, [link]);
  }

  const types = [...byType.keys()].sort(
    (a, b) => ARTIFACT_META[a].level - ARTIFACT_META[b].level,
  );

  const items: RenderItem[] = [];
  for (const type of types) {
    const bucket = byType.get(type) as NeighborLink[];
    if (bucket.length > MAX_PER_GROUP) {
      const chunkCount = Math.ceil(bucket.length / MAX_PER_GROUP);
      const chunkSize = Math.ceil(bucket.length / chunkCount);
      for (let index = 0; index < chunkCount; index += 1) {
        const chunk = bucket.slice(index * chunkSize, (index + 1) * chunkSize);
        if (chunk.length === 0) continue;
        const groupKey = `grp:${direction}:${type}:${index}`;
        if (expanded.has(groupKey)) {
          for (const link of chunk) {
            items.push(artifactItem(link.artifact, direction, summaryFor));
          }
        } else {
          items.push(groupItem(chunk, type, direction, groupKey));
        }
      }
    } else {
      for (const link of bucket) {
        items.push(artifactItem(link.artifact, direction, summaryFor));
      }
    }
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
    itemPosition.set(item, {
      x: Math.round(Math.cos(angle) * radius),
      y: Math.round(Math.sin(angle) * radius),
    });
  });
}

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
  labelAngle: number;
}

const itemPosition = new WeakMap<RenderItem, { x: number; y: number }>();

export function computeRadialLayout(
  center: Artifact,
  links: NeighborLink[],
  trail: Artifact[],
  expanded: ReadonlySet<string>,
  summaryFor: SummaryResolver,
): RadialLayout {
  const downLinks = links.filter((link) => link.direction === 'down');
  const nextItems = buildItems(downLinks, 'down', expanded, summaryFor);

  const ancestorArtifacts = ancestorsFromTrail(trail, center.id);
  const originItems = ancestorArtifacts.map((artifact) =>
    artifactItem(artifact, 'up', summaryFor),
  );

  const plans: RingPlan[] = [];
  if (nextItems.length > 0) {
    plans.push({
      role: 'next',
      artifactType: nextItems[0].artifactType,
      items: nextItems,
      radius: 0,
      labelAngle: 0,
    });
  }
  for (const item of originItems) {
    plans.push({
      role: 'origin',
      artifactType: item.artifactType,
      items: [item],
      radius: 0,
      labelAngle: 0,
    });
  }

  let previousRadius = 0;
  plans.forEach((plan, index) => {
    const needed = plan.role === 'next' ? nextRingRadius(plan.items.length) : FIRST_RING_RADIUS;
    if (index === 0) {
      plan.radius = Math.max(FIRST_RING_RADIUS, needed);
    } else {
      const gap =
        plan.role === 'origin' && plans[index - 1]?.role === 'origin'
          ? RING_GAP_NEXT
          : RING_GAP_FIRST;
      plan.radius = Math.max(previousRadius + gap, needed);
    }
    previousRadius = plan.radius;
  });

  const originPhase =
    nextItems.length > 0 ? Math.PI / Math.max(nextItems.length, 1) : Math.PI / 4;

  let originIndex = 0;
  plans.forEach((plan) => {
    let phase = 0;
    if (plan.role === 'origin') {
      // Distribuye el recorrido en espiral para equilibrar la composición.
      phase = originPhase + originIndex * (Math.PI / 2);
      originIndex += 1;
    }
    placeOnRing(plan.items, plan.radius, phase);

    const count = plan.items.length;
    const start = -Math.PI / 2 + phase;
    const step = (2 * Math.PI) / Math.max(count, 1);
    plan.labelAngle = count === 1 ? start + Math.PI : start + step / 2;
  });

  const centerMeta = ARTIFACT_META[center.type];
  const centerSummary = summaryFor(center.id);
  const centerCount = countLine(centerSummary);
  const nodes: LayoutNode[] = [
    {
      id: center.id,
      kind: 'center',
      artifactType: center.type,
      artifactId: center.id,
      label: centerCount ? `${center.id}\n${centerCount}` : center.id,
      tooltip: `${center.id}\n${centerMeta.label} · ${center.name}${centerCount ? `\n${centerCount}` : ''}`,
      direction: 'self',
      ringIndex: 0,
      x: 0,
      y: 0,
    },
  ];

  plans.forEach((plan, planIndex) => {
    for (const item of plan.items) {
      const position = itemPosition.get(item) ?? { x: 0, y: 0 };
      nodes.push({
        id: item.nodeId,
        kind: item.kind,
        artifactType: item.artifactType,
        artifactId: item.artifact?.id,
        groupKey: item.groupKey,
        label: item.label,
        tooltip: item.tooltip,
        direction: item.direction,
        ringIndex: planIndex + 1,
        x: position.x,
        y: position.y,
      });
    }
  });

  const rings: LayoutRing[] = plans.map((plan) => ({
    radius: plan.radius,
    role: plan.role,
    artifactType: plan.artifactType,
    labelAngle: plan.labelAngle,
  }));

  return { centerId: center.id, nodes, rings };
}
