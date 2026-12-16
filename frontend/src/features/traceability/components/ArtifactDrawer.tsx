import { useEffect, useMemo, useState, type ReactNode } from "react";
import { STATUS_LABEL } from "@/shared/components/statusConfig";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import {
    ARTIFACT_META,
    RELATION_STATUS_LABEL,
    type Artifact,
    type ArtifactType,
    type ClusterArtifact,
    type DocumentArtifact,
    type NeighborLink,
    type RequirementArtifact,
    type StoryArtifact,
    type TestCaseArtifact,
    type TestCaseDetail,
} from "../types";
import type { TraceabilityGraph } from "../services/traceabilityGraph";

interface ArtifactDrawerProps {
    artifact: Artifact;
    graph: TraceabilityGraph;
    onClose: () => void;
    /** Enfoca un vecino conservando el recorrido. */
    onNavigate: (artifactId: string) => void;
    /** Enfoca un paso de la ruta canónica. */
    onPathSelect: (artifactId: string) => void;
    /** Detalle de un CP (`test-cases/{id}`), cacheado por la vista. */
    loadTestCase: (testCaseId: string) => Promise<TestCaseDetail>;
}

const CLASSIFICATION_LABEL: Record<string, string> = {
    candidata_funcional: "Candidata funcional",
    requiere_aclaracion: "Requiere aclaración",
    no_aplicable: "No aplicable",
};

const VALIDATION_LABEL: Record<string, string> = {
    valid: "Válida",
    valid_with_warnings: "Válida con avisos",
    invalid: "No válida",
};

/** Títulos de las relaciones directas según el tipo del artefacto abierto. */
const SECTION_TITLE: Record<ArtifactType, Partial<Record<ArtifactType, string>>> = {
    document: { cluster: "Clústeres", story: "Historias de usuario" },
    cluster: { requirement: "Requisitos del clúster" },
    requirement: { story: "Historias de origen", testcase: "Casos de prueba", cluster: "Clúster" },
    testcase: { requirement: "Requisitos que verifica" },
    story: { requirement: "Requisitos derivados" },
};

const SECTION_ORDER: ArtifactType[] = ["cluster", "story", "requirement", "testcase"];

const shortName = (name: string) => (name.length > 60 ? `${name.slice(0, 59)}…` : name);
const orDash = (value: string | number | null | undefined) =>
    value === null || value === undefined || value === "" ? "—" : String(value);

function Info({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
    return (
        <div className={wide ? "wide" : undefined}>
            <span className="info-label">{label}</span>
            <span className="info-value">{children}</span>
        </div>
    );
}

function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
    const classes = className ? `drawer-block ${className}` : "drawer-block";
    return (
        <div className={classes}>
            <h3>{title}</h3>
            {children}
        </div>
    );
}

