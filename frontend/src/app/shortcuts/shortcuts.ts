/**
 * Atajos de teclado de la SPA (d-14): catálogo único y reglas puras. De aquí salen tanto el listener
 * (`ShortcutsProvider`) como el panel de ayuda, para que la ayuda diga siempre lo que hace el teclado.
 */
import { NAV_ITEMS } from "../navigation";
import { ROUTES } from "../paths";

export type ShortcutGroup = "Navegación" | "Ayuda" | "Búsqueda" | "Vista" | "Tablas";

/** Lo que se lee de un `KeyboardEvent`. */
export type ShortcutKeyEvent = Pick<
    KeyboardEvent,
    "key" | "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey"
>;

export type ShortcutAction =
    | { type: "navigate"; to: string }
    | { type: "toggle-help" }
    | { type: "focus-search" }
    /** La ejecuta la vista que lo registra con `usePageShortcut`; sin ella montada no hace nada. */
    | { type: "page" };

export interface ShortcutDefinition {
    id: string;
    group: ShortcutGroup;
    description: string;
    /** Teclas tal como se muestran en la ayuda; cada combinación alternativa es una lista. */
    keys: string[][];
    /** Dónde aplica, si no es en todo el sitio. */
    note?: string;
    matches: (event: ShortcutKeyEvent) => boolean;
    action: ShortcutAction;
}

export const TRACEABILITY_SEARCH_SHORTCUT = "traceability-search";
export const GENERATION_UPLOAD_SHORTCUT = "generation-upload";
export const GENERATION_TOGGLE_GROUPING_SHORTCUT = "generation-toggle-grouping";
export const GENERATION_SUBMIT_SHORTCUT = "generation-submit";
export const GENERATION_OPEN_RECENT_1_SHORTCUT = "generation-open-recent-1";
export const GENERATION_OPEN_RECENT_2_SHORTCUT = "generation-open-recent-2";
export const GENERATION_OPEN_RECENT_3_SHORTCUT = "generation-open-recent-3";
export const TABLE_NEXT_ROW_SHORTCUT = "table-next-row";
export const TABLE_PREV_ROW_SHORTCUT = "table-prev-row";

/** Marca del campo que enfoca `Alt+/` en cada vista. */
export const SEARCH_FIELD_SELECTOR = "[data-shortcut-search]";

// Los modificadores son exactos: AltGr llega como Ctrl+Alt en Windows y no debe activar `Alt+…`.
const onlyAlt = (event: ShortcutKeyEvent) => event.altKey && !event.ctrlKey && !event.metaKey;

/** `Alt` + tecla por posición física (`code`): no depende de la distribución del teclado. */
const altCode = (code: string) => (event: ShortcutKeyEvent) =>
    onlyAlt(event) && !event.shiftKey && event.code === code;

const altDigit = (digit: number) => altCode(`Digit${digit}`);

const altArrow = (key: "ArrowDown" | "ArrowUp") => (event: ShortcutKeyEvent) =>
    onlyAlt(event) && !event.shiftKey && event.key === key;

/**
 * `/` con Alt: por carácter o por posición, porque en macOS Option cambia el carácter (`÷`). Admite
 * Shift: en los teclados en español `/` es Shift+7.
 */
const isAltSlash = (event: ShortcutKeyEvent) =>
    onlyAlt(event) && (event.key === "/" || event.code === "Slash");

/**
 * `/` con Ctrl/Cmd: solo por carácter. En los teclados en español la posición `Slash` lleva `-`, y
 * `Ctrl+-` es el zoom del navegador. Con Shift, en un teclado inglés el carácter es `?`.
 */
const isCtrlSlash = (event: ShortcutKeyEvent) =>
    (event.ctrlKey || event.metaKey) && !event.altKey && (event.key === "/" || event.key === "?");

const hasNoModifier = (event: ShortcutKeyEvent) => !event.ctrlKey && !event.metaKey && !event.altKey;

const DESTINATIONS = [
    ...NAV_ITEMS.flatMap(({ label, href }) => (href ? [{ label, href }] : [])),
    { label: "Ajustes", href: ROUTES.settings }, // botón aparte del topbar, fuera de NAV_ITEMS
];

const TABLES_NOTE = "Historial de generaciones, Resultados y Documentos";

