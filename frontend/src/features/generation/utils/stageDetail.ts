/**
 * Contenido del modal de etapa: qué clave de `runtime_info` va en qué bloque y con qué etiqueta.
 * Las claves son las que publica el backend (`ai_service/pipeline/stages/pX_*.py`). Funciones
 * puras: devuelven estructuras listas para pintar y el diálogo no conoce ninguna clave.
 */
import type { ExecutionStage, LlmRun } from "../types";

type Info = Record<string, unknown>;

export type StageBlockId =
    | "resumen"
    | "resultados"
    | "advertencias"
    | "error"
    | "modelo"
    | "parametros"
    | "configuracion";

export interface StageBlock {
    id: StageBlockId;
    label: string;
}

/** Par etiqueta/valor. Sin `label`, la clave no está catalogada y se muestra tal cual (monospace). */
export interface DetailField {
    key: string;
    label?: string;
    value: unknown;
}

export interface FieldGroup {
    title?: string;
    fields: DetailField[];
}

export type ResultSection =
    | { kind: "metrics"; key: string; items: DetailField[] }
    | {
          kind: "distribution";
          key: string;
          title: string;
          rows: { key: string; label: string; count: number; percent?: number }[];
          /** Ayuda estática (desplegable) que explica cada categoría. */
          help?: DistributionHelp;
      }
    | {
          /**
           * Conteos por nombre (P4 «Tamaño por clúster»), en números y sin barras desde d-01-v4.
           * El nombre `bars` se conserva porque la ficha de `/results` (history) lo lee.
           */
          kind: "bars";
          key: string;
          title: string;
          nameHeader: string;
          countHeader: string;
          emptyText: string;
          rows: { key: string; count: number }[];
      }
    | { kind: "chips"; key: string; title: string; items: string[]; emptyText: string };

/** Desplegable de ayuda bajo una distribución: definición de cada categoría. */
export interface DistributionHelp {
    summary: string;
    items: { key: string; label: string; text: string }[];
}

/** Detalle de llamadas al modelo (P2 por lote, P6 por unidad), sin repetir la identidad del modelo. */
export interface LlmRunsDetail {
    summary: string;
    unitHeader: string;
    rows: (Omit<LlmRun, "provider" | "model" | "promptVersion" | "unitId"> & { label: string })[];
}

/* ------------------------------------------------------------------ catálogo */

type ResultSpec =
    | { kind: "metric"; key: string; label: string }
    | {
          kind: "distribution";
          key: string;
          label: string;
          /** Clave cuyo valor es el 100 % de la distribución. */
          totalKey?: string;
          names?: Record<string, string>;
          help?: DistributionHelp;
      }
    | {
          kind: "counts";
          key: string;
          label: string;
          nameHeader: string;
          countHeader: string;
          emptyText: string;
      }
    | { kind: "chips"; key: string; label: string; emptyText: string };

interface StageSpec {
    results: ResultSpec[];
    /** Solo las etapas que usan un modelo o algoritmo tienen bloque «Modelo». */
    model?: Record<string, string>;
    /**
     * Claves de los objetos de `model` que el modal no repite en «Modelo»: van a «Parámetros» o ya
     * se ven en otra etapa (P4: `params` y `embedding_model`, que es el mismo de P3).
     */
    modelOmit?: string[];
    /** Nota corta bajo «Modelo» en el modal. */
    modelNote?: string;
    /** Detalle de `llm_runs` en «Modelo»: rótulo de la columna y del desplegable. */
    runs?: { unitHeader: string; fallback: string; summary: string };
    /** «Parámetros»: valores con los que corrió la etapa. */
    params: Record<string, string>;
    /**
     * Objeto de `runtime_info` donde viven los parámetros, si no están en la raíz (P4:
     * `algorithm_info.params`). Ahí las claves sin etiqueta también se muestran, con su nombre.
     */
    paramsPath?: string[];
}

const metric = (key: string, label: string): ResultSpec => ({ kind: "metric", key, label });