/** Detalle de un artefacto con sus campos reales, relaciones directas y ruta de trazabilidad. */
export function ArtifactDrawer({
    artifact,
    graph,
    onClose,
    onNavigate,
    onPathSelect,
    loadTestCase,
}: ArtifactDrawerProps) {
    const meta = ARTIFACT_META[artifact.type];
    const path = useMemo(() => graph.getPath(artifact.id), [artifact.id, graph]);
    const neighbors = useMemo(() => graph.neighbors(artifact.id), [artifact.id, graph]);
    const [copied, setCopied] = useState(false);

    const copyValue = artifact.type === "document" ? artifact.generationId : artifact.code;

    useEffect(() => {
        if (!copied) return;
        const timer = window.setTimeout(() => setCopied(false), 1700);
        return () => window.clearTimeout(timer);
    }, [copied]);

    useEffect(() => {
        const handler = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [onClose]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(copyValue);
            setCopied(true);
        } catch {
            // Sin permiso de portapapeles: el identificador sigue visible para copiarlo a mano.
        }
    };

    const sections = useMemo(() => {
        const titles = SECTION_TITLE[artifact.type];
        return SECTION_ORDER.filter((type) => titles[type])
            .map((type) => ({
                type,
                title: titles[type] as string,
                items: neighbors.filter((link) => link.artifact.type === type),
            }))
            .filter((section) => section.items.length > 0);
    }, [artifact.type, neighbors]);

    const title = artifact.type === "document" ? artifact.documentName : artifact.code;

    return (
        <aside className="drawer" aria-label={`Detalle de ${artifact.code}`}>
            <div className="drawer-scroll">
                <div className="drawer-head">
                    <span
                        className="drawer-badge"
                        style={{ color: meta.strong, background: meta.soft, borderColor: `${meta.strong}40` }}
                    >
                        {meta.label}
                    </span>
                    <button type="button" className="drawer-close" onClick={onClose} aria-label="Cerrar panel">
                        ×
                    </button>
                </div>

                <h2 className="drawer-title">{title}</h2>

                <div className="drawer-id-row">
                    {copyValue !== title && <code className="drawer-id">{copyValue}</code>}
                    <button type="button" className={`copy-btn${copied ? " copied" : ""}`} onClick={copy}>
                        {copied ? "Copiado" : artifact.type === "document" ? "Copiar ID" : "Copiar código"}
                    </button>
                </div>

                <TypeDetails artifact={artifact} graph={graph} loadTestCase={loadTestCase} onNavigate={onNavigate} />

                {sections.length > 0 && (
                    <Block title="Relaciones directas" className="related">
                        {sections.map((section) => (
                            <RelatedGroup
                                key={section.type}
                                title={section.title}
                                type={section.type}
                                items={section.items}
                                withStatus={artifact.type === "requirement" && section.type === "testcase"}
                                onNavigate={onNavigate}
                            />
                        ))}
                    </Block>
                )}

                <Block title="Ruta de trazabilidad">
                    <div className="path-chips">
                        {path.map((step, index) => (
                            <span className="path-chip-wrap" key={step.id}>
                                {index > 0 && <span className="path-arrow">→</span>}
                                <button
                                    type="button"
                                    className={`path-chip${step.id === artifact.id ? " current" : ""}`}
                                    onClick={() => onPathSelect(step.id)}
                                    title={step.name}
                                >
                                    <span
                                        className="path-dot"
                                        style={{ background: ARTIFACT_META[step.type].color }}
                                        aria-hidden="true"
                                    />
                                    {step.code}
                                </button>
                            </span>
                        ))}
                    </div>
                    {path.length === 1 && artifact.id !== graph.rootId && (
                        <p className="drawer-note">Sin camino hasta el documento: no tiene padre en el grafo.</p>
                    )}
                </Block>
            </div>
        </aside>
    );
}

