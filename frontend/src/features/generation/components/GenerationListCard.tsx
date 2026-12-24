import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { keyframes } from "@mui/material/styles";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { BaseCard } from "@/shared/components/BaseCard";
import { DataTable } from "@/shared/components/DataTable";
import type { DataTableColumn } from "@/shared/components/DataTable";
import { RowActionButton } from "@/shared/components/RowActionButton";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { getActionTargets, isMultiSelection } from "@/shared/utils/selection";
import { isActiveStatus, isCancelling } from "../services/generationMappers";
import type { Generation } from "../types";
import { LIST_PAGE_SIZES } from "../utils/generationListQuery";
import { stageProgress } from "../utils/stageProgress";

export interface GenerationListCardProps {
    /** Filas de la página actual (ya filtradas y ordenadas). */
    rows: Generation[];
    /** Total de filas tras aplicar los filtros. */
    totalCount: number;
    /** Filas filtradas de todas las páginas: lo que abarcan el checkbox de cabecera y los botones de lote. */
    targetRows: Generation[];
    page: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    hasActiveFilters: boolean;
    onClearFilters: () => void;
    /** Generaciones seleccionadas, también las de otras páginas o fuera de los filtros. */
    selected: Generation[];
    onToggleSelect: (generationId: string) => void;
    /** Marca o desmarca todas las filas filtradas (`targetRows`), de todas las páginas. */
    onToggleAll: (select: boolean) => void;
    onClearSelection: () => void;
    onOpen: (generationId: string) => void;
    /** Descargar desde una fila: la fila sola o toda la selección si la fila está marcada. */
    onDownload: (generations: Generation[]) => void;
    onCancel: (generation: Generation) => void;
    /** Eliminar desde una fila: mismo criterio de destinos que Descargar. */
    onDelete: (generations: Generation[]) => void;
    /** «Eliminar todo»: la página omite las generaciones en curso y elimina las demás. */
    onDeleteAll: () => void;
    /** Hay un borrado en curso: la papelera queda deshabilitada. */
    isDeleting: boolean;
    isLoading: boolean;
    /** Hay una consulta en curso (primera carga, «Actualizar» o recarga tras cancelar). */
    isFetching: boolean;
    /** Recarga pedida con «Actualizar»: anima la tarjeta sin quitar las filas. */
    isRefreshing: boolean;
    errorMessage?: string;
    onRefresh: () => void;
    /** Reintento tras un error de carga (vuelve al esqueleto). */
    onRetry: () => void;
}

/** Con 2 o más marcadas, las acciones de a una (ver pipeline, cancelar) se bloquean, como en Resultados. */
const SINGLE_ONLY_REASON = "Disponible solo con una generación a la vez";

const spin = keyframes({ to: { transform: "rotate(360deg)" } });

const progressColor = (status: Generation["status"]) => {
    if (status === "failed") return "error";
    if (status === "completed") return "success";
    return status === "cancelled" ? "inherit" : "primary";
};

/**
 * X de «Cancelar»: siempre por fila; activa solo mientras la generación está en curso, no se ha
 * pedido cancelar y no hay varias filas marcadas.
 */
function CancelAction({
    generation,
    rowLabel,
    multiSelection,
    onCancel,
}: {
    generation: Generation;
    rowLabel: string;
    multiSelection: boolean;
    onCancel: () => void;
}) {
    const cancelling = isCancelling(generation);
    const isActive = isActiveStatus(generation.status);
    const disabledReason = cancelling
        ? "Cancelando…"
        : multiSelection
          ? SINGLE_ONLY_REASON
          : "Solo disponible mientras la generación está en curso";
    return (
        <RowActionButton
            label="Cancelar generación"
            color="error"
            ariaLabel={`${cancelling ? "Cancelando" : "Cancelar"} la generación de ${rowLabel}`}
            icon={
                cancelling ? (
                    <CircularProgress size={16} color="inherit" sx={{ m: "2px" }} />
                ) : (
                    <CloseRoundedIcon fontSize="small" />
                )
            }
            disabled={!isActive || cancelling || multiSelection}
            disabledReason={disabledReason}
            onClick={onCancel}
        />
    );
}

