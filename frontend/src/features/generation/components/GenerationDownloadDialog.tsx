import { useId, useMemo, useState } from "react";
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
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { useGenerationDownload } from "../hooks/useGenerationDownload";
import type { Generation } from "../types";
import { CONFIG_SECTION, exportSectionCounts, exportSections, hasMixedReach } from "../utils/generationExport";

const MAX_LISTED = 5;

export interface GenerationDownloadDialogProps {
    open: boolean;
    /** Generaciones a descargar (1 o varias, en un solo ZIP). */
    generations: Generation[];
    onClose: () => void;
    /** El archivo ya se guardó; quien abre el modal lo cierra y avisa. */
    onDownloaded: (fileName: string) => void;
}

type DownloadFormProps = Omit<GenerationDownloadDialogProps, "open"> & {
    titleId: string;
    download: ReturnType<typeof useGenerationDownload>["download"];
    isDownloading: boolean;
};

/**
 * Contenido del modal. Se desmonta al cerrarlo: cada apertura empieza con «Todo» marcado sobre las
 * secciones disponibles (configuración + etapas alcanzadas).
 */
function DownloadForm({
    generations,
    onClose,
    onDownloaded,
    titleId,
    download,
    isDownloading,
}: DownloadFormProps) {
    const sections = exportSections(generations);
    // Cobertura por sección: «X/Y» solo en las etapas que no tienen todas las seleccionadas.
    const counts = useMemo(() => exportSectionCounts(generations), [generations]);
    const total = generations.length;
    const coverage = (id: string) =>
        id !== CONFIG_SECTION && counts[id] < total ? `${counts[id]}/${total}` : undefined;
    const [excludedIds, setExcludedIds] = useState<string[]>([]);
    const [hasError, setHasError] = useState(false);

    const includedIds = sections.map(({ id }) => id).filter((id) => !excludedIds.includes(id));
    const allIncluded = includedIds.length === sections.length;
    const hidden = generations.length - MAX_LISTED;

    const toggleSection = (id: string) =>
        setExcludedIds((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));

    const confirm = async () => {
        setHasError(false);
        const result = await download(generations, includedIds);
        if (result.ok) onDownloaded(result.fileName);
        else if (result.reason === "error") setHasError(true);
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
                {generations.length === 1 ? "Descargar generación" : `Descargar ${generations.length} generaciones`}
            </DialogTitle>

            <DialogContent>
                <Box component="ul" aria-label="Generaciones a descargar" sx={{ mt: 0, mb: 2, pl: 2.5 }}>
                    {generations.slice(0, MAX_LISTED).map(({ id, documentName, createdAt }) => (
                        <Typography key={id} component="li" variant="body2" sx={{ overflowWrap: "anywhere" }}>
                            {documentName}{" "}
                            <Typography component="span" variant="caption" color="text.secondary">
                                {formatDateTime(createdAt)}
                            </Typography>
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
                    <FormControlLabel
                        label="Todo"
                        disabled={isDownloading}
                        control={
                            <Checkbox
                                size="small"
                                autoFocus
                                checked={allIncluded}
                                indeterminate={!allIncluded && includedIds.length > 0}
                                onChange={() => setExcludedIds(allIncluded ? sections.map(({ id }) => id) : [])}
                            />
                        }
                    />
                    <Box sx={{ display: "flex", flexDirection: "column", pl: 3 }}>
                        {sections.map(({ id, label }) => {
                            const count = coverage(id);
                            return (
                                <FormControlLabel
                                    key={id}
                                    label={
                                        <Typography variant="body2">
                                            {label}
                                            {count && (
                                                <Typography
                                                    component="span"
                                                    title={`Incluida en ${counts[id]} de ${total} generaciones`}
                                                    sx={{
                                                        ml: 1,
                                                        fontSize: 12,
                                                        color: "text.secondary",
                                                        fontVariantNumeric: "tabular-nums",
                                                    }}
                                                >
                                                    {count}
                                                </Typography>
                                            )}
                                        </Typography>
                                    }
                                    disabled={isDownloading}
                                    control={
                                        <Checkbox
                                            size="small"
                                            checked={includedIds.includes(id)}
                                            onChange={() => toggleSection(id)}
                                        />
                                    }
                                />
                            );
                        })}
                    </Box>
                </Box>

                <Typography variant="caption" component="p" color="text.secondary" sx={{ mt: 1.5 }}>
                    Solo se ofrecen las etapas hasta donde llegó cada generación; las etapas en espera quedan fuera
                    del ZIP.
                    {hasMixedReach(generations) &&
                        " Las generaciones elegidas llegaron a etapas distintas: cada carpeta incluye solo las suyas." +
                            " Junto a una etapa, X/Y indica cuántas generaciones de la selección la incluyen."}
                </Typography>
                <Typography variant="caption" component="p" color="text.secondary" sx={{ mt: 0.5 }}>
                    Incluye el resumen y los datos agregados de cada etapa; no las listas de historias, requisitos,
                    clústeres ni casos de prueba.
                </Typography>

                {hasError && (
                    <Alert severity="error" variant="outlined" sx={{ mt: 2 }}>
                        No se pudo preparar la descarga. Inténtalo nuevamente.
                    </Alert>
                )}
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
                <Button onClick={onClose} disabled={isDownloading} color="inherit">
                    Cancelar
                </Button>
                <Button
                    onClick={() => void confirm()}
                    disabled={isDownloading || includedIds.length === 0}
                    variant="contained"
                    startIcon={isDownloading ? <CircularProgress size={16} color="inherit" /> : undefined}
                >
                    {isDownloading ? "Preparando ZIP…" : "Descargar ZIP"}
                </Button>
            </DialogActions>
        </>
    );
}

/** Elige qué secciones descargar. Lo comparten el Historial de generaciones y el pipeline. */
export function GenerationDownloadDialog({ open, onClose, ...form }: GenerationDownloadDialogProps) {
    const titleId = useId();
    const { download, isDownloading } = useGenerationDownload();

    return (
        <Dialog
            open={open}
            onClose={isDownloading ? undefined : onClose}
            aria-labelledby={titleId}
            maxWidth="sm"
            fullWidth
            slotProps={{ backdrop: { sx: DIALOG_BACKDROP_SX }, paper: { sx: DIALOG_PAPER_SX } }}
        >
            <DownloadForm
                {...form}
                onClose={onClose}
                titleId={titleId}
                download={download}
                isDownloading={isDownloading}
            />
        </Dialog>
    );
}
