import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PREFERENCES_STORAGE_KEY } from '@/shared/preferences/preferences'
import { TRACEABILITY_SEARCH_SHORTCUT } from './shortcuts'
import { useShortcuts } from './shortcutsContext'
import { ShortcutsProvider } from './ShortcutsProvider'
import { usePageShortcut } from './usePageShortcut'

const auth = vi.hoisted(() => ({ status: 'ready' }))
vi.mock('../providers/authContext', () => ({ useAuth: () => auth }))

const HELP = { key: '?', code: 'Slash', shiftKey: true }
const CTRL_SLASH = { key: '/', code: 'Slash', ctrlKey: true }
const ALT_SLASH = { key: '/', code: 'Slash', altKey: true }
const SLASH = { key: '/', code: 'Slash' }
const alt = (n: number) => ({ key: String(n), code: `Digit${n}`, altKey: true })

const onPage = vi.fn()

function View({ children }: { children?: React.ReactNode }) {
    const { pathname } = useLocation()
    const { openHelp, shortcutsEnabled, setShortcutsEnabled } = useShortcuts()
    usePageShortcut(TRACEABILITY_SEARCH_SHORTCUT, onPage)
    return (
        <>
            <output>{pathname}</output>
            <span>{shortcutsEnabled ? 'atajos sí' : 'atajos no'}</span>
            <button onClick={openHelp}>ayuda</button>
            <button onClick={() => setShortcutsEnabled(!shortcutsEnabled)}>alternar atajos</button>
            {children}
        </>
    )
}

const setup = (children?: React.ReactNode) =>
    render(
        <MemoryRouter initialEntries={['/documents']}>
            <ShortcutsProvider>
                <View>{children}</View>
            </ShortcutsProvider>
        </MemoryRouter>,
    )

/** `fireEvent` devuelve `false` si alguien llamó a `preventDefault()`. */
const press = (init: KeyboardEventInit) => !fireEvent.keyDown(document.activeElement ?? document.body, init)
const path = () => screen.getByRole('status', { hidden: true }).textContent
const dialog = () => screen.findByRole('dialog', { name: 'Atajos de teclado' })
const expectClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

beforeEach(() => {
    window.localStorage.clear()
    auth.status = 'ready'
    onPage.mockReset()
})

describe('panel de ayuda', () => {
    it('? lo abre con las secciones y las teclas, sin divisor, interruptor ni nota de Vimium', async () => {
        setup()
        expect(press(HELP)).toBe(true)
        const panel = await dialog()
        for (const group of ['Navegación', 'Ayuda', 'Búsqueda', 'Vista', 'Tablas']) {
            expect(within(panel).getByRole('region', { name: group })).toBeInTheDocument()
        }
        const view = within(panel).getByRole('region', { name: 'Vista' })
        expect(within(view).getByText('Abrir el selector de documento')).toBeInTheDocument()
        const tables = within(panel).getByRole('region', { name: 'Tablas' })
        expect(within(tables).getByText('Mover el foco a la fila siguiente')).toBeInTheDocument()
        expect(within(panel).queryByRole('region', { name: 'Con Vimium' })).not.toBeInTheDocument()
        expect(within(panel).queryByRole('separator')).not.toBeInTheDocument()
        expect(within(panel).queryByRole('switch')).not.toBeInTheDocument()
        expect(within(panel).queryByText(/Vimium/)).not.toBeInTheDocument()
        const row = within(panel).getByText('Ir a Nueva generación').closest('li') as HTMLElement
        expect(Array.from(row.querySelectorAll('kbd')).map((key) => key.textContent)).toEqual(['Alt', '1'])
        expect(within(panel).getByText('Solo en Trazabilidad')).toBeInTheDocument()
        expect(within(panel).getByRole('button', { name: 'Cerrar' })).toHaveFocus()
    })

    it.each([
        ['?', () => press(HELP)],
        ['Ctrl+/', () => press(CTRL_SLASH)],
        ['Escape', () => press({ key: 'Escape' })],
        ['Cerrar', () => fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))],
        [
            'clic fuera',
            () => {
                const container = document.querySelector('.MuiDialog-container') as HTMLElement
                fireEvent.mouseDown(container)
                fireEvent.click(container)
            },
        ],
    ])('se cierra con %s', async (_name, close) => {
        setup()
        press(CTRL_SLASH)
        await dialog()
        close()
        await expectClosed()
    })

    it('con él abierto no se navega, no se busca ni responde el atajo de la vista', async () => {
        setup(<input data-shortcut-search="" aria-label="buscar" />)
        press(HELP)
        await dialog()
        expect([press(alt(1)), press(ALT_SLASH), press(SLASH)]).toEqual([false, false, false])
        expect(path()).toBe('/documents')
        expect(onPage).not.toHaveBeenCalled()
    })

    it('no se abre al escribir ni sobre otro diálogo modal', () => {
        const { unmount } = setup(<input aria-label="nombre" />)
        screen.getByLabelText('nombre').focus()
        expect(press(HELP)).toBe(false)
        unmount()

        setup(<div role="dialog" aria-modal="true" aria-label="ajeno" />)
        expect(press(HELP)).toBe(false)
        expect(press(alt(1))).toBe(false)
        expect(screen.queryByRole('dialog', { name: 'Atajos de teclado' })).not.toBeInTheDocument()
        expect(path()).toBe('/documents')
    })
})

