/**
 * Acceso a datos de las ejecuciones (generaciones del backend).
 * Listar y eliminar usan la API real; la DESCARGA sigue simulada porque el backend
 * aún no expone un endpoint de exportación (pendiente declarado, no silencioso).
 */
import { generationService } from "@/features/generation";
import { isApiError } from "@/shared/api";
import { delay } from "@/shared/utils/delay";
import { buildMockDownload } from "../mocks/downloadMocks";
import { toExecutionRecord } from "../utils/executionDetail";
import type { DownloadedFile, ExecutionListPage } from "../types";

/** El backend pagina con `limit` ≤ 100; el historial filtra y ordena en cliente sobre esa página. */
const LIST_LIMIT = 100;
const DOWNLOAD_LATENCY_MS = 600;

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

    /**
     * Descarga de 1 o varias ejecuciones. SIMULADA: el backend no tiene endpoint de
     * exportación todavía; arma el archivo con los datos visibles del historial.
     */
    async downloadExecutions(ids: string[]): Promise<DownloadedFile> {
        await delay(DOWNLOAD_LATENCY_MS);
        const records = (await this.listExecutions()).records.filter((record) =>
            ids.includes(record.id),
        );
        if (records.length === 0)
            throw new Error("No se encontraron generaciones para descargar.");
        return buildMockDownload(records);
    },
};
