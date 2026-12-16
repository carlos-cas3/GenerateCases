import { useCallback, useRef, useState } from "react";
import { isAbortError, isApiError } from "@/shared/api";
import { documentService } from "../services/documentService";
import { generationService } from "../services/generationService";
import type { StartGenerationInput } from "../services/generationService";
import type { Generation } from "../types";

/** Fase del arranque: subida (`POST /documents`), creación (`POST /generations`) o cancelación. */
export type StartPhase = "idle" | "uploading" | "creating" | "cancelling";

/** Aviso neutro tras cancelar el arranque (nunca un error). */
export interface StartNotice {
    severity: "info" | "warning";
    message: string;
}

const NOTICE_CANCELLED: StartNotice = { severity: "info", message: "Carga cancelada." };
const NOTICE_NOTHING_SAVED: StartNotice = {
    severity: "info",
    message: "Cancelada. No se guardó nada.",
};
const NOTICE_ALREADY_REGISTERED: StartNotice = {
    severity: "warning",
    message:
        "La ejecución ya se había registrado y continúa en el servidor; aparecerá en Recientes.",
};
const NOTICE_CLEANUP_FAILED: StartNotice = {
    severity: "warning",
    message: "Cancelada, pero no se pudo limpiar el documento.",
};

/** Mensaje para el usuario según el error devuelto al subir el documento o crear la generación. */
function startErrorMessage(error: unknown): string {
    if (isApiError(error)) {
        if (error.code === "PAYLOAD_TOO_LARGE") return "El archivo supera el límite de 20 MB.";
        if (error.code === "UNSUPPORTED_MEDIA_TYPE") {
            return "Tipo de archivo no soportado. Usa un archivo TXT, PDF o DOCX.";
        }
        if (error.code === "DOCUMENT_NOT_FOUND") {
            return "El documento subido ya no existe. Vuelve a seleccionarlo e inténtalo de nuevo.";
        }
        if (error.code === "VALIDATION_ERROR") return "La solicitud no es válida.";
        if (error.code === "NETWORK_ERROR") return "No se pudo conectar con el servidor.";
        if (error.status >= 500) return "Error del servidor. Inténtalo de nuevo.";
    }
    return "No se pudo iniciar la generación. Inténtalo nuevamente.";
}

/**
 * Limpieza best-effort tras cancelar con el documento ya subido (d-02 §5.3): consultar y luego
 * borrar. Si existe una generación (o el DELETE choca con ella: 409 `DOCUMENT_IN_USE`), no se
 * borra nada; la FK `restrict` impide dejar una generación viva sin documento.
 */
async function cleanupDocument(documentId: string): Promise<"deleted" | "registered" | "failed"> {
    try {
        const existing = await generationService.listByDocument(documentId);
        if (existing.length > 0) return "registered";
        await documentService.deleteDocument(documentId);
        return "deleted";
    } catch (e) {
        if (isApiError(e) && e.code === "DOCUMENT_IN_USE") return "registered";
        return "failed";
    }
}

/**
 * Inicia una generación y expone su fase, error y aviso para el formulario.
 * Ignora un segundo envío mientras el primero está en curso (doble clic) y permite cancelar el
 * arranque con `cancel()`: aborta la petición en vuelo y, si el documento ya se había subido y no
 * existe generación para él, lo borra. La limpieza no bloquea el formulario (D-4).
 *
 * @param onStarted se invoca con la generación creada (202).
 * @param onRegisteredAfterCancel se invoca si, tras cancelar, la generación ya existía en el
 *   servidor (rama 3): la página recarga Recientes; no se sigue la ejecución (D-2).
 */
export function useStartGeneration(
    onStarted?: (generation: Generation) => void,
    onRegisteredAfterCancel?: () => void,
) {
    const [phase, setPhase] = useState<StartPhase>("idle");
    const [error, setError] = useState<string>();
    const [notice, setNotice] = useState<StartNotice>();
    const inFlight = useRef(false);
    const controllerRef = useRef<AbortController | null>(null);
    const documentIdRef = useRef<string | null>(null);
    /** Identifica el arranque vigente: una limpieza antigua no pisa el aviso de uno nuevo. */
    const attemptRef = useRef(0);

    const handleCancelled = useCallback(
        (attempt: number, documentId: string | null) => {
            setNotice(NOTICE_CANCELLED);
            if (!documentId) return;
            void cleanupDocument(documentId).then((outcome) => {
                if (attemptRef.current !== attempt) return;
                if (outcome === "deleted") {
                    setNotice(NOTICE_NOTHING_SAVED);
                } else if (outcome === "registered") {
                    setNotice(NOTICE_ALREADY_REGISTERED);
                    onRegisteredAfterCancel?.();
                } else {
                    setNotice(NOTICE_CLEANUP_FAILED);
                }
            });
        },
        [onRegisteredAfterCancel],
    );

    const start = useCallback(
        async (input: StartGenerationInput) => {
            if (inFlight.current) return null;
            inFlight.current = true;
            const attempt = ++attemptRef.current;
            const controller = new AbortController();
            controllerRef.current = controller;
            documentIdRef.current = null;
            setPhase("uploading");
            setError(undefined);
            setNotice(undefined);
            try {
                const documentId = await generationService.uploadDocument(
                    input.file,
                    controller.signal,
                );
                documentIdRef.current = documentId;
                // Si se canceló justo cuando la subida resolvía, `fetch` rechaza al instante.
                setPhase((current) => (current === "cancelling" ? current : "creating"));
                const generation = await generationService.createGeneration(
                    documentId,
                    { semanticGrouping: input.semanticGrouping },
                    controller.signal,
                );
                // El 202 llegó a la vez que «Cancelar»: la limpieza verá la generación (rama 3).
                if (controller.signal.aborted) {
                    handleCancelled(attempt, documentId);
                    return null;
                }
                onStarted?.(generation);
                return generation;
            } catch (e) {
                if (isAbortError(e) || controller.signal.aborted) {
                    handleCancelled(attempt, documentIdRef.current);
                } else {
                    setError(startErrorMessage(e));
                }
                return null;
            } finally {
                inFlight.current = false;
                controllerRef.current = null;
                documentIdRef.current = null;
                setPhase("idle");
            }
        },
        [onStarted, handleCancelled],
    );

    /** Aborta el arranque en curso. Idempotente: un segundo clic no hace nada. */
    const cancel = useCallback(() => {
        const controller = controllerRef.current;
        if (!controller || controller.signal.aborted) return;
        setPhase("cancelling");
        controller.abort();
    }, []);

    const dismissNotice = useCallback(() => setNotice(undefined), []);

    const isCreating = phase === "uploading" || phase === "creating";

    return { start, cancel, phase, isCreating, error, notice, dismissNotice };
}
