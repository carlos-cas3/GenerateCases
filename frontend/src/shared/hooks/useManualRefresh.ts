import { useEffect, useRef, useState } from "react";

/** Duración mínima de la animación de «Actualizar»: en local la respuesta llega en pocos milisegundos. */
export const MIN_REFRESH_MS = 400;

/** Recarga manual: dura lo que la petición y, como mínimo, `MIN_REFRESH_MS` desde el clic. */
export function useManualRefresh(isFetching: boolean, reload: () => void) {
    const [isRequested, setIsRequested] = useState(false);
    const [isHeld, setIsHeld] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    // Terminó: se apaga aquí para que una recarga posterior no manual (p. ej. tras cancelar) no anime.
    if (isRequested && !isFetching && !isHeld) setIsRequested(false);

    const refresh = () => {
        setIsRequested(true);
        setIsHeld(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setIsHeld(false), MIN_REFRESH_MS);
        reload();
    };

    return { refresh, isRefreshing: isRequested };
}
