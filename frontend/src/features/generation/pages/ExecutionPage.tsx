import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Snackbar from "@mui/material/Snackbar";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import AssessmentOutlinedIcon from "@mui/icons-material/AssessmentOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SyncProblemRoundedIcon from "@mui/icons-material/SyncProblemRounded";
import { BackButton } from "@/shared/components/BackButton";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { ConfirmCancelGenerationDialog } from "../components/ConfirmCancelGenerationDialog";
import type { CancelOutcome } from "../components/ConfirmCancelGenerationDialog";
import { GenerationDownloadDialog } from "../components/GenerationDownloadDialog";
import { GenerationNavigation } from "../components/GenerationNavigation";
import type { GenerationNavigationProps } from "../components/GenerationNavigation";
import { StageDetailDialog } from "../components/StageDetailDialog";
import { StageRail } from "../components/StageRail";
import { useExecutionProgress } from "../hooks/useExecutionProgress";
import { formatDuration, isActiveStatus, isCancelling } from "../services/generationMappers";
import type { ExecutionStage, Generation } from "../types";
import type { StageBlockId } from "../utils/stageDetail";
import { stageProgress } from "../utils/stageProgress";

export interface ExecutionPageProps {
    /** Identificador de la generación (viene de la ruta `/generations/:executionId`). */
    executionId: string;
    /** Navegación entre las filas del Historial; ausente si se abrió sin tabla. */
    tableNavigation?: GenerationNavigationProps;
    /** Vuelve al «Historial de generaciones». */
    onBack: () => void;
    /** Abre la ficha de resultados de esta ejecución (la app decide la ruta). */
    onViewResults: () => void;
}

const PAGE_SX = { py: { xs: 3, md: 5 } } as const;
const BACK_LABEL = "Volver al historial de generaciones";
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

/** Acciones de la generación: ver resultados (solo si terminó), descargar y cancelar (solo en curso). */
function GenerationActions({
    generation,
    onViewResults,
    onDownload,
    onCancel,
}: {
    generation: Generation;
    onViewResults: () => void;
    onDownload: () => void;
    onCancel: () => void;
}) {
    const isActive = isActiveStatus(generation.status);
    const cancelling = isCancelling(generation);
    return (
        <Box
            role="group"
            aria-label="Acciones de la generación"
            sx={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 1, ml: "auto" }}
        >
            {!isActive && (
                <Button variant="outlined" startIcon={<AssessmentOutlinedIcon />} onClick={onViewResults}>
                    Ver resultados
                </Button>
            )}
            <Tooltip title="Descargar configuración y resultados" describeChild>
                <Button variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={onDownload}>
                    Descargar
                </Button>
            </Tooltip>
            <Tooltip
                title={isActive ? "" : "Solo disponible mientras la generación está en curso"}
                describeChild
            >
                {/* Un botón deshabilitado no emite eventos: el span sostiene el tooltip. */}
                <span>
                    <Button
                        variant="outlined"
                        color="error"
                        startIcon={
                            cancelling ? <CircularProgress size={16} color="inherit" /> : <CloseRoundedIcon />
                        }
                        disabled={!isActive || cancelling}
                        onClick={onCancel}
                    >
                        {cancelling ? "Cancelando…" : "Cancelar"}
                    </Button>
                </span>
            </Tooltip>
        </Box>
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

const bandColor = (status: Generation["status"]) => {
    if (status === "failed") return "error";
    if (status === "completed") return "success";
    return status === "cancelled" ? "inherit" : "primary";
};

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
                color={bandColor(status)}
                aria-label="Progreso general"
                sx={{ height: 8, borderRadius: 4, bgcolor: "divider", color: "text.secondary" }}
            />
            {status === "completed" && <SummaryChips generation={generation} />}
            {status === "failed" && (
                <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, mt: 1.5 }}>
                    <Typography variant="body2" sx={{ color: "error.main" }}>
                        {failedStage
                            ? `Falló en «${failedStage.title}»`
                            : // Caída sin etapa fallida (p. ej. reinicio del servidor): el motivo solo está aquí.
                              (generation.errorMessage ?? "La generación falló.")}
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

/** Cabecera: volver, título de la generación, estado de conexión y acciones. */
function ExecutionHeader({
    generation,
    isFirstLoad,
    progress,
    duration,
    onBack,
    onViewResults,
    onDownload,
    onCancel,
}: Readonly<{
    generation: Generation | null;
    isFirstLoad: boolean;
    progress: ReturnType<typeof useExecutionProgress>;
    duration?: string;
    onBack: () => void;
    onViewResults: () => void;
    onDownload: () => void;
    onCancel: () => void;
}>) {
    return (
        <Box
            component="header"
            sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, mb: 3, minWidth: 0 }}
        >
            <BackButton onBack={onBack} label={BACK_LABEL} />
            <Box sx={{ minWidth: 0, flex: "1 1 14rem" }}>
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
                            Generación · creada {formatDateTime(generation.createdAt)}
                            {generation.semanticGrouping ? " · con agrupación semántica" : " · sin agrupación semántica"}
                        </Typography>
                    </>
                ) : (
                    <>
                        <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                            {isFirstLoad ? <Skeleton width="40%" /> : "Generación"}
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
                    {isCancelling(generation) ? (
                        <StatusChip status="cancelled" label="Cancelando…" />
                    ) : (
                        <StatusChip status={generation.status} />
                    )}
                </Box>
            )}
            {generation && (
                <GenerationActions
                    generation={generation}
                    onViewResults={onViewResults}
                    onDownload={onDownload}
                    onCancel={onCancel}
                />
            )}
        </Box>
    );
}

