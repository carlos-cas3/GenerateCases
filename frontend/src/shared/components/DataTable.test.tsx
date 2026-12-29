import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DataTable } from './DataTable'
import type { DataTableColumn, DataTablePagination, DataTableProps } from './DataTable'

interface Fruit {
    id: string
    name: string
    units: number
}

type FruitKey = 'name' | 'units'

const PERA: Fruit = { id: 'f-1', name: 'Pera', units: 3 }
const UVA: Fruit = { id: 'f-2', name: 'Uva', units: 12 }
const ROWS = [PERA, UVA]

const COLUMNS: DataTableColumn<Fruit, FruitKey>[] = [
    { key: 'name', header: 'Nombre', cell: (row) => row.name, sortKey: 'name', cellSx: { maxWidth: 360 } },
    {
        key: 'units',
        header: 'Uds.',
        cell: (row) => <strong>{row.units}</strong>,
        align: 'right',
        sortKey: 'units',
        headerTooltip: 'Unidades',
        headerSx: { letterSpacing: '3px' },
    },
    { key: 'fixed', header: 'Fija', cell: () => 'x', headerSx: [{ whiteSpace: 'nowrap' }] },
]

const setup = (props: Partial<DataTableProps<Fruit, FruitKey>> = {}) => {
    const view = render(<DataTable ariaLabel="Frutas" rows={ROWS} columns={COLUMNS} {...props} />)
    return { ...view, user: userEvent.setup(), table: screen.getByRole('table', { name: 'Frutas' }) }
}

const selectionOf = (selected: Fruit[] = []) => ({
    selected,
    onToggle: vi.fn(),
    getLabel: vi.fn((row: Fruit) => `Seleccionar ${row.name}`),
})

const paginationOf = (extra: Omit<Partial<DataTablePagination>, 'onPageChange' | 'onPageSizeChange'> = {}) => ({
    count: 30,
    page: 1,
    pageSize: 5,
    rowsPerPageOptions: [5, 10] as const,
    onPageChange: vi.fn(),
    onPageSizeChange: vi.fn(),
    ...extra,
})

const headers = () => screen.getAllByRole('columnheader')
const bodyRows = (table: HTMLElement) => within(table.querySelector('tbody') as HTMLElement).queryAllByRole('row')

describe('DataTable · cabecera y celdas', () => {
    it('pinta las columnas en orden, sin checkbox ni acciones si no se configuran', () => {
        const { table } = setup()
        expect(headers().map((cell) => cell.textContent)).toEqual(['Nombre', 'Uds.', 'Fija'])
        expect(bodyRows(table).map((row) => row.textContent)).toEqual(['Pera3x', 'Uva12x'])
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
        expect(bodyRows(table)[0]).not.toHaveClass('Mui-selected')
    })

    it('aplica align a cabecera y celda, y headerSx/cellSx sobre los estilos base', () => {
        const { table } = setup()
        const [name, units, fixed] = headers()
        const cells = within(bodyRows(table)[0]).getAllByRole('cell')
        expect(units).toHaveClass('MuiTableCell-alignRight')
        expect(units).toHaveStyle({ fontWeight: '600', letterSpacing: '3px' })
        expect(cells[1]).toHaveClass('MuiTableCell-alignRight')
        expect(name).not.toHaveClass('MuiTableCell-alignRight')
        expect(cells[0]).not.toHaveClass('MuiTableCell-alignRight')
        expect(cells[0]).toHaveStyle({ maxWidth: '360px' })
        expect(fixed).toHaveStyle({ fontWeight: '600', whiteSpace: 'nowrap' })
    })

    it('entrega la fila intacta a cell', () => {
        const cell = vi.fn((row: Fruit) => row.name)
        setup({ columns: [{ key: 'name', header: 'Nombre', cell }] })
        expect(cell.mock.calls.some(([row]) => row === PERA)).toBe(true)
        expect(cell.mock.calls.some(([row]) => row === UVA)).toBe(true)
    })

    it('usa row.id como key: al reordenar conserva los nodos de cada fila', () => {
        const { table, rerender } = setup()
        const [pera, uva] = bodyRows(table)
        rerender(<DataTable ariaLabel="Frutas" rows={[UVA, PERA]} columns={COLUMNS} />)
        expect(bodyRows(table)).toEqual([uva, pera])
        expect(bodyRows(table)[0]).toBe(uva)
    })

    it('refleja aria-busy, minWidth, sx y containerSx', () => {
        const { table } = setup({
            ariaBusy: true,
            minWidth: 760,
            sx: { letterSpacing: '2px' },
            containerSx: { opacity: 0.6 },
        })
        expect(table).toHaveAttribute('aria-busy', 'true')
        expect(table).toHaveStyle({ minWidth: '760px', letterSpacing: '2px' })
        expect(table.parentElement).toHaveStyle({ overflowX: 'auto', opacity: '0.6' })
    })

    it('sin ariaBusy no añade el atributo', () => {
        expect(setup().table).not.toHaveAttribute('aria-busy')
    })
})

