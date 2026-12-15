import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { ARTIFACT_META, type SearchHit } from "../types";
import type { TraceabilityGraph } from "../services/traceabilityGraph";

interface SearchBarProps {
    graph: TraceabilityGraph;
    onSelect: (hit: SearchHit) => void;
}

const isTypingTarget = (element: Element | null) =>
    element instanceof HTMLElement &&
    (element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.isContentEditable);

/** Búsqueda global por código, nombre o descripción; `/` enfoca el campo. */
export function SearchBar({ graph, onSelect }: SearchBarProps) {
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);

    const hits = useMemo(() => (query.trim() ? graph.search(query) : []), [query, graph]);

    useEffect(() => {
        const handleMouseDown = (event: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
            if (isTypingTarget(document.activeElement)) return;
            event.preventDefault();
            inputRef.current?.focus();
            setOpen(true);
        };
        document.addEventListener("mousedown", handleMouseDown);
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleMouseDown);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    const choose = (hit: SearchHit) => {
        onSelect(hit);
        setQuery("");
        setOpen(false);
        inputRef.current?.blur();
    };

    const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => Math.min(index + 1, Math.max(hits.length - 1, 0)));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
        } else if (event.key === "Enter") {
            event.preventDefault();
            const hit = hits[active] ?? hits[0];
            if (hit) choose(hit);
        } else if (event.key === "Escape") {
            // Primero limpia; con el campo vacío, cierra y suelta el foco.
            event.stopPropagation();
            if (query) {
                setQuery("");
                setActive(0);
            } else {
                setOpen(false);
                inputRef.current?.blur();
            }
        }
    };

    const visible = open && query.trim().length > 0;

    return (
        <div className="search" ref={rootRef}>
            <SearchRoundedIcon className="search-icon" aria-hidden="true" />
            <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                    setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onKeyDown={handleKeyDown}
                placeholder="Buscar HU-001, RF-004, CP-012, Cluster 2…"
                aria-label="Búsqueda global de artefactos"
                aria-expanded={visible}
                aria-controls="traceability-search-results"
                role="combobox"
                aria-autocomplete="list"
                spellCheck={false}
            />
            {query && (
                <button
                    type="button"
                    className="search-clear"
                    onClick={() => {
                        setQuery("");
                        inputRef.current?.focus();
                    }}
                    aria-label="Limpiar búsqueda"
                >
                    ×
                </button>
            )}
            {!query && <kbd className="search-kbd">/</kbd>}

            {visible && (
                <div className="search-pop" role="listbox" id="traceability-search-results">
                    <div className="search-pop-head">
                        {hits.length} resultado{hits.length === 1 ? "" : "s"} · ruta de trazabilidad
                    </div>
                    {hits.length === 0 ? (
                        <div className="search-empty">Sin coincidencias para «{query.trim()}».</div>
                    ) : (
                        hits.map((hit, index) => {
                            const meta = ARTIFACT_META[hit.artifact.type];
                            return (
                                <button
                                    type="button"
                                    key={hit.artifact.id}
                                    className={`search-hit${index === active ? " active" : ""}`}
                                    onMouseEnter={() => setActive(index)}
                                    onClick={() => choose(hit)}
                                    role="option"
                                    aria-selected={index === active}
                                >
                                    <span
                                        className="hit-icon"
                                        style={{ color: meta.strong, background: meta.soft }}
                                        aria-hidden="true"
                                    >
                                        {meta.icon}
                                    </span>
                                    <span className="hit-main">
                                        <span className="hit-line">
                                            <strong>{hit.artifact.code}</strong>
                                            <span className="hit-type">{meta.label}</span>
                                        </span>
                                        {hit.artifact.name !== hit.artifact.code && (
                                            <span className="hit-name">{hit.artifact.name}</span>
                                        )}
                                        <span className="hit-path">
                                            {hit.path.map((artifact) => artifact.code).join(" → ")}
                                        </span>
                                    </span>
                                </button>
                            );
                        })
                    )}
                </div>
            )}
        </div>
    );
}
