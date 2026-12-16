import { useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Snackbar from "@mui/material/Snackbar";
import Typography from "@mui/material/Typography";
import { normalize } from "@/shared/utils/textSearch";
import { ConfirmDeleteDocumentDialog } from "../components/ConfirmDeleteDocumentDialog";
import type { DeleteDialogError } from "../components/ConfirmDeleteDocumentDialog";
import { ConfirmDownloadDocumentsDialog } from "../components/ConfirmDownloadDocumentsDialog";
import { DocumentFiltersCard } from "../components/DocumentFiltersCard";
import { DocumentPreviewDialog } from "../components/DocumentPreviewDialog";
import { DocumentsTableCard } from "../components/DocumentsTableCard";
import { DEFAULT_DOCUMENT_FILTERS, PAGE_SIZE_OPTIONS } from "../constants";
import type { PageSize } from "../constants";
import { useDocumentDownload } from "../hooks/useDocumentDownload";
import type { DownloadFailure } from "../hooks/useDocumentDownload";
import { useDocuments } from "../hooks/useDocuments";
import type { DeleteFailure } from "../hooks/useDocuments";
import type { DocumentFilters, DocumentRecord } from "../types";
import { deleteErrorReason, downloadErrorMessage, isDocumentGone, isDocumentInUse } from "../utils/messages";

export interface DocumentsPageProps {
    /** Estado vacío: abre «Nueva generación» (la app decide la ruta). */
    onCreateGeneration?: () => void;
}

interface Notice {
    severity: "success" | "info" | "warning" | "error";
    message: string;
}

/** Error que se muestra dentro del diálogo de eliminar tras un intento con fallos (§5.6). */
function deleteDialogError(failed: DeleteFailure[], attempted: number): DeleteDialogError {
    const inUse = failed.some((failure) => isDocumentInUse(failure.error));
    if (failed.length === 1 && attempted === 1) {
        return { message: deleteErrorReason(failed[0].error), inUse };
    }
    return {
        message: `${failed.length} de ${attempted} no se pudieron eliminar.`,
        details: failed.map((failure) => `${failure.document.filename}: ${deleteErrorReason(failure.error)}`),
        inUse,
    };
}

/** Aviso tras una descarga fallida o parcial (O-3: ZIP con los que llegaron + aviso de los fallidos). */
function downloadFailureNotice(failed: DownloadFailure[], saved: boolean): Notice {
    if (failed.length === 1) {
        const message = downloadErrorMessage(failed[0].document, failed[0].error);
        return {
            severity: saved ? "warning" : "error",
            message: saved ? `ZIP descargado sin un archivo. ${message}` : message,
        };
    }
    const names = failed.map((failure) => `«${failure.document.filename}»`).join(", ");
    return saved
        ? { severity: "warning", message: `ZIP descargado sin ${failed.length} archivos que no se pudieron obtener: ${names}.` }
        : { severity: "error", message: `No se pudo descargar ningún archivo (${names}). Inténtalo nuevamente.` };
}

/** Vista «Documentos»: listar, filtrar, descargar el original (o un ZIP) y eliminar. */
export function DocumentsPage({ onCreateGeneration }: DocumentsPageProps) {
    const { documents, total, isLoading, error, reload, removeDocuments } = useDocuments();

    // ---- Filtros (nombre AND tipo) y paginación en cliente sobre lo cargado (limit=100) ----
    const [filters, setFilters] = useState<DocumentFilters>(DEFAULT_DOCUMENT_FILTERS);
    const [page, setPage] = useState(0);
    const [pageSize, setPageSize] = useState<PageSize>(PAGE_SIZE_OPTIONS[0]);
    const hasActiveFilters = filters.query.trim() !== "" || filters.type !== "all";
    const filtered = useMemo(() => {
        const needle = normalize(filters.query);
        return documents.filter(
            (d) =>
                (filters.type === "all" || d.fileType === filters.type) &&
                (!needle || normalize(d.filename).includes(needle)),
        );
    }, [documents, filters]);
    // Al eliminar puede quedar una página vacía: se muestra la última que tenga filas.
    const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
    const currentPage = Math.min(page, lastPage);
    const rows = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

    // Cambiar un filtro vuelve a la página 1; la selección se conserva (como en Resultados/Historial).
    const changeFilters = (next: DocumentFilters) => {
        setFilters(next);
        setPage(0);
    };
    const clearFilters = () => changeFilters(DEFAULT_DOCUMENT_FILTERS);

    // ---- Selección por ids (sobrevive a filtros y página; se deriva de la lista vigente) ----
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const selected = useMemo(
        () => documents.filter((d) => selectedIds.includes(d.id)),
        [documents, selectedIds],
    );
    const toggleSelect = (document: DocumentRecord) =>
        setSelectedIds((ids) =>
            ids.includes(document.id) ? ids.filter((id) => id !== document.id) : [...ids, document.id],
        );
    const togglePage = (pageRows: DocumentRecord[], select: boolean) => {
        const pageIds = pageRows.map((d) => d.id);
        setSelectedIds((ids) =>
            select
                ? [...ids, ...pageIds.filter((id) => !ids.includes(id))]
                : ids.filter((id) => !pageIds.includes(id)),
        );
    };

    const [notice, setNotice] = useState<Notice | null>(null);

    // ---- Descarga: 1 directa; varias con confirmación y ZIP ----
    const downloads = useDocumentDownload();
    const [downloadTargets, setDownloadTargets] = useState<DocumentRecord[]>([]);
    const [downloadOpen, setDownloadOpen] = useState(false);

    const runDownload = async (targets: DocumentRecord[]) => {
        const outcome = await downloads.download(targets);
        if (outcome.kind === "busy" || outcome.kind === "aborted") return;
        if (outcome.kind === "zip-error") {
            setNotice({ severity: "error", message: "No se pudo armar el ZIP. Inténtalo nuevamente." });
            return;
        }
        // Un 404 significa que la lista está desactualizada (otra pestaña lo borró).
        if (outcome.failed.some((failure) => isDocumentGone(failure.error))) reload();
        if (outcome.kind === "failed") {
            setNotice(downloadFailureNotice(outcome.failed, false));
        } else if (outcome.failed.length > 0) {
            setNotice(downloadFailureNotice(outcome.failed, true));
        } else {
            setNotice({ severity: "success", message: `Descarga iniciada: ${outcome.fileName}` });
        }
    };

    const requestDownload = (targets: DocumentRecord[]) => {
        if (targets.length === 1) {
            void runDownload(targets); // un documento: descarga directa, sin diálogo
            return;
        }
        setDownloadTargets(targets);
        setDownloadOpen(true);
    };

    const confirmDownload = async () => {
        await runDownload(downloadTargets);
        setDownloadOpen(false);
    };

    // ---- Vista previa: de a un documento; el documento se conserva al cerrar (animación de salida) ----
    const [previewDocument, setPreviewDocument] = useState<DocumentRecord | null>(null);
    const [previewOpen, setPreviewOpen] = useState(false);
    const requestPreview = (document: DocumentRecord) => {
        setPreviewDocument(document);
        setPreviewOpen(true);
    };

    // ---- Eliminar: allSettled; 409 visible dentro del diálogo ----
    const [deleteTargets, setDeleteTargets] = useState<DocumentRecord[]>([]);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<DeleteDialogError>();

    const requestDelete = (targets: DocumentRecord[]) => {
        setDeleteTargets(targets);
        setDeleteError(undefined);
        setDeleteOpen(true);
    };

    const confirmDelete = async () => {
        if (isDeleting) return;
        setIsDeleting(true);
        setDeleteError(undefined);
        try {
            const attempted = deleteTargets.length;
            const { deletedIds, failed } = await removeDocuments(deleteTargets);
            setSelectedIds((ids) => ids.filter((id) => !deletedIds.includes(id)));
            if (failed.length === 0) {
                setDeleteOpen(false);
                setNotice({
                    severity: "success",
                    message: attempted === 1 ? "Documento eliminado" : `${attempted} documentos eliminados`,
                });
                return;
            }
            // Solo los fallidos quedan como objetivo para reintentar (un 409 exige borrar antes sus generaciones).
            setDeleteTargets(failed.map((failure) => failure.document));
            setDeleteError(deleteDialogError(failed, attempted));
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}>
            <Box component="header" sx={{ mb: 3 }}>
                <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                    Documentos
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Consulta, descarga o elimina los documentos que se subieron para generar casos de prueba.
                </Typography>
            </Box>

            <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <DocumentFiltersCard
                    filters={filters}
                    onFiltersChange={changeFilters}
                    onClear={clearFilters}
                    hasActiveFilters={hasActiveFilters}
                />
                <DocumentsTableCard
                    rows={rows}
                    filteredCount={filtered.length}
                    loadedCount={documents.length}
                    serverTotal={total}
                    hasActiveFilters={hasActiveFilters}
                    onClearFilters={clearFilters}
                    page={currentPage}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(size) => {
                        setPageSize(size);
                        setPage(0);
                    }}
                    selected={selected}
                    onToggleSelect={toggleSelect}
                    onTogglePage={togglePage}
                    onClearSelection={() => setSelectedIds([])}
                    onDownloadRequest={requestDownload}
                    onDeleteRequest={requestDelete}
                    onPreviewRequest={requestPreview}
                    downloadingIds={downloads.activeIds}
                    isLoading={isLoading}
                    errorMessage={error}
                    onRetry={reload}
                    onCreateGeneration={onCreateGeneration}
                />
            </Box>

            <DocumentPreviewDialog
                open={previewOpen}
                document={previewDocument}
                onClose={() => setPreviewOpen(false)}
                onDownload={(document) => requestDownload([document])}
                onDocumentGone={reload}
                isDownloading={!!previewDocument && downloads.activeIds.includes(previewDocument.id)}
            />

            <ConfirmDeleteDocumentDialog
                open={deleteOpen}
                items={deleteTargets}
                isDeleting={isDeleting}
                error={deleteError}
                onCancel={() => setDeleteOpen(false)}
                onConfirm={confirmDelete}
            />

            <ConfirmDownloadDocumentsDialog
                open={downloadOpen}
                items={downloadTargets}
                isDownloading={downloads.isDownloading}
                onCancel={() => setDownloadOpen(false)}
                onConfirm={confirmDownload}
            />

            {notice && (
                <Snackbar
                    open
                    autoHideDuration={notice.severity === "success" ? 4000 : 8000}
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
