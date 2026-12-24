import { useCallback, useEffect, useState } from "react";
import type { DocumentFileType } from "../types";
import { DocxPreviewError, extractDocxText, readTextPreview } from "../utils/documentPreview";
import type { PreviewContent, PreviewState } from "../utils/previewTypes";

const LOADING: PreviewState = { status: "loading" };
const DOCX_UNREADABLE = "No se pudo leer la vista previa de este DOCX. Puedes generar los casos igualmente.";
const PREVIEW_FAILED = "No se pudo mostrar la vista previa. Puedes generar los casos igualmente.";

/** Tipo por extensión, como la validación de la tarjeta de subida (solo llegan TXT, PDF y DOCX). */
export function localFileType(file: File): DocumentFileType {
    const extension = file.name.split(".").pop()?.toLowerCase();
    return extension === "pdf" || extension === "docx" ? extension : "txt";
}

async function readContent(file: File): Promise<PreviewContent> {
    const fileType = localFileType(file);
    if (fileType === "pdf") {
        // Tipo forzado: un .pdf local puede llegar sin MIME y el iframe no usaría el visor de PDF.
        return { kind: "pdf", url: URL.createObjectURL(new Blob([file], { type: "application/pdf" })) };
    }
    const preview = fileType === "docx" ? await extractDocxText(file) : await readTextPreview(file);
    return { kind: "text", ...preview, extracted: fileType === "docx" };
}

/**
 * Vista previa de un archivo elegido y aún sin subir: todo ocurre en el navegador, sin red.
 * Cerrar, cambiar de archivo o desmontar descarta la lectura en curso y revoca la URL del PDF.
 */
export function useLocalFilePreview(file: File | null, open: boolean) {
    const source = open ? file : null;
    // Cada apertura o cambio de archivo es una carga nueva (la URL anterior ya se revocó).
    const [load, setLoad] = useState({ source, state: LOADING });
    if (source && source !== load.source) setLoad({ source, state: LOADING });
    else if (!source && load.source) setLoad({ source: null, state: load.state });

    useEffect(() => {
        if (!source) return;
        let cancelled = false;
        let url: string | undefined;

        readContent(source).then(
            (content) => {
                if (content.kind === "pdf") {
                    if (cancelled) return URL.revokeObjectURL(content.url);
                    url = content.url;
                }
                if (!cancelled) setLoad({ source, state: { status: "ready", content } });
            },
            (error: unknown) => {
                if (cancelled) return;
                const message = error instanceof DocxPreviewError ? DOCX_UNREADABLE : PREVIEW_FAILED;
                setLoad({ source, state: { status: "error", message, retryable: false } });
            },
        );

        return () => {
            cancelled = true;
            if (url) URL.revokeObjectURL(url);
        };
    }, [source]);

    /** Suelta el contenido al terminar de cerrarse el modal; hasta entonces no parpadea. */
    const reset = useCallback(() => setLoad({ source: null, state: LOADING }), []);

    return { state: load.state, reset };
}
