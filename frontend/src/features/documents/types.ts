export type DocumentFileType = "txt" | "pdf" | "docx";

/** Documento subido (archivo original), tal como lo usa la vista «Documentos». */
export interface DocumentRecord {
    id: string;
    /** Nombre original de subida, con extensión. Es el nombre con que se guarda al descargar. */
    filename: string;
    fileType: DocumentFileType;
    sizeBytes: number;
    checksum: string;
    /** ISO string. */
    uploadedAt: string;
}

/** Página de `GET /documents`: los documentos pedidos y el total del servidor. */
export interface DocumentPage {
    items: DocumentRecord[];
    total: number;
}
