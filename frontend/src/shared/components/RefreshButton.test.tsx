import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RefreshButton } from './RefreshButton'
import type { RefreshButtonProps } from './RefreshButton'

const setup = (props: Partial<RefreshButtonProps> = {}) => {
    const onRefresh = vi.fn()
    render(<RefreshButton isFetching={false} isRefreshing={false} onRefresh={onRefresh} {...props} />)
    return { user: userEvent.setup(), onRefresh, button: screen.getByRole('button') }
}

const iconAnimation = () => getComputedStyle(screen.getByTestId('RefreshRoundedIcon')).animation

describe('RefreshButton', () => {
    it('en reposo dice «Actualizar», está habilitado y un clic llama a onRefresh', async () => {
        const { user, onRefresh, button } = setup()
        expect(button).toHaveAccessibleName('Actualizar')
        expect(button).not.toHaveAttribute('aria-label')
        expect(button).toHaveClass('MuiButton-outlined', 'MuiButton-sizeMedium')
        expect(button).toContainElement(screen.getByTestId('RefreshRoundedIcon'))
        expect(iconAnimation()).not.toContain('infinite')
        expect(button).toBeEnabled()

        await user.click(button)
        expect(onRefresh).toHaveBeenCalledTimes(1)
    })

    it('al refrescar dice «Actualizando…», gira el icono y queda deshabilitado', () => {
        const { onRefresh, button } = setup({ isRefreshing: true })
        expect(button).toHaveAccessibleName('Actualizando…')
        expect(iconAnimation()).toContain('infinite')
        expect(button).toBeDisabled()
        button.click()
        expect(onRefresh).not.toHaveBeenCalled()
    })

    it('con otra consulta en curso sigue diciendo «Actualizar», sin girar y deshabilitado', () => {
        const { button } = setup({ isFetching: true })
        expect(button).toHaveAccessibleName('Actualizar')
        expect(iconAnimation()).not.toContain('infinite')
        expect(button).toBeDisabled()
    })
})
