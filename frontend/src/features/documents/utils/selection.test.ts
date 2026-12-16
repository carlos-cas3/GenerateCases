import { describe, expect, it } from 'vitest'
import type { DocumentRecord } from '../types'
import { getActionTargets, isMultiSelection } from './selection'

const doc = (id: string): DocumentRecord => ({
    id,
    filename: `${id}.pdf`,
    fileType: 'pdf',
    sizeBytes: 1,
    checksum: 'x',
    uploadedAt: '2026-01-01T00:00:00Z',
})

describe('selection de documentos', () => {
    it('getActionTargets devuelve la selección si la fila pertenece a ella o solo la fila', () => {
        const a = doc('a')
        const b = doc('b')
        expect(getActionTargets(a, [a, b])).toEqual([a, b])
        expect(getActionTargets(a, [b])).toEqual([a])
        expect(getActionTargets(a, [])).toEqual([a])
    })

    it('isMultiSelection exige al menos dos seleccionados', () => {
        expect(isMultiSelection([])).toBe(false)
        expect(isMultiSelection([doc('a')])).toBe(false)
        expect(isMultiSelection([doc('a'), doc('b')])).toBe(true)
    })
})
