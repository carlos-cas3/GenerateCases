import { describe, expect, it } from 'vitest'
import type { Generation } from '@/features/generation'
import { toExecutionRecord } from './executionDetail'

const generation: Generation = {
    id: 'g1',
    documentId: 'd1',
    documentName: 'historias.pdf',
    createdAt: '2026-01-01T09:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
    startedAt: '2026-01-01T10:00:00Z',
    completedAt: '2026-01-01T10:00:05Z',
}

describe('toExecutionRecord', () => {
    it('conserva el inicio y el término sin confundirlos con la subida', () => {
        expect(toExecutionRecord(generation)).toMatchObject({
            id: 'g1',
            documentName: 'historias.pdf',
            uploadedAt: '2026-01-01T09:00:00Z',
            startedAt: '2026-01-01T10:00:00Z',
            completedAt: '2026-01-01T10:00:05Z',
            clustering: true,
        })
    })

    it('sin marcas de tiempo devuelve null', () => {
        const record = toExecutionRecord({ ...generation, startedAt: undefined, completedAt: undefined })
        expect(record.startedAt).toBeNull()
        expect(record.completedAt).toBeNull()
    })

    it('mapea la cancelación pedida y deja null si la generación no la trae', () => {
        const cancelledAt = '2026-01-01T10:00:03Z'
        expect(toExecutionRecord({ ...generation, cancelledAt }).cancelledAt).toBe(cancelledAt)
        expect(toExecutionRecord(generation).cancelledAt).toBeNull()
    })
})
