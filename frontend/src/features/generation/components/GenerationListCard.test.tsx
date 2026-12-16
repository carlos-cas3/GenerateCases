import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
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
        totalCount: 0,
        page: 0,
        pageSize: 5,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
        hasActiveFilters: false,
        onClearFilters: vi.fn(),
        selected: [],
        onToggleSelect: vi.fn(),
        onClearSelection: vi.fn(),
        onOpen: vi.fn(),
        onDownload: vi.fn(),
        onCancel: vi.fn(),
        onDelete: vi.fn(),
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
        expect(
            screen.getByText('Se muestran hasta 100 generaciones, de la más reciente a la más antigua.'),
        ).toBeInTheDocument()
        expect(screen.getByRole('table', { name: 'Generaciones' })).toHaveAttribute('aria-busy', 'true')
        expect(container.querySelectorAll('.MuiSkeleton-root')).toHaveLength(35)
        expect(screen.queryByText('Filas por página')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Actualizar' })).toBeDisabled()
        expect(screen.queryByText('g1.pdf')).not.toBeInTheDocument()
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

    it('muestra el vacío sin filtros', () => {
        renderCard({ rows: [], totalCount: 0 })
        expect(screen.getByText('Aún no hay generaciones.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
        expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })

    it('muestra el vacío con filtros y limpia los filtros', async () => {
        const user = userEvent.setup()
        const { props } = renderCard({ hasActiveFilters: true })

        expect(
            screen.getByText('No se encontraron generaciones con los filtros aplicados.'),
        ).toBeInTheDocument()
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

    it('muestra la selección singular y la limpia', async () => {
        const user = userEvent.setup()
        const selected = makeGeneration('g1')
        const other = makeGeneration('g2')
        const { props } = renderCard({
            rows: [selected, other],
            totalCount: 2,
            selected: [selected],
        })

        expect(screen.getByText('1 seleccionada')).toBeInTheDocument()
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

        expect(screen.getByText('2 seleccionadas')).toBeInTheDocument()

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
