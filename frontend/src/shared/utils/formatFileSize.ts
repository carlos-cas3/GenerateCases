/** Tamaño legible de un archivo: «48 KB» por debajo de 1 MB (mínimo 1 KB) y «1.2 MB» desde ahí. */
export function formatFileSize(bytes: number): string {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
