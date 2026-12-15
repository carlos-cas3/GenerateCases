import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import { useExecutionProgress } from "@/features/generation";
import { ExecutionDetailHeader } from "../components/ExecutionDetailHeader";
import { ExecutionFailureCard } from "../components/ExecutionFailureCard";
import { TraceabilityResults } from "../components/TraceabilityResults";
import { toExecutionDetail } from "../utils/executionDetail";

export interface TraceabilityPageProps {
    /** Identificador de la ejecución (viene de la ruta). */
    executionId: string;
    onBack: () => void;
}

/**
 * Ficha de resultados de una ejecución, de solo lectura. No es el pipeline: el seguimiento por
 * etapa vive en la vista de Generación.
 */
export function TraceabilityPage({
    executionId,
    onBack,
}: TraceabilityPageProps) {
    // Mensaje cuando la ejecución no existe (404) o el enlace no es válido (400).
    const [goneMessage, setGoneMessage] = useState<string>();
    const { generation, isLoading, error, reload } = useExecutionProgress(
        executionId,
        setGoneMessage,
    );
    const detail = generation ? toExecutionDetail(generation) : null;
    const isFinished =
        generation?.status === "completed" ||
        generation?.status === "failed" ||
        generation?.status === "cancelled";

    return (
        <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}>
            <Button
                startIcon={<ArrowBackRoundedIcon />}
                onClick={onBack}
                sx={{ mb: 2 }}
            >
                Volver a resultados
            </Button>

            {isLoading && (
                <Box aria-busy="true">
                    <Skeleton variant="text" width="40%" height={40} />
                    <Skeleton variant="text" width="60%" />
                </Box>
            )}

            {error && (
                <Alert
                    severity="error"
                    variant="outlined"
                    sx={{ mb: 2.5 }}
                    action={
                        <Button color="inherit" size="small" onClick={reload}>
                            Reintentar
                        </Button>
                    }
                >
                    {error}
                </Alert>
            )}

            {!isLoading && !error && !generation && (
                <Box>
                    <Typography
                        variant="h5"
                        component="h1"
                        sx={{ fontWeight: 700 }}
                    >
                        Ejecución no encontrada
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {goneMessage ??
                            `No existe una ejecución con el identificador «${executionId}».`}
                    </Typography>
                </Box>
            )}

            {generation && detail && (
                <>
                    <ExecutionDetailHeader execution={detail} />
                    {generation.status === "failed" && (
                        <ExecutionFailureCard
                            failure={detail.failure}
                            sx={{ height: "auto", mb: 3 }}
                        />
                    )}
                    {isFinished ? (
                        <TraceabilityResults generation={generation} />
                    ) : (
                        <Alert severity="info" variant="outlined">
                            Aún no hay resultados. El seguimiento en vivo está en
                            la vista de Generación.
                        </Alert>
                    )}
                </>
            )}
        </Container>
    );
}
