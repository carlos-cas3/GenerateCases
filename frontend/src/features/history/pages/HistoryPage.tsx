import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Snackbar from "@mui/material/Snackbar";
import Typography from "@mui/material/Typography";
import { ConfirmCancelGenerationDialog, isActiveStatus } from "@/features/generation";
import type { CancelOutcome } from "@/features/generation";
import { isApiError } from "@/shared/api";
import { useIdSelection } from "@/shared/hooks/useIdSelection";
import { useManualRefresh } from "@/shared/hooks/useManualRefresh";
import { ConfirmDeleteDialog } from "../components/ConfirmDeleteDialog";
import { ExecutionFiltersCard } from "../components/ExecutionFiltersCard";
import { ExecutionHistoryTableCard } from "../components/ExecutionHistoryTableCard";
import { ResultsDownloadDialog } from "../components/ResultsDownloadDialog";
import { useDownloadExecutions } from "../hooks/useDownloadExecutions";
import { useExecutions } from "../hooks/useExecutions";
import type { RemoveFailure } from "../hooks/useExecutions";
import { useHistoryQuery } from "../hooks/useHistoryQuery";
import type { ExecutionRecord } from "../types";

/** Motivo legible de un borrado fallido (sin punto final: va dentro de una frase o lista). */
function deleteFailureReason(error: unknown): string {
    if (isApiError(error) && error.status === 409)
        return "La generación sigue en curso y no se puede eliminar";
    if (isApiError(error) && error.status === 0)
        return "No se pudo conectar con el servidor";
    return "No se pudo completar la eliminación. Inténtalo nuevamente";
}

/** Error del diálogo tras un borrado con fallos: cuántas se eliminaron y cuáles quedan, con su motivo. */
function deleteErrorMessage(attempted: number, failures: RemoveFailure[]): string {
    if (attempted === 1) return `${deleteFailureReason(failures[0].error)}.`;
    const failed =
        failures.length === 1
            ? "No se pudo eliminar 1 generación"
            : `No se pudieron eliminar ${failures.length} generaciones`;
    const details = failures
        .map(({ record, error }) => `«${record.documentName}» (${deleteFailureReason(error)})`)
        .join(", ");
    return `Se eliminaron ${attempted - failures.length} de ${attempted}. ${failed}: ${details}.`;
}

/** Aviso de «Eliminar todo» cuando dejó fuera generaciones en curso. */
function skippedActiveMessage(deletedCount: number, skipped: number): string {
    const deleted = deletedCount === 1 ? "Generación eliminada." : `${deletedCount} generaciones eliminadas.`;
    return `${deleted} ${skipped} en curso no se ${skipped === 1 ? "eliminó" : "eliminaron"}.`;
}

export interface HistoryPageProps {
    /** La página no sabe adónde se navega: eso lo decide quien compone las features (app/routes). */
    onView?: (record: ExecutionRecord) => void;
}

