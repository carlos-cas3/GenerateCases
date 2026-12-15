import { useEffect } from "react";
import { ARTIFACT_META, type TraceGap } from "../types";

interface IssuesPanelProps {
    gaps: TraceGap[];
    onClose: () => void;
    onSelect: (artifactId: string) => void;
}

const shortName = (name: string) => (name.length > 60 ? `${name.slice(0, 59)}…` : name);

/** Diagnóstico de huecos (§5.7): agrupados por regla, cada fila lleva el artefacto al centro. */
export function IssuesPanel({ gaps, onClose, onSelect }: IssuesPanelProps) {
    const groups = new Map<string, TraceGap[]>();
    for (const gap of gaps) {
        const list = groups.get(gap.label);
        if (list) list.push(gap);
        else groups.set(gap.label, [gap]);
    }

    useEffect(() => {
        const handler = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [onClose]);

    return (
        <aside className="drawer issues-panel" aria-label="Diagnóstico de trazabilidad">
            <div className="drawer-scroll">
                <div className="drawer-head">
                    <span className="drawer-badge issues-badge">Diagnóstico</span>
                    <button type="button" className="drawer-close" aria-label="Cerrar diagnóstico" onClick={onClose}>
                        ×
                    </button>
                </div>

                <h2 className="drawer-title">Huecos de trazabilidad</h2>
                <p className="drawer-description">
                    {gaps.length === 0
                        ? "No se detectaron huecos: cada artefacto tiene las relaciones esperadas."
                        : `${gaps.length} ${gaps.length === 1 ? "artefacto tiene" : "artefactos tienen"} una relación esperada que falta. Selecciona uno para llevarlo al centro del grafo.`}
                </p>

                {gaps.length === 0 ? (
                    <div className="issues-empty">Trazabilidad completa</div>
                ) : (
                    [...groups.entries()].map(([label, list]) => (
                        <div className="related-group" key={label}>
                            <div className="related-title">
                                <span className="related-dot gap-dot" aria-hidden="true" />
                                {label}
                                <span className="related-count">{list.length}</span>
                            </div>
                            <div className="related-list">
                                {list.map((gap) => {
                                    const meta = ARTIFACT_META[gap.artifact.type];
                                    return (
                                        <button
                                            type="button"
                                            key={gap.artifact.id}
                                            className="related-chip"
                                            title={gap.artifact.name}
                                            onClick={() => onSelect(gap.artifact.id)}
                                        >
                                            <span
                                                className="related-icon"
                                                style={{ color: meta.strong, background: meta.soft }}
                                                aria-hidden="true"
                                            >
                                                {meta.icon}
                                            </span>
                                            <span className="related-id">{gap.artifact.code}</span>
                                            <span className="related-name">
                                                {gap.artifact.name !== gap.artifact.code ? shortName(gap.artifact.name) : ""}
                                            </span>
                                            <span className="related-arrow" aria-hidden="true">›</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </aside>
    );
}
