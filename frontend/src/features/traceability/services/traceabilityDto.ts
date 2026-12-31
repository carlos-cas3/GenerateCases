/** DTO de la API de lectura de resultados (F12-01, `backend/docs/openapi.yaml`). */
import type { RelationStatus } from "../types";

export interface PaginationDto {
    limit: number;
    offset: number;
    total: number;
}

export interface PageDto<T> {
    items: T[];
    pagination: PaginationDto;
}

export interface UserStoryDto {
    id: string;
    code: string | null;
    original_text: string;
    role?: string | null;
    action?: string | null;
    goal?: string | null;
    validation_status?: string | null;
    classification?: string | null;
    classification_rationale?: string | null;
    clarification_items?: string[];
    position?: number | null;
    requirement_ids?: string[];
}

export interface RequirementDto {
    id: string;
    code: string;
    description: string;
    source_text?: string | null;
    user_story_ids?: string[];
}

export interface ClusterRequirementDto {
    requirement_id: string;
    code: string;
    description: string;
    similarity_to_centroid?: number | null;
}

export interface ClusterDto {
    id: string;
    name: string;
    description?: string | null;
    cluster_label?: number | null;
    requirements: ClusterRequirementDto[];
}

export interface ClusterListDto {
    items: ClusterDto[];
    unassigned_requirement_ids: string[];
}

export interface TestCaseSummaryDto {
    id: string;
    code: string;
    title: string;
    objective?: string | null;
    expected_result?: string | null;
    steps_count: number;
    requirement_ids?: string[];
    created_at: string;
}

export interface TestStepDto {
    id: string;
    step_number: number;
    action: string;
    expected_result?: string | null;
}

export interface TestCaseRequirementLinkDto {
    requirement_id: string;
    requirement_code: string;
    relation_status: RelationStatus;
    validation_method?: string | null;
    validation_notes?: string | null;
}

export interface TestCaseDto extends TestCaseSummaryDto {
    preconditions?: string[];
    test_data?: Record<string, unknown> | null;
    steps: TestStepDto[];
    requirements: TestCaseRequirementLinkDto[];
}

export interface TraceabilityItemDto {
    requirement: { id: string; code: string; description: string };
    user_stories: { id: string; code: string | null }[];
    test_cases: {
        id: string;
        code: string;
        title: string;
        relation_status: RelationStatus;
        validation_method?: string | null;
        validation_notes?: string | null;
    }[];
    covered: boolean;
}

/** Todo lo que se pide al abrir la vista (una sola carga). */
export interface TraceabilityBundleDto {
    userStories: UserStoryDto[];
    requirements: RequirementDto[];
    clusters: ClusterListDto;
    testCases: TestCaseSummaryDto[];
    traceability: TraceabilityItemDto[];
}

/** `GET /generations/{id}/results-bundle`: todos los resultados en una respuesta, sin paginar. */
export interface ResultsBundleDto {
    generation_id: string;
    user_stories: UserStoryDto[];
    requirements: RequirementDto[];
    test_cases: TestCaseDto[];
    clusters: ClusterListDto;
}
