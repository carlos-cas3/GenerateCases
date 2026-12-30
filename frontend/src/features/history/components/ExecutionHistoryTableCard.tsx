import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { formatDuration, isActiveStatus } from "@/features/generation";
import { BaseCard } from "@/shared/components/BaseCard";
import { BulkActions } from "@/shared/components/BulkActions";
import { DataTable } from "@/shared/components/DataTable";
import type { DataTableColumn } from "@/shared/components/DataTable";
import { RefreshButton } from "@/shared/components/RefreshButton";
import { RowActionButton } from "@/shared/components/RowActionButton";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { getActionTargets, isMultiSelection } from "@/shared/utils/selection";
import { PAGE_SIZE_OPTIONS } from "../constants";
import type { PageSize } from "../constants";
import type { ExecutionRecord, SortKey, SortState } from "../types";
import { TruncatedFileName } from "./TruncatedFileName";

export interface ExecutionHistoryTableCardProps {
    /** Filas de la página actual (ya filtradas y ordenadas). */
    rows: ExecutionRecord[];
    /** Total de filas tras aplicar los filtros. */
    totalCount: number;
    /** Filas filtradas de todas las páginas: lo que abarcan el checkbox de cabecera y los botones de lote. */
    targetRows: ExecutionRecord[];
    /** Generaciones cargadas antes de filtrar (máx. 100). */
    loadedCount: number;
    /** Total que informa el backend (`pagination.total`). */
    serverTotal: number;
    hasActiveFilters: boolean;
    onClearFilters: () => void;

    sort: SortState;
    onSortChange: (key: SortKey) => void;

    page: number;
    pageSize: PageSize;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: PageSize) => void;

    selected: ExecutionRecord[];
    onToggleSelect: (record: ExecutionRecord) => void;
    /** Marca o desmarca todas las filas filtradas (`targetRows`), de todas las páginas. */
    onToggleAll: (select: boolean) => void;
    onClearSelection: () => void;

    onView: (record: ExecutionRecord) => void;
    /** Pide confirmar la eliminación de las ejecuciones indicadas (la fila o toda la selección). */
    onDeleteRequest: (targets: ExecutionRecord[]) => void;
    /** «Eliminar todo»: la página omite las generaciones en curso y elimina las demás. */
    onDeleteAll: () => void;
    /** Pide confirmar la cancelación de una generación en curso. */
    onCancelRequest: (record: ExecutionRecord) => void;
    /** Pide descargar los resultados de las ejecuciones indicadas (la fila o toda la selección). */
    onDownloadRequest: (targets: ExecutionRecord[]) => void;
    /** Hay una descarga en curso o en espera: los iconos de descarga se bloquean. */
    isDownloadBusy?: boolean;
    /** Hay un borrado en curso: «Eliminar todo» queda deshabilitado. */
    isDeleting?: boolean;

    isLoading?: boolean;
    /** Hay una consulta en curso (primera carga, «Actualizar» o recarga tras cancelar). */
    isFetching: boolean;
    /** Recarga pedida con «Actualizar»: anima la tarjeta sin quitar las filas. */
    isRefreshing: boolean;
    onRefresh: () => void;
    errorMessage?: string;
    onRetry?: () => void;
    sx?: SxProps<Theme>;
}

/** Ver resultados y cancelar son de a una generación: se bloquean con 2 o más seleccionadas. */
const SINGLE_ONLY_REASON = "Disponible solo con una generación a la vez";

/** Se pidió cancelar y el pipeline aún no cierra. */
const isCancelling = ({ status, cancelledAt }: ExecutionRecord) => isActiveStatus(status) && cancelledAt !== null;

