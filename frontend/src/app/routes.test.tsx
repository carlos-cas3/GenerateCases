import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
    createMemoryRouter,
    MemoryRouter,
    Route,
    RouterProvider,
    Routes,
    useLocation,
} from 'react-router-dom'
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

/** Foto de la tabla con la que el Historial abre un pipeline. */
const tableContext = vi.hoisted(() => ({
    rows: ['gen-1', 'gen-2', 'gen-3'].map((id) => ({
        id,
        documentName: `${id}.pdf`,
        createdAt: '2026-01-15T10:30:00Z',
    })),
    filters: { query: 'gen', status: 'all' as const },
    pageSize: 5,
    page: 0,
}))

vi.mock('./providers/authContext', () => ({
    useAuth: () => authState.current,
}))

vi.mock('@/features/generation/pages/GenerationPage', () => ({
    GenerationPage: ({ onOpenExecution }: { onOpenExecution: (id: string) => void }) => (
        <div>
            <span>Stub GenerationPage</span>
            <button type="button" onClick={() => onOpenExecution('gen-1')}>
                abrir generación
            </button>
        </div>
    ),
}))

vi.mock('@/features/generation/pages/GenerationsPage', () => ({
    GenerationsPage: ({
        onOpenExecution,
    }: {
        onOpenExecution: (id: string, context: typeof tableContext) => void
    }) => (
        <div>
            <span>Stub GenerationsPage</span>
            <button type="button" onClick={() => onOpenExecution('gen-2', tableContext)}>
                abrir historial
            </button>
        </div>
    ),
}))

vi.mock('@/features/generation', async () => ({
    ...(await vi.importActual('@/features/generation/utils/generationTableContext')),
    ...(await vi.importActual('@/features/generation/utils/generationTableReturn')),
    ExecutionPage: ({
        executionId,
        tableNavigation,
        onBack,
        onViewResults,
    }: {
        executionId: string
        tableNavigation?: {
            previous?: { id: string }
            next?: { id: string }
            onNavigate: (id: string) => void
        }
        onBack: () => void
        onViewResults: () => void
    }) => (
        <div>
            <span>Stub ExecutionPage {executionId}</span>
            <button type="button" onClick={onBack}>
                volver al historial
            </button>
            <button type="button" onClick={onViewResults}>
                ver resultados
            </button>
            {tableNavigation && (
                <>
                    <span>
                        vecinos {tableNavigation.previous?.id ?? '-'} {tableNavigation.next?.id ?? '-'}
                    </span>
                    <button
                        type="button"
                        onClick={() => tableNavigation.onNavigate(tableNavigation.next?.id ?? '')}
                    >
                        siguiente
                    </button>
                </>
            )}
        </div>
    ),
}))

vi.mock('@/features/history', () => ({
    HistoryPage: ({ onView }: { onView?: (record: { id: string }) => void }) => (
        <div>
            <span>Stub HistoryPage</span>
            <button type="button" onClick={() => onView?.({ id: 'hist-1' })}>
                ver ficha
            </button>
        </div>
    ),
    TraceabilityPage: ({
        executionId,
        onBack,
    }: {
        executionId: string
        onBack: () => void
    }) => (
        <div>
            <span>Stub TraceabilityPage {executionId}</span>
            <button type="button" onClick={onBack}>
                volver a resultados
            </button>
        </div>
    ),
}))

vi.mock('@/features/documents', () => ({
    DocumentsPage: () => (
        <div>
            <span>Stub DocumentsPage</span>
        </div>
    ),
}))

vi.mock('@/features/settings', () => ({
    SettingsPage: ({
        mode,
        notice,
        hasToken,
        onSubmit,
        onSignOut,
        onSignedIn,
        shortcutsEnabled,
        onShortcutsChange,
    }: {
        mode: string
        notice: string | null
        hasToken: boolean
        onSubmit: (candidate: string) => Promise<string | null>
        onSignOut: () => void
        onSignedIn: () => void
        shortcutsEnabled: boolean
        onShortcutsChange: (enabled: boolean) => void
    }) => (
        <div>
            <span>Stub SettingsPage</span>
            <span>modo {mode}</span>
            <span>aviso {notice ?? 'ninguno'}</span>
            <span>token {hasToken ? 'sí' : 'no'}</span>
            <button
                type="button"
                onClick={() => {
                    void onSubmit('clave')
                }}
            >
                probar clave
            </button>
            <button type="button" onClick={onSignOut}>
                salir
            </button>
            <button type="button" onClick={onSignedIn}>
                entrar
            </button>
            <span>atajos {shortcutsEnabled ? 'sí' : 'no'}</span>
            <button type="button" onClick={() => onShortcutsChange(!shortcutsEnabled)}>
                cambiar atajos
            </button>
        </div>
    ),
}))

