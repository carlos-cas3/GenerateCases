import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { Generation } from '../types'

const mocks = vi.hoisted(() => ({
    reload: vi.fn(),
    cancelGeneration: vi.fn(),
    deleteGeneration: vi.fn(),
    download: vi.fn(),
    list: {
        generations: [] as Generation[],
        /** Sin valor, el servidor no tiene más que las cargadas. */
        total: undefined as number | undefined,
        isLoading: false,
        isFetching: false,
        error: undefined as string | undefined,
    },
}))

vi.mock('../hooks/useGenerationList', () => ({
    useGenerationList: () => ({
        generations: mocks.list.generations,
        total: mocks.list.total ?? mocks.list.generations.length,
        isLoading: mocks.list.isLoading,
        isFetching: mocks.list.isFetching,
        error: mocks.list.error,
        reload: mocks.reload,
    }),
}))

vi.mock('../hooks/useGenerationDownload', () => ({
    useGenerationDownload: () => ({ download: mocks.download, isDownloading: false }),
}))

vi.mock('../services/generationService', () => ({
    generationService: {
        cancelGeneration: mocks.cancelGeneration,
        deleteGeneration: mocks.deleteGeneration,
    },
}))

import { HIGHLIGHT_MS } from '../utils/generationTableContext'
import { TABLE_RETURN_KEY } from '../utils/generationTableReturn'
import { GenerationsPage } from './GenerationsPage'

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

const makeMany = (count: number) =>
    Array.from({ length: count }, (_, index) =>
        makeGeneration(`gen-${index + 1}`, { documentName: `gen-${index + 1}.pdf` }),
    )

const closeSnackbar = async (user: ReturnType<typeof userEvent.setup>, message: string) => {
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const alert = screen.getByText(message).closest('.MuiAlert-root') as HTMLElement
    await user.click(within(alert).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByText(message)).not.toBeInTheDocument())
}

