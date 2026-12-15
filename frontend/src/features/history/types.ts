import type { ExecutionStatus } from "@/shared/types";

export interface ExecutionRecord {
    id: string;
    /** Nombre completo con extensión, p. ej. "historias.pdf". */
    documentName: string;
    /** ISO string. */
    uploadedAt: string;
    /** ISO string. `null` = la ejecución no ha terminado. */
    completedAt: string | null;
    status: ExecutionStatus;
    /** Historias de usuario, requisitos funcionales y casos de prueba. `null` = aún no disponible. */
    huCount: number | null;
    rfCount: number | null;
    cpCount: number | null;
    clustering: boolean;
}

export type StatusFilter = ExecutionStatus | "all";
export type ClusteringFilter = "all" | "yes" | "no";

export interface HistoryFilters {
    query: string;
    status: StatusFilter;
    clustering: ClusteringFilter;
}

export type SortKey =
    | "documentName"
    | "completedAt"
    | "huCount"
    | "rfCount"
    | "cpCount";
export type SortDirection = "asc" | "desc";

export interface SortState {
    key: SortKey;
    direction: SortDirection;
}

/** Respuesta de descarga del backend: el archivo y el nombre con el que se guarda. */
export interface DownloadedFile {
    blob: Blob;
    fileName: string;
}