/** Por qué no se puede eliminar el conjunto (generaciones aún activas, incluida «Cancelando…»). */
function deleteBlockedReason(targets: Generation[]): string | undefined {
    if (!targets.some(({ status }) => isActiveStatus(status))) return undefined;
    return targets.length > 1
        ? "Incluye generaciones en curso"
        : "Solo disponible cuando la generación ha terminado";
}

/** «Eliminar todo» omite las generaciones en curso: lo explica antes de pulsar. */
function skippedActiveHint(finished: number, active: number): string {
    const deleted = finished === 1 ? "Se eliminará la terminada" : `Se eliminarán las ${finished} terminadas`;
    const skipped = active === 1 ? "se omitirá la que está en curso" : `se omitirán las ${active} en curso`;
    return `${deleted}; ${skipped}`;
}

const getRowLabel = (generation: Generation) =>
    `${generation.documentName}, ${formatDateTime(generation.createdAt)}`;

const COLUMNS: DataTableColumn<Generation>[] = [
    {
        key: "document",
        header: "Documento",
        cellSx: { maxWidth: 280 },
        cell: (generation) => (
            <Typography variant="body2" noWrap title={generation.documentName} sx={{ fontWeight: 600 }}>
                {generation.documentName}
            </Typography>
        ),
    },
    {
        key: "date",
        header: "Fecha",
        cellSx: { whiteSpace: "nowrap" },
        cell: (generation) => formatDateTime(generation.createdAt),
    },
    {
        key: "status",
        header: "Estado",
        cell: (generation) => (
            <>
                <StatusChip status={generation.status} />
                {isCancelling(generation) && (
                    <Typography variant="caption" component="p" color="text.secondary" sx={{ m: 0, mt: 0.5 }}>
                        Cancelando…
                    </Typography>
                )}
            </>
        ),
    },
    {
        key: "progress",
        header: "Progreso",
        cell: (generation) => {
            const { percent } = stageProgress(generation.stages);
            return (
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <LinearProgress
                        variant="determinate"
                        value={percent}
                        color={progressColor(generation.status)}
                        aria-label={`Progreso de ${generation.documentName}`}
                        sx={{ width: 72, height: 6, borderRadius: 3, bgcolor: "divider", color: "text.secondary" }}
                    />
                    <Typography variant="caption" color="text.secondary">
                        {percent} %
                    </Typography>
                </Box>
            );
        },
    },
    {
        key: "clustering",
        header: "Clustering",
        cell: (generation) => (
            <Tooltip title="Agrupación semántica">
                <Chip
                    size="small"
                    label={generation.semanticGrouping ? "Sí" : "No"}
                    color={generation.semanticGrouping ? "primary" : "default"}
                    variant={generation.semanticGrouping ? "filled" : "outlined"}
                    sx={{ minWidth: 44 }}
                />
            </Tooltip>
        ),
    },
];

/** Botón de lote de la cabecera, con el estilo de «Actualizar» de Historial. Con motivo, queda deshabilitado. */
function BulkButton({
    label,
    icon,
    color,
    disabledReason,
    hint = "",
    onClick,
}: {
    label: string;
    icon: ReactNode;
    color: "primary" | "error";
    disabledReason?: string;
    /** Aclaración cuando está habilitado. */
    hint?: string;
    onClick: () => void;
}) {
    return (
        <Tooltip title={disabledReason ?? hint} describeChild>
            {/* El <span> permite mostrar el tooltip aunque el botón esté deshabilitado. */}
            <span>
                <Button
                    size="medium"
                    variant="outlined"
                    color={color}
                    startIcon={icon}
                    disabled={disabledReason !== undefined}
                    onClick={onClick}
                    sx={{ minHeight: 42, px: 2.5 }}
                >
                    {label}
                </Button>
            </span>
        </Tooltip>
    );
}

/**
 * Cabecera en dos bloques: texto a la izquierda y, a la derecha, el conteo de la selección,
 * «Limpiar selección», los botones de lote y «Actualizar» (siempre el último).
 */