describe('GenerationsPage: abrir un pipeline y volver a la misma vista', () => {
    const scroll = vi.fn()
    const row = (id: string) => document.querySelector(`[data-row-id="${id}"]`) as HTMLElement
    const isHighlighted = (id: string) => getComputedStyle(row(id)).animation.includes(`${HIGHLIGHT_MS / 1000}s`)
    const saveReturn = (value: object) =>
        sessionStorage.setItem(
            TABLE_RETURN_KEY,
            JSON.stringify({ filters: { query: '', status: 'all' }, pageSize: 5, page: 0, ...value }),
        )
    const search = () => screen.getByLabelText('Buscar por nombre del documento')

    beforeEach(() => {
        sessionStorage.clear()
        scroll.mockReset()
        Element.prototype.scrollIntoView = scroll
        mocks.list.generations = makeMany(12)
        mocks.list.isLoading = false
        mocks.list.isFetching = false
        mocks.list.error = undefined
        mocks.list.total = undefined
    })
    afterEach(() => {
        vi.useRealTimers()
        Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    })

    it('la foto lleva solo lo filtrado, en el orden de la tabla y con la página de la fila', async () => {
        const user = userEvent.setup()
        const onOpenExecution = vi.fn()
        // Fechas crecientes: la tabla las ordena de la más reciente (a7) a la más antigua (a1).
        const matching = Array.from({ length: 7 }, (_, index) =>
            makeGeneration(`a${index + 1}`, { createdAt: `2026-01-0${index + 1}T10:00:00Z` }),
        )
        mocks.list.generations = [makeGeneration('otro'), ...matching]
        render(<GenerationsPage onOpenExecution={onOpenExecution} />)

        await user.type(search(), 'a')
        await user.click(screen.getByRole('button', { name: 'Ir a la página siguiente' }))
        await user.click(screen.getByRole('button', { name: `Ver pipeline de ${rowLabel(matching[1])}` }))

        const [id, context] = onOpenExecution.mock.calls[0]
        expect(id).toBe('a2')
        expect(context).toMatchObject({ filters: { query: 'a', status: 'all' }, pageSize: 5, page: 1 })
        expect(context.rows.map((item: { id: string }) => item.id)).toEqual([
            'a7', 'a6', 'a5', 'a4', 'a3', 'a2', 'a1',
        ])
    })

    it('restaura filtros, tamaño y página, resalta la fila y consume la vuelta', () => {
        saveReturn({ filters: { query: 'gen', status: 'completed' }, pageSize: 10, highlightId: 'gen-11' })
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        expect(search()).toHaveValue('gen')
        expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveTextContent('Completadas')
        // La página guardada era la 0: con los datos vivos, la fila está en la segunda.
        expect(screen.getByText('11–12 de 12')).toBeInTheDocument()
        expect(isHighlighted('gen-11')).toBe(true)
        expect(isHighlighted('gen-12')).toBe(false)
        expect(scroll).toHaveBeenCalledTimes(1)
        expect(sessionStorage.getItem(TABLE_RETURN_KEY)).toBeNull()
    })

    it('espera a que carguen los datos para resaltar', () => {
        vi.useFakeTimers()
        saveReturn({ page: 1, highlightId: 'gen-7' })
        mocks.list.isLoading = true
        mocks.list.generations = []
        const { rerender } = render(<GenerationsPage onOpenExecution={vi.fn()} />)
        act(() => vi.advanceTimersByTime(HIGHLIGHT_MS * 2))
        expect(scroll).not.toHaveBeenCalled()

        mocks.list.isLoading = false
        mocks.list.generations = makeMany(12)
        rerender(<GenerationsPage onOpenExecution={vi.fn()} />)
        expect(isHighlighted('gen-7')).toBe(true)
        expect(scroll).toHaveBeenCalledTimes(1)
    })

    it.each([
        ['ya no existe', { page: 1, highlightId: 'borrada' }, '6–10 de 12'],
        ['no cumple el filtro', { filters: { query: 'gen-1', status: 'all' }, highlightId: 'gen-2' }, '1–4 de 4'],
        ['dejó la página de respaldo fuera de rango', { page: 9, highlightId: 'borrada' }, '11–12 de 12'],
    ])('si la fila %s, queda la página de respaldo sin resalte', (_name, value, range) => {
        saveReturn(value)
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        expect(screen.getByText(range)).toBeInTheDocument()
        expect(document.querySelectorAll('[data-row-id]').length).toBeGreaterThan(0)
        for (const { dataset } of document.querySelectorAll<HTMLElement>('[data-row-id]')) {
            expect(isHighlighted(dataset.rowId as string)).toBe(false)
        }
        expect(scroll).not.toHaveBeenCalled()
    })

    it('el resalte desaparece solo y la página se mantiene', () => {
        vi.useFakeTimers()
        saveReturn({ highlightId: 'gen-7' })
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        act(() => vi.advanceTimersByTime(HIGHLIGHT_MS - 1))
        expect(isHighlighted('gen-7')).toBe(true)
        act(() => vi.advanceTimersByTime(1))
        expect(isHighlighted('gen-7')).toBe(false)
        expect(screen.getByText('6–10 de 12')).toBeInTheDocument()
    })

    it('cambiar búsqueda, página o tamaño quita el resalte de inmediato', () => {
        const actions: [() => void, string][] = [
            [() => fireEvent.change(search(), { target: { value: 'gen-7' } }), '1–1 de 1'],
            [() => fireEvent.click(screen.getByRole('button', { name: 'Ir a la página anterior' })), '1–5 de 12'],
            [
                () => {
                    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Filas por página/ }))
                    fireEvent.click(screen.getByRole('option', { name: '10' }))
                },
                '1–10 de 12',
            ],
        ]
        for (const [action, range] of actions) {
            saveReturn({ highlightId: 'gen-7' })
            const { unmount } = render(<GenerationsPage onOpenExecution={vi.fn()} />)
            expect(isHighlighted('gen-7')).toBe(true)
            action()
            expect(screen.getByText(range)).toBeInTheDocument()
            if (row('gen-7')) expect(isHighlighted('gen-7')).toBe(false)
            unmount()
        }
    })

    it('sin vuelta pendiente abre por defecto', () => {
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        expect(search()).toHaveValue('')
        expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveTextContent('Todas')
        expect(screen.getByText('1–5 de 12')).toBeInTheDocument()
        expect(isHighlighted('gen-1')).toBe(false)
        expect(scroll).not.toHaveBeenCalled()
    })
})

