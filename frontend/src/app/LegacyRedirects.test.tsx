import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { LegacyExecutionRedirect, LegacyResultRedirect } from './LegacyRedirects'

function LocationProbe() {
    const location = useLocation()
    return <span data-testid="location">{location.pathname}</span>
}

describe('LegacyRedirects', () => {
    it('redirige /generation/:executionId conservando el identificador', () => {
        render(
            <MemoryRouter initialEntries={['/generation/abc-123']}>
                <Routes>
                    <Route
                        path="/generation/:executionId"
                        element={<LegacyExecutionRedirect />}
                    />
                    <Route path="/generations/:executionId" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByTestId('location')).toHaveTextContent('/generations/abc-123')
    })

    it('redirige /history/:executionId conservando el identificador', () => {
        render(
            <MemoryRouter initialEntries={['/history/xyz-789']}>
                <Routes>
                    <Route path="/history/:executionId" element={<LegacyResultRedirect />} />
                    <Route path="/results/:executionId" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByTestId('location')).toHaveTextContent('/results/xyz-789')
    })

    it('sin identificador redirige a la ruta equivalente vacía', () => {
        render(
            <MemoryRouter initialEntries={['/legacy-sin-id']}>
                <Routes>
                    <Route path="/legacy-sin-id" element={<LegacyExecutionRedirect />} />
                    <Route path="*" element={<LocationProbe />} />
                </Routes>
            </MemoryRouter>,
        )

        expect(screen.getByTestId('location')).toHaveTextContent('/generations')
    })
})
