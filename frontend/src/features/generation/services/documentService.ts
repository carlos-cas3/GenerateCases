/**
 * Acceso a documentos: `POST /documents` al iniciar una generación y `DELETE /documents/{id}`
 * para limpiar el documento cuando se cancela el arranque (d-02). `GET /documents` se usa para no
 * repetir nombres (d-17) y para reconocer un contenido ya subido (d-21); la vista de Documentos tiene
 * su propio servicio.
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

/** Lo que se lee del listado: el nombre (d-17) y el contenido (`checksum`, d-21). */
export type DocumentRef = Pick<DocumentDto, "id" | "filename" | "checksum">;

interface DocumentRefsDto {
    items: DocumentRef[];
    pagination: { total: number };
}

/** Máximo por página que admite el contrato. */
const PAGE_SIZE = 100;

export const documentService = {
    /**
     * Todos los documentos subidos: recorre `GET /documents` página a página hasta
     * `total`. Una página vacía también corta, por si `total` cambia entre peticiones.
     */
    async listDocumentRefs(signal?: AbortSignal): Promise<DocumentRef[]> {
        const refs: DocumentRef[] = [];
        for (;;) {
            const params = new URLSearchParams({
                limit: String(PAGE_SIZE),
                offset: String(refs.length),
            });
            const { items, pagination } = await request<DocumentRefsDto>(
                `/documents?${params}`,
                { signal },
            );
            // Solo los campos declarados: no se retiene el resto de cada documento.
            refs.push(...items.map(({ id, filename, checksum }) => ({ id, filename, checksum })));
            if (items.length === 0 || refs.length >= pagination.total) return refs;
        }
    },

    /** Nombres de todos los documentos subidos (d-17). */
    async listDocumentFilenames(signal?: AbortSignal): Promise<string[]> {
        return (await documentService.listDocumentRefs(signal)).map(({ filename }) => filename);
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
