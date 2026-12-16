/**
 * Cliente HTTP único de la aplicación: ningún `fetch` debe vivir fuera de `shared/api/`.
 * Base: `VITE_API_URL` o vacío (rutas relativas atendidas por el proxy de Vite en desarrollo).
 */
import { getAccessToken } from "./accessToken";
import { ApiError, isAbortError } from "./ApiError";

/** URL sin barras finales (equivalente a recortar las barras del final con una expresión regular). */
function trimTrailingSlashes(url: string): string {
    let end = url.length;
    while (end > 0 && url[end - 1] === "/") end -= 1;
    return url.slice(0, end);
}

const API_BASE_URL = trimTrailingSlashes(import.meta.env.VITE_API_URL ?? "");
export const API_PREFIX = "/api/v1";

export interface RequestOptions {
    method?: "GET" | "POST" | "DELETE";
    body?: unknown;
    signal?: AbortSignal;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

/** Traduce una respuesta no exitosa a `ApiError`, tolerando cuerpos fuera de formato. */
function toApiError(status: number, payload: unknown): ApiError {
    if (isRecord(payload) && isRecord(payload.error)) {
        const { code, message, details } = payload.error;
        if (typeof code === "string" && typeof message === "string") {
            return new ApiError(status, code, message, details);
        }
    }
    const detail =
        isRecord(payload) && typeof payload.detail === "string"
            ? payload.detail
            : undefined;
    return new ApiError(
        status,
        "UNEXPECTED_RESPONSE",
        detail ?? `Respuesta inesperada del servidor (HTTP ${status}).`,
    );
}

async function readJson(response: Response): Promise<unknown> {
    const text = await response.text();
    if (!text) return undefined;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

const networkError = () =>
    new ApiError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");

/** Cabeceras con `Authorization: Bearer <token>` si hay token (F13-01). */
function withAuthorization(headers: HeadersInit | undefined, token: string | null): Headers {
    const result = new Headers(headers);
    if (token) result.set("Authorization", `Bearer ${token}`);
    return result;
}

/**
 * Manejador global del `401 UNAUTHORIZED` (lo registra el estado de acceso del SPA). Una sola
 * instancia: registrar otro reemplaza al anterior.
 */
let unauthorizedHandler: (() => void) | null = null;

/** Registra el manejador global del 401; devuelve la función para quitarlo. */
export function setUnauthorizedHandler(handler: () => void): () => void {
    unauthorizedHandler = handler;
    return () => {
        if (unauthorizedHandler === handler) unauthorizedHandler = null;
    };
}

/**
 * `fetch` común a todas las peticiones de la app: añade el token guardado, traduce los fallos
 * de red y las respuestas no 2xx a `ApiError` y, ante un 401 `UNAUTHORIZED`, avisa al
 * manejador global (salvo que la clave haya cambiado mientras la petición estaba en vuelo).
 */
async function fetchApi(path: string, init: RequestInit): Promise<Response> {
    const token = getAccessToken();
    let response: Response;
    try {
        response = await fetch(`${API_BASE_URL}${API_PREFIX}${path}`, {
            ...init,
            headers: withAuthorization(init.headers, token),
        });
    } catch (error) {
        if (isAbortError(error)) throw error;
        throw networkError();
    }

    if (!response.ok) {
        const error = toApiError(response.status, await readJson(response));
        if (error.status === 401 && error.code === "UNAUTHORIZED" && getAccessToken() === token) {
            unauthorizedHandler?.();
        }
        throw error;
    }
    return response;
}

/** Petición con respuesta JSON. Común a `request` y `uploadFormData`. */
async function send<T>(path: string, init: RequestInit): Promise<T> {
    const response = await fetchApi(path, init);
    if (response.status === 204) return undefined as T;

    const payload = await readJson(response);
    if (!isRecord(payload) && !Array.isArray(payload)) {
        throw new ApiError(
            response.status,
            "UNEXPECTED_RESPONSE",
            "La respuesta del servidor no tiene el formato esperado.",
        );
    }
    return payload as T;
}

/** Petición JSON a la API. Lanza `ApiError`; un `AbortError` se relanza sin envolver. */
export async function request<T>(
    path: string,
    { method = "GET", body, signal }: RequestOptions = {},
): Promise<T> {
    return send<T>(path, {
        method,
        signal,
        headers: {
            Accept: "application/json",
            ...(body !== undefined && { "Content-Type": "application/json" }),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
}

/**
 * `GET` de un archivo binario (p. ej. la descarga de un documento). Si la respuesta no es 2xx,
 * el backend responde JSON con el formato de error común y se lanza `ApiError` igual que en
 * `request`; un `AbortError` se relanza sin envolver.
 */
export async function requestBlob(
    path: string,
    { signal }: { signal?: AbortSignal } = {},
): Promise<Blob> {
    const response = await fetchApi(path, { method: "GET", signal, headers: { Accept: "*/*" } });
    try {
        return await response.blob();
    } catch (error) {
        // La conexión se cortó a mitad del cuerpo.
        if (isAbortError(error)) throw error;
        throw networkError();
    }
}

/**
 * `POST` multipart a la API. Sin `Content-Type`: el navegador lo fija con su `boundary`.
 * Mismos errores que `request`; aquí no hay reintentos, el llamador muestra el error.
 */
export async function uploadFormData<T>(
    path: string,
    formData: FormData,
    { signal }: { signal?: AbortSignal } = {},
): Promise<T> {
    return send<T>(path, {
        method: "POST",
        signal,
        headers: { Accept: "application/json" },
        body: formData,
    });
}

export type ProbeResult = "ok" | "unauthorized";

/**
 * Prueba el acceso con una clave candidata (o sin clave) contra `GET /documents?limit=1`, el
 * listado más barato protegido. No usa el token guardado ni avisa al manejador global del 401:
 * lo usa el estado de acceso para el sondeo inicial y para «Guardar y probar». Los fallos de
 * red y los demás errores HTTP se lanzan como `ApiError`.
 */
export async function probeAccess(
    candidate: string | null,
    { signal }: { signal?: AbortSignal } = {},
): Promise<ProbeResult> {
    let response: Response;
    try {
        response = await fetch(`${API_BASE_URL}${API_PREFIX}/documents?limit=1`, {
            method: "GET",
            signal,
            headers: withAuthorization({ Accept: "application/json" }, candidate),
        });
    } catch (error) {
        if (isAbortError(error)) throw error;
        throw networkError();
    }
    if (response.ok) return "ok";
    const error = toApiError(response.status, await readJson(response));
    if (error.status === 401) return "unauthorized";
    throw error;
}
