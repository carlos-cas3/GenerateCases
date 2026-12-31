import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { ExecutionStage, Generation } from '../types'

const theme = createTheme()

const renderWithTheme = (element: ReactNode) =>
    render(<ThemeProvider theme={theme}>{element}</ThemeProvider>)

const mocks = vi.hoisted(() => ({
    useExecutionProgress: vi.fn(),
    cancelGeneration: vi.fn(),
    download: vi.fn(),
    reload: vi.fn(),
}))

vi.mock('../hooks/useExecutionProgress', () => ({
    useExecutionProgress: mocks.useExecutionProgress,
}))
vi.mock('../hooks/useGenerationDownload', () => ({
    useGenerationDownload: () => ({ download: mocks.download, isDownloading: false }),
}))
vi.mock('../services/generationService', () => ({
    generationService: { cancelGeneration: mocks.cancelGeneration },
}))

import { ExecutionPage } from './ExecutionPage'
import type { ExecutionPageProps } from './ExecutionPage'

type ProgressState = {
    generation: Generation | null
    stages: ExecutionStage[]
    status?: Generation['status']
    isLoading: boolean
    isReconnecting: boolean
    error?: string
    reload: () => void
}

const progress = (overrides: Partial<ProgressState> = {}): ProgressState => ({
    generation: null,
    stages: [],
    status: undefined,
    isLoading: false,
    isReconnecting: false,
    error: undefined,
    reload: mocks.reload,
    ...overrides,
})

const stage = (partial: Partial<ExecutionStage> & { id: string }): ExecutionStage => ({
    title: partial.id.toUpperCase(),
    status: 'completed',
    ...partial,
})

const generation = (overrides: Partial<Generation> = {}): Generation => ({
    id: 'g1',
    documentId: 'doc-1',
    documentName: 'informe.pdf',
    createdAt: '2026-01-01T00:00:00Z',
    status: 'in_progress',
    semanticGrouping: true,
    stages: [],
    ...overrides,
})

const renderPage = (overrides: Partial<ExecutionPageProps> = {}) => {
    const onBack = overrides.onBack ?? vi.fn()
    const onViewResults = overrides.onViewResults ?? vi.fn()
    const props: ExecutionPageProps = {
        executionId: 'g1',
        onBack,
        onViewResults,
        ...overrides,
    }
    return { onBack, onViewResults, ...renderWithTheme(<ExecutionPage {...props} />) }
}

const queryNavigation = () => screen.queryByRole('navigation', { name: 'Navegación entre generaciones' })
const tableNavigation = {
    previous: { id: 'g0', documentName: 'arriba.pdf', createdAt: '2026-01-02T00:00:00Z' },
    next: { id: 'g2', documentName: 'abajo.pdf', createdAt: '2025-12-31T00:00:00Z' },
    onNavigate: vi.fn(),
}

