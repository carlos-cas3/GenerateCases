import type { ExecutionStatus } from "@/shared/types";

export interface ExecutionRecord {
    id: string;
    /** Nombre completo con extensión, p. ej. "historias.pdf". */
    documentName: string;
    /** ISO string. */
    uploadedAt: string;
    /** ISO string. `null` = la ejecución no ha terminado. */
    completedAt: string | null;
    /** ISO string. `null` = la generación aún no arranca o el backend no lo informó. */
    startedAt: string | null;
    /** ISO string. `null` = no se ha pedido cancelar. */
    cancelledAt: string | null;
    status: ExecutionStatus;
    /** Historias de usuario, requisitos funcionales y casos de prueba. `null` = aún no disponible. */
    huCount: number | null;
    rfCount: number | null;
    cpCount: number | null;
    clustering: boolean;
}

/** Página de generaciones de Resultados: los registros cargados y el total del servidor. */
export interface ExecutionListPage {
    records: ExecutionRecord[];
    total: number;
}

export type StatusFilter = ExecutionStatus | "all";
export type ClusteringFilter = "all" | "yes" | "no";

export interface HistoryFilters {
    query: string;
    status: StatusFilter;
    clustering: ClusteringFilter;
}

export type SortKey =
    | "documentName"
    | "completedAt"
    | "duration"
    | "huCount"
    | "rfCount"
    | "cpCount";
export type SortDirection = "asc" | "desc";

export interface SortState {
    key: SortKey;
    direction: SortDirection;
}

/** Artefactos que se pueden exportar de una generación. */
export type ResultArtifact = "userStories" | "requirements" | "testCases" | "clusters";

/*
 * `GET /generations/{id}/results-bundle` (`ResultsBundle` de `backend/docs/openapi.yaml`), en
 * snake_case: el contenido se exporta tal cual llega, sin traducir nombres.
 */
export interface UserStoryDto {
    id: string;
    code: string | null;
    original_text: string;
    role: string | null;
    action: string | null;
    goal: string | null;
    validation_status: string | null;
    classification: string | null;
    classification_rationale: string | null;
    clarification_items: string[];
    position: number | null;
    requirement_ids: string[];
}

export interface RequirementDto {
    id: string;
    code: string;
    description: string;
    source_text: string | null;
    user_story_ids: string[];
}

export interface TestCaseDto {
    id: string;
    code: string;
    title: string;
    objective: string | null;
    expected_result: string | null;
    steps_count: number;
    requirement_ids: string[];
    created_at: string;
    preconditions: string[];
    test_data: Record<string, unknown> | null;
    steps: { id: string; step_number: number; action: string; expected_result: string | null }[];
    requirements: {
        requirement_id: string;
        requirement_code: string;
        relation_status: "pending" | "validated" | "rejected";
        validation_method: string | null;
        validation_notes: string | null;
    }[];
}

export interface ClusterListDto {
    items: {
        id: string;
        name: string;
        description: string | null;
        cluster_label: number | null;
        requirements: {
            requirement_id: string;
            code: string;
            description: string;
            similarity_to_centroid: number | null;
        }[];
    }[];
    unassigned_requirement_ids: string[];
}

export interface ResultsBundle {
    generation_id: string;
    user_stories: UserStoryDto[];
    requirements: RequirementDto[];
    test_cases: TestCaseDto[];
    clusters: ClusterListDto;
}
