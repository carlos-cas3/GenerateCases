import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { BaseCard } from "@/shared/components/BaseCard";
import { DataTable } from "@/shared/components/DataTable";
import type { DataTableColumn } from "@/shared/components/DataTable";
import { RowActionButton } from "@/shared/components/RowActionButton";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { formatFileSize } from "@/shared/utils/formatFileSize";
import { getActionTargets, isMultiSelection } from "@/shared/utils/selection";
import { FILE_TYPE_LABEL, PAGE_SIZE_OPTIONS } from "../constants";
import type { PageSize } from "../constants";
import type { DocumentRecord } from "../types";
import { DocumentTypeIcon } from "./DocumentTypeIcon";

export interface DocumentsTableCardProps {
    /** Filas de la página actual (ya filtradas por búsqueda y tipo). */
    rows: DocumentRecord[];
    /** Documentos que coinciden con los filtros (la paginación es el único conteo visible). */
    filteredCount: number;
    /** Filas filtradas de todas las páginas: lo que abarcan el checkbox de cabecera y los botones de lote. */
    targetRows: DocumentRecord[];
    /** Documentos cargados (máx. 100). */
    loadedCount: number;
    /** Total que informa el backend (`pagination.total`). */
    serverTotal: number;

    /** Hay búsqueda o tipo activos: decide el vacío de filtros. */
    hasActiveFilters: boolean;
    onClearFilters: () => void;

    page: number;
    pageSize: PageSize;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: PageSize) => void;

    selected: DocumentRecord[];
    onToggleSelect: (document: DocumentRecord) => void;
    /** Marca o desmarca todas las filas filtradas (`targetRows`), de todas las páginas. */
    onToggleAll: (select: boolean) => void;
    onClearSelection: () => void;

    /** Descarga directa (1) o con confirmación y ZIP (varios). Recibe los destinos de la fila. */
    onDownloadRequest: (targets: DocumentRecord[]) => void;
    /** Pide confirmar la eliminación de los documentos indicados (destinos de la fila). */
    onDeleteRequest: (targets: DocumentRecord[]) => void;
    /** Abre la vista previa de un documento (de a uno; se bloquea con 2+ seleccionados). */
    onPreviewRequest: (document: DocumentRecord) => void;
    /** Documentos de la descarga en curso: solo sus filas muestran spinner y se deshabilitan. */
    downloadingIds?: readonly string[];
    /** Hay un borrado en curso: «Eliminar todo» queda deshabilitado. */
    isDeleting?: boolean;

    isLoading?: boolean;
    errorMessage?: string;
    onRetry?: () => void;
    /** Estado vacío: lleva a «Nueva generación», donde se suben documentos. */
    onCreateGeneration?: () => void;
    sx?: SxProps<Theme>;
}

const numericCell = { fontVariantNumeric: "tabular-nums" } as const;

