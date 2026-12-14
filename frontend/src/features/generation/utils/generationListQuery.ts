/** Consulta en cliente de la lista de generaciones: filtro, relevancia, orden, paginación y textos por fila. */
import { getMatchRank, MATCH_RANK, normalize } from "@/shared/utils/textSearch";
import type { ExecutionStatus, Generation } from "../types";

export type GenerationStatusFilter = "all" | ExecutionStatus;

export interface GenerationListFilters {
    query: string;
    status: GenerationStatusFilter;
}

export const DEFAULT_LIST_FILTERS: GenerationListFilters = { query: "", status: "all" };

export const LIST_PAGE_SIZES = [10, 25, 50] as const;

/** Estado global de una generación, en singular (chip de la fila). */
export const GENERATION_STATUS_LABEL: Record<ExecutionStatus, string> = {
    pending: "En espera",
    in_progress: "En ejecución",
    completed: "Completada",
    failed: "Fallida",
};

export const STATUS_FILTER_OPTIONS: { value: GenerationStatusFilter; label: string }[] = [
    { value: "all", label: "Todas" },
    { value: "pending", label: "En espera" },
    { value: "in_progress", label: "En ejecución" },
    { value: "completed", label: "Completadas" },
    { value: "failed", label: "Fallidas" },
];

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

/** Texto de «Etapa actual»: la que corre, la que falló, o el estado cuando no hay ninguna. */
export function currentStageLabel({ status, stages }: Generation): string {
    if (status === "pending") return "En cola";
    if (status === "completed") return "—";
    const stage = stages.find((item) => item.status === status);
    if (stage) return `${stage.id.toUpperCase()} · ${stage.title}`;
    return status === "in_progress" ? "Iniciando…" : "—";
}
