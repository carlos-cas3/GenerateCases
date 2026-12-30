import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecentExecution } from '../types'
import type { ReuseOffer } from '../utils/reuseCandidate'

const mocks = vi.hoisted(() => ({
    reloadRecent: vi.fn(),
    recentLimit: 0,
    start: vi.fn(),
    cancel: vi.fn(),
    dismissNotice: vi.fn(),
    acceptReuse: vi.fn(),
    rejectReuse: vi.fn(),
    cancelReuse: vi.fn(),
    recent: {
        executions: [] as RecentExecution[],
        isLoading: false,
        error: undefined as string | undefined,
    },
    startState: {
        phase: 'idle' as 'idle' | 'uploading' | 'creating' | 'cancelling',
        error: undefined as string | undefined,
        notice: undefined as { severity: 'warning'; message: string } | undefined,
        reuseOffer: null as ReuseOffer | null,
    },
    handlers: {
        onStarted: undefined as (() => void) | undefined,
        onRegistered: undefined as (() => void) | undefined,
    },
}))

vi.mock('../hooks/useRecentExecutions', () => ({
    useRecentExecutions: (limit: number) => {
        mocks.recentLimit = limit
        return {
            executions: mocks.recent.executions,
            isLoading: mocks.recent.isLoading,
            error: mocks.recent.error,
            reload: mocks.reloadRecent,
        }
    },
}))

vi.mock('../hooks/useStartGeneration', () => ({
    useStartGeneration: (
        onStarted?: () => void,
        onRegisteredAfterCancel?: () => void,
    ) => {
        mocks.handlers.onStarted = onStarted
        mocks.handlers.onRegistered = onRegisteredAfterCancel
        return {
            start: mocks.start,
            cancel: mocks.cancel,
            phase: mocks.startState.phase,
            isCreating: mocks.startState.phase === 'uploading' || mocks.startState.phase === 'creating',
            error: mocks.startState.error,
            notice: mocks.startState.notice,
            dismissNotice: mocks.dismissNotice,
            reuseOffer: mocks.startState.reuseOffer,
            acceptReuse: mocks.acceptReuse,
            rejectReuse: mocks.rejectReuse,
            cancelReuse: mocks.cancelReuse,
        }
    },
}))

import { GenerationPage } from './GenerationPage'

const makeRecent = (id: string, overrides: Partial<RecentExecution> = {}): RecentExecution => ({
    id,
    documentName: `${id}.pdf`,
    createdAt: '2026-01-15T10:30:00Z',
    status: 'completed',
    ...overrides,
})

const makeFile = (name = 'historia.pdf') => new File(['contenido'], name, { type: 'application/pdf' })