/** Orquesta header, filtros, tabla y los modales de descarga, cancelación y eliminación. */
export function HistoryPage({ onView }: HistoryPageProps) {
    const { records, total, isLoading, isFetching, error, reload, remove } = useExecutions();
    const { refresh, isRefreshing } = useManualRefresh(isFetching, reload);
    const query = useHistoryQuery(records);

    // Se guardan ids y se derivan los registros: si se elimina o actualiza uno, la selección no queda obsoleta.
    // La selección se conserva al cambiar de página o de filtros.
    const selection = useIdSelection(records);
    // Checkbox de cabecera: todo lo filtrado (todas las páginas); no toca lo marcado fuera del filtro.
    const toggleAll = (select: boolean) =>
        selection.toggleMany(
            query.filteredRows.map((r) => r.id),
            select,
        );

    const [deleteTargets, setDeleteTargets] = useState<ExecutionRecord[]>([]);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string>();
    /** Generaciones en curso que «Eliminar todo» dejó fuera (se informa al terminar). */
    const [skippedActive, setSkippedActive] = useState(0);

    // El destino se conserva al cerrar el diálogo para no vaciar su animación de salida.
    const [cancelTarget, setCancelTarget] = useState<ExecutionRecord | null>(null);
    const [cancelOpen, setCancelOpen] = useState(false);

    // ---- Descarga (reutiliza la misma selección múltiple que eliminar) ----
    const downloads = useDownloadExecutions();
    const [downloadTargets, setDownloadTargets] = useState<ExecutionRecord[]>(
        [],
    );
    const [downloadOpen, setDownloadOpen] = useState(false);
    const [notice, setNotice] = useState<CancelOutcome | null>(null);

    const requestDownload = (targets: ExecutionRecord[]) => {
        setDownloadTargets(targets);
        setDownloadOpen(true);
    };

    const requestDelete = (targets: ExecutionRecord[], skipped = 0) => {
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
        try {
            const { deletedIds, failures } = await remove(deleteTargets);
            selection.toggleMany(deletedIds, false);
            if (failures.length === 0) {
                setDeleteOpen(false);
                if (skippedActive > 0)
                    setNotice({
                        severity: "success",
                        message: skippedActiveMessage(deletedIds.length, skippedActive),
                    });
                return;
            }
            // Quedan solo las fallidas: el diálogo sigue abierto para reintentar.
            setDeleteTargets(failures.map(({ record }) => record));
            setDeleteError(deleteErrorMessage(deleteTargets.length, failures));
        } catch {
            setDeleteError(
                "No se pudo completar la eliminación. Inténtalo nuevamente.",
            );
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}>
            <Box
                component="header"
                sx={{
                    mb: 3,
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 2,
                    flexWrap: "wrap",
                }}
            >
                <Box>
                    <Typography
                        variant="h5"
                        component="h1"
                        sx={{ fontWeight: 700 }}
                    >
                        Resultados
                    </Typography>
                </Box>
            </Box>

            <Box
                sx={{
                    display: "grid",
                    gap: { xs: 2, md: 3 },
                    gridTemplateColumns: "minmax(0, 1fr)",
                }}
            >
                <ExecutionFiltersCard
                    filters={query.filters}
                    onFiltersChange={query.changeFilters}
                    onClear={query.clearFilters}
                    hasActiveFilters={query.hasActiveFilters}
                />
                <ExecutionHistoryTableCard
                    rows={query.rows}
                    totalCount={query.totalCount}
                    targetRows={query.filteredRows}
                    loadedCount={records.length}
                    serverTotal={total}
                    hasActiveFilters={query.hasActiveFilters}
                    onClearFilters={query.clearFilters}
                    sort={query.sort}
                    onSortChange={query.changeSort}
                    page={query.page}
                    pageSize={query.pageSize}
                    onPageChange={query.setPage}
                    onPageSizeChange={query.changePageSize}
                    selected={selection.selected}
                    onToggleSelect={(record) => selection.toggle(record.id)}
                    onToggleAll={toggleAll}
                    onClearSelection={selection.clear}
                    // «Ver resultados» lo conecta quien compone la página (ver app/HistoryRoute.tsx).
                    onView={(record) => onView?.(record)}
                    onDeleteRequest={(targets) => requestDelete(targets)}
                    onDeleteAll={requestDeleteAll}
                    onCancelRequest={(record) => {
                        setCancelTarget(record);
                        setCancelOpen(true);
                    }}
                    onDownloadRequest={requestDownload}
                    isDownloadBusy={downloads.isBusy}
                    isDeleting={isDeleting}
                    isLoading={isLoading}
                    isFetching={isFetching}
                    isRefreshing={isRefreshing}
                    onRefresh={refresh}
                    errorMessage={error}
                    onRetry={reload}
                />
            </Box>

            <ConfirmDeleteDialog
                open={deleteOpen}
                items={deleteTargets}
                isDeleting={isDeleting}
                errorMessage={deleteError}
                onCancel={() => setDeleteOpen(false)}
                onConfirm={confirmDelete}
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

            <ResultsDownloadDialog
                open={downloadOpen}
                items={downloadTargets}
                download={downloads.download}
                progress={downloads.progress}
                onClose={() => setDownloadOpen(false)}
                onDownloaded={(fileName) => {
                    setDownloadOpen(false);
                    setNotice({ severity: "success", message: `Descarga iniciada: ${fileName}` });
                }}
            />

            {notice && (
                <Snackbar
                    open
                    autoHideDuration={4000}
                    onClose={(_, reason) =>
                        reason !== "clickaway" && setNotice(null)
                    }
                    anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
                >
                    <Alert
                        severity={notice.severity}
                        variant="filled"
                        onClose={() => setNotice(null)}
                    >
                        {notice.message}
                    </Alert>
                </Snackbar>
            )}
        </Container>
    );
}
