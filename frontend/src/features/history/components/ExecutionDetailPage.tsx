import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import { ExecutionPipeline, useExecutionProgress } from "@/features/generation";
import { ExecutionDetailHeader } from "../components/ExecutionDetailHeader";
import { ExecutionFailureCard } from "../components/ExecutionFailureCard";
import { toExecutionDetail } from "../utils/executionDetail";

export interface ExecutionDetailPageProps {
    /** Identificador de la ejecución (viene de la ruta). */
    executionId: string;
    /** Ruta actual, para mostrarla junto al identificador. */
    routePath: string;
    onBack: () => void;
}

/** Bloque «no existe / enlace no válido»: la consulta al backend descartó el identificador. */
function NotFoundExecution({
    executionId,
    routePath,
    message,
}: {
    executionId: string;
    routePath: string;
    message?: string;
}) {
    return (
        <Box>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                Ejecución no encontrada
            </Typography>
            <Typography variant="body2" color="text.secondary">
                {message ??
                    `No existe una ejecución con el identificador «${executionId}».`}
            </Typography>
            <Typography
                variant="body2"
                color="text.secondary"
                sx={{ fontFamily: "monospace" }}
            >
                Ruta: {routePath}
            </Typography>
        </Box>
    );
}

/**
 * Detalle de una ejecución: cabecera con sus datos y el pipeline real consultado al
 * backend (con polling mientras esté en cola o en ejecución).
 */
export function ExecutionDetailPage({
    executionId,
    routePath,
    onBack,
}: ExecutionDetailPageProps) {
    // Mensaje del backend cuando la ejecución no existe (404) o el enlace no es válido (400).
    const [goneMessage, setGoneMessage] = useState<string>();
    const progress = useExecutionProgress(executionId, setGoneMessage);
    const generation = progress.generation;
    const detail = generation ? toExecutionDetail(generation) : null;

    return (
        <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}>
            <Button
                startIcon={<ArrowBackRoundedIcon />}
                onClick={onBack}
                sx={{ mb: 2 }}
            >
                Volver al historial
            </Button>

            {progress.isLoading ? (
                <Box aria-busy="true">
                    <Skeleton variant="text" width="40%" height={40} />
                    <Skeleton variant="text" width="60%" />
                </Box>
            ) : goneMessage ? (
                <NotFoundExecution
                    executionId={executionId}
                    routePath={routePath}
                    message={goneMessage}
                />
            ) : progress.error && !generation ? (
                <Alert
                    severity="error"
                    variant="outlined"
                    action={
                        <Button
                            color="inherit"
                            size="small"
                            onClick={progress.reload}
                        >
                            Reintentar
                        </Button>
                    }
                >
                    {progress.error}
                </Alert>
            ) : !detail ? (
                <NotFoundExecution
                    executionId={executionId}
                    routePath={routePath}
                />
            ) : (
                <>
                    <ExecutionDetailHeader
                        execution={detail}
                        routePath={routePath}
                    />
                    {generation?.status === "pending" && (
                        <Alert severity="info" variant="outlined" sx={{ mb: 2.5 }}>
                            Esta ejecución está en cola y comenzará cuando
                            termine la que está en proceso.
                        </Alert>
                    )}
                    {generation?.status === "failed" && (
                        <ExecutionFailureCard
                            failure={detail.failure}
                            sx={{ mb: 2.5 }}
                        />
                    )}
                    <ExecutionPipeline
                        generation={generation}
                        errorMessage={progress.error}
                        isReconnecting={progress.isReconnecting}
                        onRetry={progress.reload}
                    />
                </>
            )}
        </Container>
    );
}
