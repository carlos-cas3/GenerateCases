import { describe, expect, it } from 'vitest'
import type { Generation, GenerationSummary, StageStatus } from '../types'
import {
    isDuplicateCandidate,
    isReuseCandidate,
    requirementsCount,
    selectDuplicateCandidate,
    selectReuseCandidate,
} from './reuseCandidate'

const summary = (count: number): GenerationSummary => ({
    userStoriesCount: 1,
    requirementsCount: count,
    clustersCount: 0,
    testCasesCount: 0,
    testCasesFailedUnits: 0,
})

const make = (
    id: string,
    { p2 = 'completed', runtimeInfo, ...overrides }: Partial<Generation> & {
        p2?: StageStatus
        runtimeInfo?: Record<string, unknown>
    } = {},
): Generation => ({
    id,
    documentId: 'doc-1',
    documentName: 'informe.pdf',
    createdAt: '2026-01-01T00:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [{ id: 'p2', title: 'P2', status: p2, runtimeInfo }],
    summary: summary(3),
    ...overrides,
})

describe('requirementsCount', () => {
    it('prioriza el resumen y recurre a lo que informó P2', () => {
        expect(requirementsCount(make('a', { runtimeInfo: { requirements_count: 9 } }))).toBe(3)
        const count = (value: unknown) =>
            requirementsCount(make('a', { summary: undefined, runtimeInfo: { requirements_count: value } }))
        expect(count(2)).toBe(2)
        expect(count('2')).toBe(0)
        expect(count(Number.NaN)).toBe(0)
        expect(requirementsCount(make('a', { summary: undefined, stages: [] }))).toBe(0)
    })
})

describe('selección de la candidata', () => {
    it('acepta la configuración opuesta con P2 completada y RF', () => {
        const opposite = make('a')
        expect(isReuseCandidate(opposite, false)).toBe(true)
        expect(selectReuseCandidate([opposite], false)).toBe(opposite)
        const active = make('b', {
            status: 'in_progress',
            summary: undefined,
            runtimeInfo: { requirements_count: 2 },
            semanticGrouping: false,
        })
        expect(selectReuseCandidate([active], true)).toBe(active)
    })

    it.each<[string, Generation]>([
        ['misma configuración', make('a', { semanticGrouping: false })],
        ['P2 pendiente', make('a', { p2: 'pending' })],
        ['P2 en ejecución', make('a', { p2: 'in_progress' })],
        ['P2 fallida', make('a', { p2: 'failed' })],
        ['P2 cancelada', make('a', { p2: 'cancelled' })],
        ['P2 omitida', make('a', { p2: 'skipped' })],
        ['sin P2', make('a', { stages: [] })],
        ['0 RF', make('a', { summary: summary(0) })],
    ])('descarta: %s', (_name, generation) => {
        expect(isReuseCandidate(generation, false)).toBe(false)
        expect(selectReuseCandidate([generation], false)).toBeNull()
    })

    it('elige la más reciente, respeta el orden en los empates y no muta la lista', () => {
        const old = make('viejo')
        const recent = make('nuevo', { createdAt: '2026-02-01T00:00:00Z' })
        const tie = make('empate', { createdAt: new Date('2026-02-01T00:00:00Z') })
        const list = [old, recent, tie]
        expect(selectReuseCandidate(list, false)).toBe(recent)
        expect(list).toEqual([old, recent, tie])
        expect(selectReuseCandidate([], false)).toBeNull()
    })
})

describe('selección de la candidata con la misma configuración', () => {
    it('acepta la misma configuración con P2 completada y RF', () => {
        const same = make('a', { semanticGrouping: true })
        expect(isDuplicateCandidate(same, true)).toBe(true)
        expect(selectDuplicateCandidate([same], true)).toBe(same)
        expect(isReuseCandidate(same, true)).toBe(false)
        expect(selectReuseCandidate([same], true)).toBeNull()
    })

    it.each<[string, Generation]>([
        ['configuración opuesta', make('a', { semanticGrouping: false })],
        ['P2 pendiente', make('a', { p2: 'pending' })],
        ['P2 fallida', make('a', { p2: 'failed' })],
        ['sin P2', make('a', { stages: [] })],
        ['0 RF', make('a', { summary: summary(0) })],
    ])('descarta: %s', (_name, generation) => {
        expect(isDuplicateCandidate(generation, true)).toBe(false)
        expect(selectDuplicateCandidate([generation], true)).toBeNull()
    })

    it('elige la más reciente, respeta los empates y no muta la lista', () => {
        const old = make('viejo', { semanticGrouping: true })
        const recent = make('nuevo', { semanticGrouping: true, createdAt: '2026-02-01T00:00:00Z' })
        const tie = make('empate', { semanticGrouping: true, createdAt: new Date('2026-02-01T00:00:00Z') })
        const other = make('opuesta', { semanticGrouping: false, createdAt: '2026-03-01T00:00:00Z' })
        const list = [old, other, recent, tie]
        expect(selectDuplicateCandidate(list, true)).toBe(recent)
        expect(list).toEqual([old, other, recent, tie])
        expect(selectDuplicateCandidate([], true)).toBeNull()
    })
})