export const SHORTCUTS: readonly ShortcutDefinition[] = [
    ...DESTINATIONS.map(({ label, href }, index): ShortcutDefinition => ({
        id: `go-${href}`,
        group: "Navegación",
        description: `Ir a ${label}`,
        keys: [["Alt", String(index + 1)]],
        matches: altDigit(index + 1),
        action: { type: "navigate", to: href },
    })),
    {
        id: "help",
        group: "Ayuda",
        description: "Abrir o cerrar esta ayuda",
        keys: [["?"], ["Ctrl/Cmd", "/"]],
        matches: (event) => isCtrlSlash(event) || (event.key === "?" && hasNoModifier(event)),
        action: { type: "toggle-help" },
    },
    {
        id: "focus-search",
        group: "Búsqueda",
        description: "Ir a la búsqueda de la vista",
        keys: [["Alt", "/"]],
        note: "Historial de generaciones, Resultados, Documentos y Trazabilidad",
        matches: isAltSlash,
        action: { type: "focus-search" },
    },
    {
        id: TRACEABILITY_SEARCH_SHORTCUT,
        group: "Búsqueda",
        description: "Ir a la búsqueda global de artefactos",
        keys: [["/"]],
        note: "Solo en Trazabilidad",
        matches: (event) => event.key === "/" && hasNoModifier(event),
        action: { type: "page" },
    },
    {
        id: GENERATION_UPLOAD_SHORTCUT,
        group: "Vista",
        description: "Abrir el selector de documento",
        keys: [["Alt", "U"]],
        note: "Nueva generación; con un archivo elegido, lo reemplaza",
        matches: altCode("KeyU"),
        action: { type: "page" },
    },
    {
        id: GENERATION_TOGGLE_GROUPING_SHORTCUT,
        group: "Vista",
        description: "Activar o desactivar la agrupación semántica",
        keys: [["Alt", "A"]],
        note: "Nueva generación",
        matches: altCode("KeyA"),
        action: { type: "page" },
    },
    {
        id: GENERATION_SUBMIT_SHORTCUT,
        group: "Vista",
        description: "Pulsar «Generar casos de prueba»",
        keys: [["Alt", "G"]],
        note: "Nueva generación; solo si el botón está habilitado",
        matches: altCode("KeyG"),
        action: { type: "page" },
    },
    // Siguen la serie de dígitos de la navegación (`Alt+1…5`).
    ...[
        GENERATION_OPEN_RECENT_1_SHORTCUT,
        GENERATION_OPEN_RECENT_2_SHORTCUT,
        GENERATION_OPEN_RECENT_3_SHORTCUT,
    ].map((id, index): ShortcutDefinition => ({
        id,
        group: "Vista",
        description: `Abrir la ${index + 1}.ª generación reciente`,
        keys: [["Alt", String(index + 6)]],
        note: "Nueva generación; si existe",
        matches: altDigit(index + 6),
        action: { type: "page" },
    })),
    {
        id: TABLE_NEXT_ROW_SHORTCUT,
        group: "Tablas",
        description: "Mover el foco a la fila siguiente",
        keys: [["Alt", "↓"]],
        note: TABLES_NOTE,
        matches: altArrow("ArrowDown"),
        action: { type: "page" },
    },
    {
        id: TABLE_PREV_ROW_SHORTCUT,
        group: "Tablas",
        description: "Mover el foco a la fila anterior",
        keys: [["Alt", "↑"]],
        note: TABLES_NOTE,
        matches: altArrow("ArrowUp"),
        action: { type: "page" },
    },
];

/** Controles `<input>` en los que no se escribe: con el foco en ellos los atajos siguen activos. */
const NON_TEXT_INPUTS = ["button", "checkbox", "file", "image", "radio", "range", "reset", "submit"];

/** ¿Es un campo de escritura (o un `select`)? Ahí ningún atajo del sitio actúa. */
export function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.includes(target.type);
    // Por atributo y no con `isContentEditable`, que jsdom no implementa.
    return target.closest('textarea, select, [contenteditable]:not([contenteditable="false"])') !== null;
}

/** ¿Hay un diálogo modal abierto? Los de MUI llevan `aria-modal` en el elemento con `role="dialog"`. */
export function hasOpenModal(root: ParentNode = document): boolean {
    return root.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

/**
 * Atajo que corresponde a una pulsación, o `undefined` si no hay que actuar: ya la manejó otro, es
 * repetición de tecla mantenida o se está escribiendo. Los modales los decide quien llama.
 */
export function resolveShortcut(event: KeyboardEvent): ShortcutDefinition | undefined {
    if (event.defaultPrevented || event.repeat) return undefined;
    if (isEditableTarget(event.target) || isEditableTarget(document.activeElement)) return undefined;
    return SHORTCUTS.find((shortcut) => shortcut.matches(event));
}

/** Enfoca la búsqueda de la vista activa. Devuelve `false` si la vista no tiene. */
export function focusPageSearch(root: ParentNode = document): boolean {
    const field = Array.from(root.querySelectorAll<HTMLElement>(SEARCH_FIELD_SELECTOR)).find(
        (element) => element.closest('[hidden], [aria-hidden="true"]') === null,
    );
    field?.focus();
    return field !== undefined;
}
