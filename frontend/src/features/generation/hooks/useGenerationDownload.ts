import { useCallback, useEffect, useRef, useState } from "react";
import { saveBlob } from "@/shared/utils/saveBlob";
import { generationService } from "../services/generationService";
import type { Generation } from "../types";
import { buildGenerationsZip, zipFileName } from "../utils/generationExport";

export type GenerationDownloadResult =
    | { ok: true; fileName: string }
    | { ok: false; reason: "busy" | "error" };

/**
 * Descarga 1 o varias generaciones en un ZIP. Vuelve a pedir el detalle de cada una (la fila de la
 * lista puede ser antigua) y, si falla cualquiera, no guarda ningún archivo.
 */
export function useGenerationDownload() {
    const [isDownloading, setIsDownloading] = useState(false);
    // Petición en curso: guarda contra doble clic y permite abortar al salir de la vista.
    const current = useRef<AbortController | null>(null);

    useEffect(() => () => current.current?.abort(), []);

    const download = useCallback(
        async (targets: Generation[], sectionIds: string[]): Promise<GenerationDownloadResult> => {
            if (current.current || targets.length === 0 || sectionIds.length === 0)
                return { ok: false, reason: "busy" };
            const controller = new AbortController();
            current.current = controller;
            setIsDownloading(true);

            try {
                const generations = await Promise.all(
                    targets.map(({ id }) => generationService.getGeneration(id, controller.signal)),
                );
                const zip = await buildGenerationsZip(generations, sectionIds);
                // Se salió de la vista mientras se armaba el ZIP: ya nadie espera el archivo.
                if (controller.signal.aborted) return { ok: false, reason: "error" };
                const fileName = zipFileName(generations, new Date());
                saveBlob(zip, fileName);
                return { ok: true, fileName };
            } catch {
                controller.abort(); // las demás consultas ya no sirven
                return { ok: false, reason: "error" };
            } finally {
                current.current = null;
                setIsDownloading(false);
            }
        },
        [],
    );

    return { download, isDownloading };
}
