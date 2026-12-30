import { isActiveStatus } from "@/features/generation";
import { getMatchRank, MATCH_RANK, normalize } from "@/shared/utils/textSearch";
import type { ExecutionRecord, HistoryFilters, SortState } from "../types";
import { durationMs } from "./duration";

export { getMatchRank, MATCH_RANK };
export type { MatchRank } from "@/shared/utils/textSearch";

export function hasActiveFilters(filters: HistoryFilters) {
    return (
        filters.query.trim() !== "" ||
        filters.status !== "all" ||
        filters.clustering !== "all"
    );
}

export function filterRecords(
    records: ExecutionRecord[],
    filters: HistoryFilters,
): ExecutionRecord[] {
    const query = normalize(filters.query);
    return records.filter((record) => {
        if (query && getMatchRank(record.documentName, query) === null)
            return false;
        if (filters.status !== "all" && record.status !== filters.status)
            return false;
        if (
            filters.clustering !== "all" &&
            record.clustering !== (filters.clustering === "yes")
        )
            return false;
        return true;
    });
}

/** Compara números dejando los valores `null` siempre al final, sin importar el sentido. */
function compareNullable(a: number | null, b: number | null, factor: number) {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return factor * (a - b);
}

const toTime = (iso: string | null) =>
    iso === null ? null : new Date(iso).getTime();

/**
 * Con búsqueda activa, la relevancia es el criterio principal; el orden elegido en la tabla
 * ordena dentro de cada nivel. Sin búsqueda, solo aplica el orden elegido. Las generaciones en
 * curso van siempre delante, con ese mismo orden entre ellas.
 */

export function sortRecords(
    records: ExecutionRecord[],
    sort: SortState,
    query = "",
): ExecutionRecord[] {
    const factor = sort.direction === "asc" ? 1 : -1;
    const normalizedQuery = normalize(query);

    // Se calcula una vez por registro (no en cada paso del sort)
    const ranks = normalizedQuery
        ? new Map(
            records.map((r) => [
                r.id,
                getMatchRank(r.documentName, normalizedQuery) ??
                    MATCH_RANK.partial,
            ]),
        )
        : null;
    const sorted = [...records].sort((a, b) => {
        const byRelevance = ranks
            ? (ranks.get(a.id) ?? MATCH_RANK.partial) -
            (ranks.get(b.id) ?? MATCH_RANK.partial)
            : 0;
        if (byRelevance) return byRelevance;

        let result: number;

        switch (sort.key) {
            case "documentName": {
                result =
                    factor *
                    a.documentName.localeCompare(b.documentName, "es", {
                        numeric: true,
                        sensitivity: "base",
                    });
                break;
            }

            case "completedAt": {
                result = compareNullable(
                    toTime(a.completedAt),
                    toTime(b.completedAt),
                    factor,
                );
                break;
            }

            case "duration": {
                result = compareNullable(
                    durationMs(a.startedAt, a.completedAt),
                    durationMs(b.startedAt, b.completedAt),
                    factor,
                );
                break;
            }

            default: {
                result = compareNullable(a[sort.key], b[sort.key], factor);
                break;
            }
        }

        // Desempate estable: la subida más reciente primero y luego por id.
        return (
            result ||
            new Date(b.uploadedAt).getTime() -
                new Date(a.uploadedAt).getTime() ||
            a.id.localeCompare(b.id)
        );
    });
    return [
        ...sorted.filter((r) => isActiveStatus(r.status)),
        ...sorted.filter((r) => !isActiveStatus(r.status)),
    ];
}

export function paginate<T>(items: T[], page: number, pageSize: number): T[] {
    return items.slice(page * pageSize, page * pageSize + pageSize);
}