describe('GenerationsPage: carga y filtros', () => {
    beforeEach(() => {
        mocks.reload.mockReset()
        mocks.cancelGeneration.mockReset()
        mocks.deleteGeneration.mockReset()
        mocks.download.mockReset()
        mocks.download.mockResolvedValue({ ok: true, fileName: 'archivo.zip' })
        mocks.list.generations = []
        mocks.list.isLoading = false
        mocks.list.isFetching = false
        mocks.list.error = undefined
        mocks.list.total = undefined
    })

    it('avisa del tope solo si el servidor tiene más de las cargadas, también al filtrar', async () => {
        const user = userEvent.setup()
        mocks.list.generations = [makeGeneration('g1'), makeGeneration('g2')]
        const { rerender } = render(<GenerationsPage onOpenExecution={vi.fn()} />)
        expect(screen.queryByText(/Mostrando las/)).not.toBeInTheDocument()

        mocks.list.total = 5
        rerender(<GenerationsPage onOpenExecution={vi.fn()} />)
        const notice = /Mostrando las 2 más recientes de 5 generaciones\./
        expect(screen.getByText(notice)).toBeInTheDocument()
        await user.type(screen.getByLabelText('Buscar por nombre del documento'), 'g1')
        expect(screen.queryByText('g2.pdf')).not.toBeInTheDocument()
        expect(screen.getByText(notice)).toBeInTheDocument()
    })

    it('muestra el encabezado, la lista y abre el pipeline', async () => {
        const user = userEvent.setup()
        const onOpenExecution = vi.fn()
        const first = makeGeneration('g1', { documentName: 'informe.pdf' })
        const second = makeGeneration('g2', { status: 'in_progress', documentName: 'reservas.docx' })
        mocks.list.generations = [first, second]
        render(<GenerationsPage onOpenExecution={onOpenExecution} />)

        expect(screen.getByRole('heading', { name: 'Historial de generaciones' })).toBeInTheDocument()
        expect(screen.getByLabelText('Buscar por nombre del documento')).toHaveAttribute(
            'placeholder',
            'Ej.: historias_usuario',
        )
        expect(screen.getByRole('combobox', { name: 'Estado' })).toBeInTheDocument()
        expect(screen.getByText('informe.pdf')).toBeInTheDocument()
        expect(screen.getByText('reservas.docx')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeDisabled()

        await user.click(screen.getByRole('button', { name: `Ver pipeline de ${rowLabel(first)}` }))
        expect(onOpenExecution).toHaveBeenCalledWith('g1', {
            rows: [
                { id: 'g1', documentName: 'informe.pdf', createdAt: '2026-01-15T10:30:00Z' },
                { id: 'g2', documentName: 'reservas.docx', createdAt: '2026-01-15T10:30:00Z' },
            ],
            filters: { query: '', status: 'all' },
            pageSize: 5,
            page: 0,
        })
    })

    it('muestra el esqueleto de carga y deshabilita Actualizar mientras consulta', () => {
        mocks.list.isLoading = true
        mocks.list.isFetching = true
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        expect(screen.getByRole('table', { name: 'Generaciones' })).toHaveAttribute('aria-busy', 'true')
        expect(screen.getByRole('button', { name: 'Actualizar' })).toBeDisabled()
    })

    it('muestra el error de carga y reintenta', async () => {
        const user = userEvent.setup()
        mocks.list.error = 'No se pudo cargar la lista de generaciones.'
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        expect(screen.getByText('No se pudo cargar la lista de generaciones.')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(mocks.reload).toHaveBeenCalledTimes(1)
    })

    it('«Estado» no ofrece «En espera» y «En ejecución» sigue filtrando', async () => {
        const user = userEvent.setup()
        mocks.list.generations = [
            makeGeneration('g1', { documentName: 'informe.pdf' }),
            makeGeneration('g2', { documentName: 'reservas.docx', status: 'in_progress' }),
        ]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(screen.getByRole('combobox', { name: 'Estado' }))
        const options = await screen.findAllByRole('option')
        expect(options.map((option) => option.textContent)).toEqual([
            'Todas',
            'En ejecución',
            'Completadas',
            'Fallidas',
            'Canceladas',
        ])
        await user.click(screen.getByRole('option', { name: 'En ejecución' }))
        expect(screen.getByText('reservas.docx')).toBeInTheDocument()
        expect(screen.queryByText('informe.pdf')).not.toBeInTheDocument()
    })

    it('filtra por texto y estado y limpia los filtros', async () => {
        const user = userEvent.setup()
        mocks.list.generations = [
            makeGeneration('g1', { documentName: 'informe.pdf' }),
            makeGeneration('g2', { documentName: 'reservas.docx', status: 'in_progress' }),
            makeGeneration('g3', { documentName: 'reservas-2.docx' }),
        ]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        const search = screen.getByLabelText('Buscar por nombre del documento')
        await user.type(search, 'reservas')
        expect(screen.queryByText('informe.pdf')).not.toBeInTheDocument()
        expect(screen.getByText('reservas.docx')).toBeInTheDocument()
        expect(screen.getByText('reservas-2.docx')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
        expect(search).toHaveValue('')
        expect(screen.getByText('informe.pdf')).toBeInTheDocument()

        await user.click(screen.getByRole('combobox', { name: 'Estado' }))
        await user.click(await screen.findByRole('option', { name: 'Completadas' }))
        expect(screen.queryByText('reservas.docx')).not.toBeInTheDocument()
        expect(screen.getByText('informe.pdf')).toBeInTheDocument()
        expect(screen.getByText('reservas-2.docx')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
        expect(screen.getByText('reservas.docx')).toBeInTheDocument()
    })

    it('«Limpiar filtros» está siempre en la barra y solo se habilita con filtros activos', async () => {
        const user = userEvent.setup()
        mocks.list.generations = [makeGeneration('g1', { documentName: 'informe.pdf' })]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        const bar = screen.getByRole('search', { name: 'Filtros de generaciones' })
        const clear = within(bar).getByRole('button', { name: 'Limpiar filtros' })
        const search = within(bar).getByLabelText('Buscar por nombre del documento')
        expect(clear).toBeDisabled()

        await user.type(search, 'informe')
        expect(clear).toBeEnabled()
        await user.click(clear)
        expect(search).toHaveValue('')
        expect(clear).toBeDisabled()

        await user.click(within(bar).getByRole('combobox', { name: 'Estado' }))
        await user.click(await screen.findByRole('option', { name: 'Completadas' }))
        expect(clear).toBeEnabled()
        await user.click(clear)
        expect(clear).toBeDisabled()
    })

    it('muestra el vacío con filtros activos y limpia desde la tarjeta', async () => {
        const user = userEvent.setup()
        mocks.list.generations = [makeGeneration('g1', { documentName: 'informe.pdf' })]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.type(screen.getByLabelText('Buscar por nombre del documento'), 'inexistente')
        expect(
            screen.getByText('No se encontraron generaciones con los filtros aplicados.'),
        ).toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: 'Limpiar filtros' })).toHaveLength(2) // barra y vacío
        const status = screen.getByRole('status')
        await user.click(within(status).getByRole('button', { name: 'Limpiar filtros' }))
        expect(screen.getByText('informe.pdf')).toBeInTheDocument()
        expect(screen.getByLabelText('Buscar por nombre del documento')).toHaveValue('')
    })

    it('pagina, reinicia la página al filtrar y cambia el tamaño de página', async () => {
        const user = userEvent.setup()
        mocks.list.generations = makeMany(7)
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        expect(screen.getAllByRole('checkbox', { name: /^Seleccionar gen-/ })).toHaveLength(5)
        expect(screen.getByText('1–5 de 7')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Ir a la página siguiente' }))
        expect(screen.getAllByRole('checkbox', { name: /^Seleccionar gen-/ })).toHaveLength(2)
        expect(screen.getByText('6–7 de 7')).toBeInTheDocument()

        await user.type(screen.getByLabelText('Buscar por nombre del documento'), 'gen')
        expect(screen.getAllByRole('checkbox', { name: /^Seleccionar gen-/ })).toHaveLength(5)
        expect(screen.getByText('1–5 de 7')).toBeInTheDocument()

        await user.click(screen.getByRole('combobox', { name: 'Filas por página' }))
        await user.click(await screen.findByRole('option', { name: '10' }))
        expect(screen.getAllByRole('checkbox', { name: /^Seleccionar gen-/ })).toHaveLength(7)
        expect(screen.getByText('1–7 de 7')).toBeInTheDocument()
    })
})

describe('GenerationsPage: selección y descarga', () => {
    beforeEach(() => {
        mocks.reload.mockReset()
        mocks.cancelGeneration.mockReset()
        mocks.deleteGeneration.mockReset()
        mocks.download.mockReset()
        mocks.download.mockResolvedValue({ ok: true, fileName: 'archivo.zip' })
        mocks.list.generations = []
        mocks.list.isLoading = false
        mocks.list.isFetching = false
        mocks.list.error = undefined
    })

    it('selecciona filas, conserva la selección al filtrar y descarga una o varias', async () => {
        const user = userEvent.setup()
        const first = makeGeneration('g1', { documentName: 'informe.pdf' })
        const second = makeGeneration('g2', { documentName: 'reservas.docx' })
        mocks.list.generations = [first, second]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(first)}` }))
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()

        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(first)}` }))
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(first)}` }))

        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(second)}` }))
        expect(screen.getByRole('button', { name: 'Descargar todo (2)' })).toBeInTheDocument()

        await user.type(screen.getByLabelText('Buscar por nombre del documento'), 'informe')
        expect(screen.getByRole('button', { name: 'Descargar todo (2)' })).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))

        const batchDownload = screen.getAllByRole('button', {
            name: 'Descargar las 2 generaciones seleccionadas',
        })
        await user.click(batchDownload[0])
        let dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText('Descargar 2 generaciones')).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()

        await user.click(
            screen.getByRole('button', {
                name: `Descargar configuración y resultados de ${rowLabel(first)}`,
            }),
        )
        dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText('Descargar generación')).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Descargar ZIP' }))
        await waitFor(() =>
            expect(screen.getByText('Descarga iniciada: archivo.zip')).toBeInTheDocument(),
        )
        expect(mocks.download).toHaveBeenCalledWith([first], ['config'])
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        await closeSnackbar(user, 'Descarga iniciada: archivo.zip')
    })
})

