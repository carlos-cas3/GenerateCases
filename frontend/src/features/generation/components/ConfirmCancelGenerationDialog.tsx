import { useId, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { isApiError } from "@/shared/api";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import { generationService } from "../services/generationService";
import type { Generation } from "../types";

/** Aviso que muestra la vista cuando el backend ya respondió. */
export interface CancelOutcome {
    severity: "success" | "warning";
    message: string;
}

export interface ConfirmCancelGenerationDialogProps {
    open: boolean;
    /** Generación a cancelar. Se conserva al cerrar para no vaciar la animación. */
    generation: Pick<Generation, "id" | "documentName"> | null;
    onClose: () => void;
    /** El backend aceptó la cancelación o la generación ya había terminado: cerrar, avisar y recargar. */
    onSettled: (outcome: CancelOutcome) => void;
}

/** La generación ya no puede cancelarse (terminó o se eliminó): reintentar no serviría. */
const isNoLongerActive = (error: unknown) =>
    isApiError(error) && (error.code === "GENERATION_NOT_ACTIVE" || error.code === "GENERATION_NOT_FOUND");

type ConfirmFormProps = Omit<ConfirmCancelGenerationDialogProps, "open" | "generation"> & {
    generation: Pick<Generation, "id" | "documentName">;
    titleId: string;
    descriptionId: string;
    isCancelling: boolean;
    onCancellingChange: (isCancelling: boolean) => void;
};

/** Contenido del diálogo. Se desmonta al cerrarlo: cada apertura empieza sin errores anteriores. */
function ConfirmForm({
    generation,
    onClose,
    onSettled,
    titleId,
    descriptionId,
    isCancelling,
    onCancellingChange,
}: ConfirmFormProps) {
    const [hasError, setHasError] = useState(false);

    const confirm = async () => {
        onCancellingChange(true);
        setHasError(false);
        try {
            await generationService.cancelGeneration(generation.id);
            onSettled({
                severity: "success",
                message: "Cancelación solicitada. La generación se detendrá al terminar la etapa o llamada en curso.",
            });
        } catch (error) {
            if (isNoLongerActive(error))
                onSettled({ severity: "warning", message: "La generación ya no está en curso." });
            else setHasError(true);
        } finally {
            onCancellingChange(false);
        }
    };

    return (
        <>
            <DialogTitle id={titleId}>¿Cancelar esta generación?</DialogTitle>
            <DialogContent>
                <DialogContentText id={descriptionId} component="div">
                    <Box component="strong" sx={{ color: "text.primary", overflowWrap: "anywhere" }}>
                        {generation.documentName}
                    </Box>
                    <Box component="p" sx={{ mt: 1, mb: 0 }}>
                        Se detendrá el pipeline al terminar la etapa o llamada en curso; se conservarán los resultados
                        ya generados y la generación quedará como Cancelada.
                    </Box>
                </DialogContentText>
                {hasError && (
                    <Alert severity="error" variant="outlined" sx={{ mt: 2 }}>
                        No se pudo cancelar. Inténtalo nuevamente.
                    </Alert>
                )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
                <Button onClick={onClose} disabled={isCancelling} color="inherit" autoFocus>
                    Volver
                </Button>
                <Button
                    onClick={() => void confirm()}
                    disabled={isCancelling}
                    variant="contained"
                    color="error"
                    startIcon={isCancelling ? <CircularProgress size={16} color="inherit" /> : undefined}
                >
                    Cancelar generación
                </Button>
            </DialogActions>
        </>
    );
}

/** Confirmación de cancelación. La comparten el Historial de generaciones y el pipeline. */
export function ConfirmCancelGenerationDialog({
    open,
    generation,
    onClose,
    onSettled,
}: ConfirmCancelGenerationDialogProps) {
    const titleId = useId();
    const descriptionId = useId();
    const [isCancelling, setIsCancelling] = useState(false);

    return (
        <Dialog
            open={open && generation !== null}
            onClose={isCancelling ? undefined : onClose}
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            maxWidth="xs"
            fullWidth
            slotProps={{ backdrop: { sx: DIALOG_BACKDROP_SX }, paper: { sx: DIALOG_PAPER_SX } }}
        >
            {generation && (
                <ConfirmForm
                    generation={generation}
                    onClose={onClose}
                    onSettled={onSettled}
                    titleId={titleId}
                    descriptionId={descriptionId}
                    isCancelling={isCancelling}
                    onCancellingChange={setIsCancelling}
                />
            )}
        </Dialog>
    );
}
