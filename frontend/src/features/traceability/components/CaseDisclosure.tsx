import { useState } from "react";
import { RELATION_STATUS_LABEL } from "../types";
import type { CaseLink, CaseNode, RequirementNode } from "../services/coverageModel";

const humanize = (key: string) => {
    const words = key.replace(/_/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Datos de prueba: objetos como pares, listas en línea y sin las claves nulas que deja el modelo. */
function DataValue({ value }: Readonly<{ value: unknown }>) {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "boolean") return value ? "Sí" : "No";
    if (Array.isArray(value)) {
        if (value.some((item) => typeof item === "object" && item !== null)) {
            return value.map((item, index) => <DataValue key={index} value={item} />);
        }
        return value.map(String).join(", ");
    }
    if (typeof value === "object") {
        return (
            <dl className="cv-data">
                {Object.entries(value)
                    .filter(([, item]) => item !== null)
                    .map(([key, item]) => (
                        <div key={key}>
                            <dt>{humanize(key)}</dt>
                            <dd>
                                <DataValue value={item} />
                            </dd>
                        </div>
                    ))}
            </dl>
        );
    }
    return String(value);
}

const hasContent = (data: Record<string, unknown> | null): data is Record<string, unknown> =>
    data !== null && Object.values(data).some((value) => value !== null);

/** Contenido completo de un CP: precondiciones, datos, pasos y resultado esperado. */
export function CaseBody({
    testCase,
    onSelect,
}: Readonly<{ testCase: CaseNode; onSelect?: (id: string) => void }>) {
    const { detail } = testCase;
    return (
        <div className="cv-case-body">
            {testCase.objective && <p>{testCase.objective}</p>}
            {detail.preconditions.length > 0 && (
                <>
                    <h4>Antes de empezar</h4>
                    <ul>
                        {detail.preconditions.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                </>
            )}
            {hasContent(detail.testData) && (
                <>
                    <h4>Datos de prueba</h4>
                    <TestData data={detail.testData} />
                </>
            )}
            {detail.steps.length > 0 && (
                <>
                    <h4>Pasos</h4>
                    <ol className="cv-steps">
                        {detail.steps.map((step) => (
                            <li key={step.id}>
                                {step.action}
                                {step.expectedResult && <small>{step.expectedResult}</small>}
                            </li>
                        ))}
                    </ol>
                </>
            )}
            {detail.expectedResult && (
                <>
                    <h4>Resultado esperado</h4>
                    <p>{detail.expectedResult}</p>
                </>
            )}
            {onSelect && testCase.requirements.length > 1 && (
                <>
                    <h4>Verifica {testCase.requirements.length} requisitos</h4>
                    <p className="cv-links">
                        {testCase.requirements.map((requirement: RequirementNode) => (
                            <button
                                key={requirement.id}
                                type="button"
                                className="cv-link"
                                onClick={() => onSelect(requirement.id)}
                            >
                                {requirement.code}
                            </button>
                        ))}
                    </p>
                </>
            )}
        </div>
    );
}

/** P6 guarda `{ inputs, notes }`: se muestran los datos y la nota, sin esas dos claves técnicas. */
function TestData({ data }: Readonly<{ data: Record<string, unknown> }>) {
    const { inputs, notes, ...rest } = data;
    const flat = typeof inputs === "object" && !Array.isArray(inputs) ? inputs : { inputs: inputs ?? null };
    return (
        <>
            <DataValue value={{ ...flat, ...rest }} />
            {typeof notes === "string" && notes && <p className="cv-muted">{notes}</p>}
        </>
    );
}

/** Fila de un CP que despliega sus pasos en el sitio. */
export function CaseDisclosure({
    link,
    defaultOpen = false,
    highlighted = false,
    onSelect,
}: Readonly<{
    link: CaseLink;
    defaultOpen?: boolean;
    highlighted?: boolean;
    onSelect: (id: string) => void;
}>) {
    const [open, setOpen] = useState(defaultOpen);
    const { testCase, status } = link;
    const steps = testCase.detail.steps.length;
    return (
        <div className={`cv-case${highlighted ? " highlighted" : ""}`} data-node={testCase.id}>
            <button type="button" className="cv-row" aria-expanded={open} onClick={() => setOpen(!open)}>
                <span className="cv-code">{testCase.code}</span>
                <span>{testCase.title}</span>
                <span className="cv-muted">
                    {status !== "pending" && (
                        <span className={`cv-tag ${status}`}>{RELATION_STATUS_LABEL[status]}</span>
                    )}{" "}
                    {steps} {steps === 1 ? "paso" : "pasos"}
                </span>
            </button>
            {open && <CaseBody testCase={testCase} onSelect={onSelect} />}
        </div>
    );
}
