/**
 * Exportación en cliente de los resultados: JSON por artefacto, manifiesto y ZIP. El contenido es
 * el de `GET /generations/{id}/results-bundle`, con los nombres de campo de la API; lo ausente
 * sale como `null` o lista vacía, nunca inventado.
 */
import { documentSlug } from "@/features/generation";
import type { ExecutionRecord, ResultArtifact, ResultsBundle } from "../types";

interface ArtifactDefinition {
    id: ResultArtifact;
    label: string;
    fileName: string;
    content: (bundle: ResultsBundle) => unknown;
}

/** Artefactos que ofrece el modal, en el orden en que se muestran y se escriben. */
export const RESULT_ARTIFACTS: readonly ArtifactDefinition[] = [
    {
        id: "userStories",
        label: "Historias de usuario (HU)",
        fileName: "historias_usuario.json",
        content: (bundle) => bundle.user_stories,
    },
    {
        id: "requirements",
        label: "Requisitos funcionales (RF)",
        fileName: "requisitos_funcionales.json",
        content: (bundle) => bundle.requirements,
    },
    {
        id: "testCases",
        label: "Casos de prueba (CP)",
        fileName: "casos_prueba.json",
        content: (bundle) => bundle.test_cases,
    },
    {
        id: "clusters",
        label: "Clústeres",
        fileName: "clusteres.json",
        content: (bundle) => bundle.clusters,
    },
];

const MANIFEST_FILE = "manifiesto.json";

export interface ResultsExportItem {
    record: ExecutionRecord;
    bundle: ResultsBundle;
}

const folderName = ({ documentName, id }: ExecutionRecord) => `${documentSlug(documentName)}_${id.slice(0, 8)}`;

const two = (value: number) => String(value).padStart(2, "0");

/** `resultados_<slug>_<id8>.zip` con una generación; `resultados_<n>_<YYYYMMDD-HHmm>.zip` con varias. */
export function resultsZipName(records: ExecutionRecord[], now: Date): string {
    if (records.length === 1) return `resultados_${folderName(records[0])}.zip`;
    const date = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
    return `resultados_${records.length}_${date}-${two(now.getHours())}${two(now.getMinutes())}.zip`;
}

const toJson = (value: unknown) => JSON.stringify(value, null, 2);

/** Archivos de una generación (ruta dentro del ZIP → contenido), solo con los artefactos elegidos. */
export function resultsFiles(
    { record, bundle }: ResultsExportItem,
    artifacts: readonly ResultArtifact[],
    now: Date,
): Record<string, string> {
    const folder = folderName(record);
    const included = RESULT_ARTIFACTS.filter(({ id }) => artifacts.includes(id));
    // Un artefacto que no se exporta no tiene conteo: `null`, no 0.
    const count = (id: ResultArtifact, value: number) => (artifacts.includes(id) ? value : null);

    const files: Record<string, string> = {
        [`${folder}/${MANIFEST_FILE}`]: toJson({
            id: record.id,
            documentName: record.documentName,
            status: record.status,
            exportedAt: now.toISOString(),
            counts: {
                userStories: count("userStories", bundle.user_stories.length),
                requirements: count("requirements", bundle.requirements.length),
                testCases: count("testCases", bundle.test_cases.length),
                clusters: count("clusters", bundle.clusters.items.length),
                unassignedRequirements: count("clusters", bundle.clusters.unassigned_requirement_ids.length),
            },
            files: included.map(({ fileName }) => fileName),
            source: "resultados-f12-01",
        }),
    };
    for (const { fileName, content } of included) files[`${folder}/${fileName}`] = toJson(content(bundle));
    return files;
}

/** Trabajo seguido antes de devolver el control al navegador. */
const WORK_SLICE_MS = 30;

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * ZIP con una carpeta por generación. Comprime archivo a archivo y cede el hilo principal cada
 * `WORK_SLICE_MS`, para no congelar la pestaña con lotes grandes. No usa la variante con Web
 * Worker de fflate: crea los workers desde `blob:` y la CSP de producción los bloquea (d-13 §13).
 */
export async function buildResultsZip(
    items: readonly ResultsExportItem[],
    artifacts: readonly ResultArtifact[],
    now: Date,
    signal?: AbortSignal,
): Promise<Blob> {
    const { strToU8, Zip, ZipDeflate } = await import("fflate");
    const chunks: BlobPart[] = [];
    let failure: Error | null = null;
    const zip = new Zip((error, chunk) => {
        if (error) failure = error;
        else chunks.push(chunk as Uint8Array<ArrayBuffer>);
    });

    let sliceStart = performance.now();
    for (const item of items) {
        for (const [path, content] of Object.entries(resultsFiles(item, artifacts, now))) {
            const entry = new ZipDeflate(path);
            zip.add(entry);
            entry.push(strToU8(content), true);
            if (performance.now() - sliceStart >= WORK_SLICE_MS) {
                await nextTask();
                sliceStart = performance.now();
            }
            signal?.throwIfAborted();
        }
    }
    zip.end();
    if (failure) throw failure;
    return new Blob(chunks, { type: "application/zip" });
}
