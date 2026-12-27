import { createContext, useContext } from "react";

export interface ShortcutsContextValue {
    /** Preferencia «Atajos de la página»: única fuente para los atajos del sitio y la vista Ajustes. */
    shortcutsEnabled: boolean;
    setShortcutsEnabled: (enabled: boolean) => void;
    openHelp: () => void;
}

export const ShortcutsContext = createContext<ShortcutsContextValue | null>(null);

export function useShortcuts(): ShortcutsContextValue {
    const value = useContext(ShortcutsContext);
    if (!value) throw new Error("useShortcuts debe usarse dentro de <ShortcutsProvider>.");
    return value;
}
