import { useId, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import { isApiError } from "@/shared/api";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import type { DownloadProgress, DownloadResult } from "../hooks/useDownloadExecutions";
import type { ExecutionRecord, ResultArtifact } from "../types";
import { RESULT_ARTIFACTS } from "../utils/resultsExport";

const MAX_LISTED = 5;
const ALL_ARTIFACTS = RESULT_ARTIFACTS.map(({ id }) => id);

export interface ResultsDownloadDialogProps {
    open: boolean;
    /** Generaciones cuyos resultados se descargan (1 o varias, en un solo ZIP). */
    items: ExecutionRecord[];
    download: (items: ExecutionRecord[], artifacts: ResultArtifact[]) => Promise<DownloadResult>;
    /** `null` = no hay descarga en curso. */
    progress: DownloadProgress | null;
    onClose: () => void;
    /** El archivo ya se guardó; quien abre el modal lo cierra y avisa. */
    onDownloaded: (fileName: string) => void;
}

function errorMessage(error: unknown): string {
    if (isApiError(error) && error.status === 404)
        return "Una de las generaciones ya no existe. Actualiza la lista e inténtalo nuevamente.";
    if (isApiError(error) && error.status === 0)
        return "No se pudo conectar con el servidor. No se descargó ningún archivo.";
    return "No se pudo preparar la descarga. No se descargó ningún archivo; inténtalo nuevamente.";
}

/** Contenido del modal. Se desmonta al cerrarlo: cada apertura empieza con todo marcado. */
function DownloadForm({
    items,
    download,
    progress,
    onClose,
    onDownloaded,
    titleId,
}: Omit<ResultsDownloadDialogProps, "open"> & { titleId: string }) {
    const [artifacts, setArtifacts] = useState<ResultArtifact[]>(ALL_ARTIFACTS);
    const [error, setError] = useState<string>();
    const isDownloading = progress !== null;
    const hidden = items.length - MAX_LISTED;

    const toggle = (id: ResultArtifact) =>
        setArtifacts((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));

    const confirm = async () => {
        setError(undefined);
        const result = await download(items, artifacts);
        if (result.ok) onDownloaded(result.fileName);
        else if (result.reason === "error") setError(errorMessage(result.error));
    };

    return (
        <>
            <DialogTitle id={titleId} sx={{ display: "flex", alignItems: "center", gap: 1.5, pb: 1 }}>
                <Box
                    aria-hidden
                    sx={(theme) => ({
                        display: "grid",
                        placeItems: "center",
                        width: 40,
                        height: 40,
                        borderRadius: "50%",
                        flexShrink: 0,
                        color: "primary.main",
                        bgcolor: alpha(theme.palette.primary.main, 0.1),
                    })}
                >
                    <FileDownloadOutlinedIcon />
                </Box>
                {items.length === 1 ? "Descargar resultados" : `Descargar resultados de ${items.length} generaciones`}
            </DialogTitle>

            <DialogContent>
                <Box component="ul" aria-label="Generaciones a descargar" sx={{ mt: 0, mb: 2, pl: 2.5 }}>
                    {items.slice(0, MAX_LISTED).map(({ id, documentName, clustering }) => (
                        <Typography key={id} component="li" variant="body2" sx={{ overflowWrap: "anywhere" }}>
                            {documentName} ({clustering ? "con" : "sin"} clustering)
                        </Typography>
                    ))}
                    {hidden > 0 && (
                        <Typography component="li" variant="body2">
                            y {hidden} más…
                        </Typography>
                    )}
                </Box>

                <Box
                    component="fieldset"
                    disabled={isDownloading}
                    sx={{ m: 0, p: 0, border: 0, minWidth: 0, display: "flex", flexDirection: "column" }}
                >
                    <Typography component="legend" variant="subtitle2" sx={{ p: 0 }}>
                        ¿Qué quieres descargar?
                    </Typography>
                    {RESULT_ARTIFACTS.map(({ id, label }, index) => (
                        <FormControlLabel
                            key={id}
                            label={<Typography variant="body2">{label}</Typography>}
                            disabled={isDownloading}
                            control={
                                <Checkbox
                                    size="small"
                                    autoFocus={index === 0}
                                    checked={artifacts.includes(id)}
                                    onChange={() => toggle(id)}
                                />
                            }
                        />
                    ))}
                </Box>

                <Typography variant="caption" component="p" color="text.secondary" sx={{ mt: 1.5 }}>
                    Se descarga un ZIP con una carpeta por generación y un archivo JSON por cada opción marcada.
                </Typography>

                <Typography role="status" variant="body2" sx={{ mt: progress ? 1.5 : 0 }}>
                    {progress &&
                        (progress.done < progress.total
                            ? `Generaciones leídas: ${progress.done}/${progress.total}`
                            : "Armando el archivo ZIP…")}
                </Typography>

                {error && (
                    <Alert severity="error" variant="outlined" sx={{ mt: 2 }}>
                        {error}
                    </Alert>
                )}
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
                <Button onClick={onClose} disabled={isDownloading} color="inherit">
                    Cancelar
                </Button>
                <Button
                    onClick={() => void confirm()}
                    disabled={isDownloading || artifacts.length === 0}
                    variant="contained"
                    startIcon={isDownloading ? <CircularProgress size={16} color="inherit" /> : undefined}
                >
                    {isDownloading ? "Descargando…" : "Descargar ZIP"}
                </Button>
            </DialogActions>
        </>
    );
}

/** Elige qué resultados descargar de una o varias generaciones. */
export function ResultsDownloadDialog({ open, onClose, progress, ...form }: ResultsDownloadDialogProps) {
    const titleId = useId();
    return (
        <Dialog
            open={open}
            onClose={progress ? undefined : onClose}
            aria-labelledby={titleId}
            maxWidth="sm"
            fullWidth
            slotProps={{ backdrop: { sx: DIALOG_BACKDROP_SX }, paper: { sx: DIALOG_PAPER_SX } }}
        >
            <DownloadForm {...form} progress={progress} onClose={onClose} titleId={titleId} />
        </Dialog>
    );
}
