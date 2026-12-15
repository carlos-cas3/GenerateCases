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

/** Configuración con la que se crea la generación. */
export interface GenerationStartConfig {
    semanticGrouping: boolean;
}

export interface StartGenerationInput extends GenerationStartConfig {
    /** Se sube con `POST /documents` antes de crear la generación. */
    file: File;
}

export const generationService = {
    /**
     * Arranque, paso 1: `POST /documents`. El arranque se parte en dos llamadas para que el hook
     * conozca el `documentId` entre ambas y pueda limpiarlo si el usuario cancela (d-02).
     */
    uploadDocument(file: File, signal?: AbortSignal): Promise<string> {
        return documentService.uploadDocument(file, signal);
    },

    /**
     * Arranque, paso 2: `POST /generations` (202) sobre un documento ya subido. Si falla sin
     * cancelación, el documento queda registrado (no hay rollback). `method_type` no se envía:
     * aplica el valor por defecto del servidor.
     *
     * Al cancelar el arranque, la limpieza es «consultar y luego borrar»: `listByDocument` y,
     * solo si está vacía, `documentService.deleteDocument` (el 409 `DOCUMENT_IN_USE` cubre la
     * carrera con el insert en vuelo).
     */
    async createGeneration(
        documentId: string,
        configuration: GenerationStartConfig,
        signal?: AbortSignal,
    ): Promise<Generation> {
        const body: CreateGenerationRequestDto = {
            document_id: documentId,
            configuration: {
                semantic_clustering_enabled: configuration.semanticGrouping,
            },
        };
        const dto = await request<GenerationDto>("/generations", {
            method: "POST",
            body,
            signal,
        });
        return mapGeneration(dto);
    },

    /** `GET /generations?document_id=&limit=1`: ¿existe alguna generación sobre el documento? */
    async listByDocument(documentId: string, signal?: AbortSignal): Promise<Generation[]> {
        const params = new URLSearchParams({
            document_id: documentId,
            limit: "1",
            offset: "0",
        });
        const list = await request<GenerationListDto>(
            `/generations?${params}`,
            { signal },
        );
        return list.items.map(mapGeneration);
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
