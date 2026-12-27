import { useCallback, useRef, useState } from "react";
import { isAbortError, isApiError } from "@/shared/api";
import { documentService } from "../services/documentService";
import { generationService } from "../services/generationService";
import type { StartGenerationInput } from "../services/generationService";
import type { Generation } from "../types";
import type { ReuseOffer } from "../utils/reuseCandidate";

/**
 * Fase del arranque: comprobar si hay RF reutilizables, esperar la decisión del modal, subida
 * (`POST /documents`), creación (`POST /generations`) o cancelación.
 */
export type StartPhase =
    | "idle"
    | "checking"
    | "awaiting_reuse"
    | "uploading"
    | "creating"
    | "cancelling";

/** Respuesta del modal: partir de los RF de la generación anterior o extraerlos otra vez. */
type ReuseDecision = "reuse" | "regenerate";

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
const NOTICE_UNCONFIRMED: StartNotice = {
    severity: "warning",
    message: "Cancelada, pero no se pudo confirmar si la generación se registró.",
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
        if (error.code === "REUSE_SOURCE_NOT_FOUND" || error.code === "REUSE_SOURCE_INVALID") {
            return "No se pudo reutilizar los RF de la generación anterior. Inténtalo de nuevo sin reutilizar.";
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
 * Tras cancelar una creación sobre un documento que ya existía no hay nada que borrar (d-21): solo se
 * comprueba si la generación llegó a registrarse. Basta la más reciente del documento.
 */
async function checkRegistered(offer: ReuseOffer): Promise<"nothing" | "registered" | "unconfirmed"> {
    try {
        const latest = await generationService.listByDocument(offer.sourceDocumentId);
        return latest.some(({ id }) => !offer.knownGenerationIds.includes(id)) ? "registered" : "nothing";
    } catch {
        return "unconfirmed";
    }
}

/** La detección es una ayuda: si falla se sigue sin ofrecer nada; solo se propaga la cancelación. */
async function findReuseOffer(input: StartGenerationInput, signal: AbortSignal): Promise<ReuseOffer | null> {
    try {
        return await generationService.findReuseOffer(input.file, input.semanticGrouping, signal);
    } catch (error) {
        if (isAbortError(error) || signal.aborted) throw error;
        return null;
    }
}

/**
 * Inicia una generación y expone su fase, error y aviso para el formulario.
 * Ignora un segundo envío mientras el primero está en curso (doble clic) y permite cancelar el
 * arranque con `cancel()`: aborta la petición en vuelo y, si el documento ya se había subido y no
 * existe generación para él, lo borra. La limpieza no bloquea el formulario (D-4).
 *
 * Antes de subir nada busca una generación del mismo contenido con los RF listos (d-21): si es de la
 * configuración opuesta expone `reuseOffer` para reutilizarlos; si es de la misma, para confirmar
 * que se genere de nuevo. En ambos casos espera a `acceptReuse`, `rejectReuse` o `cancelReuse` y, si
 * se confirma, crea sobre el documento ya registrado, que nunca se borra al cancelar.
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
    const [reuseOffer, setReuseOffer] = useState<ReuseOffer | null>(null);
    /** Resuelve la espera del modal; `null` cuando no se está esperando. */
    const decideRef = useRef<((decision: ReuseDecision) => void) | null>(null);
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

    const handleReuseCancelled = useCallback(
        async (attempt: number, offer: ReuseOffer) => {
            setNotice(NOTICE_CANCELLED);
            const outcome = await checkRegistered(offer);
            if (attemptRef.current !== attempt) return;
            if (outcome === "nothing") {
                setNotice(NOTICE_NOTHING_SAVED);
                return;
            }
            setNotice(outcome === "registered" ? NOTICE_ALREADY_REGISTERED : NOTICE_UNCONFIRMED);
            onRegisteredAfterCancel?.();
        },
        [onRegisteredAfterCancel],
    );

    /** Abre el modal y espera la decisión; cancelar rechaza con `AbortError`. */
    const askReuse = useCallback(async (offer: ReuseOffer, signal: AbortSignal) => {
        setReuseOffer(offer);
        setPhase("awaiting_reuse");
        try {
            return await new Promise<ReuseDecision>((resolve, reject) => {
                decideRef.current = resolve;
                signal.addEventListener("abort", () => reject(signal.reason as Error), { once: true });
            });
        } finally {
            decideRef.current = null;
            setReuseOffer(null);
        }
    }, []);

    const start = useCallback(
        async (input: StartGenerationInput) => {
            if (inFlight.current) return null;
            inFlight.current = true;
            const attempt = ++attemptRef.current;
            const controller = new AbortController();
            controllerRef.current = controller;
            documentIdRef.current = null;
            /** Oferta ya decidida: la creación va sobre su documento, que existía de antes. */
            let decided: ReuseOffer | null = null;
            /** Aún no se ha subido ni creado nada. */
            let untouched = true;
            const handleAbort = () => {
                if (decided) void handleReuseCancelled(attempt, decided);
                else if (untouched) setNotice(NOTICE_NOTHING_SAVED);
                else handleCancelled(attempt, documentIdRef.current);
            };
            setPhase("checking");
            setError(undefined);
            setNotice(undefined);
            try {
                const offer = await findReuseOffer(input, controller.signal);
                controller.signal.throwIfAborted();
                if (offer) {
                    const decision = await askReuse(offer, controller.signal);
                    decided = offer;
                    setPhase("creating");
                    const generation = await generationService.createGeneration(
                        offer.sourceDocumentId,
                        { semanticGrouping: input.semanticGrouping },
                        controller.signal,
                        // Solo la oferta de reutilización envía la generación origen; la de misma
                        // configuración solo confirma que se genere otra vez.
                        decision === "reuse" && offer.kind === "reuse"
                            ? offer.sourceGenerationId
                            : undefined,
                    );
                    controller.signal.throwIfAborted();
                    onStarted?.(generation);
                    return generation;
                }

                untouched = false;
                setPhase("uploading");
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
                    handleAbort();
                    return null;
                }
                onStarted?.(generation);
                return generation;
            } catch (e) {
                if (isAbortError(e) || controller.signal.aborted) {
                    handleAbort();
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
        [onStarted, handleCancelled, handleReuseCancelled, askReuse],
    );

    /** Aborta el arranque en curso. Idempotente: un segundo clic no hace nada. */
    const cancel = useCallback(() => {
        const controller = controllerRef.current;
        if (!controller || controller.signal.aborted) return;
        setPhase("cancelling");
        controller.abort();
    }, []);

    const acceptReuse = useCallback(() => decideRef.current?.("reuse"), []);
    const rejectReuse = useCallback(() => decideRef.current?.("regenerate"), []);

    const dismissNotice = useCallback(() => setNotice(undefined), []);

    const isCreating = phase !== "idle" && phase !== "cancelling";

    return {
        start,
        cancel,
        phase,
        isCreating,
        error,
        notice,
        dismissNotice,
        reuseOffer,
        acceptReuse,
        rejectReuse,
        cancelReuse: cancel,
    };
}
