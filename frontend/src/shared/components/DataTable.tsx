import { useRef } from "react";
import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import Tooltip from "@mui/material/Tooltip";
import type { SxProps, Theme } from "@mui/material/styles";
import { TABLE_NEXT_ROW_SHORTCUT, TABLE_PREV_ROW_SHORTCUT } from "@/app/shortcuts/shortcuts";
import { usePageShortcut } from "@/app/shortcuts/usePageShortcut";
import { placeholderKeys } from "@/shared/utils/listKeys";

export type DataTableSortDirection = "asc" | "desc";

export interface DataTableColumn<T, K extends string = string> {
    /** Id estable para las keys de React. */
    key: string;
    /** Contenido de la cabecera (texto o nodo). */
    header: ReactNode;
    /** Render de la celda para una fila. */
    cell: (row: T) => ReactNode;
    /** Alineación de cabecera y celda (por defecto izquierda). */
    align?: "left" | "right";
    headerSx?: SxProps<Theme>;
    cellSx?: SxProps<Theme>;
    /** Si la tabla recibe `sort` y esta columna tiene sortKey, la cabecera es ordenable. */
    sortKey?: K;
    /** Tooltip de la cabecera (p. ej. la descripción de una abreviatura). */
    headerTooltip?: string;
}

export interface DataTableSelection<T extends { id: string }> {
    selected: T[];
    onToggle: (row: T) => void;
    /** Texto del aria-label del checkbox de cada fila. */
    getLabel: (row: T) => string;
    /** Si existe, checkbox de cabecera; si no, texto oculto «Seleccionar para descargar o eliminar». */
    headerCheckbox?: {
        checked: boolean;
        indeterminate?: boolean;
        disabled?: boolean;
        onChange: () => void;
        ariaLabel: string;
    };
}

export interface DataTableActions<T> {
    render: (row: T) => ReactNode;
    /** Si existe, envuelve las acciones en un grupo (`role="group"`) con ese nombre accesible. */
    ariaLabel?: (row: T) => string;
}

export interface DataTablePagination {
    count: number;
    page: number;
    pageSize: number;
    rowsPerPageOptions: readonly number[];
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    showFirstButton?: boolean;
    showLastButton?: boolean;
    getItemAriaLabel?: (type: "first" | "previous" | "next" | "last") => string;
    sx?: SxProps<Theme>;
}

export interface DataTableSort<K extends string> {
    key: K;
    direction: DataTableSortDirection;
}

export interface DataTableProps<T extends { id: string }, K extends string = string> {
    /** Nombre accesible de la tabla. */
    ariaLabel: string;
    rows: T[];
    columns: DataTableColumn<T, K>[];
    /** Ancho mínimo de la tabla: por debajo, el contenedor se desplaza en horizontal. */
    minWidth?: number;
    isLoading?: boolean;
    /** Filas de esqueleto mientras carga. */
    skeletonRows?: number;
    /** Contenido de la fila vacía. Sin prop, no se pinta (la vista resuelve su vacío fuera). */
    empty?: ReactNode;
    selection?: DataTableSelection<T>;
    actions?: DataTableActions<T>;
    /** Habilita cabeceras ordenables en las columnas con sortKey. */
    sort?: { state: DataTableSort<K>; onChange: (key: K) => void };
    /** Sin prop, no se pinta la paginación (la vista decide cuándo pasarla). */
    pagination?: DataTablePagination;
    ariaBusy?: boolean;
    containerSx?: SxProps<Theme>;
    sx?: SxProps<Theme>;
}

const DEFAULT_SKELETON_ROWS = 5;

/** Texto solo para lectores de pantalla. */
const visuallyHidden = {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
} as const;

/** `sx` opcional como lista, para combinarlo detrás de los estilos propios. */
const sxList = (sx?: SxProps<Theme>) => (Array.isArray(sx) ? sx : [sx ?? {}]);

/** Lo que recibe el foco en una fila: su primer botón o enlace habilitado o, si no hay, su checkbox. */
const rowFocusTarget = (row: HTMLElement) =>
    row.querySelector<HTMLElement>("button:not([disabled]), a[href]") ??
    row.querySelector<HTMLElement>('input[type="checkbox"]:not([disabled])');

/**
 * Lleva el foco a la fila de datos siguiente (`1`) o anterior (`-1`). Con el foco fuera de las filas
 * entra por la primera o la última; salta las que no tienen nada enfocable y no da la vuelta.
 */
function moveRowFocus(table: HTMLTableElement | null, delta: 1 | -1) {
    const rows = Array.from(table?.querySelectorAll<HTMLElement>("tbody tr[data-row]") ?? []);
    const current = rows.findIndex((row) => row.contains(document.activeElement));
    const entry = delta > 0 ? 0 : rows.length - 1;
    for (let index = current === -1 ? entry : current + delta; rows[index]; index += delta) {
        const target = rowFocusTarget(rows[index]);
        if (target) {
            target.focus();
            return;
        }
    }
}

function HeaderCell<T, K extends string>({
    column,
    sort,
}: {
    column: DataTableColumn<T, K>;
    sort: DataTableProps<{ id: string }, K>["sort"];
}) {
    const { header, align, headerSx, headerTooltip, sortKey } = column;

    if (!sort || sortKey === undefined) {
        return (
            <TableCell align={align} sx={[{ fontWeight: 600 }, ...sxList(headerSx)]}>
                {headerTooltip ? (
                    <Tooltip title={headerTooltip}>
                        <span>{header}</span>
                    </Tooltip>
                ) : (
                    header
                )}
            </TableCell>
        );
    }

    const { state, onChange } = sort;
    const active = state.key === sortKey;
    const label = (
        <TableSortLabel
            active={active}
            direction={active ? state.direction : "asc"}
            onClick={() => onChange(sortKey)}
        >
            {header}
        </TableSortLabel>
    );
    return (
        <TableCell
            align={align ?? "left"}
            sortDirection={active ? state.direction : false}
            sx={[{ whiteSpace: "nowrap", fontWeight: 600 }, ...sxList(headerSx)]}
        >
            {headerTooltip ? <Tooltip title={headerTooltip}>{label}</Tooltip> : label}
        </TableCell>
    );
}

