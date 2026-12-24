/** Estado de una vista previa, venga el archivo del servidor o del equipo del usuario. */
export type PreviewContent =
    | { kind: "text"; text: string; truncated: boolean; /** DOCX: solo texto de párrafos. */ extracted: boolean }
    | { kind: "pdf"; url: string };

export type PreviewState =
    | { status: "loading" }
    | { status: "ready"; content: PreviewContent }
    /** `retryable`: falló la petición (no el contenido del DOCX), así que reintentar tiene sentido. */
    | { status: "error"; message: string; retryable: boolean };
