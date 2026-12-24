/**
 * Duración en ms entre dos marcas ISO, para ordenar. Mismo criterio de validez que `formatDuration`
 * (el texto de la celda): ambas marcas, fechas válidas y fin no anterior al inicio; si no, `null`.
 */
export function durationMs(startedAt: string | null, completedAt: string | null): number | null {
    if (!startedAt || !completedAt) return null;
    const ms = Date.parse(completedAt) - Date.parse(startedAt);
    return Number.isFinite(ms) && ms >= 0 ? ms : null;
}
