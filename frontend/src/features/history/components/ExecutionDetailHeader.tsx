import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { StatusChip } from "@/shared/components/StatusChip";
import { formatDateTime } from "@/shared/utils/formatDateTime";
import { TRACEABILITY_LABEL } from "../constants";
import type { ExecutionDetail } from "../types";

export interface ExecutionDetailHeaderProps {
    execution: ExecutionDetail;
}

function completionText({ cancelledAt, completedAt, status }: ExecutionDetail) {
    const cancelDate = status === "cancelled" && (cancelledAt ?? completedAt);
    if (cancelDate) return `Cancelada el ${formatDateTime(cancelDate)}`;
    if (completedAt) return `Terminada el ${formatDateTime(completedAt)}`;
    return status === "pending" || status === "in_progress"
        ? "En curso"
        : "Sin fecha de término";
}

/** Título de la página, documento, estado, fechas e identificador. Es común a todos los estados. */
export function ExecutionDetailHeader({
    execution,
}: ExecutionDetailHeaderProps) {
    return (
        <Box component="header" sx={{ mb: 3 }}>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                {TRACEABILITY_LABEL}
            </Typography>
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 1.5,
                    mt: 0.5,
                }}
            >
                <Typography
                    variant="h6"
                    component="h2"
                    sx={{ wordBreak: "break-all" }}
                >
                    {execution.documentName}
                </Typography>
                <StatusChip status={execution.status} />
                <Chip
                    size="small"
                    variant="outlined"
                    label={
                        execution.clustering
                            ? "Con agrupación semántica"
                            : "Sin agrupación semántica"
                    }
                    color={execution.clustering ? "primary" : "default"}
                />
            </Box>

            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Subida el {formatDateTime(execution.uploadedAt)} ·{" "}
                {completionText(execution)}
                {execution.durationLabel &&
                    ` · Duración total ${execution.durationLabel}`}
            </Typography>
            <Typography
                variant="caption"
                color="text.secondary"
                sx={{ wordBreak: "break-all" }}
            >
                ID {execution.id}
            </Typography>
        </Box>
    );
}
