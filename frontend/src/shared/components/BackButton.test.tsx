import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BackButton } from './BackButton'

describe('BackButton', () => {
    it('expone su etiqueta accesible y ejecuta onBack al pulsarlo', async () => {
        const user = userEvent.setup()
        const onBack = vi.fn()
        render(<BackButton onBack={onBack} label="Volver a resultados" />)

        const button = screen.getByRole('button', { name: 'Volver a resultados' })
        expect(button).toBeInTheDocument()

        await user.click(button)
        expect(onBack).toHaveBeenCalledTimes(1)
    })
})
