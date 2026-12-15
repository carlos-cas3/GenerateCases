import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";

export interface BackButtonProps {
    onBack: () => void;
    /** Tooltip y `aria-label` (p. ej. «Volver a resultados»). */
    label: string;
}

/** Control «volver» de cabecera: solo la flecha, con tooltip; va a la izquierda del H1. */
export function BackButton({ onBack, label }: BackButtonProps) {
    return (
        <Tooltip title={label}>
            <IconButton onClick={onBack} aria-label={label} edge="start">
                <ArrowBackRoundedIcon />
            </IconButton>
        </Tooltip>
    );
}
