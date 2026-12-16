import { isApiError } from "@/shared/api";
import type { DocumentRecord } from "../types";

/** Mensaje de una descarga fallida (snackbar). */
export function downloadErrorMessage(document: DocumentRecord, error: unknown): string {
    if (isApiError(error)) {
        if (error.code === "DOCUMENT_NOT_FOUND") {
            return `El documento «${document.filename}» ya no existe.`;
        }
        if (error.code === "DOCUMENT_UNREADABLE") {
            return `El archivo «${document.filename}» no está disponible en el almacenamiento.`;
        }
    }
    return `No se pudo descargar «${document.filename}». Inténtalo nuevamente.`;
}

export const isDocumentInUse = (error: unknown) =>
    isApiError(error) && error.code === "DOCUMENT_IN_USE";

export const isDocumentGone = (error: unknown) =>
    isApiError(error) && error.code === "DOCUMENT_NOT_FOUND";

/** Motivo de un borrado fallido: el mensaje del backend en un 409; si no, uno genérico. */
export function deleteErrorReason(error: unknown): string {
    if (isDocumentInUse(error) && isApiError(error)) return error.message;
    if (isApiError(error) && error.code === "NETWORK_ERROR") return error.message;
    return "No se pudo eliminar. Inténtalo nuevamente.";
}

/** Mensaje de una vista previa que no se pudo cargar (mismos casos 404/502 que la descarga). */
export function previewErrorMessage(document: DocumentRecord, error: unknown): string {
    if (isApiError(error)) {
        if (error.code === "DOCUMENT_NOT_FOUND") {
            return `El documento «${document.filename}» ya no existe.`;
        }
        if (error.code === "DOCUMENT_UNREADABLE") {
            return `El archivo «${document.filename}» no está disponible en el almacenamiento.`;
        }
    }
    return `No se pudo cargar la vista previa de «${document.filename}». Inténtalo nuevamente.`;
}

export const DOCX_PREVIEW_UNREADABLE = "No se pudo leer la vista previa de este DOCX. Descárgalo para verlo.";
