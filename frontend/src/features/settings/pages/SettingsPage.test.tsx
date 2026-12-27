import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SettingsPage } from './SettingsPage'

const deferred = <T,>() => {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((res) => {
        resolve = res
    })
    return { promise, resolve }
}

const shortcuts = { shortcutsEnabled: true, onShortcutsChange: vi.fn() }

describe('SettingsPage', () => {
    it('en modo disabled informa que el acceso con clave está desactivado', () => {
        render(
            <SettingsPage
                mode="disabled"
                notice={null}
                hasToken={false}
                onSubmit={vi.fn()}
                onSignOut={vi.fn()}
                onSignedIn={vi.fn()}
                {...shortcuts}
            />,
        )

        expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeInTheDocument()
        expect(screen.getByText('Acceso a la API y preferencias de este navegador.')).toBeInTheDocument()
        expect(
            screen.getByText('El acceso con clave está desactivado en este entorno.'),
        ).toBeInTheDocument()
        expect(screen.queryByLabelText('Clave de acceso')).not.toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: 'Guardar y probar' }),
        ).not.toBeInTheDocument()
    })

    it('pide la clave, deshabilita el formulario mientras prueba y avisa al entrar', async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn()
        const onSignedIn = vi.fn()
        const pending = deferred<string | null>()
        onSubmit.mockReturnValue(pending.promise)

        render(
            <SettingsPage
                mode="needs_token"
                notice="required"
                hasToken={false}
                onSubmit={onSubmit}
                onSignOut={vi.fn()}
                onSignedIn={onSignedIn}
                {...shortcuts}
            />,
        )

        expect(
            screen.getByText(
                'Esta instancia exige una clave de acceso. Pídela a quien administra el despliegue.',
            ),
        ).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Salir' })).not.toBeInTheDocument()

        const input = screen.getByLabelText('Clave de acceso')
        expect(input).toHaveAttribute('type', 'password')
        const submit = screen.getByRole('button', { name: 'Guardar y probar' })
        expect(submit).toBeDisabled()

        await user.type(input, '   ')
        expect(submit).toBeDisabled()
        await user.clear(input)
        await user.type(input, 'secreta')
        expect(submit).toBeEnabled()

        await user.click(submit)
        expect(onSubmit).toHaveBeenCalledWith('secreta')
        expect(screen.getByRole('button', { name: 'Probando…' })).toBeDisabled()
        expect(input).toBeDisabled()

        await act(async () => {
            pending.resolve(null)
        })

        expect(onSignedIn).toHaveBeenCalledTimes(1)
        expect(input).toHaveValue('')
        expect(screen.getByRole('button', { name: 'Guardar y probar' })).toBeDisabled()
    })

    it('con aviso de expiración y token permite salir y muestra el error de una clave inválida', async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn().mockResolvedValue('Clave incorrecta.')
        const onSignOut = vi.fn()
        const onSignedIn = vi.fn()

        render(
            <SettingsPage
                mode="needs_token"
                notice="expired"
                hasToken
                onSubmit={onSubmit}
                onSignOut={onSignOut}
                onSignedIn={onSignedIn}
                {...shortcuts}
            />,
        )

        expect(
            screen.getByText('La clave de acceso ya no es válida. Introdúcela de nuevo.'),
        ).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Salir' }))
        expect(onSignOut).toHaveBeenCalledTimes(1)

        const input = screen.getByLabelText('Clave de acceso')
        await user.type(input, 'mala')
        await user.click(screen.getByRole('button', { name: 'Guardar y probar' }))

        expect(await screen.findByText('Clave incorrecta.')).toBeInTheDocument()
        expect(onSignedIn).not.toHaveBeenCalled()
        expect(input).toHaveValue('mala')
        expect(screen.getByRole('button', { name: 'Guardar y probar' })).toBeEnabled()
    })

    it('en modo ready muestra el aviso de clave guardada y bloquea Salir mientras envía', async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn()
        const pending = deferred<string | null>()
        onSubmit.mockReturnValue(pending.promise)
        const onSignedIn = vi.fn()

        render(
            <SettingsPage
                mode="ready"
                notice={null}
                hasToken
                onSubmit={onSubmit}
                onSignOut={vi.fn()}
                onSignedIn={onSignedIn}
                {...shortcuts}
            />,
        )

        expect(
            screen.getByText(
                'Hay una clave de acceso guardada en este navegador. Puedes cambiarla o salir.',
            ),
        ).toBeInTheDocument()

        const input = screen.getByLabelText('Clave de acceso')
        await user.type(input, 'nueva')
        await user.click(screen.getByRole('button', { name: 'Guardar y probar' }))

        expect(screen.getByRole('button', { name: 'Salir' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Probando…' })).toBeDisabled()

        await act(async () => {
            pending.resolve('No se pudo conectar con el servidor.')
        })

        expect(screen.getByText('No se pudo conectar con el servidor.')).toBeInTheDocument()
        expect(onSignedIn).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: 'Salir' })).toBeEnabled()
    })

    it.each(['disabled', 'needs_token', 'ready'] as const)(
        'en modo %s muestra «Acceso» y «Preferencias» con el interruptor de atajos',
        async (mode) => {
            const user = userEvent.setup()
            const onSubmit = vi.fn()
            const onShortcutsChange = vi.fn()
            const view = (shortcutsEnabled: boolean) => (
                <SettingsPage
                    mode={mode}
                    notice={null}
                    hasToken={false}
                    onSubmit={onSubmit}
                    onSignOut={vi.fn()}
                    onSignedIn={vi.fn()}
                    shortcutsEnabled={shortcutsEnabled}
                    onShortcutsChange={onShortcutsChange}
                />
            )
            const { rerender } = render(view(true))

            expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeInTheDocument()
            expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
                'Acceso',
                'Preferencias',
            ])
            const preferences = screen.getByRole('region', { name: 'Preferencias' })
            const toggle = within(preferences).getByRole('switch', { name: 'Atajos de la página' })
            expect(toggle).toBeChecked()
            expect(within(preferences).getByText('Activados')).toBeInTheDocument()
            expect(within(preferences).getByText(/extensión como Vimium/)).toBeInTheDocument()
            expect(
                within(preferences).getByText(/desactívala para este sitio/),
            ).toBeInTheDocument()

            await user.click(toggle)
            expect(onShortcutsChange).toHaveBeenLastCalledWith(false)
            rerender(view(false))
            expect(within(preferences).getByText('Desactivados')).toBeInTheDocument()
            await user.click(toggle)
            expect(onShortcutsChange).toHaveBeenLastCalledWith(true)
            expect(onSubmit).not.toHaveBeenCalled()
        },
    )
})
