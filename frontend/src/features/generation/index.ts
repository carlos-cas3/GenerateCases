/** API pública de la feature «generation». */
export { GenerationPage } from './pages/GenerationPage';
export type { GenerationPageProps } from './pages/GenerationPage';
export { ExecutionPage } from './pages/ExecutionPage';
export type { ExecutionPageProps } from './pages/ExecutionPage';
export { ExecutionPipeline } from './components/ExecutionPipeline';
export type { ExecutionPipelineProps } from './components/ExecutionPipeline';
export { useExecutionProgress } from './hooks/useExecutionProgress';
export { generationService } from './services/generationService';
export type { Generation } from './types';