const LLM_MODEL = {
    provider: "Proveedor",
    model: "Modelo",
    prompt_version: "Versión del prompt",
};

const STAGE_SPECS: Record<string, StageSpec> = {
    p1: {
        results: [
            metric("blocks_found", "Bloques detectados"),
            metric("stories_identified", "HU identificadas"),
            metric("stories_unresolved", "Fragmentos sin resolver"),
            metric("valid_count", "HU válidas"),
            metric("warning_count", "HU con advertencias"),
            metric("invalid_count", "HU inválidas"),
            {
                kind: "distribution",
                key: "benefit_strength_counts",
                label: "Fuerza del beneficio",
                totalKey: "stories_identified",
                names: { none: "Sin marcador", weak: "Débil", strong: "Fuerte" },
            },
            { kind: "distribution", key: "benefit_marker_counts", label: "Marcadores de beneficio" },
            { kind: "distribution", key: "discarded_marker_counts", label: "Marcadores descartados" },
        ],
        params: {
            rules_version: "Versión de reglas",
            language: "Idioma",
            max_story_chars: "Máx. caracteres por HU",
        },
    },
    p2: {
        results: [
            metric("stories_processed", "HU procesadas"),
            metric("requirements_count", "RF extraídos"),
            metric("batches", "Lotes"),
            metric("retries_used", "Reintentos usados"),
            {
                kind: "distribution",
                key: "classification_counts",
                label: "Clasificación de las HU",
                totalKey: "stories_processed",
                names: {
                    candidata_funcional: "Candidata funcional",
                    requiere_aclaracion: "Requiere aclaración",
                    no_aplicable: "No aplicable",
                },
                // Definiciones del prompt de P2 (`prompts/texts/p2_requirements.md`): ayuda estática.
                help: {
                    summary: "¿Qué significa cada categoría?",
                    items: [
                        {
                            key: "candidata_funcional",
                            label: "Candidata funcional",
                            text: "La HU describe una funcionalidad del sistema y produce uno o más RF.",
                        },
                        {
                            key: "requiere_aclaracion",
                            label: "Requiere aclaración",
                            text:
                                "La HU es funcional pero ambigua o incompleta; se listan las aclaraciones " +
                                "y solo se extraen RF si hay información suficiente y explícita.",
                        },
                        {
                            key: "no_aplicable",
                            label: "No aplicable",
                            text:
                                "La HU no es un requisito funcional (requisito no funcional, restricción " +
                                "del sistema, fuera de alcance o no es una historia de usuario); no genera RF.",
                        },
                    ],
                },
            },
        ],
        model: LLM_MODEL,
        runs: { unitHeader: "Lote", fallback: "Lote", summary: "Ver detalle por lote" },
        params: { max_stories_per_call: "HU por lote", max_retries: "Reintentos máximos" },
    },
    p3: {
        results: [
            metric("requirements_count", "RF vectorizados"),
            metric("batches", "Lotes"),
            metric("retries_used", "Reintentos usados"),
        ],
        model: { embedding_model: "Modelo de embeddings" },
        params: { batch_size: "Tamaño de lote", max_retries: "Reintentos máximos" },
    },
    p4: {
        results: [
            metric("requirements_count", "RF agrupados"),
            metric("clusters", "Clústeres"),
            metric("unassigned", "RF sin clúster"),
            {
                kind: "counts",
                key: "cluster_sizes",
                label: "Tamaño por clúster",
                nameHeader: "Clúster",
                countHeader: "RF",
                emptyText: "No se formó ningún clúster.",
            },
        ],
        model: { algorithm_info: "Algoritmo de agrupación" },
        modelOmit: ["params", "embedding_model"],
        modelNote:
            "Los hiperparámetros están en Parámetros; el modelo de embeddings es el mismo de P3 y " +
            "no se repite aquí.",
        params: { min_cluster_size: "Tamaño mínimo de clúster", min_samples: "Mínimo de muestras" },
        paramsPath: ["algorithm_info", "params"],
    },
    p5: {
        results: [
            metric("units", "Unidades de contexto"),
            metric("requirements_covered", "RF cubiertos"),
            metric("unassigned_requirements", "RF sin clúster"),
            {
                kind: "chips",
                key: "units_exceeding_limit",
                label: "Unidades sobre el límite",
                emptyText: "Ninguna unidad supera el límite.",
            },
        ],
        params: {
            strategy: "Estrategia",
            instructions_version: "Versión de instrucciones",
            max_tokens_per_unit: "Máx. tokens por unidad",
        },
    },
    p6: {
        results: [
            metric("test_cases_count", "Casos generados"),
            metric("units", "Unidades"),
            metric("units_succeeded", "Unidades con casos"),
            metric("units_failed", "Unidades fallidas"),
            metric("uncovered_requirements", "RF sin casos"),
            metric("retries_used", "Reintentos usados"),
        ],
        model: LLM_MODEL,
        runs: { unitHeader: "Unidad", fallback: "Unidad", summary: "Ver detalle por unidad" },
        params: {
            strategy: "Estrategia",
            max_retries: "Reintentos máximos",
            failure_threshold: "Umbral de fallo",
            max_cases_multiplier: "Multiplicador de casos",
            max_cases_absolute: "Tope absoluto de casos",
        },
    },
};

