import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { ExecutionStage, Generation, StageStatus } from '../types'
import type { GenerationListCardProps } from './GenerationListCard'
import { GenerationListCard } from './GenerationListCard'

const makeStage = (id: string, status: StageStatus): ExecutionStage => ({
    id,
    title: `Etapa ${id}`,
    status,
})

const makeGeneration = (id: string, overrides: Partial<Generation> = {}): Generation => ({
    id,
    documentId: `doc-${id}`,
    documentName: `${id}.pdf`,
    createdAt: '2026-01-15T10:30:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
    ...overrides,
})

const rowLabel = (generation: Generation) =>
    `${generation.documentName}, ${formatDateTime(generation.createdAt)}`

const renderCard = (overrides: Partial<GenerationListCardProps> = {}) => {
    const props: GenerationListCardProps = {
        rows: [],
        targetRows: overrides.rows ?? [],
        totalCount: 0,
        loadedCount: 0,
        serverTotal: 0,
        page: 0,
        pageSize: 5,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
        hasActiveFilters: false,
        onClearFilters: vi.fn(),
        selected: [],
        onToggleSelect: vi.fn(),
        onToggleAll: vi.fn(),
        onClearSelection: vi.fn(),
        onOpen: vi.fn(),
        onDownload: vi.fn(),
        onCancel: vi.fn(),
        onDelete: vi.fn(),
        onDeleteAll: vi.fn(),
        isDeleting: false,
        isLoading: false,
        isFetching: false,
        isRefreshing: false,
        errorMessage: undefined,
        onRefresh: vi.fn(),
        onRetry: vi.fn(),
        ...overrides,
    }
    return { ...render(<GenerationListCard {...props} />), props }
}

