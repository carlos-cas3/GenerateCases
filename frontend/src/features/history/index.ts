/**
 * API pública de la feature «history» (dueña del dominio «ejecuciones»).
 * Las demás features y la capa app importan SOLO desde aquí, nunca rutas internas.
 */
export { HistoryPage } from "./pages/HistoryPage";
export type { HistoryPageProps } from "./pages/HistoryPage";
export { TraceabilityPage } from "./pages/TraceabilityPage";
export type { TraceabilityPageProps } from "./pages/TraceabilityPage";

export { useExecutions } from "./hooks/useExecutions";
export { HISTORY_STATUS_LABEL } from "./constants";
export type { ExecutionRecord } from "./types";

export { splitFileName } from "./utils/fileName";