/** Por qué no se puede eliminar el conjunto: incluye generaciones aún activas (también «Cancelando…»). */
function deleteBlockedReason(targets: ExecutionRecord[]): string | undefined {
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

const count = (value: number | null) => value ?? "—";

function ClusteringChip({ enabled }: { enabled: boolean }) {
    return (
        <Chip
            size="small"
            label={enabled ? "Sí" : "No"}
            color={enabled ? "primary" : "default"}
            variant={enabled ? "filled" : "outlined"}
            sx={{ minWidth: 44 }}
        />
    );
}

const numericCell = { fontVariantNumeric: "tabular-nums" } as const;

const COLUMNS: DataTableColumn<ExecutionRecord, SortKey>[] = [
    {
        key: "document",
        header: "Documento",
        sortKey: "documentName",
        // Mínimo ajustado para que la tabla, con sus cuatro acciones, quepa a 1280 px sin scroll.
        cellSx: { minWidth: 208, maxWidth: 320 },
        cell: (record) => <TruncatedFileName name={record.documentName} />,
    },
    {
        key: "date",
        header: "Fecha de término",
        sortKey: "completedAt",
        cellSx: { whiteSpace: "nowrap" },
        cell: (record) => (
            <Tooltip title={`Subida el ${formatDateTime(record.uploadedAt)}`} describeChild>
                <span>{record.completedAt ? formatDateTime(record.completedAt) : "—"}</span>
            </Tooltip>
        ),
    },
    {
        key: "duration",
        header: "Duración",
        sortKey: "duration",
        align: "right",
        // Relleno izquierdo mínimo: con el normal, la tabla ya no cabe a 1280 px y aparece scroll.
        headerSx: { pl: 0.5 },
        cellSx: { ...numericCell, pl: 0.5, whiteSpace: "nowrap" },
        cell: (record) => formatDuration(record.startedAt, record.completedAt) ?? "—",
    },
    {
        key: "status",
        header: "Estado",
        cell: (record) => (
            <>
                <StatusChip status={record.status} />
                {isCancelling(record) && (
                    <Typography variant="caption" component="p" color="text.secondary" sx={{ m: 0, mt: 0.5 }}>
                        Cancelando…
                    </Typography>
                )}
            </>
        ),
    },
    {
        key: "hu",
        header: "HU",
        headerTooltip: "Historias de usuario",
        sortKey: "huCount",
        align: "right",
        cellSx: numericCell,
        cell: (record) => count(record.huCount),
    },
    {
        key: "rf",
        header: "RF",
        headerTooltip: "Requisitos funcionales",
        sortKey: "rfCount",
        align: "right",
        cellSx: numericCell,
        cell: (record) => count(record.rfCount),
    },
    {
        key: "cp",
        header: "CP",
        headerTooltip: "Casos de prueba",
        sortKey: "cpCount",
        align: "right",
        cellSx: numericCell,
        cell: (record) => count(record.cpCount),
    },
    {
        key: "clustering",
        header: "Clustering",
        cell: (record) => <ClusteringChip enabled={record.clustering} />,
    },
];

const PAGINATION_LABELS = {
    first: "Primera página",
    previous: "Página anterior",
    next: "Página siguiente",
    last: "Última página",
} as const;

const clusteringLabel = (record: ExecutionRecord) => `${record.clustering ? "con" : "sin"} clustering`;

/** Nombre accesible único: dos filas pueden tener el mismo documento (con y sin clustering). */
const getRowLabel = (record: ExecutionRecord) => `${record.documentName} (${clusteringLabel(record)})`;

/** «Cancelar»: siempre visible; activa solo en curso, sin cancelación pedida y sin varias filas marcadas. */
function CancelAction({
    record,
    multiSelection,
    onCancel,
}: {
    record: ExecutionRecord;
    multiSelection: boolean;
    onCancel: () => void;
}) {
    const cancelling = isCancelling(record);
    let disabledReason: string | undefined;
    if (cancelling) disabledReason = "Cancelando…";
    else if (multiSelection) disabledReason = SINGLE_ONLY_REASON;
    else if (!isActiveStatus(record.status))
        disabledReason = "Solo disponible mientras la generación está en curso";
    return (
        <RowActionButton
            label="Cancelar generación"
            ariaLabel={`${cancelling ? "Cancelando" : "Cancelar"} la generación de ${getRowLabel(record)}`}
            icon={
                cancelling ? (
                    <CircularProgress size={16} color="inherit" sx={{ m: "2px" }} />
                ) : (
                    <CloseRoundedIcon fontSize="small" />
                )
            }
            color="error"
            disabled={disabledReason !== undefined}
            disabledReason={disabledReason}
            onClick={onCancel}
        />
    );
}

export function ExecutionHistoryTableCard({
    rows,
    totalCount,
    loadedCount,
    serverTotal,
    targetRows,
    hasActiveFilters,
    onClearFilters,
    sort,
    onSortChange,
    page,
    pageSize,
    onPageChange,
    onPageSizeChange,
    selected,
    onToggleSelect,
    onToggleAll,
    onClearSelection,
    onView,
    onDeleteRequest,
    onDeleteAll,
    onCancelRequest,
    onDownloadRequest,
    isDownloadBusy = false,
    isDeleting = false,
    isLoading = false,
    isFetching,
    isRefreshing,
    onRefresh,
    errorMessage,
    onRetry,
    sx,
}: ExecutionHistoryTableCardProps) {
    const multiSelection = isMultiSelection(selected);
    const activeCount = selected.filter(({ status }) => isActiveStatus(status)).length;
    const finishedCount = selected.length - activeCount;

    // Cargando o con error la tabla no muestra filas: tampoco hay nada sobre lo que actuar en lote.
    const targets = isLoading || errorMessage ? [] : targetRows;
    const selectedIds = new Set(selected.map(({ id }) => id));
    const selectedInTargets = targets.filter(({ id }) => selectedIds.has(id)).length;
    const allSelected = targets.length > 0 && selectedInTargets === targets.length;

    const renderActions = (record: ExecutionRecord) => {
        const actionTargets = getActionTargets(record, selected);
        const isBatch = actionTargets.length > 1;
        const rowLabel = getRowLabel(record);
        const deleteBlocked = deleteBlockedReason(actionTargets);
        return (
            <>
                <RowActionButton
                    label="Ver resultados"
                    ariaLabel={`Ver resultados de ${record.documentName}, ${formatDateTime(record.completedAt ?? record.uploadedAt)}`}
                    icon={<VisibilityOutlinedIcon fontSize="small" />}
                    color="success"
                    disabled={multiSelection}
                    disabledReason={SINGLE_ONLY_REASON}
                    onClick={() => onView(record)}
                />
                <RowActionButton
                    label={isBatch ? `Descargar resultados de ${actionTargets.length} generaciones` : "Descargar resultados"}
                    ariaLabel={
                        isBatch
                            ? `Descargar resultados de las ${actionTargets.length} generaciones seleccionadas`
                            : `Descargar resultados de ${rowLabel}`
                    }
                    icon={<FileDownloadOutlinedIcon fontSize="small" />}
                    color="primary"
                    disabled={isDownloadBusy}
                    disabledReason="Espera unos segundos para volver a descargar"
                    onClick={() => onDownloadRequest(actionTargets)}
                />
                <CancelAction
                    record={record}
                    multiSelection={multiSelection}
                    onCancel={() => onCancelRequest(record)}
                />
                <RowActionButton
                    label={isBatch ? `Eliminar ${actionTargets.length} seleccionadas` : "Eliminar"}
                    ariaLabel={
                        isBatch
                            ? `Eliminar las ${actionTargets.length} generaciones seleccionadas`
                            : `Eliminar ${rowLabel}`
                    }
                    icon={<DeleteOutlineRoundedIcon fontSize="small" />}
                    color="error"
                    disabled={deleteBlocked !== undefined}
                    disabledReason={deleteBlocked}
                    onClick={() => onDeleteRequest(actionTargets)}
                />
            </>
        );
    };

    const empty = (
        <Box
            sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 1,
                py: 5,
                textAlign: "center",
                color: "text.secondary",
            }}
        >
            <SearchOffOutlinedIcon sx={{ fontSize: 36 }} aria-hidden />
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
    );

    return (
        <BaseCard
            title="Generaciones"
            headerAction={
                <BulkActions
                    selectedCount={selected.length}
                    onClearSelection={onClearSelection}
                    onDownloadAll={() => onDownloadRequest(selected)}
                    onDeleteAll={onDeleteAll}
                    isDownloading={isDownloadBusy}
                    isDeleting={isDeleting}
                    deleteBlockedReason={finishedCount === 0 ? "Todas las generaciones están en curso" : undefined}
                    deleteHint={activeCount > 0 ? skippedActiveHint(finishedCount, activeCount) : undefined}
                >
                    <RefreshButton isFetching={isFetching} isRefreshing={isRefreshing} onRefresh={onRefresh} />
                </BulkActions>
            }
            sx={sx}
            contentSx={{ gap: 1 }}
        >
            {/* Alto reservado: la barra aparece y desaparece sin mover la tabla. */}
            <Box sx={{ height: 3 }}>
                {isRefreshing && (
                    <LinearProgress aria-label="Actualizando generaciones" sx={{ height: 3, borderRadius: 2 }} />
                )}
            </Box>

            {errorMessage ? (
                <Alert
                    severity="error"
                    variant="outlined"
                    action={
                        onRetry && (
                            <Button
                                color="inherit"
                                size="small"
                                onClick={onRetry}
                            >
                                Reintentar
                            </Button>
                        )
                    }
                >
                    {errorMessage}
                </Alert>
            ) : (
                <>
                    {!isLoading && loadedCount > 0 && serverTotal > loadedCount && (
                        <Alert severity="info" variant="outlined">
                            Mostrando las {loadedCount} más recientes de {serverTotal} generaciones. La
                            búsqueda, los filtros y el orden solo cubren las mostradas.
                        </Alert>
                    )}

                    <DataTable
                        ariaLabel="Generaciones"
                        ariaBusy={isLoading || isRefreshing}
                        minWidth={960}
                        containerSx={{
                            transition: "opacity .15s",
                            ...(isRefreshing && { opacity: 0.6, pointerEvents: "none" }),
                        }}
                        rows={rows}
                        columns={COLUMNS}
                        isLoading={isLoading}
                        skeletonRows={pageSize}
                        empty={empty}
                        sort={{ state: sort, onChange: onSortChange }}
                        selection={{
                            selected,
                            onToggle: onToggleSelect,
                            getLabel: (record) => `Seleccionar ${record.documentName}, ${clusteringLabel(record)}`,
                            headerCheckbox: {
                                checked: allSelected,
                                indeterminate: selectedInTargets > 0 && !allSelected,
                                disabled: targets.length === 0,
                                onChange: () => onToggleAll(!allSelected),
                                ariaLabel: allSelected ? "Deseleccionar todas las generaciones" : "Seleccionar todas las generaciones",
                            },
                        }}
                        actions={{
                            render: renderActions,
                            ariaLabel: (record) => `Acciones de ${getRowLabel(record)}`,
                        }}
                        pagination={
                            totalCount > 0
                                ? {
                                      count: totalCount,
                                      page,
                                      pageSize,
                                      rowsPerPageOptions: PAGE_SIZE_OPTIONS,
                                      onPageChange,
                                      onPageSizeChange: (size) => onPageSizeChange(size as PageSize),
                                      showFirstButton: true,
                                      showLastButton: true,
                                      getItemAriaLabel: (type) => PAGINATION_LABELS[type],
                                      sx: { borderTop: "1px solid", borderColor: "divider" },
                                  }
                                : undefined
                        }
                    />
                </>
            )}
        </BaseCard>
    );
}
