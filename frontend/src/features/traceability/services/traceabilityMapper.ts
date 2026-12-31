/**
 * Adaptador DTO → `Dataset` (§5.3). Arma el grafo con datos reales: el documento es la raíz
 * (su arista no está almacenada: la crea el adaptador) y las demás aristas salen de la API.
 */
import type { Generation } from "@/features/generation";
import type {
    Artifact,
    ClusterArtifact,
    Dataset,
    DocumentArtifact,
    Relation,
    RelationStatus,
    RequirementArtifact,
    StoryArtifact,
    TestCaseArtifact,
    TestCaseDetail,
} from "../types";
import type {
    ClusterDto,
    RequirementDto,
    ResultsBundleDto,
    TestCaseDto,
    TestCaseSummaryDto,
    TraceabilityBundleDto,
    UserStoryDto,
} from "./traceabilityDto";

/** Longitud máxima del nombre del documento dentro de su caja. */
const DOCUMENT_LABEL_MAX = 22;

/** Nombre corto del documento para la caja: sin extensión, o «Documento» si no cabe. */
export function documentLabel(name: string): string {
    const dot = name.lastIndexOf(".");
    const stem = (dot > 0 ? name.slice(0, dot) : name).trim();
    return stem && stem.length <= DOCUMENT_LABEL_MAX ? stem : "Documento";
}

export const documentNodeId = (generationId: string) => `document:${generationId}`;

const text = (value: string | null | undefined) => value?.trim() || null;

function buildDocumentArtifact(generation: Generation): DocumentArtifact {
    return {
        id: documentNodeId(generation.id),
        type: "document",
        code: documentLabel(generation.documentName),
        name: generation.documentName,
        description: generation.documentName,
        generationId: generation.id,
        documentName: generation.documentName,
        status: generation.status,
        createdAt: new Date(generation.createdAt).toISOString(),
        startedAt: generation.startedAt,
        completedAt: generation.completedAt,
        summary: generation.summary,
    };
}

function buildStoryArtifact(story: UserStoryDto): StoryArtifact {
    return {
        id: story.id,
        type: "story",
        // Sin código: la posición o un texto neutro; nunca un código inventado.
        code:
            text(story.code) ??
            (story.position != null ? `HU s/c · ${story.position}` : "HU s/c"),
        name: story.original_text,
        description: story.original_text,
        originalText: story.original_text,
        role: text(story.role),
        action: text(story.action),
        goal: text(story.goal),
        validationStatus: story.validation_status ?? null,
        classification: story.classification ?? null,
        classificationRationale: text(story.classification_rationale),
        clarificationItems: story.clarification_items ?? [],
        position: story.position ?? null,
    };
}

function buildRequirementArtifact(
    requirement: RequirementDto,
    unassigned: ReadonlySet<string>,
    coveredById: ReadonlyMap<string, boolean>,
): RequirementArtifact {
    return {
        id: requirement.id,
        type: "requirement",
        code: requirement.code,
        name: requirement.description,
        description: requirement.description,
        sourceText: text(requirement.source_text),
        unassigned: unassigned.has(requirement.id),
        covered: coveredById.get(requirement.id) ?? null,
    };
}

function buildClusterArtifact(cluster: ClusterDto): ClusterArtifact {
    return {
        id: cluster.id,
        type: "cluster",
        code: cluster.name,
        name: cluster.name,
        description: text(cluster.description) ?? cluster.name,
        clusterLabel: cluster.cluster_label ?? null,
        rawDescription: text(cluster.description),
    };
}

function buildTestCaseArtifact(testCase: TestCaseSummaryDto): TestCaseArtifact {
    return {
        id: testCase.id,
        type: "testcase",
        code: testCase.code,
        name: testCase.title,
        description: text(testCase.objective) ?? testCase.title,
        title: testCase.title,
        objective: text(testCase.objective),
        expectedResult: text(testCase.expected_result),
        stepsCount: testCase.steps_count,
    };
}

type AddRelation = (relation: Relation) => void;

function addStructureRelations(
    rootId: string,
    clusters: ClusterDto[],
    userStories: UserStoryDto[],
    addRelation: AddRelation,
): void {
    if (clusters.length > 0) {
        for (const cluster of clusters) {
            addRelation({ source: rootId, target: cluster.id, kind: "contiene", synthetic: true });
            for (const member of cluster.requirements) {
                addRelation({ source: cluster.id, target: member.requirement_id, kind: "contiene" });
            }
        }
        return;
    }
    // Sin clústeres el documento cuelga sus HU (fallback de §5.2).
    for (const story of userStories) {
        addRelation({ source: rootId, target: story.id, kind: "contiene", synthetic: true });
    }
}

function collectStoryLinks(bundle: TraceabilityBundleDto): [string, string][] {
    const links: [string, string][] = [];
    for (const requirement of bundle.requirements) {
        for (const storyId of requirement.user_story_ids ?? []) {
            links.push([requirement.id, storyId]);
        }
    }
    for (const story of bundle.userStories) {
        for (const requirementId of story.requirement_ids ?? []) {
            links.push([requirementId, story.id]);
        }
    }
    return links;
}

function addDerivationRelations(
    bundle: TraceabilityBundleDto,
    clustered: boolean,
    addRelation: AddRelation,
): void {
    // RF–HU: la HU es el origen del RF. Con clústeres es hija del RF; sin ellos, su padre.
    for (const [requirementId, storyId] of collectStoryLinks(bundle)) {
        addRelation(
            clustered
                ? { source: requirementId, target: storyId, kind: "deriva" }
                : { source: storyId, target: requirementId, kind: "deriva" },
        );
    }
}

