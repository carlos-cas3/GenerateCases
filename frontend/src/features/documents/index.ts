/**
 * API pública de la feature «documents» (archivos subidos: listar, descargar y eliminar).
 * La capa app importa SOLO desde aquí, nunca rutas internas.
 */
export { DocumentsPage } from "./pages/DocumentsPage";
export type { DocumentsPageProps } from "./pages/DocumentsPage";
export { LocalFilePreviewDialog } from "./components/LocalFilePreviewDialog";
export type { LocalFilePreviewDialogProps } from "./components/LocalFilePreviewDialog";
export type { DocumentRecord, DocumentFileType } from "./types";
