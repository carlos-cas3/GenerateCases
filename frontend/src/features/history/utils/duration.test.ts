import { describe, expect, it } from 'vitest'
import { formatDuration } from '@/features/generation'
import { durationMs } from './duration'

const START = '2026-01-01T10:00:00.000Z'

describe('durationMs', () => {
    it.each([
        ['2026-01-01T10:00:00.850Z', 850, '850 ms'],
        ['2026-01-01T10:00:12.000Z', 12_000, '12 s'],
        ['2026-01-01T10:02:05.000Z', 125_000, '2 min 5 s'],
        [START, 0, '0 ms'],
    ])('mide hasta %s y coincide con formatDuration', (end, ms, text) => {
        expect(durationMs(START, end)).toBe(ms)
        expect(formatDuration(START, end)).toBe(text)
    })

    it.each([
        ['sin inicio', null, START],
        ['sin fin', START, null],
        ['sin marcas', null, null],
        ['inicio inválido', 'x', START],
        ['fin inválido', START, 'x'],
        ['fin anterior al inicio', START, '2026-01-01T09:59:59.000Z'],
    ])('%s: null, igual que formatDuration', (_, start, end) => {
        expect(durationMs(start, end)).toBeNull()
        expect(formatDuration(start, end)).toBeUndefined()
    })
})
