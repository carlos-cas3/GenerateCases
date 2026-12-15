import { useCallback, useMemo, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import type { Generation } from "@/features/generation";
import { isApiError } from "@/shared/api";
import { useAsyncData } from "@/shared/hooks/useAsyncData";
import { STATUS_LABEL } from "@/shared/components/statusConfig";
import { TOO_MANY_PAGES, traceabilityService } from "../services/traceabilityService";
import { isEmptyBundle, toDataset, toTestCaseDetail } from "../services/traceabilityMapper";
import { TraceabilityGraph } from "../services/traceabilityGraph";
import type { Artifact, SearchHit, TestCaseDetail } from "../types";
import { GraphView } from "./GraphView";
import { SearchBar } from "./SearchBar";
import { ArtifactDrawer } from "./ArtifactDrawer";
import { IssuesPanel } from "./IssuesPanel";
import "../styles/traceability.css";

export interface TraceabilityExplorerProps {
    /** Generación final (`completed`, `failed` o `cancelled`) cuyos resultados se exploran. */
    generation: Generation;
}

/**
 * Explorador radial de trazabilidad (d-10). Una sola carga de las listas de la API de lectura al
 * abrir; después solo se consulta la red para el detalle de un CP (cacheado en memoria).
 */
export function TraceabilityExplorer({ generation }: TraceabilityExplorerProps) {
    const { data, isLoading, error, errorCause, reload } = useAsyncData(
        (signal) => traceabilityService.getBundle(generation.id, signal),
        [generation.id],
        {
            errorMessage: "No se pudieron cargar los resultados de la generación.",
            initialData: null,
        },
    );

    // `generation` llega de la página; para una generación final ya no cambia (sin sondeo).
    const graph = useMemo(
        () => (data && !isEmptyBundle(data) ? new TraceabilityGraph(toDataset(generation, data)) : null),
        [data, generation],
    );

    if (isLoading) {
        return (
            <Box className="traceability-root" aria-busy="true" sx={{ flex: 1, minHeight: 0, display: "flex", gap: 2 }}>
                <Skeleton variant="rounded" sx={{ flex: 1, height: "100%", borderRadius: 4 }} />
            </Box>
        );
    }

    if (error) {
        const message =
            isApiError(errorCause) && errorCause.code === TOO_MANY_PAGES ? errorCause.message : error;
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
                {message}
            </Alert>
        );
    }

    if (!data) return null;

    if (!graph) {
        return (
            <Box sx={{ py: 6, textAlign: "center" }}>
                <Typography variant="h6" component="h2">
                    La generación no tiene resultados para mostrar.
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Estado: {STATUS_LABEL[generation.status]}. No se persistieron historias, requisitos,
                    clústeres ni casos de prueba.
                </Typography>
            </Box>
        );
    }

    return <Workspace key={generation.id} graph={graph} generationId={generation.id} />;
}

