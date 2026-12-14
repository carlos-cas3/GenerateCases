import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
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
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";
import ViewTimelineRoundedIcon from "@mui/icons-material/ViewTimelineRounded";
import { BaseCard } from "@/shared/components/BaseCard";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import type { Generation } from "../types";
import { currentStageLabel, GENERATION_STATUS_LABEL, LIST_PAGE_SIZES } from "../utils/generationListQuery";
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
    onOpen: (generationId: string) => void;
    isLoading: boolean;
    /** Hay una consulta en curso (primera carga o «Actualizar»). */
    isFetching: boolean;
    errorMessage?: string;
    onReload: () => void;
}

const COLUMNS = ["Documento", "Fecha", "Estado", "Etapa actual", "Avance", "Clustering"];
const SKELETON_ROWS = 5;

function GenerationRow({ generation, onOpen }: { generation: Generation; onOpen: () => void }) {
    const progress = stageProgress(generation.stages);
    const finished = progress.completed + progress.skipped;
    const stageLabel = currentStageLabel(generation);
    const createdAt = formatDateTime(generation.createdAt);

    return (
        <TableRow hover>
            <TableCell sx={{ maxWidth: 280 }}>
                <Typography variant="body2" noWrap title={generation.documentName} sx={{ fontWeight: 600 }}>
                    {generation.documentName}
                </Typography>
            </TableCell>
            <TableCell sx={{ whiteSpace: "nowrap" }}>{createdAt}</TableCell>
            <TableCell>
                <StatusChip status={generation.status} label={GENERATION_STATUS_LABEL[generation.status]} />
            </TableCell>
            <TableCell sx={{ maxWidth: 240 }}>
                <Typography variant="body2" noWrap title={stageLabel}>
                    {stageLabel}
                </Typography>
            </TableCell>
            <TableCell>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <LinearProgress
                        variant="determinate"
                        value={progress.percent}
                        color={
                            generation.status === "failed"
                                ? "error"
                                : generation.status === "completed"
                                  ? "success"
                                  : "primary"
                        }
                        aria-label={`Avance de ${generation.documentName}`}
                        sx={{ width: 72, height: 6, borderRadius: 3, bgcolor: "divider" }}
                    />
                    <Typography variant="caption" color="text.secondary">
                        {finished}/{progress.total}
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
            <TableCell align="right">
                <Tooltip title="Ver pipeline" describeChild>
                    <IconButton
                        size="small"
                        color="primary"
                        aria-label={`Ver pipeline de ${generation.documentName}, ${createdAt}`}
                        onClick={onOpen}
                    >
                        <ViewTimelineRoundedIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            </TableCell>
        </TableRow>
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
    onOpen,
    isLoading,
    isFetching,
    errorMessage,
    onReload,
}: GenerationListCardProps) {
    const isEmpty = !isLoading && rows.length === 0;

    return (
        <BaseCard
            title="Generaciones"
            description="Se muestran hasta 100 generaciones, de la más reciente a la más antigua."
            headerAction={
                <Button
                    size="small"
                    variant="outlined"
                    startIcon={<RefreshRoundedIcon />}
                    onClick={onReload}
                    disabled={isFetching}
                >
                    Actualizar
                </Button>
            }
            sx={{ height: "auto" }}
        >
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
                        <Button size="small" onClick={onReload}>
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
                    <TableContainer>
                        <Table aria-label="Generaciones" aria-busy={isLoading} sx={{ minWidth: 900 }}>
                            <TableHead>
                                <TableRow>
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
                                              {Array.from({ length: COLUMNS.length + 1 }, (__, j) => (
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
                                              onOpen={() => onOpen(generation.id)}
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
