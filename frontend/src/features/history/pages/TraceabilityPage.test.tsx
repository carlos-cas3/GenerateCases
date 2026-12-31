import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Generation } from '@/features/generation'

const mocks = vi.hoisted(() => ({
    useExecutionProgress: vi.fn(),
}))

vi.mock('@/features/generation', () => ({
    useExecutionProgress: mocks.useExecutionProgress,
}))
vi.mock('@/features/traceability', () => ({
    TraceabilityExplorer: ({ generation }: { generation: Generation }) => (
        <div>Explorador de {generation.id}</div>
    ),
}))

import { TraceabilityPage } from './TraceabilityPage'

const generation = (overrides: Partial<Generation> = {}): Generation => ({
    id: 'g-1',
    documentName: 'doc.pdf',
    createdAt: '2026-01-01T00:00:00Z',
    status: 'completed',
    documentId: 'doc-1',
    semanticGrouping: true,
    stages: [],
    ...overrides,
})

const urlProps = {
    location: { view: 'map' as const, selectedId: null },
    onLocationChange: vi.fn(),
}

const makeProgress = (
    overrides: Partial<{
        generation: Generation | null
        isLoading: boolean
        error: string | undefined
        reload: ReturnType<typeof vi.fn>
    }> = {},
) => ({
    generation: null as Generation | null,
    isLoading: false,
    error: undefined as string | undefined,
    reload: vi.fn(),
    ...overrides,
})

const setup = (overrides: Parameters<typeof makeProgress>[0] = {}) => {
    const progress = makeProgress(overrides)
    mocks.useExecutionProgress.mockReturnValue(progress)
    return progress
}

describe('TraceabilityPage', () => {
    beforeEach(() => {
        mocks.useExecutionProgress.mockReset()
    })

    it('mientras carga muestra el título, esqueletos y vuelve al pulsar atrás', async () => {
        const user = userEvent.setup()
        setup({ isLoading: true })
        const onBack = vi.fn()
        const { container } = render(
            <TraceabilityPage executionId="g-1" {...urlProps} onBack={onBack} />,
        )

        expect(
            screen.getByRole('heading', { name: 'Trazabilidad de los resultados' }),
        ).toBeInTheDocument()
        expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
        expect(mocks.useExecutionProgress).toHaveBeenCalledWith('g-1', expect.any(Function))

        await user.click(screen.getByRole('button', { name: 'Volver a resultados' }))
        expect(onBack).toHaveBeenCalledTimes(1)
    })

    it('muestra el error de consulta y permite reintentar', async () => {
        const user = userEvent.setup()
        const { reload } = setup({ error: 'No se pudo consultar el progreso de la generación.' })
        render(<TraceabilityPage executionId="g-1" {...urlProps} onBack={vi.fn()} />)

        expect(
            screen.getByText('No se pudo consultar el progreso de la generación.'),
        ).toBeInTheDocument()
        expect(screen.queryByText('Generación no encontrada')).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(reload).toHaveBeenCalledTimes(1)
    })

    it('si no hay generación muestra el mensaje por defecto con el identificador', () => {
        setup()
        render(<TraceabilityPage executionId="g-404" {...urlProps} onBack={vi.fn()} />)

        expect(screen.getByText('Generación no encontrada')).toBeInTheDocument()
        expect(
            screen.getByText('No existe una generación con el identificador «g-404».'),
        ).toBeInTheDocument()
    })

    it('si el hook avisa que la generación desapareció usa ese mensaje', () => {
        setup()
        render(<TraceabilityPage executionId="g-404" {...urlProps} onBack={vi.fn()} />)

        const onGone = mocks.useExecutionProgress.mock.calls[0]?.[1] as (
            message: string,
        ) => void
        act(() => {
            onGone('La generación ya no existe.')
        })

        expect(screen.getByText('La generación ya no existe.')).toBeInTheDocument()
        expect(
            screen.queryByText('No existe una generación con el identificador «g-404».'),
        ).not.toBeInTheDocument()
    })

    it.each(['pending', 'in_progress'] as const)(
        'con estado %s avisa que todavía no hay resultados',
        (status) => {
            setup({ generation: generation({ status }) })
            render(<TraceabilityPage executionId="g-1" {...urlProps} onBack={vi.fn()} />)

            expect(
                screen.getByText(
                    'Aún no hay resultados. El seguimiento en vivo está en la vista de Generación.',
                ),
            ).toBeInTheDocument()
            expect(screen.queryByText(/Explorador de/)).not.toBeInTheDocument()
        },
    )

    it('con una generación finalizada carga el explorador de trazabilidad', async () => {
        setup({ generation: generation({ id: 'g-ok', status: 'completed' }) })
        render(<TraceabilityPage executionId="g-ok" {...urlProps} onBack={vi.fn()} />)

        expect(await screen.findByText('Explorador de g-ok')).toBeInTheDocument()
        expect(screen.queryByText('Generación no encontrada')).not.toBeInTheDocument()
    })
})