function RelatedGroup({
    title,
    type,
    items,
    withStatus,
    onNavigate,
}: {
    title: string;
    type: ArtifactType;
    items: NeighborLink[];
    withStatus: boolean;
    onNavigate: (artifactId: string) => void;
}) {
    return (
        <div className="related-group">
            <div className="related-title">
                <span className="related-dot" style={{ background: ARTIFACT_META[type].color }} aria-hidden="true" />
                {title}
                <span className="related-count">{items.length}</span>
            </div>
            <div className="related-list">
                {items.map((link) => {
                    const linkMeta = ARTIFACT_META[link.artifact.type];
                    const status = link.relation.status;
                    return (
                        <button
                            type="button"
                            key={link.artifact.id}
                            className={`related-chip${withStatus ? " with-status" : ""}`}
                            onClick={() => onNavigate(link.artifact.id)}
                            title={`${link.artifact.code} — ${link.artifact.name}`}
                        >
                            <span
                                className="related-icon"
                                style={{ color: linkMeta.strong, background: linkMeta.soft }}
                                aria-hidden="true"
                            >
                                {linkMeta.icon}
                            </span>
                            <span className="related-id">{link.artifact.code}</span>
                            <span className="related-name">
                                {link.artifact.name !== link.artifact.code ? shortName(link.artifact.name) : ""}
                            </span>
                            {withStatus && status ? (
                                <span className={`relation-status ${status}`}>{RELATION_STATUS_LABEL[status]}</span>
                            ) : (
                                <span className="related-arrow" aria-hidden="true">›</span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

function DocumentDetails({ artifact }: Readonly<{ artifact: DocumentArtifact }>) {
    const summary = artifact.summary;
    return (
        <>
            <div className="info-grid">
                <Info label="Estado">{STATUS_LABEL[artifact.status]}</Info>
                <Info label="Subida">{formatDateTime(artifact.createdAt)}</Info>
                <Info label="Terminada" wide>{artifact.completedAt ? formatDateTime(artifact.completedAt) : "—"}</Info>
            </div>
            <Block title="Resumen">
                <div className="info-grid compact">
                    <Info label="HU">{summary ? summary.userStoriesCount : "—"}</Info>
                    <Info label="RF">{summary ? summary.requirementsCount : "—"}</Info>
                    <Info label="Clústeres">{summary ? summary.clustersCount : "—"}</Info>
                    <Info label="CP">{summary ? summary.testCasesCount : "—"}</Info>
                    <Info label="Unidades fallidas">{summary ? summary.testCasesFailedUnits : "—"}</Info>
                </div>
                {!summary && <p className="drawer-note">La generación no informó su resumen.</p>}
            </Block>
        </>
    );
}

function ClusterDetails({ artifact, graph }: Readonly<{ artifact: ClusterArtifact; graph: TraceabilityGraph }>) {
    return (
        <>
            <p className="drawer-description">{artifact.rawDescription ?? "—"}</p>
            <div className="info-grid">
                <Info label="Etiqueta">{orDash(artifact.clusterLabel)}</Info>
                <Info label="Requisitos">{graph.neighbors(artifact.id).filter((l) => l.artifact.type === "requirement").length}</Info>
            </div>
        </>
    );
}

function RequirementDetails({
    artifact,
    graph,
    onNavigate,
}: Readonly<{
    artifact: RequirementArtifact;
    graph: TraceabilityGraph;
    onNavigate: (artifactId: string) => void;
}>) {
    const cluster = graph.neighbors(artifact.id).find((link) => link.artifact.type === "cluster");
    return (
        <>
            <p className="drawer-description">{artifact.description}</p>
            <div className="info-grid">
                <Info label="Cobertura">
                    {artifact.covered === null
                        ? "—"
                        : artifact.covered
                          ? "Con cobertura validada"
                          : "Sin cobertura validada"}
                </Info>
                <Info label="Clúster">
                    {cluster ? (
                        <button type="button" className="inline-link" onClick={() => onNavigate(cluster.artifact.id)}>
                            {cluster.artifact.code}
                        </button>
                    ) : artifact.unassigned ? (
                        "Sin clúster (no asignado)"
                    ) : (
                        "—"
                    )}
                </Info>
            </div>
            {artifact.sourceText && (
                <Block title="Texto de origen">
                    <p className="quote">{artifact.sourceText}</p>
                </Block>
            )}
        </>
    );
}

function StoryDetails({ artifact }: Readonly<{ artifact: StoryArtifact }>) {
    return (
        <>
            <p className="drawer-description">{artifact.originalText}</p>
            {(artifact.role || artifact.action || artifact.goal) && (
                <div className="info-grid">
                    <Info label="Como" wide>{orDash(artifact.role)}</Info>
                    <Info label="Quiero" wide>{orDash(artifact.action)}</Info>
                    <Info label="Para" wide>{orDash(artifact.goal)}</Info>
                </div>
            )}
            <div className="info-grid">
                <Info label="Validación">
                    {artifact.validationStatus ? VALIDATION_LABEL[artifact.validationStatus] ?? artifact.validationStatus : "—"}
                </Info>
                <Info label="Clasificación">
                    {artifact.classification ? CLASSIFICATION_LABEL[artifact.classification] ?? artifact.classification : "—"}
                </Info>
            </div>
            {artifact.classificationRationale && (
                <Block title="Motivo de la clasificación">
                    <p>{artifact.classificationRationale}</p>
                </Block>
            )}
            {artifact.clarificationItems.length > 0 && (
                <Block title="Puntos a aclarar">
                    <ul className="plain-list">
                        {artifact.clarificationItems.map((item, index) => (
                            <li key={`${index}-${item}`}>{item}</li>
                        ))}
                    </ul>
                </Block>
            )}
        </>
    );
}

function TypeDetails({
    artifact,
    graph,
    loadTestCase,
    onNavigate,
}: {
    artifact: Artifact;
    graph: TraceabilityGraph;
    loadTestCase: (testCaseId: string) => Promise<TestCaseDetail>;
    onNavigate: (artifactId: string) => void;
}) {
    switch (artifact.type) {
        case "document":
            return <DocumentDetails artifact={artifact} />;
        case "cluster":
            return <ClusterDetails artifact={artifact} graph={graph} />;
        case "requirement":
            return <RequirementDetails artifact={artifact} graph={graph} onNavigate={onNavigate} />;
        case "testcase":
            return <TestCaseDetails key={artifact.id} artifact={artifact} loadTestCase={loadTestCase} />;
        case "story":
            return <StoryDetails artifact={artifact} />;
    }
}

type DetailState =
    | { status: "loading" }
    | { status: "ready"; detail: TestCaseDetail }
    | { status: "error"; message: string };

/** CP: los campos del resumen al instante; pasos, precondiciones y vínculos con `test-cases/{id}`. */
function TestCaseDetails({
    artifact,
    loadTestCase,
}: {
    artifact: TestCaseArtifact;
    loadTestCase: (testCaseId: string) => Promise<TestCaseDetail>;
}) {
    const [state, setState] = useState<DetailState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        loadTestCase(artifact.id).then(
            (detail) => !cancelled && setState({ status: "ready", detail }),
            () => !cancelled && setState({ status: "error", message: "No se pudo cargar el detalle del caso de prueba." }),
        );
        return () => {
            cancelled = true;
        };
    }, [artifact.id, loadTestCase, attempt]);

    const detail = state.status === "ready" ? state.detail : null;

    return (
        <>
            <p className="drawer-description">{artifact.title}</p>
            {artifact.objective && (
                <Block title="Objetivo">
                    <p>{artifact.objective}</p>
                </Block>
            )}

            {state.status === "loading" && (
                <div className="drawer-block" aria-busy="true">
                    <div className="skeleton-line" />
                    <div className="skeleton-line" />
                    <div className="skeleton-line short" />
                </div>
            )}
            {state.status === "error" && (
                <div className="drawer-block">
                    <p className="drawer-error">{state.message}</p>
                    <button
                        type="button"
                        className="copy-btn"
                        onClick={() => {
                            setState({ status: "loading" });
                            setAttempt((value) => value + 1);
                        }}
                    >
                        Reintentar
                    </button>
                </div>
            )}

            {detail && (
                <>
                    <Block title="Precondiciones">
                        {detail.preconditions.length > 0 ? (
                            <ul className="plain-list">
                                {detail.preconditions.map((item, index) => (
                                    <li key={`${index}-${item}`}>{item}</li>
                                ))}
                            </ul>
                        ) : (
                            <p>—</p>
                        )}
                    </Block>
                    {detail.testData && Object.keys(detail.testData).length > 0 && (
                        <Block title="Datos de prueba">
                            <dl className="data-list">
                                {Object.entries(detail.testData).map(([key, value]) => (
                                    <div key={key}>
                                        <dt>{key}</dt>
                                        <dd>{typeof value === "string" ? value : JSON.stringify(value)}</dd>
                                    </div>
                                ))}
                            </dl>
                        </Block>
                    )}
                    <Block title={`Pasos (${detail.steps.length})`}>
                        {detail.steps.length > 0 ? (
                            <ol className="steps">
                                {detail.steps.map((step) => (
                                    <li key={step.id}>
                                        {step.action}
                                        {step.expectedResult && <span className="step-expected">{step.expectedResult}</span>}
                                    </li>
                                ))}
                            </ol>
                        ) : (
                            <p>—</p>
                        )}
                    </Block>
                    <Block title="Resultado esperado" className="expected">
                        <p>{detail.expectedResult ?? artifact.expectedResult ?? "—"}</p>
                    </Block>
                    <Block title="Vínculos con requisitos">
                        {detail.requirements.length > 0 ? (
                            <ul className="link-list">
                                {detail.requirements.map((link) => (
                                    <li key={link.requirementId}>
                                        <span className="related-id">{link.code}</span>
                                        <span className={`relation-status ${link.status}`}>
                                            {RELATION_STATUS_LABEL[link.status]}
                                        </span>
                                        {(link.validationMethod || link.validationNotes) && (
                                            <span className="link-notes">
                                                {[link.validationMethod, link.validationNotes].filter(Boolean).join(" · ")}
                                            </span>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p>—</p>
                        )}
                    </Block>
                </>
            )}
        </>
    );
}