/** Etiquetas de las claves anidadas (modelo, algoritmo y `details` de advertencias). */
const NESTED_LABELS: Record<string, string> = {
    provider: "Proveedor",
    model_name: "Modelo",
    model_version: "Versión",
    dimension: "Dimensión",
    normalized: "Normalizado",
    input_template: "Plantilla de entrada",
    name: "Algoritmo",
    metric: "Métrica",
    params: "Parámetros",
    embedding_model: "Modelo de embeddings",
    positions: "Posiciones",
    descriptions: "Descripciones",
    user_story_codes: "HU",
    requirement_codes: "RF",
    batches: "Lotes",
    units: "Unidades",
    retries: "Reintentos",
    requirements_count: "RF",
    unit_id: "Unidad",
    error_code: "Código",
    message: "Mensaje",
    token_estimate: "Tokens estimados",
    max_tokens_per_unit: "Máx. tokens por unidad",
    received: "Casos recibidos",
    max_cases: "Tope de casos",
    filtered_codes: "RF filtrados",
    filtered_occurrences: "Enlaces filtrados",
    dropped_cases: "Casos descartados",
};

const VALUE_LABELS: Record<string, Record<string, string>> = {
    strategy: { by_cluster: "Por clúster", by_user_story: "Por historia de usuario" },
};

/* ------------------------------------------------------------------ valores */

const numberFormat = new Intl.NumberFormat("es-PE");

export const isRecord = (value: unknown): value is Info =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const formatNumber = (value: number | undefined, suffix = "") =>
    value === undefined ? "—" : `${numberFormat.format(value)}${suffix}`;

/** Texto de un valor primitivo; vacío o ausente = «—». Los objetos no se stringifican. */
export function formatPrimitive(value: unknown): string {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "boolean") return value ? "Sí" : "No";
    if (typeof value === "number") return numberFormat.format(value);
    if (typeof value === "string") return value;
    if (typeof value === "bigint" || typeof value === "symbol") return String(value);
    return "—";
}

/** Campos de un objeto anidado, con etiqueta cuando la clave es conocida. */
export const toFields = (info: Info): DetailField[] =>
    Object.entries(info).map(([key, value]) => ({ key, label: NESTED_LABELS[key], value }));

const pickFields = (info: Info, labels: Record<string, string>): DetailField[] =>
    Object.entries(labels)
        .filter(([key]) => key in info)
        .map(([key, label]) => {
            const value = info[key];
            return {
                key,
                label,
                value: typeof value === "string" ? (VALUE_LABELS[key]?.[value] ?? value) : value,
            };
        });

