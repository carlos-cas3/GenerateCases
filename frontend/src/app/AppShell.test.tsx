import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

interface AuthState {
    status: 'checking' | 'disabled' | 'ready' | 'needs_token'
    notice: 'required' | 'expired' | null
    connectionError: string | null
    hasToken: boolean
    retry: ReturnType<typeof vi.fn>
    signIn: ReturnType<typeof vi.fn>
    signOut: ReturnType<typeof vi.fn>
}

const authState = vi.hoisted(() => ({ current: {} as AuthState }))

vi.mock('./providers/authContext', () => ({
    useAuth: () => authState.current,
}))

import { AppShell } from './AppShell'

const makeAuth = (overrides: Partial<AuthState> = {}): AuthState => ({
    status: 'ready',
    notice: null,
    connectionError: null,
    hasToken: false,
    retry: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
})

const renderShell = (initialPath: string) =>
    render(
        <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
                <Route path="/" element={<AppShell />}>
                    <Route index element={<div>Vista nueva generación</div>} />
                    <Route path="generations" element={<div>Vista generaciones</div>} />
                    <Route
                        path="generations/:executionId"
                        element={<div>Vista detalle generación</div>}
                    />
                    <Route path="results" element={<div>Vista resultados</div>} />
                    <Route path="documents" element={<div>Vista documentos</div>} />
                    <Route path="settings" element={<div>Vista ajustes</div>} />
                </Route>
            </Routes>
        </MemoryRouter>,
    )

describe('AppShell', () => {
    beforeEach(() => {
        authState.current = makeAuth()
        window.localStorage.clear()
    })

    it('mientras comprueba el acceso muestra el estado de carga sin montar la vista', () => {
        authState.current = makeAuth({ status: 'checking' })
        renderShell('/')

        expect(screen.getByText('TestGen')).toBeInTheDocument()
        expect(screen.getByRole('status')).toHaveTextContent('Comprobando acceso…')
        expect(screen.queryByText('Vista nueva generación')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Ajustes' })).toBeInTheDocument()
    })

    it('si el sondeo falla por conexión muestra el error y permite reintentar', async () => {
        const user = userEvent.setup()
        authState.current = makeAuth({
            status: 'checking',
            connectionError: 'No se pudo conectar con el servidor.',
        })
        renderShell('/')

        expect(screen.getByRole('alert')).toHaveTextContent(
            'No se pudo conectar con el servidor.',
        )
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(authState.current.retry).toHaveBeenCalledTimes(1)
    })

    it('sin clave válida redirige a Ajustes desde una vista privada', () => {
        authState.current = makeAuth({ status: 'needs_token', notice: 'required' })
        renderShell('/results')

        expect(screen.getByText('Vista ajustes')).toBeInTheDocument()
        expect(screen.queryByText('Vista resultados')).not.toBeInTheDocument()
    })

    it('sin clave válida deja montar la propia vista de Ajustes', () => {
        authState.current = makeAuth({ status: 'needs_token', notice: 'required' })
        renderShell('/settings')

        expect(screen.getByText('Vista ajustes')).toBeInTheDocument()
    })

    it('con acceso listo navega por el menú y marca la opción activa', async () => {
        const user = userEvent.setup()
        renderShell('/')

        expect(screen.getByText('Vista nueva generación')).toBeInTheDocument()
        const nav = screen.getByRole('navigation', { name: 'Navegación principal' })
        expect(within(nav).getByRole('link', { name: 'Nueva generación' })).toHaveAttribute(
            'aria-current',
            'page',
        )

        await user.click(within(nav).getByRole('link', { name: 'Resultados' }))

        expect(screen.getByText('Vista resultados')).toBeInTheDocument()
        expect(within(nav).getByRole('link', { name: 'Resultados' })).toHaveAttribute(
            'aria-current',
            'page',
        )
        expect(
            within(nav).getByRole('link', { name: 'Nueva generación' }),
        ).not.toHaveAttribute('aria-current')
    })

    it('marca el historial como activo también en sus subrutas', () => {
        renderShell('/generations/123')

        expect(screen.getByText('Vista detalle generación')).toBeInTheDocument()
        expect(
            screen.getByRole('link', { name: 'Historial de generaciones' }),
        ).toHaveAttribute('aria-current', 'page')
    })

    it('el botón de Ajustes navega a su ruta', async () => {
        const user = userEvent.setup()
        renderShell('/')

        await user.click(screen.getByRole('button', { name: 'Ajustes' }))

        expect(screen.getByText('Vista ajustes')).toBeInTheDocument()
    })

    it('con el acceso desactivado monta directamente la vista privada', () => {
        authState.current = makeAuth({ status: 'disabled' })
        renderShell('/documents')

        expect(screen.getByText('Vista documentos')).toBeInTheDocument()
    })

    it('Alt+1…Alt+5 navegan como el menú y marcan la opción activa', () => {
        renderShell('/documents')
        const views: [number, string, string][] = [
            [1, 'Vista nueva generación', 'Nueva generación'],
            [2, 'Vista generaciones', 'Historial de generaciones'],
            [3, 'Vista resultados', 'Resultados'],
            [4, 'Vista documentos', 'Documentos'],
        ]
        for (const [digit, view, link] of views) {
            fireEvent.keyDown(document.body, { key: `${digit}`, code: `Digit${digit}`, altKey: true })
            expect(screen.getByText(view)).toBeInTheDocument()
            expect(screen.getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
        }
        fireEvent.keyDown(document.body, { key: '5', code: 'Digit5', altKey: true })
        expect(screen.getByText('Vista ajustes')).toBeInTheDocument()
    })

    it('sin clave válida los atajos no sacan de Ajustes', () => {
        authState.current = makeAuth({ status: 'needs_token', notice: 'required' })
        renderShell('/settings')
        fireEvent.keyDown(document.body, { key: '3', code: 'Digit3', altKey: true })
        expect(screen.getByText('Vista ajustes')).toBeInTheDocument()
        expect(screen.queryByText('Vista resultados')).not.toBeInTheDocument()
    })

    it('el botón «Atajos de teclado» abre el panel de ayuda', async () => {
        const user = userEvent.setup()
        renderShell('/')
        await user.click(screen.getByRole('button', { name: 'Atajos de teclado' }))
        expect(await screen.findByRole('dialog', { name: 'Atajos de teclado' })).toBeInTheDocument()
    })
})
