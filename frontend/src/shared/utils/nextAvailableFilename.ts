/** Forma con la que se comparan los nombres: sin espacios en los extremos; distingue mayúsculas. */
const toComparable = (name: string) => name.trim();

/**
 * Devuelve `name` si no existe en `existing`; si existe, el menor `stem (k)ext` (k = 1, 2, …)
 * libre. La comparación distingue mayúsculas/minúsculas («Acta.pdf» y «acta.pdf» no chocan);
 * conserva la extensión tras el último punto y no toca el nombre si no hay colisión.
 */
export function nextAvailableFilename(name: string, existing: Iterable<string>): string {
    const taken = new Set(Array.from(existing, toComparable));
    if (!taken.has(toComparable(name))) return name;

    // Un punto inicial («.env») no separa extensión.
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : "";

    let k = 1;
    while (taken.has(toComparable(`${stem} (${k})${extension}`))) k += 1;
    return `${stem} (${k})${extension}`;
}
