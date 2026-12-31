import { useEffect, useRef, useState } from "react";
import {
    countCovered,
    formatSimilarity,
    groupRequirements,
    requirementsOf,
    type CoverageModel,
    type CoverageNode,
    type Grouping,
    type RequirementNode,
} from "../services/coverageModel";
import { DetailPanel } from "./DetailPanel";
import { Segmented } from "./Segmented";

type Lens = "cases" | "story" | "affinity";
type Focus = "gaps" | "clarify";

interface LensConfig {
    label: string;
    /** Clase de color y texto de la tarjeta: el estado nunca depende solo del color. */
    of: (requirement: RequirementNode) => [tone: string, label: string];
    legend: [tone: string, label: string][];
}

const LENSES: Record<Lens, LensConfig> = {
    cases: {
        label: "Casos",
        of: ({ cases }) => {
            if (cases.length === 0) return ["gap", "Sin casos"];
            return [`b${Math.min(cases.length, 4)}`, cases.length === 1 ? "1 caso" : `${cases.length} casos`];
        },
        legend: [["gap", "Sin casos"], ["b1", "1"], ["b2", "2"], ["b3", "3"], ["b4", "4 o más"]],
    },
    story: {
        label: "Calidad de la historia",
        of: ({ stories }) => {
            if (stories.length === 0) return ["none", "Sin historia"];
            if (stories.some((story) => story.needsClarification)) return ["gap", "Por aclarar"];
            return stories.some((story) => story.hasWarnings) ? ["warn", "Con avisos"] : ["plain", "Válida"];
        },
        legend: [["plain", "Válida"], ["warn", "Con avisos"], ["gap", "Por aclarar"]],
    },
    affinity: {
        label: "Afinidad con su clúster",
        of: ({ similarity }) => {
            if (similarity === null) return ["none", "Sin dato"];
            const tone = similarity < 0.9 ? "b1" : similarity < 0.95 ? "b2" : "b4";
            return [tone, formatSimilarity(similarity)];
        },
        legend: [["b1", "Menos de 0,90"], ["b2", "0,90 a 0,95"], ["b4", "0,95 o más"], ["none", "Sin dato"]],
    },
};

interface CoverageMapProps {
    model: CoverageModel;
    selected: CoverageNode | null;
    completed: boolean;
    onSelect: (id: string | null) => void;
}

/** Una tarjeta por requisito y, arriba, el recorrido HU → CP que muestra dónde se perdieron (d-35). */
export function CoverageMap({ model, selected, completed, onSelect }: Readonly<CoverageMapProps>) {
    const [grouping, setGrouping] = useState<Grouping>(model.clustered ? "cluster" : "actor");
    const [lens, setLens] = useState<Lens>("cases");
    const [focus, setFocus] = useState<Focus | null>(null);
    const tilesRef = useRef<HTMLDivElement | null>(null);

    const selectedId = selected?.id;
    useEffect(() => {
        if (!selectedId) return;
        tilesRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest" });
    }, [selectedId]);

    // Un RF elegido no apaga el mapa; una HU, un CP o un clúster destacan sus requisitos.
    const related = selected && selected.kind !== "requirement" ? new Set(requirementsOf(selected)) : null;
    const isDimmed = (requirement: RequirementNode) => {
        if (related) return !related.has(requirement);
        if (focus === "gaps") return requirement.cases.length > 0;
        if (focus === "clarify") return !requirement.stories.some((story) => story.needsClarification);
        return false;
    };

    const lenses = (Object.keys(LENSES) as Lens[]).filter((key) => key !== "affinity" || model.clusters.length > 0);

    return (
        <div className={`cv-map${selected ? " with-panel" : ""}`}>
            <div className="cv-map-main">
                <Flow model={model} focus={focus} onFocus={(next) => setFocus(next === focus ? null : next)} />
                <div className="cv-toolbar">
                    {model.clustered && (
                        <span>
                            Agrupar por
                            <Segmented
                                label="Agrupar por"
                                options={[{ value: "cluster", label: "Clúster" }, { value: "actor", label: "Actor" }]}
                                value={grouping}
                                onChange={setGrouping}
                            />
                        </span>
                    )}
                    <span>
                        Colorear por
                        <Segmented
                            label="Colorear por"
                            options={lenses.map((value) => ({ value, label: LENSES[value].label }))}
                            value={lens}
                            onChange={setLens}
                        />
                    </span>
                    <ul className="cv-legend" aria-label="Leyenda">
                        {LENSES[lens].legend.map(([tone, label]) => (
                            <li key={label}>
                                <i className={`cv-tone-${tone}`} aria-hidden="true" />
                                {label}
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="cv-groups" ref={tilesRef}>
                    {groupRequirements(model, grouping).map((group) => (
                        <section key={group.id} aria-label={group.name}>
                            <h2>
                                {group.name}
                                <span>
                                    {countCovered(group.requirements)} de {group.requirements.length} con casos
                                </span>
                            </h2>
                            <div>
                                {group.requirements.map((requirement) => {
                                    const [tone, label] = LENSES[lens].of(requirement);
                                    const active = requirement === selected;
                                    return (
                                        <button
                                            key={requirement.id}
                                            type="button"
                                            className={`cv-tile cv-tone-${tone}${isDimmed(requirement) ? " dimmed" : ""}`}
                                            aria-pressed={active}
                                            title={requirement.text}
                                            onClick={() => onSelect(active ? null : requirement.id)}
                                        >
                                            <strong>{requirement.code}</strong>
                                            <span className="cv-tile-text">{requirement.short}</span>
                                            <strong>{label}</strong>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                    {model.requirements.length === 0 && (
                        <p className="cv-muted">La generación no tiene requisitos. Las historias están en «Lectura».</p>
                    )}
                </div>
            </div>
            {selected && (
                <DetailPanel
                    key={selected.id}
                    node={selected}
                    completed={completed}
                    onSelect={onSelect}
                    onClose={() => onSelect(null)}
                />
            )}
        </div>
    );
}

function Flow({
    model,
    focus,
    onFocus,
}: Readonly<{ model: CoverageModel; focus: Focus | null; onFocus: (focus: Focus) => void }>) {
    const total = model.requirements.length;
    const grouped = model.requirements.filter((requirement) => requirement.cluster).length;
    const covered = countCovered(model.requirements);
    const clarify = model.stories.filter((story) => story.needsClarification).length;
    const gaps = total - covered;
    const chip = (kind: Focus, label: string) => (
        <button type="button" className="cv-flow-focus" aria-pressed={focus === kind} onClick={() => onFocus(kind)}>
            {label}
        </button>
    );

    return (
        <ol className="cv-flow" aria-label="De las historias a los casos">
            <li>
                <b>{model.stories.length}</b> {model.stories.length === 1 ? "historia" : "historias"}
                {clarify > 0 && chip("clarify", `${clarify} por aclarar`)}
            </li>
            <li>
                <b>{total}</b> {total === 1 ? "requisito" : "requisitos"}
            </li>
            {model.clustered && (
                <li>
                    <b>{grouped}</b> en {model.clusters.length} {model.clusters.length === 1 ? "clúster" : "clústeres"}
                    {total > grouped && <em>{total - grouped} fuera</em>}
                </li>
            )}
            <li>
                <b>{covered}</b> con casos
                {gaps > 0 && chip("gaps", `${gaps} sin casos`)}
            </li>
            <li>
                <b>{model.cases.length}</b> {model.cases.length === 1 ? "caso de prueba" : "casos de prueba"}
            </li>
        </ol>
    );
}
