/**
 * Acceso a datos de la generación de casos de prueba contra la API real:
 * subida + creación, consulta, listado, cancelación y eliminación.
 */
import { isAbortError, request } from "@/shared/api";
import { nextAvailableFilename } from "@/shared/utils/nextAvailableFilename";
import type { Generation, GenerationListPage, RecentExecution } from "../types";
import { sha256Hex } from "../utils/fileChecksum";
import {
    requirementsCount,
    selectDuplicateCandidate,
    selectReuseCandidate,
    type ReuseOffer,
} from "../utils/reuseCandidate";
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

/**
 * Nombres ya subidos. Es una consulta auxiliar: si falla, no bloquea la subida (se sigue con el
 * nombre original); solo la cancelación se propaga.
 */
async function existingFilenames(signal?: AbortSignal): Promise<string[]> {
    try {
        return await documentService.listDocumentFilenames(signal);
    } catch (error) {
        if (isAbortError(error) || signal?.aborted) throw error;
        return [];
    }
}

/** Máximo por página que admite el contrato. */
const PAGE_SIZE = 100;

/** Todas las generaciones de un documento: recorre `GET /generations?document_id=` hasta `total`. */
async function listAllByDocument(documentId: string, signal?: AbortSignal): Promise<Generation[]> {
    const generations: Generation[] = [];
    for (;;) {
        const params = new URLSearchParams({
            document_id: documentId,
            limit: String(PAGE_SIZE),
            offset: String(generations.length),
        });
        const { items, pagination } = await request<GenerationListDto>(`/generations?${params}`, { signal });
        generations.push(...items.map(mapGeneration));
        if (items.length === 0 || generations.length >= pagination.total) return generations;
    }
}

export const generationService = {
    /**
     * Busca una generación previa del mismo contenido (byte a byte, no por nombre) con sus RF listos:
     * primero la de configuración opuesta (oferta para reutilizarlos) y, si no hay, la de la misma
     * configuración (aviso de que ya existe). Devuelve la oferta o `null`. Puede haber varios
     * documentos con ese contenido. Los errores y la cancelación se propagan: decide quien llama.
     */
    async findReuseOffer(
        file: File,
        semanticGrouping: boolean,
        signal?: AbortSignal,
    ): Promise<ReuseOffer | null> {
        const checksum = await sha256Hex(file);
        if (!checksum) return null;
        const documents = (await documentService.listDocumentRefs(signal)).filter(
            (document) => document.checksum === checksum,
        );
        const generations = (
            await Promise.all(documents.map(({ id }) => listAllByDocument(id, signal)))
        ).flat();
        const reusable = selectReuseCandidate(generations, semanticGrouping);
        const source = reusable ?? selectDuplicateCandidate(generations, semanticGrouping);
        if (!source) return null;
        return {
            kind: reusable ? "reuse" : "duplicate",
            sourceGenerationId: source.id,
            sourceDocumentId: source.documentId,
            sourceCreatedAt: source.createdAt,
            sourceSemanticGrouping: source.semanticGrouping,
            requirementsCount: requirementsCount(source),
            documentName: source.documentName,
            knownGenerationIds: generations.map(({ id }) => id),
        };
    },

    /**
     * Arranque, paso 1: `POST /documents`. El arranque se parte en dos llamadas para que el hook
     * conozca el `documentId` entre ambas y pueda limpiarlo si el usuario cancela (d-02).
     * Si ya hay un documento con ese nombre, se sube como «nombre (1).ext», «(2)»… (d-17).
     */
    async uploadDocument(file: File, signal?: AbortSignal): Promise<string> {
        const name = nextAvailableFilename(file.name, await existingFilenames(signal));
        const upload =
            name === file.name
                ? file
                : new File([file], name, { type: file.type, lastModified: file.lastModified });
        return documentService.uploadDocument(upload, signal);
    },

    /**
     * Arranque, paso 2: `POST /generations` (202) sobre un documento ya subido. Si falla sin
     * cancelación, el documento queda registrado (no hay rollback). `method_type` no se envía:
     * aplica el valor por defecto del servidor.
     *
     * Al cancelar el arranque, la limpieza es «consultar y luego borrar»: `listByDocument` y,
     * solo si está vacía, `documentService.deleteDocument` (el 409 `DOCUMENT_IN_USE` cubre la
     * carrera con el insert en vuelo).
     *
     * Con `reuseFromGenerationId`, el backend copia las HU y los RF de esa generación (d-21).
     */
    async createGeneration(
        documentId: string,
        configuration: GenerationStartConfig,
        signal?: AbortSignal,
        reuseFromGenerationId?: string,
    ): Promise<Generation> {
        const body: CreateGenerationRequestDto = {
            document_id: documentId,
            configuration: {
                semantic_clustering_enabled: configuration.semanticGrouping,
            },
            ...(reuseFromGenerationId && { reuse_from_generation_id: reuseFromGenerationId }),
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
     * y conteos) y el total del servidor. El contrato pagina con `limit ≤ 100`.
     */
    async listGenerations(limit: number, signal?: AbortSignal): Promise<GenerationListPage> {
        const params = new URLSearchParams({
            limit: String(limit),
            offset: "0",
        });
        const list = await request<GenerationListDto>(
            `/generations?${params}`,
            { signal },
        );
        return { items: list.items.map(mapGeneration), total: list.pagination.total };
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
