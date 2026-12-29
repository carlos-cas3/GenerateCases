/** Peticiones en vuelo por defecto y tope (d-13, D-6). */
export const DEFAULT_POOL_SIZE = 4;
export const MAX_POOL_SIZE = 6;

export interface PoolOptions {
    /** Tareas a la vez; se limita a 1…`MAX_POOL_SIZE` y al número de elementos. */
    size?: number;
    /** Al abortarla no se lanza nada más y se abortan las tareas en vuelo. */
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
}

/**
 * Ejecuta `task` sobre cada elemento con ventana deslizante: en cuanto termina una entra la
 * siguiente. Devuelve los resultados en el orden de `items`. Ante el primer fallo no lanza nada
 * más, aborta las que están en vuelo y rechaza con ese error.
 */
export async function runPool<T, R>(
    items: readonly T[],
    task: (item: T, signal: AbortSignal) => Promise<R>,
    { size = DEFAULT_POOL_SIZE, signal, onProgress }: PoolOptions = {},
): Promise<R[]> {
    signal?.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    signal?.addEventListener("abort", abort);

    const results = new Array<R>(items.length);
    let next = 0;
    let done = 0;

    const lane = async () => {
        while (next < items.length) {
            controller.signal.throwIfAborted();
            const index = next;
            next += 1;
            try {
                results[index] = await task(items[index], controller.signal);
            } catch (error) {
                controller.abort(error);
                throw error;
            }
            controller.signal.throwIfAborted();
            done += 1;
            onProgress?.(done, items.length);
        }
    };

    try {
        const lanes = Math.min(Math.max(size, 1), MAX_POOL_SIZE, items.length);
        await Promise.all(Array.from({ length: lanes }, lane));
        return results;
    } finally {
        signal?.removeEventListener("abort", abort);
    }
}
