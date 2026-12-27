import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import type { SxProps, Theme } from "@mui/material/styles";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FilterAltOffOutlinedIcon from "@mui/icons-material/FilterAltOffOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { BaseCard } from "@/shared/components/BaseCard";
import { FILE_TYPE_FILTER_OPTIONS } from "../constants";
import type { DocumentFilters, DocumentTypeFilter } from "../types";

export interface DocumentFiltersCardProps {
    filters: DocumentFilters;
    onFiltersChange: (filters: DocumentFilters) => void;
    onClear: () => void;
    hasActiveFilters: boolean;
    sx?: SxProps<Theme>;
}

/** Búsqueda por nombre + filtro «Tipo», en su propia card encima de la tabla (sin contador). */
export function DocumentFiltersCard({
    filters,
    onFiltersChange,
    onClear,
    hasActiveFilters,
    sx,
}: DocumentFiltersCardProps) {
    return (
        <BaseCard sx={[{ height: "auto" }, ...(Array.isArray(sx) ? sx : [sx])]}>
            <Box
                role="search"
                aria-label="Filtros de documentos"
                sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}
            >
                <TextField
                    size="small"
                    label="Buscar por nombre del documento"
                    placeholder="Ej.: historias_usuario"
                    value={filters.query}
                    onChange={(e) => onFiltersChange({ ...filters, query: e.target.value })}
                    sx={{ flex: "2 1 260px", minWidth: 0 }}
                    slotProps={{
                        htmlInput: { "data-shortcut-search": "" },
                        input: {
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchRoundedIcon fontSize="small" aria-hidden />
                                </InputAdornment>
                            ),
                            endAdornment: filters.query ? (
                                <InputAdornment position="end">
                                    <IconButton
                                        size="small"
                                        edge="end"
                                        aria-label="Limpiar búsqueda"
                                        onClick={() => onFiltersChange({ ...filters, query: "" })}
                                    >
                                        <CloseRoundedIcon fontSize="small" />
                                    </IconButton>
                                </InputAdornment>
                            ) : undefined,
                        },
                    }}
                />

                <TextField
                    select
                    size="small"
                    label="Tipo"
                    value={filters.type}
                    onChange={(e) => onFiltersChange({ ...filters, type: e.target.value as DocumentTypeFilter })}
                    sx={{ flex: "1 1 150px", minWidth: 0 }}
                >
                    {FILE_TYPE_FILTER_OPTIONS.map(({ value, label }) => (
                        <MenuItem key={value} value={value}>
                            {label}
                        </MenuItem>
                    ))}
                </TextField>

                <Button
                    variant="text"
                    startIcon={<FilterAltOffOutlinedIcon />}
                    onClick={onClear}
                    disabled={!hasActiveFilters}
                    sx={{ flexShrink: 0 }}
                >
                    Limpiar filtros
                </Button>
            </Box>
        </BaseCard>
    );
}
