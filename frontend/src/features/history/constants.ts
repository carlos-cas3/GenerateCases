import { STATUS_LABEL } from '@/shared/components/statusConfig';
import type { HistoryFilters, SortDirection, SortKey, SortState } from './types';

/** Alias de las etiquetas compartidas: lo consumen la comparación y la descarga. */
export const HISTORY_STATUS_LABEL = STATUS_LABEL;

/** Título de la ficha de resultados (`/results/:id`): se renombra solo aquí. */
export const TRACEABILITY_LABEL = 'Resultado de la ejecución';

export const PAGE_SIZE_OPTIONS = [5, 10] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

/** Cantidad exacta de ejecuciones que se comparan. Con más seleccionadas, solo se puede eliminar. */
export const COMPARE_SELECTION_SIZE = 2;

export const DEFAULT_FILTERS: HistoryFilters = { query: '', status: 'all', clustering: 'all' };
export const DEFAULT_SORT: SortState = { key: 'completedAt', direction: 'desc' };

/** Primer sentido al ordenar una columna: nombre A→Z; fecha y conteos de mayor a menor. */
export const DEFAULT_DIRECTION: Record<SortKey, SortDirection> = {
  documentName: 'asc',
  completedAt: 'desc',
  huCount: 'desc',
  rfCount: 'desc',
  cpCount: 'desc',
};

/** Espera tras una descarga antes de permitir otra (evita solicitudes repetidas por clics seguidos). */
export const DOWNLOAD_COOLDOWN_MS = 3000;