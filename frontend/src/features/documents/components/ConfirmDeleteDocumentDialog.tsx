import { useId } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import type { DocumentRecord } from "../types";

const MAX_LISTED = 5;

/** Error del último intento, mostrado dentro del diálogo (el 409 del backend incluido). */
export interface DeleteDialogError {
    /** Resumen: el mensaje del backend con un solo fallido; «K de N…» con varios. */
    message: string;
    /** Con varios fallidos: «nombre: motivo» por documento. */
    details?: string[];
    /** Algún fallo fue un 409 `DOCUMENT_IN_USE`: se añade la ayuda para resolverlo. */
    inUse?: boolean;
}

export interface ConfirmDeleteDocumentDialogProps {
    open: boolean;
    /** Documentos a eliminar. 1 → se muestra el nombre; 2 o más → la cantidad y la lista. */
    items: DocumentRecord[];
    isDeleting?: boolean;
    error?: DeleteDialogError;
    onCancel: () => void;
    onConfirm: () => void;
}

export function ConfirmDeleteDocumentDialog({
    open,
    items,
    isDeleting = false,
    error,
    onCancel,
    onConfirm,
}: ConfirmDeleteDocumentDialogProps) {
    const titleId = useId();
    const descriptionId = useId();
    const isSingle = items.length === 1;
    const hidden = items.length - MAX_LISTED;

    return (
        <Dialog
            open={open}
            onClose={isDeleting ? undefined : onCancel}
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            maxWidth="xs"
            fullWidth
            slotProps={{
                backdrop: { sx: DIALOG_BACKDROP_SX },
                paper: { sx: DIALOG_PAPER_SX },
            }}
        >
            <DialogTitle id={titleId} sx={{ display: "flex", alignItems: "center", gap: 1.5, pb: 1 }}>
                <Box
                    aria-hidden
                    sx={{
                        display: "grid",
                        placeItems: "center",
                        width: 40,
                        height: 40,
                        borderRadius: "50%",
                        bgcolor: "color-mix(in srgb, var(--mui-palette-error-main) 12%, white)",
                        color: "error.main",
                        flexShrink: 0,
                    }}
                >
                    <WarningAmberRoundedIcon />
                </Box>
                {isSingle ? "Eliminar documento" : "Eliminar documentos"}
            </DialogTitle>

            <DialogContent>
                <DialogContentText id={descriptionId} component="div" sx={{ color: "text.secondary" }}>
                    {isSingle ? (
                        <>
                            ¿Deseas eliminar el documento{" "}
                            <Box component="strong" sx={{ color: "text.primary", wordBreak: "break-all" }}>
                                «{items[0]?.filename}»
                            </Box>
                            ?
                        </>
                    ) : (
                        <>
                            ¿Deseas eliminar{" "}
                            <Box component="strong" sx={{ color: "text.primary" }}>
                                {items.length} documentos
                            </Box>{" "}
                            seleccionados?
                            <Box component="ul" sx={{ mt: 1, mb: 0, pl: 2.5 }}>
                                {items.slice(0, MAX_LISTED).map((item) => (
                                    <li key={item.id} style={{ wordBreak: "break-all" }}>
                                        {item.filename}
                                    </li>
                                ))}
                                {hidden > 0 && <li>y {hidden} más…</li>}
                            </Box>
                        </>
                    )}{" "}
                    Esta acción no se puede deshacer.
                </DialogContentText>
                {error && (
                    <Alert severity="error" variant="outlined" sx={{ mt: 2 }} role="alert">
                        {error.message}
                        {error.details && error.details.length > 0 && (
                            <Box component="ul" sx={{ mt: 0.5, mb: 0, pl: 2.5 }}>
                                {error.details.map((detail) => (
                                    <li key={detail} style={{ wordBreak: "break-word" }}>
                                        {detail}
                                    </li>
                                ))}
                            </Box>
                        )}
                        {error.inUse && (
                            <Box sx={{ mt: 1 }}>
                                Para eliminar un documento con generaciones, elimina primero sus
                                generaciones en Resultados.
                            </Box>
                        )}
                    </Alert>
                )}
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
                <Button onClick={onCancel} disabled={isDeleting} color="inherit" autoFocus>
                    Cancelar
                </Button>
                <Button
                    onClick={onConfirm}
                    disabled={isDeleting}
                    color="error"
                    variant="contained"
                    startIcon={isDeleting ? <CircularProgress size={16} color="inherit" /> : undefined}
                >
                    {isDeleting ? "Eliminando…" : isSingle ? "Eliminar" : `Eliminar (${items.length})`}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