function ListHeader({
    isFetching,
    isRefreshing,
    onRefresh,
    selectedCount,
    onClearSelection,
    targets,
    isDeleting,
    onDownload,
    onDeleteAll,
}: Pick<
    GenerationListCardProps,
    "isFetching" | "isRefreshing" | "onRefresh" | "onClearSelection" | "isDeleting" | "onDownload" | "onDeleteAll"
> & {
    selectedCount: number;
    /** Filas sobre las que actúan los botones de lote. */
    targets: Generation[];
}) {
    const activeCount = targets.filter(({ status }) => isActiveStatus(status)).length;
    const finishedCount = targets.length - activeCount;
    let deleteAllBlocked: string | undefined;
    if (targets.length === 0) deleteAllBlocked = "No hay filas para eliminar";
    else if (isDeleting) deleteAllBlocked = "Hay una eliminación en curso";
    else if (finishedCount === 0) deleteAllBlocked = "Todas las generaciones están en curso";

    return (
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
            <Box sx={{ flex: "1 1 14rem", minWidth: 0 }}>
                <Typography variant="h6" component="h2">
                    Generaciones
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Se muestran hasta 100 generaciones, de la más reciente a la más antigua.
                </Typography>
            </Box>
            <Box
                sx={{
                    // Puede encogerse hasta el ancho de la tarjeta: así sus controles bajan de línea
                    // (alineados a la derecha) en vez de desbordarla en anchos estrechos.
                    flex: "0 1 auto",
                    minWidth: 0,
                    ml: "auto",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 1.5,
                }}
            >
                {selectedCount > 0 && (
                    <>
                        <Typography variant="body2" color="text.secondary" aria-live="polite">
                            {selectedCount} {selectedCount === 1 ? "seleccionada" : "seleccionadas"}
                        </Typography>
                        <Button size="small" onClick={onClearSelection}>
                            Limpiar selección
                        </Button>
                    </>
                )}
                <BulkButton
                    label={`Descargar todo (${targets.length})`}
                    icon={<FileDownloadOutlinedIcon />}
                    color="primary"
                    disabledReason={targets.length === 0 ? "No hay filas para descargar" : undefined}
                    onClick={() => onDownload(targets)}
                />
                <BulkButton
                    label={`Eliminar todo (${targets.length})`}
                    icon={<DeleteOutlineRoundedIcon />}
                    color="error"
                    disabledReason={deleteAllBlocked}
                    hint={activeCount > 0 ? skippedActiveHint(finishedCount, activeCount) : undefined}
                    onClick={onDeleteAll}
                />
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
            </Box>
        </Box>
    );
}