describe('DataTable · selección', () => {
    it('sin headerCheckbox pinta el texto oculto; cada fila su checkbox con nombre y estado', async () => {
        const selection = selectionOf([UVA])
        const { user, table } = setup({ selection })
        expect(headers()[0]).toHaveTextContent('Seleccionar para descargar o eliminar')
        expect(within(headers()[0]).queryByRole('checkbox')).not.toBeInTheDocument()

        const pera = screen.getByRole('checkbox', { name: 'Seleccionar Pera' })
        expect(pera).not.toBeChecked()
        expect(screen.getByRole('checkbox', { name: 'Seleccionar Uva' })).toBeChecked()
        expect(bodyRows(table)[0]).not.toHaveClass('Mui-selected')
        expect(bodyRows(table)[1]).toHaveClass('Mui-selected')

        await user.click(pera)
        expect(selection.onToggle).toHaveBeenCalledTimes(1)
        expect(selection.onToggle.mock.calls[0][0]).toBe(PERA)
        expect(selection.getLabel.mock.calls[0][0]).toBe(PERA)
    })

    it('con headerCheckbox refleja checked y llama a onChange', async () => {
        const onChange = vi.fn()
        const { user } = setup({
            selection: { ...selectionOf(ROWS), headerCheckbox: { checked: true, onChange, ariaLabel: 'Todas' } },
        })
        const all = screen.getByRole('checkbox', { name: 'Todas' })
        expect(all).toBeChecked()
        expect(all).toBeEnabled()
        expect(all).toHaveAttribute('data-indeterminate', 'false')
        expect(screen.queryByText('Seleccionar para descargar o eliminar')).not.toBeInTheDocument()
        await user.click(all)
        expect(onChange).toHaveBeenCalledTimes(1)
    })

    it('con headerCheckbox refleja indeterminate y disabled', () => {
        setup({
            selection: {
                ...selectionOf([PERA]),
                headerCheckbox: {
                    checked: false,
                    indeterminate: true,
                    disabled: true,
                    onChange: vi.fn(),
                    ariaLabel: 'Todas',
                },
            },
        })
        const all = screen.getByRole('checkbox', { name: 'Todas' })
        expect(all).not.toBeChecked()
        expect(all).toBeDisabled()
        expect(all).toHaveAttribute('data-indeterminate', 'true')
    })
})

