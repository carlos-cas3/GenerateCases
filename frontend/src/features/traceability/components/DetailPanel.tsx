import { useEffect, useEffectEvent, type ReactNode } from "react";
import { hasOpenModal, isEditableTarget } from "@/app/shortcuts/shortcuts";
import { ARTIFACT_META } from "../types";
import { formatSimilarity, gapReason, type CoverageNode, type RequirementNode, type StoryNode } from "../services/coverageModel";
import { CaseBody, CaseDisclosure } from "./CaseDisclosure";
import { StoryTag } from "./StoryTag";

interface DetailPanelProps {
    node: CoverageNode;
    completed: boolean;
    onSelect: (id: string) => void;
    onClose: () => void;
}

/** Cadena completa del artefacto elegido (origen, requisito, casos con sus pasos) en un solo panel. */
export function DetailPanel({ node, completed, onSelect, onClose }: Readonly<DetailPanelProps>) {
    const handleEscape = useEffectEvent((event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if (isEditableTarget(event.target) || hasOpenModal()) return;
        onClose();
    });
    useEffect(() => {
        const listener = (event: KeyboardEvent) => handleEscape(event);
        window.addEventListener("keydown", listener);
        return () => window.removeEventListener("keydown", listener);
    }, []);

    return (
        <aside className="cv-panel" aria-label={`Detalle de ${node.code}`}>
            <div className="cv-panel-top">
                <span>{ARTIFACT_META[node.kind].label}</span>
                <span className="cv-code">{node.code}</span>
                <button type="button" onClick={onClose} aria-label="Cerrar detalle">
                    ×
                </button>
            </div>
            <Content node={node} completed={completed} onSelect={onSelect} />
        </aside>
    );
}

type ContentProps = Pick<DetailPanelProps, "node" | "completed" | "onSelect">;

function Content({ node, completed, onSelect }: Readonly<ContentProps>) {
    switch (node.kind) {
        case "requirement":
            return (
                <>
                    <h2>{node.text}</h2>
                    {node.cases.length === 0 && (
                        <p className="cv-notice">
                            <strong>Sin casos de prueba.</strong> {gapReason(node, completed)}
                        </p>
                    )}
                    <Origins stories={node.stories} onSelect={onSelect} />
                    {node.cases.length > 0 && (
                        <Section
                            title={node.cases.length === 1 ? "1 caso lo verifica" : `${node.cases.length} casos lo verifican`}
                        >
                            {node.cases.map((link) => (
                                <CaseDisclosure key={link.testCase.id} link={link} onSelect={onSelect} />
                            ))}
                        </Section>
                    )}
                    {node.cluster && (
                        <Section title="Agrupado con">
                            <p>
                                <button type="button" className="cv-link" onClick={() => onSelect(node.cluster!.id)}>
                                    {node.cluster.code}
                                </button>
                                {node.similarity !== null &&
                                    `, similitud con el centroide ${formatSimilarity(node.similarity)}`}
                            </p>
                            <Requirements
                                items={node.cluster.requirements.filter((item) => item !== node)}
                                onSelect={onSelect}
                            />
                        </Section>
                    )}
                </>
            );
        case "testcase":
            return (
                <>
                    <h2>{node.title}</h2>
                    <CaseBody testCase={node} />
                    <Section title="Verifica">
                        <Requirements items={node.requirements} onSelect={onSelect} />
                        {node.requirements.length === 0 && <p>Ningún requisito.</p>}
                    </Section>
                    <Origins
                        stories={[...new Set(node.requirements.flatMap((item) => item.stories))]}
                        onSelect={onSelect}
                    />
                </>
            );
        case "story":
            return (
                <>
                    <h2>{node.text}</h2>
                    <StoryTag story={node} />
                    {node.clarifications.length > 0 && (
                        <Section title="Preguntas por aclarar">
                            <ul>
                                {node.clarifications.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                        </Section>
                    )}
                    <Section title="Requisitos derivados">
                        <Requirements items={node.requirements} onSelect={onSelect} />
                        {node.requirements.length === 0 && <p>Ninguno.</p>}
                    </Section>
                    {node.rationale && (
                        <Section title="Motivo de la clasificación">
                            <p>{node.rationale}</p>
                        </Section>
                    )}
                </>
            );
        case "cluster":
            return (
                <>
                    <h2>Requisitos del clúster</h2>
                    <Requirements items={node.requirements} onSelect={onSelect} />
                </>
            );
    }
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
    return (
        <section>
            <h3>{title}</h3>
            {children}
        </section>
    );
}

function Origins({ stories, onSelect }: Readonly<{ stories: StoryNode[]; onSelect: (id: string) => void }>) {
    return (
        <Section title="Historia de origen">
            {stories.map((story) => (
                <p key={story.id}>
                    <button type="button" className="cv-link" onClick={() => onSelect(story.id)}>
                        {story.code}
                    </button>{" "}
                    {story.text} <StoryTag story={story} />
                </p>
            ))}
            {stories.length === 0 && <p>Sin historia vinculada.</p>}
        </Section>
    );
}

function Requirements({ items, onSelect }: Readonly<{ items: RequirementNode[]; onSelect: (id: string) => void }>) {
    return items.map((item) => (
        <button key={item.id} type="button" className="cv-row" onClick={() => onSelect(item.id)}>
            <span className="cv-code">{item.code}</span>
            <span>{item.short}</span>
            {item.cases.length > 0 ? (
                <span className="cv-muted">{item.cases.length} CP</span>
            ) : (
                <span className="cv-tag warn">Sin casos</span>
            )}
        </button>
    ));
}
