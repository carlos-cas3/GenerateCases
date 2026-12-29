import { useCallback, useEffect, useRef, useState } from "react";
import { saveBlob } from "@/shared/utils/saveBlob";
import { DOWNLOAD_COOLDOWN_MS } from "../constants";
import { historyService } from "../services/historyService";
import type { ExecutionRecord, ResultArtifact } from "../types";
import { runPool } from "../utils/exportPool";
import { buildResultsZip, resultsZipName } from "../utils/resultsExport";

export type DownloadResult =
    | { ok: true; fileName: string }
    | { ok: false; reason: "busy" }
    | { ok: false; reason: "error"; error: unknown };

/** Generaciones ya leídas del total pedido. */
export interface DownloadProgress {
    done: number;
    total: number;
}

/**
 * Descarga en un ZIP los resultados de 1 o varias generaciones: una petición por generación, con
 * un pool de 4. Si falla cualquiera no se guarda ningún archivo. Tras una descarga correcta aplica
 * una espera (`DOWNLOAD_COOLDOWN_MS`) antes de permitir otra.
 */
export function useDownloadExecutions() {
    const [progress, setProgress] = useState<DownloadProgress | null>(null);
    const [isCoolingDown, setIsCoolingDown] = useState(false);
    // Guarda contra doble clic: el estado de React se actualiza después, la ref es inmediata.
    const busy = useRef(false);
    const current = useRef<AbortController | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    // Al salir de la vista se aborta lo pendiente: ya nadie espera el archivo.
    useEffect(
        () => () => {
            current.current?.abort();
            clearTimeout(timer.current);
        },
        [],
    );

    const download = useCallback(
        async (targets: ExecutionRecord[], artifacts: ResultArtifact[]): Promise<DownloadResult> => {
            if (busy.current || targets.length === 0 || artifacts.length === 0)
                return { ok: false, reason: "busy" };
            busy.current = true;
            const controller = new AbortController();
            const { signal } = controller;
            current.current = controller;
            setProgress({ done: 0, total: targets.length });

            try {
                const items = await runPool(
                    targets,
                    async (record, taskSignal) => ({
                        record,
                        bundle: await historyService.getResultsBundle(record.id, taskSignal),
                    }),
                    { signal, onProgress: (done, total) => setProgress({ done, total }) },
                );
                const now = new Date();
                const zip = await buildResultsZip(items, artifacts, now, signal);
                signal.throwIfAborted();
                const fileName = resultsZipName(targets, now);
                saveBlob(zip, fileName);

                setIsCoolingDown(true);
                timer.current = setTimeout(() => {
                    busy.current = false;
                    setIsCoolingDown(false);
                }, DOWNLOAD_COOLDOWN_MS);

                return { ok: true, fileName };
            } catch (error) {
                busy.current = false; // si falló, se puede reintentar de inmediato
                return { ok: false, reason: "error", error };
            } finally {
                current.current = null;
                setProgress(null);
            }
        },
        [],
    );

    const isDownloading = progress !== null;
    return { download, progress, isDownloading, isBusy: isDownloading || isCoolingDown };
}
