import { useEffect, useRef } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, keyframes } from "@mui/material/styles";
import type { Theme } from "@mui/material/styles";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { BaseCard } from "@/shared/components/BaseCard";
import { BulkActions } from "@/shared/components/BulkActions";
import { DataTable } from "@/shared/components/DataTable";
import type { DataTableColumn } from "@/shared/components/DataTable";
import { RefreshButton } from "@/shared/components/RefreshButton";
import { RowActionButton } from "@/shared/components/RowActionButton";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { getActionTargets, isMultiSelection } from "@/shared/utils/selection";
import { isActiveStatus, isCancelling } from "../services/generationMappers";
import type { Generation } from "../types";
import { LIST_PAGE_SIZES } from "../utils/generationListQuery";
import { HIGHLIGHT_MS } from "../utils/generationTableContext";
import { stageProgress } from "../utils/stageProgress";

export interface GenerationListCardProps {
    /** Filas de la página actual (ya filtradas y ordenadas). */
    rows: Generation[];
    /** Total de filas tras aplicar los filtros. */
    totalCount: number;
    /** Filas filtradas de todas las páginas: lo que abarcan el checkbox de cabecera y los botones de lote. */
    targetRows: Generation[];
    /** Generaciones cargadas antes de filtrar (máx. 100). */
    loadedCount: number;
    /** Total que informa el backend (`pagination.total`). */
    serverTotal: number;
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
    /** Fila que se resalta y se deja a la vista (al volver de su pipeline). */
    highlightId?: string;
}

/** Con 2 o más marcadas, las acciones de a una (ver pipeline, cancelar) se bloquean, como en Resultados. */
const SINGLE_ONLY_REASON = "Disponible solo con una generación a la vez";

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

/**
 * Fondo primario suave que se desvanece. La animación no fija un `to`: termina en el fondo que la
 * fila tenga en ese momento (transparente, `hover` o marcada), sin pisarlo.
 */
const highlightSx = (theme: Theme) => {
    const backgroundColor = alpha(theme.palette.primary.main, 0.16);
    return {
        animation: `${keyframes({ from: { backgroundColor } })} ${HIGHLIGHT_MS}ms ease-in`,
        "@media (prefers-reduced-motion: reduce)": { animation: "none", backgroundColor },
    };
};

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

/**
 * Cabecera en dos bloques: texto a la izquierda y, a la derecha, el conteo de la selección,
 * «Limpiar selección», los botones de lote y «Actualizar» (siempre el último).
 */
function ListHeader({
    isFetching,
    isRefreshing,
    onRefresh,
    selected,
    onClearSelection,
    isDeleting,
    onDownload,
    onDeleteAll,
}: Pick<
    GenerationListCardProps,
    "isFetching" | "isRefreshing" | "onRefresh" | "onClearSelection" | "isDeleting" | "onDownload" | "onDeleteAll" | "selected"
>) {
    const activeCount = selected.filter(({ status }) => isActiveStatus(status)).length;
    const finishedCount = selected.length - activeCount;

    return (
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
            <Box sx={{ flex: "1 1 14rem", minWidth: 0 }}>
                <Typography variant="h6" component="h2">
                    Generaciones
                </Typography>
            </Box>
            <BulkActions
                selectedCount={selected.length}
                onClearSelection={onClearSelection}
                onDownloadAll={() => onDownload(selected)}
                onDeleteAll={onDeleteAll}
                isDeleting={isDeleting}
                deleteBlockedReason={finishedCount === 0 ? "Todas las generaciones están en curso" : undefined}
                deleteHint={activeCount > 0 ? skippedActiveHint(finishedCount, activeCount) : undefined}
                // Puede encogerse hasta el ancho de la tarjeta: así sus controles bajan de línea
                // (alineados a la derecha) en vez de desbordarla en anchos estrechos.
                sx={{ flex: "0 1 auto", minWidth: 0, ml: "auto" }}
            >
                <RefreshButton isFetching={isFetching} isRefreshing={isRefreshing} onRefresh={onRefresh} />
            </BulkActions>
        </Box>
    );
}

