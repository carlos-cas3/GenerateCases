import { useId } from "react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import type { SxProps, Theme } from "@mui/material/styles";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { StatusIcon } from "@/shared/components/StatusIcon";
import { STAGE_STATUS_CONFIG } from "@/shared/components/statusConfig";
import { placeholderKeys } from "@/shared/utils/listKeys";
import type { ExecutionStage } from "../types";
import { formatStageCounts } from "../utils/stageRuntimeInfo";

export interface StageRailProps {
    stages: ExecutionStage[];
    /** Muestra la forma del carril sin datos (primera carga). */
    isLoading?: boolean;
    onSelectStage: (stageId: string) => void;
    sx?: SxProps<Theme>;
}

/**
 * Columnas de la primera carga: coincide con las etapas visibles; P7 se oculta en `stageVisibility.ts`.
 * Con datos, el conteo sale de las etapas recibidas.
 */
const SKELETON_COLUMNS = 6;

const railColumns = (count: number) => ({
    xs: "minmax(0, 1fr)",
    md: `repeat(${Math.min(count, 4)}, minmax(0, 1fr))`,
    lg: `repeat(${Math.max(count, 1)}, minmax(0, 1fr))`,
});

const RAIL_GAP = { xs: 1.5, md: 3 } as const;

/** Texto solo para lectores de pantalla. */
const visuallyHidden = {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
} as const;

function StageTile({
    stage,
    position,
    isLast,
    onSelect,
}: {
    stage: ExecutionStage;
    position: number;
    isLast: boolean;
    onSelect: () => void;
}) {
    const statusId = useId();
    const counts = formatStageCounts(stage.id, stage.runtimeInfo);
    const warningsCount = stage.warnings?.length ?? 0;
    const isActive = stage.status === "in_progress";
    const isFailed = stage.status === "failed";
    const isSkipped = stage.status === "skipped";

    return (
        <Box
            component="li"
            aria-current={isActive ? "step" : undefined}
            sx={{ listStyle: "none", position: "relative", minWidth: 0, display: "flex" }}
        >
            <ButtonBase
                onClick={onSelect}
                aria-label={`Ver detalle de la etapa ${position}: ${stage.title}`}
                aria-describedby={statusId}
                sx={(theme) => ({
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "stretch",
                    gap: 1,
                    p: 2,
                    textAlign: "left",
                    borderRadius: "14px",
                    border: "1px solid",
                    borderColor: isActive
                        ? "primary.main"
                        : isFailed
                          ? "error.main"
                          : "divider",
                    boxShadow: isActive
                        ? `0 0 0 1px ${theme.palette.primary.main}`
                        : isFailed
                          ? `0 0 0 1px ${theme.palette.error.main}`
                          : "0 1px 2px rgba(15, 23, 42, 0.04)",
                    bgcolor: isActive
                        ? alpha(theme.palette.primary.main, 0.04)
                        : isFailed
                          ? alpha(theme.palette.error.main, 0.03)
                          : "background.paper",
                    opacity: isSkipped ? 0.65 : 1,
                    transition: "border-color .2s, box-shadow .2s",
                    "&:hover": { borderColor: isFailed ? "error.main" : "primary.main" },
                    "&:focus-visible": {
                        outline: "2px solid",
                        outlineColor: "primary.main",
                        outlineOffset: 2,
                    },
                })}
            >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <StatusIcon status={stage.status} />
                    <Typography
                        variant="caption"
                        sx={{ fontWeight: 700, color: "text.secondary", letterSpacing: 0.5 }}
                    >
                        {stage.id.toUpperCase()}
                        {stage.durationLabel ? ` (${stage.durationLabel})` : ""}
                    </Typography>
                    {/* El icono es decorativo para lectores de pantalla: el estado se anuncia con este texto. */}
                    <Box component="span" id={statusId} sx={visuallyHidden}>
                        {STAGE_STATUS_CONFIG[stage.status].label}
                    </Box>
                    {warningsCount > 0 && (
                        <Tooltip title={`${warningsCount} advertencia(s)`}>
                            <Box
                                component="span"
                                sx={{
                                    ml: "auto",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 0.25,
                                    color: "warning.dark",
                                    fontSize: "0.75rem",
                                    fontWeight: 700,
                                }}
                            >
                                <WarningAmberRoundedIcon aria-hidden sx={{ fontSize: 16 }} />
                                {warningsCount}
                            </Box>
                        </Tooltip>
                    )}
                </Box>

                <Typography
                    variant="subtitle2"
                    title={stage.title}
                    sx={{
                        lineHeight: 1.35,
                        minHeight: { lg: "2.7em" },
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                    }}
                >
                    {stage.title}
                </Typography>

                <Box sx={{ flex: 1, minHeight: { lg: "4.5em" } }}>
                    {counts.length > 0 ? (
                        counts.map((line) => (
                            <Typography
                                key={line}
                                variant="caption"
                                component="p"
                                color="text.secondary"
                                sx={{ m: 0, lineHeight: 1.5 }}
                            >
                                {line}
                            </Typography>
                        ))
                    ) : stage.summary ? (
                        <Typography
                            variant="caption"
                            component="p"
                            color="text.secondary"
                            sx={{
                                m: 0,
                                lineHeight: 1.5,
                                display: "-webkit-box",
                                WebkitLineClamp: 3,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                            }}
                        >
                            {stage.summary}
                        </Typography>
                    ) : null}
                </Box>

                {isFailed && stage.errorMessage && (
                    <Typography
                        variant="caption"
                        title={stage.errorMessage}
                        sx={{
                            color: "error.main",
                            fontWeight: 600,
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                        }}
                    >
                        {stage.errorMessage}
                    </Typography>
                )}

                <Typography variant="caption" sx={{ color: "primary.main", fontWeight: 600 }}>
                    Ver detalle
                </Typography>
            </ButtonBase>

            {!isLast && (
                // Conector entre columnas: solo cuando el carril es una fila (lg+).
                <ChevronRightRoundedIcon
                    aria-hidden
                    sx={{
                        display: { xs: "none", lg: "block" },
                        position: "absolute",
                        top: "50%",
                        right: -22,
                        transform: "translateY(-50%)",
                        fontSize: 20,
                        color: "text.disabled",
                    }}
                />
            )}
        </Box>
    );
}

