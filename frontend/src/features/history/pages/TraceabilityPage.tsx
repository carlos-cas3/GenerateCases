import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { useExecutionProgress } from "@/features/generation";
import { BackButton } from "@/shared/components/BackButton";
import { TRACEABILITY_LABEL } from "../constants";

export interface TraceabilityPageProps {
    /** Identificador de la ejecución (viene de la ruta). */
    executionId: string;
    onBack: () => void;
}

/**
 * Ficha «Trazabilidad de los resultados» (`/results/:id`). Por ahora queda en blanco: solo volver y
 * el título; su contenido se definirá en otro issue. Se consulta la generación únicamente para
 * distinguir carga, error de red y enlace roto (404/400).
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

    return (
        <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}>
            <Box
                component="header"
                sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 3 }}
            >
                <BackButton onBack={onBack} label="Volver a resultados" />
                <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                    {TRACEABILITY_LABEL}
                </Typography>
            </Box>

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
                        variant="h6"
                        component="h2"
                        sx={{ fontWeight: 700 }}
                    >
                        Generación no encontrada
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {goneMessage ??
                            `No existe una generación con el identificador «${executionId}».`}
                    </Typography>
                </Box>
            )}
        </Container>
    );
}