describe('GenerationPage', () => {
    beforeEach(() => {
        mocks.reloadRecent.mockReset()
        mocks.start.mockReset()
        mocks.start.mockResolvedValue(null)
        mocks.cancel.mockReset()
        mocks.dismissNotice.mockReset()
        mocks.recent.executions = []
        mocks.recent.isLoading = false
        mocks.recent.error = undefined
        mocks.startState.phase = 'idle'
        mocks.startState.error = undefined
        mocks.startState.notice = undefined
        mocks.startState.reuseOffer = null
        for (const action of [mocks.acceptReuse, mocks.rejectReuse, mocks.cancelReuse]) action.mockReset()
        mocks.handlers.onStarted = undefined
        mocks.handlers.onRegistered = undefined
    })

    it('renderiza el encabezado, la carga de recientes y el formulario deshabilitado', () => {
        mocks.recent.isLoading = true
        const { container } = render(<GenerationPage onOpenExecution={vi.fn()} />)

        expect(screen.getByRole('heading', { name: 'Generación de casos de prueba' })).toBeInTheDocument()
        expect(container.querySelectorAll('.MuiSkeleton-root')).toHaveLength(4)
        expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeDisabled()
    })

    it('pide y muestra hasta 4 generaciones recientes', () => {
        mocks.recent.executions = [
            makeRecent('r1'),
            makeRecent('r2'),
            makeRecent('r3'),
            makeRecent('r4'),
            makeRecent('r5'),
        ]
        render(<GenerationPage onOpenExecution={vi.fn()} />)

        expect(mocks.recentLimit).toBe(4)
        expect(screen.getByText('r4.pdf')).toBeInTheDocument()
        expect(screen.queryByText('r5.pdf')).not.toBeInTheDocument()
    })

    it('muestra las generaciones recientes y abre su detalle', async () => {
        const user = userEvent.setup()
        const onOpenExecution = vi.fn()
        mocks.recent.executions = [makeRecent('r1'), makeRecent('r2')]
        render(<GenerationPage onOpenExecution={onOpenExecution} />)

        expect(screen.getByText('r1.pdf')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Ver detalles de r1.pdf' }))
        expect(onOpenExecution).toHaveBeenCalledWith('r1')
    })

    it('con una generación en curso no muestra aviso, bloquea el envío con su motivo y se abre desde recientes', async () => {
        const user = userEvent.setup()
        const onOpenExecution = vi.fn()
        mocks.recent.executions = [
            makeRecent('r1', { status: 'in_progress', documentName: 'en-curso.pdf' }),
        ]
        render(<GenerationPage onOpenExecution={onOpenExecution} />)

        expect(screen.queryByText(/Hay una generación en curso/)).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Ver generación' })).not.toBeInTheDocument()
        expect(screen.getByText('En ejecución')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Ver detalles de en-curso.pdf' }))
        expect(onOpenExecution).toHaveBeenCalledWith('r1')

        await user.upload(screen.getByLabelText('Seleccionar documento'), makeFile())
        const submit = screen.getByRole('button', { name: 'Generar casos de prueba' })
        expect(submit).toBeDisabled()
        await user.hover(submit.parentElement as HTMLElement)
        expect(await screen.findByRole('tooltip')).toHaveTextContent(
            'Hay una generación en curso («en-curso.pdf»). Podrás iniciar otra cuando termine.',
        )
    })

    it('envía el archivo y la agrupación semántica configurada', async () => {
        const user = userEvent.setup()
        render(<GenerationPage onOpenExecution={vi.fn()} />)

        const file = makeFile('historia.pdf')
        await user.upload(screen.getByLabelText('Seleccionar documento'), file)
        const submit = screen.getByRole('button', { name: 'Generar casos de prueba' })
        expect(submit).toBeEnabled()
        await user.click(submit)
        expect(mocks.start).toHaveBeenCalledWith({ file, semanticGrouping: true })

        await user.click(screen.getByRole('switch', { name: 'Agrupación semántica' }))
        await user.click(screen.getByRole('button', { name: 'Generar casos de prueba' }))
        expect(mocks.start).toHaveBeenLastCalledWith({ file, semanticGrouping: false })
    })

    it('pasa la fase y la cancelación al formulario', async () => {
        const user = userEvent.setup()
        mocks.startState.phase = 'uploading'
        render(<GenerationPage onOpenExecution={vi.fn()} />)

        await user.upload(screen.getByLabelText('Seleccionar documento'), makeFile())
        expect(screen.getByText('Subiendo documento…')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Cancelar la generación en curso' }))
        expect(mocks.cancel).toHaveBeenCalledTimes(1)
    })

    it('muestra el error del arranque y la advertencia como aviso flotante, y la descarta', async () => {
        const user = userEvent.setup()
        mocks.startState.error = 'Error del servidor. Inténtalo de nuevo.'
        mocks.startState.notice = { severity: 'warning', message: 'Aviso de arranque' }
        render(<GenerationPage onOpenExecution={vi.fn()} />)

        expect(screen.getByText('Error del servidor. Inténtalo de nuevo.')).toBeInTheDocument()
        const message = screen.getByText('Aviso de arranque')
        expect(message).toBeInTheDocument()
        const alert = message.closest('.MuiAlert-root') as HTMLElement
        expect(alert).toHaveClass('MuiAlert-filled', 'MuiAlert-colorWarning')
        expect(alert.closest('.MuiSnackbar-root')).toBeInTheDocument()
        await user.click(within(alert).getByRole('button', { name: 'Close' }))
        expect(mocks.dismissNotice).toHaveBeenCalledTimes(1)
    })

    it('sin advertencia no muestra ningún aviso', () => {
        render(<GenerationPage onOpenExecution={vi.fn()} />)

        expect(document.querySelector('.MuiSnackbar-root')).not.toBeInTheDocument()
        expect(document.querySelector('.MuiAlert-root')).not.toBeInTheDocument()
    })

    it('muestra el error de recientes y permite reintentar', async () => {
        const user = userEvent.setup()
        mocks.recent.error = 'No se pudieron cargar las generaciones recientes.'
        render(<GenerationPage onOpenExecution={vi.fn()} />)

        expect(
            screen.getByText('No se pudieron cargar las generaciones recientes.'),
        ).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(mocks.reloadRecent).toHaveBeenCalledTimes(1)
    })

    it('recarga recientes al iniciar o registrar y bloquea el envío mientras refresca', async () => {
        const user = userEvent.setup()
        mocks.recent.executions = [makeRecent('r1')]
        const { rerender } = render(<GenerationPage onOpenExecution={vi.fn()} />)

        await user.upload(screen.getByLabelText('Seleccionar documento'), makeFile())
        expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeEnabled()

        act(() => {
            mocks.handlers.onStarted?.()
        })
        expect(mocks.reloadRecent).toHaveBeenCalledTimes(1)
        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeDisabled(),
        )

        mocks.recent.executions = [makeRecent('r2'), makeRecent('r1')]
        rerender(<GenerationPage onOpenExecution={vi.fn()} />)
        expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeEnabled()

        act(() => {
            mocks.handlers.onRegistered?.()
        })
        expect(mocks.reloadRecent).toHaveBeenCalledTimes(2)
        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeDisabled(),
        )
    })

    it('con RF reutilizables muestra el modal y delega la decisión en el arranque', async () => {
        const user = userEvent.setup()
        const { rerender } = render(<GenerationPage onOpenExecution={vi.fn()} />)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

        mocks.startState.reuseOffer = {
            kind: 'reuse',
            sourceGenerationId: 'g-1',
            sourceDocumentId: 'doc-1',
            sourceCreatedAt: '2026-01-15T10:30:00Z',
            sourceSemanticGrouping: false,
            requirementsCount: 4,
            documentName: 'historia.pdf',
            knownGenerationIds: ['g-1'],
        }
        rerender(<GenerationPage onOpenExecution={vi.fn()} />)
        const dialog = screen.getByRole('dialog', { name: 'Reutilizar los RF de una generación anterior' })
        await user.click(within(dialog).getByRole('button', { name: 'Reutilizar RF' }))
        await user.click(within(dialog).getByRole('button', { name: 'Generar todo de nuevo' }))
        await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
        for (const action of [mocks.acceptReuse, mocks.rejectReuse, mocks.cancelReuse]) {
            expect(action).toHaveBeenCalledTimes(1)
        }
    })
})
