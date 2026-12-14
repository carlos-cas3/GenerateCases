import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SyncProblemRoundedIcon from "@mui/icons-material/SyncProblemRounded";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { StageDetailDialog } from "../components/StageDetailDialog";
import { StageRail } from "../components/StageRail";
import { useExecutionProgress } from "../hooks/useExecutionProgress";
import { formatDuration } from "../services/generationMappers";
import type { ExecutionStage, ExecutionStatus, Generation } from "../types";
import type { StageBlockId } from "../utils/stageDetail";
import { stageProgress } from "../utils/stageProgress";

export interface ExecutionPageProps {
    /** Identificador de la generación (viene de la ruta `/generation/:executionId`). */
    executionId: string;
    /** Vuelve a «Nueva generación». */
    onBack: () => void;
}

const OVERALL_LABEL: Record<ExecutionStatus, string> = {
    pending: "En espera",
    in_progress: "En ejecución",
    completed: "Completada",
    failed: "Fallida",
};

const PAGE_SX = { py: { xs: 3, md: 5 } } as const;
const BAND_SX = { p: { xs: 2, sm: 2.5 }, borderRadius: "14px", borderColor: "divider" } as const;

/** Estado de página sin ejecución que mostrar (no disponible o primera carga fallida). */
function EmptyState({
    icon,
    title,
    message,
    action,
}: {
    icon: ReactNode;
    title: string;
    message: string;
    action: ReactNode;
}) {
    return (
        <Paper
            variant="outlined"
            sx={{
                ...BAND_SX,
                p: { xs: 3, sm: 5 },
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 1.5,
                textAlign: "center",
                "& > svg": { fontSize: 40, color: "text.secondary" },
            }}
        >
            {icon}
            <Typography variant="h6" component="h1">
                {title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
                {message}
            </Typography>
            <Box sx={{ mt: 1 }}>{action}</Box>
        </Paper>
    );
}

/** Problemas de comunicación (no del pipeline): indicador compacto en la cabecera. */
function ConnectionIndicator({
    isReconnecting,
    hasData,
    error,
    onRetry,
}: {
    isReconnecting: boolean;
    /** Ya hay un estado en pantalla (en la primera carga todavía no). */
    hasData: boolean;
    error?: string;
    onRetry: () => void;
}) {
    if (isReconnecting) {
        return (
            <Tooltip title={hasData ? "Se muestra el último estado conocido." : ""} describeChild>
                <Chip
                    size="small"
                    variant="outlined"
                    color="warning"
                    role="status"
                    icon={<SyncProblemRoundedIcon />}
                    label="Reconectando…"
                />
            </Tooltip>
        );
    }
    if (!error) return null;
    return (
        <Box sx={{ display: "flex", alignItems: "center" }}>
            <Chip size="small" variant="outlined" color="error" role="status" label="Sin conexión" />
            <Tooltip title={error} describeChild>
                <IconButton size="small" aria-label="Reintentar" onClick={onRetry}>
                    <RefreshRoundedIcon fontSize="small" />
                </IconButton>
            </Tooltip>
        </Box>
    );
}

function BackButton({ onBack }: { onBack: () => void }) {
    return (
        <Tooltip title="Volver a nueva generación">
            <IconButton onClick={onBack} aria-label="Volver a nueva generación" edge="start">
                <ArrowBackRoundedIcon />
            </IconButton>
        </Tooltip>
    );
}

/** Conteos finales de la generación (solo al completar). */
function SummaryChips({ generation }: { generation: Generation }) {
    const summary = generation.summary;
    if (!summary) return null;
    const items = [
        `${summary.userStoriesCount} HU`,
        `${summary.requirementsCount} RF`,
        generation.semanticGrouping ? `${summary.clustersCount} clústeres` : "Sin agrupación semántica",
        `${summary.testCasesCount} casos de prueba`,
        `${summary.testCasesFailedUnits} unidades fallidas`,
    ];
    return (
        <Box
            component="ul"
            aria-label="Resumen de la generación"
            sx={{ m: 0, mt: 1.5, p: 0, display: "flex", flexWrap: "wrap", gap: 1 }}
        >
            {items.map((item, i) => (
                <Box component="li" key={item} sx={{ listStyle: "none" }}>
                    <Chip
                        size="small"
                        variant="outlined"
                        label={item}
                        color={i === items.length - 1 && summary.testCasesFailedUnits > 0 ? "warning" : "default"}
                    />
                </Box>
            ))}
        </Box>
    );
}

function ProgressBand({
    generation,
    failedStage,
    onOpenStage,
}: {
    generation: Generation;
    failedStage?: ExecutionStage;
    onOpenStage: (stageId: string, initialTab?: StageBlockId) => void;
}) {
    const progress = stageProgress(generation.stages);
    const status = generation.status;
    return (
        <Paper variant="outlined" sx={BAND_SX}>
            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2, mb: 0.75 }}>
                <Typography variant="caption" color="text.secondary">
                    {progress.completed} completadas
                    {progress.skipped > 0 && ` · ${progress.skipped} omitidas`} · de {progress.total} etapas
                </Typography>
                <Typography variant="caption" color="text.secondary">
                    {progress.percent}%
                </Typography>
            </Box>
            <LinearProgress
                variant="determinate"
                value={progress.percent}
                color={status === "failed" ? "error" : status === "completed" ? "success" : "primary"}
                aria-label="Progreso general"
                sx={{ height: 8, borderRadius: 4, bgcolor: "divider" }}
            />
            {status === "completed" && <SummaryChips generation={generation} />}
            {status === "failed" && (
                <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, mt: 1.5 }}>
                    <Typography variant="body2" sx={{ color: "error.main" }}>
                        {failedStage
                            ? `Falló en «${failedStage.title}»`
                            : // Caída sin etapa fallida (p. ej. reinicio del servidor): el motivo solo está aquí.
                              (generation.errorMessage ?? "La ejecución falló.")}
                    </Typography>
                    {failedStage && (
                        <Button size="small" onClick={() => onOpenStage(failedStage.id, "error")}>
                            Ver detalle
                        </Button>
                    )}
                </Box>
            )}
        </Paper>
    );
}

