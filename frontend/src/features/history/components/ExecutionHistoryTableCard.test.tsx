import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { ExecutionRecord } from '../types'
import { ExecutionHistoryTableCard } from './ExecutionHistoryTableCard'
import type { ExecutionHistoryTableCardProps } from './ExecutionHistoryTableCard'

const record = (overrides: Partial<ExecutionRecord> & { id: string }): ExecutionRecord => ({
    documentName: `${overrides.id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
    ...overrides,
})

const makeProps = (
    overrides: Partial<ExecutionHistoryTableCardProps> = {},
): ExecutionHistoryTableCardProps => ({
    rows: [],
    targetRows: overrides.rows ?? [],
    totalCount: 0,
    loadedCount: 0,
    serverTotal: 0,
    hasActiveFilters: false,
    onClearFilters: vi.fn(),
    sort: { key: 'completedAt', direction: 'desc' },
    onSortChange: vi.fn(),
    page: 0,
    pageSize: 5,
    onPageChange: vi.fn(),
    onPageSizeChange: vi.fn(),
    selected: [],
    onToggleSelect: vi.fn(),
    onToggleAll: vi.fn(),
    onClearSelection: vi.fn(),
    onView: vi.fn(),
    onDeleteRequest: vi.fn(),
    onDownloadRequest: vi.fn(),
    ...overrides,
})

const r1 = record({ id: 'a', documentName: 'uno.pdf' })
const r2 = record({
    id: 'b',
    documentName: 'dos.pdf',
    uploadedAt: '2026-01-02T00:00:00Z',
    completedAt: '2026-02-01T10:00:00Z',
    status: 'failed',
    huCount: 3,
    rfCount: 4,
    cpCount: 5,
    clustering: false,
})
const r3 = record({ id: 'c', documentName: 'tres.pdf' })

describe('ExecutionHistoryTableCard', () => {
    it('avisa del tope solo cuando el servidor tiene más de las cargadas', () => {
        const text =
            'Mostrando las 100 más recientes de 145 generaciones. La búsqueda, los filtros y el orden solo cubren las mostradas.'
        const { rerender } = render(
            <ExecutionHistoryTableCard {...makeProps({ loadedCount: 100, serverTotal: 145 })} />,
        )
        expect(screen.getByText(text).closest('.MuiAlert-root')).toHaveClass('MuiAlert-outlined', 'MuiAlert-colorInfo')

        for (const props of [
            { loadedCount: 100, serverTotal: 100 },
            { loadedCount: 0, serverTotal: 45 },
            { loadedCount: 100, serverTotal: 145, isLoading: true },
            { loadedCount: 100, serverTotal: 145, errorMessage: 'Fallo' },
        ]) {
            rerender(<ExecutionHistoryTableCard {...makeProps(props)} />)
            expect(screen.queryByText(/Mostrando las/)).not.toBeInTheDocument()
        }
    })

    it('mientras carga pinta filas de esqueleto con aria-busy', () => {
        const { container } = render(
            <ExecutionHistoryTableCard
                {...makeProps({ isLoading: true, rows: [r1], totalCount: 1 })}
            />,
        )

        expect(container.querySelectorAll('tbody tr[aria-busy="true"]')).toHaveLength(5)
        expect(
            screen.getByRole('checkbox', { name: 'Seleccionar todas las generaciones' }),
        ).toBeDisabled()
        expect(screen.getAllByRole('checkbox')).toHaveLength(1)
        expect(
            screen.queryByText('Aún no hay generaciones registradas.'),
        ).not.toBeInTheDocument()
    })

    it('muestra el error y reintenta solo cuando hay manejador', async () => {
        const user = userEvent.setup()
        const onRetry = vi.fn()
        const { unmount } = render(
            <ExecutionHistoryTableCard
                {...makeProps({ errorMessage: 'No se pudieron cargar.', onRetry })}
            />,
        )

        expect(screen.getByText('No se pudieron cargar.')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(onRetry).toHaveBeenCalledTimes(1)

        unmount()
        render(
            <ExecutionHistoryTableCard
                {...makeProps({ errorMessage: 'Error sin reintento' })}
            />,
        )
        expect(screen.getByText('Error sin reintento')).toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: 'Reintentar' }),
        ).not.toBeInTheDocument()
    })

    it('vacío sin filtros indica que aún no hay generaciones y no muestra paginación', () => {
        render(<ExecutionHistoryTableCard {...makeProps()} />)

        expect(screen.getByText('Aún no hay generaciones registradas.')).toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: 'Limpiar filtros' }),
        ).not.toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: 'Página siguiente' }),
        ).not.toBeInTheDocument()
    })

    it('vacío con filtros activos ofrece limpiarlos', async () => {
        const user = userEvent.setup()
        const onClearFilters = vi.fn()
        render(
            <ExecutionHistoryTableCard
                {...makeProps({ hasActiveFilters: true, onClearFilters })}
            />,
        )

        expect(
            screen.getByText('No se encontraron generaciones con los filtros aplicados.'),
        ).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
        expect(onClearFilters).toHaveBeenCalledTimes(1)
    })

    it('pinta filas con conteos, estados, agrupación, acciones y ordenamiento', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [r1, r2], totalCount: 7 })
        render(<ExecutionHistoryTableCard {...props} />)

        const table = screen.getByRole('table', { name: 'Generaciones' })
        expect(table).toBeInTheDocument()
        expect(screen.getAllByRole('columnheader')).toHaveLength(10)
        expect(within(table).getByText('Completada')).toBeInTheDocument()
        expect(within(table).getByText('Fallida')).toBeInTheDocument()
        expect(within(table).getByText('3')).toBeInTheDocument()
        expect(within(table).getByText('4')).toBeInTheDocument()
        expect(within(table).getByText('5')).toBeInTheDocument()
        expect(within(table).getAllByText('—')).toHaveLength(6)
        expect(
            within(table).getByText(formatDateTime('2026-02-01T10:00:00Z')),
        ).toBeInTheDocument()
        expect(within(table).getAllByText('Sí')).toHaveLength(1)
        expect(within(table).getAllByText('No')).toHaveLength(1)

        const sortable: [string, string][] = [
            ['Documento', 'documentName'],
            ['Fecha de término', 'completedAt'],
            ['Duración', 'duration'],
            ['HU', 'huCount'],
            ['RF', 'rfCount'],
            ['CP', 'cpCount'],
        ]
        for (const [label, key] of sortable) {
            await user.click(screen.getByText(label))
            expect(props.onSortChange).toHaveBeenLastCalledWith(key)
        }

        const view = screen.getByRole('button', {
            name: `Ver resultados de uno.pdf, ${formatDateTime(r1.uploadedAt)}`,
        })
        const download = screen.getByRole('button', {
            name: 'Descargar resultados de uno.pdf (con clustering)',
        })
        const remove = screen.getByRole('button', {
            name: 'Eliminar dos.pdf (sin clustering)',
        })
        expect(
            screen.getByRole('checkbox', {
                name: 'Seleccionar uno.pdf, con clustering',
            }),
        ).not.toBeChecked()
        expect(
            screen.getByRole('checkbox', {
                name: 'Seleccionar dos.pdf, sin clustering',
            }),
        ).not.toBeChecked()

        await user.click(view)
        expect(props.onView).toHaveBeenCalledWith(r1)
        await user.click(download)
        expect(props.onDownloadRequest).toHaveBeenCalledWith([r1])
        await user.click(remove)
        expect(props.onDeleteRequest).toHaveBeenCalledWith([r2])
    })

    it('«Duración» va entre fecha y estado, a la derecha, y muestra «—» sin marcas válidas', () => {
        const completedAt = '2026-01-01T02:00:05Z'
        const rows = [
            record({ id: 'ok', uploadedAt: '2026-01-01T00:00:00Z', startedAt: '2026-01-01T02:00:00Z', completedAt }),
            record({ id: 'larga', startedAt: '2026-01-01T01:58:00Z', completedAt }),
            record({ id: 'activa', status: 'in_progress', startedAt: '2026-01-01T02:00:00Z' }),
            record({ id: 'sin-inicio', completedAt }),
            record({ id: 'invalida', startedAt: 'x', completedAt }),
        ]
        render(<ExecutionHistoryTableCard {...makeProps({ rows, totalCount: 5 })} />)

        const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
        const index = headers.indexOf('Duración')
        expect(headers[index - 1]).toBe('Fecha de término')
        expect(headers[index + 1]).toBe('Estado')
        const cells = screen
            .getAllByRole('row')
            .slice(1)
            .map((row) => within(row).getAllByRole('cell')[index])
        expect(cells.map((cell) => cell.textContent)).toEqual(['5 s', '2 min 5 s', '—', '—', '—'])
        expect(cells[0]).toHaveClass('MuiTableCell-alignRight')
    })

    it('con una sola seleccionada muestra «Limpiar selección» y permite alternar', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [r1, r2], totalCount: 2, selected: [r1] })
        render(<ExecutionHistoryTableCard {...props} />)

        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(
            screen.getByRole('checkbox', {
                name: 'Seleccionar uno.pdf, con clustering',
            }),
        ).toBeChecked()
        expect(
            screen.getByRole('checkbox', {
                name: 'Seleccionar dos.pdf, sin clustering',
            }),
        ).not.toBeChecked()

        await user.click(
            screen.getByRole('checkbox', {
                name: 'Seleccionar dos.pdf, sin clustering',
            }),
        )
        expect(props.onToggleSelect).toHaveBeenCalledWith(r2)

        await user.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        expect(props.onClearSelection).toHaveBeenCalledTimes(1)
        expect(
            screen.getByRole('button', {
                name: `Ver resultados de uno.pdf, ${formatDateTime(r1.uploadedAt)}`,
            }),
        ).toBeEnabled()
    })

    it('con varias seleccionadas bloquea ver resultados y agrupa descargar y eliminar', async () => {
        const user = userEvent.setup()
        const props = makeProps({
            rows: [r1, r2, r3],
            totalCount: 3,
            selected: [r1, r2],
        })
        render(<ExecutionHistoryTableCard {...props} />)

        expect(screen.getByRole('button', { name: 'Descargar todo (2)' })).toBeInTheDocument()
        expect(
            screen.getByRole('checkbox', { name: 'Seleccionar tres.pdf, con clustering' }),
        ).not.toBeChecked()

        expect(
            screen.getByRole('button', {
                name: `Ver resultados de uno.pdf, ${formatDateTime(r1.uploadedAt)}`,
            }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: `Ver resultados de dos.pdf, ${formatDateTime(r2.completedAt ?? r2.uploadedAt)}`,
            }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: `Ver resultados de tres.pdf, ${formatDateTime(r3.uploadedAt)}`,
            }),
        ).toBeDisabled()

        const bulkGroup = screen.getByRole('group', {
            name: 'Acciones de uno.pdf (con clustering)',
        })
        const bulkDownload = within(bulkGroup).getByRole('button', {
            name: 'Descargar resultados de las 2 generaciones seleccionadas',
        })
        const bulkDelete = within(bulkGroup).getByRole('button', {
            name: 'Eliminar las 2 generaciones seleccionadas',
        })

        await user.click(bulkDownload)
        expect(props.onDownloadRequest).toHaveBeenCalledWith([r1, r2])
        await user.click(bulkDelete)
        expect(props.onDeleteRequest).toHaveBeenCalledWith([r1, r2])

        const singleDownload = screen.getByRole('button', {
            name: 'Descargar resultados de tres.pdf (con clustering)',
        })
        await user.click(singleDownload)
        expect(props.onDownloadRequest).toHaveBeenLastCalledWith([r3])
    })

    it('bloquea las descargas mientras hay una descarga en curso', () => {
        render(
            <ExecutionHistoryTableCard
                {...makeProps({ rows: [r1], totalCount: 1, isDownloadBusy: true })}
            />,
        )

        expect(
            screen.getByRole('button', { name: 'Descargar resultados de uno.pdf (con clustering)' }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', { name: 'Eliminar uno.pdf (con clustering)' }),
        ).toBeEnabled()
    })

    it('pagina, muestra el rango y cambia el tamaño de página', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [r1, r2], totalCount: 7, page: 0, pageSize: 5 })
        render(<ExecutionHistoryTableCard {...props} />)

        expect(screen.getByText('1–5 de 7')).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'Primera página' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'Página anterior' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'Página siguiente' }),
        ).toBeEnabled()
        expect(screen.getByRole('button', { name: 'Última página' })).toBeEnabled()

        await user.click(screen.getByRole('button', { name: 'Página siguiente' }))
        expect(props.onPageChange).toHaveBeenCalledWith(1)
        await user.click(screen.getByRole('button', { name: 'Última página' }))
        expect(props.onPageChange).toHaveBeenLastCalledWith(1)

        await user.click(screen.getByRole('combobox', { name: 'Filas por página' }))
        await user.click(await screen.findByRole('option', { name: '10' }))
        expect(props.onPageSizeChange).toHaveBeenCalledWith(10)
    })
})

describe('ExecutionHistoryTableCard: seleccionar, descargar y eliminar todo', () => {
    it('el checkbox de cabecera refleja y alterna todas las filas filtradas', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [r1, r2], targetRows: [r1, r2, r3], totalCount: 3 })
        const { rerender } = render(<ExecutionHistoryTableCard {...props} />)

        const header = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Seleccionar todas las generaciones' })
        expect(header.indeterminate).toBe(false)
        await user.click(header)
        expect(props.onToggleAll).toHaveBeenLastCalledWith(true)

        rerender(<ExecutionHistoryTableCard {...props} selected={[r1, r2]} />)
        expect(header).not.toBeChecked()
        expect(header.indeterminate).toBe(true)

        rerender(<ExecutionHistoryTableCard {...props} selected={[r1, r2, r3]} />)
        const all = screen.getByRole('checkbox', { name: 'Deseleccionar todas las generaciones' })
        expect(all).toBeChecked()
        await user.click(all)
        expect(props.onToggleAll).toHaveBeenLastCalledWith(false)
    })

    it('con 2+ seleccionadas los botones de lote actúan sobre lo seleccionado', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [r1, r2], targetRows: [r1, r2, r3], totalCount: 3, selected: [r1, r2, r3] })
        render(<ExecutionHistoryTableCard {...props} />)

        await user.click(screen.getByRole('button', { name: 'Descargar todo (3)' }))
        expect(props.onDownloadRequest).toHaveBeenCalledWith([r1, r2, r3])
        await user.click(screen.getByRole('button', { name: 'Eliminar todo (3)' }))
        expect(props.onDeleteRequest).toHaveBeenCalledWith([r1, r2, r3])
    })

    it('sin selección no muestra controles de lote', () => {
        render(<ExecutionHistoryTableCard {...makeProps({ rows: [r1], totalCount: 1 })} />)
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()
    })

    it('deshabilita los botones de lote con su motivo durante una operación', async () => {
        const user = userEvent.setup()
        render(
            <ExecutionHistoryTableCard
                {...makeProps({
                    rows: [r1, r2],
                    selected: [r1, r2],
                    totalCount: 2,
                    isDownloadBusy: true,
                    isDeleting: true,
                })}
            />,
        )

        const download = screen.getByRole('button', { name: 'Descargar todo (2)' })
        const remove = screen.getByRole('button', { name: 'Eliminar todo (2)' })
        expect(download).toBeDisabled()
        expect(remove).toBeDisabled()
        await user.hover(download.parentElement as HTMLElement)
        expect(await screen.findByText('Hay una descarga en curso')).toBeInTheDocument()
        await user.hover(remove.parentElement as HTMLElement)
        expect(await screen.findByText('Hay una eliminación en curso')).toBeInTheDocument()
    })
})
