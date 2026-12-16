import type { DocumentRecord } from "../types";

/**
 * A qué documentos afecta una acción de fila (descargar, eliminar), como en Resultados e Historial:
 * - si la fila forma parte de la selección → toda la selección;
 * - si no → solo esa fila.
 */
export function getActionTargets(row: DocumentRecord, selected: DocumentRecord[]): DocumentRecord[] {
    return selected.some((item) => item.id === row.id) ? selected : [row];
}

/** La vista previa es de a un documento: con 2 o más seleccionados se bloquea. */
export const isMultiSelection = (selected: DocumentRecord[]) => selected.length >= 2;
