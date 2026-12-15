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

/** Problema que detuvo una ejecución (solo cuando su estado es «failed»). */
export interface ExecutionFailure {
    /** Etapa del pipeline donde ocurrió. */
    stage: string;
    message: string;
    /** Código estable del fallo (p. ej. `CLUSTERING_FAILED`), si el backend lo informa. */
    code?: string;
}

/** Ejecución con la información de su página de resultados. */
export interface ExecutionDetail extends ExecutionRecord {
    failure?: ExecutionFailure;
    /** ISO string. Cuándo se pidió cancelar, si se canceló. */
    cancelledAt?: string;
    /** Duración total, p. ej. «2 min 5 s». Solo si la ejecución terminó. */
    durationLabel?: string;
}

/** Respuesta de descarga del backend: el archivo y el nombre con el que se guarda. */
export interface DownloadedFile {
    blob: Blob;
    fileName: string;
}
