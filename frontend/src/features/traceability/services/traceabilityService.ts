/**
 * Lectura de los resultados de una generación (F12-01). Usa el cliente HTTP único (`request`);
 * ninguna consulta por nodo: las listas se piden una vez al abrir la vista y el detalle de un CP
 * solo al abrir su drawer.
 */
import { ApiError, request } from "@/shared/api";
import type {
    ClusterListDto,
    PageDto,
    RequirementDto,
    ResultsBundleDto,
    TestCaseDto,
    TestCaseSummaryDto,
    TraceabilityBundleDto,
    TraceabilityItemDto,
    UserStoryDto,
} from "./traceabilityDto";

/** Máximo que acepta la API por página. */
export const PAGE_LIMIT = 100;
/** Tope de seguridad: más páginas que esto se considera un error visible, no un grafo a medias. */
export const MAX_PAGES = 20;

export const TOO_MANY_PAGES = "TOO_MANY_PAGES";

/** Recorre todas las páginas de una lista hasta cubrir `pagination.total`. */
async function fetchAllPages<T>(path: string, signal?: AbortSignal): Promise<T[]> {
    const items: T[] = [];
    for (let page = 0; page < MAX_PAGES; page += 1) {
        const offset = page * PAGE_LIMIT;
        const response = await request<PageDto<T>>(
            `${path}?limit=${PAGE_LIMIT}&offset=${offset}`,
            { signal },
        );
        items.push(...response.items);
        const total = response.pagination?.total ?? items.length;
        if (items.length >= total || response.items.length === 0) return items;
    }
    throw new ApiError(
        200,
        TOO_MANY_PAGES,
        `La generación tiene más de ${MAX_PAGES * PAGE_LIMIT} elementos en una lista; la vista no puede mostrarla completa.`,
    );
}

const base = (generationId: string) =>
    `/generations/${encodeURIComponent(generationId)}`;

export const traceabilityService = {
    /** Las cinco lecturas de la vista, en paralelo; si alguna falla, falla la carga entera. */
    async getBundle(
        generationId: string,
        signal?: AbortSignal,
    ): Promise<TraceabilityBundleDto> {
        const root = base(generationId);
        const [userStories, requirements, clusters, testCases, traceability] =
            await Promise.all([
                fetchAllPages<UserStoryDto>(`${root}/user-stories`, signal),
                fetchAllPages<RequirementDto>(`${root}/requirements`, signal),
                request<ClusterListDto>(`${root}/clusters`, { signal }),
                fetchAllPages<TestCaseSummaryDto>(`${root}/test-cases`, signal),
                fetchAllPages<TraceabilityItemDto>(`${root}/traceability`, signal),
            ]);
        return { userStories, requirements, clusters, testCases, traceability };
    },

    /** Todo en una petición, con los pasos de cada CP: alimenta el mapa y la lectura (d-35). */
    getResults(generationId: string, signal?: AbortSignal): Promise<ResultsBundleDto> {
        return request<ResultsBundleDto>(`${base(generationId)}/results-bundle`, { signal });
    },

    getTestCase(
        generationId: string,
        testCaseId: string,
        signal?: AbortSignal,
    ): Promise<TestCaseDto> {
        return request<TestCaseDto>(
            `${base(generationId)}/test-cases/${encodeURIComponent(testCaseId)}`,
            { signal },
        );
    },
};
