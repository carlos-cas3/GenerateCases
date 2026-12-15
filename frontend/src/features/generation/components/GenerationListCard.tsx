import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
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
import { keyframes } from "@mui/material/styles";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { BaseCard } from "@/shared/components/BaseCard";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { isActiveStatus, isCancelling } from "../services/generationMappers";
import type { Generation } from "../types";
import { LIST_PAGE_SIZES } from "../utils/generationListQuery";
import { stageProgress } from "../utils/stageProgress";

export interface GenerationListCardProps {
    /** Filas de la página actual (ya filtradas y ordenadas). */
    rows: Generation[];
    /** Total de filas tras aplicar los filtros. */
    totalCount: number;
    page: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    hasActiveFilters: boolean;
    onClearFilters: () => void;
    /** Generaciones seleccionadas, también las de otras páginas o fuera de los filtros. */
    selected: Generation[];
    onToggleSelect: (generationId: string) => void;
    onClearSelection: () => void;
    onOpen: (generationId: string) => void;
    /** Descargar desde una fila: la fila sola o toda la selección si la fila está marcada. */
    onDownload: (generations: Generation[]) => void;
    onCancel: (generation: Generation) => void;
    /** Eliminar desde una fila: mismo criterio de destinos que Descargar. */
    onDelete: (generations: Generation[]) => void;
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

const COLUMNS = ["Documento", "Fecha", "Estado", "Progreso", "Clustering"];
const COLUMN_COUNT = COLUMNS.length + 2; // checkbox + columnas + acciones
const SKELETON_ROWS = 5;

/** Texto solo para lectores de pantalla. */
const VISUALLY_HIDDEN_SX = {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
} as const;

/** Con 2 o más marcadas, las acciones de a una (ver pipeline, cancelar) se bloquean, como en Resultados. */
const SINGLE_ONLY_REASON = "Disponible solo con una generación a la vez";

const spin = keyframes({ to: { transform: "rotate(360deg)" } });

const progressColor = (status: Generation["status"]) => {
    if (status === "failed") return "error";
    if (status === "completed") return "success";
    return status === "cancelled" ? "inherit" : "primary";
};

interface RowActionProps {
    /** Tooltip (describe la acción o, si está deshabilitada, por qué). */
    title: string;
    ariaLabel: string;
    color: "primary" | "success" | "error";
    disabled?: boolean;
    onClick: () => void;
    children: ReactNode;
}

/** Icono de acción de fila. Deshabilitado, MUI lo pinta gris y el tooltip explica el motivo. */
function RowAction({ title, ariaLabel, color, disabled = false, onClick, children }: RowActionProps) {
    return (
        <Tooltip title={title} describeChild>
            {/* Un botón deshabilitado no emite eventos: el span sostiene el tooltip. */}
            <span>
                <IconButton size="small" color={color} aria-label={ariaLabel} disabled={disabled} onClick={onClick}>
                    {children}
                </IconButton>
            </span>
        </Tooltip>
    );
}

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
    const title = cancelling
        ? "Cancelando…"
        : multiSelection
          ? SINGLE_ONLY_REASON
          : isActive
            ? "Cancelar generación"
            : "Solo disponible mientras la generación está en curso";
    return (
        <RowAction
            title={title}
            color="error"
            ariaLabel={`${cancelling ? "Cancelando" : "Cancelar"} la generación de ${rowLabel}`}
            disabled={!isActive || cancelling || multiSelection}
            onClick={onCancel}
        >
            {cancelling ? (
                <CircularProgress size={16} color="inherit" sx={{ m: "2px" }} />
            ) : (
                <CloseRoundedIcon fontSize="small" />
            )}
        </RowAction>
    );
}

