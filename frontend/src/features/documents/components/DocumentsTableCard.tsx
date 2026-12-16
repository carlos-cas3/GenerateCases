import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { BaseCard } from "@/shared/components/BaseCard";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { formatFileSize } from "@/shared/utils/formatFileSize";
import { placeholderKeys } from "@/shared/utils/listKeys";
import { FILE_TYPE_LABEL, PAGE_SIZE_OPTIONS } from "../constants";
import type { PageSize } from "../constants";
import type { DocumentRecord } from "../types";
import { getActionTargets, isMultiSelection } from "../utils/selection";
import { DocumentTypeIcon } from "./DocumentTypeIcon";

export interface DocumentsTableCardProps {
    /** Filas de la página actual (ya filtradas por búsqueda y tipo). */
    rows: DocumentRecord[];
    /** Documentos que coinciden con los filtros (la paginación es el único conteo visible). */
    filteredCount: number;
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
    /** Marca o desmarca todas las filas de la página actual. */
    onTogglePage: (rows: DocumentRecord[], select: boolean) => void;
    onClearSelection: () => void;

    /** Descarga directa (1) o con confirmación y ZIP (varios). Recibe los destinos de la fila. */
    onDownloadRequest: (targets: DocumentRecord[]) => void;
    /** Pide confirmar la eliminación de los documentos indicados (destinos de la fila). */
    onDeleteRequest: (targets: DocumentRecord[]) => void;
    /** Abre la vista previa de un documento (de a uno; se bloquea con 2+ seleccionados). */
    onPreviewRequest: (document: DocumentRecord) => void;
    /** Documentos de la descarga en curso: solo sus filas muestran spinner y se deshabilitan. */
    downloadingIds?: readonly string[];

    isLoading?: boolean;
    errorMessage?: string;
    onRetry?: () => void;
    /** Estado vacío: lleva a «Nueva generación», donde se suben documentos. */
    onCreateGeneration?: () => void;
    sx?: SxProps<Theme>;
}

const COLUMN_COUNT = 6; // checkbox + documento, tipo, tamaño, subido + acciones

interface ActionButtonProps {
    label: string;
    ariaLabel: string;
    icon: ReactNode;
    onClick: () => void;
    disabled?: boolean;
    /** Tooltip cuando está deshabilitado (si no, se mantiene `label`). */
    disabledReason?: string;
    /** Verde = ver, azul = descargar, rojo = eliminar. */
    color?: "default" | "primary" | "success" | "error";
}

function ActionButton({ label, ariaLabel, icon, onClick, disabled = false, disabledReason, color }: ActionButtonProps) {
    return (
        // describeChild: el tooltip describe; el nombre accesible es el aria-label (incluye el archivo).
        <Tooltip title={disabled && disabledReason ? disabledReason : label} describeChild>
            {/* El <span> permite mostrar el tooltip aunque el botón esté deshabilitado. */}
            <span>
                <IconButton size="small" color={color} aria-label={ariaLabel} disabled={disabled} onClick={onClick}>
                    {icon}
                </IconButton>
            </span>
        </Tooltip>
    );
}

