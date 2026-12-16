/**
 * Claves estables para listas sin id propio: marcadores de carga, filas de un DTO sin clave o
 * valores primitivos repetidos. Se derivan de la posición fuera del JSX para no usar el índice
 * como `key`.
 */
export interface KeyedItem<T> {
    key: string;
    item: T;
}

export function withListKeys<T>(items: readonly T[], prefix = "item"): KeyedItem<T>[] {
    return items.map((item, index) => ({ key: `${prefix}-${index}`, item }));
}

export function placeholderKeys(count: number, prefix = "placeholder"): string[] {
    return Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
}
