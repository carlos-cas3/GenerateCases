import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import { PREVIEW_TEXT_LIMIT } from "../constants";
import type { PreviewState } from "../utils/previewTypes";

const DEFAULT_TRUNCATED_NOTICE = `Vista previa truncada a los primeros ${PREVIEW_TEXT_LIMIT.toLocaleString("es")} caracteres; descarga el archivo para verlo completo.`;

export interface PreviewBodyProps {
    state: PreviewState;
    filename: string;
    /** Sin él no se ofrece «Reintentar» (p. ej. un archivo local ilegible). */
    onRetry?: () => void;
    /** Aviso cuando el texto se cortó; por defecto, el de los documentos ya subidos. */
    truncatedNotice?: string;
}

/** Cuerpo común de las vistas previas: carga, error, PDF en el visor nativo o texto. */
export function PreviewBody({ state, filename, onRetry, truncatedNotice = DEFAULT_TRUNCATED_NOTICE }: PreviewBodyProps) {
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
                    state.retryable && onRetry && (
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
                title={`Vista previa de ${filename}`}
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
                    {truncatedNotice}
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
                    aria-label={`Contenido de ${filename}`}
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
