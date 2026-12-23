import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useIdSelection } from './useIdSelection'

const a = { id: 'a' }
const b = { id: 'b' }
const c = { id: 'c' }

const setup = (initialItems = [a, b, c]) =>
    renderHook(({ items }) => useIdSelection(items), { initialProps: { items: initialItems } })

describe('useIdSelection', () => {
    it('arranca vacío', () => {
        const { result } = setup()
        expect(result.current.selectedIds).toEqual([])
        expect(result.current.selected).toEqual([])
        expect(result.current.isSelected('a')).toBe(false)
    })

    it('toggle marca con la misma referencia del registro y desmarca', () => {
        const { result } = setup()
        act(() => result.current.toggle('a'))
        expect(result.current.isSelected('a')).toBe(true)
        expect(result.current.selected).toHaveLength(1)
        expect(result.current.selected[0]).toBe(a)

        act(() => result.current.toggle('a'))
        expect(result.current.isSelected('a')).toBe(false)
        expect(result.current.selected).toEqual([])
    })

    it('selected sigue el orden de items y selectedIds el de selección', () => {
        const { result } = setup()
        act(() => result.current.toggle('c'))
        act(() => result.current.toggle('a'))
        expect(result.current.selectedIds).toEqual(['c', 'a'])
        expect(result.current.selected).toEqual([a, c])
    })

    it('un registro que sale de items deja selected, pero su id se conserva', () => {
        const { result, rerender } = setup()
        act(() => result.current.toggleMany(['a', 'b'], true))
        rerender({ items: [b, c] })
        expect(result.current.selected).toEqual([b])
        expect(result.current.selectedIds).toEqual(['a', 'b'])
    })

    it('toggleMany agrega sin duplicar y quita solo los indicados; clear vacía todo', () => {
        const { result } = setup()
        act(() => result.current.toggle('c'))
        act(() => result.current.toggle('a'))
        act(() => result.current.toggleMany(['a', 'b'], true))
        expect(result.current.selectedIds).toEqual(['c', 'a', 'b'])

        act(() => result.current.toggleMany(['a', 'b'], false))
        expect(result.current.selectedIds).toEqual(['c'])

        act(() => result.current.clear())
        expect(result.current.selectedIds).toEqual([])
        expect(result.current.selected).toEqual([])
    })

    it('conserva la identidad de selected y de las callbacks si el estado no cambia', () => {
        const items = [a, b]
        const { result, rerender } = setup(items)
        const before = result.current
        rerender({ items })
        expect(result.current.selected).toBe(before.selected)
        expect(result.current.isSelected).toBe(before.isSelected)
        expect(result.current.toggle).toBe(before.toggle)
        expect(result.current.toggleMany).toBe(before.toggleMany)
        expect(result.current.clear).toBe(before.clear)
    })
})
