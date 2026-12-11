import type { ExecutionStatus, StageStatus } from '@/shared/types';

export type { ExecutionStatus, StageStatus };

/** Aviso no bloqueante de una etapa, tal como lo consume la UI. */
export interface ExecutionStageWarning {
  /** Código estable (p. ej. `STORIES_WITH_WARNINGS`); para depuración, no se muestra. */
  code: string;
  /** Mensaje legible en español que entrega el backend. */
  message: string;
}

export interface ExecutionStage {
  /** Identificador estable de la etapa (en la API: `key`, p. ej. `p1`). */
  id: string;
  title: string;
  /** Texto corto visible bajo el título. */
  summary?: string;
  status: StageStatus;
  /** Advertencias no bloqueantes informadas por la etapa. */
  warnings?: ExecutionStageWarning[];
  /** Métricas crudas de la ejecución (`runtime_info`); el texto visible lo deriva `stageRuntimeInfo`. */
  runtimeInfo?: Record<string, unknown>;
  /** Ej.: "12 s". */
  durationLabel?: string;
  /** Mensaje de error de la etapa, si la API lo informa. */
  errorMessage?: string;
  /** ISO 8601 (UTC). */
  startedAt?: string;
  completedAt?: string;
}

export interface RecentExecution {
  id: string;
  documentName: string;
  /** ISO string o Date. */
  createdAt: string | Date;
  status: ExecutionStatus;
}

/** Conteos finales de la generación (solo presentes al completar; aún sin lugar en la UI). */
export interface GenerationSummary {
  userStoriesCount: number;
  requirementsCount: number;
  clustersCount: number;
  testCasesCount: number;
  testCasesFailedUnits: number;
}

/** Generación tal como la usa la UI (adaptada desde el DTO del backend). */
export interface Generation extends RecentExecution {
  documentId: string;
  semanticGrouping: boolean;
  stages: ExecutionStage[];
  summary?: GenerationSummary;
  /** Motivo del fallo de la generación (p. ej. ejecución interrumpida por reinicio). */
  errorMessage?: string;
  startedAt?: string;
  completedAt?: string;
}