describe('DataTable · acciones', () => {
    it('con ariaLabel agrupa las acciones de cada fila bajo ese nombre', () => {
        const render = vi.fn((row: Fruit) => <button type="button">Ver {row.name}</button>)
        setup({ actions: { render, ariaLabel: (row) => `Acciones de ${row.name}` } })
        const last = headers().at(-1)
        expect(last).toHaveTextContent('Acciones')
        expect(last).toHaveClass('MuiTableCell-alignRight')
        const group = screen.getByRole('group', { name: 'Acciones de Uva' })
        expect(within(group).getByRole('button', { name: 'Ver Uva' })).toBeInTheDocument()
        expect(group.parentElement).toHaveStyle({ whiteSpace: 'nowrap' })
        expect(render.mock.calls[0][0]).toBe(PERA)
    })

    it('sin ariaLabel las pinta directamente en la celda, sin grupo', () => {
        setup({ actions: { render: (row) => <button type="button">Ver {row.name}</button> } })
        expect(screen.queryByRole('group')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Ver Pera' }).parentElement?.tagName).toBe('TD')
    })
})

describe('DataTable · Alt+↓ y Alt+↑ entre filas', () => {
    const KIWI: Fruit = { id: 'f-3', name: 'Kiwi', units: 7 }
    const THREE = [PERA, UVA, KIWI]
    const down = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown', altKey: true })
    const up = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowUp', altKey: true })
    /** «Ver» deshabilitado en `noView`; «Borrar» deshabilitado en `noDelete`. */
    const actionsOf = (noView: Fruit[] = [], noDelete: Fruit[] = []) => ({
        render: (row: Fruit) => (
            <>
                <button type="button" disabled={noView.includes(row)}>Ver {row.name}</button>
                <button type="button" disabled={noDelete.includes(row)}>Borrar {row.name}</button>
            </>
        ),
    })
    const focused = () => document.activeElement?.textContent || document.activeElement?.getAttribute('aria-label')

    it('Alt+↓ entra por la primera fila, baja de una en una y se queda en la última', () => {
        setup({ rows: THREE, selection: selectionOf(), actions: actionsOf() })
        const visited = [1, 2, 3, 4].map(() => {
            down()
            return focused()
        })
        expect(visited).toEqual(['Ver Pera', 'Ver Uva', 'Ver Kiwi', 'Ver Kiwi'])
    })

    it('Alt+↑ entra por la última fila, sube de una en una y se queda en la primera', () => {
        setup({ rows: THREE, selection: selectionOf(), actions: actionsOf() })
        const visited = [1, 2, 3, 4].map(() => {
            up()
            return focused()
        })
        expect(visited).toEqual(['Ver Kiwi', 'Ver Uva', 'Ver Pera', 'Ver Pera'])
    })

    it('parte de la fila que tiene el foco, sea cual sea su control', () => {
        setup({ rows: THREE, selection: selectionOf(), actions: actionsOf() })
        screen.getByRole('checkbox', { name: 'Seleccionar Uva' }).focus()
        down()
        expect(focused()).toBe('Ver Kiwi')
        screen.getByRole('button', { name: 'Borrar Uva' }).focus()
        up()
        expect(focused()).toBe('Ver Pera')
    })

    it('va al primer botón habilitado y, si no hay ninguno, al checkbox', () => {
        setup({ rows: THREE, selection: selectionOf(), actions: actionsOf([PERA, UVA], [UVA]) })
        down()
        expect(focused()).toBe('Borrar Pera')
        down()
        expect(screen.getByRole('checkbox', { name: 'Seleccionar Uva' })).toHaveFocus()
    })

    it('salta las filas sin controles y no se mueve si no queda ninguna', () => {
        setup({ rows: THREE, actions: actionsOf([UVA, KIWI], [UVA]) })
        down()
        down()
        expect(focused()).toBe('Borrar Kiwi')
        up()
        expect(focused()).toBe('Ver Pera')
        up()
        expect(focused()).toBe('Ver Pera')
    })

    it.each([
        ['cargando', { isLoading: true }],
        ['vacía', { rows: [], empty: <button type="button">Limpiar filtros</button> }],
        ['sin controles', {}],
    ])('%s no mueve el foco', (_name, props) => {
        setup(props)
        down()
        up()
        expect(document.body).toHaveFocus()
    })
})

describe('DataTable · orden', () => {
    it('refleja la columna activa y su dirección, y pide ordenar por la clave pulsada', async () => {
        const onChange = vi.fn()
        const { user } = setup({ sort: { state: { key: 'name', direction: 'desc' }, onChange } })
        const [name, units, fixed] = headers()
        expect(name).toHaveAttribute('aria-sort', 'descending')
        expect(within(name).getByRole('button')).toHaveClass('Mui-active')
        expect(units).not.toHaveAttribute('aria-sort')
        expect(within(units).getByRole('button')).not.toHaveClass('Mui-active')
        expect(within(units).getByRole('button')).toHaveClass('MuiTableSortLabel-directionAsc')
        expect(units).toHaveStyle({ whiteSpace: 'nowrap', letterSpacing: '3px' })
        expect(within(fixed).queryByRole('button')).not.toBeInTheDocument()

        await user.click(within(units).getByRole('button'))
        expect(onChange).toHaveBeenCalledExactlyOnceWith('units')
    })

    it('muestra headerTooltip en la cabecera ordenable', async () => {
        const { user } = setup({ sort: { state: { key: 'name', direction: 'asc' }, onChange: vi.fn() } })
        expect(headers()[0]).toHaveAttribute('aria-sort', 'ascending')
        await user.hover(within(headers()[1]).getByRole('button'))
        expect(await screen.findByRole('tooltip')).toHaveTextContent('Unidades')
    })

    it('sin sort ninguna cabecera es ordenable y headerTooltip se conserva', async () => {
        const { user } = setup()
        expect(screen.queryByRole('button')).not.toBeInTheDocument()
        await user.hover(screen.getByText('Uds.'))
        expect(await screen.findByRole('tooltip')).toHaveTextContent('Unidades')
    })
})

describe('DataTable · estados', () => {
    it('cargando pinta skeletonRows filas de esqueleto, sin filas de datos ni vacío', () => {
        const { table } = setup({
            isLoading: true,
            skeletonRows: 2,
            empty: 'Nada',
            selection: selectionOf(),
            actions: { render: () => 'acción' },
        })
        const rows = bodyRows(table)
        expect(rows).toHaveLength(2)
        rows.forEach((row) => expect(row).toHaveAttribute('aria-busy', 'true'))
        const bars = [...rows[0].querySelectorAll<HTMLElement>('.MuiSkeleton-root')]
        expect(bars.map((bar) => bar.style.width)).toEqual(['24px', '80%', '80%', '80%', '80%'])
        expect(screen.queryByText('Pera')).not.toBeInTheDocument()
        expect(screen.queryByText('Nada')).not.toBeInTheDocument()
    })

    it('cargando sin skeletonRows pinta 5', () => {
        expect(bodyRows(setup({ isLoading: true, rows: [] }).table)).toHaveLength(5)
    })

    it('vacía pinta empty en una celda que abarca checkbox, columnas y acciones', () => {
        setup({ rows: [], empty: <p>Nada</p>, selection: selectionOf(), actions: { render: () => null } })
        const cell = screen.getByText('Nada').closest('td')
        expect(cell).toHaveAttribute('colspan', '5')
        expect(cell).toHaveStyle({ borderWidth: '0px' })
    })

    it('vacía sin selección ni acciones, colSpan cuenta solo las columnas', () => {
        setup({ rows: [], empty: 'Nada' })
        expect(screen.getByText('Nada')).toHaveAttribute('colspan', '3')
    })

    it('vacía sin empty no pinta ninguna fila; con filas, empty no se muestra', () => {
        const { table, rerender } = setup({ rows: [] })
        expect(bodyRows(table)).toHaveLength(0)
        rerender(<DataTable ariaLabel="Frutas" rows={ROWS} columns={COLUMNS} empty="Nada" />)
        expect(bodyRows(table)).toHaveLength(2)
        expect(screen.queryByText('Nada')).not.toBeInTheDocument()
    })
})

describe('DataTable · paginación', () => {
    it('sin pagination no se pinta', () => {
        setup()
        expect(screen.queryByText('Filas por página')).not.toBeInTheDocument()
    })

    it('muestra rango y opciones, y avisa de los cambios de página y tamaño', async () => {
        const pagination = paginationOf()
        const { user } = setup({ pagination })
        expect(screen.getByText('6–10 de 30')).toBeInTheDocument()
        expect(screen.getByText('Filas por página')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /first|last/i })).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: /next page/i }))
        expect(pagination.onPageChange).toHaveBeenCalledExactlyOnceWith(2)

        await user.click(screen.getByRole('combobox'))
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['5', '10'])
        await user.click(screen.getByRole('option', { name: '10' }))
        expect(pagination.onPageSizeChange).toHaveBeenCalledExactlyOnceWith(10)
    })

    it('admite primera/última página, etiquetas propias y sx', async () => {
        const pagination = paginationOf({
            showFirstButton: true,
            showLastButton: true,
            getItemAriaLabel: (type) => `Ir a ${type}`,
            sx: { letterSpacing: '4px' },
        })
        const { user, container } = setup({ pagination })
        expect(container.querySelector('.MuiTablePagination-root')).toHaveStyle({ letterSpacing: '4px' })
        expect(screen.getByRole('button', { name: 'Ir a previous' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Ir a next' })).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Ir a first' }))
        await user.click(screen.getByRole('button', { name: 'Ir a last' }))
        expect(pagination.onPageChange.mock.calls).toEqual([[0], [5]])
    })
})
