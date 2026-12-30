import { describe, expect, it } from 'vitest'
import type { ExecutionRecord } from '../types'
import {
    MATCH_RANK,
    filterRecords,
    hasActiveFilters,
    paginate,
    sortRecords,
} from './historyQuery'

const rec = (partial: Partial<ExecutionRecord> & { id: string }): ExecutionRecord => ({
    documentName: `${partial.id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    cancelledAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
    ...partial,
})

const records: ExecutionRecord[] = [
    rec({
        id: 'a',
        documentName: 'Alfa 2.pdf',
        completedAt: '2026-01-03T00:00:00Z',
        huCount: 1,
        uploadedAt: '2026-01-01T00:00:00Z',
        clustering: true,
    }),
    rec({
        id: 'b',
        documentName: 'beta 10.pdf',
        completedAt: null,
        status: 'failed',
        rfCount: 1,
        cpCount: 5,
        uploadedAt: '2026-01-02T00:00:00Z',
        clustering: false,
    }),
    rec({
        id: 'c',
        documentName: 'Alfa 10.pdf',
        completedAt: '2026-01-01T00:00:00Z',
        huCount: 2,
        uploadedAt: '2026-01-03T00:00:00Z',
        clustering: true,
    }),
]

describe('filtros del historial', () => {
    it('hasActiveFilters detecta texto, estado y agrupación', () => {
        expect(hasActiveFilters({ query: ' ', status: 'all', clustering: 'all' })).toBe(false)
        expect(hasActiveFilters({ query: 'x', status: 'all', clustering: 'all' })).toBe(true)
        expect(hasActiveFilters({ query: '', status: 'failed', clustering: 'all' })).toBe(true)
        expect(hasActiveFilters({ query: '', status: 'all', clustering: 'no' })).toBe(true)
    })

    it('filterRecords aplica texto normalizado, estado y agrupación', () => {
        const all = { query: '', status: 'all', clustering: 'all' } as const
        expect(filterRecords(records, all).map((r) => r.id)).toEqual(['a', 'b', 'c'])
        expect(
            filterRecords(records, { query: 'ALFA', status: 'all', clustering: 'all' }).map(
                (r) => r.id,
            ),
        ).toEqual(['a', 'c'])
        expect(
            filterRecords(records, { query: '', status: 'failed', clustering: 'all' }).map(
                (r) => r.id,
            ),
        ).toEqual(['b'])
        expect(
            filterRecords(records, { query: '', status: 'all', clustering: 'no' }).map((r) => r.id),
        ).toEqual(['b'])
        expect(
            filterRecords(records, { query: '', status: 'all', clustering: 'yes' }).map(
                (r) => r.id,
            ),
        ).toEqual(['a', 'c'])
        expect(
            filterRecords(records, { query: 'zzz', status: 'all', clustering: 'all' }),
        ).toEqual([])
    })

    it('paginate corta por página', () => {
        expect(paginate(['a', 'b', 'c'], 1, 2)).toEqual(['c'])
        expect(paginate(['a', 'b', 'c'], 0, 2)).toEqual(['a', 'b'])
    })
})

describe('sortRecords', () => {
    it('ordena por nombre en ambos sentidos con comparación numérica', () => {
        expect(
            sortRecords(records, { key: 'documentName', direction: 'asc' }).map((r) => r.id),
        ).toEqual(['a', 'c', 'b'])
        expect(
            sortRecords(records, { key: 'documentName', direction: 'desc' }).map((r) => r.id),
        ).toEqual(['b', 'c', 'a'])
    })

    it('ordena por completedAt dejando los nulos al final en ambos sentidos', () => {
        expect(
            sortRecords(records, { key: 'completedAt', direction: 'desc' }).map((r) => r.id),
        ).toEqual(['a', 'c', 'b'])
        expect(
            sortRecords(records, { key: 'completedAt', direction: 'asc' }).map((r) => r.id),
        ).toEqual(['c', 'a', 'b'])
    })

    it('ordena columnas numéricas y desempata por subida reciente y luego id', () => {
        expect(sortRecords(records, { key: 'huCount', direction: 'desc' }).map((r) => r.id)).toEqual(
            ['c', 'a', 'b'],
        )
        expect(sortRecords(records, { key: 'huCount', direction: 'asc' }).map((r) => r.id)).toEqual(
            ['a', 'c', 'b'],
        )
        const ties = [
            rec({ id: 'id-b', documentName: 'mismo.pdf', uploadedAt: '2026-01-01T00:00:00Z' }),
            rec({ id: 'id-a', documentName: 'mismo.pdf', uploadedAt: '2026-01-01T00:00:00Z' }),
        ]
        expect(
            sortRecords(ties, { key: 'documentName', direction: 'asc' }).map((r) => r.id),
        ).toEqual(['id-a', 'id-b'])
    })

    it('ordena por duración en ms, con las filas sin duración al final en ambos sentidos', () => {
        const start = '2026-01-01T10:00:00Z'
        const timed = [
            rec({ id: 'corta', startedAt: start, completedAt: '2026-01-01T10:00:09Z' }),
            rec({ id: 'activa', startedAt: start }),
            rec({ id: 'larga', startedAt: start, completedAt: '2026-01-01T10:02:05Z' }),
            rec({ id: 'invalida', startedAt: 'x', completedAt: '2026-01-01T10:09:00Z' }),
            // La subida no cuenta: la cola quedaría incluida en la cifra.
            rec({
                id: 'encolada',
                uploadedAt: '2025-12-31T00:00:00Z',
                startedAt: start,
                completedAt: '2026-01-01T10:00:30Z',
            }),
        ]
        expect(sortRecords(timed, { key: 'duration', direction: 'desc' }).map((r) => r.id)).toEqual(
            ['larga', 'encolada', 'corta', 'activa', 'invalida'],
        )
        expect(sortRecords(timed, { key: 'duration', direction: 'asc' }).map((r) => r.id)).toEqual(
            ['corta', 'encolada', 'larga', 'activa', 'invalida'],
        )
    })

    it('con la misma duración desempata por subida reciente y luego id', () => {
        const same = { startedAt: '2026-01-01T10:00:00Z', completedAt: '2026-01-01T10:00:05Z' }
        const ties = [
            rec({ id: 'b', ...same }),
            rec({ id: 'a', ...same }),
            rec({ id: 'reciente', uploadedAt: '2026-01-02T00:00:00Z', ...same }),
        ]
        expect(sortRecords(ties, { key: 'duration', direction: 'desc' }).map((r) => r.id)).toEqual(
            ['reciente', 'a', 'b'],
        )
    })

    it('con búsqueda activa la relevancia manda y el orden ordena dentro del nivel', () => {
        expect(
            sortRecords(records, { key: 'completedAt', direction: 'desc' }, 'alfa').map((r) => r.id),
        ).toEqual(['a', 'c', 'b'])
        expect(
            sortRecords(records, { key: 'completedAt', direction: 'desc' }, '10').map((r) => r.id),
        ).toEqual(['a', 'c', 'b'])
        expect(
            sortRecords(records, { key: 'documentName', direction: 'asc' }, 'zzz').map(
                (r) => r.id,
            ),
        ).toEqual(['a', 'c', 'b'])
        expect(MATCH_RANK.partial).toBe(1)
    })

    describe('generaciones en curso', () => {
        const mixed = [
            rec({ id: 'vieja', documentName: 'c.pdf', completedAt: '2026-01-01T00:00:00Z' }),
            rec({ id: 'ejecucion', documentName: 'd.pdf', status: 'in_progress', uploadedAt: '2026-01-05T00:00:00Z' }),
            rec({ id: 'fallida', documentName: 'a.pdf', status: 'failed' }),
            rec({ id: 'espera', documentName: 'b.pdf', status: 'pending', uploadedAt: '2026-01-06T00:00:00Z' }),
            rec({ id: 'nueva', documentName: 'e.pdf', completedAt: '2026-01-03T00:00:00Z' }),
        ]
        const ids = (...args: Parameters<typeof sortRecords>) => sortRecords(...args).map((r) => r.id)

        it('van primero en ambos sentidos y el resto conserva su orden, con los nulos al final', () => {
            expect(ids(mixed, { key: 'completedAt', direction: 'desc' })).toEqual(
                ['espera', 'ejecucion', 'nueva', 'vieja', 'fallida'],
            )
            expect(ids(mixed, { key: 'completedAt', direction: 'asc' })).toEqual(
                ['espera', 'ejecucion', 'vieja', 'nueva', 'fallida'],
            )
        })

        it('el orden elegido también ordena entre ellas', () => {
            expect(ids(mixed, { key: 'documentName', direction: 'asc' })).toEqual(
                ['espera', 'ejecucion', 'fallida', 'vieja', 'nueva'],
            )
            expect(ids(mixed, { key: 'documentName', direction: 'desc' })).toEqual(
                ['ejecucion', 'espera', 'nueva', 'vieja', 'fallida'],
            )
        })

        it('con búsqueda la relevancia ordena dentro de cada grupo', () => {
            const found = [
                rec({ id: 'exacta', documentName: 'alfa.pdf' }),
                rec({ id: 'activa-parcial', documentName: 'el alfa.pdf', status: 'in_progress' }),
                rec({ id: 'parcial', documentName: 'un alfa.pdf' }),
                rec({ id: 'activa-exacta', documentName: 'alfa.pdf', status: 'pending' }),
            ]
            expect(ids(found, { key: 'documentName', direction: 'desc' }, 'alfa')).toEqual(
                ['activa-exacta', 'activa-parcial', 'exacta', 'parcial'],
            )
        })

        it('quedan en la primera página aunque haya 5 o más terminadas', () => {
            const finished = Array.from({ length: 6 }, (_, i) =>
                rec({ id: `t${i}`, completedAt: `2026-01-0${i + 1}T00:00:00Z` }),
            )
            const sorted = sortRecords([...finished, mixed[1]], { key: 'completedAt', direction: 'desc' })
            expect(paginate(sorted, 0, 5).map((r) => r.id)).toEqual(['ejecucion', 't5', 't4', 't3', 't2'])
        })
    })
})
