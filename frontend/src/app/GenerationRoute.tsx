import { useNavigate } from "react-router-dom";
// Import directo de la página (no del barrel): el barrel re-exporta `ExecutionPage` y el pipeline
// del historial, que así se quedan en sus chunks async (ver `lazyRoutes.tsx`).
import { GenerationPage } from "@/features/generation/pages/GenerationPage";
import { executionDetailPath } from "./paths";

/** «Nueva generación»: la feature avisa qué ejecución abrir y la app decide la ruta. */
export function GenerationRoute() {
    const navigate = useNavigate();
    return <GenerationPage onOpenExecution={(id) => navigate(executionDetailPath(id))} />;
}
