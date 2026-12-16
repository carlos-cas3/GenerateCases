import type { DocumentFileType, DocumentFilters, DocumentTypeFilter } from "./types";

/** El backend pagina con `limit ≤ 100`: la vista pide una sola página y filtra en cliente. */
export const DOCUMENTS_LIMIT = 100;

export const PAGE_SIZE_OPTIONS = [5, 10] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

export const FILE_TYPE_LABEL: Record<DocumentFileType, string> = {
    pdf: "PDF",
    docx: "DOCX",
    txt: "TXT",
};

export const DEFAULT_DOCUMENT_FILTERS: DocumentFilters = { query: "", type: "all" };

/** Opciones del filtro «Tipo» (O-3): Todos y luego el orden de `FILE_TYPE_LABEL`. */
export const FILE_TYPE_FILTER_OPTIONS: { value: DocumentTypeFilter; label: string }[] = [
    { value: "all", label: "Todos" },
    ...(Object.keys(FILE_TYPE_LABEL) as DocumentFileType[]).map((value) => ({
        value,
        label: FILE_TYPE_LABEL[value],
    })),
];

/** Tope de caracteres mostrados en la vista previa de TXT y DOCX (O-2): corta lo mostrado, no el archivo. */
export const PREVIEW_TEXT_LIMIT = 200_000;