/** Tabla de generaciones con sus estados (carga, vacío, error) y la paginación. */
export function GenerationListCard({
    rows,
    totalCount,
    targetRows,
    page,
    pageSize,
    onPageChange,
    onPageSizeChange,
    hasActiveFilters,
    onClearFilters,
    selected,
    onToggleSelect,
    onToggleAll,
    onClearSelection,
    onOpen,
    onDownload,
    onCancel,
    onDelete,
    onDeleteAll,
    isDeleting,
    isLoading,
    isFetching,
    isRefreshing,
    errorMessage,
    onRefresh,
    onRetry,
}: GenerationListCardProps) {
    const isEmpty = !isLoading && rows.length === 0;
    const multiSelection = isMultiSelection(selected);

    // Cargando o con error la tabla no muestra filas: tampoco hay nada sobre lo que actuar en lote.
    const targets = isLoading || errorMessage ? [] : targetRows;
    const selectedIds = new Set(selected.map(({ id }) => id));
    const selectedInTargets = targets.filter(({ id }) => selectedIds.has(id)).length;
    const allSelected = targets.length > 0 && selectedInTargets === targets.length;

    const renderActions = (generation: Generation) => {
        const rowLabel = getRowLabel(generation);
        const actionTargets = getActionTargets(generation, selected);
        const isBatch = actionTargets.length > 1;
        const deleteBlocked = deleteBlockedReason(actionTargets);
        return (
            <>
                <RowActionButton
                    label="Ver pipeline"
                    color="success"
                    ariaLabel={`Ver pipeline de ${rowLabel}`}
                    icon={<VisibilityOutlinedIcon fontSize="small" />}
                    disabled={multiSelection}
                    disabledReason={SINGLE_ONLY_REASON}
                    onClick={() => onOpen(generation.id)}
                />
                <RowActionButton
                    label={
                        isBatch
                            ? `Descargar ${actionTargets.length} seleccionadas`
                            : "Descargar configuración y resultados"
                    }
                    color="primary"
                    ariaLabel={
                        isBatch
                            ? `Descargar las ${actionTargets.length} generaciones seleccionadas`
                            : `Descargar configuración y resultados de ${rowLabel}`
                    }
                    icon={<FileDownloadOutlinedIcon fontSize="small" />}
                    onClick={() => onDownload(actionTargets)}
                />
                <CancelAction
                    generation={generation}
                    rowLabel={rowLabel}
                    multiSelection={multiSelection}
                    onCancel={() => onCancel(generation)}
                />
                <RowActionButton
                    label={
                        isDeleting ? "Eliminando…" : isBatch ? `Eliminar ${actionTargets.length} seleccionadas` : "Eliminar"
                    }
                    color="error"
                    ariaLabel={
                        isBatch
                            ? `Eliminar las ${actionTargets.length} generaciones seleccionadas`
                            : `Eliminar la generación de ${rowLabel}`
                    }
                    icon={<DeleteOutlineRoundedIcon fontSize="small" />}
                    disabled={deleteBlocked !== undefined || isDeleting}
                    disabledReason={deleteBlocked}
                    onClick={() => onDelete(actionTargets)}
                />
            </>
        );
    };

    return (
        <BaseCard
            ariaLabel="Generaciones"
            header={
                <ListHeader
                    isFetching={isFetching}
                    isRefreshing={isRefreshing}
                    onRefresh={onRefresh}
                    selectedCount={selected.length}
                    onClearSelection={onClearSelection}
                    targets={targets}
                    isDeleting={isDeleting}
                    onDownload={onDownload}
                    onDeleteAll={onDeleteAll}
                />
            }
            sx={{ height: "auto" }}
        >
            {/* Alto reservado: la barra aparece y desaparece sin mover la tabla. */}
            <Box sx={{ height: 3, mb: 1 }}>
                {isRefreshing && (
                    <LinearProgress aria-label="Actualizando generaciones" sx={{ height: 3, borderRadius: 2 }} />
                )}
            </Box>

            {errorMessage || isEmpty ? (
                <Box
                    role="status"
                    sx={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 1,
                        py: 5,
                        textAlign: "center",
                        color: "text.secondary",
                        "& > svg": { fontSize: 36 },
                    }}
                >
                    {errorMessage ? <CloudOffRoundedIcon aria-hidden /> : <SearchOffOutlinedIcon aria-hidden />}
                    <Typography variant="body2">
                        {errorMessage ??
                            (hasActiveFilters
                                ? "No se encontraron generaciones con los filtros aplicados."
                                : "Aún no hay generaciones.")}
                    </Typography>
                    {errorMessage ? (
                        <Button size="small" onClick={onRetry}>
                            Reintentar
                        </Button>
                    ) : (
                        hasActiveFilters && (
                            <Button size="small" onClick={onClearFilters}>
                                Limpiar filtros
                            </Button>
                        )
                    )}
                </Box>
            ) : (
                <DataTable
                    ariaLabel="Generaciones"
                    ariaBusy={isLoading || isRefreshing}
                    minWidth={980}
                    containerSx={{
                        transition: "opacity .15s",
                        ...(isRefreshing && { opacity: 0.6, pointerEvents: "none" }),
                    }}
                    rows={rows}
                    columns={COLUMNS}
                    isLoading={isLoading}
                    skeletonRows={5}
                    selection={{
                        selected,
                        onToggle: (generation) => onToggleSelect(generation.id),
                        getLabel: (generation) => `Seleccionar ${getRowLabel(generation)}`,
                        headerCheckbox: {
                            checked: allSelected,
                            indeterminate: selectedInTargets > 0 && !allSelected,
                            disabled: targets.length === 0,
                            onChange: () => onToggleAll(!allSelected),
                            ariaLabel: allSelected ? "Deseleccionar todas las generaciones" : "Seleccionar todas las generaciones",
                        },
                    }}
                    actions={{ render: renderActions }}
                    pagination={
                        isLoading
                            ? undefined
                            : {
                                  count: totalCount,
                                  page,
                                  pageSize,
                                  rowsPerPageOptions: LIST_PAGE_SIZES,
                                  onPageChange,
                                  onPageSizeChange,
                                  getItemAriaLabel: (type) =>
                                      type === "next" ? "Ir a la página siguiente" : "Ir a la página anterior",
                              }
                    }
                />
            )}
        </BaseCard>
    );
}
