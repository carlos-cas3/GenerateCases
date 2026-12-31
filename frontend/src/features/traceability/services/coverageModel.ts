/**
 * Modelo de las vistas «Mapa» y «Lectura» (d-35): la cadena HU → RF → CP ya enlazada, a partir de
 * `results-bundle`. Módulo puro. Nada se descarta: los RF sin historia y los CP sin requisito
 * quedan en `looseRequirements` y `looseCases`.
 */
import { normalize } from "@/shared/utils/textSearch";
import type { RelationStatus, TestCaseDetail } from "../types";
import type { ResultsBundleDto } from "./traceabilityDto";
import { toTestCaseDetail } from "./traceabilityMapper";

export interface StoryNode {
    kind: "story";
    id: string;
    code: string;
    text: string;
    actor: string;
    needsClarification: boolean;
    hasWarnings: boolean;
    clarifications: string[];
    rationale: string | null;
    requirements: RequirementNode[];
}

export interface CaseLink {
    testCase: CaseNode;
    status: RelationStatus;
}

export interface RequirementNode {
    kind: "requirement";
    id: string;
    code: string;
    text: string;
    /** Enunciado sin «El sistema debe permitir al <actor>». */
    short: string;
    actor: string;
    stories: StoryNode[];
    cases: CaseLink[];
    cluster: ClusterNode | null;
    similarity: number | null;
    unassigned: boolean;
}

export interface CaseNode {
    kind: "testcase";
    id: string;
    code: string;
    title: string;
    objective: string | null;
    detail: TestCaseDetail;
    requirements: RequirementNode[];
}

export interface ClusterNode {
    kind: "cluster";
    id: string;
    code: string;
    requirements: RequirementNode[];
}

export type CoverageNode = StoryNode | RequirementNode | CaseNode | ClusterNode;

export interface CoverageModel {
    stories: StoryNode[];
    requirements: RequirementNode[];
    clusters: ClusterNode[];
    cases: CaseNode[];
    looseRequirements: RequirementNode[];
    looseCases: CaseNode[];
    /** P4 agrupó (o intentó agrupar) los RF. */
    clustered: boolean;
    byId: ReadonlyMap<string, CoverageNode>;
}

export interface RequirementGroup {
    id: string;
    name: string;
    requirements: RequirementNode[];
}

export type Grouping = "cluster" | "actor";

