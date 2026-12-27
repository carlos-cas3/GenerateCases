import type { Generation } from "../types";

/** Generación anterior cuyos RF se pueden reutilizar (lo que muestra el modal y lo que se envía). */
export interface ReuseOffer {
    sourceGenerationId: string;
    /** Documento ya registrado con el mismo contenido: no se vuelve a subir. */
    sourceDocumentId: string;
    sourceCreatedAt: string | Date;
    sourceSemanticGrouping: boolean;
    requirementsCount: number;
    documentName: string;
    /**
     * Generaciones que ya existían sobre ese contenido al ofrecer la reutilización: si se cancela la
     * creación, un id que no esté aquí indica que la nueva llegó a registrarse.
     */
    knownGenerationIds: string[];
}

const findP2 = (generation: Generation) => generation.stages.find(({ id }) => id === "p2");

/** RF de la generación: los del resumen o, si aún no hay, los que informó P2. */
export function requirementsCount(generation: Generation): number {
    if (generation.summary) return generation.summary.requirementsCount;
    const count = findP2(generation)?.runtimeInfo?.requirements_count;
    return typeof count === "number" && Number.isFinite(count) ? count : 0;
}

/** Configuración opuesta a la deseada, P2 completada y al menos un RF. */
export function isReuseCandidate(generation: Generation, desiredSemanticGrouping: boolean): boolean {
    return (
        generation.semanticGrouping !== desiredSemanticGrouping &&
        findP2(generation)?.status === "completed" &&
        requirementsCount(generation) > 0
    );
}

/** La candidata más reciente (a igual fecha, la primera de la lista), o `null` si no hay. */
export function selectReuseCandidate(
    generations: Generation[],
    desiredSemanticGrouping: boolean,
): Generation | null {
    const time = ({ createdAt }: Generation) => new Date(createdAt).getTime();
    const [latest] = generations
        .filter((generation) => isReuseCandidate(generation, desiredSemanticGrouping))
        .sort((a, b) => time(b) - time(a));
    return latest ?? null;
}
