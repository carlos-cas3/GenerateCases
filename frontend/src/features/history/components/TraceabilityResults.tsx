import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import {
    emptyStageText,
    formatNumber,
    formatPrimitive,
    isRecord,
    stageModel,
    stageResults,
    toFields,
} from "@/features/generation";
import type {
    DetailField,
    ExecutionStage,
    Generation,
    GenerationSummary,
    ResultSection,
} from "@/features/generation";
import { BaseCard } from "@/shared/components/BaseCard";
import { StatusChip } from "@/shared/components/StatusChip";

const CARD_SX = { height: "auto" } as const;

const SUMMARY_ITEMS: { key: keyof GenerationSummary; label: string }[] = [
    { key: "userStoriesCount", label: "Historias de usuario" },
    { key: "requirementsCount", label: "Requisitos funcionales" },
    { key: "clustersCount", label: "Clústeres" },
    { key: "testCasesCount", label: "Casos de prueba" },
    { key: "testCasesFailedUnits", label: "Unidades fallidas" },
];

/** Valor en una línea; los objetos y listas se aplanan (nunca JSON crudo). */
function valueText(value: unknown): string {
    if (Array.isArray(value)) return value.map(valueText).join(", ") || "—";
    if (isRecord(value)) return toFields(value).map(fieldText).join(", ") || "—";
    return formatPrimitive(value);
}

const fieldText = ({ key, label, value }: DetailField): string =>
    `${label ?? key}: ${isRecord(value) ? `(${valueText(value)})` : valueText(value)}`;

/** Resumen de una sección de resultados, en una línea. */
function sectionText(section: ResultSection): string {
    switch (section.kind) {
        case "metrics":
            return section.items.map(fieldText).join(" · ");
        case "distribution": {
            const rows = section.rows.map(
                ({ label, count, percent }) =>
                    `${label}: ${formatNumber(count)}${percent === undefined ? "" : ` (${percent} %)`}`,
            );
            return `${section.title} — ${rows.join(", ") || "sin datos"}`;
        }
        case "bars": {
            if (section.rows.length === 0) return section.emptyText;
            const total = section.rows.reduce((sum, row) => sum + row.count, 0);
            return `${section.title}: ${formatNumber(total)} ${section.countHeader} en total`;
        }
        case "chips":
            return section.items.length > 0
                ? `${section.title}: ${section.items.join(", ")}`
                : section.emptyText;
    }
}

function SummarySection({ summary }: { summary?: GenerationSummary }) {
    return (
        <Box component="section" aria-label="Resumen">
            <Box
                component="dl"
                sx={{
                    m: 0,
                    display: "grid",
                    gap: 2,
                    gridTemplateColumns: {
                        xs: "repeat(2, minmax(0, 1fr))",
                        md: "repeat(5, minmax(0, 1fr))",
                    },
                }}
            >
                {SUMMARY_ITEMS.map(({ key, label }) => (
                    <Paper
                        key={key}
                        variant="outlined"
                        sx={{ p: 2, borderRadius: "14px" }}
                    >
                        <Typography
                            component="dt"
                            variant="body2"
                            color="text.secondary"
                        >
                            {label}
                        </Typography>
                        <Typography
                            component="dd"
                            variant="h5"
                            sx={{ m: 0, fontWeight: 700 }}
                        >
                            {formatNumber(summary?.[key])}
                        </Typography>
                    </Paper>
                ))}
            </Box>
            {!summary && (
                <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mt: 1 }}
                >
                    La generación no publicó resumen.
                </Typography>
            )}
        </Box>
    );
}

