import { useId } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import { formatFileSize } from "@/shared/utils/formatFileSize";
import { FILE_TYPE_LABEL, PREVIEW_TEXT_LIMIT } from "../constants";
import { localFileType, useLocalFilePreview } from "../hooks/useLocalFilePreview";
import { DocumentTypeIcon } from "./DocumentTypeIcon";
import { PreviewBody } from "./PreviewBody";

export interface LocalFilePreviewDialogProps {
    open: boolean;
    /** Archivo elegido en el equipo, aún sin subir. */
    file: File | null;
    onClose: () => void;
}

const TRUNCATED_NOTICE = `Vista previa truncada a los primeros ${PREVIEW_TEXT_LIMIT.toLocaleString("es")} caracteres; el archivo completo está en tu equipo.`;

/** Vista previa antes de subir: igual que la de Documentos, sin fecha de subida ni descarga. */
export function LocalFilePreviewDialog({ open, file, onClose }: LocalFilePreviewDialogProps) {
    const titleId = useId();
    const { state, reset } = useLocalFilePreview(file, open);

    return (
        <Dialog
            open={open && !!file}
            onClose={onClose}
            fullWidth
            maxWidth="md"
            scroll="paper"
            aria-labelledby={titleId}
            slotProps={{
                backdrop: { sx: DIALOG_BACKDROP_SX },
                paper: {
                    sx: { ...DIALOG_PAPER_SX, height: { xs: "88dvh", sm: 640 }, display: "flex", flexDirection: "column" },
                },
                transition: { onExited: reset },
            }}
        >
            {file && (
                <>
                    <DialogTitle id={titleId} sx={{ display: "flex", alignItems: "center", gap: 1.5, pb: 1 }}>
                        <DocumentTypeIcon fileType={localFileType(file)} />
                        <Box sx={{ minWidth: 0 }}>
                            <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 1.6 }}>
                                Vista previa
                            </Typography>
                            <Tooltip title={file.name}>
                                <Typography
                                    variant="h6"
                                    component="span"
                                    sx={{ display: "block", fontSize: 18, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                                >
                                    {file.name}
                                </Typography>
                            </Tooltip>
                            <Typography variant="body2" color="text.secondary">
                                {FILE_TYPE_LABEL[localFileType(file)]} · {formatFileSize(file.size)}
                            </Typography>
                        </Box>
                    </DialogTitle>
                    <DialogContent dividers sx={{ display: "flex", flexDirection: "column" }}>
                        <PreviewBody state={state} filename={file.name} truncatedNotice={TRUNCATED_NOTICE} />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
                        <Button onClick={onClose} color="inherit">
                            Cerrar
                        </Button>
                    </DialogActions>
                </>
            )}
        </Dialog>
    );
}
