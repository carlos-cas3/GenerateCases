import { render, screen, within } from '@testing-library/react'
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
                    <Route path="settings" element={<div>Vista configuración</div>} />
                </Route>
            </Routes>
        </MemoryRouter>,
    )

describe('AppShell', () => {
    beforeEach(() => {
        authState.current = makeAuth()
    })

    it('mientras comprueba el acceso muestra el estado de carga sin montar la vista', () => {
        authState.current = makeAuth({ status: 'checking' })
        renderShell('/')

        expect(screen.getByText('TestGen')).toBeInTheDocument()
        expect(screen.getByRole('status')).toHaveTextContent('Comprobando acceso…')
        expect(screen.queryByText('Vista nueva generación')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Configuración' })).toBeInTheDocument()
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

    it('sin clave válida redirige a Configuración desde una vista privada', () => {
        authState.current = makeAuth({ status: 'needs_token', notice: 'required' })
        renderShell('/results')

        expect(screen.getByText('Vista configuración')).toBeInTheDocument()
        expect(screen.queryByText('Vista resultados')).not.toBeInTheDocument()
    })

    it('sin clave válida deja montar la propia vista de Configuración', () => {
        authState.current = makeAuth({ status: 'needs_token', notice: 'required' })
        renderShell('/settings')

        expect(screen.getByText('Vista configuración')).toBeInTheDocument()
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

    it('el botón de Configuración navega a su ruta', async () => {
        const user = userEvent.setup()
        renderShell('/')

        await user.click(screen.getByRole('button', { name: 'Configuración' }))

        expect(screen.getByText('Vista configuración')).toBeInTheDocument()
    })

    it('con el acceso desactivado monta directamente la vista privada', () => {
        authState.current = makeAuth({ status: 'disabled' })
        renderShell('/documents')

        expect(screen.getByText('Vista documentos')).toBeInTheDocument()
    })
})