/** Banda de avance, carril de etapas y paso a otra generación, o el esqueleto en la primera carga. */
function ProgressSection({
    generation,
    stages,
    isFirstLoad,
    failedStage,
    tableNavigation,
    onOpenStage,
}: Readonly<{
    generation: Generation | null;
    stages: ExecutionStage[];
    isFirstLoad: boolean;
    failedStage?: ExecutionStage;
    tableNavigation?: GenerationNavigationProps;
    onOpenStage: (stageId: string, initialTab?: StageBlockId) => void;
}>) {
    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {generation ? (
                <ProgressBand generation={generation} failedStage={failedStage} onOpenStage={onOpenStage} />
            ) : isFirstLoad ? (
                <Skeleton variant="rounded" height={56} sx={{ borderRadius: "14px" }} />
            ) : null}
            {(generation || isFirstLoad) && (
                <StageRail stages={stages} isLoading={isFirstLoad} onSelectStage={(stageId) => onOpenStage(stageId)} />
            )}
            {generation && tableNavigation && <GenerationNavigation {...tableNavigation} />}
        </Box>
    );
}

/**
 * Seguimiento en vivo de una generación: cabecera, banda de avance, carril horizontal p1→pN y
 * detalle por etapa en un diálogo (el carril nunca crece en alto: sin scroll vertical en escritorio).
 */
export function ExecutionPage({ executionId, tableNavigation, onBack, onViewResults }: Readonly<ExecutionPageProps>) {
    const [goneMessage, setGoneMessage] = useState<string>();
    const [selectedStageId, setSelectedStageId] = useState<string>();
    const [initialTab, setInitialTab] = useState<StageBlockId>();
    const [dialogOpen, setDialogOpen] = useState(false);

    const handleGone = useCallback((message: string) => setGoneMessage(message), []);
    const progress = useExecutionProgress(executionId, handleGone);

    // `reload()` vacía los datos mientras llega la respuesta; se conserva el último estado para que la
    // vista no vuelva al esqueleto (ni pierda las acciones) al recargar tras cancelar.
    const [lastGeneration, setLastGeneration] = useState<Generation | null>(null);
    if (progress.generation && progress.generation !== lastGeneration) setLastGeneration(progress.generation);
    const generation = progress.generation ?? lastGeneration;

    const [downloadOpen, setDownloadOpen] = useState(false);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [notice, setNotice] = useState<CancelOutcome | null>(null);

    const stages = generation?.stages ?? [];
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
                    title="Generación no disponible"
                    message={goneMessage}
                    action={
                        <Button variant="contained" startIcon={<ArrowBackRoundedIcon />} onClick={onBack}>
                            Volver al historial de generaciones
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
                    <BackButton onBack={onBack} label={BACK_LABEL} />
                </Box>
                <EmptyState
                    icon={<CloudOffRoundedIcon aria-hidden />}
                    title="No se pudo cargar la generación"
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
            <ExecutionHeader
                generation={generation}
                isFirstLoad={isFirstLoad}
                progress={progress}
                duration={duration}
                onBack={onBack}
                onViewResults={onViewResults}
                onDownload={() => setDownloadOpen(true)}
                onCancel={() => setCancelOpen(true)}
            />

            <ProgressSection
                generation={generation}
                stages={stages}
                isFirstLoad={isFirstLoad}
                failedStage={failedStage}
                tableNavigation={tableNavigation}
                onOpenStage={openStage}
            />

            <StageDetailDialog
                open={dialogOpen}
                stage={selectedStage}
                position={selectedIndex + 1}
                total={stages.length}
                semanticGrouping={generation?.semanticGrouping ?? true}
                initialTab={initialTab}
                onClose={() => setDialogOpen(false)}
            />

            <GenerationDownloadDialog
                open={downloadOpen && generation !== null}
                generations={generation ? [generation] : []}
                onClose={() => setDownloadOpen(false)}
                onDownloaded={(fileName) => {
                    setDownloadOpen(false);
                    setNotice({ severity: "success", message: `Descarga iniciada: ${fileName}` });
                }}
            />

            <ConfirmCancelGenerationDialog
                open={cancelOpen}
                generation={generation}
                onClose={() => setCancelOpen(false)}
                onSettled={(outcome) => {
                    setCancelOpen(false);
                    setNotice(outcome);
                    progress.reload();
                }}
            />

            {notice && (
                <Snackbar
                    open
                    autoHideDuration={5000}
                    onClose={(_, reason) => reason !== "clickaway" && setNotice(null)}
                    anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
                >
                    <Alert severity={notice.severity} variant="filled" onClose={() => setNotice(null)}>
                        {notice.message}
                    </Alert>
                </Snackbar>
            )}
        </Container>
    );
}
