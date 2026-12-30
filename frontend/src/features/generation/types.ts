import type { ExecutionStatus, StageStatus } from '@/shared/types';

export type { ExecutionStatus, StageStatus };

/** Aviso no bloqueante de una etapa, tal como lo consume la UI. */
export interface ExecutionStageWarning {
  /** Código estable (p. ej. `STORIES_WITH_WARNINGS`); para depuración, no se muestra. */
  code: string;
  /** Mensaje legible en español que entrega el backend. */
  message: string;
  /** Datos estructurados de la advertencia (p. ej. códigos de regla por HU); tal cual llegan. */
  details?: Record<string, unknown>;
}

/** Una llamada al modelo de lenguaje (`llm_runs`). Solo la informan P2 y P6. */
export interface LlmRun {
  provider: string;
  model: string;
  promptVersion: string;
  inputTokens?: number;
  outputTokens?: number;
  attempts: number;
  latencyMs?: number;
  /** Unidad de trabajo a la que corresponde la llamada (lote de P2, unidad de contexto de P6). */
  unitId?: string;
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
  /** Llamadas al modelo de la etapa (solo P2 y P6); ausente si la etapa no usó el LLM. */
  llmRuns?: LlmRun[];
  /** Ej.: "12 s". */
  durationLabel?: string;
  /** Mensaje de error de la etapa, si la API lo informa. */
  errorMessage?: string;
  /** Código estable del fallo (p. ej. `CLUSTERING_FAILED`), si la API lo informa. */
  errorCode?: string;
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
  /** Cuándo se pidió cancelar. Con estado activo, la cancelación sigue en curso. */
  cancelledAt?: string;
}

/** Conteos de la generación (presentes al completar; parciales si se canceló). */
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
  /** Método de generación aplicado por el servidor (`configuration.method_type`). */
  methodType?: string;
  stages: ExecutionStage[];
  summary?: GenerationSummary;
  /** Motivo del fallo de la generación (p. ej. ejecución interrumpida por reinicio). */
  errorMessage?: string;
  startedAt?: string;
  completedAt?: string;
  /** Cuándo se pidió cancelar. Con estado activo, la cancelación sigue en curso. */
  cancelledAt?: string;
}

/** Página de `GET /generations`: las generaciones pedidas y el total del servidor. */
export interface GenerationListPage {
  items: Generation[];
  total: number;
}
