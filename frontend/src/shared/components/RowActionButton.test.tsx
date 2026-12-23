import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RowActionButton } from './RowActionButton'
import type { RowActionButtonProps } from './RowActionButton'

const setup = (props: Partial<RowActionButtonProps> = {}) => {
    const onClick = vi.fn()
    render(
        <RowActionButton
            label="Eliminar"
            ariaLabel="Eliminar informe.pdf"
            icon={<svg data-testid="icono" />}
            onClick={onClick}
            {...props}
        />,
    )
    const button = screen.getByRole('button', { name: 'Eliminar informe.pdf' })
    return { user: userEvent.setup(), onClick, button, wrapper: button.parentElement as HTMLElement }
}

describe('RowActionButton', () => {
    it('pinta el icono dentro de un botón con su nombre accesible y ejecuta onClick', async () => {
        const { user, onClick, button } = setup()
        expect(button).toContainElement(screen.getByTestId('icono'))
        await user.click(button)
        expect(onClick).toHaveBeenCalledTimes(1)
    })

    it('habilitado, el tooltip muestra label aunque haya motivo y refleja el color', async () => {
        const { user, button } = setup({ color: 'error', disabledReason: 'No disponible' })
        expect(button).toHaveClass('MuiIconButton-colorError', 'MuiIconButton-sizeSmall')
        await user.hover(button)
        expect(await screen.findByRole('tooltip')).toHaveTextContent('Eliminar')
    })

    it('deshabilitado, conserva el span, explica el motivo y no ejecuta onClick', async () => {
        const { user, onClick, button, wrapper } = setup({ disabled: true, disabledReason: 'No disponible' })
        expect(button).toBeDisabled()
        expect(wrapper.tagName).toBe('SPAN')
        button.click()
        expect(onClick).not.toHaveBeenCalled()
        await user.hover(wrapper)
        expect(await screen.findByRole('tooltip')).toHaveTextContent('No disponible')
    })

    it('deshabilitado sin motivo, el tooltip mantiene label', async () => {
        const { user, wrapper } = setup({ disabled: true })
        await user.hover(wrapper)
        expect(await screen.findByRole('tooltip')).toHaveTextContent('Eliminar')
    })
})
