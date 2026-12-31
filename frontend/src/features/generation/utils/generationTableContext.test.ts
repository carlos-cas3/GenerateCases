import { describe, expect, it } from 'vitest'
import type { Generation } from '../types'
import {
    asGenerationTableContext,
    createTableContext,
    pageOfRow,
    tableNeighbors,
} from './generationTableContext'

const row = (id: string) => ({ id, documentName: `${id}.pdf`, createdAt: '2026-01-15T10:30:00Z' })
const rowsOf = (count: number) => Array.from({ length: count }, (_, index) => row(`r${index + 1}`))

describe('tableNeighbors', () => {
    const rows = rowsOf(3)

    it('da la fila de arriba y la de abajo, y ninguna más allá de los extremos', () => {
        expect(tableNeighbors(rows, 'r2')).toEqual({ previous: rows[0], next: rows[2] })
        expect(tableNeighbors(rows, 'r1')).toEqual({ previous: undefined, next: rows[1] })
        expect(tableNeighbors(rows, 'r3')).toEqual({ previous: rows[1], next: undefined })
    })

    it('sin vecinos si es la única, no está o no hay filas', () => {
        for (const [list, id] of [[rowsOf(1), 'r1'], [rows, 'x'], [[], 'r1']] as const) {
            const { previous, next } = tableNeighbors(list, id)
            expect(previous).toBeUndefined()
            expect(next).toBeUndefined()
        }
    })
})

describe('pageOfRow', () => {
    it('calcula la página (0-based) de la fila', () => {
        const rows = rowsOf(12)
        expect(pageOfRow(rows, 'r5', 5, 9)).toBe(0)
        expect(pageOfRow(rows, 'r6', 5, 9)).toBe(1)
        expect(pageOfRow(rows, 'r12', 5, 9)).toBe(2)
    })

    it('usa el respaldo si la fila no está', () => {
        expect(pageOfRow(rowsOf(12), 'x', 5, 1)).toBe(1)
        expect(pageOfRow([], 'r1', 5, 3)).toBe(3)
    })
})

describe('createTableContext', () => {
    it('recorta las filas, pasa la fecha a ISO y calcula la página de la abierta', () => {
        const generation = (id: string, createdAt: string | Date): Generation => ({
            ...row(id),
            createdAt,
            documentId: 'doc',
            status: 'completed',
            semanticGrouping: true,
            stages: [],
        })
        const results = [
            ...rowsOf(5).map(({ id, createdAt }) => generation(id, createdAt)),
            generation('r6', new Date('2026-01-15T10:30:00Z')),
        ]
        const filters = { query: 'r', status: 'completed' } as const
        expect(createTableContext(results, 'r6', { filters, pageSize: 5, page: 0 })).toEqual({
            rows: [...rowsOf(5), { ...row('r6'), createdAt: '2026-01-15T10:30:00.000Z' }],
            filters,
            pageSize: 5,
            page: 1,
        })
    })
})

describe('asGenerationTableContext', () => {
    const valid = { rows: rowsOf(2), filters: { query: '', status: 'all' }, pageSize: 5, page: 0 }

    it('acepta una foto completa', () => {
        expect(asGenerationTableContext(valid)).toEqual(valid)
    })

    it.each([
        ['null', null],
        ['undefined', undefined],
        ['un primitivo', 'x'],
        ['rows que no es una lista', { ...valid, rows: {} }],
        ['una fila null', { ...valid, rows: [null] }],
        ['una fila sin id', { ...valid, rows: [{ ...row('a'), id: undefined }] }],
        ['una fila sin documento', { ...valid, rows: [{ ...row('a'), documentName: undefined }] }],
        ['una fila sin fecha', { ...valid, rows: [{ ...row('a'), createdAt: undefined }] }],
        ['sin filtros', { ...valid, filters: undefined }],
        ['una búsqueda que no es texto', { ...valid, filters: { query: 1, status: 'all' } }],
        ['un Estado desconocido', { ...valid, filters: { query: '', status: 'otro' } }],
        ['un tamaño de página que no es número', { ...valid, pageSize: '5' }],
        ['un tamaño de página que la tabla no ofrece', { ...valid, pageSize: 7 }],
        ['una página que no es número', { ...valid, page: '0' }],
        ['una página negativa', { ...valid, page: -1 }],
        ['una página con decimales', { ...valid, page: 0.5 }],
    ])('rechaza %s', (_name, value) => {
        expect(asGenerationTableContext(value)).toBeUndefined()
    })
})
