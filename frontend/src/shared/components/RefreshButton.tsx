import Button from "@mui/material/Button";
import { keyframes } from "@mui/material/styles";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

export interface RefreshButtonProps {
    /** Hay una consulta en curso (incluye la carga inicial o una recarga tras cancelar). */
    isFetching: boolean;
    /** Recarga pedida con «Actualizar»: anima el icono y la etiqueta. */
    isRefreshing: boolean;
    onRefresh: () => void;
}

const spin = keyframes({ to: { transform: "rotate(360deg)" } });

/** Botón «Actualizar» de las tablas; se usa con `useManualRefresh`. */
export function RefreshButton({ isFetching, isRefreshing, onRefresh }: RefreshButtonProps) {
    return (
        <Button
            size="medium"
            variant="outlined"
            startIcon={
                <RefreshRoundedIcon
                    sx={{
                        animation: isRefreshing ? `${spin} 0.8s linear infinite` : undefined,
                        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                    }}
                />
            }
            onClick={onRefresh}
            disabled={isFetching || isRefreshing}
            sx={{ minHeight: 42, px: 2.5 }}
        >
            {isRefreshing ? "Actualizando…" : "Actualizar"}
        </Button>
    );
}
