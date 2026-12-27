/**
 * Preferencias de este navegador (d-14): un único objeto JSON versionado en `localStorage`. Añadir
 * una es sumar su campo a `AppPreferences` y su valor por defecto; leer y escribir no cambian.
 * La clave de acceso NO va aquí: es un secreto y conserva la suya (`shared/api/accessToken.ts`).
 */
export interface AppPreferences {
    /** Atajos de teclado del sitio. */
    shortcutsEnabled: boolean;
}

export const DEFAULT_PREFERENCES: Readonly<AppPreferences> = {
    shortcutsEnabled: true,
};

export const PREFERENCES_STORAGE_KEY = "testgen.preferences";
const VERSION = 1;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/** Valores guardados tal cual, o `{}` si no hay, están corruptos o `localStorage` no está disponible. */
function readStoredValues(): Record<string, unknown> {
    try {
        const parsed: unknown = JSON.parse(window.localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? "null");
        return isRecord(parsed) && isRecord(parsed.values) ? parsed.values : {};
    } catch {
        return {};
    }
}

/**
 * Completa lo guardado con los valores por defecto. Se ignoran las claves desconocidas, y un valor de
 * otro tipo cae al de su campo sin perder los demás.
 */
export function mergePreferences<T extends object>(stored: Record<string, unknown>, defaults: T): T {
    const known = Object.entries(defaults).map(([key, fallback]) => {
        const value = Object.hasOwn(stored, key) ? stored[key] : undefined;
        return [key, typeof value === typeof fallback ? value : fallback];
    });
    return Object.fromEntries(known) as T;
}

export function readPreferences(): AppPreferences {
    return mergePreferences(readStoredValues(), DEFAULT_PREFERENCES);
}

/** Guarda una preferencia y conserva el resto, incluidas las que esta versión no conozca. */
export function writePreference<K extends keyof AppPreferences>(key: K, value: AppPreferences[K]): void {
    try {
        const values = { ...readStoredValues(), [key]: value };
        window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ version: VERSION, values }));
    } catch {
        // Sin `localStorage` (modo privado, cuota): la preferencia dura hasta recargar.
    }
}
