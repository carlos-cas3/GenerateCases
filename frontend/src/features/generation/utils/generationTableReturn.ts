/** Vuelta de un solo uso al Historial: qué vista restaurar y qué fila resaltar (`sessionStorage`). */
import { asTableView, isRecord, pageOfRow } from "./generationTableContext";
import type { GenerationTableContext, GenerationTableView } from "./generationTableContext";

export const TABLE_RETURN_KEY = "testgen:generations:return";

export interface GenerationTableReturn extends GenerationTableView {
    /** Fila que se estaba viendo en el pipeline: al volver, la vista se centra en ella. */
    focusRowId: string;
}

/** Guarda o actualiza la vuelta; sin `sessionStorage` (bloqueado, sin cuota) no se restaura nada. */
export function saveTableReturn(context: GenerationTableContext, currentId: string): void {
    const { rows, filters, pageSize, page } = context;
    const value: GenerationTableReturn = {
        filters,
        pageSize,
        page: pageOfRow(rows, currentId, pageSize, page),
        focusRowId: currentId,
    };
    try {
        sessionStorage.setItem(TABLE_RETURN_KEY, JSON.stringify(value));
    } catch {
        // La vuelta es una ayuda: sin almacenamiento, el Historial abre por defecto.
    }
}

/** Lee y valida la vuelta SIN borrarla (`undefined` si no hay o está corrupta). */
export function peekTableReturn(): GenerationTableReturn | undefined {
    try {
        const value: unknown = JSON.parse(sessionStorage.getItem(TABLE_RETURN_KEY) ?? "null");
        const view = asTableView(value);
        if (!view || !isRecord(value) || typeof value.focusRowId !== "string") return undefined;
        return { ...view, focusRowId: value.focusRowId };
    } catch {
        return undefined;
    }
}

/** La borra (idempotente). */
export function clearTableReturn(): void {
    try {
        sessionStorage.removeItem(TABLE_RETURN_KEY);
    } catch {
        // Sin almacenamiento tampoco hay nada que borrar.
    }
}
