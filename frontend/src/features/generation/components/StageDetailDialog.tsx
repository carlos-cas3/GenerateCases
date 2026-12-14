import { useId, useState } from "react";
import type { ReactNode } from "react";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import LinearProgress from "@mui/material/LinearProgress";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import type { Theme } from "@mui/material/styles";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import type { ExecutionStage, LlmRun } from "../types";
import {
    emptyStageText,
    formatNumber,
    formatPrimitive,
    isRecord,
    llmTotals,
    stageBlocks,
    stageConfig,
    stageModel,
    stageResults,
    toFields,
} from "../utils/stageDetail";
import type { DetailField, ResultSection, StageBlockId } from "../utils/stageDetail";

export interface StageDetailDialogProps {
    open: boolean;
    /** Etapa mostrada (llega viva desde el polling). Se conserva al cerrar para no vaciar la animación. */
    stage: ExecutionStage | undefined;
    /** Posición de la etapa en el pipeline (1, 2, …). */
    position: number;
    /** Cantidad de etapas visibles. */
    total: number;
    /** La generación se lanzó con agrupación semántica (explica por qué se omitieron P3 y P4). */
    semanticGrouping: boolean;
    /** Bloque abierto al inicio; si la etapa no lo tiene, «Resumen». */
    initialTab?: StageBlockId;
    onClose: () => void;
}

const TABLE_FRAME_SX = { border: "1px solid", borderColor: "divider", borderRadius: 1.5 } as const;
const MONO_SX = { fontFamily: "monospace" } as const;

/* ------------------------------------------------------------------ piezas */

function Section({ title, children }: { title?: string; children: ReactNode }) {
    return (
        <Box component="section" sx={{ "& + &": { mt: 3 } }}>
            {title && (
                <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
                    {title}
                </Typography>
            )}
            {children}
        </Box>
    );
}

function EmptyText({ children }: { children: ReactNode }) {
    return (
        <Typography variant="body2" color="text.secondary">
            {children}
        </Typography>
    );
}

function ChipList({ items }: { items: unknown[] }) {
    return (
        <Box component="ul" sx={{ m: 0, p: 0, display: "flex", flexWrap: "wrap", gap: 0.75 }}>
            {items.map((item, i) => (
                <Box component="li" key={i} sx={{ listStyle: "none", minWidth: 0 }}>
                    <Chip
                        size="small"
                        variant="outlined"
                        label={formatPrimitive(item)}
                        // Los textos largos (p. ej. descripciones de RF) pasan de línea en vez de cortarse.
                        sx={{
                            height: "auto",
                            minHeight: 24,
                            maxWidth: "100%",
                            "& .MuiChip-label": {
                                whiteSpace: "normal",
                                overflowWrap: "anywhere",
                                py: 0.25,
                            },
                        }}
                    />
                </Box>
            ))}
        </Box>
    );
}

