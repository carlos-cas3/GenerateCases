import { useNavigate, useParams } from "react-router-dom";
import { TraceabilityPage } from "@/features/history";
import { ROUTES } from "./paths";

/** Extrae el identificador de la URL y se lo pasa a la página (la feature no conoce el router). */
export function ExecutionDetailRoute() {
    const { executionId = "" } = useParams();
    const navigate = useNavigate();

    return (
        <TraceabilityPage
            // Otra ejecución = estado nuevo (aviso «no encontrada» limpio).
            key={executionId}
            executionId={executionId}
            onBack={() => navigate(ROUTES.results)}
        />
    );
}