function EmptyState({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
    return (
        <TableRow>
            <TableCell colSpan={COLUMN_COUNT} sx={{ border: 0 }}>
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
            </TableCell>
        </TableRow>
    );
}

export function DocumentsTableCard({
    rows,
    filteredCount,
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
    onTogglePage,
    onClearSelection,
    onDownloadRequest,
    onDeleteRequest,
    onPreviewRequest,
    downloadingIds = [],
    isLoading = false,
    errorMessage,
    onRetry,
    onCreateGeneration,
    sx,
}: DocumentsTableCardProps) {
    const isSelected = (document: DocumentRecord) => selected.some((item) => item.id === document.id);
    const pageSelectedCount = rows.filter(isSelected).length;
    const allPageSelected = rows.length > 0 && pageSelectedCount === rows.length;
    const multiSelection = isMultiSelection(selected);
    // Mientras hay una descarga en curso, los demás botones Descargar quedan deshabilitados (gris),
    // igual que la guarda `busy` del hook que ignora un segundo clic: el clic no puede "desaparecer".
    const downloadInProgress = downloadingIds.length > 0;

    return (
        <BaseCard
            title="Documentos subidos"
            description="Archivos originales que se usaron para generar casos de prueba."
            headerAction={
                selected.length > 0 ? (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                        <Typography variant="body2" color="text.secondary" aria-live="polite">
                            {selected.length} {selected.length === 1 ? "seleccionado" : "seleccionados"}
                        </Typography>
                        <Button size="small" onClick={onClearSelection}>
                            Limpiar selección
                        </Button>
                    </Box>
                ) : undefined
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

                    <TableContainer sx={{ overflowX: "auto" }}>
                        <Table size="medium" aria-label="Documentos" sx={{ minWidth: 760 }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell padding="checkbox">
                                        <Checkbox
                                            checked={allPageSelected}
                                            indeterminate={pageSelectedCount > 0 && !allPageSelected}
                                            disabled={isLoading || rows.length === 0}
                                            onChange={() => onTogglePage(rows, !allPageSelected)}
                                            slotProps={{
                                                input: {
                                                    "aria-label": "Seleccionar todos los documentos de la página",
                                                },
                                            }}
                                        />
                                    </TableCell>
                                    <TableCell sx={{ fontWeight: 600 }}>Documento</TableCell>
                                    <TableCell sx={{ fontWeight: 600 }}>Tipo</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                                        Tamaño
                                    </TableCell>
                                    <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>Subido</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                                        Acciones
                                    </TableCell>
                                </TableRow>
                            </TableHead>

                            <TableBody>
                                {isLoading &&
                                    placeholderKeys(pageSize, "document-row").map((rowKey) => (
                                        <TableRow key={rowKey} aria-busy="true">
                                            {placeholderKeys(COLUMN_COUNT, "document-col").map(
                                                (colKey, j) => (
                                                    <TableCell key={colKey}>
                                                        <Skeleton width={j === 0 ? 24 : "80%"} />
                                                    </TableCell>
                                                ),
                                            )}
                                        </TableRow>
                                    ))}

                                {!isLoading && loadedCount === 0 && (
                                    <EmptyState
                                        icon={<FolderOpenOutlinedIcon sx={{ fontSize: 36 }} aria-hidden />}
                                        text="Aún no hay documentos subidos."
                                        action={
                                            onCreateGeneration && (
                                                <Button size="small" variant="contained" onClick={onCreateGeneration}>
                                                    Ir a Nueva generación
                                                </Button>
                                            )
                                        }
                                    />
                                )}

                                {!isLoading && loadedCount > 0 && filteredCount === 0 && (
                                    <EmptyState
                                        icon={<SearchOffOutlinedIcon sx={{ fontSize: 36 }} aria-hidden />}
                                        text="No se encontraron documentos con los filtros aplicados."
                                        action={
                                            hasActiveFilters && (
                                                <Button size="small" onClick={onClearFilters}>
                                                    Limpiar filtros
                                                </Button>
                                            )
                                        }
                                    />
                                )}

                                {!isLoading &&
                                    rows.map((document) => {
                                        const checked = isSelected(document);
                                        const actionTargets = getActionTargets(document, selected);
                                        const isBatch = actionTargets.length > 1;
                                        const downloading = downloadingIds.includes(document.id);
                                        return (
                                            <TableRow key={document.id} hover selected={checked}>
                                                <TableCell padding="checkbox">
                                                    <Checkbox
                                                        checked={checked}
                                                        onChange={() => onToggleSelect(document)}
                                                        slotProps={{
                                                            input: { "aria-label": `Seleccionar ${document.filename}` },
                                                        }}
                                                    />
                                                </TableCell>
                                                <TableCell sx={{ maxWidth: 360 }}>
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
                                                </TableCell>
                                                <TableCell>
                                                    <Chip
                                                        size="small"
                                                        variant="outlined"
                                                        label={FILE_TYPE_LABEL[document.fileType]}
                                                        sx={{ minWidth: 52 }}
                                                    />
                                                </TableCell>
                                                <TableCell align="right" sx={{ whiteSpace: "nowrap", ...numericCell }}>
                                                    {formatFileSize(document.sizeBytes)}
                                                </TableCell>
                                                <TableCell sx={{ whiteSpace: "nowrap" }}>
                                                    {formatDateTime(document.uploadedAt)}
                                                </TableCell>
                                                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                                                    <Box
                                                        role="group"
                                                        aria-label={`Acciones de ${document.filename}`}
                                                        sx={{ display: "inline-flex", gap: 0.5 }}
                                                    >
                                                        <ActionButton
                                                            label="Vista previa"
                                                            ariaLabel={`Ver vista previa de ${document.filename}`}
                                                            icon={<VisibilityOutlinedIcon fontSize="small" />}
                                                            color="success"
                                                            disabled={multiSelection}
                                                            disabledReason="Disponible solo con un documento a la vez"
                                                            onClick={() => onPreviewRequest(document)}
                                                        />
                                                        <ActionButton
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
                                                        <ActionButton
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
                                                    </Box>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    {!isLoading && filteredCount > 0 && (
                        <TablePagination
                            component="div"
                            count={filteredCount}
                            page={page}
                            rowsPerPage={pageSize}
                            rowsPerPageOptions={[...PAGE_SIZE_OPTIONS]}
                            onPageChange={(_, next) => onPageChange(next)}
                            onRowsPerPageChange={(e) => onPageSizeChange(Number(e.target.value) as PageSize)}
                            labelRowsPerPage="Filas por página"
                            labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
                        />
                    )}
                </>
            )}
        </BaseCard>
    );
}

const numericCell = { fontVariantNumeric: "tabular-nums" } as const;
