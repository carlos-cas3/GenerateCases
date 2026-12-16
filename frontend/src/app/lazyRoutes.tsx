import { lazy } from "react";

/*
 * Code-splitting por ruta: cada vista se descarga solo al navegar a ella (la ruta índice queda
 * eager en `routes.tsx`). Viven aparte de `routes.tsx` para que ese archivo no mezcle componentes
 * con la configuración del router (regla `react-refresh/only-export-components`).
 */

export const GenerationsRoute = lazy(() =>
    import("./GenerationsRoute").then((m) => ({ default: m.GenerationsRoute })),
);

export const ExecutionRoute = lazy(() =>
    import("./ExecutionRoute").then((m) => ({ default: m.ExecutionRoute })),
);

export const HistoryRoute = lazy(() =>
    import("./HistoryRoute").then((m) => ({ default: m.HistoryRoute })),
);

export const ExecutionDetailRoute = lazy(() =>
    import("./ExecutionDetailRoute").then((m) => ({ default: m.ExecutionDetailRoute })),
);

export const DocumentsRoute = lazy(() =>
    import("./DocumentsRoute").then((m) => ({ default: m.DocumentsRoute })),
);

export const SettingsRoute = lazy(() =>
    import("./SettingsRoute").then((m) => ({ default: m.SettingsRoute })),
);
