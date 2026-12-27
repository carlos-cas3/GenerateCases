import { useCallback, useState } from "react";
import { readPreferences, writePreference, type AppPreferences } from "./preferences";

/**
 * Preferencia del navegador como estado de React: se lee al montar y se guarda al cambiarla.
 * Cada llamada tiene su propio estado: si varios controles muestran la misma preferencia, uno la lee
 * y la comparte (`ShortcutsProvider` con `shortcutsEnabled`).
 */
export function usePreference<K extends keyof AppPreferences>(
    key: K,
): [AppPreferences[K], (value: AppPreferences[K]) => void] {
    const [value, setValue] = useState(() => readPreferences()[key]);

    const update = useCallback(
        (next: AppPreferences[K]) => {
            setValue(next);
            writePreference(key, next);
        },
        [key],
    );

    return [value, update];
}
