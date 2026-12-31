import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import { GenerationNavigation } from './GenerationNavigation'

const previous = { id: 'g-1', documentName: 'arriba.pdf', createdAt: '2026-01-15T10:30:00Z' }
const next = { id: 'g-3', documentName: 'abajo.pdf', createdAt: '2026-01-13T08:00:00Z' }

const buttons = () =>
    within(screen.getByRole('navigation', { name: 'Navegación entre generaciones' })).getAllByRole('button')

describe('GenerationNavigation', () => {
    it('nombra el destino de cada botón y navega a su id', async () => {
        const user = userEvent.setup()
        const onNavigate = vi.fn()
        render(<GenerationNavigation previous={previous} next={next} onNavigate={onNavigate} />)

        const [left, right] = buttons()
        expect(left).toHaveTextContent('Anterior')
        expect(left).toHaveAccessibleName(
            `Generación anterior: arriba.pdf, ${formatDateTime(previous.createdAt)}`,
        )
        expect(right).toHaveTextContent('Siguiente')
        expect(right).toHaveAccessibleName(
            `Generación siguiente: abajo.pdf, ${formatDateTime(next.createdAt)}`,
        )

        await user.click(left)
        expect(onNavigate).toHaveBeenLastCalledWith('g-1')
        await user.click(right)
        expect(onNavigate).toHaveBeenLastCalledWith('g-3')
    })

    it.each([
        ['sin anterior', { next }, [false, true]],
        ['sin siguiente', { previous }, [true, false]],
        ['sin ninguno', {}, [false, false]],
    ])('%s deshabilita el botón que no tiene destino', (_name, neighbors, enabled) => {
        const onNavigate = vi.fn()
        render(<GenerationNavigation {...neighbors} onNavigate={onNavigate} />)

        const names = ['Generación anterior', 'Generación siguiente']
        buttons().forEach((button, index) => {
            if (enabled[index]) {
                expect(button).toBeEnabled()
                return
            }
            expect(button).toBeDisabled()
            expect(button).toHaveAccessibleName(names[index])
            fireEvent.click(button)
        })
        expect(onNavigate).not.toHaveBeenCalled()
    })
})
