/** Relevancia de una coincidencia de nombre: menor = más relevante. */
export const MATCH_RANK = { prefix: 0, partial: 1 } as const;
export type MatchRank = (typeof MATCH_RANK)[keyof typeof MATCH_RANK];

/** Minúsculas y sin tildes, para que "Reservas" coincida con "reservás". */
export const normalize = (value: string) =>
    value
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .trim();

/**
 * Relevancia del nombre COMPLETO (con extensión) frente a una búsqueda ya normalizada.
 * - prefijo: el nombre empieza con el texto → más relevante
 * - parcial: el texto aparece en cualquier otro punto (incluida la extensión) → después
 * - `null`: no coincide
 */
export function getMatchRank(
    documentName: string,
    normalizedQuery: string,
): MatchRank | null {
    const name = normalize(documentName);
    if (name.startsWith(normalizedQuery)) return MATCH_RANK.prefix;
    return name.includes(normalizedQuery) ? MATCH_RANK.partial : null;
}