function SelectionHeaderCell<T extends { id: string }>({
    headerCheckbox,
}: Pick<DataTableSelection<T>, "headerCheckbox">) {
    return (
        <TableCell padding="checkbox">
            {headerCheckbox ? (
                <Checkbox
                    checked={headerCheckbox.checked}
                    indeterminate={headerCheckbox.indeterminate}
                    disabled={headerCheckbox.disabled}
                    onChange={headerCheckbox.onChange}
                    slotProps={{ input: { "aria-label": headerCheckbox.ariaLabel } }}
                />
            ) : (
                <Box component="span" sx={visuallyHidden}>
                    Seleccionar para descargar o eliminar
                </Box>
            )}
        </TableCell>
    );
}

function ActionsCell<T>({ row, actions }: { row: T; actions: DataTableActions<T> }) {
    const content = actions.render(row);
    return (
        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
            {actions.ariaLabel ? (
                <Box role="group" aria-label={actions.ariaLabel(row)} sx={{ display: "inline-flex", gap: 0.5 }}>
                    {content}
                </Box>
            ) : (
                content
            )}
        </TableCell>
    );
}

/**
 * Cascarón de las tablas de gestión: cabecera, selección, esqueleto, fila vacía, acciones por fila
 * y paginación. No conoce nada del dominio: cada vista configura columnas, acciones y estados.
 */
export function DataTable<T extends { id: string }, K extends string = string>({
    ariaLabel,
    rows,
    columns,
    minWidth,
    isLoading = false,
    skeletonRows = DEFAULT_SKELETON_ROWS,
    empty,
    selection,
    actions,
    sort,
    pagination,
    ariaBusy,
    containerSx,
    sx,
}: DataTableProps<T, K>): ReactNode {
    const tableRef = useRef<HTMLTableElement>(null);
    usePageShortcut(TABLE_NEXT_ROW_SHORTCUT, () => moveRowFocus(tableRef.current, 1));
    usePageShortcut(TABLE_PREV_ROW_SHORTCUT, () => moveRowFocus(tableRef.current, -1));

    const columnCount = columns.length + (selection ? 1 : 0) + (actions ? 1 : 0);

    return (
        <>
            <TableContainer sx={[{ overflowX: "auto" }, ...sxList(containerSx)]}>
                <Table
                    ref={tableRef}
                    size="medium"
                    aria-label={ariaLabel}
                    aria-busy={ariaBusy}
                    sx={[{ minWidth }, ...sxList(sx)]}
                >
                    <TableHead>
                        <TableRow>
                            {selection && <SelectionHeaderCell headerCheckbox={selection.headerCheckbox} />}
                            {columns.map((column) => (
                                <HeaderCell key={column.key} column={column} sort={sort} />
                            ))}
                            {actions && (
                                <TableCell align="right" sx={{ fontWeight: 600 }}>
                                    Acciones
                                </TableCell>
                            )}
                        </TableRow>
                    </TableHead>

                    <TableBody>
                        {isLoading &&
                            placeholderKeys(skeletonRows, "skeleton-row").map((rowKey) => (
                                <TableRow key={rowKey} aria-busy="true">
                                    {placeholderKeys(columnCount, "skeleton-col").map((colKey, index) => (
                                        <TableCell key={colKey}>
                                            <Skeleton width={index === 0 ? 24 : "80%"} />
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))}

                        {!isLoading && rows.length === 0 && empty && (
                            <TableRow>
                                <TableCell colSpan={columnCount} sx={{ border: 0 }}>
                                    {empty}
                                </TableCell>
                            </TableRow>
                        )}

                        {!isLoading &&
                            rows.map((row) => {
                                const isSelected = selection?.selected.some(({ id }) => id === row.id) ?? false;
                                return (
                                    <TableRow key={row.id} data-row="" hover selected={isSelected}>
                                        {selection && (
                                            <TableCell padding="checkbox">
                                                <Checkbox
                                                    checked={isSelected}
                                                    onChange={() => selection.onToggle(row)}
                                                    slotProps={{ input: { "aria-label": selection.getLabel(row) } }}
                                                />
                                            </TableCell>
                                        )}
                                        {columns.map((column) => (
                                            <TableCell key={column.key} align={column.align} sx={column.cellSx}>
                                                {column.cell(row)}
                                            </TableCell>
                                        ))}
                                        {actions && <ActionsCell row={row} actions={actions} />}
                                    </TableRow>
                                );
                            })}
                    </TableBody>
                </Table>
            </TableContainer>

            {pagination && (
                <TablePagination
                    component="div"
                    count={pagination.count}
                    page={pagination.page}
                    rowsPerPage={pagination.pageSize}
                    rowsPerPageOptions={[...pagination.rowsPerPageOptions]}
                    onPageChange={(_, next) => pagination.onPageChange(next)}
                    onRowsPerPageChange={(e) => pagination.onPageSizeChange(Number(e.target.value))}
                    labelRowsPerPage="Filas por página"
                    labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
                    getItemAriaLabel={pagination.getItemAriaLabel}
                    showFirstButton={pagination.showFirstButton}
                    showLastButton={pagination.showLastButton}
                    sx={pagination.sx}
                />
            )}
        </>
    );
}