describe('ExecutionPage: navegación entre las filas del Historial', () => {
    beforeEach(() => {
        tableNavigation.onNavigate.mockReset()
        const loaded = generation({ stages: [stage({ id: 'p1' })] })
        mocks.useExecutionProgress.mockReturnValue(progress({ generation: loaded, stages: loaded.stages }))
    })

    it('debajo del carril, abre la fila de arriba o la de abajo', async () => {
        const user = userEvent.setup()
        renderPage({ tableNavigation })

        const navigation = queryNavigation() as HTMLElement
        const rail = screen.getByRole('list', { name: 'Etapas del pipeline' })
        expect(rail.compareDocumentPosition(navigation)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        const { previous, next, onNavigate } = tableNavigation
        await user.click(
            screen.getByRole('button', {
                name: `Generación anterior: arriba.pdf, ${formatDateTime(previous.createdAt)}`,
            }),
        )
        expect(onNavigate).toHaveBeenLastCalledWith('g0')
        await user.click(
            screen.getByRole('button', {
                name: `Generación siguiente: abajo.pdf, ${formatDateTime(next.createdAt)}`,
            }),
        )
        expect(onNavigate).toHaveBeenLastCalledWith('g2')
    })

    it('sin vecinos deja los dos botones deshabilitados', () => {
        renderPage({ tableNavigation: { onNavigate: vi.fn() } })
        expect(screen.getByRole('button', { name: 'Generación anterior' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Generación siguiente' })).toBeDisabled()
    })

    it('no aparece si el pipeline se abrió sin tabla', () => {
        renderPage()
        expect(screen.getByRole('list', { name: 'Etapas del pipeline' })).toBeInTheDocument()
        expect(queryNavigation()).not.toBeInTheDocument()
    })
})

describe('ExecutionPage', () => {
    beforeEach(() => {
        mocks.useExecutionProgress.mockReset()
        mocks.cancelGeneration.mockReset()
        mocks.download.mockReset()
        mocks.reload.mockReset()
    })

    it('muestra esqueletos durante la primera carga y permite volver', async () => {
        const user = userEvent.setup()
        mocks.useExecutionProgress.mockReturnValue(
            progress({ isLoading: true, isReconnecting: true }),
        )

        const { onBack } = renderPage({ tableNavigation })
        expect(queryNavigation()).not.toBeInTheDocument()

        expect(mocks.useExecutionProgress).toHaveBeenCalledWith('g1', expect.any(Function))
        const rail = screen.getByRole('list', { name: 'Etapas del pipeline' })
        expect(rail).toHaveAttribute('aria-busy', 'true')
        expect(within(rail).getAllByRole('listitem')).toHaveLength(6)
        expect(screen.queryByText('Generación')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Descargar' })).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Volver al historial de generaciones' }))
        expect(onBack).toHaveBeenCalledTimes(1)
    })

    it('muestra el título genérico si no hay generación ni carga en curso', () => {
        mocks.useExecutionProgress.mockReturnValue(progress())

        renderPage()

        expect(screen.getByRole('heading', { name: 'Generación' })).toBeInTheDocument()
        expect(screen.queryByRole('list', { name: 'Etapas del pipeline' })).not.toBeInTheDocument()
    })

    it('muestra el error inicial y permite reintentar o volver', async () => {
        const user = userEvent.setup()
        mocks.useExecutionProgress.mockReturnValue(
            progress({ error: 'No se pudo consultar el progreso de la generación.' }),
        )

        const { onBack } = renderPage({ tableNavigation })
        expect(queryNavigation()).not.toBeInTheDocument()

        expect(
            screen.getByRole('heading', { name: 'No se pudo cargar la generación' }),
        ).toBeInTheDocument()
        expect(
            screen.getByText('No se pudo consultar el progreso de la generación.'),
        ).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(mocks.reload).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'Volver al historial de generaciones' }))
        expect(onBack).toHaveBeenCalledTimes(1)
    })

    it('muestra generación no disponible cuando onGone avisa', async () => {
        const user = userEvent.setup()
        mocks.useExecutionProgress.mockReturnValue(progress({ isLoading: true }))

        const { onBack } = renderPage({ tableNavigation })

        const onGone = mocks.useExecutionProgress.mock.calls[0][1] as (message: string) => void
        act(() => onGone('La generación ya no existe.'))

        expect(
            screen.getByRole('heading', { name: 'Generación no disponible' }),
        ).toBeInTheDocument()
        expect(screen.getByText('La generación ya no existe.')).toBeInTheDocument()
        expect(queryNavigation()).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Volver al historial de generaciones' }))
        expect(onBack).toHaveBeenCalledTimes(1)
    })

    it('sigue una generación activa con reconexión y abre sus diálogos', async () => {
        const user = userEvent.setup()
        const active = generation({
            status: 'in_progress',
            startedAt: '2026-01-01T10:00:00Z',
            stages: [
                stage({ id: 'p1', title: 'Segmentación', status: 'completed' }),
                stage({ id: 'p2', title: 'Requisitos', status: 'in_progress' }),
                stage({ id: 'p3', title: 'Embeddings', status: 'pending' }),
            ],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: active,
                stages: active.stages,
                status: active.status,
                isReconnecting: true,
            }),
        )

        const { onViewResults } = renderPage()

        expect(screen.getByRole('heading', { name: 'informe.pdf' })).toBeInTheDocument()
        expect(screen.getByText(/Generación · creada/)).toHaveTextContent(
            formatDateTime(active.createdAt),
        )
        expect(screen.getByText(/Generación · creada/)).toHaveTextContent(
            'con agrupación semántica',
        )
        expect(screen.getByRole('status')).toHaveTextContent('Reconectando…')
        expect(screen.getByText(/1 completadas/)).toHaveTextContent('1 completadas · de 3 etapas')
        expect(screen.getByText('33%')).toBeInTheDocument()
        expect(screen.getByRole('progressbar', { name: 'Progreso general' })).toHaveAttribute(
            'aria-valuenow',
            '33',
        )
        expect(screen.queryByRole('button', { name: 'Ver resultados' })).not.toBeInTheDocument()
        expect(screen.queryByText(/Duración total/)).not.toBeInTheDocument()

        const p2Tile = screen.getByRole('button', {
            name: 'Ver detalle de la etapa 2: Requisitos',
        })
        expect(p2Tile.closest('li')).toHaveAttribute('aria-current', 'step')

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        const cancelDialog = await screen.findByRole('dialog', {
            name: '¿Cancelar esta generación?',
        })
        expect(within(cancelDialog).getByText('informe.pdf')).toBeInTheDocument()
        await user.click(within(cancelDialog).getByRole('button', { name: 'Volver' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', { name: 'Descargar' }))
        const downloadDialog = await screen.findByRole('dialog', {
            name: 'Descargar generación',
        })
        await user.click(within(downloadDialog).getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        expect(onViewResults).not.toHaveBeenCalled()
    })

    it('conserva los datos y muestra sin conexión cuando falla la consulta', async () => {
        const user = userEvent.setup()
        const active = generation({
            status: 'in_progress',
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'in_progress' })],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: active,
                stages: active.stages,
                status: active.status,
                error: 'No se pudo consultar el progreso de la generación.',
            }),
        )

        renderPage()

        expect(screen.getByRole('heading', { name: 'informe.pdf' })).toBeInTheDocument()
        expect(screen.getByRole('status')).toHaveTextContent('Sin conexión')

        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(mocks.reload).toHaveBeenCalledTimes(1)
    })

    it('muestra una generación completada con duración, resumen y resultados', async () => {
        const user = userEvent.setup()
        const completed = generation({
            status: 'completed',
            semanticGrouping: true,
            startedAt: '2026-01-01T10:00:00Z',
            completedAt: '2026-01-01T10:01:05Z',
            stages: [
                stage({ id: 'p1', title: 'Segmentación', status: 'completed' }),
                stage({ id: 'p2', title: 'Requisitos', status: 'skipped' }),
                stage({ id: 'p3', title: 'Embeddings', status: 'pending' }),
            ],
            summary: {
                userStoriesCount: 3,
                requirementsCount: 5,
                clustersCount: 2,
                testCasesCount: 8,
                testCasesFailedUnits: 2,
            },
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: completed,
                stages: completed.stages,
                status: completed.status,
            }),
        )

        const { onViewResults } = renderPage()

        const header = screen.getByRole('banner')
        expect(within(header).getByText('Duración total 1 min 5 s')).toBeInTheDocument()
        expect(within(header).getByText('Completada')).toBeInTheDocument()
        expect(within(header).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
        expect(screen.getByText(/1 completadas/)).toHaveTextContent(
            '1 completadas · 1 omitidas · de 3 etapas',
        )
        expect(screen.getByText('67%')).toBeInTheDocument()

        const summary = screen.getByRole('list', { name: 'Resumen de la generación' })
        expect(within(summary).getAllByRole('listitem')).toHaveLength(5)
        expect(within(summary).getByText('3 HU')).toBeInTheDocument()
        expect(within(summary).getByText('5 RF')).toBeInTheDocument()
        expect(within(summary).getByText('2 clústeres')).toBeInTheDocument()
        expect(within(summary).getByText('8 casos de prueba')).toBeInTheDocument()
        expect(within(summary).getByText('2 unidades fallidas')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Ver resultados' }))
        expect(onViewResults).toHaveBeenCalledTimes(1)
    })

    it('muestra el resumen sin agrupación semántica y sin summary', () => {
        const withoutGrouping = generation({
            status: 'completed',
            semanticGrouping: false,
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'completed' })],
            summary: {
                userStoriesCount: 1,
                requirementsCount: 1,
                clustersCount: 0,
                testCasesCount: 2,
                testCasesFailedUnits: 0,
            },
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: withoutGrouping,
                stages: withoutGrouping.stages,
                status: withoutGrouping.status,
            }),
        )
        const { unmount } = renderPage()

        expect(screen.getByText(/Generación · creada/)).toHaveTextContent(
            'sin agrupación semántica',
        )
        const summary = screen.getByRole('list', { name: 'Resumen de la generación' })
        expect(within(summary).getByText('Sin agrupación semántica')).toBeInTheDocument()
        expect(within(summary).getByText('0 unidades fallidas')).toBeInTheDocument()
        unmount()

        const withoutSummary = generation({
            status: 'completed',
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'completed' })],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: withoutSummary,
                stages: withoutSummary.stages,
                status: withoutSummary.status,
            }),
        )
        renderPage()
        expect(
            screen.queryByRole('list', { name: 'Resumen de la generación' }),
        ).not.toBeInTheDocument()
    })

    it('abre el detalle de etapa desde el carril y lo cierra', async () => {
        const user = userEvent.setup()
        const completed = generation({
            status: 'completed',
            stages: [
                stage({
                    id: 'p1',
                    title: 'Segmentación',
                    status: 'completed',
                    durationLabel: '4 s',
                    runtimeInfo: { stories_identified: 2, valid_count: 1 },
                }),
            ],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: completed,
                stages: completed.stages,
                status: completed.status,
            }),
        )

        renderPage()

        await user.click(
            screen.getByRole('button', { name: 'Ver detalle de la etapa 1: Segmentación' }),
        )
        const dialog = await screen.findByRole('dialog', { name: '1. Segmentación' })
        expect(within(dialog).getByRole('tab', { name: 'Resumen' })).toHaveAttribute(
            'aria-selected',
            'true',
        )
        expect(within(dialog).getByText('4 s')).toBeInTheDocument()

        await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('muestra fallo con etapa fallida y abre su detalle en la pestaña de error', async () => {
        const user = userEvent.setup()
        const failed = generation({
            status: 'failed',
            stages: [
                stage({ id: 'p1', title: 'Segmentación', status: 'completed' }),
                stage({
                    id: 'p2',
                    title: 'Requisitos',
                    status: 'failed',
                    errorMessage: 'El modelo falló',
                    errorCode: 'LLM_ERROR',
                }),
            ],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: failed,
                stages: failed.stages,
                status: failed.status,
            }),
        )

        renderPage()

        expect(screen.getByText('Falló en «Requisitos»')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Ver detalle' }))
        const dialog = await screen.findByRole('dialog', { name: '2. Requisitos' })
        expect(within(dialog).getByRole('tab', { name: 'Error' })).toHaveAttribute(
            'aria-selected',
            'true',
        )
        expect(within(dialog).getByText('El modelo falló')).toBeInTheDocument()
        expect(within(dialog).getByText('Código: LLM_ERROR')).toBeInTheDocument()
    })

    it('muestra el motivo de fallo sin etapa fallida y el texto por defecto', () => {
        const failedWithMessage = generation({
            status: 'failed',
            errorMessage: 'Reinicio del servidor',
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'completed' })],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: failedWithMessage,
                stages: failedWithMessage.stages,
                status: failedWithMessage.status,
            }),
        )
        const { unmount } = renderPage()

        expect(screen.getByText('Reinicio del servidor')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Ver detalle' })).not.toBeInTheDocument()
        unmount()

        const failedWithoutMessage = generation({
            status: 'failed',
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'completed' })],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: failedWithoutMessage,
                stages: failedWithoutMessage.stages,
                status: failedWithoutMessage.status,
            }),
        )
        renderPage()

        expect(screen.getByText('La generación falló.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Ver detalle' })).not.toBeInTheDocument()
    })

    it('muestra una generación cancelada y el estado de cancelación en curso', () => {
        const cancelled = generation({
            status: 'cancelled',
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'cancelled' })],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: cancelled,
                stages: cancelled.stages,
                status: cancelled.status,
            }),
        )
        const { unmount } = renderPage()

        const header = screen.getByRole('banner')
        expect(within(header).getByText('Cancelada')).toBeInTheDocument()
        expect(within(header).queryByText('Cancelando…')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Ver resultados' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
        unmount()

        const cancelling = generation({
            status: 'in_progress',
            cancelledAt: '2026-01-01T10:01:00Z',
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'in_progress' })],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: cancelling,
                stages: cancelling.stages,
                status: cancelling.status,
            }),
        )
        renderPage()

        // El botón de la cabecera lleva el mismo texto: aquí se mira solo el chip.
        const cancellingHeader = screen.getByRole('banner')
        expect(
            within(cancellingHeader).getByText('Cancelando…', { selector: '.MuiChip-label' }),
        ).toBeInTheDocument()
        expect(within(cancellingHeader).queryByText('En ejecución')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Cancelando…' })).toBeDisabled()
        expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument()
    })

    it('conserva el último estado conocido durante una recarga', () => {
        const active = generation({
            status: 'in_progress',
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'in_progress' })],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: active,
                stages: active.stages,
                status: active.status,
            }),
        )
        const onBack = vi.fn()
        const onViewResults = vi.fn()
        const { rerender } = renderWithTheme(
            <ExecutionPage executionId="g1" onBack={onBack} onViewResults={onViewResults} />,
        )

        expect(screen.getByRole('heading', { name: 'informe.pdf' })).toBeInTheDocument()

        mocks.useExecutionProgress.mockReturnValue(
            progress({ generation: null, stages: [], isLoading: true }),
        )
        rerender(
            <ThemeProvider theme={theme}>
                <ExecutionPage executionId="g1" onBack={onBack} onViewResults={onViewResults} />
            </ThemeProvider>,
        )

        expect(screen.getByRole('heading', { name: 'informe.pdf' })).toBeInTheDocument()
        const rail = screen.getByRole('list', { name: 'Etapas del pipeline' })
        expect(rail).not.toHaveAttribute('aria-busy')
        expect(
            screen.getByRole('button', { name: 'Ver detalle de la etapa 1: Segmentación' }),
        ).toBeInTheDocument()
    })

    it('descarga la generación y notifica el éxito cerrando el aviso', async () => {
        const user = userEvent.setup()
        const completed = generation({
            status: 'completed',
            stages: [stage({ id: 'p1', title: 'Segmentación', status: 'completed' })],
        })
        mocks.useExecutionProgress.mockReturnValue(
            progress({
                generation: completed,
                stages: completed.stages,
                status: completed.status,
            }),
        )
        mocks.download.mockResolvedValue({
            ok: true,
            fileName: 'generacion_informe_12345678.zip',
        })

        renderPage()

        await user.click(screen.getByRole('button', { name: 'Descargar' }))
        const dialog = await screen.findByRole('dialog', { name: 'Descargar generación' })
        await user.click(within(dialog).getByRole('button', { name: 'Descargar ZIP' }))

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent(
            'Descarga iniciada: generacion_informe_12345678.zip',
        )
        expect(mocks.download).toHaveBeenCalledWith([completed], ['config', 'p1'])
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('heading', { name: 'informe.pdf' }))
        expect(screen.getByRole('alert')).toBeInTheDocument()

        await user.click(within(alert).getByRole('button'))
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    })

    it('cancela la generación, notifica el resultado y recarga el progreso', async () => {
        const user = userEvent.setup()
        const active = generation({ status: 'in_progress' })
        mocks.useExecutionProgress.mockReturnValue(
            progress({ generation: active, stages: [], status: active.status }),
        )
        mocks.cancelGeneration.mockResolvedValue(active)

        renderPage()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        const dialog = await screen.findByRole('dialog', {
            name: '¿Cancelar esta generación?',
        })
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar generación' }))

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent(
            'Cancelación solicitada. La generación se detendrá al terminar la etapa o llamada en curso.',
        )
        expect(mocks.cancelGeneration).toHaveBeenCalledWith('g1')
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('avisa advertencia si al cancelar la generación ya no está en curso', async () => {
        const user = userEvent.setup()
        const active = generation({ status: 'in_progress' })
        mocks.useExecutionProgress.mockReturnValue(
            progress({ generation: active, stages: [], status: active.status }),
        )
        mocks.cancelGeneration.mockRejectedValue(
            new ApiError(409, 'GENERATION_NOT_ACTIVE', 'ya terminó'),
        )

        renderPage()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        const dialog = await screen.findByRole('dialog', {
            name: '¿Cancelar esta generación?',
        })
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar generación' }))

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('La generación ya no está en curso.')
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
})