const NO_ACTOR = "Sin actor";

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** Quita el encabezado Markdown («## Historia 1») que P1 conserva al segmentar el documento. */
export const cleanStoryText = (value: string) => value.replace(/^#{1,6} [^\n]*\n+/, "").trim();

/**
 * «El sistema debe permitir al médico solicitar pruebas.» → «Solicitar pruebas». Solo quita el actor
 * si coincide con el rol de la historia; si el enunciado no sigue el patrón, queda como está.
 */
export function shortRequirement(text: string, role: string | null | undefined): string {
    const body = text.trim().replace(/^El sistema debe /i, "").replace(/\.$/, "");
    const actor = role?.trim().toLowerCase();
    const prefix = /^permitir (?:al|a la|a los|a las) /i.exec(body)?.[0];
    if (actor && prefix) {
        const rest = body.slice(prefix.length);
        if (rest.toLowerCase().startsWith(`${actor} `)) {
            return capitalize(rest.slice(actor.length).trim());
        }
    }
    return capitalize(body);
}

export function buildCoverageModel(bundle: ResultsBundleDto): CoverageModel {
    const byId = new Map<string, CoverageNode>();
    const roles = new Map<string, string>();
    const actorNames = new Map<string, string>();
    const actorOf = (role: string | null | undefined) => {
        const name = role?.trim();
        if (!name) return NO_ACTOR;
        const key = normalize(name);
        if (!actorNames.has(key)) actorNames.set(key, capitalize(name));
        return actorNames.get(key) as string;
    };

    const stories = bundle.user_stories.map((story): StoryNode => {
        if (story.role) roles.set(story.id, story.role);
        const node: StoryNode = {
            kind: "story",
            id: story.id,
            code: story.code?.trim() || (story.position == null ? "HU s/c" : `HU s/c · ${story.position}`),
            text: cleanStoryText(story.original_text),
            actor: actorOf(story.role),
            needsClarification: story.classification === "requiere_aclaracion",
            hasWarnings: story.validation_status === "valid_with_warnings",
            clarifications: story.clarification_items ?? [],
            rationale: story.classification_rationale?.trim() || null,
            requirements: [],
        };
        byId.set(node.id, node);
        return node;
    });

    const unassigned = new Set(bundle.clusters.unassigned_requirement_ids);
    const storyById = new Map(stories.map((story) => [story.id, story]));
    const storyIdsByRequirement = new Map<string, Set<string>>();
    const linkStory = (requirementId: string, storyId: string) => {
        const ids = storyIdsByRequirement.get(requirementId) ?? new Set<string>();
        storyIdsByRequirement.set(requirementId, ids.add(storyId));
    };
    for (const row of bundle.requirements) row.user_story_ids?.forEach((id) => linkStory(row.id, id));
    for (const row of bundle.user_stories) row.requirement_ids?.forEach((id) => linkStory(id, row.id));

    const requirementById = new Map<string, RequirementNode>();
    const requirements = bundle.requirements.map((row): RequirementNode => {
        const origins = stories.filter((story) => storyIdsByRequirement.get(row.id)?.has(story.id));
        const node: RequirementNode = {
            kind: "requirement",
            id: row.id,
            code: row.code,
            text: row.description,
            short: shortRequirement(row.description, origins[0] && roles.get(origins[0].id)),
            actor: origins[0]?.actor ?? NO_ACTOR,
            stories: origins,
            cases: [],
            cluster: null,
            similarity: null,
            unassigned: unassigned.has(row.id),
        };
        for (const story of origins) storyById.get(story.id)?.requirements.push(node);
        requirementById.set(node.id, node);
        byId.set(node.id, node);
        return node;
    });

    const clusters = [...bundle.clusters.items]
        .sort((a, b) => (a.cluster_label ?? Infinity) - (b.cluster_label ?? Infinity))
        .map((row): ClusterNode => {
            const node: ClusterNode = { kind: "cluster", id: row.id, code: row.name, requirements: [] };
            for (const member of row.requirements) {
                const requirement = requirementById.get(member.requirement_id);
                if (!requirement) continue;
                requirement.cluster = node;
                requirement.similarity = member.similarity_to_centroid ?? null;
                node.requirements.push(requirement);
            }
            byId.set(node.id, node);
            return node;
        });

    const cases = bundle.test_cases.map((row): CaseNode => {
        const node: CaseNode = {
            kind: "testcase",
            id: row.id,
            code: row.code,
            title: row.title,
            objective: row.objective?.trim() || null,
            detail: toTestCaseDetail(row),
            requirements: [],
        };
        for (const link of row.requirements) {
            const requirement = requirementById.get(link.requirement_id);
            if (!requirement) continue;
            requirement.cases.push({ testCase: node, status: link.relation_status });
            node.requirements.push(requirement);
        }
        byId.set(node.id, node);
        return node;
    });

    return {
        stories,
        requirements,
        clusters,
        cases,
        looseRequirements: requirements.filter((requirement) => requirement.stories.length === 0),
        looseCases: cases.filter((testCase) => testCase.requirements.length === 0),
        clustered: clusters.length > 0 || unassigned.size > 0,
        byId,
    };
}

/** Grupos del mapa. Los RF que se quedaron sin clúster van primero: son lo que hay que mirar. */
export function groupRequirements(model: CoverageModel, by: Grouping): RequirementGroup[] {
    if (by === "cluster") {
        const outside = model.requirements.filter((requirement) => !requirement.cluster);
        const groups = model.clusters.map(({ id, code, requirements }) => ({ id, name: code, requirements }));
        return outside.length > 0
            ? [{ id: "none", name: "Sin clúster", requirements: outside }, ...groups]
            : groups;
    }
    const groups = new Map<string, RequirementGroup>();
    for (const requirement of model.requirements) {
        const { actor } = requirement;
        const group = groups.get(actor) ?? { id: actor, name: actor, requirements: [] };
        group.requirements.push(requirement);
        groups.set(actor, group);
    }
    return [...groups.values()];
}

export const countCovered = (requirements: RequirementNode[]) =>
    requirements.filter((requirement) => requirement.cases.length > 0).length;

/** Requisitos ligados a un nodo (él mismo, los que derivan, los que verifica o los del clúster). */
export const requirementsOf = (node: CoverageNode): RequirementNode[] =>
    node.kind === "requirement" ? [node] : node.requirements;

export const formatSimilarity = (value: number) =>
    value.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Por qué un RF no tiene casos, con lo que se sabe de la generación. */
export function gapReason(requirement: RequirementNode, completed: boolean): string {
    if (requirement.unassigned) {
        return "El agrupamiento no lo asignó a ningún clúster, así que no llegó a la generación de casos.";
    }
    return completed
        ? "La generación terminó sin casos para este requisito."
        : "La generación no llegó a completarse.";
}
