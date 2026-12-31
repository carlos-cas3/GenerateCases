import { lazy, Suspense, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { useExecutionProgress } from "@/features/generation";
import type { TraceabilityLocation } from "@/features/traceability";
import { BackButton } from "@/shared/components/BackButton";
import { TRACEABILITY_LABEL } from "../constants";

/** El explorador va en su propio chunk: solo se descarga al abrir esta ficha. */
const TraceabilityExplorer = lazy(() =>
    import("@/features/traceability").then((module) => ({
        default: module.TraceabilityExplorer,
    })),
);

export interface TraceabilityPageProps {
    /** Identificador de la ejecución (viene de la ruta). */
    executionId: string;
    /** Modo y artefacto elegido (vienen de la ruta). */
    location: TraceabilityLocation;
    onLocationChange: (location: TraceabilityLocation) => void;
    onBack: () => void;
}

/**
 * Ficha «Trazabilidad de los resultados» (`/results/:id`): volver, título y los resultados en mapa
 * o lectura (d-35) para generaciones finales. La generación se consulta para distinguir carga, error de
 * red, enlace roto (404/400) y generaciones aún en curso. La página ocupa todo el alto disponible
 * (anclada al `main` del layout) para que cada modo tenga su propio scroll.
 */
export function TraceabilityPage({
    executionId,
    location,
    onLocationChange,
    onBack,
}: TraceabilityPageProps) {
    // Mensaje cuando la ejecución no existe (404) o el enlace no es válido (400).
    const [goneMessage, setGoneMessage] = useState<string>();
    const { generation, isLoading, error, reload } = useExecutionProgress(
        executionId,
        setGoneMessage,
    );

    const isActive =
        generation?.status === "pending" || generation?.status === "in_progress";

    return (
        <Box
            sx={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                p: { xs: 2, md: 3 },
            }}
        >
            <Box
                component="header"
                sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: { xs: 2, md: 2.5 } }}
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

            {generation && isActive && (
                <Alert severity="info" variant="outlined">
                    Aún no hay resultados. El seguimiento en vivo está en la vista de Generación.
                </Alert>
            )}

            {generation && !isActive && (
                <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
                    <Suspense
                        fallback={
                            <Skeleton
                                variant="rounded"
                                sx={{ flex: 1, height: "100%", borderRadius: 3 }}
                            />
                        }
                    >
                        <TraceabilityExplorer
                            generation={generation}
                            location={location}
                            onLocationChange={onLocationChange}
                        />
                    </Suspense>
                </Box>
            )}
        </Box>
    );
}
