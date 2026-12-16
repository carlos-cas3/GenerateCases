import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
    clearAccessToken,
    getAccessToken,
    isAbortError,
    isApiError,
    probeAccess,
    setAccessToken,
    setUnauthorizedHandler,
} from "@/shared/api";
import { AuthContext } from "./authContext";
import type { AccessNotice, AccessStatus, AuthContextValue } from "./authContext";

const CONNECTION_ERROR = "No se pudo conectar con el servidor. Puede estar arrancando; reintenta en unos segundos.";
const WRONG_KEY = "Clave de acceso incorrecta.";

/** Red caída o 5xx (Render despertando, proxy sin backend) → conexión; el resto, su mensaje. */
function errorMessage(error: unknown): string {
    if (isApiError(error) && !error.isTransient) return error.message;
    return CONNECTION_ERROR;
}

/**
 * Estado global del acceso a la API (F13-01 §4.6): un sondeo único al abrir, clave en
 * `localStorage` y vuelta a Configuración ante cualquier 401 posterior.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
    const [status, setStatus] = useState<AccessStatus>("checking");
    const [notice, setNotice] = useState<AccessNotice>(null);
    const [connectionError, setConnectionError] = useState<string | null>(null);
    const [hasToken, setHasToken] = useState(() => getAccessToken() !== null);
    // Cambia en cada «Reintentar» para relanzar el sondeo.
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const stored = getAccessToken();
        probeAccess(stored, { signal: controller.signal })
            .then((result) => {
                if (result === "ok") {
                    setStatus(stored ? "ready" : "disabled");
                } else {
                    clearAccessToken();
                    setHasToken(false);
                    setNotice(stored ? "expired" : "required");
                    setStatus("needs_token");
                }
            })
            .catch((error: unknown) => {
                if (isAbortError(error)) return;
                setConnectionError(errorMessage(error));
            });
        return () => controller.abort();
    }, [attempt]);

    // Un 401 en cualquier petición de la app: la clave ya no vale (rotación o backend nuevo).
    useEffect(
        () =>
            setUnauthorizedHandler(() => {
                clearAccessToken();
                setHasToken(false);
                setNotice("expired");
                setStatus("needs_token");
            }),
        [],
    );

    const retry = useCallback(() => {
        setConnectionError(null);
        setStatus("checking");
        setAttempt((n) => n + 1);
    }, []);

    const signIn = useCallback(async (candidate: string): Promise<string | null> => {
        const token = candidate.trim();
        if (!token) return "Escribe la clave de acceso.";
        try {
            const result = await probeAccess(token);
            if (result === "unauthorized") return WRONG_KEY;
        } catch (error) {
            return errorMessage(error);
        }
        setAccessToken(token);
        setHasToken(true);
        setNotice(null);
        setStatus("ready");
        return null;
    }, []);

    const signOut = useCallback(() => {
        clearAccessToken();
        setHasToken(false);
        setNotice("required");
        setStatus((current) => (current === "disabled" ? current : "needs_token"));
    }, []);

    const value = useMemo<AuthContextValue>(
        () => ({ status, notice, connectionError, hasToken, retry, signIn, signOut }),
        [status, notice, connectionError, hasToken, retry, signIn, signOut],
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