import { peekTableReturn, saveTableReturn } from '@/features/generation/utils/generationTableReturn'
import { routes } from './routes'
import { ShortcutsProvider } from './shortcuts/ShortcutsProvider'
import {
    executionDetailPath,
    LEGACY_ROUTES,
    resultDetailPath,
    ROUTES,
} from './paths'
import { GenerationRoute } from './GenerationRoute'
import { GenerationsRoute } from './GenerationsRoute'
import { HistoryRoute } from './HistoryRoute'
import { ExecutionRoute } from './ExecutionRoute'
import { ExecutionDetailRoute } from './ExecutionDetailRoute'
import { SettingsRoute } from './SettingsRoute'

function LocationProbe() {
    const location = useLocation()
    return (
        <>
            <span data-testid="location">{location.pathname}</span>
            <span data-testid="state">{JSON.stringify(location.state)}</span>
        </>
    )
}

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

const renderRoutesAt = (initialPath: string) => {
    const router = createMemoryRouter(routes, { initialEntries: [initialPath] })
    return render(<RouterProvider router={router} />)
}

describe('paths', () => {
    it('define las rutas y genera las URLs de detalle', () => {
        expect(ROUTES.generation).toBe('/')
        expect(ROUTES.generationList).toBe('/generations')
        expect(ROUTES.executionDetail).toBe('/generations/:executionId')
        expect(ROUTES.results).toBe('/results')
        expect(ROUTES.resultDetail).toBe('/results/:executionId')
        expect(ROUTES.documents).toBe('/documents')
        expect(ROUTES.settings).toBe('/settings')
        expect(LEGACY_ROUTES.generationList).toBe('/generation')
        expect(LEGACY_ROUTES.executionDetail).toBe('/generation/:executionId')
        expect(LEGACY_ROUTES.results).toBe('/history')
        expect(LEGACY_ROUTES.resultDetail).toBe('/history/:executionId')
        expect(resultDetailPath('abc')).toBe('/results/abc')
        expect(executionDetailPath('abc')).toBe('/generations/abc')
    })
})

describe('routes', () => {
    beforeEach(() => {
        authState.current = makeAuth()
    })

    it.each([
        ['/', 'Stub GenerationPage'],
        ['/generations', 'Stub GenerationsPage'],
        ['/generations/gen-9', 'Stub ExecutionPage gen-9'],
        ['/results', 'Stub HistoryPage'],
        ['/results/res-9', 'Stub TraceabilityPage res-9'],
        ['/documents', 'Stub DocumentsPage'],
        ['/settings', 'Stub SettingsPage'],
    ])('la ruta %s carga su vista', async (path, expectedText) => {
        renderRoutesAt(path)
        expect(await screen.findByText(expectedText)).toBeInTheDocument()
    })

    it.each([
        ['/generation', 'Stub GenerationsPage'],
        ['/generation/gen-5', 'Stub ExecutionPage gen-5'],
        ['/history', 'Stub HistoryPage'],
        ['/history/res-5', 'Stub TraceabilityPage res-5'],
        ['/comparison', 'Stub HistoryPage'],
        ['/ruta-desconocida', 'Stub GenerationPage'],
    ])('la URL %s redirige a su vista equivalente', async (path, expectedText) => {
        renderRoutesAt(path)
        expect(await screen.findByText(expectedText)).toBeInTheDocument()
    })
})

