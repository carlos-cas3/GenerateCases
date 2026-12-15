import { useNavigate } from "react-router-dom";
import { HistoryPage } from "@/features/history";
import { resultDetailPath } from "./paths";

/**
 * Compone la vista de Resultados: «history» no sabe adónde se navega; aquí «Ver resultados»
 * abre la ficha de la generación (`/results/:id`).
 */
export function HistoryRoute() {
    const navigate = useNavigate();

    return <HistoryPage onView={(record) => navigate(resultDetailPath(record.id))} />;
}
