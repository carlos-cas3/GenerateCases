import { useEffect, useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import FilterAltOffOutlinedIcon from "@mui/icons-material/FilterAltOffOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { isApiError } from "@/shared/api";
import { BaseCard } from "@/shared/components/BaseCard";
import { STATUS_FILTER_OPTIONS } from "@/shared/components/statusConfig";
import { useIdSelection } from "@/shared/hooks/useIdSelection";
import { useManualRefresh } from "@/shared/hooks/useManualRefresh";
import { ConfirmCancelGenerationDialog } from "../components/ConfirmCancelGenerationDialog";
import type { CancelOutcome } from "../components/ConfirmCancelGenerationDialog";
import { ConfirmDeleteGenerationDialog } from "../components/ConfirmDeleteGenerationDialog";
import { GenerationDownloadDialog } from "../components/GenerationDownloadDialog";
import { GenerationListCard } from "../components/GenerationListCard";
import { useGenerationList } from "../hooks/useGenerationList";
import { isActiveStatus } from "../services/generationMappers";
import { generationService } from "../services/generationService";
import type { Generation } from "../types";
import {
    DEFAULT_LIST_FILTERS,
    hasActiveListFilters,
    LIST_PAGE_SIZES,
    paginateGenerations,
    queryGenerations,
} from "../utils/generationListQuery";
import type { GenerationListFilters, GenerationStatusFilter } from "../utils/generationListQuery";
import { createTableContext, HIGHLIGHT_MS, pageOfRow } from "../utils/generationTableContext";
import type { GenerationTableContext } from "../utils/generationTableContext";
import { clearTableReturn, peekTableReturn } from "../utils/generationTableReturn";

/** Motivo legible de un `DELETE` fallido (el 404 no llega aquí: cuenta como ya eliminada). */
function deleteFailureReason(error: unknown): string {
    if (isApiError(error) && error.status === 409) return "La generación sigue en curso y no se puede eliminar.";
    if (isApiError(error) && error.status === 0) return "No se pudo conectar con el servidor.";
    return "No se pudo eliminar. Inténtalo nuevamente.";
}

/**
 * Elimina cada generación con su propio `DELETE` (no hay borrado en lote) sin abortar el resto si
 * una falla. Un 404 se cuenta como eliminada: ya no existe.
 */
async function deleteGenerations(targets: Generation[]) {
    const results = await Promise.allSettled(targets.map(({ id }) => generationService.deleteGeneration(id)));
    const deletedIds: string[] = [];
    const failures: { generation: Generation; reason: string }[] = [];
    results.forEach((result, index) => {
        const generation = targets[index];
        if (result.status === "fulfilled" || (isApiError(result.reason) && result.reason.status === 404))
            deletedIds.push(generation.id);
        else failures.push({ generation, reason: deleteFailureReason(result.reason) });
    });
    return { deletedIds, failures };
}

/** Motivo legible cuando el borrado en lote falló solo en parte (una línea por fallo). */
function partialDeleteMessage(
    total: number,
    deletedCount: number,
    failures: { generation: Generation; reason: string }[],
): string {
    const removed = deletedCount > 0 ? `Se eliminaron ${deletedCount} de ${total}. ` : "";
    const failed = failures.length === 1 ? "1 generación" : `${failures.length} generaciones`;
    return [
        `${removed}No se pudo eliminar ${failed}:`,
        ...failures.map(({ generation, reason }) => `• «${generation.documentName}»: ${reason}`),
    ].join("\n");
}

/** Aviso de borrado completo; con «Eliminar todo» añade cuántas en curso se omitieron. */
function deletedMessage(deletedCount: number, skippedActive: number): string {
    const deleted =
        deletedCount === 1 ? "Generación eliminada." : `${deletedCount} generaciones eliminadas.`;
    if (skippedActive === 0) return deleted;
    return `${deleted} ${skippedActive} en curso no se ${skippedActive === 1 ? "eliminó" : "eliminaron"}.`;
}

export interface GenerationsPageProps {
    /** Abre el pipeline de una generación con la foto de la tabla (la app decide la ruta). */
    onOpenExecution: (executionId: string, context: GenerationTableContext) => void;
}

/** «Historial de generaciones»: buscar, abrir el pipeline, descargar y eliminar (una o varias) y cancelar. */
export function GenerationsPage({ onOpenExecution }: GenerationsPageProps) {
    const { generations, total, isLoading, isFetching, error, reload } = useGenerationList();
    const { refresh, isRefreshing } = useManualRefresh(isFetching, reload);

    // Vuelta desde un pipeline: se lee sin borrar (StrictMode repite el inicializador) y se consume al montar.
    const [tableReturn] = useState(peekTableReturn);
    useEffect(clearTableReturn, []);
    const [filters, setFilters] = useState<GenerationListFilters>(tableReturn?.filters ?? DEFAULT_LIST_FILTERS);
    const [requestedPage, setRequestedPage] = useState(tableReturn?.page ?? 0);
    const [pageSize, setPageSize] = useState<number>(tableReturn?.pageSize ?? LIST_PAGE_SIZES[0]);
    const [highlightId, setHighlightId] = useState(tableReturn?.highlightId);

    const results = useMemo(() => queryGenerations(generations, filters), [generations, filters]);

    // Con datos, la página es la de la fila resaltada; si ya no está en el resultado, la de respaldo.
    if (highlightId !== undefined && !isLoading) {
        const highlightPage = pageOfRow(results, highlightId, pageSize, -1);
        if (highlightPage < 0) setHighlightId(undefined);
        else if (highlightPage !== requestedPage) setRequestedPage(highlightPage);
    }
    useEffect(() => {
        if (highlightId === undefined || isLoading) return;
        const timer = setTimeout(() => setHighlightId(undefined), HIGHLIGHT_MS);
        return () => clearTimeout(timer);
    }, [highlightId, isLoading]);

    const { page, rows } = paginateGenerations(results, requestedPage, pageSize);
    const hasActiveFilters = hasActiveListFilters(filters);

    // Se guardan ids y se derivan las generaciones: al recargar, la selección no queda obsoleta.
    // Se conserva al cambiar de página o de filtros.
    const selection = useIdSelection(generations);
    // Checkbox de cabecera: todo lo filtrado (todas las páginas); no toca lo marcado fuera del filtro.
    const toggleAll = (select: boolean) =>
        selection.toggleMany(
            results.map(({ id }) => id),
            select,
        );

    // Los destinos se conservan al cerrar cada diálogo para no vaciar su animación de salida.
    const [downloadTargets, setDownloadTargets] = useState<Generation[]>([]);
    const [downloadOpen, setDownloadOpen] = useState(false);
    const [cancelTarget, setCancelTarget] = useState<Generation | null>(null);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [notice, setNotice] = useState<CancelOutcome | null>(null);

    const [deleteTargets, setDeleteTargets] = useState<Generation[]>([]);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string>();

    /** Generaciones en curso que «Eliminar todo» dejó fuera (se informa al terminar). */
    const [skippedActive, setSkippedActive] = useState(0);

    const requestDelete = (targets: Generation[], skipped = 0) => {
        setDeleteTargets(targets);
        setSkippedActive(skipped);
        setDeleteError(undefined);
        setDeleteOpen(true);
    };

    const requestDeleteAll = () => {
        const finished = selection.selected.filter(({ status }) => !isActiveStatus(status));
        requestDelete(finished, selection.selected.length - finished.length);
    };

    const confirmDelete = async () => {
        setIsDeleting(true);
        setDeleteError(undefined);
        const total = deleteTargets.length;
        const { deletedIds, failures } = await deleteGenerations(deleteTargets);
        setIsDeleting(false);
        if (deletedIds.length > 0) {
            // Se quitan de la selección para no resucitarla si la lista los vuelve a traer.
            selection.toggleMany(deletedIds, false);
            reload();
        }
        if (failures.length === 0) {
            setDeleteOpen(false);
            setNotice({
                severity: "success",
                message: deletedMessage(total, skippedActive),
            });
            return;
        }
        // Quedan solo las fallidas: el diálogo sigue abierto para reintentar.
        setDeleteTargets(failures.map(({ generation }) => generation));
        setDeleteError(
            total === 1
                ? failures[0].reason
                : partialDeleteMessage(total, deletedIds.length, failures),
        );
    };

    /** Cambio de página pedido por el usuario: quita el resalte, que fija la página de su fila. */
    const changePage = (next: number) => {
        setHighlightId(undefined);
        setRequestedPage(next);
    };
    const changeFilters = (next: GenerationListFilters) => {
        setFilters(next);
        changePage(0);
    };
    const clearFilters = () => changeFilters(DEFAULT_LIST_FILTERS);

    return (
        <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}>
            <Box component="header" sx={{ mb: 3 }}>
                <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                    Historial de generaciones
                </Typography>
            </Box>

            <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <BaseCard sx={{ height: "auto" }}>
                    <Box
                        role="search"
                        aria-label="Filtros de generaciones"
                        sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}
                    >
                        <TextField
                            size="small"
                            label="Buscar por nombre del documento"
                            placeholder="Ej.: historias_usuario"
                            value={filters.query}
                            onChange={(e) => changeFilters({ ...filters, query: e.target.value })}
                            sx={{ flex: "2 1 260px", minWidth: 0 }}
                            slotProps={{
                                htmlInput: { "data-shortcut-search": "" },
                                input: {
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchRoundedIcon fontSize="small" aria-hidden />
                                        </InputAdornment>
                                    ),
                                },
                            }}
                        />
                        <TextField
                            select
                            size="small"
                            label="Estado"
                            value={filters.status}
                            onChange={(e) =>
                                changeFilters({ ...filters, status: e.target.value as GenerationStatusFilter })
                            }
                            sx={{ flex: "1 1 170px", minWidth: 0 }}
                        >
                            {STATUS_FILTER_OPTIONS.map(({ value, label }) => (
                                <MenuItem key={value} value={value}>
                                    {label}
                                </MenuItem>
                            ))}
                        </TextField>
                        <Button
                            variant="text"
                            startIcon={<FilterAltOffOutlinedIcon />}
                            onClick={clearFilters}
                            disabled={!hasActiveFilters}
                            sx={{ flexShrink: 0 }}
                        >
                            Limpiar filtros
                        </Button>
                    </Box>
                </BaseCard>

                <GenerationListCard
                    rows={rows}
                    totalCount={results.length}
                    targetRows={results}
                    loadedCount={generations.length}
                    serverTotal={total}
                    page={page}
                    pageSize={pageSize}
                    onPageChange={changePage}
                    onPageSizeChange={(size) => {
                        setPageSize(size);
                        changePage(0);
                    }}
                    hasActiveFilters={hasActiveFilters}
                    onClearFilters={clearFilters}
                    selected={selection.selected}
                    onToggleSelect={selection.toggle}
                    onToggleAll={toggleAll}
                    onClearSelection={selection.clear}
                    onOpen={(id) =>
                        onOpenExecution(id, createTableContext(results, id, { filters, pageSize, page }))
                    }
                    highlightId={highlightId}
                    onDownload={(targets) => {
                        setDownloadTargets(targets);
                        setDownloadOpen(true);
                    }}
                    onCancel={(generation) => {
                        setCancelTarget(generation);
                        setCancelOpen(true);
                    }}
                    onDelete={(targets) => requestDelete(targets)}
                    onDeleteAll={requestDeleteAll}
                    isDeleting={isDeleting}
                    isLoading={isLoading}
                    isFetching={isFetching}
                    isRefreshing={isRefreshing}
                    errorMessage={error}
                    onRefresh={refresh}
                    onRetry={reload}
                />
            </Box>

            <GenerationDownloadDialog
                open={downloadOpen}
                generations={downloadTargets}
                onClose={() => setDownloadOpen(false)}
                onDownloaded={(fileName) => {
                    setDownloadOpen(false);
                    setNotice({ severity: "success", message: `Descarga iniciada: ${fileName}` });
                }}
            />

            <ConfirmCancelGenerationDialog
                open={cancelOpen}
                generation={cancelTarget}
                onClose={() => setCancelOpen(false)}
                onSettled={(outcome) => {
                    setCancelOpen(false);
                    setNotice(outcome);
                    // La lista no sondea: «Cancelando…» pasa a «Cancelada» al actualizar o volver a entrar.
                    reload();
                }}
            />

            <ConfirmDeleteGenerationDialog
                open={deleteOpen}
                generations={deleteTargets}
                isDeleting={isDeleting}
                errorMessage={deleteError}
                onCancel={() => setDeleteOpen(false)}
                onConfirm={() => void confirmDelete()}
            />

            {notice && (
                <Snackbar
                    open
                    autoHideDuration={5000}
                    onClose={(_, reason) => reason !== "clickaway" && setNotice(null)}
                    anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
                >
                    <Alert severity={notice.severity} variant="filled" onClose={() => setNotice(null)}>
                        {notice.message}
                    </Alert>
                </Snackbar>
            )}
        </Container>
    );
}
