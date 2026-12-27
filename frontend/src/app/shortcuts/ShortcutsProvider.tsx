import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { usePreference } from "@/shared/preferences/usePreference";
import { useAuth } from "../providers/authContext";
import { ShortcutsHelpDialog } from "./ShortcutsHelpDialog";
import { focusPageSearch, hasOpenModal, resolveShortcut } from "./shortcuts";
import { ShortcutsContext } from "./shortcutsContext";

/**
 * Atajos globales de la SPA: escucha el teclado, monta el panel de ayuda y comparte el interruptor
 * «Atajos de la página». Va dentro del router y de la sesión (`AppShell`); la navegación pasa por el
 * mismo `navigate` que el menú, así que el guard de acceso se aplica igual.
 */
export function ShortcutsProvider({ children }: { children: ReactNode }) {
    const navigate = useNavigate();
    const { status } = useAuth();
    const [shortcutsEnabled, setShortcutsEnabled] = usePreference("shortcutsEnabled");
    const [helpOpen, setHelpOpen] = useState(false);
    const openHelp = useCallback(() => setHelpOpen(true), []);

    useEffect(() => {
        if (!shortcutsEnabled) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            const action = resolveShortcut(event)?.action;
            // Los de vista (`page`) los atiende `usePageShortcut`.
            if (!action || action.type === "page") return;
            // Con un modal abierto no se actúa a su espalda; el panel de ayuda sí se cierra con sus teclas.
            if (hasOpenModal() && !(helpOpen && action.type === "toggle-help")) return;

            switch (action.type) {
                case "navigate":
                    if (status === "checking") return;
                    event.preventDefault();
                    void navigate(action.to);
                    break;
                case "toggle-help":
                    event.preventDefault();
                    setHelpOpen(!helpOpen);
                    break;
                case "focus-search":
                    if (focusPageSearch()) event.preventDefault();
                    break;
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [shortcutsEnabled, helpOpen, status, navigate]);

    const value = useMemo(
        () => ({ shortcutsEnabled, setShortcutsEnabled, openHelp }),
        [shortcutsEnabled, setShortcutsEnabled, openHelp],
    );

    return (
        <ShortcutsContext value={value}>
            {children}
            <ShortcutsHelpDialog
                open={helpOpen}
                onClose={() => setHelpOpen(false)}
                shortcutsEnabled={shortcutsEnabled}
                onShortcutsChange={setShortcutsEnabled}
            />
        </ShortcutsContext>
    );
}
