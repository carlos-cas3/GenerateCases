import { createContext, useContext } from "react";

/**
 * Estado del acceso a la API (F13-01 §4.7):
 * - `checking`: sondeo inicial en curso (o fallido por red: ver `connectionError`).
 * - `disabled`: el backend no exige clave (sin `ACCESS_TOKEN`).
 * - `needs_token`: falta una clave válida; las vistas de datos no se montan.
 * - `ready`: hay una clave guardada y el backend la acepta.
 */
export type AccessStatus = "checking" | "disabled" | "ready" | "needs_token";

/** Por qué se pide la clave: primera vez o porque la guardada dejó de valer (401). */
export type AccessNotice = "required" | "expired" | null;

export interface AuthContextValue {
    status: AccessStatus;
    notice: AccessNotice;
    /** Mensaje de fallo de red del sondeo inicial (Render dormido, backend caído). */
    connectionError: string | null;
    hasToken: boolean;
    retry: () => void;
    /** Prueba la clave; si vale la guarda y pasa a `ready`. Devuelve el mensaje de error o `null`. */
    signIn: (candidate: string) => Promise<string | null>;
    signOut: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
    const value = useContext(AuthContext);
    if (!value) throw new Error("useAuth debe usarse dentro de <AuthProvider>.");
    return value;
}
