import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import type { GenerationTableRow } from "../utils/generationTableContext";

export interface GenerationNavigationProps {
    /** Fila de arriba en la tabla del Historial; sin ella, «Anterior» queda deshabilitado. */
    previous?: GenerationTableRow;
    /** Fila de abajo; sin ella, «Siguiente» queda deshabilitado. */
    next?: GenerationTableRow;
    onNavigate: (generationId: string) => void;
}

const destinationLabel = (label: string, row?: GenerationTableRow) =>
    row ? `${label}: ${row.documentName}, ${formatDateTime(row.createdAt)}` : label;

/** «Anterior» y «Siguiente» entre las filas de la tabla con la que se abrió el pipeline. */
export function GenerationNavigation({ previous, next, onNavigate }: Readonly<GenerationNavigationProps>) {
    return (
        <Box
            component="nav"
            aria-label="Navegación entre generaciones"
            sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2 }}
        >
            <Button
                variant="outlined"
                startIcon={<ArrowBackRoundedIcon />}
                disabled={!previous}
                aria-label={destinationLabel("Generación anterior", previous)}
                onClick={() => previous && onNavigate(previous.id)}
            >
                Anterior
            </Button>
            <Button
                variant="outlined"
                endIcon={<ArrowForwardRoundedIcon />}
                disabled={!next}
                aria-label={destinationLabel("Generación siguiente", next)}
                onClick={() => next && onNavigate(next.id)}
            >
                Siguiente
            </Button>
        </Box>
    );
}
