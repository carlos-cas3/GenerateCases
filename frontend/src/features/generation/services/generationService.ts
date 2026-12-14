/**
 * Acceso a datos de la generación de casos de prueba contra la API real:
 * subida + creación, consulta, listado, cancelación y eliminación.
 */
import { request } from "@/shared/api";
import type { Generation, RecentExecution } from "../types";
import type {
    CreateGenerationRequestDto,
    GenerationDto,
    GenerationListDto,
} from "./generationDto";
import { documentService } from "./documentService";
import { mapGeneration, mapRecentExecutions } from "./generationMappers";

export interface StartGenerationInput {
    /** Se sube con `POST /documents` antes de crear la generación. */
    file: File;
    semanticGrouping: boolean;
}

export const generationService = {
    /**
     * Sube el archivo (`POST /documents`) y crea la generación sobre él (`POST /generations`).
     * Si la creación falla tras la subida, el documento queda registrado y es reutilizable
     * (no hay rollback). `method_type` no se envía: aplica el valor por defecto del servidor.
     */
    async startGeneration(input: StartGenerationInput): Promise<Generation> {
        const documentId = await documentService.uploadDocument(input.file);
        const body: CreateGenerationRequestDto = {
            document_id: documentId,
            configuration: {
                semantic_clustering_enabled: input.semanticGrouping,
            },
        };
        const dto = await request<GenerationDto>("/generations", {
            method: "POST",
            body,
        });
        return mapGeneration(dto);
    },

    /** `GET /generations/{id}`: alimenta el polling del progreso. */
    async getGeneration(id: string, signal?: AbortSignal): Promise<Generation> {
        const dto = await request<GenerationDto>(
            `/generations/${encodeURIComponent(id)}`,
            { signal },
        );
        return mapGeneration(dto);
    },

    /** `GET /generations?limit=&offset=0` (orden `created_at` desc en el backend). */
    async listRecentExecutions(
        limit: number,
        signal?: AbortSignal,
    ): Promise<RecentExecution[]> {
        const params = new URLSearchParams({
            limit: String(limit),
            offset: "0",
        });
        const list = await request<GenerationListDto>(
            `/generations?${params}`,
            { signal },
        );
        return mapRecentExecutions(list);
    },

    /**
     * `GET /generations?limit=&offset=0` con la generación completa (etapas, advertencias
     * y conteos). El contrato pagina con `limit ≤ 100`.
     */
    async listGenerations(limit: number, signal?: AbortSignal): Promise<Generation[]> {
        const params = new URLSearchParams({
            limit: String(limit),
            offset: "0",
        });
        const list = await request<GenerationListDto>(
            `/generations?${params}`,
            { signal },
        );
        return list.items.map(mapGeneration);
    },

    /**
     * `POST /generations/{id}/cancel` (202): registra la intención. La generación sigue activa, con
     * `cancelledAt`, hasta que el pipeline se detiene. 409 `GENERATION_NOT_ACTIVE` si ya terminó.
     */
    async cancelGeneration(id: string, signal?: AbortSignal): Promise<Generation> {
        const dto = await request<GenerationDto>(
            `/generations/${encodeURIComponent(id)}/cancel`,
            { method: "POST", signal },
        );
        return mapGeneration(dto);
    },

    /** `DELETE /generations/{id}` (204). El backend solo elimina generaciones en estado final. */
    async deleteGeneration(id: string): Promise<void> {
        await request<void>(`/generations/${encodeURIComponent(id)}`, {
            method: "DELETE",
        });
    },
};