function RecordsTable({ records }: { records: Record<string, unknown>[] }) {
    // Las filas pueden no traer las mismas claves: columnas = unión de todas.
    const columns = toFields(Object.assign({}, ...records) as Record<string, unknown>);
    return (
        <TableContainer sx={TABLE_FRAME_SX}>
            <Table size="small">
                <TableHead>
                    <TableRow>
                        {columns.map(({ key, label }) => (
                            <TableCell key={key} sx={label ? undefined : MONO_SX}>
                                {label ?? key}
                            </TableCell>
                        ))}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {records.map((record, i) => (
                        <TableRow key={i}>
                            {columns.map(({ key }) => (
                                <TableCell key={key}>
                                    <DetailValue value={record[key]} />
                                </TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

/** Cualquier valor del contrato en forma legible: texto, chips, tabla o lista (nunca JSON crudo). */
function DetailValue({ value }: { value: unknown }) {
    if (Array.isArray(value)) {
        if (value.length === 0) return "—";
        if (value.every(isRecord)) return <RecordsTable records={value} />;
        if (value.some((item) => typeof item === "object" && item !== null)) {
            return (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                    {value.map((item, i) => (
                        <Box key={i}>
                            <DetailValue value={item} />
                        </Box>
                    ))}
                </Box>
            );
        }
        return <ChipList items={value} />;
    }
    if (isRecord(value)) {
        const fields = toFields(value);
        return fields.length > 0 ? <FieldList fields={fields} /> : "—";
    }
    return formatPrimitive(value);
}

/** Objetos y tablas necesitan todo el ancho: junto a su etiqueta, cada nivel los estrecharía más. */
const isNested = (value: unknown) =>
    isRecord(value) || (Array.isArray(value) && value.some((item) => typeof item === "object"));

/**
 * Lista «etiqueta — valor»; una clave sin etiqueta se muestra cruda en monospace.
 * Los valores anidados van debajo de su etiqueta, con sangría.
 */
function FieldList({ fields }: { fields: DetailField[] }) {
    return (
        <Box
            component="dl"
            sx={{
                m: 0,
                display: "grid",
                gridTemplateColumns: {
                    xs: "minmax(0, 1fr)",
                    sm: "minmax(0, 12rem) minmax(0, 1fr)",
                },
                columnGap: 2,
                rowGap: 0.75,
                fontSize: "0.875rem",
            }}
        >
            {fields.map(({ key, label, value }) => {
                const nested = isNested(value);
                return (
                    <Box key={key} sx={{ display: "contents" }}>
                        <Box
                            component="dt"
                            sx={{
                                color: "text.secondary",
                                overflowWrap: "anywhere",
                                ...(nested && { gridColumn: "1 / -1" }),
                                ...(!label && MONO_SX),
                            }}
                        >
                            {label ?? key}
                        </Box>
                        <Box
                            component="dd"
                            sx={{
                                m: 0,
                                minWidth: 0,
                                overflowWrap: "anywhere",
                                ...(nested && { gridColumn: "1 / -1", pl: 2 }),
                            }}
                        >
                            <DetailValue value={value} />
                        </Box>
                    </Box>
                );
            })}
        </Box>
    );
}

/** Filas «etiqueta — valor» en dos columnas. */
function MetricGrid({ items }: { items: { key: string; label: ReactNode; value: ReactNode }[] }) {
    return (
        <Box
            component="dl"
            sx={{
                m: 0,
                display: "grid",
                gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
                columnGap: 4,
            }}
        >
            {items.map(({ key, label, value }) => (
                <Box
                    key={key}
                    sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "baseline",
                        gap: 2,
                        py: 0.75,
                        borderBottom: "1px solid",
                        borderColor: "divider",
                    }}
                >
                    <Typography component="dt" variant="body2" color="text.secondary">
                        {label}
                    </Typography>
                    <Typography
                        component="dd"
                        variant="body2"
                        sx={{
                            m: 0,
                            fontWeight: 600,
                            textAlign: "right",
                            fontVariantNumeric: "tabular-nums",
                        }}
                    >
                        {value}
                    </Typography>
                </Box>
            ))}
        </Box>
    );
}

/* ------------------------------------------------------------------ bloques */

function SummaryBlock({
    stage,
    position,
    total,
}: {
    stage: ExecutionStage;
    position: number;
    total: number;
}) {
    const date = (value?: string) => (value ? formatDateTime(value) : "—");
    return (
        <>
            {stage.summary && (
                <Typography variant="body2" sx={{ mb: 2 }}>
                    {stage.summary}
                </Typography>
            )}
            <MetricGrid
                items={[
                    { key: "status", label: "Estado", value: <StatusChip status={stage.status} /> },
                    { key: "position", label: "Posición", value: `Etapa ${position} de ${total}` },
                    { key: "start", label: "Inicio", value: date(stage.startedAt) },
                    { key: "end", label: "Fin", value: date(stage.completedAt) },
                    { key: "duration", label: "Duración", value: stage.durationLabel ?? "—" },
                ]}
            />
        </>
    );
}

function ResultSectionView({ section }: { section: ResultSection }) {
    switch (section.kind) {
        case "metrics":
            return (
                <Section>
                    <MetricGrid
                        items={section.items.map(({ key, label, value }) => ({
                            key,
                            label,
                            value: <DetailValue value={value} />,
                        }))}
                    />
                </Section>
            );
        case "distribution":
            return (
                <Section title={section.title}>
                    {section.rows.length > 0 ? (
                        <MetricGrid
                            items={section.rows.map(({ key, label, count, percent }) => ({
                                key,
                                label,
                                value:
                                    formatNumber(count) +
                                    (percent === undefined ? "" : ` (${percent}%)`),
                            }))}
                        />
                    ) : (
                        <EmptyText>Ninguno.</EmptyText>
                    )}
                </Section>
            );
        case "bars":
            return (
                <Section title={section.title}>
                    {section.rows.length > 0 ? (
                        <TableContainer sx={TABLE_FRAME_SX}>
                            <Table size="small" aria-label={section.title}>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>{section.nameHeader}</TableCell>
                                        <TableCell align="right">{section.countHeader}</TableCell>
                                        <TableCell aria-hidden sx={{ width: "50%" }} />
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {section.rows.map(({ key, count, ratio }) => (
                                        <TableRow key={key}>
                                            <TableCell>{key}</TableCell>
                                            <TableCell align="right">{formatNumber(count)}</TableCell>
                                            {/* Decorativa: el dato ya está en la columna anterior. */}
                                            <TableCell aria-hidden>
                                                <LinearProgress
                                                    variant="determinate"
                                                    value={ratio}
                                                    sx={{ height: 6, borderRadius: 3, bgcolor: "divider" }}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    ) : (
                        <EmptyText>{section.emptyText}</EmptyText>
                    )}
                </Section>
            );
        case "chips":
            return (
                <Section title={section.title}>
                    {section.items.length > 0 ? (
                        <ChipList items={section.items} />
                    ) : (
                        <EmptyText>{section.emptyText}</EmptyText>
                    )}
                </Section>
            );
    }
}

function ResultsBlock({ stage, emptyText }: { stage: ExecutionStage; emptyText: string }) {
    const sections = stageResults(stage);
    if (sections.length === 0) return <EmptyText>{emptyText}</EmptyText>;
    return sections.map((section) => <ResultSectionView key={section.key} section={section} />);
}

function WarningsBlock({ stage }: { stage: ExecutionStage }) {
    const warnings = stage.warnings ?? [];
    if (warnings.length === 0) return <EmptyText>Sin advertencias.</EmptyText>;
    return (
        <Box component="ul" sx={{ m: 0, p: 0, display: "flex", flexDirection: "column", gap: 2.5 }}>
            {warnings.map((warning, i) => (
                // El código se repite (p. ej. una `UNIT_EXCEEDS_TOKEN_LIMIT` por unidad): no sirve de clave.
                <Box component="li" key={i} sx={{ listStyle: "none", display: "flex", gap: 1 }}>
                    <WarningAmberRoundedIcon
                        aria-hidden
                        sx={{ fontSize: 18, color: "warning.main", mt: "2px" }}
                    />
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography variant="body2">{warning.message}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={MONO_SX}>
                            {warning.code}
                        </Typography>
                        {warning.details && (
                            <Box sx={{ mt: 1 }}>
                                <FieldList fields={toFields(warning.details)} />
                            </Box>
                        )}
                    </Box>
                </Box>
            ))}
        </Box>
    );
}

function ErrorBlock({ stage }: { stage: ExecutionStage }) {
    return (
        <>
            <Typography
                variant="body2"
                sx={{ color: "error.main", fontWeight: 600, overflowWrap: "anywhere" }}
            >
                {stage.errorMessage ?? "La etapa falló sin informar el motivo."}
            </Typography>
            {stage.errorCode && (
                <Typography variant="body2" color="text.secondary" sx={{ ...MONO_SX, mt: 1 }}>
                    Código: {stage.errorCode}
                </Typography>
            )}
        </>
    );
}

function LlmRunsTable({ runs }: { runs: LlmRun[] }) {
    return (
        <TableContainer sx={{ ...TABLE_FRAME_SX, maxHeight: 260 }}>
            <Table size="small" stickyHeader aria-label="Llamadas al modelo" sx={{ minWidth: 760 }}>
                <TableHead>
                    <TableRow>
                        <TableCell>Unidad</TableCell>
                        <TableCell>Proveedor</TableCell>
                        <TableCell>Modelo</TableCell>
                        <TableCell>Prompt</TableCell>
                        <TableCell align="right">Tokens entrada</TableCell>
                        <TableCell align="right">Tokens salida</TableCell>
                        <TableCell align="right">Intentos</TableCell>
                        <TableCell align="right">Latencia</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {runs.map((run, i) => (
                        <TableRow key={i}>
                            <TableCell sx={MONO_SX}>{run.unitId ?? "—"}</TableCell>
                            <TableCell>{run.provider}</TableCell>
                            <TableCell>{run.model}</TableCell>
                            <TableCell>{run.promptVersion}</TableCell>
                            <TableCell align="right">{formatNumber(run.inputTokens)}</TableCell>
                            <TableCell align="right">{formatNumber(run.outputTokens)}</TableCell>
                            <TableCell align="right">{formatNumber(run.attempts)}</TableCell>
                            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                                {formatNumber(run.latencyMs, " ms")}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

function ModelBlock({ stage, emptyText }: { stage: ExecutionStage; emptyText: string }) {
    const groups = stageModel(stage);
    const runs = stage.llmRuns ?? [];
    if (groups.length === 0 && runs.length === 0) return <EmptyText>{emptyText}</EmptyText>;

    const totals = llmTotals(runs);
    return (
        <>
            {groups.map((group, i) => (
                <Section key={i} title={group.title}>
                    <FieldList fields={group.fields} />
                </Section>
            ))}
            {runs.length > 0 && (
                <Section title="Llamadas al modelo">
                    <MetricGrid
                        items={[
                            { key: "calls", label: "Llamadas", value: formatNumber(totals.calls) },
                            { key: "attempts", label: "Intentos", value: formatNumber(totals.attempts) },
                            {
                                key: "input",
                                label: "Tokens de entrada",
                                value: formatNumber(totals.inputTokens),
                            },
                            {
                                key: "output",
                                label: "Tokens de salida",
                                value: formatNumber(totals.outputTokens),
                            },
                            {
                                key: "latency",
                                label: "Latencia media",
                                value: formatNumber(totals.averageLatencyMs, " ms"),
                            },
                        ]}
                    />
                    <Box sx={{ mt: 2 }}>
                        <LlmRunsTable runs={runs} />
                    </Box>
                </Section>
            )}
        </>
    );
}

function ConfigBlock({ stage, emptyText }: { stage: ExecutionStage; emptyText: string }) {
    if (!stage.runtimeInfo) return <EmptyText>{emptyText}</EmptyText>;
    const { known, unknown } = stageConfig(stage);
    return (
        <>
            <Section>
                {known.length > 0 ? (
                    <FieldList fields={known} />
                ) : (
                    <EmptyText>Esta etapa no publica parámetros de configuración.</EmptyText>
                )}
            </Section>
            {unknown.length > 0 && (
                <Section title="Otros datos">
                    <FieldList fields={unknown} />
                </Section>
            )}
            <Accordion
                variant="outlined"
                disableGutters
                slotProps={{ transition: { unmountOnExit: true } }}
                sx={{ mt: 3, borderRadius: 1.5, "&::before": { display: "none" } }}
            >
                <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
                    <Typography variant="body2">Ver JSON de runtime_info</Typography>
                </AccordionSummary>
                <AccordionDetails>
                    <Box
                        component="pre"
                        sx={{
                            ...MONO_SX,
                            m: 0,
                            fontSize: "0.8125rem",
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                        }}
                    >
                        {JSON.stringify(stage.runtimeInfo, null, 2)}
                    </Box>
                </AccordionDetails>
            </Accordion>
        </>
    );
}

/* ------------------------------------------------------------------ diálogo */

interface StageDetailContentProps extends Omit<StageDetailDialogProps, "open" | "stage"> {
    stage: ExecutionStage;
    titleId: string;
}

/** Se monta en cada apertura: así el bloque seleccionado siempre arranca en `initialTab`. */
function StageDetailContent({
    stage,
    position,
    total,
    semanticGrouping,
    initialTab = "resumen",
    onClose,
    titleId,
}: StageDetailContentProps) {
    const baseId = useId();
    const [selected, setSelected] = useState<StageBlockId>(initialTab);
    const isWide = useMediaQuery((theme: Theme) => theme.breakpoints.up("sm"), { noSsr: true });

    const blocks = stageBlocks(stage);
    // El polling puede quitar el bloque abierto (p. ej. «Error» si la etapa deja de estar fallida).
    const active = blocks.some((block) => block.id === selected) ? selected : "resumen";
    const emptyText = emptyStageText(stage, semanticGrouping);

    const tabId = (id: StageBlockId) => `${baseId}-tab-${id}`;
    const panelId = `${baseId}-panel`;

    const renderBlock = () => {
        switch (active) {
            case "resumen":
                return <SummaryBlock stage={stage} position={position} total={total} />;
            case "resultados":
                return <ResultsBlock stage={stage} emptyText={emptyText} />;
            case "advertencias":
                return <WarningsBlock stage={stage} />;
            case "error":
                return <ErrorBlock stage={stage} />;
            case "modelo":
                return <ModelBlock stage={stage} emptyText={emptyText} />;
            case "configuracion":
                return <ConfigBlock stage={stage} emptyText={emptyText} />;
        }
    };

    return (
        <>
            <DialogTitle id={`${titleId}-header`} component="div" sx={{ flexShrink: 0 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                    <Typography id={titleId} variant="h6" component="h2" sx={{ flex: 1, minWidth: 0 }}>
                        {position}. {stage.title}
                    </Typography>
                    <StatusChip status={stage.status} sx={{ flexShrink: 0 }} />
                </Box>
                {stage.summary && (
                    <Typography variant="body2" color="text.secondary" noWrap title={stage.summary}>
                        {stage.summary}
                    </Typography>
                )}
            </DialogTitle>
            <DialogContent
                dividers
                sx={{
                    p: 0,
                    display: "flex",
                    flexDirection: { xs: "column", sm: "row" },
                    flex: 1,
                    minHeight: 0,
                    overflow: "hidden",
                }}
            >
                <Tabs
                    value={active}
                    onChange={(_, next: StageBlockId) => setSelected(next)}
                    orientation={isWide ? "vertical" : "horizontal"}
                    variant="scrollable"
                    allowScrollButtonsMobile
                    aria-label="Bloques del detalle de la etapa"
                    sx={{
                        flexShrink: 0,
                        width: { sm: 200 },
                        borderStyle: "solid",
                        borderColor: "divider",
                        borderWidth: { xs: "0 0 1px", sm: "0 1px 0 0" },
                    }}
                >
                    {blocks.map((block) => (
                        <Tab
                            key={block.id}
                            value={block.id}
                            label={block.label}
                            id={tabId(block.id)}
                            aria-controls={panelId}
                            sx={{ alignItems: { sm: "flex-start" }, textAlign: "left" }}
                        />
                    ))}
                </Tabs>
                <Box
                    // Otro bloque = panel nuevo: el scroll vuelve arriba.
                    key={active}
                    role="tabpanel"
                    id={panelId}
                    aria-labelledby={tabId(active)}
                    tabIndex={0}
                    sx={{
                        flex: 1,
                        minWidth: 0,
                        minHeight: 0,
                        overflowY: "auto",
                        p: { xs: 2, sm: 2.5 },
                    }}
                >
                    {renderBlock()}
                </Box>
            </DialogContent>
            <DialogActions sx={{ flexShrink: 0 }}>
                <Button onClick={onClose}>Cerrar</Button>
            </DialogActions>
        </>
    );
}

/** Detalle de una etapa por bloques, en un marco de tamaño fijo igual para todas. */
export function StageDetailDialog({ open, stage, ...content }: StageDetailDialogProps) {
    const titleId = useId();

    return (
        <Dialog
            open={open && !!stage}
            onClose={content.onClose}
            fullWidth
            maxWidth="md"
            scroll="paper"
            aria-labelledby={titleId}
            slotProps={{
                backdrop: { sx: DIALOG_BACKDROP_SX },
                paper: {
                    sx: {
                        ...DIALOG_PAPER_SX,
                        height: { xs: "88dvh", sm: 560 },
                        display: "flex",
                        flexDirection: "column",
                    },
                },
            }}
        >
            {stage && (
                <StageDetailContent
                    key={`${stage.id}-${content.initialTab ?? ""}`}
                    stage={stage}
                    titleId={titleId}
                    {...content}
                />
            )}
        </Dialog>
    );
}
