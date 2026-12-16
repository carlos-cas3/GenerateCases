import { describe, expect, it } from 'vitest'
import type { Generation } from '../types'
import {
    DEFAULT_LIST_FILTERS,
    hasActiveListFilters,
    paginateGenerations,
    queryGenerations,
} from './generationListQuery'

const generation = (
    id: string,
    documentName: string,
    status: Generation['status'],
    createdAt: string,
): Generation => ({
    id,
    documentId: `doc-${id}`,
    documentName,
    createdAt,
    status,
    semanticGrouping: true,
    stages: [],
})

const generations = [
    generation('1', 'Informe de reservas.pdf', 'completed', '2026-01-02T00:00:00Z'),
    generation('2', 'reservas mensuales.docx', 'failed', '2026-01-05T00:00:00Z'),
    generation('3', 'Otro documento.txt', 'completed', '2026-01-04T00:00:00Z'),
    generation('4', 'Informe final.pdf', 'in_progress', '2026-01-03T00:00:00Z'),
]

describe('hasActiveListFilters', () => {
    it('detecta búsqueda con texto o estado distinto de all', () => {
        expect(hasActiveListFilters(DEFAULT_LIST_FILTERS)).toBe(false)
        expect(hasActiveListFilters({ query: '   ', status: 'all' })).toBe(false)
        expect(hasActiveListFilters({ query: 'informe', status: 'all' })).toBe(true)
        expect(hasActiveListFilters({ query: '', status: 'failed' })).toBe(true)
    })
})

describe('queryGenerations', () => {
    it('filtra por estado', () => {
        const result = queryGenerations(generations, { query: '', status: 'completed' })
        expect(result.map((g) => g.id)).toEqual(['3', '1'])
    })

    it('ordena por fecha descendente sin búsqueda', () => {
        const result = queryGenerations(generations, DEFAULT_LIST_FILTERS)
        expect(result.map((g) => g.id)).toEqual(['2', '3', '4', '1'])
    })

    it('con búsqueda prioriza prefijo sobre coincidencia parcial', () => {
        const prefix = queryGenerations(generations, { query: 'INFORME', status: 'all' })
        expect(prefix.map((g) => g.id)).toEqual(['4', '1'])
        const partial = queryGenerations(generations, { query: 'reserv', status: 'all' })
        expect(partial.map((g) => g.id)).toEqual(['2', '1'])
    })

    it('normaliza tildes y descarta las que no coinciden', () => {
        expect(queryGenerations(generations, { query: 'ninguno', status: 'all' })).toEqual([])
        expect(queryGenerations(generations, { query: '  ', status: 'all' })).toHaveLength(4)
    })
})

describe('paginateGenerations', () => {
    it('acota la página a la última existente', () => {
        const items = generations
        expect(paginateGenerations(items, 0, 2)).toEqual({
            page: 0,
            rows: items.slice(0, 2),
        })
        expect(paginateGenerations(items, 99, 2)).toEqual({
            page: 1,
            rows: items.slice(2, 4),
        })
        expect(paginateGenerations([], 5, 10)).toEqual({ page: 0, rows: [] })
    })
})
