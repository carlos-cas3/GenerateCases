/** Acceso a datos de las ejecuciones (generaciones del backend), siempre con la API real. */
import { generationService } from "@/features/generation";
import { isApiError, request } from "@/shared/api";
import { toExecutionRecord } from "../utils/executionDetail";
import type { ExecutionListPage, ResultsBundle } from "../types";

/** El backend pagina con `limit` ≤ 100; el historial filtra y ordena en cliente sobre esa página. */
const LIST_LIMIT = 100;

export interface DeleteExecutionsResult {
    deletedIds: string[];
    failures: { id: string; error: unknown }[];
}

export const historyService = {
    /** `GET /generations` (la página más reciente): alimenta la tabla de Resultados. */
    async listExecutions(signal?: AbortSignal): Promise<ExecutionListPage> {
        const { items, total } = await generationService.listGenerations(
            LIST_LIMIT,
            signal,
        );
        return { records: items.map(toExecutionRecord), total };
    },

    /**
     * Elimina cada ejecución con `DELETE /generations/{id}` (solo estados finales). No lanza si una
     * falla: devuelve las borradas y las fallidas. Un 404 cuenta como borrada: ya no existe.
     */
    async deleteExecutions(ids: string[]): Promise<DeleteExecutionsResult> {
        const results = await Promise.allSettled(
            ids.map((id) => generationService.deleteGeneration(id)),
        );
        const outcome: DeleteExecutionsResult = { deletedIds: [], failures: [] };
        results.forEach((result, index) => {
            const id = ids[index];
            if (
                result.status === "fulfilled" ||
                (isApiError(result.reason) && result.reason.status === 404)
            )
                outcome.deletedIds.push(id);
            else outcome.failures.push({ id, error: result.reason });
        });
        return outcome;
    },

    /** `GET /generations/{id}/results-bundle`: HU, RF, CP completos y clústeres en una petición. */
    getResultsBundle(id: string, signal?: AbortSignal): Promise<ResultsBundle> {
        return request<ResultsBundle>(
            `/generations/${encodeURIComponent(id)}/results-bundle`,
            { signal },
        );
    },
};
