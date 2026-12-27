import { useContext, useEffect, useRef } from "react";
import { hasOpenModal, resolveShortcut } from "./shortcuts";
import { ShortcutsContext } from "./shortcutsContext";

/**
 * Activa un atajo de vista del catálogo mientras el componente está montado. Aplica las mismas
 * reglas que los globales (interruptor, campos de escritura, modales, repetición). Fuera de
 * `ShortcutsProvider` el atajo funciona igual, sin interruptor.
 */
export function usePageShortcut(id: string, onTrigger: () => void): void {
    const enabled = useContext(ShortcutsContext)?.shortcutsEnabled ?? true;
    const latest = useRef(onTrigger);
    useEffect(() => {
        latest.current = onTrigger;
    });

    useEffect(() => {
        if (!enabled) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (resolveShortcut(event)?.id !== id || hasOpenModal()) return;
            event.preventDefault();
            latest.current();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [enabled, id]);
}