describe('GenerationsPage: cancelación', () => {
    beforeEach(() => {
        mocks.reload.mockReset()
        mocks.cancelGeneration.mockReset()
        mocks.deleteGeneration.mockReset()
        mocks.download.mockReset()
        mocks.list.generations = []
        mocks.list.isLoading = false
        mocks.list.isFetching = false
        mocks.list.error = undefined
    })

    it('abre el diálogo, permite volver y confirma la cancelación con aviso', async () => {
        const user = userEvent.setup()
        const active = makeGeneration('g1', { documentName: 'activa.pdf', status: 'in_progress' })
        mocks.list.generations = [active]
        mocks.cancelGeneration.mockResolvedValue(active)
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        const cancelLabel = `Cancelar la generación de ${rowLabel(active)}`
        await user.click(screen.getByRole('button', { name: cancelLabel }))
        let dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText('¿Cancelar esta generación?')).toBeInTheDocument()
        expect(within(dialog).getByText('activa.pdf')).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Volver' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(mocks.cancelGeneration).not.toHaveBeenCalled()

        await user.click(screen.getByRole('button', { name: cancelLabel }))
        dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar generación' }))
        await waitFor(() =>
            expect(
                screen.getByText(
                    'Cancelación solicitada. La generación se detendrá al terminar la etapa o llamada en curso.',
                ),
            ).toBeInTheDocument(),
        )
        expect(mocks.cancelGeneration).toHaveBeenCalledWith('g1')
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        await closeSnackbar(
            user,
            'Cancelación solicitada. La generación se detendrá al terminar la etapa o llamada en curso.',
        )
    })

    it('muestra advertencia si la generación ya no está en curso', async () => {
        const user = userEvent.setup()
        const active = makeGeneration('g1', { documentName: 'activa.pdf', status: 'in_progress' })
        mocks.list.generations = [active]
        mocks.cancelGeneration.mockRejectedValue(new ApiError(409, 'GENERATION_NOT_ACTIVE', 'x'))
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(
            screen.getByRole('button', { name: `Cancelar la generación de ${rowLabel(active)}` }),
        )
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar generación' }))
        await waitFor(() =>
            expect(screen.getByText('La generación ya no está en curso.')).toBeInTheDocument(),
        )
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        await closeSnackbar(user, 'La generación ya no está en curso.')
    })

    it('muestra el error en el diálogo si la cancelación falla', async () => {
        const user = userEvent.setup()
        const active = makeGeneration('g1', { documentName: 'activa.pdf', status: 'in_progress' })
        mocks.list.generations = [active]
        mocks.cancelGeneration.mockRejectedValue(new Error('red'))
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(
            screen.getByRole('button', { name: `Cancelar la generación de ${rowLabel(active)}` }),
        )
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar generación' }))
        await waitFor(() =>
            expect(
                within(dialog).getByText('No se pudo cancelar. Inténtalo nuevamente.'),
            ).toBeInTheDocument(),
        )
        await user.click(within(dialog).getByRole('button', { name: 'Volver' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(mocks.reload).not.toHaveBeenCalled()
    })
})

describe('GenerationsPage: eliminación', () => {
    beforeEach(() => {
        mocks.reload.mockReset()
        mocks.cancelGeneration.mockReset()
        mocks.deleteGeneration.mockReset()
        mocks.download.mockReset()
        mocks.list.generations = []
        mocks.list.isLoading = false
        mocks.list.isFetching = false
        mocks.list.error = undefined
    })

    it('cancela sin borrar y elimina una generación confirmada limpiando la selección', async () => {
        const user = userEvent.setup()
        const generation = makeGeneration('g1', { documentName: 'informe.pdf' })
        mocks.list.generations = [generation]
        mocks.deleteGeneration.mockResolvedValue(undefined)
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(generation)}` }))
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()

        const deleteLabel = `Eliminar la generación de ${rowLabel(generation)}`
        await user.click(screen.getByRole('button', { name: deleteLabel }))
        let dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText('Eliminar generación')).toBeInTheDocument()
        expect(within(dialog).getByText(/«informe\.pdf»/)).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(mocks.deleteGeneration).not.toHaveBeenCalled()

        await user.click(screen.getByRole('button', { name: deleteLabel }))
        dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }))
        await waitFor(() => expect(screen.getByText('Generación eliminada.')).toBeInTheDocument())
        expect(mocks.deleteGeneration).toHaveBeenCalledWith('g1')
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        await closeSnackbar(user, 'Generación eliminada.')
    })

    it('elimina varias generaciones seleccionadas con mensaje plural', async () => {
        const user = userEvent.setup()
        const first = makeGeneration('g1', { documentName: 'uno.pdf' })
        const second = makeGeneration('g2', { documentName: 'dos.pdf' })
        mocks.list.generations = [first, second]
        mocks.deleteGeneration.mockResolvedValue(undefined)
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(first)}` }))
        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(second)}` }))
        const batchDelete = screen.getAllByRole('button', {
            name: 'Eliminar las 2 generaciones seleccionadas',
        })
        await user.click(batchDelete[0])
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText('Eliminar generaciones')).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Eliminar (2)' }))
        await waitFor(() =>
            expect(screen.getByText('2 generaciones eliminadas.')).toBeInTheDocument(),
        )
        expect(mocks.deleteGeneration).toHaveBeenCalledTimes(2)
        expect(mocks.deleteGeneration).toHaveBeenNthCalledWith(1, 'g1')
        expect(mocks.deleteGeneration).toHaveBeenNthCalledWith(2, 'g2')
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        await closeSnackbar(user, '2 generaciones eliminadas.')
    })

    it('trata un 404 como generación ya eliminada', async () => {
        const user = userEvent.setup()
        const generation = makeGeneration('g1', { documentName: 'informe.pdf' })
        mocks.list.generations = [generation]
        mocks.deleteGeneration.mockRejectedValue(new ApiError(404, 'GENERATION_NOT_FOUND', 'x'))
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(
            screen.getByRole('button', { name: `Eliminar la generación de ${rowLabel(generation)}` }),
        )
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }))
        await waitFor(() => expect(screen.getByText('Generación eliminada.')).toBeInTheDocument())
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        fireEvent.keyDown(document, { key: 'Escape' })
        await waitFor(() =>
            expect(screen.queryByText('Generación eliminada.')).not.toBeInTheDocument(),
        )
    })

    it('muestra los motivos de fallo y reintenta hasta eliminar', async () => {
        const user = userEvent.setup()
        const generation = makeGeneration('g1', { documentName: 'informe.pdf' })
        mocks.list.generations = [generation]
        mocks.deleteGeneration
            .mockRejectedValueOnce(new ApiError(409, 'GENERATION_CONFLICT', 'x'))
            .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'x'))
            .mockRejectedValueOnce(new Error('raro'))
            .mockResolvedValueOnce(undefined)
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(
            screen.getByRole('button', { name: `Eliminar la generación de ${rowLabel(generation)}` }),
        )
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }))
        await waitFor(() =>
            expect(
                within(dialog).getByText('La generación sigue en curso y no se puede eliminar.'),
            ).toBeInTheDocument(),
        )

        await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }))
        await waitFor(() =>
            expect(
                within(dialog).getByText('No se pudo conectar con el servidor.'),
            ).toBeInTheDocument(),
        )

        await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }))
        await waitFor(() =>
            expect(
                within(dialog).getByText('No se pudo eliminar. Inténtalo nuevamente.'),
            ).toBeInTheDocument(),
        )

        await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }))
        await waitFor(() => expect(screen.getByText('Generación eliminada.')).toBeInTheDocument())
        expect(mocks.deleteGeneration).toHaveBeenCalledTimes(4)
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        await closeSnackbar(user, 'Generación eliminada.')
    })

    it('en un borrado parcial conserva las fallidas y reintenta solo esas', async () => {
        const user = userEvent.setup()
        const first = makeGeneration('g1', { documentName: 'uno.pdf' })
        const second = makeGeneration('g2', { documentName: 'dos.pdf' })
        const third = makeGeneration('g3', { documentName: 'tres.pdf' })
        mocks.list.generations = [first, second, third]
        mocks.deleteGeneration.mockImplementation((id: string) => {
            if (id === 'g1') return Promise.resolve()
            if (id === 'g2') return Promise.reject(new Error('red'))
            return Promise.reject(new ApiError(409, 'GENERATION_CONFLICT', 'x'))
        })
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(first)}` }))
        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(second)}` }))
        await user.click(screen.getByRole('checkbox', { name: `Seleccionar ${rowLabel(third)}` }))
        const batchDelete = screen.getAllByRole('button', {
            name: 'Eliminar las 3 generaciones seleccionadas',
        })
        await user.click(batchDelete[0])
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Eliminar (3)' }))
        await waitFor(() =>
            expect(
                within(dialog).getByText(/Se eliminaron 1 de 3\. No se pudo eliminar 2 generaciones:/),
            ).toBeInTheDocument(),
        )
        expect(within(dialog).getByText(/«dos\.pdf»: No se pudo eliminar\. Inténtalo nuevamente\./)).toBeInTheDocument()
        expect(
            within(dialog).getByText(/«tres\.pdf»: La generación sigue en curso y no se puede eliminar\./),
        ).toBeInTheDocument()
        expect(within(dialog).getByRole('button', { name: 'Eliminar (2)' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Descargar todo (2)', hidden: true })).toBeInTheDocument()
        expect(mocks.reload).toHaveBeenCalledTimes(1)

        mocks.deleteGeneration.mockResolvedValue(undefined)
        await user.click(within(dialog).getByRole('button', { name: 'Eliminar (2)' }))
        await waitFor(() =>
            expect(screen.getByText('2 generaciones eliminadas.')).toBeInTheDocument(),
        )
        expect(mocks.reload).toHaveBeenCalledTimes(2)
        await closeSnackbar(user, '2 generaciones eliminadas.')
    })

    it('deshabilita la papelera y muestra Eliminando… mientras hay un borrado en curso', async () => {
        const user = userEvent.setup()
        const generation = makeGeneration('g1', { documentName: 'informe.pdf' })
        mocks.list.generations = [generation]
        let resolveDelete: (() => void) | undefined
        mocks.deleteGeneration.mockImplementation(
            () =>
                new Promise<void>((resolve) => {
                    resolveDelete = resolve
                }),
        )
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        const deleteLabel = `Eliminar la generación de ${rowLabel(generation)}`
        await user.click(screen.getByRole('button', { name: deleteLabel }))
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }))
        await waitFor(() =>
            expect(within(dialog).getByRole('button', { name: /Eliminando…/ })).toBeDisabled(),
        )
        expect(
            screen.getByRole('button', { name: deleteLabel, hidden: true }),
        ).toBeDisabled()

        await act(async () => {
            resolveDelete?.()
        })
        await waitFor(() => expect(screen.getByText('Generación eliminada.')).toBeInTheDocument())
        expect(mocks.reload).toHaveBeenCalledTimes(1)
        await closeSnackbar(user, 'Generación eliminada.')
    })

    it('actualiza manualmente con animación mínima y la restaura al vencer el tiempo', () => {
        const generation = makeGeneration('g1', { documentName: 'informe.pdf' })
        mocks.list.generations = [generation]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        vi.useFakeTimers()
        try {
            fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }))
            expect(mocks.reload).toHaveBeenCalledTimes(1)
            expect(screen.getByRole('button', { name: 'Actualizando…' })).toBeDisabled()
            expect(
                screen.getByRole('progressbar', { name: 'Actualizando generaciones' }),
            ).toBeInTheDocument()

            act(() => {
                vi.advanceTimersByTime(400)
            })
            expect(screen.getByRole('button', { name: 'Actualizar' })).toBeEnabled()
            expect(
                screen.queryByRole('progressbar', { name: 'Actualizando generaciones' }),
            ).not.toBeInTheDocument()
        } finally {
            vi.useRealTimers()
        }
    })
})

describe('GenerationsPage: seleccionar, descargar y eliminar todo', () => {
    const header = () =>
        screen.getByRole<HTMLInputElement>('checkbox', { name: /^(S|Des)eleccionar todas las generaciones$/ })
    const filterBy = (value: string) =>
        fireEvent.change(screen.getByLabelText('Buscar por nombre del documento'), { target: { value } })

    beforeEach(() => {
        mocks.reload.mockReset()
        mocks.deleteGeneration.mockReset()
        mocks.deleteGeneration.mockResolvedValue(undefined)
        mocks.download.mockReset()
        mocks.list.isLoading = false
        mocks.list.isFetching = false
        mocks.list.error = undefined
    })

    it('la cabecera selecciona todas las páginas y conserva lo marcado fuera del filtro', () => {
        mocks.list.generations = [...makeMany(7), makeGeneration('x', { documentName: 'otro.docx' })]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        fireEvent.click(header())
        expect(screen.getByRole('button', { name: 'Descargar todo (8)' })).toBeInTheDocument()
        filterBy('otro')
        expect(header()).toBeChecked()
        fireEvent.click(header())
        expect(screen.getByRole('button', { name: 'Descargar todo (7)' })).toBeInTheDocument()
        filterBy('')
        expect(header().indeterminate).toBe(true)
    })

    it('«Descargar todo» abre el diálogo con lo seleccionado', async () => {
        const user = userEvent.setup()
        mocks.list.generations = makeMany(7)
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        fireEvent.click(header())
        await user.click(screen.getByRole('button', { name: 'Descargar todo (7)' }))
        expect(await screen.findByRole('dialog')).toHaveTextContent('7')
    })

    it.each([
        [1, '2 generaciones eliminadas. 1 en curso no se eliminó.'],
        [2, '2 generaciones eliminadas. 2 en curso no se eliminaron.'],
    ])('«Eliminar todo» borra solo las terminadas y avisa las %i en curso', async (activeCount, message) => {
        const user = userEvent.setup()
        mocks.list.generations = [
            makeGeneration('g1'),
            makeGeneration('g2', { status: 'failed' }),
            ...Array.from({ length: activeCount }, (_, i) => makeGeneration(`act${i}`, { status: 'in_progress' })),
        ]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        fireEvent.click(header())
        const deleteAll = screen.getByRole('button', { name: `Eliminar todo (${2 + activeCount})` })
        await user.click(deleteAll)
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).queryByText(/act0\.pdf/)).not.toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Eliminar (2)' }))
        expect(await screen.findByText(message)).toBeInTheDocument()
        expect(mocks.deleteGeneration.mock.calls).toEqual([['g1'], ['g2']])
        await closeSnackbar(user, message)
    })

    it('un borrado por fila posterior no arrastra el aviso de omitidas', async () => {
        const user = userEvent.setup()
        const done = makeGeneration('g1')
        mocks.list.generations = [done, makeGeneration('g2', { status: 'pending' })]
        render(<GenerationsPage onOpenExecution={vi.fn()} />)

        fireEvent.click(header())
        await user.click(screen.getByRole('button', { name: 'Eliminar todo (2)' }))
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        fireEvent.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        await user.click(screen.getByRole('button', { name: `Eliminar la generación de ${rowLabel(done)}` }))
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Eliminar' }))
        expect(await screen.findByText('Generación eliminada.')).toBeInTheDocument()
    })
})
