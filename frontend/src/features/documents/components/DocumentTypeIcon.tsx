import type { ReactNode } from "react";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import type { DocumentFileType } from "../types";

// Mapa cerrado: si el backend añade un tipo, TypeScript exige cubrirlo aquí.
const ICON_BY_TYPE: Record<DocumentFileType, ReactNode> = {
    pdf: <PictureAsPdfOutlinedIcon fontSize="small" sx={{ color: "error.main" }} aria-hidden />,
    docx: <DescriptionOutlinedIcon fontSize="small" sx={{ color: "primary.main" }} aria-hidden />,
    txt: <ArticleOutlinedIcon fontSize="small" sx={{ color: "text.secondary" }} aria-hidden />,
};

/** Icono por tipo de archivo (sin miniaturas ni vista previa). Decorativo: el tipo va en su columna. */
export function DocumentTypeIcon({ fileType }: { fileType: DocumentFileType }) {
    return <>{ICON_BY_TYPE[fileType]}</>;
}
