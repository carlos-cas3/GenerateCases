import type { Generation } from "@/features/generation";
import type { ExecutionDetail, ExecutionRecord } from "../types";

/** Registro del historial a partir de una generación consultada al backend. */
export function toExecutionRecord(generation: Generation): ExecutionRecord {
    return {
        id: generation.id,
        documentName: generation.documentName,
        uploadedAt: String(generation.createdAt),
        status: generation.status,
        huCount: generation.summary?.userStoriesCount ?? null,
        rfCount: generation.summary?.requirementsCount ?? null,
        cpCount: generation.summary?.testCasesCount ?? null,
        clustering: generation.semanticGrouping,
    };
}

/** Detalle de la página de historial: el registro más el fallo, si la generación falló. */
export function toExecutionDetail(generation: Generation): ExecutionDetail {
    const failedStage = generation.stages.find(
        (stage) => stage.status === "failed",
    );
    return {
        ...toExecutionRecord(generation),
        failure:
            generation.status === "failed"
                ? {
                      stage: failedStage?.title ?? "Etapa desconocida",
                      message:
                          generation.errorMessage ??
                          failedStage?.errorMessage ??
                          "No se registró el detalle del problema.",
                  }
                : undefined,
    };
}
