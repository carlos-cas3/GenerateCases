import type { DocumentFileType } from "./types";

/** El backend pagina con `limit ≤ 100`: la vista pide una sola página y filtra en cliente. */
export const DOCUMENTS_LIMIT = 100;

export const PAGE_SIZE_OPTIONS = [5, 10] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

export const FILE_TYPE_LABEL: Record<DocumentFileType, string> = {
    pdf: "PDF",
    docx: "DOCX",
    txt: "TXT",
};
