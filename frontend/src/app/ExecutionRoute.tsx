import { useEffect, useMemo } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
    asGenerationTableContext,
    clearTableReturn,
    ExecutionPage,
    saveTableReturn,
    tableNeighbors,
} from "@/features/generation";
import { executionDetailPath, resultDetailPath, ROUTES } from "./paths";

/**
 * Extrae el identificador de la URL y se lo pasa a la vista de seguimiento (la feature no conoce el
 * router). Si se abrió desde el Historial, `location.state` trae la foto de su tabla: con ella se
 * navega entre filas y se deja lista la vuelta a la fila que se está viendo.
 */
export function ExecutionRoute() {
    const { executionId = "" } = useParams();
    const navigate = useNavigate();
    const state = useLocation().state as { generationTable?: unknown } | null;
    const context = useMemo(() => asGenerationTableContext(state?.generationTable), [state]);

    useEffect(() => {
        if (context) saveTableReturn(context, executionId);
        else clearTableReturn();
    }, [context, executionId]);

    return (
        <ExecutionPage
            // Otra ejecución = estado nuevo (diálogo cerrado, aviso «no disponible» limpio).
            key={executionId}
            executionId={executionId}
            tableNavigation={
                context && {
                    ...tableNeighbors(context.rows, executionId),
                    onNavigate: (id) =>
                        navigate(executionDetailPath(id), { state: { generationTable: context } }),
                }
            }
            onBack={() => navigate(ROUTES.generationList)}
            onViewResults={() => navigate(resultDetailPath(executionId))}
        />
    );
}
