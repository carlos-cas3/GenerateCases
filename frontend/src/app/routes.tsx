import { Suspense } from "react";
import type { ReactNode } from "react";
import LinearProgress from "@mui/material/LinearProgress";
import { createBrowserRouter, Navigate } from "react-router-dom";
import type { RouteObject } from "react-router-dom";
import { AppShell } from "./AppShell";
import { GenerationRoute } from "./GenerationRoute";
import {
    ComparisonPage,
    ExecutionDetailRoute,
    ExecutionRoute,
    GenerationsRoute,
    HistoryRoute,
} from "./lazyRoutes";
import { ROUTES } from "./paths";

/** Mientras llega el chunk de la vista: barra fina arriba, sin mover el layout. */
const routeFallback = (
    <LinearProgress
        aria-label="Cargando vista"
        sx={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: "appBar", height: 2 }}
    />
);

const withSuspense = (element: ReactNode) => (
    <Suspense fallback={routeFallback}>{element}</Suspense>
);

export const routes: RouteObject[] = [
    {
        path: ROUTES.generation,
        element: <AppShell />,
        children: [
            // Ruta índice eager: siempre se necesita al abrir «/».
            { index: true, element: <GenerationRoute /> },
            { path: ROUTES.generationList, element: withSuspense(<GenerationsRoute />) },
            { path: ROUTES.executionDetail, element: withSuspense(<ExecutionRoute />) },
            { path: ROUTES.history, element: withSuspense(<HistoryRoute />) },
            {
                path: ROUTES.historyDetail,
                element: withSuspense(<ExecutionDetailRoute />),
            },
            { path: ROUTES.comparison, element: withSuspense(<ComparisonPage />) },
            { path: "*", element: <Navigate to={ROUTES.generation} replace /> },
        ],
    },
];

export const router = createBrowserRouter(routes);