describe('Route components', () => {
    beforeEach(() => {
        sessionStorage.clear()
        authState.current = makeAuth()
    })

    it('GenerationRoute navega al detalle al abrir una ejecución', async () => {
        const user = userEvent.setup()
        render(
            <MemoryRouter initialEntries={['/']}>
                <Routes>
                    <Route path="/" element={<GenerationRoute />} />
                    <Route path="/generations/:executionId" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        await user.click(screen.getByRole('button', { name: 'abrir generación' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/generations/gen-1')
    })

    it('GenerationsRoute navega al detalle con la foto de la tabla y guarda la vuelta', async () => {
        const user = userEvent.setup()
        render(
            <MemoryRouter initialEntries={['/generations']}>
                <Routes>
                    <Route path="/generations" element={<GenerationsRoute />} />
                    <Route path="/generations/:executionId" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        await user.click(screen.getByRole('button', { name: 'abrir historial' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/generations/gen-2')
        expect(JSON.parse(screen.getByTestId('state').textContent)).toEqual({ generationTable: tableContext })
        expect(peekTableReturn()).toMatchObject({ filters: tableContext.filters, highlightId: 'gen-2' })
    })

    it('HistoryRoute abre la ficha de resultados de la ejecución', async () => {
        const user = userEvent.setup()
        render(
            <MemoryRouter initialEntries={['/results']}>
                <Routes>
                    <Route path="/results" element={<HistoryRoute />} />
                    <Route path="/results/:executionId" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        await user.click(screen.getByRole('button', { name: 'ver ficha' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/results/hist-1')
    })

    it('ExecutionRoute pasa el id y vuelve al historial', async () => {
        const user = userEvent.setup()
        render(
            <MemoryRouter initialEntries={['/generations/gen-7']}>
                <Routes>
                    <Route path="/generations/:executionId" element={<ExecutionRoute />} />
                    <Route path="/generations" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByText('Stub ExecutionPage gen-7')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'volver al historial' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/generations')
    })

    it('ExecutionRoute navega entre filas conservando la foto y actualiza la vuelta', async () => {
        const user = userEvent.setup()
        render(
            <MemoryRouter
                initialEntries={[{ pathname: '/generations/gen-1', state: { generationTable: tableContext } }]}
            >
                <Routes>
                    <Route
                        path="/generations/:executionId"
                        element={
                            <>
                                <ExecutionRoute />
                                <LocationProbe />
                            </>
                        }
                    />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByText('vecinos - gen-2')).toBeInTheDocument()
        expect(peekTableReturn()?.highlightId).toBe('gen-1')

        await user.click(screen.getByRole('button', { name: 'siguiente' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/generations/gen-2')
        expect(JSON.parse(screen.getByTestId('state').textContent)).toEqual({ generationTable: tableContext })
        expect(screen.getByText('vecinos gen-1 gen-3')).toBeInTheDocument()
        expect(peekTableReturn()?.highlightId).toBe('gen-2')
    })

    it.each([
        ['sin estado', null],
        ['con una foto inválida', { generationTable: { rows: 'x' } }],
    ])('ExecutionRoute %s no ofrece navegación y descarta la vuelta pendiente', (_name, state) => {
        saveTableReturn(tableContext, 'gen-3')
        render(
            <MemoryRouter initialEntries={[{ pathname: '/generations/gen-1', state }]}>
                <Routes>
                    <Route path="/generations/:executionId" element={<ExecutionRoute />} />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByText('Stub ExecutionPage gen-1')).toBeInTheDocument()
        expect(screen.queryByText(/^vecinos/)).not.toBeInTheDocument()
        expect(peekTableReturn()).toBeUndefined()
    })

    it('ExecutionRoute abre los resultados de la ejecución', async () => {
        const user = userEvent.setup()
        render(
            <MemoryRouter initialEntries={['/generations/gen-8']}>
                <Routes>
                    <Route path="/generations/:executionId" element={<ExecutionRoute />} />
                    <Route path="/results/:executionId" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        await user.click(screen.getByRole('button', { name: 'ver resultados' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/results/gen-8')
    })

    it('ExecutionDetailRoute pasa el id y vuelve a resultados', async () => {
        const user = userEvent.setup()
        render(
            <MemoryRouter initialEntries={['/results/res-7']}>
                <Routes>
                    <Route path="/results/:executionId" element={<ExecutionDetailRoute />} />
                    <Route path="/results" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByText('Stub TraceabilityPage res-7')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'volver a resultados' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/results')
    })

    it.each([
        ['disabled', 'disabled'],
        ['needs_token', 'needs_token'],
        ['checking', 'needs_token'],
        ['ready', 'ready'],
    ] as const)('SettingsRoute traduce el estado %s al modo %s', (status, expectedMode) => {
        authState.current = makeAuth({ status })
        render(
            <MemoryRouter initialEntries={['/settings']}>
                <Routes>
                    <Route path="/settings" element={<ShortcutsProvider><SettingsRoute /></ShortcutsProvider>} />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByText(`modo ${expectedMode}`)).toBeInTheDocument()
    })

    it('SettingsRoute conecta el aviso, el token, signIn, signOut y la vuelta a inicio', async () => {
        const user = userEvent.setup()
        authState.current = makeAuth({
            status: 'ready',
            notice: 'expired',
            hasToken: true,
        })
        authState.current.signIn.mockResolvedValue(null)
        render(
            <MemoryRouter initialEntries={['/settings']}>
                <Routes>
                    <Route path="/settings" element={<ShortcutsProvider><SettingsRoute /></ShortcutsProvider>} />
                    <Route path="/" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByText('modo ready')).toBeInTheDocument()
        expect(screen.getByText('aviso expired')).toBeInTheDocument()
        expect(screen.getByText('token sí')).toBeInTheDocument()
        expect(screen.getByText('atajos sí')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'cambiar atajos' }))
        expect(screen.getByText('atajos no')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'cambiar atajos' }))

        await user.click(screen.getByRole('button', { name: 'probar clave' }))
        expect(authState.current.signIn).toHaveBeenCalledWith('clave')

        await user.click(screen.getByRole('button', { name: 'salir' }))
        expect(authState.current.signOut).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'entrar' }))
        expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
    })
})
