import { describe, expect, it } from 'vitest'
import type { Generation } from '@/features/generation/types'
import type { ExecutionRecord } from '../types'
import { toExecutionRecord } from './executionDetail'
import { splitFileName, truncateText } from './fileName'
import { getActionTargets, isMultiSelection, toggleId } from './selection'

const record = (id: string): ExecutionRecord => ({
    id,
    documentName: `${id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
})

const generation = (partial: Partial<Generation> = {}): Generation => ({
    id: 'g1',
    documentId: 'd1',
    documentName: 'informe.pdf',
    createdAt: '2026-01-01T00:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
    ...partial,
})

describe('fileName', () => {
    it('splitFileName separa en el último punto con extensión válida', () => {
        expect(splitFileName('informe.final.pdf')).toEqual({
            base: 'informe.final',
            extension: '.pdf',
        })
        expect(splitFileName('sinpunto')).toEqual({ base: 'sinpunto', extension: '' })
        expect(splitFileName('.oculto')).toEqual({ base: '.oculto', extension: '' })
        expect(splitFileName('nombre.')).toEqual({ base: 'nombre.', extension: '' })
    })

    it('truncateText corta y agrega elipsis solo si supera el máximo', () => {
        expect(truncateText('corto', 10)).toBe('corto')
        expect(truncateText('hola mundo', 5)).toBe('hola…')
    })
})

describe('selection del historial', () => {
    it('toggleId agrega o quita sin mutar', () => {
        expect(toggleId([], 'a')).toEqual(['a'])
        expect(toggleId(['a', 'b'], 'a')).toEqual(['b'])
        expect(toggleId(['a'], 'b')).toEqual(['a', 'b'])
    })

    it('isMultiSelection y getActionTargets', () => {
        const a = record('a')
        const b = record('b')
        expect(isMultiSelection([a])).toBe(false)
        expect(isMultiSelection([a, b])).toBe(true)
        expect(getActionTargets(a, [a, b])).toEqual([a, b])
        expect(getActionTargets(a, [b])).toEqual([a])
    })
})

describe('toExecutionRecord', () => {
    it('proyecta la generación con conteos y sin completar cuando falta', () => {
        const full = generation({
            documentName: 'historias.pdf',
            completedAt: '2026-01-01T01:00:00Z',
            status: 'completed',
            semanticGrouping: false,
            summary: {
                userStoriesCount: 3,
                requirementsCount: 4,
                clustersCount: 1,
                testCasesCount: 5,
                testCasesFailedUnits: 0,
            },
        })
        expect(toExecutionRecord(full)).toEqual({
            id: 'g1',
            documentName: 'historias.pdf',
            uploadedAt: '2026-01-01T00:00:00Z',
            completedAt: '2026-01-01T01:00:00Z',
            status: 'completed',
            huCount: 3,
            rfCount: 4,
            cpCount: 5,
            clustering: false,
        })
        expect(toExecutionRecord(generation({ status: 'pending' }))).toMatchObject({
            completedAt: null,
            huCount: null,
            rfCount: null,
            cpCount: null,
        })
    })
})
