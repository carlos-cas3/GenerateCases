/**
 * Exportación en cliente de generaciones: secciones, JSON y ZIP. Solo contiene lo que publica
 * `GET /generations/{id}` (configuración, resumen y agregados por etapa); las listas de HU, RF,
 * clústeres y casos no tienen endpoint. Un dato ausente se exporta como `null`, nunca inventado.
 */
import type { ExecutionStage, Generation } from "../types";

/** Sección que no es una etapa; el resto usa el id de la etapa (`p1`…`p6`). */
export const CONFIG_SECTION = "config";

export interface ExportSection {
    id: string;
    label: string;
}

/** Secciones que ofrece el modal: la configuración y las etapas visibles (el catálogo es común a todas). */
export function exportSections(generations: Generation[]): ExportSection[] {
    const stages = generations[0]?.stages ?? [];
    return [
        { id: CONFIG_SECTION, label: "Configuración de la generación" },
        ...stages.map(({ id, title }) => ({ id, label: `${id.toUpperCase()} — ${title}` })),
    ];
}

/** Nombre del documento sin extensión, acentos, espacios ni caracteres de ruta. */
export function documentSlug(documentName: string): string {
    const slug = documentName
        .replace(/\.[^.]+$/, "")
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 60)
        .replace(/^-+|-+$/g, "");
    return slug || "documento";
}

const folderName = ({ documentName, id }: Generation) => `${documentSlug(documentName)}_${id.slice(0, 8)}`;

const two = (value: number) => String(value).padStart(2, "0");

/** `generacion_<slug>_<id8>.zip` con una generación; `generaciones_<n>_<YYYYMMDD-HHmm>.zip` con varias. */
export function zipFileName(generations: Generation[], now: Date): string {
    if (generations.length === 1) return `generacion_${folderName(generations[0])}.zip`;
    const date = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
    return `generaciones_${generations.length}_${date}-${two(now.getHours())}${two(now.getMinutes())}.zip`;
}

/** JSON con sangría de 2; las claves `undefined` salen como `null` en vez de desaparecer. */
const toJson = (value: unknown) =>
    JSON.stringify(value, (_key, item: unknown) => (item === undefined ? null : item), 2);

const stageContent = (stage: ExecutionStage) => ({
    key: stage.id,
    title: stage.title,
    status: stage.status,
    startedAt: stage.startedAt,
    completedAt: stage.completedAt,
    durationLabel: stage.durationLabel,
    errorMessage: stage.errorMessage,
    errorCode: stage.errorCode,
    warnings: stage.warnings,
    llmRuns: stage.llmRuns,
    runtimeInfo: stage.runtimeInfo,
});

/** Archivos de una generación (ruta dentro del ZIP → contenido), solo con las secciones elegidas. */
export function generationFiles(generation: Generation, sectionIds: string[]): Record<string, string> {
    const folder = folderName(generation);
    const includesConfig = sectionIds.includes(CONFIG_SECTION);
    const stages = generation.stages.filter((stage) => sectionIds.includes(stage.id));

    const files: Record<string, string> = {
        [`${folder}/manifest.json`]: toJson({
            id: generation.id,
            documentName: generation.documentName,
            status: generation.status,
            createdAt: generation.createdAt,
            startedAt: generation.startedAt,
            completedAt: generation.completedAt,
            cancelledAt: generation.cancelledAt,
            errorMessage: generation.errorMessage,
            summary: generation.summary,
            includedSections: [...(includesConfig ? [CONFIG_SECTION] : []), ...stages.map(({ id }) => id)],
        }),
    };
    if (includesConfig) {
        files[`${folder}/configuracion.json`] = toJson({
            semanticClusteringEnabled: generation.semanticGrouping,
            methodType: generation.methodType,
        });
    }
    for (const stage of stages) files[`${folder}/${stage.id}.json`] = toJson(stageContent(stage));
    return files;
}

/** ZIP con una carpeta por generación. La librería se descarga al exportar (fuera del chunk inicial). */
export async function buildGenerationsZip(generations: Generation[], sectionIds: string[]): Promise<Blob> {
    const { strToU8, zipSync } = await import("fflate");
    const entries = generations
        .flatMap((generation) => Object.entries(generationFiles(generation, sectionIds)))
        .map(([path, content]) => [path, strToU8(content)] as const);
    return new Blob([zipSync(Object.fromEntries(entries))], { type: "application/zip" });
}
