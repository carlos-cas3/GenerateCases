import { Suspense } from "react";
import type { ReactNode } from "react";
import LinearProgress from "@mui/material/LinearProgress";
import { createBrowserRouter, Navigate } from "react-router-dom";
import type { RouteObject } from "react-router-dom";
import { AppShell } from "./AppShell";
import { GenerationRoute } from "./GenerationRoute";
import {
    DocumentsRoute,
    ExecutionDetailRoute,
    ExecutionRoute,
    GenerationsRoute,
    HistoryRoute,
    SettingsRoute,
} from "./lazyRoutes";
import { LegacyExecutionRedirect, LegacyResultRedirect } from "./LegacyRedirects";
import { LEGACY_ROUTES, ROUTES } from "./paths";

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
            { path: ROUTES.results, element: withSuspense(<HistoryRoute />) },
            {
                path: ROUTES.resultDetail,
                element: withSuspense(<ExecutionDetailRoute />),
            },
            { path: ROUTES.documents, element: withSuspense(<DocumentsRoute />) },
            // Configuración (clave de acceso, F13-01). El guard de `AppShell` redirige aquí
            // mientras falta una clave válida.
            { path: ROUTES.settings, element: withSuspense(<SettingsRoute />) },
            // URLs anteriores: redirigen a su equivalente, antes del comodín.
            {
                path: LEGACY_ROUTES.generationList,
                element: <Navigate to={ROUTES.generationList} replace />,
            },
            { path: LEGACY_ROUTES.executionDetail, element: <LegacyExecutionRedirect /> },
            { path: LEGACY_ROUTES.results, element: <Navigate to={ROUTES.results} replace /> },
            { path: LEGACY_ROUTES.resultDetail, element: <LegacyResultRedirect /> },
            // Vista retirada en d-06: los enlaces guardados caen en Resultados.
            { path: "/comparison", element: <Navigate to={ROUTES.results} replace /> },
            { path: "*", element: <Navigate to={ROUTES.generation} replace /> },
        ],
    },
];

export const router = createBrowserRouter(routes);
