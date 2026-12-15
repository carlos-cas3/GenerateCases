import { useAsyncData } from "@/shared/hooks/useAsyncData";
import { isActiveStatus } from "../services/generationMappers";
import { generationService } from "../services/generationService";
import type { RecentExecution } from "../types";
import { POLL_INTERVAL_MS } from "./useExecutionProgress";

const NO_EXECUTIONS: RecentExecution[] = [];

/** Se refresca solo mientras alguna de las recientes siga en cola o en ejecución (cero polling en reposo). */
const pollWhileAnyActive = (executions: RecentExecution[] | undefined) =>
    executions?.some((execution) => isActiveStatus(execution.status))
        ? POLL_INTERVAL_MS
        : undefined;

/** Últimas generaciones; con polling ligero mientras haya una activa. */
export function useRecentExecutions(limit: number) {
    const { data, isLoading, error, reload } = useAsyncData(
        (signal) => generationService.listRecentExecutions(limit, signal),
        [limit],
        {
            errorMessage: "No se pudieron cargar las generaciones recientes.",
            initialData: NO_EXECUTIONS,
            keepPreviousData: true,
            refreshInterval: pollWhileAnyActive,
        },
    );

    return { executions: data, isLoading, error, reload };
}