describe('GenerationListCard: estados de la lista', () => {
    it('muestra el esqueleto de carga sin paginación y con Actualizar deshabilitado', () => {
        const { container } = renderCard({
            rows: [makeGeneration('g1')],
            totalCount: 1,
            isLoading: true,
            isFetching: true,
        })

        expect(screen.getByRole('heading', { name: 'Generaciones' })).toBeInTheDocument()
        expect(screen.getByRole('table', { name: 'Generaciones' })).toHaveAttribute('aria-busy', 'true')
        expect(container.querySelectorAll('.MuiSkeleton-root')).toHaveLength(35)
        expect(screen.queryByText('Filas por página')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Actualizar' })).toBeDisabled()
        expect(screen.queryByText('g1.pdf')).not.toBeInTheDocument()
    })

    it('avisa del tope solo cuando el servidor tiene más de las cargadas', () => {
        const text =
            'Mostrando las 100 más recientes de 145 generaciones. La búsqueda y los filtros solo cubren las mostradas.'
        const { unmount } = renderCard({ loadedCount: 100, serverTotal: 145 })
        expect(screen.getByText(text).closest('.MuiAlert-root')).toHaveClass('MuiAlert-outlined', 'MuiAlert-colorInfo')
        unmount()

        for (const props of [
            { loadedCount: 100, serverTotal: 100 },
            { loadedCount: 0, serverTotal: 45 },
            { loadedCount: 100, serverTotal: 145, isLoading: true },
            { loadedCount: 100, serverTotal: 145, errorMessage: 'Fallo' },
        ]) {
            const view = renderCard(props)
            expect(screen.queryByText(/Mostrando las/)).not.toBeInTheDocument()
            view.unmount()
        }
    })

    it('muestra el error de carga y reintenta', async () => {
        const user = userEvent.setup()
        const { props } = renderCard({ errorMessage: 'No se pudo cargar la lista de generaciones.' })

        expect(
            screen.getByText('No se pudo cargar la lista de generaciones.'),
        ).toBeInTheDocument()
        expect(screen.queryByRole('table')).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(props.onRetry).toHaveBeenCalledTimes(1)
    })

    /** Con 0 filas la tabla conserva sus cabeceras y el mensaje es la única fila del cuerpo (d-22). */
    const expectEmptyTable = (message: string) => {
        const table = screen.getByRole('table', { name: 'Generaciones' })
        expect(table).not.toHaveAttribute('aria-busy', 'true')
        const headers = within(table).getAllByRole('columnheader')
        expect(headers).toHaveLength(7)
        expect(within(headers[0]).getByRole('checkbox')).toBeDisabled()
        expect(headers.slice(1).map((header) => header.textContent)).toEqual([
            'Documento',
            'Fecha',
            'Estado',
            'Progreso',
            'Clustering',
            'Acciones',
        ])
        expect(within(table).getAllByRole('row')).toHaveLength(2)
        expect(within(within(table).getByRole('status')).getByText(message)).toBeInTheDocument()
        expect(screen.queryByText('Filas por página')).not.toBeInTheDocument()
        expect(screen.queryByText(/de 0$/)).not.toBeInTheDocument()
    }

    it('muestra el vacío sin filtros bajo las cabeceras de la tabla', () => {
        renderCard({ rows: [], totalCount: 0 })
        expectEmptyTable('Aún no hay generaciones registradas.')
        expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
    })

    it('muestra el vacío con filtros y limpia los filtros', async () => {
        const user = userEvent.setup()
        const { props } = renderCard({ hasActiveFilters: true })

        expectEmptyTable('No se encontraron generaciones con los filtros aplicados.')
        await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
        expect(props.onClearFilters).toHaveBeenCalledTimes(1)
    })

    it('renderiza filas con estado, progreso, agrupación y cancelación en curso', async () => {
        const user = userEvent.setup()
        const completed = makeGeneration('g1', {
            semanticGrouping: true,
            stages: [makeStage('p1', 'completed'), makeStage('p2', 'skipped')],
        })
        const inProgress = makeGeneration('g2', {
            status: 'in_progress',
            semanticGrouping: false,
            stages: [makeStage('p1', 'completed'), makeStage('p2', 'in_progress')],
        })
        const failed = makeGeneration('g3', { status: 'failed' })
        const cancelled = makeGeneration('g4', { status: 'cancelled' })
        const cancelling = makeGeneration('g5', {
            status: 'pending',
            cancelledAt: '2026-01-15T10:35:00Z',
        })
        const { props } = renderCard({
            rows: [completed, inProgress, failed, cancelled, cancelling],
            totalCount: 5,
        })

        expect(screen.getByText('g1.pdf')).toBeInTheDocument()
        expect(screen.getAllByText(formatDateTime(completed.createdAt))).toHaveLength(5)
        expect(screen.getByText('Completada')).toBeInTheDocument()
        expect(screen.getByText('En ejecución')).toBeInTheDocument()
        expect(screen.getByText('Fallida')).toBeInTheDocument()
        expect(screen.getByText('Cancelada')).toBeInTheDocument()
        expect(screen.getAllByText('Sí')).toHaveLength(4)
        expect(screen.getAllByText('No')).toHaveLength(1)
        expect(screen.getByText('Cancelando…')).toBeInTheDocument()
        expect(screen.queryByText('En espera')).not.toBeInTheDocument()

        expect(screen.getByRole('progressbar', { name: 'Progreso de g1.pdf' })).toHaveAttribute(
            'aria-valuenow',
            '100',
        )
        expect(screen.getByRole('progressbar', { name: 'Progreso de g2.pdf' })).toHaveAttribute(
            'aria-valuenow',
            '50',
        )

        await user.click(
            screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(completed)}` }),
        )
        expect(props.onToggleSelect).toHaveBeenCalledWith('g1')
    })

    it('en ejecución con la cancelación pedida solo muestra el chip «Cancelando…»', () => {
        const cancelling = makeGeneration('g1', {
            status: 'in_progress',
            cancelledAt: '2026-01-15T10:35:00Z',
        })
        renderCard({ rows: [cancelling], totalCount: 1 })

        expect(screen.getByText('Cancelando…').closest('.MuiChip-root')).toBeInTheDocument()
        expect(screen.queryByText('En ejecución')).not.toBeInTheDocument()
    })
})

describe('GenerationListCard: fila de la vuelta', () => {
    const rows = [makeGeneration('g1'), makeGeneration('g2')]
    const scrolledIds: (string | undefined)[] = []
    // jsdom no implementa scrollIntoView.
    const mockScroll = () => {
        scrolledIds.length = 0
        const scroll = vi.fn(function (this: HTMLElement) {
            scrolledIds.push(this.dataset.rowId)
        })
        Element.prototype.scrollIntoView = scroll
        return scroll
    }
    afterEach(() => {
        Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    })

    it('centra en la vista la fila indicada, avisa que la centró y no pinta ninguna', () => {
        const scroll = mockScroll()
        const handled = vi.fn()
        renderCard({ rows, totalCount: 2, focusRowId: 'g1', onFocusRowHandled: handled })

        expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'center' })
        expect(scrolledIds).toEqual(['g1'])
        expect(handled).toHaveBeenCalledTimes(1)
        for (const { dataset } of document.querySelectorAll<HTMLElement>('[data-row-id]')) {
            expect(getComputedStyle(document.querySelector(`[data-row-id="${dataset.rowId}"]`) as HTMLElement).animation)
                .not.toContain('s')
        }
    })

    it('no desplaza nada si la fila no está en la página', () => {
        const scroll = mockScroll()
        const handled = vi.fn()
        renderCard({ rows, totalCount: 2, focusRowId: 'g9', onFocusRowHandled: handled })

        expect(scroll).not.toHaveBeenCalled()
        expect(handled).not.toHaveBeenCalled()
    })
})

describe('GenerationListCard: cabecera y selección', () => {
    it('alterna Actualizar, animación y deshabilitado', async () => {
        const user = userEvent.setup()
        const rows = [makeGeneration('g1')]
        const { rerender, props } = renderCard({
            rows,
            totalCount: 1,
            isRefreshing: true,
        })

        const refreshingButton = screen.getByRole('button', { name: 'Actualizando…' })
        expect(refreshingButton).toBeDisabled()
        expect(screen.getByRole('progressbar', { name: 'Actualizando generaciones' })).toBeInTheDocument()

        rerender(
            <GenerationListCard
                {...props}
                rows={rows}
                totalCount={1}
                isFetching
                isRefreshing={false}
            />,
        )
        expect(screen.getByRole('button', { name: 'Actualizar' })).toBeDisabled()
        expect(
            screen.queryByRole('progressbar', { name: 'Actualizando generaciones' }),
        ).not.toBeInTheDocument()

        rerender(
            <GenerationListCard
                {...props}
                rows={rows}
                totalCount={1}
                isFetching={false}
                isRefreshing={false}
            />,
        )
        const refreshButton = screen.getByRole('button', { name: 'Actualizar' })
        expect(refreshButton).toBeEnabled()
        await user.click(refreshButton)
        expect(props.onRefresh).toHaveBeenCalledTimes(1)
    })

    it('muestra la selección singular, limpia y no muestra botones de lote', async () => {
        const user = userEvent.setup()
        const selected = makeGeneration('g1')
        const other = makeGeneration('g2')
        const { props } = renderCard({
            rows: [selected, other],
            totalCount: 2,
            selected: [selected],
        })

        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()
        expect(
            screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(selected)}` }),
        ).toBeChecked()
        expect(
            screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(other)}` }),
        ).not.toBeChecked()
        await user.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        expect(props.onClearSelection).toHaveBeenCalledTimes(1)
    })

    it('con varias seleccionadas bloquea acciones individuales y usa destinos de lote', async () => {
        const user = userEvent.setup()
        const first = makeGeneration('g1', { status: 'in_progress' })
        const second = makeGeneration('g2')
        const third = makeGeneration('g3')
        const { props } = renderCard({
            rows: [first, second, third],
            totalCount: 3,
            selected: [first, second],
        })

        expect(screen.getByRole('button', { name: 'Descargar todo (2)' })).toBeInTheDocument()

        const openFirst = screen.getByRole('button', { name: `Ver pipeline de ${rowLabel(first)}` })
        expect(openFirst).toBeDisabled()
        const cancelFirst = screen.getByRole('button', {
            name: `Cancelar la generación de ${rowLabel(first)}`,
        })
        expect(cancelFirst).toBeDisabled()

        const batchDownloadButtons = screen.getAllByRole('button', {
            name: 'Descargar las 2 generaciones seleccionadas',
        })
        expect(batchDownloadButtons).toHaveLength(2)
        await user.click(batchDownloadButtons[0])
        expect(props.onDownload).toHaveBeenCalledWith([first, second])

        const batchDeleteButtons = screen.getAllByRole('button', {
            name: 'Eliminar las 2 generaciones seleccionadas',
        })
        expect(batchDeleteButtons).toHaveLength(2)
        expect(batchDeleteButtons[0]).toBeDisabled()

        await user.click(
            screen.getByRole('button', {
                name: `Descargar configuración y resultados de ${rowLabel(third)}`,
            }),
        )
        expect(props.onDownload).toHaveBeenLastCalledWith([third])

        await user.click(
            screen.getByRole('button', { name: `Eliminar la generación de ${rowLabel(third)}` }),
        )
        expect(props.onDelete).toHaveBeenLastCalledWith([third])
    })
})

describe('GenerationListCard: acciones de fila', () => {
    it('abre, descarga, cancela y elimina según el estado de la generación', async () => {
        const user = userEvent.setup()
        const active = makeGeneration('g-active', { status: 'in_progress' })
        const done = makeGeneration('g-done')
        const cancelling = makeGeneration('g-cancelling', {
            status: 'in_progress',
            cancelledAt: '2026-01-15T10:40:00Z',
        })
        const { props } = renderCard({
            rows: [active, done, cancelling],
            totalCount: 3,
        })

        await user.click(screen.getByRole('button', { name: `Ver pipeline de ${rowLabel(active)}` }))
        expect(props.onOpen).toHaveBeenCalledWith('g-active')

        await user.click(
            screen.getByRole('button', {
                name: `Descargar configuración y resultados de ${rowLabel(active)}`,
            }),
        )
        expect(props.onDownload).toHaveBeenCalledWith([active])

        await user.click(
            screen.getByRole('button', { name: `Cancelar la generación de ${rowLabel(active)}` }),
        )
        expect(props.onCancel).toHaveBeenCalledWith(active)

        expect(
            screen.getByRole('button', { name: `Cancelar la generación de ${rowLabel(done)}` }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: `Cancelando la generación de ${rowLabel(cancelling)}`,
            }),
        ).toBeDisabled()

        expect(
            screen.getByRole('button', { name: `Eliminar la generación de ${rowLabel(active)}` }),
        ).toBeDisabled()
        await user.click(
            screen.getByRole('button', { name: `Eliminar la generación de ${rowLabel(done)}` }),
        )
        expect(props.onDelete).toHaveBeenCalledWith([done])
    })

    it('deshabilita eliminar mientras hay un borrado en curso', () => {
        const done = makeGeneration('g-done')
        renderCard({ rows: [done], totalCount: 1, isDeleting: true })

        expect(
            screen.getByRole('button', { name: `Eliminar la generación de ${rowLabel(done)}` }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', { name: `Ver pipeline de ${rowLabel(done)}` }),
        ).toBeEnabled()
    })
})

describe('GenerationListCard: paginación', () => {
    it('cambia de página y de filas por página', async () => {
        const user = userEvent.setup()
        const rows = [makeGeneration('g1'), makeGeneration('g2')]
        const { props } = renderCard({
            rows,
            totalCount: 12,
            page: 1,
            pageSize: 5,
        })

        expect(screen.getByText('6–10 de 12')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Ir a la página anterior' }))
        expect(props.onPageChange).toHaveBeenCalledWith(0)
        await user.click(screen.getByRole('button', { name: 'Ir a la página siguiente' }))
        expect(props.onPageChange).toHaveBeenCalledWith(2)

        const select = screen.getByRole('combobox', { name: 'Filas por página' })
        await user.click(select)
        await user.click(await screen.findByRole('option', { name: '25' }))
        expect(props.onPageSizeChange).toHaveBeenCalledWith(25)
    })

    it('muestra las columnas y el texto de cabecera de la tabla', () => {
        const { container } = renderCard({
            rows: [makeGeneration('g1')],
            totalCount: 1,
        })
        const table = screen.getByRole('table', { name: 'Generaciones' })
        expect(within(table).getByText('Documento')).toBeInTheDocument()
        expect(within(table).getByText('Fecha')).toBeInTheDocument()
        expect(within(table).getByText('Estado')).toBeInTheDocument()
        expect(within(table).getByText('Progreso')).toBeInTheDocument()
        expect(within(table).getByText('Clustering')).toBeInTheDocument()
        expect(within(table).getByText('Acciones')).toBeInTheDocument()
        expect(container.querySelector('tbody tr')).toBeInTheDocument()
    })
})

describe('GenerationListCard: seleccionar, descargar y eliminar todo', () => {
    const done = makeGeneration('g1')
    const other = makeGeneration('g2', { status: 'failed' })
    const active = makeGeneration('g3', { status: 'in_progress' })
    const pending = makeGeneration('g4', { status: 'pending' })

    it('el checkbox de cabecera refleja y alterna todas las filas filtradas', async () => {
        const user = userEvent.setup()
        const { props, rerender } = renderCard({ rows: [done], targetRows: [done, other], totalCount: 2 })

        const header = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Seleccionar todas las generaciones' })
        await user.click(header)
        expect(props.onToggleAll).toHaveBeenLastCalledWith(true)

        rerender(<GenerationListCard {...props} selected={[done]} />)
        expect(header).not.toBeChecked()
        expect(header.indeterminate).toBe(true)

        rerender(<GenerationListCard {...props} selected={[done, other]} />)
        const all = screen.getByRole('checkbox', { name: 'Deseleccionar todas las generaciones' })
        expect(all).toBeChecked()
        await user.click(all)
        expect(props.onToggleAll).toHaveBeenLastCalledWith(false)
    })

    it('cargando deshabilita el checkbox de cabecera y no muestra controles de lote sin selección', () => {
        renderCard({ rows: [done], totalCount: 1, isLoading: true })
        expect(screen.getByRole('checkbox', { name: 'Seleccionar todas las generaciones' })).toBeDisabled()
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()
    })

    it('«Descargar todo» incluye las activas y «Eliminar todo» avisa que las omite', async () => {
        const user = userEvent.setup()
        const targets = [done, other, active, pending]
        const { props } = renderCard({ rows: [done], targetRows: targets, totalCount: 4, selected: targets })

        await user.click(screen.getByRole('button', { name: 'Descargar todo (4)' }))
        expect(props.onDownload).toHaveBeenCalledWith(targets)

        const deleteAll = screen.getByRole('button', { name: 'Eliminar todo (4)' })
        await user.hover(deleteAll)
        expect(
            await screen.findByText('Se eliminarán las 2 terminadas; se omitirán las 2 en curso'),
        ).toBeInTheDocument()
        await user.click(deleteAll)
        expect(props.onDeleteAll).toHaveBeenCalledTimes(1)
    })

    it('el aviso de omitidas usa el singular', async () => {
        const user = userEvent.setup()
        renderCard({ rows: [done, active], totalCount: 2, selected: [done, active] })
        await user.hover(screen.getByRole('button', { name: 'Eliminar todo (2)' }))
        expect(
            await screen.findByText('Se eliminará la terminada; se omitirá la que está en curso'),
        ).toBeInTheDocument()
    })

    it('sin selección no muestra controles de lote', () => {
        renderCard({ rows: [], totalCount: 0 })
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()
    })

    it.each([
        ['con un borrado en curso', { rows: [done, other], selected: [done, other], isDeleting: true }, 2, 'Hay una eliminación en curso'],
        ['con todas en curso', { rows: [active, pending], selected: [active, pending] }, 2, 'Todas las generaciones están en curso'],
    ])('%s deshabilita «Eliminar todo» con su motivo', async (_, overrides, n, reason) => {
        const user = userEvent.setup()
        renderCard({ ...overrides, totalCount: n })
        const deleteAll = screen.getByRole('button', { name: `Eliminar todo (${n})` })
        expect(deleteAll).toBeDisabled()
        await user.hover(deleteAll.parentElement as HTMLElement)
        expect(await screen.findByText(reason)).toBeInTheDocument()
    })
})