const toCounts = (value: unknown): [string, number][] =>
    isRecord(value)
        ? Object.entries(value).filter(
              (entry): entry is [string, number] => typeof entry[1] === "number",
          )
        : [];

/* ------------------------------------------------------------------ bloques */

/**
 * Bloques de la etapa, en orden. «Error» solo si falló; «Modelo» solo si la etapa usa uno;
 * «Parámetros» y «Configuración» siempre (sin datos, muestran el texto de vacío).
 */
export function stageBlocks(stage: ExecutionStage): StageBlock[] {
    const blocks: (StageBlock | false)[] = [
        { id: "resumen", label: "Resumen" },
        { id: "resultados", label: "Resultados" },
        { id: "advertencias", label: `Advertencias (${stage.warnings?.length ?? 0})` },
        stage.status === "failed" && { id: "error", label: "Error" },
        !!STAGE_SPECS[stage.id]?.model && { id: "modelo", label: "Modelo" },
        { id: "parametros", label: "Parámetros" },
        { id: "configuracion", label: "Configuración" },
    ];
    return blocks.filter((block) => block !== false);
}

/** Resultados publicados, con las métricas simples juntas al inicio. `[]` si no hay ninguno. */
export function stageResults({ id, runtimeInfo: info }: ExecutionStage): ResultSection[] {
    const specs = STAGE_SPECS[id]?.results;
    if (!info || !specs) return [];

    const metrics: DetailField[] = [];
    const sections: ResultSection[] = [];
    for (const spec of specs) {
        const value = info[spec.key];
        if (value === undefined || value === null) continue;
        switch (spec.kind) {
            case "metric":
                metrics.push({ key: spec.key, label: spec.label, value });
                break;
            case "distribution": {
                const total = spec.totalKey ? info[spec.totalKey] : undefined;
                sections.push({
                    kind: "distribution",
                    key: spec.key,
                    title: spec.label,
                    rows: toCounts(value).map(([key, count]) => ({
                        key,
                        label: spec.names ? (spec.names[key] ?? key) : `«${key}»`,
                        count,
                        percent:
                            typeof total === "number" && total > 0
                                ? Math.round((count / total) * 100)
                                : undefined,
                    })),
                    help: spec.help,
                });
                break;
            }
            case "counts":
                sections.push({
                    kind: "bars",
                    key: spec.key,
                    title: spec.label,
                    nameHeader: spec.nameHeader,
                    countHeader: spec.countHeader,
                    emptyText: spec.emptyText,
                    rows: toCounts(value).map(([key, count]) => ({ key, count })),
                });
                break;
            case "chips":
                sections.push({
                    kind: "chips",
                    key: spec.key,
                    title: spec.label,
                    items: Array.isArray(value) ? value.map(formatPrimitive) : [],
                    emptyText: spec.emptyText,
                });
        }
    }
    return metrics.length > 0
        ? [{ kind: "metrics", key: "metrics", items: metrics }, ...sections]
        : sections;
}

function modelGroups(info: Info, labels: Record<string, string>, omit: string[] = []): FieldGroup[] {
    const fields = pickFields(info, labels);
    const simple = fields.filter((field) => !isRecord(field.value));
    const groups: FieldGroup[] = simple.length > 0 ? [{ fields: simple }] : [];
    for (const field of fields) {
        if (isRecord(field.value)) {
            const nested = toFields(field.value).filter(({ key }) => !omit.includes(key));
            groups.push({ title: field.label, fields: nested });
        }
    }
    return groups;
}

/**
 * Datos del modelo o algoritmo, completos. Un objeto (p. ej. `embedding_model`) se abre como grupo
 * propio. Lo usa la ficha de `/results`; el modal de etapa usa `stageModelDetail`.
 */
export function stageModel({ id, runtimeInfo: info }: ExecutionStage): FieldGroup[] {
    const labels = STAGE_SPECS[id]?.model;
    if (!info || !labels) return [];
    return modelGroups(info, labels);
}

