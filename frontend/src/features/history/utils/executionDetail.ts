import type { Generation } from "@/features/generation";
import type { ExecutionRecord } from "../types";

/** Registro del historial a partir de una generación consultada al backend. */
export function toExecutionRecord(generation: Generation): ExecutionRecord {
    return {
        id: generation.id,
        documentName: generation.documentName,
        uploadedAt: String(generation.createdAt),
        completedAt: generation.completedAt ?? null,
        startedAt: generation.startedAt ?? null,
        cancelledAt: generation.cancelledAt ?? null,
        status: generation.status,
        huCount: generation.summary?.userStoriesCount ?? null,
        rfCount: generation.summary?.requirementsCount ?? null,
        cpCount: generation.summary?.testCasesCount ?? null,
        clustering: generation.semanticGrouping,
    };
}
