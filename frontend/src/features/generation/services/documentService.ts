/**
 * Acceso a documentos: `POST /documents` al iniciar una generación y `DELETE /documents/{id}`
 * para limpiar el documento cuando se cancela el arranque (d-02). `GET /documents` se usa solo para
 * conocer los nombres ya subidos y no repetirlos (d-17); la vista de Documentos tiene su servicio.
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

/** Lo único que se lee del listado para comparar nombres. */
interface DocumentNamesDto {
    items: Pick<DocumentDto, "filename">[];
    pagination: { total: number };
}

/** Máximo por página que admite el contrato. */
const NAMES_PAGE_SIZE = 100;

export const documentService = {
    /**
     * Nombres de todos los documentos subidos: recorre `GET /documents` página a página hasta
     * `total`. Una página vacía también corta, por si `total` cambia entre peticiones.
     */
    async listDocumentFilenames(signal?: AbortSignal): Promise<string[]> {
        const filenames: string[] = [];
        for (;;) {
            const params = new URLSearchParams({
                limit: String(NAMES_PAGE_SIZE),
                offset: String(filenames.length),
            });
            const { items, pagination } = await request<DocumentNamesDto>(
                `/documents?${params}`,
                { signal },
            );
            filenames.push(...items.map(({ filename }) => filename));
            if (items.length === 0 || filenames.length >= pagination.total) return filenames;
        }
    },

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
