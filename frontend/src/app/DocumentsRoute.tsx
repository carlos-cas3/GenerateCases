import { useNavigate } from "react-router-dom";
import { DocumentsPage } from "@/features/documents";
import { ROUTES } from "./paths";

/**
 * Compone la vista «Documentos»: la feature no conoce rutas; desde el estado vacío se va a
 * «Nueva generación», donde se suben los documentos.
 */
export function DocumentsRoute() {
    const navigate = useNavigate();

    return <DocumentsPage onCreateGeneration={() => navigate(ROUTES.generation)} />;
}
