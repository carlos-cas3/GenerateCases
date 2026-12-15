import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { BaseCard } from "@/shared/components/BaseCard";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { formatFileSize } from "@/shared/utils/formatFileSize";
import { FILE_TYPE_LABEL, PAGE_SIZE_OPTIONS } from "../constants";
import type { PageSize } from "../constants";
import type { DocumentRecord } from "../types";
import { DocumentTypeIcon } from "./DocumentTypeIcon";

export interface DocumentsTableCardProps {
    /** Filas de la página actual (ya filtradas por la búsqueda). */
    rows: DocumentRecord[];
    /** Documentos que coinciden con la búsqueda. */
    filteredCount: number;
    /** Documentos cargados (máx. 100). */
    loadedCount: number;
    /** Total que informa el backend (`pagination.total`). */
    serverTotal: number;

    query: string;
    onQueryChange: (query: string) => void;

    page: number;
    pageSize: PageSize;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: PageSize) => void;

    selected: DocumentRecord[];
    onToggleSelect: (document: DocumentRecord) => void;
    /** Marca o desmarca todas las filas de la página actual. */
    onTogglePage: (rows: DocumentRecord[], select: boolean) => void;
    onClearSelection: () => void;

    /** Descarga directa (1) o con confirmación y ZIP (varios). */
    onDownloadRequest: (targets: DocumentRecord[]) => void;
    /** Pide confirmar la eliminación de los documentos indicados. */
    onDeleteRequest: (targets: DocumentRecord[]) => void;
    /** Hay una descarga en curso: los botones de descarga se bloquean. */
    isDownloading?: boolean;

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
    color?: "default" | "primary" | "error";
}

function ActionButton({ label, ariaLabel, icon, onClick, disabled = false, color }: ActionButtonProps) {
    return (
        // describeChild: el tooltip describe; el nombre accesible es el aria-label (incluye el archivo).
        <Tooltip title={label} describeChild>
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
    query,
    onQueryChange,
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
    isDownloading = false,
    isLoading = false,
    errorMessage,
    onRetry,
    onCreateGeneration,
    sx,
}: DocumentsTableCardProps) {
    const isSelected = (document: DocumentRecord) => selected.some((item) => item.id === document.id);
    const pageSelectedCount = rows.filter(isSelected).length;
    const allPageSelected = rows.length > 0 && pageSelectedCount === rows.length;
    const hasQuery = query.trim() !== "";
    const counter = hasQuery
        ? `${filteredCount} de ${loadedCount}`
        : `${loadedCount} ${loadedCount === 1 ? "documento" : "documentos"}`;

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
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1.5,
                            flexWrap: "wrap",
                        }}
                    >
                        <TextField
                            size="small"
                            value={query}
                            onChange={(e) => onQueryChange(e.target.value)}
                            placeholder="Buscar por nombre"
                            sx={{ flex: "1 1 240px", maxWidth: 420 }}
                            slotProps={{
                                htmlInput: { "aria-label": "Buscar documentos por nombre" },
                                input: {
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchRoundedIcon fontSize="small" aria-hidden />
                                        </InputAdornment>
                                    ),
                                    endAdornment: hasQuery ? (
                                        <InputAdornment position="end">
                                            <IconButton
                                                size="small"
                                                aria-label="Limpiar búsqueda"
                                                onClick={() => onQueryChange("")}
                                            >
                                                <ClearRoundedIcon fontSize="small" />
                                            </IconButton>
                                        </InputAdornment>
                                    ) : undefined,
                                },
                            }}
                        />
                        <Typography variant="body2" color="text.secondary" aria-live="polite">
                            {isLoading ? "Cargando…" : counter}
                        </Typography>
                        {selected.length > 0 && (
                            <Box sx={{ display: "flex", gap: 1, ml: "auto" }}>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<FileDownloadOutlinedIcon />}
                                    disabled={isDownloading}
                                    onClick={() => onDownloadRequest(selected)}
                                >
                                    Descargar ({selected.length})
                                </Button>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    color="error"
                                    startIcon={<DeleteOutlineRoundedIcon />}
                                    onClick={() => onDeleteRequest(selected)}
                                >
                                    Eliminar ({selected.length})
                                </Button>
                            </Box>
                        )}
                    </Box>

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
                                    Array.from({ length: pageSize }).map((_, i) => (
                                        <TableRow key={i} aria-busy="true">
                                            {Array.from({ length: COLUMN_COUNT }).map((__, j) => (
                                                <TableCell key={j}>
                                                    <Skeleton width={j === 0 ? 24 : "80%"} />
                                                </TableCell>
                                            ))}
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
                                        text="Ningún documento coincide con la búsqueda."
                                        action={
                                            <Button size="small" onClick={() => onQueryChange("")}>
                                                Limpiar búsqueda
                                            </Button>
                                        }
                                    />
                                )}

                                {!isLoading &&
                                    rows.map((document) => {
                                        const checked = isSelected(document);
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
                                                    <ActionButton
                                                        label="Descargar"
                                                        ariaLabel={`Descargar ${document.filename}`}
                                                        icon={<FileDownloadOutlinedIcon fontSize="small" />}
                                                        color="primary"
                                                        disabled={isDownloading}
                                                        onClick={() => onDownloadRequest([document])}
                                                    />
                                                    <ActionButton
                                                        label="Eliminar"
                                                        ariaLabel={`Eliminar ${document.filename}`}
                                                        icon={<DeleteOutlineRoundedIcon fontSize="small" />}
                                                        color="error"
                                                        onClick={() => onDeleteRequest([document])}
                                                    />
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