/** Por qué no se puede eliminar el conjunto (generaciones aún activas, incluida «Cancelando…»). */
function deleteBlockedReason(targets: Generation[]): string | undefined {
    if (!targets.some(({ status }) => isActiveStatus(status))) return undefined;
    return targets.length > 1
        ? "Incluye generaciones en curso"
        : "Solo disponible cuando la generación ha terminado";
}

interface GenerationRowProps {
    generation: Generation;
    /** Selección completa: decide los destinos de Descargar/Eliminar y el bloqueo con 2 o más. */
    selected: Generation[];
    isDeleting: boolean;
    onToggleSelect: () => void;
    onOpen: () => void;
    onDownload: (targets: Generation[]) => void;
    onCancel: () => void;
    onDelete: (targets: Generation[]) => void;
}

function GenerationRow({
    generation,
    selected,
    isDeleting,
    onToggleSelect,
    onOpen,
    onDownload,
    onCancel,
    onDelete,
}: GenerationRowProps) {
    const progress = stageProgress(generation.stages);
    const createdAt = formatDateTime(generation.createdAt);
    const rowLabel = `${generation.documentName}, ${createdAt}`;
    const isSelected = selected.some(({ id }) => id === generation.id);
    const multiSelection = selected.length >= 2;
    // Mismo criterio que `getActionTargets` de Resultados: fila marcada → toda la selección.
    const actionTargets = isSelected ? selected : [generation];
    const isBatch = actionTargets.length > 1;
    const deleteBlocked = deleteBlockedReason(actionTargets);

    return (
        <TableRow hover selected={isSelected}>
            <TableCell padding="checkbox">
                <Checkbox
                    checked={isSelected}
                    onChange={onToggleSelect}
                    slotProps={{ input: { "aria-label": `Seleccionar ${rowLabel}` } }}
                />
            </TableCell>
            <TableCell sx={{ maxWidth: 280 }}>
                <Typography variant="body2" noWrap title={generation.documentName} sx={{ fontWeight: 600 }}>
                    {generation.documentName}
                </Typography>
            </TableCell>
            <TableCell sx={{ whiteSpace: "nowrap" }}>{createdAt}</TableCell>
            <TableCell>
                <StatusChip status={generation.status} />
                {isCancelling(generation) && (
                    <Typography variant="caption" component="p" color="text.secondary" sx={{ m: 0, mt: 0.5 }}>
                        Cancelando…
                    </Typography>
                )}
            </TableCell>
            <TableCell>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <LinearProgress
                        variant="determinate"
                        value={progress.percent}
                        color={progressColor(generation.status)}
                        aria-label={`Progreso de ${generation.documentName}`}
                        sx={{ width: 72, height: 6, borderRadius: 3, bgcolor: "divider", color: "text.secondary" }}
                    />
                    <Typography variant="caption" color="text.secondary">
                        {progress.percent} %
                    </Typography>
                </Box>
            </TableCell>
            <TableCell>
                <Tooltip title="Agrupación semántica">
                    <Chip
                        size="small"
                        label={generation.semanticGrouping ? "Sí" : "No"}
                        color={generation.semanticGrouping ? "primary" : "default"}
                        variant={generation.semanticGrouping ? "filled" : "outlined"}
                        sx={{ minWidth: 44 }}
                    />
                </Tooltip>
            </TableCell>
            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                <RowAction
                    title={multiSelection ? SINGLE_ONLY_REASON : "Ver pipeline"}
                    color="success"
                    ariaLabel={`Ver pipeline de ${rowLabel}`}
                    disabled={multiSelection}
                    onClick={onOpen}
                >
                    <VisibilityOutlinedIcon fontSize="small" />
                </RowAction>
                <RowAction
                    title={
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
                    onClick={() => onDownload(actionTargets)}
                >
                    <FileDownloadOutlinedIcon fontSize="small" />
                </RowAction>
                <CancelAction
                    generation={generation}
                    rowLabel={rowLabel}
                    multiSelection={multiSelection}
                    onCancel={onCancel}
                />
                <RowAction
                    title={
                        deleteBlocked ??
                        (isDeleting ? "Eliminando…" : isBatch ? `Eliminar ${actionTargets.length} seleccionadas` : "Eliminar")
                    }
                    color="error"
                    ariaLabel={
                        isBatch
                            ? `Eliminar las ${actionTargets.length} generaciones seleccionadas`
                            : `Eliminar la generación de ${rowLabel}`
                    }
                    disabled={deleteBlocked !== undefined || isDeleting}
                    onClick={() => onDelete(actionTargets)}
                >
                    <DeleteOutlineRoundedIcon fontSize="small" />
                </RowAction>
            </TableCell>
        </TableRow>
    );
}

/**
 * Cabecera en dos bloques: texto a la izquierda y, a la derecha, el conteo de la selección,
 * «Limpiar selección» y «Actualizar» (siempre el último).
 */
function ListHeader({
    isFetching,
    isRefreshing,
    onRefresh,
    selectedCount,
    onClearSelection,
}: Pick<GenerationListCardProps, "isFetching" | "isRefreshing" | "onRefresh" | "onClearSelection"> & {
    selectedCount: number;
}) {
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
    page,
    pageSize,
    onPageChange,
    onPageSizeChange,
    hasActiveFilters,
    onClearFilters,
    selected,
    onToggleSelect,
    onClearSelection,
    onOpen,
    onDownload,
    onCancel,
    onDelete,
    isDeleting,
    isLoading,
    isFetching,
    isRefreshing,
    errorMessage,
    onRefresh,
    onRetry,
}: GenerationListCardProps) {
    const isEmpty = !isLoading && rows.length === 0;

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
                <>
                    <TableContainer
                        sx={{
                            transition: "opacity .15s",
                            ...(isRefreshing && { opacity: 0.6, pointerEvents: "none" }),
                        }}
                    >
                        <Table
                            aria-label="Generaciones"
                            aria-busy={isLoading || isRefreshing}
                            sx={{ minWidth: 980 }}
                        >
                            <TableHead>
                                <TableRow>
                                    <TableCell padding="checkbox">
                                        <Box component="span" sx={VISUALLY_HIDDEN_SX}>
                                            Seleccionar para descargar o eliminar
                                        </Box>
                                    </TableCell>
                                    {COLUMNS.map((label) => (
                                        <TableCell key={label} sx={{ fontWeight: 600 }}>
                                            {label}
                                        </TableCell>
                                    ))}
                                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                                        Acciones
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {isLoading
                                    ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
                                          <TableRow key={i}>
                                              {Array.from({ length: COLUMN_COUNT }, (__, j) => (
                                                  <TableCell key={j}>
                                                      <Skeleton width="80%" />
                                                  </TableCell>
                                              ))}
                                          </TableRow>
                                      ))
                                    : rows.map((generation) => (
                                          <GenerationRow
                                              key={generation.id}
                                              generation={generation}
                                              selected={selected}
                                              isDeleting={isDeleting}
                                              onToggleSelect={() => onToggleSelect(generation.id)}
                                              onOpen={() => onOpen(generation.id)}
                                              onDownload={onDownload}
                                              onCancel={() => onCancel(generation)}
                                              onDelete={onDelete}
                                          />
                                      ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                    {!isLoading && (
                        <TablePagination
                            component="div"
                            count={totalCount}
                            page={page}
                            rowsPerPage={pageSize}
                            rowsPerPageOptions={[...LIST_PAGE_SIZES]}
                            onPageChange={(_, next) => onPageChange(next)}
                            onRowsPerPageChange={(e) => onPageSizeChange(Number(e.target.value))}
                            labelRowsPerPage="Filas por página"
                            labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
                            getItemAriaLabel={(type) =>
                                type === "next" ? "Ir a la página siguiente" : "Ir a la página anterior"
                            }
                        />
                    )}
                </>
            )}
        </BaseCard>
    );
}
