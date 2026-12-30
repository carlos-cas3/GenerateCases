/** API pública de la feature «generation». */
export { GenerationPage } from './pages/GenerationPage';
export type { GenerationPageProps } from './pages/GenerationPage';
export { ExecutionPage } from './pages/ExecutionPage';
export type { ExecutionPageProps } from './pages/ExecutionPage';
export { ConfirmCancelGenerationDialog } from './components/ConfirmCancelGenerationDialog';
export type { CancelOutcome } from './components/ConfirmCancelGenerationDialog';
export { useExecutionProgress } from './hooks/useExecutionProgress';
export { generationService } from './services/generationService';
export type { ExecutionStage, Generation, GenerationSummary } from './types';

// Lectura de los resultados por etapa (funciones puras), para presentarlos fuera del pipeline.
export { formatDuration, isActiveStatus } from './services/generationMappers';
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

// Foto de la tabla del Historial: navegación entre sus filas y vuelta a la misma vista.
export { asGenerationTableContext, tableNeighbors } from './utils/generationTableContext';
export type { GenerationTableContext, GenerationTableRow } from './utils/generationTableContext';
export { clearTableReturn, saveTableReturn } from './utils/generationTableReturn';
export type { DetailField, FieldGroup, ResultSection } from './utils/stageDetail';
