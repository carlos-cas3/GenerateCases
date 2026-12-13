import type { ReactNode } from "react";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
// Import directo del provider (no del barrel): el barrel re-exporta `ComparisonPage` y la metería,
// junto con historial y métricas, en el chunk inicial (ver `lazyRoutes.tsx`).
import { ComparisonSelectionProvider } from "@/features/comparison/providers/ComparisonSelectionProvider";
import { theme } from "./theme";

/** Providers globales. El estado que debe sobrevivir al cambio de ruta se monta aquí. */
export function AppProviders({ children }: { children: ReactNode }) {
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <ComparisonSelectionProvider>
                {children}
            </ComparisonSelectionProvider>
        </ThemeProvider>
    );
}
