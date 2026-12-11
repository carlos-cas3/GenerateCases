/**
 * Acceso a datos de las ejecuciones (generaciones del backend).
 * Listar y eliminar usan la API real; la DESCARGA sigue simulada porque el backend
 * aún no expone un endpoint de exportación (pendiente declarado, no silencioso).
 */
import { generationService } from "@/features/generation";
import { delay } from "@/shared/utils/delay";
import { buildMockDownload } from "../mocks/downloadMocks";
import { toExecutionRecord } from "../utils/executionDetail";
import type { DownloadedFile, ExecutionRecord } from "../types";

/** El backend pagina con `limit` ≤ 100; el historial filtra y ordena en cliente sobre esa página. */
const LIST_LIMIT = 100;
const DOWNLOAD_LATENCY_MS = 600;

export const historyService = {
    /** `GET /generations` (la página más reciente): alimenta el historial y la comparación. */
    async listExecutions(signal?: AbortSignal): Promise<ExecutionRecord[]> {
        const generations = await generationService.listGenerations(
            LIST_LIMIT,
            signal,
        );
        return generations.map(toExecutionRecord);
    },

    /** Elimina cada ejecución con `DELETE /generations/{id}` (solo estados finales). */
    async deleteExecutions(ids: string[]): Promise<void> {
        await Promise.all(
            ids.map((id) => generationService.deleteGeneration(id)),
        );
    },

    /**
     * Descarga de 1 o varias ejecuciones. SIMULADA: el backend no tiene endpoint de
     * exportación todavía; arma el archivo con los datos visibles del historial.
     */
    async downloadExecutions(ids: string[]): Promise<DownloadedFile> {
        await delay(DOWNLOAD_LATENCY_MS);
        const records = (await this.listExecutions()).filter((record) =>
            ids.includes(record.id),
        );
        if (records.length === 0)
            throw new Error("No se encontraron ejecuciones para descargar.");
        return buildMockDownload(records);
    },
};