/**
 * Carril horizontal del pipeline: una fila a `lg+`, 4 columnas a `md`, columna única en `xs/sm`.
 * El detalle de cada etapa NO se expande aquí (el carril nunca crece en alto): se pide con `onSelectStage`.
 */
export function StageRail({ stages, isLoading = false, onSelectStage, sx }: StageRailProps) {
    const columns = isLoading ? SKELETON_COLUMNS : stages.length;

    return (
        <Box
            component="ol"
            aria-label="Etapas del pipeline"
            aria-busy={isLoading || undefined}
            sx={[
                {
                    m: 0,
                    p: 0,
                    display: "grid",
                    gap: RAIL_GAP,
                    gridTemplateColumns: railColumns(columns),
                },
                ...(Array.isArray(sx) ? sx : [sx]),
            ]}
        >
            {isLoading
                ? placeholderKeys(SKELETON_COLUMNS, "stage-column").map((key) => (
                      <Box component="li" key={key} sx={{ listStyle: "none" }}>
                          <Skeleton variant="rounded" sx={{ height: { xs: 96, lg: 220 }, borderRadius: "14px" }} />
                      </Box>
                  ))
                : stages.map((stage, i) => (
                      <StageTile
                          key={stage.id}
                          stage={stage}
                          position={i + 1}
                          isLast={i === stages.length - 1}
                          onSelect={() => onSelectStage(stage.id)}
                      />
                  ))}
        </Box>
    );
}
