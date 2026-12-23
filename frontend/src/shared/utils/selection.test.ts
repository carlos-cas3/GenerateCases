import { describe, expect, it } from 'vitest'
import { getActionTargets, isMultiSelection, toggleId, toggleMany } from './selection'

const a = { id: 'a' }
const b = { id: 'b' }

describe('toggleId', () => {
    it('agrega al final o quita', () => {
        expect(toggleId([], 'a')).toEqual(['a'])
        expect(toggleId(['a', 'b'], 'a')).toEqual(['b'])
        expect(toggleId(['a'], 'b')).toEqual(['a', 'b'])
    })

    it('no muta el array original', () => {
        const ids = ['a']
        toggleId(ids, 'b')
        toggleId(ids, 'a')
        expect(ids).toEqual(['a'])
    })
})

describe('toggleMany', () => {
    it('marca solo los ausentes, al final y sin duplicar', () => {
        expect(toggleMany(['x'], ['a', 'b'], true)).toEqual(['x', 'a', 'b'])
        expect(toggleMany(['a'], ['a', 'b'], true)).toEqual(['a', 'b'])
        expect(toggleMany([], ['a', 'a'], true)).toEqual(['a'])
    })

    it('desmarca solo los indicados, con todas sus apariciones', () => {
        expect(toggleMany(['x', 'a', 'b'], ['a', 'b'], false)).toEqual(['x'])
        expect(toggleMany(['a', 'x', 'a'], ['a'], false)).toEqual(['x'])
        expect(toggleMany(['x'], ['a'], false)).toEqual(['x'])
    })

    it('admite arrays vacíos', () => {
        expect(toggleMany([], [], true)).toEqual([])
        expect(toggleMany(['a'], [], true)).toEqual(['a'])
        expect(toggleMany(['a'], [], false)).toEqual(['a'])
        expect(toggleMany([], ['a'], false)).toEqual([])
    })

    it('no muta las entradas', () => {
        const ids = ['a']
        const targets = ['a', 'b']
        toggleMany(ids, targets, true)
        toggleMany(ids, targets, false)
        expect(ids).toEqual(['a'])
        expect(targets).toEqual(['a', 'b'])
    })
})

describe('getActionTargets', () => {
    it('devuelve la misma selección si la fila pertenece a ella', () => {
        const selected = [a, b]
        expect(getActionTargets(a, selected)).toBe(selected)
        // Se compara por id: la fila puede ser otra instancia tras recargar la lista.
        expect(getActionTargets({ id: 'a' }, selected)).toBe(selected)
    })

    it('devuelve solo la fila si no está seleccionada', () => {
        expect(getActionTargets(a, [b])).toEqual([a])
        expect(getActionTargets(a, [])).toEqual([a])
    })
})

describe('isMultiSelection', () => {
    it('exige al menos dos seleccionados', () => {
        expect(isMultiSelection([])).toBe(false)
        expect(isMultiSelection([a])).toBe(false)
        expect(isMultiSelection([a, b])).toBe(true)
    })
})
