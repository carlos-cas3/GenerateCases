import { useCallback, useEffect, useRef, useState } from "react";
import { isAbortError } from "@/shared/api";
import { documentsService } from "../services/documentsService";
import type { DocumentRecord } from "../types";
import { DocxPreviewError, extractDocxText, readTextPreview } from "../utils/documentPreview";
import { DOCX_PREVIEW_UNREADABLE, isDocumentGone, previewErrorMessage } from "../utils/messages";

export type PreviewContent =
    | { kind: "text"; text: string; truncated: boolean; /** DOCX: solo texto de párrafos. */ extracted: boolean }
    | { kind: "pdf"; url: string };

export type PreviewState =
    | { status: "loading" }
    | { status: "ready"; content: PreviewContent }
    /** `retryable`: falló la petición (no el contenido del DOCX), así que reintentar tiene sentido. */
    | { status: "error"; message: string; retryable: boolean };

const LOADING: PreviewState = { status: "loading" };

/**
 * Vista previa del documento abierto, con `GET /documents/{id}/download` (sin endpoint nuevo).
 * Cerrar o cambiar de documento aborta la petición y revoca la URL del PDF; no se cachean blobs.
 * `onGone` se llama ante un 404 (la lista está desactualizada).
 */
export function useDocumentPreview(document: DocumentRecord | null, open: boolean, onGone?: () => void) {
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<{ key: string; state: PreviewState } | null>(null);

    // Cada apertura es una carga nueva (la URL de la apertura anterior ya se revocó).
    const [wasOpen, setWasOpen] = useState(open);
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) setAttempt((a) => a + 1);
    }

    const onGoneRef = useRef(onGone);
    const documentRef = useRef(document);
    useEffect(() => {
        onGoneRef.current = onGone;
        documentRef.current = document;
    });

    const id = document?.id;
    const fileType = document?.fileType;
    const key = open && id ? `${id}|${attempt}` : null;

    useEffect(() => {
        if (!key || !id || !fileType) return;
        const controller = new AbortController();
        let url: string | undefined;
        const settle = (state: PreviewState) => {
            if (!controller.signal.aborted) setResult({ key, state });
        };

        (async () => {
            let blob: Blob;
            try {
                blob = await documentsService.downloadDocument(id, controller.signal);
            } catch (error) {
                if (controller.signal.aborted || isAbortError(error)) return;
                if (isDocumentGone(error)) onGoneRef.current?.();
                const current = documentRef.current;
                settle({
                    status: "error",
                    message: current ? previewErrorMessage(current, error) : "No se pudo cargar la vista previa.",
                    retryable: true,
                });
                return;
            }
            if (controller.signal.aborted) return;

            if (fileType === "pdf") {
                // Tipo forzado: el iframe usa siempre el visor de PDF, nunca interpreta otro contenido.
                url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
                if (controller.signal.aborted) {
                    URL.revokeObjectURL(url);
                    return;
                }
                settle({ status: "ready", content: { kind: "pdf", url } });
                return;
            }

            try {
                const preview = fileType === "docx" ? await extractDocxText(blob) : await readTextPreview(blob);
                settle({ status: "ready", content: { kind: "text", ...preview, extracted: fileType === "docx" } });
            } catch (error) {
                settle(
                    error instanceof DocxPreviewError
                        ? { status: "error", message: DOCX_PREVIEW_UNREADABLE, retryable: false }
                        : { status: "error", message: "No se pudo mostrar la vista previa.", retryable: false },
                );
            }
        })().catch(() => {
            // Red de seguridad: un fallo fuera de los try/catch dejaría la vista previa cargando.
            settle({ status: "error", message: "No se pudo mostrar la vista previa.", retryable: false });
        });

        return () => {
            controller.abort();
            if (url) URL.revokeObjectURL(url);
        };
    }, [key, id, fileType]);

    const retry = useCallback(() => setAttempt((a) => a + 1), []);
    /** Suelta el contenido (texto/URL ya revocada) al terminar de cerrarse el modal. */
    const reset = useCallback(() => setResult(null), []);

    // Cerrándose, se mantiene lo último mostrado para que la animación de salida no parpadee.
    const state: PreviewState =
        result && (result.key === key || !open) ? result.state : LOADING;
    return { state, retry, reset };
}
