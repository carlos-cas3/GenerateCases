import type { Generation } from "../types";

/** Qué pregunta el modal: reutilizar los RF de la configuración opuesta o avisar de otra igual. */
export type OfferKind = "reuse" | "duplicate";

/** Generación anterior hallada por contenido: lo que muestra el modal y lo que decide el arranque. */
export interface ReuseOffer {
    /** `reuse`: configuración opuesta, se pueden reutilizar sus RF; `duplicate`: misma configuración. */
    kind: OfferKind;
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

/** P2 completada y al menos un RF: sirve para reutilizar sus RF o para avisar de que ya existe. */
const isReady = (generation: Generation): boolean =>
    findP2(generation)?.status === "completed" && requirementsCount(generation) > 0;

/** Configuración opuesta a la deseada, P2 completada y al menos un RF. */
export function isReuseCandidate(generation: Generation, desiredSemanticGrouping: boolean): boolean {
    return generation.semanticGrouping !== desiredSemanticGrouping && isReady(generation);
}

/** Misma configuración que la deseada, P2 completada y al menos un RF: ya existe una generación igual. */
export function isDuplicateCandidate(generation: Generation, desiredSemanticGrouping: boolean): boolean {
    return generation.semanticGrouping === desiredSemanticGrouping && isReady(generation);
}

/** La más reciente de las elegibles (a igual fecha, la primera de la lista), o `null` si no hay. */
function latest(
    generations: Generation[],
    isCandidate: (generation: Generation, desired: boolean) => boolean,
    desiredSemanticGrouping: boolean,
): Generation | null {
    const time = ({ createdAt }: Generation) => new Date(createdAt).getTime();
    const [first] = generations
        .filter((generation) => isCandidate(generation, desiredSemanticGrouping))
        .sort((a, b) => time(b) - time(a));
    return first ?? null;
}

/** Candidata más reciente de la configuración opuesta (para reutilizar sus RF). */
export function selectReuseCandidate(
    generations: Generation[],
    desiredSemanticGrouping: boolean,
): Generation | null {
    return latest(generations, isReuseCandidate, desiredSemanticGrouping);
}

/** Candidata más reciente de la misma configuración (para avisar de que ya existe). */
export function selectDuplicateCandidate(
    generations: Generation[],
    desiredSemanticGrouping: boolean,
): Generation | null {
    return latest(generations, isDuplicateCandidate, desiredSemanticGrouping);
}
