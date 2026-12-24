import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { formatDuration } from "@/features/generation";
import { BaseCard } from "@/shared/components/BaseCard";
import { DataTable } from "@/shared/components/DataTable";
import type { DataTableColumn } from "@/shared/components/DataTable";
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
    /** Pide descargar las ejecuciones indicadas (la fila o toda la selección). */
    onDownloadRequest: (targets: ExecutionRecord[]) => void;
    /** Hay una descarga en curso o en espera: los iconos de descarga se bloquean. */
    isDownloadBusy?: boolean;
    /** Hay un borrado en curso: «Eliminar todo» queda deshabilitado. */
    isDeleting?: boolean;

    isLoading?: boolean;
    errorMessage?: string;
    onRetry?: () => void;
    sx?: SxProps<Theme>;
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
        cellSx: { minWidth: 240, maxWidth: 320 },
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
        cell: (record) => <StatusChip status={record.status} />,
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

/** Botón de lote de la cabecera, con el estilo de «Actualizar» de Historial. Con motivo, queda deshabilitado. */
function BulkButton({
    label,
    icon,
    color,
    disabledReason,
    onClick,
}: {
    label: string;
    icon: ReactNode;
    color: "primary" | "error";
    disabledReason?: string;
    onClick: () => void;
}) {
    return (
        <Tooltip title={disabledReason ?? ""} describeChild>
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

export function ExecutionHistoryTableCard({
    rows,
    totalCount,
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
    onDownloadRequest,
    isDownloadBusy = false,
    isDeleting = false,
    isLoading = false,
    errorMessage,
    onRetry,
    sx,
}: ExecutionHistoryTableCardProps) {
    // Ver resultados es de a una ejecución: se bloquea (y queda gris) con 2 o más seleccionadas.
    const multiSelection = isMultiSelection(selected);
    const singleOnlyReason = "Disponible solo con una generación a la vez";

    // Cargando o con error la tabla no muestra filas: tampoco hay nada sobre lo que actuar en lote.
    const targets = isLoading || errorMessage ? [] : targetRows;
    const selectedIds = new Set(selected.map(({ id }) => id));
    const selectedInTargets = targets.filter(({ id }) => selectedIds.has(id)).length;
    const allSelected = targets.length > 0 && selectedInTargets === targets.length;
    const noRows = targets.length === 0;
    const downloadAllBlocked = noRows
        ? "No hay filas para descargar"
        : isDownloadBusy
          ? "Hay una descarga en curso"
          : undefined;
    const deleteAllBlocked = noRows
        ? "No hay filas para eliminar"
        : isDeleting
          ? "Hay una eliminación en curso"
          : undefined;

    const renderActions = (record: ExecutionRecord) => {
        const actionTargets = getActionTargets(record, selected);
        const isBatch = actionTargets.length > 1;
        const rowLabel = getRowLabel(record);
        return (
            <>
                <RowActionButton
                    label="Ver resultados"
                    ariaLabel={`Ver resultados de ${record.documentName}, ${formatDateTime(record.completedAt ?? record.uploadedAt)}`}
                    icon={<VisibilityOutlinedIcon fontSize="small" />}
                    color="success"
                    disabled={multiSelection}
                    disabledReason={singleOnlyReason}
                    onClick={() => onView(record)}
                />
                <RowActionButton
                    label={isBatch ? `Descargar ${actionTargets.length} seleccionados` : "Descargar"}
                    ariaLabel={
                        isBatch
                            ? `Descargar los ${actionTargets.length} documentos seleccionados`
                            : `Descargar ${rowLabel}`
                    }
                    icon={<FileDownloadOutlinedIcon fontSize="small" />}
                    color="primary"
                    disabled={isDownloadBusy}
                    disabledReason="Espera unos segundos para volver a descargar"
                    onClick={() => onDownloadRequest(actionTargets)}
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
            description="Consulta los resultados de tus generaciones y adminístralas."
            headerAction={
                <Box
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: 1.5,
                    }}
                >
                    {selected.length > 0 && (
                        <>
                            <Typography variant="body2" color="text.secondary" aria-live="polite">
                                {selected.length} {selected.length === 1 ? "seleccionada" : "seleccionadas"}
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
                        disabledReason={downloadAllBlocked}
                        onClick={() => onDownloadRequest(targets)}
                    />
                    <BulkButton
                        label={`Eliminar todo (${targets.length})`}
                        icon={<DeleteOutlineRoundedIcon />}
                        color="error"
                        disabledReason={deleteAllBlocked}
                        onClick={() => onDeleteRequest(targets)}
                    />
                </Box>
            }
            sx={sx}
            contentSx={{ gap: 1 }}
        >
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
                <DataTable
                    ariaLabel="Generaciones"
                    minWidth={960}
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
            )}
        </BaseCard>
    );
}
