/**
 * Tipos crudos del contrato del backend (espejo de `Generation`, `GenerationStage`,
 * `StageWarning`, `LlmRun` y `GenerationSummary` en
 * `backend/ai_service/schemas/generations.py`, verificados contra `__fixtures__/`).
 * No salen de `services/`: la UI usa los tipos de `../types` a través de `generationMappers`.
 */

export type ApiGenerationStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
export type ApiStageStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'cancelled';

/** Aviso no bloqueante de una etapa (`generation_stages.warnings`); `message` ya llega legible. */
export interface StageWarningDto {
  code: string;
  message: string;
  details?: Record<string, unknown> | null;
}

/** Una llamada al LLM (`generation_stages.llm_runs`). Solo la informan P2 y P6. */
export interface LlmRunDto {
  provider: string;
  model: string;
  prompt_version: string;
  input_tokens?: number | null;
  output_tokens?: number | null;
  attempts: number;
  latency_ms?: number | null;
  unit_id?: string | null;
}

export interface GenerationStageDto {
  key: string;
  name: string;
  status: ApiStageStatus;
  error_message: string | null;
  error_code: string | null;
  warnings: StageWarningDto[];
  llm_runs: LlmRunDto[];
  runtime_info: Record<string, unknown> | null;
  started_at: string | null;
  completed_at: string | null;
  order: number;
}

export interface GenerationConfigurationDto {
  semantic_clustering_enabled: boolean;
  method_type: string | null;
}

/**
 * Conteos de una generación (D-F7-8): se escriben al completar o cancelar el pipeline; `null` antes.
 * `clusters_count` es 0 cuando la generación corrió sin clustering.
 */
export interface GenerationSummaryDto {
  user_stories_count: number;
  requirements_count: number;
  clusters_count: number;
  test_cases_count: number;
  test_cases_failed_units: number;
}

export interface GenerationDto {
  id: string;
  document_id: string;
  document_name: string;
  status: ApiGenerationStatus;
  configuration: GenerationConfigurationDto;
  stages: GenerationStageDto[];
  summary: GenerationSummaryDto | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  /** Momento en que se pidió cancelar (F9-05); no es el estado. */
  cancelled_at: string | null;
}

export interface PaginationDto {
  limit: number;
  offset: number;
  total: number;
}

export interface GenerationListDto {
  items: GenerationDto[];
  pagination: PaginationDto;
}

export interface CreateGenerationRequestDto {
  document_id: string;
  configuration?: {
    semantic_clustering_enabled?: boolean;
  };
  /** Generación anterior del mismo contenido cuyos P1 y P2 se copian (F12-02). */
  reuse_from_generation_id?: string;
}
