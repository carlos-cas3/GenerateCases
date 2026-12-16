import { generatePath } from "react-router-dom";

/** Rutas de la aplicación (única fuente de verdad). */
export const ROUTES = {
    generation: "/",
    generationList: "/generations",
    executionDetail: "/generations/:executionId",
    results: "/results",
    resultDetail: "/results/:executionId",
    documents: "/documents",
    settings: "/settings",
} as const;

/** URLs anteriores a d-05: solo redirigen a su equivalente (enlaces guardados). */
export const LEGACY_ROUTES = {
    generationList: "/generation",
    executionDetail: "/generation/:executionId",
    results: "/history",
    resultDetail: "/history/:executionId",
} as const;

/** Ficha de resultados de una ejecución: «/results/<uuid>». */
export const resultDetailPath = (executionId: string) =>
    generatePath(ROUTES.resultDetail, { executionId });

/** Seguimiento en vivo de una generación: «/generations/<uuid>». */
export const executionDetailPath = (executionId: string) =>
    generatePath(ROUTES.executionDetail, { executionId });
