/** Consulta en cliente de la lista de generaciones: filtro, relevancia, orden y paginación. */
import { getMatchRank, MATCH_RANK, normalize } from "@/shared/utils/textSearch";
import type { ExecutionStatus, Generation } from "../types";

export type GenerationStatusFilter = "all" | ExecutionStatus;

export interface GenerationListFilters {
    query: string;
    status: GenerationStatusFilter;
}

export const DEFAULT_LIST_FILTERS: GenerationListFilters = { query: "", status: "all" };

export const LIST_PAGE_SIZES = [5, 10, 25, 50] as const;

export const hasActiveListFilters = ({ query, status }: GenerationListFilters) =>
    query.trim() !== "" || status !== "all";

/** Filtra y ordena: con búsqueda manda la relevancia (prefijo → parcial); luego, la más reciente primero. */
export function queryGenerations(
    generations: Generation[],
    filters: GenerationListFilters,
): Generation[] {
    const query = normalize(filters.query);
    return generations
        .filter((generation) => filters.status === "all" || generation.status === filters.status)
        .map((generation) => ({
            generation,
            rank: query ? getMatchRank(generation.documentName, query) : MATCH_RANK.prefix,
            createdAt: new Date(generation.createdAt).getTime(),
        }))
        .filter((entry) => entry.rank !== null)
        .sort((a, b) => Number(a.rank) - Number(b.rank) || b.createdAt - a.createdAt)
        .map((entry) => entry.generation);
}

/** Página solicitada, acotada a la última existente (p. ej. si la lista se acorta al actualizar). */
export function paginateGenerations(generations: Generation[], page: number, pageSize: number) {
    const lastPage = Math.max(0, Math.ceil(generations.length / pageSize) - 1);
    const currentPage = Math.min(page, lastPage);
    const start = currentPage * pageSize;
    return { page: currentPage, rows: generations.slice(start, start + pageSize) };
}