function Workspace({ graph, generationId }: { graph: TraceabilityGraph; generationId: string }) {
    const [focusId, setFocusId] = useState(graph.rootId);
    const [trail, setTrail] = useState<Artifact[]>(() => graph.getPath(graph.rootId));
    const [drawer, setDrawer] = useState<Artifact | null>(null);
    const [issuesOpen, setIssuesOpen] = useState(false);
    const gaps = graph.getGaps();

    // Detalle de CP: una llamada por CP y caché en memoria de la vista.
    const detailCache = useRef(new Map<string, Promise<TestCaseDetail>>());
    const loadTestCase = useCallback(
        (testCaseId: string) => {
            const cache = detailCache.current;
            let pending = cache.get(testCaseId);
            if (!pending) {
                pending = traceabilityService.getTestCase(generationId, testCaseId).then(toTestCaseDetail);
                // Un fallo no queda cacheado: «Reintentar» vuelve a pedirlo.
                pending.catch(() => cache.delete(testCaseId));
                cache.set(testCaseId, pending);
            }
            return pending;
        },
        [generationId],
    );

    const focus = (artifact: Artifact, nextTrail: (previous: Artifact[]) => Artifact[]) => {
        setFocusId(artifact.id);
        // Si el drawer está abierto, sigue al nuevo foco.
        setDrawer((previous) => (previous ? artifact : null));
        setIssuesOpen(false);
        setTrail(nextTrail);
    };

    /** Clic en un nodo o en una relación: conserva el recorrido si es hijo directo del foco. */
    const openExplore = (artifactId: string) => {
        const artifact = graph.get(artifactId);
        if (!artifact) return;
        focus(artifact, (previous) => {
            const index = previous.findIndex((item) => item.id === artifact.id);
            if (index >= 0) return previous.slice(0, index + 1);
            if (graph.isDirectChild(focusId, artifact.id) && previous.at(-1)?.id === focusId) {
                return [...previous, artifact];
            }
            return graph.getPath(artifact.id);
        });
    };

    /** Salto a un artefacto desde la ruta, el panel de huecos o «Inicio»: ruta canónica. */
    const openTrace = (artifactId: string) => {
        const artifact = graph.get(artifactId);
        if (artifact) focus(artifact, () => graph.getPath(artifact.id));
    };

    const openSearchHit = (hit: SearchHit) => focus(hit.artifact, () => hit.path);

    const openDetails = (artifactId: string) => {
        const artifact = graph.get(artifactId);
        if (!artifact) return;
        setIssuesOpen(false);
        setDrawer(artifact);
    };

    const closeDrawer = useCallback(() => setDrawer(null), []);
    const closeIssues = useCallback(() => setIssuesOpen(false), []);

    const root = graph.root;
    const counts = graph.dataset.artifacts.reduce<Record<string, number>>((acc, artifact) => {
        acc[artifact.type] = (acc[artifact.type] ?? 0) + 1;
        return acc;
    }, {});
    const countLine = [
        counts.story ? `${counts.story} HU` : null,
        counts.requirement ? `${counts.requirement} RF` : null,
        graph.dataset.clustered ? `${counts.cluster ?? 0} ${counts.cluster === 1 ? "clúster" : "clústeres"}` : "sin clústeres",
        `${counts.testcase ?? 0} CP`,
    ]
        .filter(Boolean)
        .join(" · ");

    return (
        <div className="traceability-root">
            <div className="workspace">
                <section className="stage" aria-label="Explorador de trazabilidad">
                    <div className="stage-bar">
                        <div className="stage-context">
                            <span className="stage-doc" title={root.name}>
                                {root.name}
                            </span>
                            <span className="stage-counts">{countLine}</span>
                        </div>
                        <div className="stage-actions">
                            <button
                                type="button"
                                className={`health-chip${issuesOpen ? " active" : ""}${gaps.length === 0 ? " ok" : ""}`}
                                onClick={() => {
                                    if (!issuesOpen) setDrawer(null);
                                    setIssuesOpen(!issuesOpen);
                                }}
                                aria-pressed={issuesOpen}
                                title="Ver los huecos de trazabilidad"
                            >
                                <span className="health-dot" aria-hidden="true" />
                                {gaps.length === 0
                                    ? "Trazabilidad completa"
                                    : `${gaps.length} ${gaps.length === 1 ? "hueco" : "huecos"}`}
                            </button>
                            <SearchBar graph={graph} onSelect={openSearchHit} />
                        </div>
                    </div>
                    <div className="stage-canvas">
                        <GraphView
                            graph={graph}
                            focusId={focusId}
                            trail={trail}
                            onSelect={openExplore}
                            onShowDetails={openDetails}
                            onHome={() => openTrace(graph.rootId)}
                        />
                    </div>
                </section>

                {issuesOpen ? (
                    <IssuesPanel gaps={gaps} onClose={closeIssues} onSelect={openTrace} />
                ) : (
                    drawer && (
                        <ArtifactDrawer
                            key={drawer.id}
                            artifact={drawer}
                            graph={graph}
                            onClose={closeDrawer}
                            onNavigate={openExplore}
                            onPathSelect={openTrace}
                            loadTestCase={loadTestCase}
                        />
                    )
                )}
            </div>
        </div>
    );
}
