import { useNavigate } from "react-router-dom";
// Import directo de la página (no del barrel), por la misma razón que en `GenerationRoute.tsx`.
import { GenerationsPage } from "@/features/generation/pages/GenerationsPage";
import { saveTableReturn } from "@/features/generation/utils/generationTableReturn";
import type { GenerationTableContext } from "@/features/generation";
import { executionDetailPath } from "./paths";

/** «Generación»: lista de generaciones; la app decide la ruta del pipeline de cada una. */
export function GenerationsRoute() {
    const navigate = useNavigate();
    const open = (id: string, context: GenerationTableContext) => {
        saveTableReturn(context, id);
        void navigate(executionDetailPath(id), { state: { generationTable: context } });
    };
    return <GenerationsPage onOpenExecution={open} />;
}
