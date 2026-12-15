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
    onDownload: (generations: Generation[]) => void;
    onCancel: (generation: Generation) => void;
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

const spin = keyframes({ to: { transform: "rotate(360deg)" } });

const progressColor = (status: Generation["status"]) => {
    if (status === "failed") return "error";
    if (status === "completed") return "success";
    return status === "cancelled" ? "inherit" : "primary";
};

/** X de «Cancelar»: activa solo mientras la generación está en curso y no se ha pedido cancelar. */
function CancelAction({
    generation,
    rowLabel,
    onCancel,
}: {
    generation: Generation;
    rowLabel: string;
    onCancel: () => void;
}) {
    const cancelling = isCancelling(generation);
    const isActive = isActiveStatus(generation.status);
    const title = cancelling
        ? "Cancelando…"
        : isActive
          ? "Cancelar generación"
          : "Solo disponible mientras la generación está en curso";
    return (
        <Tooltip title={title} describeChild>
            {/* Un botón deshabilitado no emite eventos: el span sostiene el tooltip. */}
            <span>
                <IconButton
                    size="small"
                    color="error"
                    aria-label={`${cancelling ? "Cancelando" : "Cancelar"} la generación de ${rowLabel}`}
                    disabled={!isActive || cancelling}
                    onClick={onCancel}
                >
                    {cancelling ? (
                        <CircularProgress size={16} color="inherit" sx={{ m: "2px" }} />
                    ) : (
                        <CloseRoundedIcon fontSize="small" />
                    )}
                </IconButton>
            </span>
        </Tooltip>
    );
}

interface GenerationRowProps {
    generation: Generation;
    isSelected: boolean;
    onToggleSelect: () => void;
    onOpen: () => void;
    onDownload: () => void;
    onCancel: () => void;
}

function GenerationRow({
    generation,
    isSelected,
    onToggleSelect,
    onOpen,
    onDownload,
    onCancel,
}: GenerationRowProps) {
    const progress = stageProgress(generation.stages);
    const createdAt = formatDateTime(generation.createdAt);
    const rowLabel = `${generation.documentName}, ${createdAt}`;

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
                <Tooltip title="Ver pipeline" describeChild>
                    <IconButton
                        size="small"
                        color="success"
                        aria-label={`Ver pipeline de ${rowLabel}`}
                        onClick={onOpen}
                    >
                        <VisibilityOutlinedIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
                <Tooltip title="Descargar configuración y resultados" describeChild>
                    <IconButton
                        size="small"
                        color="primary"
                        aria-label={`Descargar configuración y resultados de ${rowLabel}`}
                        onClick={onDownload}
                    >
                        <FileDownloadOutlinedIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
                <CancelAction generation={generation} rowLabel={rowLabel} onCancel={onCancel} />
            </TableCell>
        </TableRow>
    );
}

/** Cabecera en dos bloques: texto a la izquierda y «Actualizar» siempre pegado a la derecha. */
function ListHeader({
    isFetching,
    isRefreshing,
    onRefresh,
}: Pick<GenerationListCardProps, "isFetching" | "isRefreshing" | "onRefresh">) {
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
            <Box sx={{ flexShrink: 0, ml: "auto" }}>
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
            header={<ListHeader isFetching={isFetching} isRefreshing={isRefreshing} onRefresh={onRefresh} />}
            sx={{ height: "auto" }}
        >
            {/* Alto reservado: la barra aparece y desaparece sin mover la tabla. */}
            <Box sx={{ height: 3, mb: 1 }}>
                {isRefreshing && (
                    <LinearProgress aria-label="Actualizando generaciones" sx={{ height: 3, borderRadius: 2 }} />
                )}
            </Box>

            {selected.length > 0 && (
                <Box
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 1.5,
                        mb: 1.5,
                        px: 2,
                        py: 1,
                        borderRadius: "10px",
                        bgcolor: "action.hover",
                    }}
                >
                    <Typography variant="body2" aria-live="polite" sx={{ fontWeight: 600 }}>
                        {selected.length} {selected.length === 1 ? "seleccionada" : "seleccionadas"}
                    </Typography>
                    <Button size="small" onClick={onClearSelection}>
                        Limpiar selección
                    </Button>
                    <Button
                        size="small"
                        variant="contained"
                        startIcon={<FileDownloadOutlinedIcon />}
                        onClick={() => onDownload(selected)}
                        sx={{ ml: "auto" }}
                    >
                        Descargar ({selected.length})
                    </Button>
                </Box>
            )}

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
                                            Seleccionar para descargar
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
                                              isSelected={selected.some(({ id }) => id === generation.id)}
                                              onToggleSelect={() => onToggleSelect(generation.id)}
                                              onOpen={() => onOpen(generation.id)}
                                              onDownload={() => onDownload([generation])}
                                              onCancel={() => onCancel(generation)}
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
