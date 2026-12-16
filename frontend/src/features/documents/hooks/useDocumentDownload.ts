import { useCallback, useEffect, useRef, useState } from "react";
import { isAbortError } from "@/shared/api";
import { saveBlob } from "@/shared/utils/saveBlob";
import { documentsService } from "../services/documentsService";
import type { DocumentRecord } from "../types";
import { buildDocumentsZip, documentsZipName } from "../utils/documentsZip";

export interface DownloadFailure {
    document: DocumentRecord;
    error: unknown;
}

export type DownloadOutcome =
    /** Se guardó el archivo (uno) o el ZIP (varios); `failed` lista los que no llegaron (O-3). */
    | { kind: "saved"; fileName: string; failed: DownloadFailure[] }
    /** No llegó ninguno: no se guarda nada. */
    | { kind: "failed"; failed: DownloadFailure[] }
    /** Los archivos llegaron pero no se pudo armar el ZIP. */
    | { kind: "zip-error" }
    /** Ya había una descarga en curso (doble clic) o se canceló al salir de la vista. */
    | { kind: "busy" }
    | { kind: "aborted" };

/**
 * Descarga el archivo original de 1 documento (directo) o de varios (ZIP armado en el cliente).
 * Bajadas secuenciales con un `AbortController` que se cancela al desmontar; la ref evita el
 * doble envío por doble clic (el estado de React llega un render después). `activeIds` son los
 * documentos de la descarga en curso: solo sus filas muestran el estado (los demás iconos no cambian).
 */
export function useDocumentDownload() {
    const [isDownloading, setIsDownloading] = useState(false);
    const [activeIds, setActiveIds] = useState<readonly string[]>([]);
    const busy = useRef(false);
    const controller = useRef<AbortController | null>(null);

    useEffect(() => () => controller.current?.abort(), []);

    const download = useCallback(async (targets: DocumentRecord[]): Promise<DownloadOutcome> => {
        if (busy.current || targets.length === 0) return { kind: "busy" };
        busy.current = true;
        setIsDownloading(true);
        setActiveIds(targets.map((document) => document.id));
        const ctrl = new AbortController();
        controller.current = ctrl;

        try {
            const files: { document: DocumentRecord; blob: Blob }[] = [];
            const failed: DownloadFailure[] = [];
            for (const document of targets) {
                try {
                    const blob = await documentsService.downloadDocument(document.id, ctrl.signal);
                    files.push({ document, blob });
                } catch (error) {
                    if (isAbortError(error)) return { kind: "aborted" };
                    failed.push({ document, error });
                }
            }

            if (files.length === 0) return { kind: "failed", failed };

            if (targets.length === 1) {
                const [{ document, blob }] = files;
                saveBlob(blob, document.filename);
                return { kind: "saved", fileName: document.filename, failed };
            }

            let zip: Blob;
            try {
                zip = await buildDocumentsZip(files);
            } catch {
                return { kind: "zip-error" };
            }
            const fileName = documentsZipName(files.length, new Date());
            saveBlob(zip, fileName);
            return { kind: "saved", fileName, failed };
        } finally {
            busy.current = false;
            if (controller.current === ctrl) controller.current = null;
            setIsDownloading(false);
            setActiveIds([]);
        }
    }, []);

    return { download, isDownloading, activeIds };
}
