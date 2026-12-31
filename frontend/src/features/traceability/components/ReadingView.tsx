import { useEffect, useMemo, useRef, useState } from "react";
import {
    countCovered,
    gapReason,
    requirementsOf,
    type CoverageModel,
    type CoverageNode,
    type RequirementNode,
    type StoryNode,
} from "../services/coverageModel";
import { CaseDisclosure } from "./CaseDisclosure";
import { Segmented } from "./Segmented";
import { StoryTag } from "./StoryTag";

type Filter = "all" | "gaps" | "clarify" | "warnings";

const isGap = (requirement: RequirementNode) => requirement.cases.length === 0;

const PASSES: Record<Filter, (story: StoryNode) => boolean> = {
    all: () => true,
    gaps: (story) => story.requirements.length === 0 || story.requirements.some(isGap),
    clarify: (story) => story.needsClarification,
    warnings: (story) => story.hasWarnings,
};

interface ReadingViewProps {
    model: CoverageModel;
    selected: CoverageNode | null;
    completed: boolean;
    onSelect: (id: string | null) => void;
}

/** Cada historia junto a sus requisitos y casos, con los pasos desplegables en el sitio (d-35). */
export function ReadingView({ model, selected, completed, onSelect }: Readonly<ReadingViewProps>) {
    const [chosenFilter, setFilter] = useState<Filter>("all");
    const [allOpen, setAllOpen] = useState(false);
    const [visibleActor, setVisibleActor] = useState<string | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);

    const targetRequirement = selected && selected.kind !== "story" ? requirementsOf(selected)[0] : undefined;
    const targetStory = selected?.kind === "story" ? selected : targetRequirement?.stories[0];
    const targetId =
        selected?.kind === "story" || selected?.kind === "testcase" ? selected.id : targetRequirement?.id;

    // El artefacto elegido siempre se ve: si el filtro lo oculta, manda la selección.
    const shows = (value: Filter) => {
        if (!selected) return true;
        if (!targetStory) return value === "all";
        if (!PASSES[value](targetStory)) return false;
        return value !== "gaps" || !targetRequirement || isGap(targetRequirement);
    };
    const filter = shows(chosenFilter) ? chosenFilter : "all";

    const changeFilter = (value: Filter) => {
        if (!shows(value)) onSelect(null);
        setFilter(value);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
    };

    useEffect(() => {
        if (!targetId) return;
        const element = scrollRef.current?.querySelector<HTMLElement>(`[data-node="${CSS.escape(targetId)}"]`);
        element?.scrollIntoView?.({ block: "start" });
    }, [targetId]);

    const actors = useMemo(() => {
        const groups = new Map<string, StoryNode[]>();
        for (const story of model.stories) {
            const group = groups.get(story.actor);
            if (group) group.push(story);
            else groups.set(story.actor, [story]);
        }
        return [...groups].map(([name, stories]) => ({
            name,
            stories,
            requirements: [...new Set(stories.flatMap((story) => story.requirements))],
        }));
    }, [model]);

    const sections = actors
        .map((actor) => ({ ...actor, stories: actor.stories.filter(PASSES[filter]) }))
        .filter((actor) => actor.stories.length > 0);
    const looseRequirements = model.looseRequirements.filter(
        (requirement) => filter === "all" || (filter === "gaps" && isGap(requirement)),
    );
    const looseCases = filter === "all" ? model.looseCases : [];

    const count = (value: Filter) => model.stories.filter(PASSES[value]).length;
    const activeActor = sections.some((section) => section.name === visibleActor)
        ? visibleActor
        : sections[0]?.name;

    const updateVisibleActor = () => {
        const container = scrollRef.current;
        if (!container) return;
        const limit = container.getBoundingClientRect().top + 120;
        const headings = [...container.querySelectorAll<HTMLElement>("[data-actor]")];
        const atEnd = container.scrollTop + container.clientHeight >= container.scrollHeight - 4;
        const current = atEnd
            ? headings.at(-1)
            : headings.filter((heading) => heading.getBoundingClientRect().top <= limit).at(-1);
        setVisibleActor(current?.dataset.actor ?? null);
    };

    const goToActor = (name: string) => {
        const heading = [...(scrollRef.current?.querySelectorAll<HTMLElement>("[data-actor]") ?? [])].find(
            (element) => element.dataset.actor === name,
        );
        heading?.scrollIntoView?.({ block: "start" });
    };

    const requirementBlock = (requirement: RequirementNode) => (
        <div
            key={requirement.id}
            className={`cv-branch${isGap(requirement) ? " gap" : ""}${requirement.id === targetId ? " highlighted" : ""}`}
            data-node={requirement.id}
        >
            <h4>
                <span className="cv-code">{requirement.code}</span> {requirement.short}
            </h4>
            {requirement.cases.map((link) => {
                const isTarget = link.testCase.id === targetId;
                return (
                    <CaseDisclosure
                        // Elegir un CP o «Desplegar pasos» lo vuelve a montar con su nuevo estado inicial.
                        key={`${link.testCase.id}:${isTarget}:${allOpen}`}
                        link={link}
                        defaultOpen={allOpen || isTarget}
                        highlighted={isTarget}
                        onSelect={onSelect}
                    />
                );
            })}
            {isGap(requirement) && (
                <p className="cv-notice">
                    <strong>Sin casos de prueba.</strong> {gapReason(requirement, completed)}
                </p>
            )}
        </div>
    );

    return (
        <div className="cv-reading" ref={scrollRef} onScroll={updateVisibleActor}>
            <nav className="cv-index" aria-label="Actores">
                {sections.map(({ name, requirements }) => (
                    <button
                        key={name}
                        type="button"
                        aria-current={name === activeActor ? "true" : undefined}
                        onClick={() => goToActor(name)}
                    >
                        {name}
                        <small>
                            {countCovered(requirements)} de {requirements.length}{" "}
                            {requirements.length === 1 ? "requisito" : "requisitos"} con casos
                        </small>
                        <span className="cv-bar" aria-hidden="true">
                            {requirements.map((requirement) => (
                                <i key={requirement.id} className={isGap(requirement) ? "gap" : undefined} />
                            ))}
                        </span>
                    </button>
                ))}
            </nav>
            <div>
                <div className="cv-toolbar sticky">
                    <Segmented
                        label="Filtrar historias"
                        options={[
                            { value: "all", label: `Todas las historias (${count("all")})` },
                            { value: "gaps", label: `Con huecos (${count("gaps")})` },
                            { value: "clarify", label: `Requieren aclaración (${count("clarify")})` },
                            { value: "warnings", label: `Con avisos (${count("warnings")})` },
                        ]}
                        value={filter}
                        onChange={changeFilter}
                    />
                    <button type="button" className="cv-button" onClick={() => setAllOpen(!allOpen)}>
                        {allOpen ? "Plegar pasos" : "Desplegar pasos"}
                    </button>
                </div>

                {sections.map(({ name, stories }) => (
                    <section key={name}>
                        <h2 data-actor={name}>
                            {name}
                            <span>
                                {stories.length} {stories.length === 1 ? "historia" : "historias"}
                            </span>
                        </h2>
                        {stories.map((story) => (
                            <article
                                key={story.id}
                                className={`cv-story${story === targetStory ? " highlighted" : ""}`}
                                data-node={story.id}
                                aria-label={story.code}
                            >
                                <div className="cv-voice">
                                    <span className="cv-code">{story.code}</span>
                                    <p>{story.text}</p>
                                    <StoryTag story={story} />
                                    {story.clarifications.length > 0 && (
                                        <details>
                                            <summary>Preguntas por aclarar ({story.clarifications.length})</summary>
                                            <ul>
                                                {story.clarifications.map((item) => (
                                                    <li key={item}>{item}</li>
                                                ))}
                                            </ul>
                                        </details>
                                    )}
                                </div>
                                <div className="cv-branches">
                                    {story.requirements
                                        .filter((requirement) => filter !== "gaps" || isGap(requirement))
                                        .map(requirementBlock)}
                                    {story.requirements.length === 0 && (
                                        <div className="cv-branch gap">
                                            <h4>Sin requisitos derivados</h4>
                                        </div>
                                    )}
                                </div>
                            </article>
                        ))}
                    </section>
                ))}

                {looseRequirements.length > 0 && (
                    <section>
                        <h2>Requisitos sin historia de origen</h2>
                        <article className="cv-story loose" aria-label="Requisitos sin historia de origen">
                            <div className="cv-branches">{looseRequirements.map(requirementBlock)}</div>
                        </article>
                    </section>
                )}
                {looseCases.length > 0 && (
                    <section>
                        <h2>Casos sin requisito</h2>
                        <article className="cv-story loose" aria-label="Casos sin requisito">
                            <div className="cv-branch gap">
                                {looseCases.map((testCase) => (
                                    <CaseDisclosure
                                        key={`${testCase.id}:${allOpen}:${testCase.id === selected?.id}`}
                                        link={{ testCase, status: "pending" }}
                                        defaultOpen={allOpen || testCase.id === selected?.id}
                                        onSelect={onSelect}
                                    />
                                ))}
                            </div>
                        </article>
                    </section>
                )}
                {sections.length + looseRequirements.length + looseCases.length === 0 && (
                    <p className="cv-muted">Ninguna historia cumple este filtro.</p>
                )}
            </div>
        </div>
    );
}
