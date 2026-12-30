/** Foto de la tabla del Historial con la que se abre un pipeline: vecinos, página y validación. */
import { STATUS_FILTER_OPTIONS } from "@/shared/components/statusConfig";
import type { Generation } from "../types";
import { LIST_PAGE_SIZES } from "./generationListQuery";
import type { GenerationListFilters } from "./generationListQuery";

/** Cuánto dura el resalte de la fila al volver al Historial. */
export const HIGHLIGHT_MS = 2000;

/** Fila de la tabla en la foto (sin etapas ni más campos: viaja en `history.state`). */
export interface GenerationTableRow {
    id: string;
    documentName: string;
    /** ISO 8601. */
    createdAt: string;
}

/** Búsqueda, Estado y paginación de la tabla. */
export interface GenerationTableView {
    filters: GenerationListFilters;
    pageSize: number;
    /** Página (0-based) de la fila abierta; respaldo si el id ya no está al volver. */
    page: number;
}

/** Foto de la tabla del Historial en el momento de abrir un pipeline. */
export interface GenerationTableContext extends GenerationTableView {
    /** Filas del resultado filtrado y ordenado de la tabla, todas las páginas (máx. 100). */
    rows: GenerationTableRow[];
}

/** Página (0-based) del id en las filas; si no está, `fallback`. */
export function pageOfRow(
    rows: readonly { id: string }[],
    id: string,
    pageSize: number,
    fallback: number,
): number {
    const index = rows.findIndex((row) => row.id === id);
    return index < 0 ? fallback : Math.floor(index / pageSize);
}

/** Arma la foto con las filas que la tabla está mostrando (`results`, en su orden) al abrir `id`. */
export function createTableContext(
    results: readonly Generation[],
    id: string,
    { filters, pageSize, page }: GenerationTableView,
): GenerationTableContext {
    return {
        rows: results.map(({ id: rowId, documentName, createdAt }) => ({
            id: rowId,
            documentName,
            createdAt: createdAt instanceof Date ? createdAt.toISOString() : createdAt,
        })),
        filters,
        pageSize,
        page: pageOfRow(results, id, pageSize, page),
    };
}

/** Vecinos de una fila en la foto, en el orden de la tabla (fila de arriba / de abajo). */
export function tableNeighbors(
    rows: readonly GenerationTableRow[],
    id: string,
): { previous?: GenerationTableRow; next?: GenerationTableRow } {
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) return {};
    return { previous: rows[index - 1], next: rows[index + 1] };
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

/** Valida búsqueda, Estado y paginación; `undefined` si no son los que admite la tabla. */
export function asTableView(value: unknown): GenerationTableView | undefined {
    if (!isRecord(value) || !isRecord(value.filters)) return undefined;
    const { query, status } = value.filters;
    const statusOption = STATUS_FILTER_OPTIONS.find((option) => option.value === status);
    const pageSize = LIST_PAGE_SIZES.find((size) => size === value.pageSize);
    const { page } = value;
    if (typeof query !== "string" || !statusOption || !pageSize) return undefined;
    if (typeof page !== "number" || !Number.isInteger(page) || page < 0) return undefined;
    return { filters: { query, status: statusOption.value }, pageSize, page };
}

const isTableRow = (value: unknown): value is GenerationTableRow =>
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.documentName === "string" &&
    typeof value.createdAt === "string";

/** Valida la foto que llega en `location.state`; `undefined` si falta o tiene otra forma. */
export function asGenerationTableContext(value: unknown): GenerationTableContext | undefined {
    const view = asTableView(value);
    if (!view || !isRecord(value)) return undefined;
    const { rows } = value;
    return Array.isArray(rows) && rows.every(isTableRow) ? { ...view, rows } : undefined;
}
