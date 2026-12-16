import { useId } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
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
import { FILE_TYPE_LABEL, PREVIEW_TEXT_LIMIT } from "../constants";
import { useDocumentPreview } from "../hooks/useDocumentPreview";
import type { PreviewState } from "../hooks/useDocumentPreview";
import type { DocumentRecord } from "../types";
import { DocumentTypeIcon } from "./DocumentTypeIcon";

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

const TRUNCATED_NOTICE = `Vista previa truncada a los primeros ${PREVIEW_TEXT_LIMIT.toLocaleString("es")} caracteres; descarga el archivo para verlo completo.`;

function PreviewBody({ state, document, onRetry }: { state: PreviewState; document: DocumentRecord; onRetry: () => void }) {
    if (state.status === "loading") {
        return (
            <Box
                aria-busy="true"
                sx={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1.5 }}
            >
                <CircularProgress size={28} />
                <Typography variant="body2" color="text.secondary">
                    Cargando vista previa…
                </Typography>
            </Box>
        );
    }

    if (state.status === "error") {
        return (
            <Alert
                severity="error"
                variant="outlined"
                role="alert"
                action={
                    state.retryable && (
                        <Button color="inherit" size="small" onClick={onRetry}>
                            Reintentar
                        </Button>
                    )
                }
            >
                {state.message}
            </Alert>
        );
    }

    const { content } = state;
    if (content.kind === "pdf") {
        return (
            <Box
                component="iframe"
                title={`Vista previa de ${document.filename}`}
                src={content.url}
                sx={{ flex: 1, width: "100%", minHeight: "60vh", border: 0, borderRadius: 1, bgcolor: "grey.100" }}
            />
        );
    }

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, minHeight: 0 }}>
            {content.extracted && (
                <Typography variant="caption" color="text.secondary">
                    Vista previa de texto (sin formato, tablas ni imágenes).
                </Typography>
            )}
            {content.truncated && (
                <Alert severity="info" variant="outlined">
                    {TRUNCATED_NOTICE}
                </Alert>
            )}
            {content.text.trim() === "" ? (
                <Typography variant="body2" color="text.secondary">
                    {content.extracted ? "El documento no tiene texto en sus párrafos." : "El archivo está vacío."}
                </Typography>
            ) : (
                <Box
                    component="pre"
                    tabIndex={0}
                    aria-label={`Contenido de ${document.filename}`}
                    sx={{
                        m: 0,
                        p: 2,
                        borderRadius: 1,
                        bgcolor: "grey.50",
                        border: 1,
                        borderColor: "divider",
                        fontFamily: "monospace",
                        fontSize: 13,
                        lineHeight: 1.55,
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                        userSelect: "text",
                    }}
                >
                    {content.text}
                </Box>
            )}
        </Box>
    );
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
                        <PreviewBody state={state} document={document} onRetry={retry} />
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
