import { useId } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { formatFileSize } from "@/shared/utils/formatFileSize";
import { FILE_TYPE_LABEL } from "../constants";
import { useDocumentPreview } from "../hooks/useDocumentPreview";
import type { DocumentRecord } from "../types";
import { DocumentTypeIcon } from "./DocumentTypeIcon";
import { PreviewBody } from "./PreviewBody";

export interface DocumentPreviewDialogProps {
    open: boolean;
    /** Documento a previsualizar; se conserva al cerrar para la animación de salida. */
    document: DocumentRecord | null;
    onClose: () => void;
    /** Descarga individual del documento (O-5); el modal se cierra después de pedirla. */
    onDownload: (document: DocumentRecord) => void;
    /** El documento ya no existe (404): quien compone recarga la lista. */
    onDocumentGone?: () => void;
    /** Ese documento se está descargando: el botón «Descargar» del pie se bloquea. */
    isDownloading?: boolean;
}

/** Modal de vista previa: texto de TXT, visor nativo para PDF y texto extraído de DOCX. */
export function DocumentPreviewDialog({
    open,
    document,
    onClose,
    onDownload,
    onDocumentGone,
    isDownloading = false,
}: DocumentPreviewDialogProps) {
    const titleId = useId();
    const { state, retry, reset } = useDocumentPreview(document, open, onDocumentGone);

    return (
        <Dialog
            open={open && !!document}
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
            {document && (
                <>
                    <DialogTitle id={titleId} sx={{ display: "flex", alignItems: "center", gap: 1.5, pb: 1 }}>
                        <DocumentTypeIcon fileType={document.fileType} />
                        <Box sx={{ minWidth: 0 }}>
                            <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 1.6 }}>
                                Vista previa
                            </Typography>
                            <Tooltip title={document.filename}>
                                <Typography
                                    variant="h6"
                                    component="span"
                                    sx={{ display: "block", fontSize: 18, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                                >
                                    {document.filename}
                                </Typography>
                            </Tooltip>
                            <Typography variant="body2" color="text.secondary">
                                {FILE_TYPE_LABEL[document.fileType]} · {formatFileSize(document.sizeBytes)} ·{" "}
                                {formatDateTime(document.uploadedAt)}
                            </Typography>
                        </Box>
                    </DialogTitle>
                    <DialogContent dividers sx={{ display: "flex", flexDirection: "column" }}>
                        <PreviewBody state={state} filename={document.filename} onRetry={retry} />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
                        <Button onClick={onClose} color="inherit">
                            Cerrar
                        </Button>
                        <Button
                            variant="contained"
                            startIcon={<FileDownloadOutlinedIcon />}
                            disabled={isDownloading}
                            onClick={() => {
                                onDownload(document);
                                onClose();
                            }}
                        >
                            Descargar
                        </Button>
                    </DialogActions>
                </>
            )}
        </Dialog>
    );
}
