import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import FilterAltOffOutlinedIcon from "@mui/icons-material/FilterAltOffOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { BaseCard } from "@/shared/components/BaseCard";
import { STATUS_FILTER_OPTIONS } from "@/shared/components/statusConfig";
import { GenerationListCard } from "../components/GenerationListCard";
import { useGenerationList } from "../hooks/useGenerationList";
import {
    DEFAULT_LIST_FILTERS,
    hasActiveListFilters,
    LIST_PAGE_SIZES,
    paginateGenerations,
    queryGenerations,
} from "../utils/generationListQuery";
import type { GenerationListFilters, GenerationStatusFilter } from "../utils/generationListQuery";

export interface GenerationsPageProps {
    /** Abre el pipeline de una generación (la app decide la ruta). */
    onOpenExecution: (executionId: string) => void;
}

/** «Historial de generaciones»: todas las generaciones, con buscador y filtro, como acceso a su pipeline. */
export function GenerationsPage({ onOpenExecution }: GenerationsPageProps) {
    const { generations, isLoading, isFetching, error, reload } = useGenerationList();
    const [filters, setFilters] = useState<GenerationListFilters>(DEFAULT_LIST_FILTERS);
    const [requestedPage, setRequestedPage] = useState(0);
    const [pageSize, setPageSize] = useState<number>(LIST_PAGE_SIZES[0]);

    const results = useMemo(() => queryGenerations(generations, filters), [generations, filters]);
    const { page, rows } = paginateGenerations(results, requestedPage, pageSize);
    const hasActiveFilters = hasActiveListFilters(filters);

    const changeFilters = (next: GenerationListFilters) => {
        setFilters(next);
        setRequestedPage(0);
    };
    const clearFilters = () => changeFilters(DEFAULT_LIST_FILTERS);

    return (
        <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}>
            <Box component="header" sx={{ mb: 3 }}>
                <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                    Historial de generaciones
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Busca una generación por su documento y abre su pipeline.
                </Typography>
            </Box>

            <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <BaseCard sx={{ height: "auto" }}>
                    <Box
                        role="search"
                        aria-label="Filtros de generaciones"
                        sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}
                    >
                        <TextField
                            size="small"
                            label="Buscar por documento"
                            value={filters.query}
                            onChange={(e) => changeFilters({ ...filters, query: e.target.value })}
                            sx={{ flex: "2 1 260px", minWidth: 0 }}
                            slotProps={{
                                input: {
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchRoundedIcon fontSize="small" aria-hidden />
                                        </InputAdornment>
                                    ),
                                },
                            }}
                        />
                        <TextField
                            select
                            size="small"
                            label="Estado"
                            value={filters.status}
                            onChange={(e) =>
                                changeFilters({ ...filters, status: e.target.value as GenerationStatusFilter })
                            }
                            sx={{ flex: "1 1 170px", minWidth: 0 }}
                        >
                            {STATUS_FILTER_OPTIONS.map(({ value, label }) => (
                                <MenuItem key={value} value={value}>
                                    {label}
                                </MenuItem>
                            ))}
                        </TextField>
                        {hasActiveFilters && (
                            <Button startIcon={<FilterAltOffOutlinedIcon />} onClick={clearFilters}>
                                Limpiar filtros
                            </Button>
                        )}
                    </Box>
                </BaseCard>

                <GenerationListCard
                    rows={rows}
                    totalCount={results.length}
                    page={page}
                    pageSize={pageSize}
                    onPageChange={setRequestedPage}
                    onPageSizeChange={(size) => {
                        setPageSize(size);
                        setRequestedPage(0);
                    }}
                    hasActiveFilters={hasActiveFilters}
                    onClearFilters={clearFilters}
                    onOpen={onOpenExecution}
                    isLoading={isLoading}
                    isFetching={isFetching}
                    errorMessage={error}
                    onReload={reload}
                />
            </Box>
        </Container>
    );
}
