/**
 * Acceso a documentos para la vista «Documentos»: listar, descargar el original y eliminar.
 * La subida sigue en `features/generation` (`documentService.uploadDocument`).
 */
import { request, requestBlob } from "@/shared/api";
import type { DocumentFileType, DocumentPage, DocumentRecord } from "../types";

/** DTO de `Document` (snake_case) según `backend/docs/openapi.yaml`. */
interface DocumentDto {
    id: string;
    filename: string;
    file_type: DocumentFileType;
    size_bytes: number;
    checksum: string;
    uploaded_at: string;
}

interface DocumentListDto {
    items: DocumentDto[];
    pagination: { limit: number; offset: number; total: number };
}

const mapDocument = (dto: DocumentDto): DocumentRecord => ({
    id: dto.id,
    filename: dto.filename,
    fileType: dto.file_type,
    sizeBytes: dto.size_bytes,
    checksum: dto.checksum,
    uploadedAt: dto.uploaded_at,
});

const documentPath = (id: string) => `/documents/${encodeURIComponent(id)}`;

export const documentsService = {
    /** `GET /documents?limit=&offset=` (orden `uploaded_at` desc en el backend). */
    async listDocuments(
        limit: number,
        offset: number,
        signal?: AbortSignal,
    ): Promise<DocumentPage> {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        const list = await request<DocumentListDto>(`/documents?${params}`, { signal });
        return { items: list.items.map(mapDocument), total: list.pagination.total };
    },

    /**
     * `GET /documents/{id}/download`: bytes del archivo original. 404 `DOCUMENT_NOT_FOUND` si ya
     * no existe; 502 `DOCUMENT_UNREADABLE` si Storage no lo devuelve. El nombre de guardado es el
     * `filename` del listado (CORS no expone `Content-Disposition`).
     */
    downloadDocument(id: string, signal?: AbortSignal): Promise<Blob> {
        return requestBlob(`${documentPath(id)}/download`, { signal });
    },

    /** `DELETE /documents/{id}` (204). 409 `DOCUMENT_IN_USE` si alguna generación depende de él. */
    async deleteDocument(id: string): Promise<void> {
        await request<void>(documentPath(id), { method: "DELETE" });
    },
};
