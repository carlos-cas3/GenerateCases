import { useNavigate, useParams } from "react-router-dom";
import { ExecutionPage } from "@/features/generation";
import { resultDetailPath, ROUTES } from "./paths";

/** Extrae el identificador de la URL y se lo pasa a la vista de seguimiento (la feature no conoce el router). */
export function ExecutionRoute() {
    const { executionId = "" } = useParams();
    const navigate = useNavigate();

    return (
        <ExecutionPage
            // Otra ejecución = estado nuevo (diálogo cerrado, aviso «no disponible» limpio).
            key={executionId}
            executionId={executionId}
            onBack={() => navigate(ROUTES.generationList)}
            onViewResults={() => navigate(resultDetailPath(executionId))}
        />
    );
}
