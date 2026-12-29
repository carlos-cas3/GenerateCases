import { useAsyncData } from "@/shared/hooks/useAsyncData";
import { generationService } from "../services/generationService";
import type { GenerationListPage } from "../types";

/** Máximo que admite el contrato (`limit ≤ 100`); el mismo alcance que el Historial. */
export const LIST_LIMIT = 100;

const NO_GENERATIONS: GenerationListPage = { items: [], total: 0 };

/** Las generaciones más recientes (hasta `LIST_LIMIT`) y el `total` del servidor. Sin polling: se carga al montar y con `reload`. */
export function useGenerationList() {
    const { data, isLoading, isFetching, error, reload } = useAsyncData(
        (signal) => generationService.listGenerations(LIST_LIMIT, signal),
        [],
        {
            errorMessage: "No se pudo cargar la lista de generaciones.",
            initialData: NO_GENERATIONS,
            keepPreviousData: true,
            cacheKey: "generation-list",
        },
    );

    return { generations: data.items, total: data.total, isLoading, isFetching, error, reload };
}
