/** Adaptadores puros DTO del backend → tipos de la UI. Sin efectos ni dependencias de React. */
import type { ExecutionStatus, StageStatus } from '@/shared/types';
import { getStageUi } from '../utils/stageUi';
import { visibleStages } from '../utils/stageVisibility';
import type { ExecutionStage, Generation, GenerationSummary, LlmRun, RecentExecution } from '../types';
import type {
  ApiGenerationStatus,
  ApiStageStatus,
  GenerationDto,
  GenerationListDto,
  GenerationStageDto,
  GenerationSummaryDto,
  LlmRunDto,
} from './generationDto';

const GENERATION_STATUS: Record<ApiGenerationStatus, ExecutionStatus> = {
  queued: 'pending',
  running: 'in_progress',
  completed: 'completed',
  failed: 'failed',
  cancelled: 'cancelled',
};

const STAGE_STATUS: Record<ApiStageStatus, StageStatus> = {
  pending: 'pending',
  running: 'in_progress',
  completed: 'completed',
  failed: 'failed',
  skipped: 'skipped',
  cancelled: 'cancelled',
};

export const mapGenerationStatus = (status: ApiGenerationStatus): ExecutionStatus => GENERATION_STATUS[status];
export const mapStageStatus = (status: ApiStageStatus): StageStatus => STAGE_STATUS[status];

/** «850 ms», «12 s», «2 min 5 s». Solo si existen ambas marcas de tiempo. */
export function formatDuration(startedAt: string | null, completedAt: string | null): string | undefined {
  if (!startedAt || !completedAt) return undefined;
  const ms = Date.parse(completedAt) - Date.parse(startedAt);
  if (!Number.isFinite(ms) || ms < 0) return undefined;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const rest = seconds % 60;
  const restLabel = rest ? ` ${rest} s` : '';
  return `${Math.floor(seconds / 60)} min${restLabel}`;
}

function mapSummary(dto: GenerationSummaryDto): GenerationSummary {
  return {
    userStoriesCount: dto.user_stories_count,
    requirementsCount: dto.requirements_count,
    clustersCount: dto.clusters_count,
    testCasesCount: dto.test_cases_count,
    testCasesFailedUnits: dto.test_cases_failed_units,
  };
}

const mapLlmRun = (dto: LlmRunDto): LlmRun => ({
  provider: dto.provider,
  model: dto.model,
  promptVersion: dto.prompt_version,
  inputTokens: dto.input_tokens ?? undefined,
  outputTokens: dto.output_tokens ?? undefined,
  attempts: dto.attempts,
  latencyMs: dto.latency_ms ?? undefined,
  unitId: dto.unit_id ?? undefined,
});

export function mapStage(dto: GenerationStageDto): ExecutionStage {
  const errorMessage = dto.error_message ?? undefined;
  return {
    id: dto.key,
    // Nombre del catálogo del backend; la UI no define nombres alternativos.
    title: dto.name,
    summary: getStageUi(dto.key)?.summary,
    status: mapStageStatus(dto.status),
    // Advertencias tal cual llegan: el mensaje legible lo escribe el backend.
    warnings:
      dto.warnings.length > 0
        ? dto.warnings.map(({ code, message, details }) => ({
            code,
            message,
            details: details ?? undefined,
          }))
        : undefined,
    runtimeInfo: dto.runtime_info ?? undefined,
    llmRuns: dto.llm_runs.length > 0 ? dto.llm_runs.map(mapLlmRun) : undefined,
    // La decisión de expandir (error, advertencias o conteos) la toma quien muestra la etapa.
    errorMessage,
    errorCode: dto.error_code ?? undefined,
    durationLabel: formatDuration(dto.started_at, dto.completed_at),
    startedAt: dto.started_at ?? undefined,
    completedAt: dto.completed_at ?? undefined,
  };
}

/** Etapas visibles en el orden que indica el backend (`order`), sin asumir cuántas son. */
export const mapStages = (stages: GenerationStageDto[]): ExecutionStage[] =>
  visibleStages([...stages].sort((a, b) => a.order - b.order).map(mapStage));

export function mapGeneration(dto: GenerationDto): Generation {
  return {
    id: dto.id,
    documentId: dto.document_id,
    documentName: dto.document_name,
    createdAt: dto.created_at,
    status: mapGenerationStatus(dto.status),
    semanticGrouping: dto.configuration.semantic_clustering_enabled,
    methodType: dto.configuration.method_type ?? undefined,
    stages: mapStages(dto.stages),
    summary: dto.summary ? mapSummary(dto.summary) : undefined,
    errorMessage: dto.error_message ?? undefined,
    startedAt: dto.started_at ?? undefined,
    completedAt: dto.completed_at ?? undefined,
    cancelledAt: dto.cancelled_at ?? undefined,
  };
}

export const mapRecentExecution = (dto: GenerationDto): RecentExecution => ({
  id: dto.id,
  documentName: dto.document_name,
  createdAt: dto.created_at,
  status: mapGenerationStatus(dto.status),
  cancelledAt: dto.cancelled_at ?? undefined,
});

export const mapRecentExecutions = (list: GenerationListDto): RecentExecution[] =>
  list.items.map(mapRecentExecution);

/** Una generación sigue activa (y se sigue consultando) mientras esté en cola o en ejecución. */
export const isActiveStatus = (status: ExecutionStatus | undefined): boolean =>
  status === 'pending' || status === 'in_progress';

/** Se pidió cancelar y el pipeline aún no cierra («Cancelando…»). Se deriva siempre del backend. */
export const isCancelling = ({
  status,
  cancelledAt,
}: Pick<Generation, 'status' | 'cancelledAt'>): boolean =>
  isActiveStatus(status) && cancelledAt !== undefined;
