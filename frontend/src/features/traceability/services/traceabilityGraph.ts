/**
 * Índice en memoria del `Dataset` (módulo puro): vecinos, hijos, ruta canónica, conteos de las
 * cajas, búsqueda global y diagnóstico de huecos (§5.7). Se construye una vez tras la carga; no
 * consulta la red.
 */
import { normalize } from "@/shared/utils/textSearch";
import {
    ARTIFACT_META,
    GAP_LABEL,
    type Artifact,
    type ArtifactType,
    type ClusterArtifact,
    type Dataset,
    type GapRule,
    type NeighborLink,
    type Relation,
    type RequirementArtifact,
    type SearchHit,
    type StoryArtifact,
    type TraceGap,
} from "../types";

/** Orden de los tipos hijos en conteos y órbitas (CP antes que HU en un RF). */
const CHILD_ORDER: ArtifactType[] = ["cluster", "requirement", "testcase", "story"];

const unitFor = (type: ArtifactType, count: number): string => {
    switch (type) {
        case "cluster":
            return count === 1 ? "clúster" : "clústeres";
        case "requirement":
            return "RF";
        case "testcase":
            return "CP";
        case "story":
            return "HU";
        default:
            return "";
    }
};

interface SearchEntry {
    artifact: Artifact;
    codeNorm: string;
    nameNorm: string;
    descNorm: string;
}

export class TraceabilityGraph {
    readonly dataset: Dataset;
    readonly rootId: string;

    private readonly artifacts = new Map<string, Artifact>();
    private readonly bySource = new Map<string, Relation[]>();
    private readonly byTarget = new Map<string, Relation[]>();
    private readonly neighborCache = new Map<string, NeighborLink[]>();
    private readonly pathCache = new Map<string, Artifact[]>();
    private readonly summaryCache = new Map<string, string>();
    private readonly searchIndex: SearchEntry[];
    private readonly gaps: TraceGap[];
    private readonly gapIds = new Set<string>();

    constructor(dataset: Dataset) {
        this.dataset = dataset;
        this.rootId = dataset.rootId;

        for (const artifact of dataset.artifacts) this.artifacts.set(artifact.id, artifact);
        for (const relation of dataset.relations) {
            push(this.bySource, relation.source, relation);
            push(this.byTarget, relation.target, relation);
        }

        this.searchIndex = dataset.artifacts.map((artifact) => ({
            artifact,
            codeNorm: normalize(artifact.code),
            nameNorm: normalize(artifact.name),
            descNorm: normalize(artifact.description),
        }));

        this.gaps = this.computeGaps();
        for (const gap of this.gaps) this.gapIds.add(gap.artifact.id);
    }

    get root(): Artifact {
        return this.artifacts.get(this.rootId) ?? this.dataset.artifacts[0];
    }

    get(id: string): Artifact | undefined {
        return this.artifacts.get(id);
    }

    getGaps(): TraceGap[] {
        return this.gaps;
    }

    hasGap(id: string): boolean {
        return this.gapIds.has(id);
    }

    isDirectChild(parentId: string, childId: string): boolean {
        return (this.bySource.get(parentId) ?? []).some((relation) => relation.target === childId);
    }

    /** Vecinos directos: hijos (`down`) primero y luego padres (`up`), por tipo y código. */
    neighbors(id: string): NeighborLink[] {
        const cached = this.neighborCache.get(id);
        if (cached) return cached;

        const links: NeighborLink[] = [];
        const seen = new Set<string>();
        for (const relation of this.bySource.get(id) ?? []) {
            const artifact = this.artifacts.get(relation.target);
            if (!artifact || seen.has(artifact.id)) continue;
            seen.add(artifact.id);
            links.push({ artifact, direction: "down", relation });
        }
        for (const relation of this.byTarget.get(id) ?? []) {
            const artifact = this.artifacts.get(relation.source);
            if (!artifact || seen.has(artifact.id)) continue;
            seen.add(artifact.id);
            links.push({ artifact, direction: "up", relation });
        }
        links.sort((a, b) => {
            if (a.direction !== b.direction) return a.direction === "down" ? -1 : 1;
            return compareArtifacts(a.artifact, b.artifact);
        });
        this.neighborCache.set(id, links);
        return links;
    }

    /** Conteo de la caja: hijos directos por tipo («3 CP · 1 HU»); vacío en las hojas. */
    summaryFor(id: string): string {
        const cached = this.summaryCache.get(id);
        if (cached !== undefined) return cached;
        const counts = new Map<ArtifactType, number>();
        for (const link of this.neighbors(id)) {
            if (link.direction !== "down") continue;
            counts.set(link.artifact.type, (counts.get(link.artifact.type) ?? 0) + 1);
        }
        const summary = CHILD_ORDER.filter((type) => (counts.get(type) ?? 0) > 0)
            .map((type) => {
                const count = counts.get(type) ?? 0;
                return `${count} ${unitFor(type, count)}`;
            })
            .join(" · ");
        this.summaryCache.set(id, summary);
        return summary;
    }

    /**
     * Ruta canónica desde el documento hasta el artefacto. Con varios padres posibles se elige
     * uno determinista (tipo, `cluster_label`, código). Sin camino al documento: solo él mismo.
     */
    getPath(id: string): Artifact[] {
        return this.pathFrom(id, new Set());
    }

