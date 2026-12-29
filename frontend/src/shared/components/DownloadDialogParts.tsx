import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";

const MAX_LISTED = 5;

/** Título con icono de los modales de descarga. */
export function DownloadDialogTitle({ id, children }: Readonly<{ id: string; children: ReactNode }>) {
    return (
        <DialogTitle id={id} sx={{ display: "flex", alignItems: "center", gap: 1.5, pb: 1 }}>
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
            {children}
        </DialogTitle>
    );
}

interface DownloadTargetListProps<T> {
    items: readonly T[];
    /** Texto de cada generación. */
    renderItem: (item: T) => ReactNode;
}

/** Generaciones a descargar: las primeras cinco y cuántas quedan sin listar. */
export function DownloadTargetList<T extends { id: string }>({
    items,
    renderItem,
}: Readonly<DownloadTargetListProps<T>>) {
    const hidden = items.length - MAX_LISTED;
    return (
        <Box component="ul" aria-label="Generaciones a descargar" sx={{ mt: 0, mb: 2, pl: 2.5 }}>
            {items.slice(0, MAX_LISTED).map((item) => (
                <Typography key={item.id} component="li" variant="body2" sx={{ overflowWrap: "anywhere" }}>
                    {renderItem(item)}
                </Typography>
            ))}
            {hidden > 0 && (
                <Typography component="li" variant="body2">
                    y {hidden} más…
                </Typography>
            )}
        </Box>
    );
}
