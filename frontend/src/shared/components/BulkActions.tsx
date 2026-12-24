import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import type { SxProps, Theme } from "@mui/material/styles";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";

export interface BulkActionsProps {
    /** Filas seleccionadas: con 2+ aparecen los botones de lote; con 1+ aparece «Limpiar selección». */
    selectedCount: number;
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

/**
 * Acciones de la cabecera de una tabla: «Limpiar selección» desde 1 marcada y
 * «Descargar todo (N)» / «Eliminar todo (N)» desde 2, sobre lo seleccionado. Bajan de línea
 * alineadas a la derecha.
 */
export function BulkActions({
    selectedCount,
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
    const canBulk = selectedCount >= 2;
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
                <Button
                    size="medium"
                    variant="outlined"
                    onClick={onClearSelection}
                    sx={{ minHeight: 42, px: 2.5 }}
                >
                    Limpiar selección
                </Button>
            )}
            {canBulk && (
                <>
                    <BulkButton
                        label={`Descargar todo (${selectedCount})`}
                        icon={<FileDownloadOutlinedIcon />}
                        color="primary"
                        disabledReason={isDownloading ? "Hay una descarga en curso" : undefined}
                        onClick={onDownloadAll}
                    />
                    <BulkButton
                        label={`Eliminar todo (${selectedCount})`}
                        icon={<DeleteOutlineRoundedIcon />}
                        color="error"
                        disabledReason={isDeleting ? "Hay una eliminación en curso" : deleteBlockedReason}
                        hint={deleteHint}
                        onClick={onDeleteAll}
                    />
                </>
            )}
            {children}
        </Box>
    );
}
