/**
 * Clave de acceso a la API (F13-01): token Bearer compartido que el usuario escribe en
 * Configuración. Vive solo en `localStorage` de este origen; nunca se compila en el bundle
 * (no hay `VITE_*`) ni se reenvía al proveedor LLM.
 */
const STORAGE_KEY = "testgen.access_token";

/** Clave guardada, o `null` si no hay (o `localStorage` no está disponible). */
export function getAccessToken(): string | null {
    try {
        const value = window.localStorage.getItem(STORAGE_KEY);
        return value ? value : null;
    } catch {
        return null;
    }
}

export function setAccessToken(token: string): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, token);
    } catch {
        // Sin `localStorage` (modo privado estricto): la clave no persiste entre recargas.
    }
}

export function clearAccessToken(): void {
    try {
        window.localStorage.removeItem(STORAGE_KEY);
    } catch {
        // Nada que borrar.
    }
}
