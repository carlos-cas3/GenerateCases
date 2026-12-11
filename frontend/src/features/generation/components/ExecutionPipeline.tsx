import type { SxProps, Theme } from "@mui/material/styles";
import { ExecutionProgressCard } from "./ExecutionProgressCard";
import type { Generation } from "../types";

export interface ExecutionPipelineProps {
    /** Generación ya consultada; quien la muestra decide cuándo refrescarla. */
    generation: Generation | null;
    /** Error al CONSULTAR la generación (comunicación), no un fallo de la ejecución. */
    errorMessage?: string;
    /** El seguimiento perdió la conexión y está reintentando; se muestran los últimos datos conocidos. */
    isReconnecting?: boolean;
    onRetry?: () => void;
    sx?: SxProps<Theme>;
}

/**
 * Pipeline de una ejecución concreta: presenta la generación con la card de progreso.
 * La consulta (y su polling mientras esté activa) la hace quien tiene el identificador.
 */
export function ExecutionPipeline({
    generation,
    errorMessage,
    isReconnecting = false,
    onRetry,
    sx,
}: ExecutionPipelineProps) {
    return (
        <ExecutionProgressCard
            status={generation?.status}
            stages={generation?.stages ?? []}
            failureMessage={generation?.errorMessage}
            isLoading={false}
            errorMessage={errorMessage}
            isReconnecting={isReconnecting}
            onRetry={onRetry}
            sx={sx}
        />
    );
}
