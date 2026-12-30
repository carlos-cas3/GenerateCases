import type { ExecutionStatus, StageStatus } from '../types';

/** Clave de color del tema usada por cada estado. */
export type StatusTone = 'success' | 'primary' | 'error' | 'neutral';

interface StatusConfig {
  label: string;
  tone: StatusTone;
}

/** Fuente única de las etiquetas de estado de toda la interfaz. */
export const STATUS_CONFIG: Record<ExecutionStatus, StatusConfig> = {
  pending: { label: 'En espera', tone: 'neutral' },
  in_progress: { label: 'En ejecución', tone: 'primary' },
  completed: { label: 'Completada', tone: 'success' },
  failed: { label: 'Fallida', tone: 'error' },
  cancelled: { label: 'Cancelada', tone: 'neutral' },
};

/** Estados de etapa: los de ejecución más `skipped` (no se ejecutó; no es éxito ni error). */
export const STAGE_STATUS_CONFIG: Record<StageStatus, StatusConfig> = {
  ...STATUS_CONFIG,
  skipped: { label: 'Omitida', tone: 'neutral' },
};

/** Solo el texto (singular), para quien no pinta el chip. */
export const STATUS_LABEL: Record<ExecutionStatus, string> = {
  pending: STATUS_CONFIG.pending.label,
  in_progress: STATUS_CONFIG.in_progress.label,
  completed: STATUS_CONFIG.completed.label,
  failed: STATUS_CONFIG.failed.label,
  cancelled: STATUS_CONFIG.cancelled.label,
};

/**
 * Opciones del filtro «Estado» de cualquier lista de ejecuciones (en plural). Sin «En espera»: no hay
 * cola, así que una generación solo pasa por ese estado unos milisegundos al crearse.
 */
export const STATUS_FILTER_OPTIONS: { value: ExecutionStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'in_progress', label: 'En ejecución' },
  { value: 'completed', label: 'Completadas' },
  { value: 'failed', label: 'Fallidas' },
  { value: 'cancelled', label: 'Canceladas' },
];

/** Color de texto/icono del tema para un tono. */
export const toneColor = (tone: StatusTone) => (tone === 'neutral' ? 'text.secondary' : `${tone}.main`);