function WarningsSection({ stages }: { stages: ExecutionStage[] }) {
    const withWarnings = stages.filter((stage) => stage.warnings?.length);
    return (
        <BaseCard title="Advertencias" sx={CARD_SX} contentSx={{ gap: 2 }}>
            {withWarnings.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                    Sin advertencias.
                </Typography>
            ) : (
                withWarnings.map((stage) => (
                    <Box key={stage.id}>
                        <Typography variant="subtitle2" component="h3">
                            {stage.title}
                        </Typography>
                        <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                            {stage.warnings?.map((warning, i) => (
                                <li key={`${warning.code}-${i}`}>
                                    <Typography variant="body2">
                                        {warning.message}{" "}
                                        <Typography
                                            component="span"
                                            variant="caption"
                                            color="text.secondary"
                                        >
                                            Código: {warning.code}
                                        </Typography>
                                    </Typography>
                                </li>
                            ))}
                        </Box>
                    </Box>
                ))
            )}
        </BaseCard>
    );
}

function StageResultCell({
    stage,
    semanticGrouping,
}: {
    stage: ExecutionStage;
    semanticGrouping: boolean;
}) {
    const sections = stageResults(stage);
    if (sections.length === 0) {
        return (
            <Typography variant="body2" color="text.secondary">
                {emptyStageText(stage, semanticGrouping)}
            </Typography>
        );
    }
    return sections.map((section) => (
        <Typography key={section.key} variant="body2">
            {sectionText(section)}
        </Typography>
    ));
}

function StagesSection({
    stages,
    semanticGrouping,
}: {
    stages: ExecutionStage[];
    semanticGrouping: boolean;
}) {
    return (
        <BaseCard title="Resultados por etapa" sx={CARD_SX}>
            <TableContainer>
                <Table aria-label="Resultados por etapa" sx={{ minWidth: 720 }}>
                    <TableHead>
                        <TableRow>
                            {["Etapa", "Estado", "Duración", "Resultados"].map(
                                (label) => (
                                    <TableCell
                                        key={label}
                                        sx={{ fontWeight: 600 }}
                                    >
                                        {label}
                                    </TableCell>
                                ),
                            )}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {stages.map((stage) => (
                            <TableRow key={stage.id}>
                                <TableCell
                                    component="th"
                                    scope="row"
                                    sx={{ width: "24%", fontWeight: 600 }}
                                >
                                    {stage.title}
                                </TableCell>
                                <TableCell>
                                    <StatusChip status={stage.status} />
                                </TableCell>
                                <TableCell sx={{ whiteSpace: "nowrap" }}>
                                    {stage.durationLabel ?? "—"}
                                </TableCell>
                                <TableCell>
                                    <StageResultCell
                                        stage={stage}
                                        semanticGrouping={semanticGrouping}
                                    />
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </BaseCard>
    );
}

function ModelSection({ stages }: { stages: ExecutionStage[] }) {
    const withModel = stages
        .map((stage) => ({ stage, groups: stageModel(stage) }))
        .filter(({ groups }) => groups.length > 0);
    return (
        <BaseCard title="Modelo" sx={CARD_SX} contentSx={{ gap: 2 }}>
            {withModel.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                    Ninguna etapa informó el modelo utilizado.
                </Typography>
            ) : (
                withModel.map(({ stage, groups }) => (
                    <Box key={stage.id}>
                        <Typography variant="subtitle2" component="h3">
                            {stage.title}
                        </Typography>
                        {groups.map((group, i) => (
                            <Typography
                                key={group.title ?? i}
                                variant="body2"
                                sx={{ overflowWrap: "anywhere" }}
                            >
                                {group.title && `${group.title} — `}
                                {group.fields.map(fieldText).join(" · ")}
                            </Typography>
                        ))}
                    </Box>
                ))
            )}
        </BaseCard>
    );
}

/** Resultados agregados de una ejecución terminada (solo lectura): es lo que hoy publica la API. */
export function TraceabilityResults({ generation }: { generation: Generation }) {
    const { stages, summary, semanticGrouping } = generation;
    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <SummarySection summary={summary} />
            <WarningsSection stages={stages} />
            <StagesSection stages={stages} semanticGrouping={semanticGrouping} />
            <ModelSection stages={stages} />
        </Box>
    );
}