/**
 * Seguimiento en vivo de una generación: cabecera, banda de avance, carril horizontal p1→pN y
 * detalle por etapa en un diálogo (el carril nunca crece en alto: sin scroll vertical en escritorio).
 */
export function ExecutionPage({ executionId, onBack }: ExecutionPageProps) {
    const [goneMessage, setGoneMessage] = useState<string>();
    const [selectedStageId, setSelectedStageId] = useState<string>();
    const [initialTab, setInitialTab] = useState<StageBlockId>();
    const [dialogOpen, setDialogOpen] = useState(false);

    const handleGone = useCallback((message: string) => setGoneMessage(message), []);
    const progress = useExecutionProgress(executionId, handleGone);
    const generation = progress.generation;

    const stages = progress.stages;
    const selectedIndex = stages.findIndex((stage) => stage.id === selectedStageId);
    const selectedStage = selectedIndex >= 0 ? stages[selectedIndex] : undefined;
    const failedStage = stages.find((stage) => stage.status === "failed");

    const openStage = (stageId: string, tab?: StageBlockId) => {
        setSelectedStageId(stageId);
        setInitialTab(tab);
        setDialogOpen(true);
    };

    if (goneMessage) {
        return (
            <Container maxWidth="xl" sx={PAGE_SX}>
                <EmptyState
                    icon={<LinkOffRoundedIcon aria-hidden />}
                    title="Ejecución no disponible"
                    message={goneMessage}
                    action={
                        <Button variant="contained" startIcon={<ArrowBackRoundedIcon />} onClick={onBack}>
                            Volver a nueva generación
                        </Button>
                    }
                />
            </Container>
        );
    }

    if (progress.error && !generation) {
        return (
            <Container maxWidth="xl" sx={PAGE_SX}>
                <Box sx={{ mb: 3 }}>
                    <BackButton onBack={onBack} />
                </Box>
                <EmptyState
                    icon={<CloudOffRoundedIcon aria-hidden />}
                    title="No se pudo cargar la ejecución"
                    message={progress.error}
                    action={
                        <Button variant="contained" startIcon={<RefreshRoundedIcon />} onClick={progress.reload}>
                            Reintentar
                        </Button>
                    }
                />
            </Container>
        );
    }

    const isFirstLoad = progress.isLoading && !generation;
    const duration = generation ? formatDuration(generation.startedAt ?? null, generation.completedAt ?? null) : undefined;

    return (
        <Container maxWidth="xl" sx={PAGE_SX}>
            <Box component="header" sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 3, minWidth: 0 }}>
                <BackButton onBack={onBack} />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    {generation ? (
                        <>
                            <Typography
                                variant="h5"
                                component="h1"
                                noWrap
                                title={generation.documentName}
                                sx={{ fontWeight: 700 }}
                            >
                                {generation.documentName}
                            </Typography>
                            <Typography variant="body2" color="text.secondary" noWrap>
                                Ejecución · creada {formatDateTime(generation.createdAt)}
                                {generation.semanticGrouping ? " · con agrupación semántica" : " · sin agrupación semántica"}
                            </Typography>
                        </>
                    ) : (
                        <>
                            <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                                {isFirstLoad ? <Skeleton width="40%" /> : "Ejecución"}
                            </Typography>
                            {isFirstLoad && <Skeleton width="25%" />}
                        </>
                    )}
                </Box>
                <ConnectionIndicator
                    isReconnecting={progress.isReconnecting}
                    hasData={!!generation}
                    error={progress.error}
                    onRetry={progress.reload}
                />
                {generation && (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexShrink: 0 }}>
                        {duration && (
                            <Typography variant="body2" color="text.secondary" sx={{ display: { xs: "none", sm: "block" } }}>
                                Duración total {duration}
                            </Typography>
                        )}
                        <StatusChip status={generation.status} label={OVERALL_LABEL[generation.status]} />
                    </Box>
                )}
            </Box>

            <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {generation ? (
                    <ProgressBand generation={generation} failedStage={failedStage} onOpenStage={openStage} />
                ) : isFirstLoad ? (
                    <Skeleton variant="rounded" height={56} sx={{ borderRadius: "14px" }} />
                ) : null}

                {(generation || isFirstLoad) && (
                    <StageRail stages={stages} isLoading={isFirstLoad} onSelectStage={(stageId) => openStage(stageId)} />
                )}
            </Box>

            <StageDetailDialog
                open={dialogOpen}
                stage={selectedStage}
                position={selectedIndex + 1}
                total={stages.length}
                semanticGrouping={generation?.semanticGrouping ?? true}
                initialTab={initialTab}
                onClose={() => setDialogOpen(false)}
            />
        </Container>
    );
}
