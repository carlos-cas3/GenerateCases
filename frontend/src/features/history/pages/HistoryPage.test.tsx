import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { RemoveOutcome } from '../hooks/useExecutions'
import type { ExecutionRecord, HistoryFilters, SortState } from '../types'

const mocks = vi.hoisted(() => ({
    useExecutions: vi.fn(),
    useHistoryQuery: vi.fn(),
    useDownloadExecutions: vi.fn(),
    cancelGeneration: vi.fn(),
}))

vi.mock('../hooks/useExecutions', () => ({
    useExecutions: mocks.useExecutions,
}))
vi.mock('../hooks/useHistoryQuery', () => ({
    useHistoryQuery: mocks.useHistoryQuery,
}))
vi.mock('../hooks/useDownloadExecutions', () => ({
    useDownloadExecutions: mocks.useDownloadExecutions,
}))

import { generationService } from '@/features/generation'
import { HistoryPage } from './HistoryPage'

const record = (overrides: Partial<ExecutionRecord> & { id: string }): ExecutionRecord => ({
    documentName: `${overrides.id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    cancelledAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
    ...overrides,
})

const r1 = record({ id: 'a', documentName: 'uno.pdf' })
const r2 = record({
    id: 'b',
    documentName: 'dos.pdf',
    status: 'failed',
    clustering: false,
    completedAt: '2026-02-01T10:00:00Z',
    huCount: 2,
})

const makeExecutions = (records: ExecutionRecord[]) => ({
    records,
    total: records.length,
    isLoading: false,
    isFetching: false,
    error: undefined as string | undefined,
    reload: vi.fn(),
    remove: vi.fn(
        async (targets: ExecutionRecord[]): Promise<RemoveOutcome> => ({
            deletedIds: targets.map(({ id }) => id),
            failures: [],
        }),
    ),
})

const makeQuery = (records: ExecutionRecord[]) => ({
    filters: { query: '', status: 'all', clustering: 'all' } as HistoryFilters,
    changeFilters: vi.fn(),
    clearFilters: vi.fn(),
    hasActiveFilters: false,
    sort: { key: 'completedAt', direction: 'desc' } as SortState,
    changeSort: vi.fn(),
    page: 0,
    setPage: vi.fn(),
    pageSize: 5 as 5 | 10,
    changePageSize: vi.fn(),
    rows: records.slice(0, 2),
    filteredRows: records,
    totalCount: records.length,
})

const makeDownloads = () => ({
    download: vi.fn().mockResolvedValue({ ok: true, fileName: 'resultados.zip' }),
    progress: null,
    isDownloading: false,
    isBusy: false,
})

const ALL = ['userStories', 'requirements', 'testCases', 'clusters']

const setup = (
    custom: {
        records?: ExecutionRecord[]
        query?: Partial<ReturnType<typeof makeQuery>>
        executions?: Partial<ReturnType<typeof makeExecutions>>
        downloads?: Partial<ReturnType<typeof makeDownloads>>
    } = {},
) => {
    const records = custom.records ?? [r1, r2]
    const executions = { ...makeExecutions(records), ...custom.executions }
    const query = { ...makeQuery(records), ...custom.query }
    const downloads = { ...makeDownloads(), ...custom.downloads }
    mocks.useExecutions.mockReturnValue(executions)
    mocks.useHistoryQuery.mockReturnValue(query)
    mocks.useDownloadExecutions.mockReturnValue(downloads)
    return { records, executions, query, downloads }
}

describe('HistoryPage', () => {
    beforeEach(() => {
        mocks.useExecutions.mockReset()
        mocks.useHistoryQuery.mockReset()
        mocks.useDownloadExecutions.mockReset()
    })

    it('muestra la cabecera y las filas, y delega «Ver resultados»', async () => {
        const user = userEvent.setup()
        const onView = vi.fn()
        setup()

        render(<HistoryPage onView={onView} />)

        const header = screen.getByRole('banner')
        expect(within(header).getByRole('heading', { name: 'Resultados' })).toBeInTheDocument()
        expect(
            screen.getByRole('checkbox', { name: 'Seleccionar uno.pdf, con clustering' }),
        ).toBeInTheDocument()

        await user.click(
            screen.getByRole('button', {
                name: /^Ver resultados de uno\.pdf/,
            }),
        )
        expect(onView).toHaveBeenCalledWith(r1)
    })

    it('avisa del tope solo si el servidor tiene más de las cargadas', () => {
        setup()
        const { rerender } = render(<HistoryPage />)
        expect(screen.queryByText(/Mostrando las/)).not.toBeInTheDocument()

        setup({ executions: { total: 5 } })
        rerender(<HistoryPage />)
        expect(screen.getByText(/Mostrando las 2 más recientes de 5 generaciones\./)).toBeInTheDocument()
    })

    it('mientras carga muestra esqueletos y no la tabla de datos', () => {
        setup({ executions: { isLoading: true } })
        const { container } = render(<HistoryPage />)

        expect(container.querySelectorAll('tbody tr[aria-busy="true"]')).toHaveLength(5)
        expect(
            screen.queryByRole('checkbox', { name: 'Seleccionar uno.pdf, con clustering' }),
        ).not.toBeInTheDocument()
    })

    it('muestra el error de carga y permite reintentar', async () => {
        const user = userEvent.setup()
        const { executions } = setup({
            executions: { error: 'No se pudieron cargar los resultados. Inténtalo nuevamente.' },
        })
        render(<HistoryPage />)

        expect(
            screen.getByText('No se pudieron cargar los resultados. Inténtalo nuevamente.'),
        ).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(executions.reload).toHaveBeenCalledTimes(1)
    })

    it('selecciona, pide confirmación y elimina quitando la fila de la selección', async () => {
        const user = userEvent.setup()
        const { executions } = setup()
        render(<HistoryPage />)

        await user.click(
            screen.getByRole('checkbox', { name: 'Seleccionar uno.pdf, con clustering' }),
        )
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()

        await user.click(
            screen.getByRole('button', { name: 'Eliminar uno.pdf (con clustering)' }),
        )
        expect(screen.getByText('Eliminar generación')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        await waitFor(() =>
            expect(screen.queryByText('Eliminar generación')).not.toBeInTheDocument(),
        )
        expect(executions.remove).not.toHaveBeenCalled()

        await user.click(
            screen.getByRole('button', { name: 'Eliminar uno.pdf (con clustering)' }),
        )
        await user.click(screen.getByRole('button', { name: 'Eliminar' }))

        await waitFor(() => expect(executions.remove).toHaveBeenCalledWith([r1]))
        await waitFor(() =>
            expect(screen.queryByText('Eliminar generación')).not.toBeInTheDocument(),
        )
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
    })

    it('si la eliminación falla mantiene el diálogo con el mensaje de error', async () => {
        const user = userEvent.setup()
        const { executions } = setup()
        executions.remove.mockRejectedValueOnce(new Error('sin red'))
        render(<HistoryPage />)

        await user.click(
            screen.getByRole('checkbox', { name: 'Seleccionar uno.pdf, con clustering' }),
        )
        await user.click(
            screen.getByRole('button', { name: 'Eliminar uno.pdf (con clustering)' }),
        )
        await user.click(screen.getByRole('button', { name: 'Eliminar' }))

        expect(
            await screen.findByText(
                'No se pudo completar la eliminación. Inténtalo nuevamente.',
            ),
        ).toBeInTheDocument()
        expect(screen.getByText('Eliminar generación')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Eliminar' })).toBeEnabled()
    })

    it('alterna la selección de varias filas y permite limpiarla', async () => {
        const user = userEvent.setup()
        setup()
        render(<HistoryPage />)

        const check1 = screen.getByRole('checkbox', {
            name: 'Seleccionar uno.pdf, con clustering',
        })
        const check2 = screen.getByRole('checkbox', {
            name: 'Seleccionar dos.pdf, sin clustering',
        })

        await user.click(check1)
        await user.click(check2)
        expect(screen.getByRole('button', { name: 'Descargar todo (2)' })).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()

        await user.click(check1)
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        await user.click(check1)
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
    })

    it('con una sola fila abre el modal, descarga y muestra el aviso de éxito', async () => {
        const user = userEvent.setup()
        const { downloads } = setup()
        render(<HistoryPage />)

        await user.click(
            screen.getByRole('button', { name: 'Descargar resultados de uno.pdf (con clustering)' }),
        )
        expect(screen.getByRole('dialog', { name: 'Descargar resultados' })).toBeInTheDocument()
        expect(downloads.download).not.toHaveBeenCalled()
        await user.click(screen.getByRole('button', { name: 'Descargar ZIP' }))

        await waitFor(() => expect(downloads.download).toHaveBeenCalledWith([r1], ALL))
        expect(await screen.findByText('Descarga iniciada: resultados.zip')).toBeInTheDocument()

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        const alert = screen.getByRole('alert')
        await user.click(within(alert).getByRole('button'))
        await waitFor(() =>
            expect(screen.queryByText('Descarga iniciada: resultados.zip')).not.toBeInTheDocument(),
        )
    })

    it('oculta el aviso de descarga cuando vence el tiempo automático', async () => {
        vi.useFakeTimers()
        try {
            setup()
            render(<HistoryPage />)

            fireEvent.click(
                screen.getByRole('button', { name: 'Descargar resultados de uno.pdf (con clustering)' }),
            )
            fireEvent.click(screen.getByRole('button', { name: 'Descargar ZIP' }))
            await act(async () => {
                await Promise.resolve()
            })
            expect(screen.getByText('Descarga iniciada: resultados.zip')).toBeInTheDocument()

            await act(async () => {
                await vi.advanceTimersByTimeAsync(5000)
            })
            expect(
                screen.queryByText('Descarga iniciada: resultados.zip'),
            ).not.toBeInTheDocument()
        } finally {
            vi.useRealTimers()
        }
    })

    it('si la descarga falla, el error se ve en el modal y no hay aviso', async () => {
        const user = userEvent.setup()
        setup({
            downloads: {
                download: vi.fn().mockResolvedValue({ ok: false, reason: 'error', error: new Error('x') }),
            },
        })
        render(<HistoryPage />)

        await user.click(
            screen.getByRole('button', { name: 'Descargar resultados de uno.pdf (con clustering)' }),
        )
        await user.click(screen.getByRole('button', { name: 'Descargar ZIP' }))
        const dialog = screen.getByRole('dialog')
        expect(await within(dialog).findByRole('alert')).toHaveTextContent('No se pudo preparar la descarga')
        expect(screen.queryByText(/Descarga iniciada/)).not.toBeInTheDocument()
    })

    it('con varias filas seleccionadas descarga la selección desde el modal', async () => {
        const user = userEvent.setup()
        const { downloads } = setup()
        render(<HistoryPage />)

        await user.click(
            screen.getByRole('checkbox', { name: 'Seleccionar uno.pdf, con clustering' }),
        )
        await user.click(
            screen.getByRole('checkbox', { name: 'Seleccionar dos.pdf, sin clustering' }),
        )
        const openDialog = async () =>
            user.click(
                screen.getAllByRole('button', {
                    name: 'Descargar resultados de las 2 generaciones seleccionadas',
                })[0],
            )
        await openDialog()
        expect(
            screen.getByRole('dialog', { name: 'Descargar resultados de 2 generaciones' }),
        ).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(downloads.download).not.toHaveBeenCalled()

        await openDialog()
        await user.click(screen.getByRole('button', { name: 'Descargar ZIP' }))
        await waitFor(() => expect(downloads.download).toHaveBeenCalledWith([r1, r2], ALL))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('con filtros activos limpia filtros, ordena y pagina a través del query', async () => {
        const user = userEvent.setup()
        const { query } = setup({
            query: {
                filters: { query: 'doc', status: 'failed', clustering: 'yes' },
                hasActiveFilters: true,
                totalCount: 7,
            },
        })
        render(<HistoryPage />)

        expect(screen.getByLabelText('Buscar por nombre del documento')).toHaveValue('doc')

        await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
        expect(query.clearFilters).toHaveBeenCalledTimes(1)

        await user.click(screen.getByText('Documento'))
        expect(query.changeSort).toHaveBeenCalledWith('documentName')

        await user.click(screen.getByRole('button', { name: 'Página siguiente' }))
        expect(query.setPage).toHaveBeenCalledWith(1)
    })
})

describe('HistoryPage: seleccionar, descargar y eliminar todo', () => {
    const r3 = record({ id: 'c', documentName: 'tres.pdf' })
    const header = () =>
        screen.getByRole<HTMLInputElement>('checkbox', { name: /^(S|Des)eleccionar todas las generaciones$/ })

    it('la cabecera selecciona todas las páginas y conserva lo marcado fuera del filtro', () => {
        const { query } = setup({ records: [r1, r2, r3] })
        const { rerender } = render(<HistoryPage />)

        fireEvent.click(header())
        expect(screen.getByRole('button', { name: 'Descargar todo (3)' })).toBeInTheDocument()
        expect(header()).toBeChecked()

        mocks.useHistoryQuery.mockReturnValue({ ...query, rows: [r2, r3], filteredRows: [r2, r3], totalCount: 2 })
        rerender(<HistoryPage />)
        expect(header()).toBeChecked()
        fireEvent.click(header())
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(header().indeterminate).toBe(false)
    })

    it('«Descargar todo» confirma con lo seleccionado y con 1 seleccionado no aparece', async () => {
        const user = userEvent.setup()
        const { downloads } = setup({ records: [r1, r2, r3] })
        render(<HistoryPage />)

        fireEvent.click(header())
        await user.click(screen.getByRole('button', { name: 'Descargar todo (3)' }))
        await user.click(screen.getByRole('button', { name: 'Descargar ZIP' }))
        await waitFor(() => expect(downloads.download).toHaveBeenCalledWith([r1, r2, r3], ALL))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        await user.click(
            screen.getByRole('checkbox', { name: 'Seleccionar uno.pdf, con clustering' }),
        )
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        await user.click(
            screen.getByRole('button', { name: 'Descargar resultados de uno.pdf (con clustering)' }),
        )
        expect(screen.getByRole('dialog', { name: 'Descargar resultados' })).toBeInTheDocument()
    })

    it('«Eliminar todo» con fallo parcial informa, conserva las fallidas y permite reintentar', async () => {
        const user = userEvent.setup()
        const { executions } = setup({ records: [r1, r2, r3] })
        executions.remove.mockResolvedValueOnce({
            deletedIds: ['a'],
            failures: [
                { record: r2, error: new ApiError(409, 'GENERATION_CONFLICT', 'x') },
                { record: r3, error: new ApiError(0, 'NETWORK_ERROR', 'x') },
            ],
        })
        render(<HistoryPage />)

        fireEvent.click(header())
        await user.click(screen.getByRole('button', { name: 'Eliminar todo (3)' }))
        await user.click(screen.getByRole('button', { name: 'Eliminar (3)' }))
        expect(executions.remove).toHaveBeenCalledWith([r1, r2, r3])
        expect(
            await screen.findByText(
                'Se eliminaron 1 de 3. No se pudieron eliminar 2 generaciones: «dos.pdf» (La generación sigue en curso y no se puede eliminar), «tres.pdf» (No se pudo conectar con el servidor).',
            ),
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Descargar todo (2)', hidden: true })).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Eliminar (2)' }))
        expect(executions.remove).toHaveBeenLastCalledWith([r2, r3])
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
    })

    it('usa el singular cuando solo falla una y un mensaje breve cuando era la única', async () => {
        const user = userEvent.setup()
        const { executions } = setup()
        executions.remove.mockResolvedValue({
            deletedIds: [],
            failures: [{ record: r2, error: new ApiError(409, 'GENERATION_CONFLICT', 'x') }],
        })
        render(<HistoryPage />)

        fireEvent.click(header())
        await user.click(screen.getByRole('button', { name: 'Eliminar todo (2)' }))
        await user.click(screen.getByRole('button', { name: 'Eliminar (2)' }))
        expect(
            await screen.findByText(/^Se eliminaron 1 de 2\. No se pudo eliminar 1 generación: «dos\.pdf»/),
        ).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Eliminar' }))
        expect(
            await screen.findByText('La generación sigue en curso y no se puede eliminar.'),
        ).toBeInTheDocument()
    })
})

describe('HistoryPage: actualizar', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })
    afterEach(() => {
        vi.useRealTimers()
    })
    const bar = () => screen.queryByRole('progressbar', { name: 'Actualizando generaciones' })

    it('recarga una vez, anima 400 ms como mínimo y conserva la selección', () => {
        const { executions } = setup()
        render(<HistoryPage />)
        fireEvent.click(screen.getByRole('checkbox', { name: 'Seleccionar uno.pdf, con clustering' }))

        fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }))
        expect(executions.reload).toHaveBeenCalledTimes(1)
        expect(screen.getByRole('button', { name: 'Actualizando…' })).toBeDisabled()
        expect(bar()).toBeInTheDocument()

        act(() => void vi.advanceTimersByTime(399))
        expect(bar()).toBeInTheDocument()
        act(() => void vi.advanceTimersByTime(1))
        expect(screen.getByRole('button', { name: 'Actualizar' })).toBeEnabled()
        expect(bar()).not.toBeInTheDocument()
        expect(executions.reload).toHaveBeenCalledTimes(1)
        expect(screen.getByRole('checkbox', { name: 'Seleccionar uno.pdf, con clustering' })).toBeChecked()
    })
})

describe('HistoryPage: generaciones en curso', () => {
    const active = record({ id: 'x', documentName: 'activa.pdf', status: 'in_progress' })
    const CANCEL = 'Cancelar la generación de activa.pdf (con clustering)'
    const cancelGeneration = vi.spyOn(generationService, 'cancelGeneration')

    beforeEach(() => {
        cancelGeneration.mockReset()
    })

    const openCancel = async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(screen.getByRole('button', { name: CANCEL }))
        return screen.findByRole('dialog', { name: '¿Cancelar esta generación?' })
    }

    it('confirma la cancelación con el nombre del documento, avisa y recarga', async () => {
        const user = userEvent.setup()
        const { executions } = setup({ records: [active, r1] })
        cancelGeneration.mockResolvedValue({} as Awaited<ReturnType<typeof generationService.cancelGeneration>>)
        render(<HistoryPage />)

        let dialog = await openCancel(user)
        expect(within(dialog).getByText('activa.pdf')).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Volver' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(cancelGeneration).not.toHaveBeenCalled()

        dialog = await openCancel(user)
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar generación' }))
        expect(
            await screen.findByText(
                'Cancelación solicitada. La generación se detendrá al terminar la etapa o llamada en curso.',
            ),
        ).toBeInTheDocument()
        expect(cancelGeneration).toHaveBeenCalledWith('x')
        expect(executions.reload).toHaveBeenCalledTimes(1)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        // La recarga tras cancelar no es manual: no anima.
        expect(screen.getByRole('button', { name: 'Actualizar' })).toBeEnabled()
    })

    it.each([
        [409, 'GENERATION_NOT_ACTIVE'],
        [404, 'GENERATION_NOT_FOUND'],
    ])('si ya no está en curso (%i %s) avisa y recarga', async (status, code) => {
        const user = userEvent.setup()
        const { executions } = setup({ records: [active] })
        cancelGeneration.mockRejectedValue(new ApiError(status, code, 'x'))
        render(<HistoryPage />)

        const dialog = await openCancel(user)
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar generación' }))
        const notice = await screen.findByText('La generación ya no está en curso.')
        expect(notice.closest('.MuiAlert-root')).toHaveClass('MuiAlert-colorWarning')
        expect(executions.reload).toHaveBeenCalledTimes(1)
    })

    it('si la cancelación falla, el diálogo queda con el error y no recarga', async () => {
        const user = userEvent.setup()
        const { executions } = setup({ records: [active] })
        cancelGeneration.mockRejectedValue(new ApiError(500, 'INTERNAL', 'x'))
        render(<HistoryPage />)

        const dialog = await openCancel(user)
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar generación' }))
        expect(await within(dialog).findByText('No se pudo cancelar. Inténtalo nuevamente.')).toBeInTheDocument()
        expect(executions.reload).not.toHaveBeenCalled()
    })

    const selectAll = () =>
        fireEvent.click(screen.getByRole('checkbox', { name: 'Seleccionar todas las generaciones' }))

    it.each([
        [[active, r1, r2], [r1, r2], 'Eliminar (2)', '2 generaciones eliminadas. 1 en curso no se eliminó.'],
        [
            [active, { ...active, id: 'z' }, r1],
            [r1],
            'Eliminar',
            'Generación eliminada. 2 en curso no se eliminaron.',
        ],
    ])('«Eliminar todo» omite las activas e informa cuántas (%#)', async (records, deleted, confirm, message) => {
        const user = userEvent.setup()
        const { executions } = setup({ records })
        render(<HistoryPage />)

        selectAll()
        await user.click(screen.getByRole('button', { name: `Eliminar todo (${records.length})` }))
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: confirm }))
        expect(await screen.findByText(message)).toBeInTheDocument()
        expect(executions.remove).toHaveBeenCalledWith(deleted)
    })

    it('«Eliminar todo» queda deshabilitado si todas las seleccionadas están en curso', () => {
        setup({ records: [active, { ...active, id: 'z' }] })
        render(<HistoryPage />)
        selectAll()
        expect(screen.getByRole('button', { name: 'Eliminar todo (2)' })).toBeDisabled()
    })

    it('el filtro «Estado» no ofrece «En espera»', async () => {
        const user = userEvent.setup()
        setup()
        render(<HistoryPage />)
        await user.click(screen.getByRole('combobox', { name: 'Estado' }))
        expect(await screen.findByRole('option', { name: 'En ejecución' })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'En espera' })).not.toBeInTheDocument()
    })
})
