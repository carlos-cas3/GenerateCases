/**
 * SHA-256 (hex en minúsculas) de los bytes del archivo: el mismo valor que el backend guarda como
 * `checksum`. No mira el nombre ni la extensión. Devuelve `null` si no se puede calcular (sin Web
 * Crypto en un origen no seguro, o si falla la lectura): quien llama sigue sin comparar.
 */
export async function sha256Hex(file: File): Promise<string | null> {
    try {
        const digest = await globalThis.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
        return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    } catch {
        return null;
    }
}