    private pathFrom(id: string, visiting: Set<string>): Artifact[] {
        const cached = this.pathCache.get(id);
        if (cached) return cached;
        const artifact = this.artifacts.get(id);
        if (!artifact) return [];
        if (id === this.rootId) {
            const result = [artifact];
            this.pathCache.set(id, result);
            return result;
        }

        visiting.add(id);
        const parents = (this.byTarget.get(id) ?? [])
            .map((relation) => this.artifacts.get(relation.source))
            .filter((parent): parent is Artifact => Boolean(parent) && !visiting.has(parent!.id))
            .sort(compareArtifacts);

        let result: Artifact[] = [artifact];
        for (const parent of parents) {
            const parentPath = this.pathFrom(parent.id, visiting);
            if (parentPath[0]?.id === this.rootId) {
                result = [...parentPath, artifact];
                break;
            }
        }
        visiting.delete(id);
        this.pathCache.set(id, result);
        return result;
    }

    /** Búsqueda global por código, nombre o descripción en los cinco tipos. */
    search(query: string, limit = 14): SearchHit[] {
        const q = normalize(query);
        if (!q) return [];

        const scored: { entry: SearchEntry; score: number }[] = [];
        for (const entry of this.searchIndex) {
            let score = -1;
            if (entry.codeNorm === q) score = 0;
            else if (entry.codeNorm.startsWith(q)) score = 1;
            else if (entry.codeNorm.includes(q)) score = 2;
            else if (entry.nameNorm.includes(q)) score = 3;
            else if (entry.descNorm.includes(q)) score = 4;
            if (score >= 0) scored.push({ entry, score });
        }
        scored.sort(
            (a, b) => a.score - b.score || compareArtifacts(a.entry.artifact, b.entry.artifact),
        );
        return scored.slice(0, limit).map(({ entry }) => ({
            artifact: entry.artifact,
            path: this.getPath(entry.artifact.id),
        }));
    }

    /**
     * Huecos R1–R7 (§5.7, D-F12-2). Una fila por artefacto. Las aristas del documento las crea
     * el adaptador y no cuentan como relación. «Aislado» (R7) tiene precedencia en el RF, el
     * único tipo con más de una familia de relaciones; en HU, clúster y CP la regla específica
     * (R1, R2, R6) ya describe la única relación esperada que falta.
     */
    private computeGaps(): TraceGap[] {
        const gaps: TraceGap[] = [];
        for (const artifact of this.artifacts.values()) {
            const rule = gapRuleFor(artifact, this.relatedTypes(artifact.id));
            if (rule) gaps.push({ artifact, rule, label: GAP_LABEL[rule] });
        }

        const ruleOrder = Object.keys(GAP_LABEL);
        return gaps.sort(
            (a, b) =>
                ruleOrder.indexOf(a.rule) - ruleOrder.indexOf(b.rule) ||
                compareArtifacts(a.artifact, b.artifact),
        );
    }

    /** Tipos de los artefactos relacionados por aristas reales (sin las sintéticas). */
    private relatedTypes(id: string): Set<ArtifactType> {
        const types = new Set<ArtifactType>();
        for (const relation of realRelations(this.bySource.get(id))) {
            const other = this.artifacts.get(relation.target);
            if (other) types.add(other.type);
        }
        for (const relation of realRelations(this.byTarget.get(id))) {
            const other = this.artifacts.get(relation.source);
            if (other) types.add(other.type);
        }
        return types;
    }
}

const realRelations = (relations: Relation[] | undefined) =>
    (relations ?? []).filter((relation) => !relation.synthetic);

/** Regla de hueco (R1–R7) que corresponde a un artefacto según sus vecinos reales. */
function gapRuleFor(artifact: Artifact, related: ReadonlySet<ArtifactType>): GapRule | null {
    if (artifact.type === "requirement") return requirementGap(artifact, related);
    if (artifact.type === "story") return storyGap(artifact, related);
    if (artifact.type === "cluster") return related.has("requirement") ? null : "R2";
    if (artifact.type === "testcase") return related.has("requirement") ? null : "R6";
    return null;
}

function storyGap(artifact: StoryArtifact, related: ReadonlySet<ArtifactType>): GapRule | null {
    return artifact.classification === "candidata_funcional" && !related.has("requirement") ? "R1" : null;
}

function requirementGap(
    artifact: RequirementArtifact,
    related: ReadonlySet<ArtifactType>,
): GapRule | null {
    const hasStory = related.has("story");
    const hasCase = related.has("testcase");
    if (!hasStory && !hasCase && !related.has("cluster")) return "R7";
    if (!hasStory) return "R3";
    if (artifact.unassigned) return "R4";
    return hasCase ? null : "R5";
}

function push(map: Map<string, Relation[]>, key: string, relation: Relation) {
    const list = map.get(key);
    if (list) list.push(relation);
    else map.set(key, [relation]);
}

/** Orden estable: tipo, `cluster_label` (clústeres) y código con números naturales. */
export function compareArtifacts(a: Artifact, b: Artifact): number {
    const byType =
        ARTIFACT_META[a.type].level - ARTIFACT_META[b.type].level ||
        CHILD_ORDER.indexOf(a.type) - CHILD_ORDER.indexOf(b.type);
    if (byType !== 0) return byType;
    if (a.type === "cluster" && b.type === "cluster") {
        const byLabel =
            ((a as ClusterArtifact).clusterLabel ?? Infinity) -
            ((b as ClusterArtifact).clusterLabel ?? Infinity);
        if (byLabel !== 0 && !Number.isNaN(byLabel)) return byLabel;
    }
    return a.code.localeCompare(b.code, "es", { numeric: true }) || a.id.localeCompare(b.id);
}
