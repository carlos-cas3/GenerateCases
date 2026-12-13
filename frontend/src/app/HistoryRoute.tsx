import { useNavigate } from "react-router-dom";
// Import directo del hook (no del barrel) para que historial y comparación queden en chunks separados.
import { useComparisonSelection } from "@/features/comparison/hooks/useComparisonSelection";
import { HistoryPage } from "@/features/history";
import { historyDetailPath, ROUTES } from "./paths";

/**
 * Aquí se conectan dos features entre sí.
 * «history» no conoce a «comparison»: avisa «quiero comparar este par» y la app decide
 * guardar la selección y navegar.
 */
export function HistoryRoute() {
    const navigate = useNavigate();
    const { selectPair } = useComparisonSelection();

    return (
        <HistoryPage
            onCompare={(pair) => {
                selectPair(pair);
                navigate(ROUTES.comparison);
            }}
            onView={(record) => navigate(historyDetailPath(record.id))}
        />
    );
}
