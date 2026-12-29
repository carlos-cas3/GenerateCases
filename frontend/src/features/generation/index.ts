/** API pública de la feature «generation». */
export { GenerationPage } from './pages/GenerationPage';
export type { GenerationPageProps } from './pages/GenerationPage';
export { ExecutionPage } from './pages/ExecutionPage';
export type { ExecutionPageProps } from './pages/ExecutionPage';
export { useExecutionProgress } from './hooks/useExecutionProgress';
export { generationService } from './services/generationService';
export type { ExecutionStage, Generation, GenerationSummary } from './types';

// Lectura de los resultados por etapa (funciones puras), para presentarlos fuera del pipeline.
export { formatDuration } from './services/generationMappers';
export {
  emptyStageText,
  formatNumber,
  formatPrimitive,
  isRecord,
  stageModel,
  stageResults,
  toFields,
} from './utils/stageDetail';
export { documentSlug } from './utils/generationExport';
export type { DetailField, FieldGroup, ResultSection } from './utils/stageDetail';