/** «Modelo» del modal: identidad del modelo o algoritmo, sin lo que vive en otro bloque. */
export function stageModelDetail({ id, runtimeInfo: info }: ExecutionStage): {
    groups: FieldGroup[];
    note?: string;
} {
    const spec = STAGE_SPECS[id];
    if (!info || !spec?.model) return { groups: [] };
    const groups = modelGroups(info, spec.model, spec.modelOmit);
    return { groups, note: groups.length > 0 ? spec.modelNote : undefined };
}

/** «Parámetros»: valores con los que corrió la etapa. `[]` si no publica ninguno. */
export function stageParameters({ id, runtimeInfo: info }: ExecutionStage): DetailField[] {
    const spec = STAGE_SPECS[id];
    if (!info || !spec) return [];
    if (!spec.paramsPath) return pickFields(info, spec.params);

    let source: unknown = info;
    for (const key of spec.paramsPath) source = isRecord(source) ? source[key] : undefined;
    if (!isRecord(source)) return [];
    // Dentro de un objeto de parámetros, una clave sin etiqueta se muestra con su nombre.
    const extra = Object.entries(source)
        .filter(([key]) => !(key in spec.params))
        .map(([key, value]) => ({ key, value }));
    return [...pickFields(source, spec.params), ...extra];
}

/** Llamadas al modelo una por fila (P2 «Lote N», P6 la unidad). `undefined` si la etapa no tiene. */
export function llmRunsDetail({ id, llmRuns }: ExecutionStage): LlmRunsDetail | undefined {
    const spec = STAGE_SPECS[id]?.runs;
    if (!llmRuns || llmRuns.length === 0) return undefined;
    const { unitHeader, fallback, summary } = spec ?? {
        unitHeader: "Llamada",
        fallback: "Llamada",
        summary: "Ver detalle por llamada",
    };
    return {
        summary,
        unitHeader,
        rows: llmRuns.map((run, i) => ({
            label: run.unitId || `${fallback} ${i + 1}`,
            inputTokens: run.inputTokens,
            outputTokens: run.outputTokens,
            attempts: run.attempts,
            latencyMs: run.latencyMs,
        })),
    };
}

/** Totales de las llamadas al modelo. Un dato que ninguna llamada informa queda `undefined`. */
export function llmTotals(runs: LlmRun[]) {
    const present = (pick: (run: LlmRun) => number | undefined) =>
        runs.map(pick).filter((value) => value !== undefined);
    const sum = (values: number[]) =>
        values.length > 0 ? values.reduce((total, value) => total + value, 0) : undefined;

    const latencies = present((run) => run.latencyMs);
    const totalLatency = sum(latencies);
    return {
        calls: runs.length,
        inputTokens: sum(present((run) => run.inputTokens)),
        outputTokens: sum(present((run) => run.outputTokens)),
        averageLatencyMs:
            totalLatency === undefined ? undefined : Math.round(totalLatency / latencies.length),
        attempts: sum(runs.map((run) => run.attempts)),
    };
}

/**
 * Texto cuando un bloque no tiene datos. P3 y P4 también se omiten si P2 no extrajo RF: solo se
 * atribuye a la agrupación semántica cuando la generación corrió sin ella.
 */
export function emptyStageText(stage: ExecutionStage, semanticGrouping: boolean): string {
    switch (stage.status) {
        case "pending":
        case "in_progress":
            return "La etapa aún no publica resultados.";
        case "skipped":
            return !semanticGrouping && (stage.id === "p3" || stage.id === "p4")
                ? "Se ejecutó sin agrupación semántica."
                : "La etapa se omitió en esta generación.";
        case "failed":
            return "La etapa falló antes de publicar resultados.";
        case "cancelled":
            return "La etapa se canceló antes de publicar resultados.";
        case "completed":
            return "Esta etapa no publica métricas.";
    }
}
