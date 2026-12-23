/** Agrega o quita un id; devuelve un array nuevo (no muta). */
export function toggleId(ids: readonly string[], id: string): string[] {
    return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

/** Marca o desmarca varios ids a la vez; devuelve un array nuevo, sin duplicados. */
export function toggleMany(
    ids: readonly string[],
    targetIds: readonly string[],
    select: boolean,
): string[] {
    return select
        ? [...new Set([...ids, ...targetIds])]
        : ids.filter((id) => !targetIds.includes(id));
}

/**
 * A qué registros afecta una acción de fila (descargar, eliminar…):
 * - si la fila forma parte de la selección → toda la selección (la misma referencia);
 * - si no → solo esa fila.
 */
export function getActionTargets<T extends { id: string }>(row: T, selected: T[]): T[] {
    return selected.some((item) => item.id === row.id) ? selected : [row];
}

/**
 * Las acciones que solo admiten un registro (vista previa, ver resultados, ver pipeline) se
 * bloquean con 2 o más seleccionados.
 */
export function isMultiSelection(selected: readonly unknown[]): boolean {
    return selected.length >= 2;
}
