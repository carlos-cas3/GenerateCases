import { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import type { Generation } from "@/features/generation";
import { useAsyncData } from "@/shared/hooks/useAsyncData";
import { STATUS_LABEL } from "@/shared/components/statusConfig";
import { buildCoverageModel } from "../services/coverageModel";
import type { ResultsBundleDto } from "../services/traceabilityDto";
import { TraceabilityGraph } from "../services/traceabilityGraph";
import { fromResultsBundle, isEmptyBundle, toDataset } from "../services/traceabilityMapper";
import { traceabilityService } from "../services/traceabilityService";
import type { TraceabilityLocation, TraceabilityView } from "../types";
import { CoverageMap } from "./CoverageMap";
import { ReadingView } from "./ReadingView";
import { SearchBar } from "./SearchBar";
import { Segmented } from "./Segmented";
import "../styles/traceability.css";
import "../styles/coverage.css";

export interface TraceabilityExplorerProps {
    /** Generación final (`completed`, `failed` o `cancelled`) cuyos resultados se exploran. */
    generation: Generation;
    /** Modo y artefacto elegido; los guarda la ruta para que el enlace se pueda compartir. */
    location: TraceabilityLocation;
    onLocationChange: (location: TraceabilityLocation) => void;
}

const VIEWS: readonly { value: TraceabilityView; label: string }[] = [
    { value: "map", label: "Mapa" },
    { value: "reading", label: "Lectura" },
];

/**
 * Resultados de una generación en dos modos (d-35): «Mapa» dice qué falta y dónde se perdió;
 * «Lectura» permite comprobar el contenido. Una sola petición, y la selección se conserva al
 * cambiar de modo.
 */
export function TraceabilityExplorer({ generation, ...location }: Readonly<TraceabilityExplorerProps>) {
    const { data, isLoading, error, reload } = useAsyncData<ResultsBundleDto | null>(
        (signal) => traceabilityService.getResults(generation.id, signal),
        [generation.id],
        {
            errorMessage: "No se pudieron cargar los resultados de la generación.",
            initialData: null,
        },
    );

    if (isLoading) {
        return (
            <Box className="traceability-root" aria-busy="true">
                <Skeleton variant="rounded" sx={{ flex: 1, height: "100%", borderRadius: 3 }} />
            </Box>
        );
    }

    if (error) {
        return (
            <Alert
                severity="error"
                variant="outlined"
                action={
                    <Button color="inherit" size="small" onClick={reload}>
                        Reintentar
                    </Button>
                }
            >
                {error}
            </Alert>
        );
    }

    if (!data) return null;

    if (isEmptyBundle(fromResultsBundle(data))) {
        return (
            <Box sx={{ py: 6, textAlign: "center" }}>
                <Typography variant="h6" component="h2">
                    La generación no tiene resultados para mostrar.
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Estado: {STATUS_LABEL[generation.status]}. No se guardaron historias, requisitos,
                    clústeres ni casos de prueba.
                </Typography>
            </Box>
        );
    }

    return <Workspace generation={generation} results={data} {...location} />;
}

function Workspace({
    generation,
    results,
    location,
    onLocationChange,
}: Readonly<TraceabilityExplorerProps & { results: ResultsBundleDto }>) {
    const model = useMemo(() => buildCoverageModel(results), [results]);
    // El índice del grafo aporta la búsqueda global con la ruta de cada resultado.
    const graph = useMemo(
        () => new TraceabilityGraph(toDataset(generation, fromResultsBundle(results))),
        [generation, results],
    );

    const selected = (location.selectedId && model.byId.get(location.selectedId)) || null;
    const select = (id: string | null) =>
        onLocationChange({ ...location, selectedId: id && model.byId.has(id) ? id : null });
    const viewProps = { model, selected, completed: generation.status === "completed", onSelect: select };

    return (
        <div className="traceability-root">
            <div className="cv-header">
                <h2 title={generation.documentName}>{generation.documentName}</h2>
                <Segmented
                    label="Modo de vista"
                    options={VIEWS}
                    value={location.view}
                    onChange={(view) => onLocationChange({ ...location, view })}
                />
                <SearchBar graph={graph} onSelect={(hit) => select(hit.artifact.id)} />
            </div>
            {location.view === "map" ? <CoverageMap {...viewProps} /> : <ReadingView {...viewProps} />}
        </div>
    );
}
