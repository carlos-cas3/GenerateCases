import type { DocumentRecord } from "../types";

const two = (value: number) => String(value).padStart(2, "0");

/** `documentos_<n>_<YYYYMMDD-HHmm>.zip` (mismo patrón que el ZIP de generaciones). */
export function documentsZipName(count: number, now: Date): string {
    const date = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
    return `documentos_${count}_${date}-${two(now.getHours())}${two(now.getMinutes())}.zip`;
}

/** Sin separadores de ruta: cada documento queda en la raíz del ZIP. */
const safeEntryName = (filename: string) => filename.replace(/[\\/]+/g, "_").trim() || "documento";

/**
 * Nombres de entrada únicos dentro del ZIP, en el mismo orden: `nombre.txt`, `nombre (2).txt`,
 * `nombre (3).txt`… (el sufijo va antes de la extensión). Se compara sin distinguir mayúsculas
 * para que no se pisen al descomprimir en Windows.
 */
export function uniqueEntryNames(filenames: string[]): string[] {
    const used = new Set<string>();
    return filenames.map((original) => {
        const name = safeEntryName(original);
        const dot = name.lastIndexOf(".");
        const stem = dot > 0 ? name.slice(0, dot) : name;
        const extension = dot > 0 ? name.slice(dot) : "";
        let candidate = name;
        for (let n = 2; used.has(candidate.toLowerCase()); n += 1) {
            candidate = `${stem} (${n})${extension}`;
        }
        used.add(candidate.toLowerCase());
        return candidate;
    });
}

/** ZIP con los archivos originales. `fflate` se descarga al exportar (fuera del chunk inicial). */
export async function buildDocumentsZip(
    files: { document: DocumentRecord; blob: Blob }[],
): Promise<Blob> {
    const { zipSync } = await import("fflate");
    const names = uniqueEntryNames(files.map((file) => file.document.filename));
    const contents = await Promise.all(
        files.map(async (file) => new Uint8Array(await file.blob.arrayBuffer())),
    );
    const entries = Object.fromEntries(names.map((name, i) => [name, contents[i]]));
    return new Blob([zipSync(entries)], { type: "application/zip" });
}
