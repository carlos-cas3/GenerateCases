import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { HistoryFilters } from '../types'
import { ExecutionFiltersCard } from './ExecutionFiltersCard'

const EMPTY_FILTERS: HistoryFilters = { query: '', status: 'all', clustering: 'all' }

const isActive = (filters: HistoryFilters) =>
    filters.query.trim() !== '' ||
    filters.status !== 'all' ||
    filters.clustering !== 'all'

function FiltersHarness({
    onChange,
    onClear,
}: {
    onChange: (filters: HistoryFilters) => void
    onClear: () => void
}) {
    const [filters, setFilters] = useState<HistoryFilters>(EMPTY_FILTERS)
    const handleChange = (next: HistoryFilters) => {
        onChange(next)
        setFilters(next)
    }
    return (
        <ExecutionFiltersCard
            filters={filters}
            onFiltersChange={handleChange}
            onClear={onClear}
            hasActiveFilters={isActive(filters)}
        />
    )
}

describe('ExecutionFiltersCard', () => {
    it('permite buscar, limpiar la búsqueda, filtrar por estado y clustering y limpiar todo', async () => {
        const user = userEvent.setup()
        const onChange = vi.fn()
        const onClear = vi.fn()
        render(<FiltersHarness onChange={onChange} onClear={onClear} />)

        const search = screen.getByLabelText('Buscar por nombre del documento')
        expect(search).toHaveValue('')
        expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeDisabled()
        expect(
            screen.queryByRole('button', { name: 'Limpiar búsqueda' }),
        ).not.toBeInTheDocument()

        await user.type(search, 'historia')
        expect(onChange).toHaveBeenLastCalledWith({
            query: 'historia',
            status: 'all',
            clustering: 'all',
        })
        expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeEnabled()

        await user.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
        expect(search).toHaveValue('')
        expect(
            screen.queryByRole('button', { name: 'Limpiar búsqueda' }),
        ).not.toBeInTheDocument()

        await user.click(screen.getByRole('combobox', { name: 'Estado' }))
        await user.click(await screen.findByRole('option', { name: 'Fallidas' }))
        expect(onChange).toHaveBeenLastCalledWith({
            query: '',
            status: 'failed',
            clustering: 'all',
        })

        await user.click(screen.getByRole('combobox', { name: 'Clustering' }))
        await user.click(await screen.findByRole('option', { name: 'Sí' }))
        expect(onChange).toHaveBeenLastCalledWith({
            query: '',
            status: 'failed',
            clustering: 'yes',
        })

        await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
        expect(onClear).toHaveBeenCalledTimes(1)
    })

    it('«Estado» no ofrece «En espera» y «En ejecución» sigue filtrando', async () => {
        const user = userEvent.setup()
        const onChange = vi.fn()
        render(<FiltersHarness onChange={onChange} onClear={vi.fn()} />)

        await user.click(screen.getByRole('combobox', { name: 'Estado' }))
        const options = await screen.findAllByRole('option')
        expect(options.map((option) => option.textContent)).toEqual([
            'Todas',
            'En ejecución',
            'Completadas',
            'Fallidas',
            'Canceladas',
        ])
        await user.click(screen.getByRole('option', { name: 'En ejecución' }))
        expect(onChange).toHaveBeenLastCalledWith({ query: '', status: 'in_progress', clustering: 'all' })
    })
})
