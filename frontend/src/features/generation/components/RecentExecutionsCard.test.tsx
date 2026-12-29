import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { RecentExecution } from '../types'
import { RecentExecutionsCard } from './RecentExecutionsCard'

const makeExecution = (id: string, overrides: Partial<RecentExecution> = {}): RecentExecution => ({
    id,
    documentName: `${id}.pdf`,
    createdAt: '2026-01-15T10:30:00Z',
    status: 'completed',
    ...overrides,
})

const press = (digit: number) =>
    fireEvent.keyDown(document.body, { key: String(digit), code: `Digit${digit}`, altKey: true })

describe('RecentExecutionsCard: atajos de teclado', () => {
    const four = ['r1', 'r2', 'r3', 'r4'].map((id) => makeExecution(id))

    it('Alt+6, Alt+7 y Alt+8 abren la 1.ª, 2.ª y 3.ª visibles', () => {
        const onViewDetails = vi.fn()
        render(<RecentExecutionsCard executions={four} onViewDetails={onViewDetails} />)
        for (const digit of [6, 7, 8, 9]) press(digit)
        expect(onViewDetails.mock.calls).toEqual([['r1'], ['r2'], ['r3']])
    })

    it('una posición que no existe no hace nada', () => {
        const onViewDetails = vi.fn()
        render(<RecentExecutionsCard executions={four.slice(0, 2)} onViewDetails={onViewDetails} />)
        press(8)
        expect(onViewDetails).not.toHaveBeenCalled()
    })

    it.each([{ isLoading: true }, { errorMessage: 'Fallo' }])('con %o no hacen nada', (props) => {
        const onViewDetails = vi.fn()
        render(<RecentExecutionsCard executions={four} onViewDetails={onViewDetails} {...props} />)
        for (const digit of [6, 7, 8]) press(digit)
        expect(onViewDetails).not.toHaveBeenCalled()
    })
})

describe('RecentExecutionsCard', () => {
    it('muestra esqueletos mientras carga sin listar ejecuciones', () => {
        const executions = [makeExecution('r1'), makeExecution('r2')]
        const { container } = render(
            <RecentExecutionsCard
                executions={executions}
                maxItems={5}
                onViewDetails={vi.fn()}
                isLoading
            />,
        )
        expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument()
        expect(container.querySelectorAll('.MuiSkeleton-root')).toHaveLength(3)
        expect(screen.queryByText('r1.pdf')).not.toBeInTheDocument()
    })

    it('muestra el error y permite reintentar solo si se pasa el callback', async () => {
        const user = userEvent.setup()
        const onRetry = vi.fn()
        const { rerender } = render(
            <RecentExecutionsCard
                executions={[]}
                onViewDetails={vi.fn()}
                errorMessage="No se pudieron cargar las generaciones recientes."
                onRetry={onRetry}
            />,
        )
        expect(
            screen.getByText('No se pudieron cargar las generaciones recientes.'),
        ).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(onRetry).toHaveBeenCalledTimes(1)

        rerender(
            <RecentExecutionsCard
                executions={[]}
                onViewDetails={vi.fn()}
                errorMessage="Fallo sin reintento"
            />,
        )
        expect(screen.getByText('Fallo sin reintento')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    })

    it('muestra el mensaje vacío por defecto y el personalizado', () => {
        const { rerender } = render(
            <RecentExecutionsCard executions={[]} onViewDetails={vi.fn()} />,
        )
        expect(
            screen.getByText(
                'Todavía no hay generaciones. Cuando generes casos de prueba aparecerán aquí.',
            ),
        ).toBeInTheDocument()

        rerender(
            <RecentExecutionsCard
                executions={[]}
                onViewDetails={vi.fn()}
                emptyMessage="Sin ejecuciones recientes."
            />,
        )
        expect(screen.getByText('Sin ejecuciones recientes.')).toBeInTheDocument()
    })

    it('lista hasta el máximo visible y abre los detalles de una ejecución', async () => {
        const user = userEvent.setup()
        const onViewDetails = vi.fn()
        const executions = [
            makeExecution('r1'),
            makeExecution('r2', { status: 'in_progress' }),
            makeExecution('r3'),
            makeExecution('r4'),
        ]
        render(<RecentExecutionsCard executions={executions} onViewDetails={onViewDetails} />)

        expect(screen.getByText('r1.pdf')).toBeInTheDocument()
        expect(screen.getByText('r3.pdf')).toBeInTheDocument()
        expect(screen.queryByText('r4.pdf')).not.toBeInTheDocument()
        expect(screen.getAllByText(formatDateTime(executions[0].createdAt))).toHaveLength(3)
        expect(screen.getAllByText('Completada')).toHaveLength(2)
        expect(screen.getByText('En ejecución')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Ver detalles de r2.pdf' }))
        expect(onViewDetails).toHaveBeenCalledWith('r2')
    })
})
