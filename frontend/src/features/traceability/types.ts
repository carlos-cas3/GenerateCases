/**
 * Modelo del explorador de trazabilidad (d-10). Sustituye la cadena del prototipo por el modelo
 * persistido: Documento → Clúster → RF → {CP, HU}. Sin clústeres: Documento → HU → RF → CP.
 */
import type { ExecutionStatus } from "@/shared/types";

export type ArtifactType = "document" | "cluster" | "requirement" | "testcase" | "story";

export interface ArtifactMeta {
    label: string;
    plural: string;
    /** Abreviatura para los iconos y los grupos («HU», «RF»…). */
    icon: string;
    /** Color intenso: nodos, anillos y puntos. */
    color: string;
    soft: string;
    /** Variante oscura del color para texto sobre fondos claros. */
    strong: string;
    /** Orden de presentación (no es la profundidad del grafo). */
    level: number;
}

export const ARTIFACT_META: Record<ArtifactType, ArtifactMeta> = {
    document: {
        label: "Documento",
        plural: "documentos",
        icon: "DOC",
        color: "#3b82f6",
        soft: "rgba(59, 130, 246, 0.12)",
        strong: "#1d4ed8",
        level: 0,
    },
    cluster: {
        label: "Clúster semántico",
        plural: "clústeres",
        icon: "CL",
        color: "#8b5cf6",
        soft: "rgba(139, 92, 246, 0.12)",
        strong: "#6d28d9",
        level: 1,
    },
    requirement: {
        label: "Requisito funcional",
        plural: "requisitos",
        icon: "RF",
        color: "#f59e0b",
        soft: "rgba(245, 158, 11, 0.12)",
        strong: "#b45309",
        level: 2,
    },
    testcase: {
        label: "Caso de prueba",
        plural: "casos de prueba",
        icon: "CP",
        color: "#10b981",
        soft: "rgba(16, 185, 129, 0.12)",
        strong: "#047857",
        level: 3,
    },
    story: {
        label: "Historia de usuario",
        plural: "historias",
        icon: "HU",
        color: "#ec4899",
        soft: "rgba(236, 72, 153, 0.12)",
        strong: "#be123c",
        level: 3,
    },
};

/** Estado de un vínculo RF–CP (solo se muestra; no decide huecos). */
export type RelationStatus = "pending" | "validated" | "rejected";

export const RELATION_STATUS_LABEL: Record<RelationStatus, string> = {
    pending: "Pendiente",
    validated: "Validada",
    rejected: "Rechazada",
};

interface ArtifactBase {
    /** Clave interna única (UUID de la API; el documento usa `document:<generación>`). */
    id: string;
    type: ArtifactType;
    /** Texto visible en la caja: código de la API o «Cluster N»; nunca inventado. */
    code: string;
    /** Nombre o título para tooltip, búsqueda y drawer. */
    name: string;
    description: string;
}

export interface DocumentArtifact extends ArtifactBase {
    type: "document";
    generationId: string;
    documentName: string;
    status: ExecutionStatus;
    createdAt: string;
    startedAt?: string;
    completedAt?: string;
    summary?: {
        userStoriesCount: number;
        requirementsCount: number;
        clustersCount: number;
        testCasesCount: number;
        testCasesFailedUnits: number;
    };
}

export interface ClusterArtifact extends ArtifactBase {
    type: "cluster";
    clusterLabel: number | null;
    /** `description` de la API tal cual (puede faltar). */
    rawDescription: string | null;
}

export interface RequirementArtifact extends ArtifactBase {
    type: "requirement";
    sourceText: string | null;
    /** Está en `unassigned_requirement_ids` (P4 no lo asignó a ningún clúster). */
    unassigned: boolean;
    /** `covered` de la fila de trazabilidad (`null` si la API no la trajo). */
    covered: boolean | null;
}

export interface TestCaseArtifact extends ArtifactBase {
    type: "testcase";
    title: string;
    objective: string | null;
    expectedResult: string | null;
    stepsCount: number;
}

export interface StoryArtifact extends ArtifactBase {
    type: "story";
    originalText: string;
    role: string | null;
    action: string | null;
    goal: string | null;
    validationStatus: string | null;
    classification: string | null;
    classificationRationale: string | null;
    clarificationItems: string[];
    position: number | null;
}

export type Artifact =
    | DocumentArtifact
    | ClusterArtifact
    | RequirementArtifact
    | TestCaseArtifact
    | StoryArtifact;

/**
 * Arista orientada de padre a hijo según la dirección de navegación (no según la tabla de la BD).
 * `contiene`: documento→clúster, documento→HU (sin clústeres), clúster→RF.
 * `verifica`: RF→CP. `deriva`: RF→HU (con clústeres) o HU→RF (sin clústeres).
 */
export interface Relation {
    source: string;
    target: string;
    kind: "contiene" | "verifica" | "deriva";
    /** Solo en `verifica`: estado del vínculo RF–CP. */
    status?: RelationStatus;
    /** Arista creada por el adaptador (el documento no está almacenado como relación). */
    synthetic?: boolean;
}

export interface NeighborLink {
    artifact: Artifact;
    direction: "down" | "up";
    relation: Relation;
}

export interface SearchHit {
    artifact: Artifact;
    path: Artifact[];
}

export interface Dataset {
    rootId: string;
    artifacts: Artifact[];
    relations: Relation[];
    /** La generación tiene clústeres (si no, el documento cuelga sus HU). */
    clustered: boolean;
}

/** Regla de hueco de §5.7 (D-F12-2). */
export type GapRule = "R1" | "R2" | "R3" | "R4" | "R5" | "R6" | "R7";

export const GAP_LABEL: Record<GapRule, string> = {
    R1: "Historia sin requisitos derivados",
    R2: "Clúster sin requisitos",
    R3: "Requisito sin historia de origen",
    R4: "Requisito sin clúster (no genera casos)",
    R5: "Requisito sin casos de prueba",
    R6: "Caso de prueba sin requisito que verifique",
    R7: "Artefacto sin ninguna relación",
};

/** Hueco de trazabilidad: una relación esperada que falta (una fila por artefacto). */
export interface TraceGap {
    artifact: Artifact;
    rule: GapRule;
    label: string;
}

/** Detalle completo de un CP (`test-cases/{id}`), adaptado para el drawer. */
export interface TestCaseDetail {
    preconditions: string[];
    testData: Record<string, unknown> | null;
    expectedResult: string | null;
    steps: { id: string; number: number; action: string; expectedResult: string | null }[];
    requirements: {
        requirementId: string;
        code: string;
        status: RelationStatus;
        validationMethod: string | null;
        validationNotes: string | null;
    }[];
}

/** Modos de la vista de resultados (d-35). */
export type TraceabilityView = "map" | "reading";

/** Lo que la vista guarda en la URL. */
export interface TraceabilityLocation {
    view: TraceabilityView;
    selectedId: string | null;
}