describe('navegación y búsqueda', () => {
    it('Alt+1…Alt+5 cambian de vista', () => {
        setup()
        const visited = [1, 2, 3, 4, 5].map((n) => {
            expect(press(alt(n))).toBe(true)
            return path()
        })
        expect(visited).toEqual(['/', '/generations', '/results', '/documents', '/settings'])
    })

    it('mientras se comprueba el acceso no navega, pero la ayuda sí abre', async () => {
        auth.status = 'checking'
        setup()
        expect(press(alt(1))).toBe(false)
        expect(path()).toBe('/documents')
        press(HELP)
        expect(await dialog()).toBeInTheDocument()
    })

    it('Alt+/ enfoca la búsqueda marcada y sin ella no toca el evento', () => {
        const { unmount } = setup(<input data-shortcut-search="" aria-label="buscar" />)
        expect(press(ALT_SLASH)).toBe(true)
        expect(screen.getByLabelText('buscar')).toHaveFocus()
        unmount()
        setup()
        expect(press(ALT_SLASH)).toBe(false)
    })

    it('el atajo de la vista responde solo mientras está montada', () => {
        const { unmount } = setup()
        expect(press(SLASH)).toBe(true)
        expect(onPage).toHaveBeenCalledTimes(1)
        unmount()
        expect(press(SLASH)).toBe(false)
        expect(onPage).toHaveBeenCalledTimes(1)
    })
})

describe('interruptor «Atajos de la página»', () => {
    it('apaga todos los atajos, lo recuerda y se reactiva al cambiar la preferencia', async () => {
        const user = userEvent.setup()
        const { unmount } = setup(<input data-shortcut-search="" aria-label="buscar" />)
        await user.click(screen.getByRole('button', { name: 'alternar atajos' }))
        expect(screen.getByText('atajos no')).toBeInTheDocument()
        expect(window.localStorage.getItem(PREFERENCES_STORAGE_KEY)).toBe(
            '{"version":1,"values":{"shortcutsEnabled":false}}',
        )
        for (const keys of [HELP, CTRL_SLASH, alt(1), ALT_SLASH, SLASH]) expect(press(keys)).toBe(false)
        expect(path()).toBe('/documents')
        expect(onPage).not.toHaveBeenCalled()

        // Con los atajos apagados el botón «ayuda» sigue abriendo el panel, que ya no lleva interruptor.
        await user.click(screen.getByRole('button', { name: 'ayuda' }))
        const panel = await dialog()
        expect(within(panel).queryByRole('switch')).not.toBeInTheDocument()
        await user.click(within(panel).getByRole('button', { name: 'Cerrar' }))
        await expectClosed()
        unmount()

        setup() // equivale a recargar
        expect(screen.getByText('atajos no')).toBeInTheDocument()
        expect(press(HELP)).toBe(false)
        await user.click(screen.getByRole('button', { name: 'alternar atajos' }))
        expect(screen.getByText('atajos sí')).toBeInTheDocument()
        expect(press(HELP)).toBe(true)
        expect(await dialog()).toBeInTheDocument()
    })

    it('con la preferencia corrupta quedan activados', () => {
        window.localStorage.setItem(PREFERENCES_STORAGE_KEY, '{roto')
        setup()
        expect(screen.getByText('atajos sí')).toBeInTheDocument()
    })
})

it('useShortcuts exige el provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderHook(() => useShortcuts())).toThrow('ShortcutsProvider')
    vi.restoreAllMocks()
})
