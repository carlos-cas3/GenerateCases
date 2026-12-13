import { useId } from "react";
import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { DIALOG_BACKDROP_SX, DIALOG_PAPER_SX } from "@/shared/components/dialogStyles";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import type { ExecutionStage, LlmRun } from "../types";
import { formatStageCounts } from "../utils/stageRuntimeInfo";

export interface StageDetailDialogProps {
    open: boolean;
    /** Etapa mostrada (llega viva desde el polling). Se conserva al cerrar para no vaciar la animación. */
    stage: ExecutionStage | undefined;
    /** Posición de la etapa en el pipeline (1, 2, …). */
    position?: number;
    onClose: () => void;
}

const numberFormat = new Intl.NumberFormat("es-PE");

/** Primitivos tal cual; objetos y listas como JSON formateado (nunca «[object Object]»). */
const isPrimitive = (value: unknown) =>
    value === null || ["string", "number", "boolean"].includes(typeof value);

function JsonBlock({ value }: { value: unknown }) {
    return (
        <Box
            component="pre"
            sx={{
                m: 0,
                mt: 0.5,
                p: 1,
                borderRadius: 1,
                bgcolor: "background.default",
                border: "1px solid",
                borderColor: "divider",
                fontFamily: "monospace",
                fontSize: "0.8125rem",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
            }}
        >
            {JSON.stringify(value, null, 2)}
        </Box>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <Box component="section" sx={{ "& + &": { mt: 3 } }}>
            <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
                {title}
            </Typography>
            {children}
        </Box>
    );
}

const optionalNumber = (value: number | undefined, suffix = "") =>
    value === undefined ? "—" : `${numberFormat.format(value)}${suffix}`;

function LlmRunsTable({ runs }: { runs: LlmRun[] }) {
    const showUnit = runs.some((run) => run.unitId);
    return (
        <TableContainer sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1.5 }}>
            <Table size="small" aria-label="Llamadas al modelo">
                <TableHead>
                    <TableRow>
                        {showUnit && <TableCell>Unidad</TableCell>}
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
                        <TableRow key={`${run.unitId ?? "run"}-${i}`}>
                            {showUnit && (
                                <TableCell sx={{ fontFamily: "monospace" }}>
                                    {run.unitId ?? "—"}
                                </TableCell>
                            )}
                            <TableCell>{run.provider}</TableCell>
                            <TableCell sx={{ wordBreak: "break-all" }}>{run.model}</TableCell>
                            <TableCell>{run.promptVersion}</TableCell>
                            <TableCell align="right">{optionalNumber(run.inputTokens)}</TableCell>
                            <TableCell align="right">{optionalNumber(run.outputTokens)}</TableCell>
                            <TableCell align="right">{run.attempts}</TableCell>
                            <TableCell align="right">{optionalNumber(run.latencyMs, " ms")}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

function RuntimeInfoList({ info }: { info: Record<string, unknown> }) {
    return (
        <Box
            component="dl"
            sx={{
                m: 0,
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 14rem) minmax(0, 1fr)" },
                columnGap: 2,
                rowGap: 0.75,
                fontSize: "0.875rem",
            }}
        >
            {Object.entries(info).map(([key, value]) => (
                <Box key={key} sx={{ display: "contents" }}>
                    <Box component="dt" sx={{ fontFamily: "monospace", color: "text.secondary" }}>
                        {key}
                    </Box>
                    <Box component="dd" sx={{ m: 0, minWidth: 0 }}>
                        {isPrimitive(value) ? String(value) : <JsonBlock value={value} />}
                    </Box>
                </Box>
            ))}
        </Box>
    );
}

/** Detalle completo de una etapa: conteos, advertencias, error, llamadas al modelo y `runtime_info`. */
export function StageDetailDialog({ open, stage, position, onClose }: StageDetailDialogProps) {
    const titleId = useId();
    const counts = stage ? formatStageCounts(stage.id, stage.runtimeInfo) : [];
    const warnings = stage?.warnings ?? [];
    const runtimeEntries = stage?.runtimeInfo ? Object.keys(stage.runtimeInfo).length : 0;

    return (
        <Dialog
            open={open && !!stage}
            onClose={onClose}
            fullWidth
            maxWidth="md"
            scroll="paper"
            aria-labelledby={titleId}
            slotProps={{
                backdrop: { sx: DIALOG_BACKDROP_SX },
                paper: { sx: DIALOG_PAPER_SX },
            }}
        >
            {stage && (
                <>
                    <DialogTitle
                        id={titleId}
                        sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}
                    >
                        <Box component="span" sx={{ flex: "1 1 auto", minWidth: 0 }}>
                            {position !== undefined && `${position}. `}
                            {stage.title}
                        </Box>
                        <StatusChip status={stage.status} />
                    </DialogTitle>
                    <DialogContent dividers>
                        {stage.summary && (
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                {stage.summary}
                            </Typography>
                        )}
                        <Typography variant="body2" sx={{ mb: 3 }}>
                            <Box component="span" sx={{ fontFamily: "monospace" }}>
                                {stage.id}
                            </Box>
                            {stage.durationLabel && ` · Duración ${stage.durationLabel}`}
                            {stage.startedAt && ` · Inicio ${formatDateTime(stage.startedAt)}`}
                            {stage.completedAt && ` · Fin ${formatDateTime(stage.completedAt)}`}
                        </Typography>

                        {stage.errorMessage && (
                            <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>
                                {stage.errorMessage}
                            </Alert>
                        )}

                        {counts.length > 0 && (
                            <Section title="Conteos">
                                {counts.map((line) => (
                                    <Typography key={line} variant="body2">
                                        {line}
                                    </Typography>
                                ))}
                            </Section>
                        )}

                        {warnings.length > 0 && (
                            <Section title={`Advertencias (${warnings.length})`}>
                                <Box component="ul" sx={{ m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1.5 }}>
                                    {warnings.map((warning) => (
                                        <Box component="li" key={warning.code} sx={{ listStyle: "none", display: "flex", gap: 1 }}>
                                            <WarningAmberRoundedIcon
                                                aria-hidden
                                                sx={{ fontSize: 18, color: "warning.main", mt: "2px" }}
                                            />
                                            <Box sx={{ minWidth: 0, flex: 1 }}>
                                                <Typography variant="body2">{warning.message}</Typography>
                                                <Typography
                                                    variant="caption"
                                                    color="text.secondary"
                                                    sx={{ fontFamily: "monospace" }}
                                                >
                                                    {warning.code}
                                                </Typography>
                                                {warning.details && <JsonBlock value={warning.details} />}
                                            </Box>
                                        </Box>
                                    ))}
                                </Box>
                            </Section>
                        )}

                        {stage.llmRuns && stage.llmRuns.length > 0 && (
                            <Section title={`Llamadas al modelo (${stage.llmRuns.length})`}>
                                <LlmRunsTable runs={stage.llmRuns} />
                            </Section>
                        )}

                        <Section title="Datos de ejecución (runtime_info)">
                            {runtimeEntries > 0 && stage.runtimeInfo ? (
                                <RuntimeInfoList info={stage.runtimeInfo} />
                            ) : (
                                <Typography variant="body2" color="text.secondary">
                                    {stage.status === "pending" || stage.status === "in_progress"
                                        ? "La etapa aún no publicó sus datos de ejecución."
                                        : "Esta etapa no informa datos de ejecución."}
                                </Typography>
                            )}
                        </Section>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={onClose}>Cerrar</Button>
                    </DialogActions>
                </>
            )}
        </Dialog>
    );
}
