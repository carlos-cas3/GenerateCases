import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";

export interface BulkActionsProps {
    /** Filas sobre las que actúan «Descargar todo» y «Eliminar todo»; con 0 quedan deshabilitados. */
    targetCount: number;
    selectedCount: number;
    /** Texto del conteo de la selección: «1 seleccionada» / «2 seleccionadas». */
    selectedLabel: { one: string; many: string };
    onClearSelection: () => void;
    onDownloadAll: () => void;
    onDeleteAll: () => void;
    /** Hay una descarga en curso: «Descargar todo» queda deshabilitado. */
    isDownloading?: boolean;
    /** Hay un borrado en curso: «Eliminar todo» queda deshabilitado. */
    isDeleting?: boolean;
    /** Motivo propio de la vista para deshabilitar «Eliminar todo». */
    deleteBlockedReason?: string;
    /** Aclaración de «Eliminar todo» cuando está habilitado. */
    deleteHint?: string;
    /** Controles propios de la vista, al final. */
    children?: ReactNode;
    sx?: SxProps<Theme>;
}

/** Con motivo, el botón queda deshabilitado y el tooltip lo explica. */
function BulkButton({
    label,
    icon,
    color,
    disabledReason,
    hint = "",
    onClick,
}: Readonly<{
    label: string;
    icon: ReactNode;
    color: "primary" | "error";
    disabledReason?: string;
    hint?: string;
    onClick: () => void;
}>) {
    return (
        <Tooltip title={disabledReason ?? hint} describeChild>
            {/* El <span> permite mostrar el tooltip aunque el botón esté deshabilitado. */}
            <span>
                <Button
                    size="medium"
                    variant="outlined"
                    color={color}
                    startIcon={icon}
                    disabled={disabledReason !== undefined}
                    onClick={onClick}
                    sx={{ minHeight: 42, px: 2.5 }}
                >
                    {label}
                </Button>
            </span>
        </Tooltip>
    );
}

function blockedReason(targetCount: number, verb: string, busyReason?: string): string | undefined {
    return targetCount === 0 ? `No hay filas para ${verb}` : busyReason;
}

/**
 * Acciones de lote de la cabecera de una tabla: conteo de la selección, «Limpiar selección»,
 * «Descargar todo (N)» y «Eliminar todo (N)». Bajan de línea alineadas a la derecha.
 */
export function BulkActions({
    targetCount,
    selectedCount,
    selectedLabel,
    onClearSelection,
    onDownloadAll,
    onDeleteAll,
    isDownloading = false,
    isDeleting = false,
    deleteBlockedReason,
    deleteHint,
    children,
    sx,
}: Readonly<BulkActionsProps>) {
    return (
        <Box
            sx={[
                {
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 1.5,
                },
                ...(Array.isArray(sx) ? sx : [sx]),
            ]}
        >
            {selectedCount > 0 && (
                <>
                    <Typography variant="body2" color="text.secondary" aria-live="polite">
                        {selectedCount} {selectedCount === 1 ? selectedLabel.one : selectedLabel.many}
                    </Typography>
                    <Button size="small" onClick={onClearSelection}>
                        Limpiar selección
                    </Button>
                </>
            )}
            <BulkButton
                label={`Descargar todo (${targetCount})`}
                icon={<FileDownloadOutlinedIcon />}
                color="primary"
                disabledReason={blockedReason(
                    targetCount,
                    "descargar",
                    isDownloading ? "Hay una descarga en curso" : undefined,
                )}
                onClick={onDownloadAll}
            />
            <BulkButton
                label={`Eliminar todo (${targetCount})`}
                icon={<DeleteOutlineRoundedIcon />}
                color="error"
                disabledReason={blockedReason(
                    targetCount,
                    "eliminar",
                    isDeleting ? "Hay una eliminación en curso" : deleteBlockedReason,
                )}
                hint={deleteHint}
                onClick={onDeleteAll}
            />
            {children}
        </Box>
    );
}
