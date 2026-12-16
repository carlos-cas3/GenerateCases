import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import { matchPath, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AppLayout } from "@/components/layout";
import { NAV_ITEMS } from "./navigation";
import { ROUTES } from "./paths";
import { useAuth } from "./providers/authContext";

/** Sondeo inicial del acceso: espera (Render puede tardar en despertar) o fallo de red. */
function AccessCheck({ error, onRetry }: { error: string | null; onRetry: () => void }) {
    return (
        <Stack spacing={2} sx={{ alignItems: "center", justifyContent: "center", py: 10, px: 2 }}>
            {error ? (
                <Alert
                    severity="error"
                    role="alert"
                    action={
                        <Button color="inherit" size="small" onClick={onRetry}>
                            Reintentar
                        </Button>
                    }
                >
                    {error}
                </Alert>
            ) : (
                <>
                    <CircularProgress size={28} aria-hidden />
                    <Typography role="status" color="text.secondary">
                        Comprobando acceso…
                    </Typography>
                </>
            )}
        </Stack>
    );
}

/**
 * Ruta «layout»: topbar con la navegación + la vista activa (Outlet). También es el guard del
 * acceso (F13-01 §4.7): las vistas solo se montan en `ready`/`disabled`; sin clave válida se
 * redirige a Configuración.
 */
export function AppShell() {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { status, connectionError, retry } = useAuth();

    const active = NAV_ITEMS.find(
        (item) =>
            item.href &&
            // «/» solo coincide exacta; el resto también cubre sus subrutas (p. ej. «/generations/:id»).
            matchPath({ path: item.href, end: item.href === ROUTES.generation }, pathname),
    );
    const onSettings = matchPath(ROUTES.settings, pathname) !== null;

    const handleNavigate = (key: string) => {
        const target = NAV_ITEMS.find((item) => item.key === key)?.href;
        // createBrowserRouter: navigate devuelve una promesa; se ignora a propósito.
        if (target) void navigate(target);
    };

    let content;
    if (status === "checking") {
        content = <AccessCheck error={connectionError} onRetry={retry} />;
    } else if (status === "needs_token" && !onSettings) {
        content = <Navigate to={ROUTES.settings} replace />;
    } else {
        content = <Outlet />;
    }

    return (
        <AppLayout
            brand="TestGen"
            navItems={NAV_ITEMS}
            activeKey={active?.key ?? ""}
            onNavigate={handleNavigate}
            actions={
                <Tooltip title="Configuración">
                    <IconButton
                        aria-label="Configuración"
                        color={onSettings ? "primary" : "default"}
                        onClick={() => navigate(ROUTES.settings)}
                    >
                        <SettingsOutlinedIcon />
                    </IconButton>
                </Tooltip>
            }
        >
            {content}
        </AppLayout>
    );
}
