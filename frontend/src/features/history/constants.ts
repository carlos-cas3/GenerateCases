import type { HistoryFilters, SortDirection, SortKey, SortState } from './types';

/** Alias de las etiquetas compartidas (forma parte de la API pública de la feature). */
export { STATUS_LABEL as HISTORY_STATUS_LABEL } from '@/shared/components/statusConfig';

/** Título de la ficha de resultados (`/results/:id`): se renombra solo aquí. */
export const TRACEABILITY_LABEL = 'Trazabilidad de los resultados';

export const PAGE_SIZE_OPTIONS = [5, 10] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

export const DEFAULT_FILTERS: HistoryFilters = { query: '', status: 'all', clustering: 'all' };
export const DEFAULT_SORT: SortState = { key: 'completedAt', direction: 'desc' };

/** Primer sentido al ordenar una columna: nombre A→Z; fecha, duración y conteos de mayor a menor. */
export const DEFAULT_DIRECTION: Record<SortKey, SortDirection> = {
  documentName: 'asc',
  completedAt: 'desc',
  duration: 'desc',
  huCount: 'desc',
  rfCount: 'desc',
  cpCount: 'desc',
};

/** Espera tras una descarga antes de permitir otra (evita solicitudes repetidas por clics seguidos). */
export const DOWNLOAD_COOLDOWN_MS = 3000;