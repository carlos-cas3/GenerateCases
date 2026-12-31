import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import type { TraceabilityPageProps } from '@/features/history/pages/TraceabilityPage'

vi.mock('@/features/history', () => ({
    TraceabilityPage: ({ location, onLocationChange, onBack }: TraceabilityPageProps) => (
        <>
            <output>{`${location.view}|${location.selectedId}`}</output>
            <button onClick={() => onLocationChange({ view: 'reading', selectedId: 'r1' })}>leer</button>
            <button onClick={() => onLocationChange({ view: 'map', selectedId: null })}>mapa</button>
            <button onClick={onBack}>volver</button>
        </>
    ),
}))

import { ExecutionDetailRoute } from './ExecutionDetailRoute'

it('guarda el modo y la selección en la URL sin llenar el historial', async () => {
    const user = userEvent.setup()
    const router = createMemoryRouter(
        [
            { path: '/results/:executionId', element: <ExecutionDetailRoute /> },
            { path: '/results', element: <p>lista</p> },
        ],
        { initialEntries: ['/results', '/results/g1?vista=lectura&sel=t1'] },
    )
    render(<RouterProvider router={router} />)
    expect(screen.getByText('reading|t1')).toBeInTheDocument()

    await user.click(screen.getByText('mapa'))
    expect(screen.getByText('map|null')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')

    await user.click(screen.getByText('leer'))
    expect(router.state.location.search).toBe('?vista=lectura&sel=r1')
    expect(router.state.historyAction).toBe('REPLACE')

    await user.click(screen.getByText('volver'))
    expect(screen.getByText('lista')).toBeInTheDocument()
})