/** Checkbox de cabecera: refleja y alterna todas las filas filtradas, no solo la página. */
function headerCheckbox(targets: Generation[], selected: Generation[], onToggleAll: (select: boolean) => void) {
    const selectedIds = new Set(selected.map(({ id }) => id));
    const selectedInTargets = targets.filter(({ id }) => selectedIds.has(id)).length;
    const allSelected = targets.length > 0 && selectedInTargets === targets.length;
    return {
        checked: allSelected,
        indeterminate: selectedInTargets > 0 && !allSelected,
        disabled: targets.length === 0,
        onChange: () => onToggleAll(!allSelected),
        ariaLabel: allSelected ? "Deseleccionar todas las generaciones" : "Seleccionar todas las generaciones",
    };
}

/** Caja centrada de los estados sin filas: error (fuera de la tabla) y vacío (dentro, bajo las cabeceras). */
const STATE_BOX_SX = {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 1,
    py: 5,
    textAlign: "center",
    color: "text.secondary",
    "& > svg": { fontSize: 36 },
};

/** Tabla de generaciones con sus estados (carga, vacío, error) y la paginación. */
export function GenerationListCard({
    rows,
    totalCount,
    loadedCount,
    serverTotal,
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
    highlightId,
}: GenerationListCardProps) {
    const tableRef = useRef<HTMLDivElement>(null);
    const isHighlightShown = !isLoading && !errorMessage && rows.some(({ id }) => id === highlightId);
    useEffect(() => {
        if (!isHighlightShown) return;
        const tableRows = tableRef.current?.querySelectorAll<HTMLElement>("[data-row-id]") ?? [];
        [...tableRows]
            .find((row) => row.dataset.rowId === highlightId)
            ?.scrollIntoView({ block: "center" });
    }, [isHighlightShown, highlightId]);

    const multiSelection = isMultiSelection(selected);

    // Cargando o con error la tabla no muestra filas: tampoco hay nada sobre lo que actuar en lote.
    const targets = isLoading || errorMessage ? [] : targetRows;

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
                    selected={selected}
                    onClearSelection={onClearSelection}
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

            {errorMessage ? (
                <Box role="status" sx={STATE_BOX_SX}>
                    <CloudOffRoundedIcon aria-hidden />
                    <Typography variant="body2">{errorMessage}</Typography>
                    <Button size="small" onClick={onRetry}>
                        Reintentar
                    </Button>
                </Box>
            ) : (
                <>
                    {!isLoading && loadedCount > 0 && serverTotal > loadedCount && (
                        <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
                            Mostrando las {loadedCount} más recientes de {serverTotal} generaciones. La
                            búsqueda y los filtros solo cubren las mostradas.
                        </Alert>
                    )}

                    <Box ref={tableRef} sx={{ minWidth: 0 }}>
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
                            rowSx={(generation) => (generation.id === highlightId ? highlightSx : undefined)}
                            isLoading={isLoading}
                            skeletonRows={5}
                            selection={{
                                selected,
                                onToggle: (generation) => onToggleSelect(generation.id),
                                getLabel: (generation) => `Seleccionar ${getRowLabel(generation)}`,
                                headerCheckbox: headerCheckbox(targets, selected, onToggleAll),
                            }}
                            actions={{ render: renderActions }}
                            empty={
                                <Box role="status" sx={STATE_BOX_SX}>
                                    <SearchOffOutlinedIcon aria-hidden />
                                    <Typography variant="body2">
                                        {hasActiveFilters
                                            ? "No se encontraron generaciones con los filtros aplicados."
                                            : "Aún no hay generaciones registradas."}
                                    </Typography>
                                    {hasActiveFilters && (
                                        <Button size="small" onClick={onClearFilters}>
                                            Limpiar filtros
                                        </Button>
                                    )}
                                </Box>
                            }
                            pagination={
                                !isLoading && totalCount > 0
                                    ? {
                                          count: totalCount,
                                          page,
                                          pageSize,
                                          rowsPerPageOptions: LIST_PAGE_SIZES,
                                          onPageChange,
                                          onPageSizeChange,
                                          getItemAriaLabel: (type) =>
                                              type === "next" ? "Ir a la página siguiente" : "Ir a la página anterior",
                                      }
                                    : undefined
                            }
                        />
                    </Box>
                </>
            )}
        </BaseCard>
    );
}
