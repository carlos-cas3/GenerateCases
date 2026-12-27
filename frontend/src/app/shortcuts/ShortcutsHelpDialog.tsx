import { Fragment, useId } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import { PreferenceSwitch } from "@/shared/preferences/PreferenceSwitch";
import { SHORTCUTS, type ShortcutDefinition, type ShortcutGroup } from "./shortcuts";

const GROUPS: ShortcutGroup[] = ["Navegación", "Ayuda", "Búsqueda"];

function Kbd({ children }: { children: string }) {
    return (
        <Box
            component="kbd"
            sx={{
                px: 0.75,
                py: 0.25,
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 1,
                bgcolor: "action.hover",
                fontFamily: "monospace",
                fontSize: "0.8125rem",
            }}
        >
            {children}
        </Box>
    );
}

/** Una combinación («Alt + 1») o varias alternativas («? o Ctrl/Cmd + /»). */
function Keys({ keys }: { keys: string[][] }) {
    return keys.map((combination, index) => (
        <Fragment key={combination.join("+")}>
            {index > 0 && " o "}
            {combination.map((key, position) => (
                <Fragment key={key}>
                    {position > 0 && " + "}
                    <Kbd>{key}</Kbd>
                </Fragment>
            ))}
        </Fragment>
    ));
}

function ShortcutRow({ shortcut }: { shortcut: ShortcutDefinition }) {
    return (
        <Box
            component="li"
            sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, py: 0.75 }}
        >
            <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2">{shortcut.description}</Typography>
                {shortcut.note && (
                    <Typography variant="caption" color="text.secondary">
                        {shortcut.note}
                    </Typography>
                )}
            </Box>
            <Typography component="span" variant="body2" sx={{ flexShrink: 0 }}>
                <Keys keys={shortcut.keys} />
            </Typography>
        </Box>
    );
}

export interface ShortcutsHelpDialogProps {
    open: boolean;
    onClose: () => void;
    shortcutsEnabled: boolean;
    onShortcutsChange: (enabled: boolean) => void;
}

/** Panel «Atajos de teclado»: la lista sale del catálogo y el interruptor los apaga en este navegador. */
export function ShortcutsHelpDialog({
    open,
    onClose,
    shortcutsEnabled,
    onShortcutsChange,
}: ShortcutsHelpDialogProps) {
    const id = useId();
    return (
        <Dialog
            open={open}
            onClose={onClose}
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-description`}
            maxWidth="sm"
            fullWidth
            slotProps={{ backdrop: { sx: DIALOG_BACKDROP_SX }, paper: { sx: DIALOG_PAPER_SX } }}
        >
            <DialogTitle id={`${id}-title`}>Atajos de teclado</DialogTitle>
            <DialogContent>
                <Stack spacing={2}>
                    <Typography id={`${id}-description`} variant="body2" color="text.secondary">
                        Pulsa <Kbd>?</Kbd> en cualquier momento para abrir esta ayuda.
                    </Typography>
                    {GROUPS.map((group) => (
                        <Box component="section" key={group} aria-labelledby={`${id}-${group}`}>
                            <Typography id={`${id}-${group}`} variant="subtitle2" component="h3">
                                {group}
                            </Typography>
                            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
                                {SHORTCUTS.filter((shortcut) => shortcut.group === group).map((shortcut) => (
                                    <ShortcutRow key={shortcut.id} shortcut={shortcut} />
                                ))}
                            </Box>
                        </Box>
                    ))}
                    <Divider />
                    <PreferenceSwitch
                        label="Atajos de la página"
                        checked={shortcutsEnabled}
                        onChange={onShortcutsChange}
                        stateText={{ on: "Activados", off: "Desactivados" }}
                        description={
                            shortcutsEnabled
                                ? "Se aplica a todo el sitio en este navegador."
                                : "Ninguna tecla de esta lista responde. El botón de teclado de la barra superior sigue abriendo este panel para volver a activarlos."
                        }
                    />
                    <Box component="section" aria-labelledby={`${id}-vimium`}>
                        <Typography id={`${id}-vimium`} variant="subtitle2" component="h3">
                            Con Vimium
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            La extensión se queda con <Kbd>?</Kbd> y <Kbd>/</Kbd>. Usa <Kbd>Ctrl/Cmd</Kbd> +{" "}
                            <Kbd>/</Kbd> y <Kbd>Alt</Kbd> + <Kbd>/</Kbd>, o añade este sitio a «Excluded URLs» en
                            las opciones de Vimium.
                        </Typography>
                    </Box>
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} autoFocus>
                    Cerrar
                </Button>
            </DialogActions>
        </Dialog>
    );
}
