import { useId } from "react";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import type { ReuseOffer } from "../utils/reuseCandidate";

export interface ReuseRequirementsDialogProps {
    open: boolean;
    offer: ReuseOffer | null;
    /** «Reutilizar RF»: la generación nueva usa los mismos requisitos (solo oferta de reutilización). */
    onAccept: () => void;
    /** «Generar todo de nuevo» (reutilización) o «Generar de nuevo» (misma configuración): crea sin reutilizar. */
    onReject: () => void;
    /** «Cancelar», Escape o clic fuera: no se crea nada. */
    onCancel: () => void;
}

/**
 * Pregunta, antes de crear la generación, si se reutilizan los RF de una generación anterior del
 * mismo documento (configuración opuesta) o confirma que se quiere generar de nuevo cuando ya
 * existe una con la misma configuración. El texto y los botones dependen de `offer.kind`.
 */
export function ReuseRequirementsDialog({
    open,
    offer,
    onAccept,
    onReject,
    onCancel,
}: ReuseRequirementsDialogProps) {
    const titleId = useId();
    if (!offer) return null;

    const configuration = offer.sourceSemanticGrouping
        ? "con agrupación semántica"
        : "sin agrupación semántica";
    const isDuplicate = offer.kind === "duplicate";

    return (
        <Dialog
            open={open}
            onClose={onCancel}
            aria-labelledby={titleId}
            maxWidth="sm"
            fullWidth
            slotProps={{ backdrop: { sx: DIALOG_BACKDROP_SX }, paper: { sx: DIALOG_PAPER_SX } }}
        >
            <DialogTitle id={titleId}>
                {isDuplicate
                    ? "Ya existe una generación con esta configuración"
                    : "Reutilizar los RF de una generación anterior"}
            </DialogTitle>
            <DialogContent>
                <Stack spacing={1.5}>
                    <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                        Ya existe una generación de «{offer.documentName}» {configuration}, del{" "}
                        {formatDateTime(offer.sourceCreatedAt)}, con {offer.requirementsCount} RF.
                    </Typography>
                    {isDuplicate ? (
                        <Typography variant="body2" color="text.secondary">
                            Si generas de nuevo, P1 y P2 se ejecutan otra vez y los RF pueden ser distintos
                            de los de la generación anterior.
                        </Typography>
                    ) : (
                        <Typography variant="body2" color="text.secondary">
                            Si reutilizas esos RF, la generación nueva usará exactamente los mismos requisitos
                            funcionales y la comparación entre configuraciones será válida. Si generas todo de
                            nuevo, los RF se extraerán otra vez y pueden ser distintos.
                        </Typography>
                    )}
                </Stack>
            </DialogContent>
            <DialogActions sx={{ flexWrap: "wrap", gap: 1 }} disableSpacing>
                <Button color="inherit" onClick={onCancel} autoFocus>
                    Cancelar
                </Button>
                {isDuplicate ? (
                    <Button variant="contained" onClick={onReject}>
                        Generar de nuevo
                    </Button>
                ) : (
                    <>
                        <Button variant="outlined" onClick={onReject}>
                            Generar todo de nuevo
                        </Button>
                        <Button variant="contained" onClick={onAccept}>
                            Reutilizar RF
                        </Button>
                    </>
                )}
            </DialogActions>
        </Dialog>
    );
}
