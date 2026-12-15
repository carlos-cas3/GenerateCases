import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import ViewTimelineRoundedIcon from "@mui/icons-material/ViewTimelineRounded";
import type { NavItem } from "@/components/layout";
import { ROUTES } from "./paths";

/** Opciones del topbar. Agrega o quita elementos aquí. */
export const NAV_ITEMS: NavItem[] = [
    {
        key: "generation",
        label: "Nueva generación",
        href: ROUTES.generation,
        icon: <AutoAwesomeOutlinedIcon fontSize="small" />,
    },
    {
        key: "generation-list",
        label: "Historial de generaciones",
        href: ROUTES.generationList,
        icon: <ViewTimelineRoundedIcon fontSize="small" />,
    },
    {
        key: "results",
        label: "Resultados",
        href: ROUTES.results,
        icon: <HistoryRoundedIcon fontSize="small" />,
    },
    {
        key: "documents",
        label: "Documentos",
        href: ROUTES.documents,
        icon: <FolderOpenOutlinedIcon fontSize="small" />,
    },
];
