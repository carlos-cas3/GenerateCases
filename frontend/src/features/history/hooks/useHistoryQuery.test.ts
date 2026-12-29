import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ExecutionRecord, HistoryFilters } from '../types'
import { DEFAULT_FILTERS } from '../constants'
import { useHistoryQuery } from './useHistoryQuery'

const records: ExecutionRecord[] = Array.from({ length: 12 }, (_, index) => ({
    id: `id-${String(index).padStart(2, '0')}`,
    documentName: `documento ${String(index).padStart(2, '0')}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: `2026-01-${String(index + 1).padStart(2, '0')}T00:00:00Z`,
    startedAt: null,
    cancelledAt: null,
    status: index % 2 === 0 ? 'completed' : 'failed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: index % 2 === 0,
}))

describe('useHistoryQuery', () => {
    it('inicia con filtros por defecto, orden por fecha descendente y primera página', () => {
        const { result } = renderHook(() => useHistoryQuery(records))
        expect(result.current.filters).toEqual(DEFAULT_FILTERS)
        expect(result.current.sort).toEqual({ key: 'completedAt', direction: 'desc' })
        expect(result.current.page).toBe(0)
        expect(result.current.pageSize).toBe(5)
        expect(result.current.totalCount).toBe(12)
        expect(result.current.rows).toHaveLength(5)
        expect(result.current.rows[0].id).toBe('id-11')
        expect(result.current.filteredRows).toHaveLength(12)
        expect(result.current.filteredRows.slice(0, 5)).toEqual(result.current.rows)
        expect(result.current.hasActiveFilters).toBe(false)
    })

    it('cambiar filtros reinicia la página y clearFilters vuelve a los valores iniciales', () => {
        const { result } = renderHook(() => useHistoryQuery(records))
        act(() => {
            result.current.setPage(1)
        })
        expect(result.current.page).toBe(1)
        const filters: HistoryFilters = { query: 'documento 01', status: 'failed', clustering: 'all' }
        act(() => {
            result.current.changeFilters(filters)
        })
        expect(result.current.filters).toEqual(filters)
        expect(result.current.page).toBe(0)
        expect(result.current.totalCount).toBe(1)
        expect(result.current.rows[0].id).toBe('id-01')
        expect(result.current.filteredRows.map(({ id }) => id)).toEqual(['id-01'])
        expect(result.current.hasActiveFilters).toBe(true)
        act(() => {
            result.current.clearFilters()
        })
        expect(result.current.filters).toEqual(DEFAULT_FILTERS)
        expect(result.current.totalCount).toBe(12)
    })

    it('changeSort alterna dirección en la misma columna y usa el sentido inicial en otra', () => {
        const { result } = renderHook(() => useHistoryQuery(records))
        act(() => {
            result.current.changeSort('completedAt')
        })
        expect(result.current.sort).toEqual({ key: 'completedAt', direction: 'asc' })
        expect(result.current.rows[0].id).toBe('id-00')
        act(() => {
            result.current.changeSort('documentName')
        })
        expect(result.current.sort).toEqual({ key: 'documentName', direction: 'asc' })
        expect(result.current.rows[0].id).toBe('id-00')
    })

    it('changePageSize y setPage controlan la paginación y la página se acota al acortar la lista', () => {
        const { result, rerender } = renderHook(({ items }) => useHistoryQuery(items), {
            initialProps: { items: records },
        })
        act(() => {
            result.current.changePageSize(10)
        })
        expect(result.current.pageSize).toBe(10)
        expect(result.current.page).toBe(0)
        expect(result.current.rows).toHaveLength(10)
        act(() => {
            result.current.setPage(1)
        })
        expect(result.current.page).toBe(1)
        expect(result.current.rows).toHaveLength(2)
        rerender({ items: records.slice(0, 3) })
        expect(result.current.page).toBe(0)
        expect(result.current.rows).toHaveLength(3)
    })
})
