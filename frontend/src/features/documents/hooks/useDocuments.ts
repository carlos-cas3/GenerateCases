import { useCallback } from "react";
import { isApiError } from "@/shared/api";
import { useAsyncData } from "@/shared/hooks/useAsyncData";
import { DOCUMENTS_LIMIT } from "../constants";
import { documentsService } from "../services/documentsService";
import type { DocumentPage, DocumentRecord } from "../types";

const EMPTY: DocumentPage = { items: [], total: 0 };

export interface DeleteFailure {
    document: DocumentRecord;
    error: unknown;
}

export interface DeleteOutcome {
    /** Eliminados ahora o que ya no existían (404). */
    deletedIds: string[];
    failed: DeleteFailure[];
}

/**
 * Documentos de la instancia (sin auth, D-6): una sola llamada `GET /documents?limit=100` en el
 * orden del backend; la búsqueda y la paginación se hacen en cliente. El `AbortController` de
 * `useAsyncData` cancela la petición al desmontar.
 */
export function useDocuments() {
    const { data, isLoading, error, reload, mutate } = useAsyncData(
        (signal) => documentsService.listDocuments(DOCUMENTS_LIMIT, 0, signal),
        [],
        {
            errorMessage: "No se pudieron cargar los documentos. Inténtalo nuevamente.",
            initialData: EMPTY,
            keepPreviousData: true,
            cacheKey: "documents",
        },
    );

    /**
     * Borra cada documento por separado (`allSettled`: un 409 no impide borrar el resto). Un 404 se
     * trata como ya eliminado. Quita los eliminados de la lista local y revalida con el backend.
     */
    const removeDocuments = useCallback(
        async (targets: DocumentRecord[]): Promise<DeleteOutcome> => {
            const results = await Promise.allSettled(
                targets.map((document) => documentsService.deleteDocument(document.id)),
            );
            const deletedIds: string[] = [];
            const failed: DeleteFailure[] = [];
            results.forEach((result, i) => {
                const document = targets[i];
                if (
                    result.status === "fulfilled" ||
                    (isApiError(result.reason) && result.reason.code === "DOCUMENT_NOT_FOUND")
                ) {
                    deletedIds.push(document.id);
                } else {
                    failed.push({ document, error: result.reason });
                }
            });
            if (deletedIds.length > 0) {
                mutate((previous) => ({
                    items: previous.items.filter((item) => !deletedIds.includes(item.id)),
                    total: Math.max(0, previous.total - deletedIds.length),
                }));
            }
            reload();
            return { deletedIds, failed };
        },
        [mutate, reload],
    );

    return {
        documents: data.items,
        total: data.total,
        isLoading,
        error,
        reload,
        removeDocuments,
    };
}
