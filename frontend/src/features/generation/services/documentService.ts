/**
 * Acceso a documentos: `POST /documents` al iniciar una generación y `DELETE /documents/{id}`
 * para limpiar el documento cuando se cancela el arranque (d-02). Listar documentos no tiene UI.
 */
import { request, uploadFormData } from "@/shared/api";

export interface DocumentDto {
    id: string;
    filename: string;
    file_type: "txt" | "pdf" | "docx";
    size_bytes: number;
    checksum: string;
    uploaded_at: string;
}

export const documentService = {
    /** `POST /documents` (multipart): devuelve el id del documento registrado. */
    async uploadDocument(file: File, signal?: AbortSignal): Promise<string> {
        const formData = new FormData();
        // El contrato exige que el campo se llame `file`.
        formData.append("file", file);
        const dto = await uploadFormData<DocumentDto>("/documents", formData, { signal });
        return dto.id;
    },

    /**
     * `DELETE /documents/{id}` (204): borra la fila y el objeto de Storage. El backend responde
     * 409 `DOCUMENT_IN_USE` si existe cualquier generación sobre el documento.
     */
    async deleteDocument(id: string, signal?: AbortSignal): Promise<void> {
        await request<void>(`/documents/${encodeURIComponent(id)}`, {
            method: "DELETE",
            signal,
        });
    },
};