function addVerificationRelations(bundle: TraceabilityBundleDto, addRelation: AddRelation): void {
    // RF–CP con su estado: de `traceability`; si un CP no aparece ahí, por `requirement_ids`.
    const statusByPair = new Map<string, RelationStatus>();
    for (const row of bundle.traceability) {
        for (const testCase of row.test_cases) {
            statusByPair.set(`${row.requirement.id}|${testCase.id}`, testCase.relation_status);
        }
    }
    for (const pair of statusByPair.keys()) {
        const [requirementId, testCaseId] = pair.split("|");
        addRelation({
            source: requirementId,
            target: testCaseId,
            kind: "verifica",
            status: statusByPair.get(pair),
        });
    }
    for (const testCase of bundle.testCases) {
        for (const requirementId of testCase.requirement_ids ?? []) {
            addRelation({
                source: requirementId,
                target: testCase.id,
                kind: "verifica",
                status: statusByPair.get(`${requirementId}|${testCase.id}`) ?? "pending",
            });
        }
    }
}

export function toDataset(generation: Generation, bundle: TraceabilityBundleDto): Dataset {
    const artifacts: Artifact[] = [];
    const relations: Relation[] = [];
    const ids = new Set<string>();
    const edgeKeys = new Set<string>();

    const addArtifact = (artifact: Artifact) => {
        if (ids.has(artifact.id)) return;
        ids.add(artifact.id);
        artifacts.push(artifact);
    };
    const addRelation = (relation: Relation) => {
        if (!ids.has(relation.source) || !ids.has(relation.target)) return;
        const key = `${relation.source}>${relation.target}`;
        if (edgeKeys.has(key)) return;
        edgeKeys.add(key);
        relations.push(relation);
    };

    // ---------- Documento (raíz) ----------
    const rootId = documentNodeId(generation.id);
    addArtifact(buildDocumentArtifact(generation));

    // ---------- HU ----------
    for (const story of bundle.userStories) addArtifact(buildStoryArtifact(story));

    // ---------- RF ----------
    const unassigned = new Set(bundle.clusters.unassigned_requirement_ids);
    const coveredById = new Map(
        bundle.traceability.map((row) => [row.requirement.id, row.covered]),
    );
    for (const requirement of bundle.requirements) {
        addArtifact(buildRequirementArtifact(requirement, unassigned, coveredById));
    }

    // ---------- Clústeres ----------
    const clusters = [...bundle.clusters.items].sort(
        (a, b) => (a.cluster_label ?? Infinity) - (b.cluster_label ?? Infinity),
    );
    for (const cluster of clusters) addArtifact(buildClusterArtifact(cluster));

    // ---------- CP ----------
    for (const testCase of bundle.testCases) addArtifact(buildTestCaseArtifact(testCase));

    const clustered = clusters.length > 0;

    // ---------- Aristas ----------
    addStructureRelations(rootId, clusters, bundle.userStories, addRelation);
    addDerivationRelations(bundle, clustered, addRelation);
    addVerificationRelations(bundle, addRelation);

    return { rootId, artifacts, relations, clustered };
}

/** `test-cases/{id}` → detalle del drawer. */
export function toTestCaseDetail(dto: TestCaseDto): TestCaseDetail {
    return {
        preconditions: dto.preconditions ?? [],
        testData: dto.test_data ?? null,
        expectedResult: text(dto.expected_result),
        steps: [...dto.steps]
            .sort((a, b) => a.step_number - b.step_number)
            .map((step) => ({
                id: step.id,
                number: step.step_number,
                action: step.action,
                expectedResult: text(step.expected_result),
            })),
        requirements: dto.requirements.map((link) => ({
            requirementId: link.requirement_id,
            code: link.requirement_code,
            status: link.relation_status,
            validationMethod: text(link.validation_method),
            validationNotes: text(link.validation_notes),
        })),
    };
}

/**
 * `results-bundle` → las listas que consume `toDataset`. La tabla de trazabilidad no viene en esa
 * respuesta: se arma con los vínculos de cada CP (`covered` = algún vínculo validado, como la API).
 */
export function fromResultsBundle(results: ResultsBundleDto): TraceabilityBundleDto {
    return {
        userStories: results.user_stories,
        requirements: results.requirements,
        clusters: results.clusters,
        testCases: results.test_cases,
        traceability: results.requirements.map(({ id, code, description }) => {
            const testCases = results.test_cases.flatMap((testCase) =>
                testCase.requirements
                    .filter((link) => link.requirement_id === id)
                    .map((link) => ({
                        id: testCase.id,
                        code: testCase.code,
                        title: testCase.title,
                        relation_status: link.relation_status,
                    })),
            );
            return {
                requirement: { id, code, description },
                user_stories: [],
                test_cases: testCases,
                covered: testCases.some((testCase) => testCase.relation_status === "validated"),
            };
        }),
    };
}

/** Las cuatro listas vacías: generación final sin artefactos (estado vacío de §5.3). */
export const isEmptyBundle = (bundle: TraceabilityBundleDto) =>
    bundle.userStories.length === 0 &&
    bundle.requirements.length === 0 &&
    bundle.clusters.items.length === 0 &&
    bundle.testCases.length === 0;
