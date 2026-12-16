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

/**
 * Etapa a la que llegó la generación: cualquier estado salvo `pending` (en ejecución, completada,
 * omitida, fallida o cancelada). Las etapas corren en orden, así que equivale a «hasta donde llegó».
 */
export const isReachedStage = ({ status }: ExecutionStage) => status !== "pending";

/** Etapas visibles que se pueden exportar de una generación (en cola: ninguna). */
export const reachedStages = (generation: Generation) => generation.stages.filter(isReachedStage);

const stageNumber = (id: string) => Number(id.replace(/\D/g, ""));

/**
 * Secciones que ofrece el modal: la configuración y la unión ordenada de las etapas alcanzadas
 * por al menos un destino. Al armar el ZIP, cada carpeta se corta en su propia etapa alcanzada.
 */
export function exportSections(generations: Generation[]): ExportSection[] {
    const stages = new Map<string, string>();
    for (const generation of generations)
        for (const { id, title } of reachedStages(generation)) if (!stages.has(id)) stages.set(id, title);
    const ordered = [...stages].sort(([a], [b]) => stageNumber(a) - stageNumber(b));
    return [
        { id: CONFIG_SECTION, label: "Configuración de la generación" },
        ...ordered.map(([id, title]) => ({ id, label: `${id.toUpperCase()} — ${title}` })),
    ];
}

/** Los destinos no llegaron todos a las mismas etapas (lote con estados distintos). */
export function hasMixedReach(generations: Generation[]): boolean {
    const keys = generations.map((generation) => reachedStages(generation).map(({ id }) => id).join(","));
    return new Set(keys).size > 1;
}

/**
 * Cuántas generaciones de la selección incluyen cada sección de `exportSections`. La configuración
 * va en todas las carpetas; una etapa cuenta si está entre las `reachedStages` de la generación.
 */
export function exportSectionCounts(generations: Generation[]): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const { id } of exportSections(generations)) {
        counts[id] =
            id === CONFIG_SECTION
                ? generations.length
                : generations.filter((generation) => reachedStages(generation).some((stage) => stage.id === id))
                      .length;
    }
    return counts;
}

/** Sin guiones al inicio ni al final. */
function trimEdgeHyphens(value: string): string {
    let start = 0;
    let end = value.length;
    while (start < end && value[start] === "-") start += 1;
    while (end > start && value[end - 1] === "-") end -= 1;
    return value.slice(start, end);
}

/** Nombre del documento sin extensión, acentos, espacios ni caracteres de ruta. */
export function documentSlug(documentName: string): string {
    const slug = documentName
        .replace(/\.[^.]+$/, "")
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 60);
    const trimmed = trimEdgeHyphens(slug);
    return trimmed || "documento";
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

/**
 * Archivos de una generación (ruta dentro del ZIP → contenido), solo con las secciones elegidas y,
 * de las etapas, solo las que alcanzó: nunca un `pN.json` de una etapa en espera.
 */
export function generationFiles(generation: Generation, sectionIds: string[]): Record<string, string> {
    const folder = folderName(generation);
    const includesConfig = sectionIds.includes(CONFIG_SECTION);
    const stages = reachedStages(generation).filter((stage) => sectionIds.includes(stage.id));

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
            // Lo que realmente se escribió en esta carpeta.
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
