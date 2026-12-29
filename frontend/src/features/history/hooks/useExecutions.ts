import { useCallback } from "react";
import { useAsyncData } from "@/shared/hooks/useAsyncData";
import { historyService } from "../services/historyService";
import type { ExecutionListPage, ExecutionRecord } from "../types";

const NO_RECORDS: ExecutionListPage = { records: [], total: 0 };

export interface RemoveFailure {
    record: ExecutionRecord;
    error: unknown;
}

export interface RemoveOutcome {
    deletedIds: string[];
    failures: RemoveFailure[];
}

/**
 * Fuente única de las ejecuciones para la UI de Resultados.
 * Recuerda la última lista: al volver a una pantalla se ve al instante y se revalida en segundo plano.
 */
export function useExecutions() {
    const { data, isLoading, isFetching, error, reload, mutate } = useAsyncData(
        () => historyService.listExecutions(),
        [],
        {
            errorMessage:
                "No se pudieron cargar los resultados. Inténtalo nuevamente.",
            initialData: NO_RECORDS,
            keepPreviousData: true,
            cacheKey: "executions",
        },
    );

    /** Elimina en el servicio y quita de la lista local solo las borradas; informa las fallidas. */
    const remove = useCallback(
        async (targets: ExecutionRecord[]): Promise<RemoveOutcome> => {
            const { deletedIds, failures } = await historyService.deleteExecutions(
                targets.map((t) => t.id),
            );
            if (deletedIds.length > 0)
                mutate((previous) => ({
                    records: previous.records.filter((r) => !deletedIds.includes(r.id)),
                    total: Math.max(0, previous.total - deletedIds.length),
                }));
            const errors = new Map(failures.map(({ id, error }) => [id, error]));
            return {
                deletedIds,
                failures: targets
                    .filter((record) => errors.has(record.id))
                    .map((record) => ({ record, error: errors.get(record.id) })),
            };
        },
        [mutate],
    );

    return { records: data.records, total: data.total, isLoading, isFetching, error, reload, remove };
}
