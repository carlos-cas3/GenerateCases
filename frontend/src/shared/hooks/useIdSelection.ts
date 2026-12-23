import { useCallback, useMemo, useState } from "react";
import { toggleId, toggleMany as toggleManyIds } from "@/shared/utils/selection";

export interface IdSelection<T extends { id: string }> {
    /** Ids seleccionados, en orden de selección; se conservan aunque el registro salga de `items`. */
    selectedIds: readonly string[];
    /** Registros de la lista vigente que están seleccionados (en el orden de `items`). */
    selected: T[];
    isSelected: (id: string) => boolean;
    toggle: (id: string) => void;
    /** Marca o desmarca varios ids a la vez, sin duplicar. */
    toggleMany: (targetIds: readonly string[], select: boolean) => void;
    clear: () => void;
}

/**
 * Selección múltiple de una tabla. Se guardan ids y se derivan los registros: si uno se elimina o
 * se actualiza, la selección no queda obsoleta. Se conserva al cambiar de filtro o de página.
 */
export function useIdSelection<T extends { id: string }>(items: readonly T[]): IdSelection<T> {
    const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
    const selected = useMemo(
        () => items.filter((item) => selectedIds.includes(item.id)),
        [items, selectedIds],
    );

    const isSelected = useCallback((id: string) => selectedIds.includes(id), [selectedIds]);
    const toggle = useCallback((id: string) => setSelectedIds((ids) => toggleId(ids, id)), []);
    const toggleMany = useCallback(
        (targetIds: readonly string[], select: boolean) =>
            setSelectedIds((ids) => toggleManyIds(ids, targetIds, select)),
        [],
    );
    const clear = useCallback(() => setSelectedIds([]), []);

    return { selectedIds, selected, isSelected, toggle, toggleMany, clear };
}
