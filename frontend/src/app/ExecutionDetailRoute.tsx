import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { TraceabilityPage } from "@/features/history";
import type { TraceabilityLocation } from "@/features/traceability";
import { ROUTES } from "./paths";

const VIEW_PARAM = "vista";
const READING = "lectura";
const SELECTED_PARAM = "sel";

/**
 * Extrae el identificador, el modo y el artefacto elegido de la URL y se los pasa a la página (la
 * feature no conoce el router). Elegir un artefacto no añade entradas al historial: «Atrás» sale.
 */
export function ExecutionDetailRoute() {
    const { executionId = "" } = useParams();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();

    const changeLocation = ({ view, selectedId }: TraceabilityLocation) => {
        const next = new URLSearchParams();
        if (view === "reading") next.set(VIEW_PARAM, READING);
        if (selectedId) next.set(SELECTED_PARAM, selectedId);
        setParams(next, { replace: true });
    };

    return (
        <TraceabilityPage
            // Otra ejecución = estado nuevo (aviso «no encontrada» limpio).
            key={executionId}
            executionId={executionId}
            location={{
                view: params.get(VIEW_PARAM) === READING ? "reading" : "map",
                selectedId: params.get(SELECTED_PARAM),
            }}
            onLocationChange={changeLocation}
            onBack={() => navigate(ROUTES.results)}
        />
    );
}
