import { useNavigate } from "react-router-dom";
import { SettingsPage } from "@/features/settings";
import { useAuth } from "./providers/authContext";
import { ROUTES } from "./paths";
import { useShortcuts } from "./shortcuts/shortcutsContext";

/** Compone la vista «Ajustes» con el estado global de acceso y de los atajos; al entrar va a «/». */
export function SettingsRoute() {
    const navigate = useNavigate();
    const { status, notice, hasToken, signIn, signOut } = useAuth();
    const { shortcutsEnabled, setShortcutsEnabled } = useShortcuts();

    // El guard de `AppShell` no monta las rutas durante `checking`.
    const mode = status === "disabled" ? "disabled" : status === "ready" ? "ready" : "needs_token";

    return (
        <SettingsPage
            mode={mode}
            notice={notice}
            hasToken={hasToken}
            onSubmit={signIn}
            onSignOut={signOut}
            onSignedIn={() => navigate(ROUTES.generation)}
            shortcutsEnabled={shortcutsEnabled}
            onShortcutsChange={setShortcutsEnabled}
        />
    );
}