const COLUMNS: DataTableColumn<DocumentRecord>[] = [
    {
        key: "document",
        header: "Documento",
        cellSx: { maxWidth: 360 },
        cell: (document) => (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                <DocumentTypeIcon fileType={document.fileType} />
                <Tooltip title={document.filename}>
                    <Typography
                        variant="body2"
                        sx={{
                            fontWeight: 500,
                            minWidth: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {document.filename}
                    </Typography>
                </Tooltip>
            </Box>
        ),
    },
    {
        key: "type",
        header: "Tipo",
        cell: (document) => (
            <Chip
                size="small"
                variant="outlined"
                label={FILE_TYPE_LABEL[document.fileType]}
                sx={{ minWidth: 52 }}
            />
        ),
    },
    {
        key: "size",
        header: "Tamaño",
        align: "right",
        cellSx: { whiteSpace: "nowrap", ...numericCell },
        cell: (document) => formatFileSize(document.sizeBytes),
    },
    {
        key: "uploadedAt",
        header: "Subido",
        headerSx: { whiteSpace: "nowrap" },
        cellSx: { whiteSpace: "nowrap" },
        cell: (document) => formatDateTime(document.uploadedAt),
    },
];

/** Contenido de la fila vacía de la tabla. */
function emptyContent(icon: ReactNode, text: string, action?: ReactNode) {
    return (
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
            {icon}
            <Typography variant="body2">{text}</Typography>
            {action}
        </Box>
    );
}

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

export function DocumentsTableCard({
    rows,
    filteredCount,
    targetRows,
    loadedCount,
    serverTotal,
    hasActiveFilters,
    onClearFilters,
    page,
    pageSize,
    onPageChange,
    onPageSizeChange,
    selected,
    onToggleSelect,
    onToggleAll,
    onClearSelection,
    onDownloadRequest,
    onDeleteRequest,
    onPreviewRequest,
    downloadingIds = [],
    isDeleting = false,
    isLoading = false,
    errorMessage,
    onRetry,
    onCreateGeneration,
    sx,
}: DocumentsTableCardProps) {
    // Cargando o con error la tabla no muestra filas: tampoco hay nada sobre lo que actuar en lote.
    const targets = isLoading || errorMessage ? [] : targetRows;
    const selectedIds = new Set(selected.map(({ id }) => id));
    const selectedInTargets = targets.filter(({ id }) => selectedIds.has(id)).length;
    const allSelected = targets.length > 0 && selectedInTargets === targets.length;
    const multiSelection = isMultiSelection(selected);
    // Mientras hay una descarga en curso, los demás botones Descargar quedan deshabilitados (gris),
    // igual que la guarda `busy` del hook que ignora un segundo clic: el clic no puede "desaparecer".
    const downloadInProgress = downloadingIds.length > 0;
    const noRows = targets.length === 0;
    const downloadAllBlocked = noRows
        ? "No hay filas para descargar"
        : downloadInProgress
          ? "Hay una descarga en curso"
          : undefined;
    const deleteAllBlocked = noRows
        ? "No hay filas para eliminar"
        : isDeleting
          ? "Hay una eliminación en curso"
          : undefined;

    const renderActions = (document: DocumentRecord) => {
        const actionTargets = getActionTargets(document, selected);
        const isBatch = actionTargets.length > 1;
        const downloading = downloadingIds.includes(document.id);
        return (
            <>
                <RowActionButton
                    label="Vista previa"
                    ariaLabel={`Ver vista previa de ${document.filename}`}
                    icon={<VisibilityOutlinedIcon fontSize="small" />}
                    color="success"
                    disabled={multiSelection}
                    disabledReason="Disponible solo con un documento a la vez"
                    onClick={() => onPreviewRequest(document)}
                />
                <RowActionButton
                    label={
                        downloading
                            ? "Descargando…"
                            : isBatch
                              ? `Descargar ${actionTargets.length} seleccionados`
                              : "Descargar"
                    }
                    ariaLabel={
                        downloading
                            ? `Descargando ${document.filename}`
                            : isBatch
                              ? `Descargar los ${actionTargets.length} documentos seleccionados`
                              : `Descargar ${document.filename}`
                    }
                    icon={
                        downloading ? (
                            <CircularProgress size={16} color="inherit" sx={{ m: "2px" }} />
                        ) : (
                            <FileDownloadOutlinedIcon fontSize="small" />
                        )
                    }
                    color="primary"
                    disabled={downloadInProgress}
                    disabledReason={downloading ? undefined : "Hay una descarga en curso"}
                    onClick={() => onDownloadRequest(actionTargets)}
                />
                <RowActionButton
                    label={isBatch ? `Eliminar ${actionTargets.length} seleccionados` : "Eliminar"}
                    ariaLabel={
                        isBatch
                            ? `Eliminar los ${actionTargets.length} documentos seleccionados`
                            : `Eliminar ${document.filename}`
                    }
                    icon={<DeleteOutlineRoundedIcon fontSize="small" />}
                    color="error"
                    onClick={() => onDeleteRequest(actionTargets)}
                />
            </>
        );
    };

    const renderEmpty = () => {
        if (loadedCount === 0) {
            return emptyContent(
                <FolderOpenOutlinedIcon sx={{ fontSize: 36 }} aria-hidden />,
                "Aún no hay documentos subidos.",
                onCreateGeneration && (
                    <Button size="small" variant="contained" onClick={onCreateGeneration}>
                        Ir a Nueva generación
                    </Button>
                ),
            );
        }
        // Con coincidencias en otra página no hay fila vacía.
        if (filteredCount > 0) return undefined;
        return emptyContent(
            <SearchOffOutlinedIcon sx={{ fontSize: 36 }} aria-hidden />,
            "No se encontraron documentos con los filtros aplicados.",
            hasActiveFilters && (
                <Button size="small" onClick={onClearFilters}>
                    Limpiar filtros
                </Button>
            ),
        );
    };

    return (
        <BaseCard
            title="Documentos subidos"
            description="Archivos originales que se usaron para generar casos de prueba."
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
                                {selected.length} {selected.length === 1 ? "seleccionado" : "seleccionados"}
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
            contentSx={{ gap: 1.5 }}
        >
            {errorMessage ? (
                <Alert
                    severity="error"
                    variant="outlined"
                    action={
                        onRetry && (
                            <Button color="inherit" size="small" onClick={onRetry}>
                                Reintentar
                            </Button>
                        )
                    }
                >
                    {errorMessage}
                </Alert>
            ) : (
                <>
                    {!isLoading && serverTotal > loadedCount && (
                        <Alert severity="info" variant="outlined">
                            Mostrando los primeros {loadedCount} de {serverTotal} documentos (los más
                            recientes). La búsqueda solo cubre los mostrados.
                        </Alert>
                    )}

                    <DataTable
                        ariaLabel="Documentos"
                        minWidth={760}
                        rows={rows}
                        columns={COLUMNS}
                        isLoading={isLoading}
                        skeletonRows={pageSize}
                        empty={renderEmpty()}
                        selection={{
                            selected,
                            onToggle: onToggleSelect,
                            getLabel: (document) => `Seleccionar ${document.filename}`,
                            headerCheckbox: {
                                checked: allSelected,
                                indeterminate: selectedInTargets > 0 && !allSelected,
                                disabled: targets.length === 0,
                                onChange: () => onToggleAll(!allSelected),
                                ariaLabel: allSelected ? "Deseleccionar todos los documentos" : "Seleccionar todos los documentos",
                            },
                        }}
                        actions={{
                            render: renderActions,
                            ariaLabel: (document) => `Acciones de ${document.filename}`,
                        }}
                        pagination={
                            !isLoading && filteredCount > 0
                                ? {
                                      count: filteredCount,
                                      page,
                                      pageSize,
                                      rowsPerPageOptions: PAGE_SIZE_OPTIONS,
                                      onPageChange,
                                      onPageSizeChange: (size) => onPageSizeChange(size as PageSize),
                                  }
                                : undefined
                        }
                    />
                </>
            )}
        </BaseCard>
    );
}
