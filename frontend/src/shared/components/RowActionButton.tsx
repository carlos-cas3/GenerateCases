import type { ReactNode } from "react";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";

export type RowActionColor = "default" | "primary" | "success" | "error";

export interface RowActionButtonProps {
    /** Texto del tooltip cuando está habilitado (describe la acción). */
    label: string;
    /** Nombre accesible del botón (incluye el archivo o registro). */
    ariaLabel: string;
    icon: ReactNode;
    onClick: () => void;
    disabled?: boolean;
    /** Motivo que muestra el tooltip cuando está deshabilitado (si no hay, se mantiene `label`). */
    disabledReason?: string;
    /** Verde = ver, azul = descargar, rojo = eliminar o cancelar. Al deshabilitarse, MUI lo pinta gris. */
    color?: RowActionColor;
}

/** Icono de acción de una fila de tabla, con tooltip también cuando está deshabilitado. */
export function RowActionButton({
    label,
    ariaLabel,
    icon,
    onClick,
    disabled = false,
    disabledReason,
    color,
}: RowActionButtonProps) {
    return (
        // describeChild: el tooltip describe; el nombre accesible es el aria-label (incluye el archivo).
        <Tooltip title={disabled && disabledReason ? disabledReason : label} describeChild>
            {/* El <span> permite mostrar el tooltip aunque el botón esté deshabilitado. */}
            <span>
                <IconButton size="small" color={color} aria-label={ariaLabel} disabled={disabled} onClick={onClick}>
                    {icon}
                </IconButton>
            </span>
        </Tooltip>
    );
}
