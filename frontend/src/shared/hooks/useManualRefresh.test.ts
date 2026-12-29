import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MIN_REFRESH_MS, useManualRefresh } from './useManualRefresh'

const setup = () => {
    const reload = vi.fn()
    const hook = renderHook(({ isFetching }) => useManualRefresh(isFetching, reload), {
        initialProps: { isFetching: false },
    })
    return {
        ...hook,
        reload,
        refresh: () => act(() => hook.result.current.refresh()),
        advance: (ms: number) => act(() => vi.advanceTimersByTime(ms)),
        isRefreshing: () => hook.result.current.isRefreshing,
    }
}

describe('useManualRefresh', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('arranca en reposo y refresh recarga una vez y enciende isRefreshing', () => {
        const { refresh, reload, isRefreshing } = setup()
        expect(MIN_REFRESH_MS).toBe(400)
        expect(isRefreshing()).toBe(false)
        expect(reload).not.toHaveBeenCalled()

        refresh()
        expect(reload).toHaveBeenCalledTimes(1)
        expect(isRefreshing()).toBe(true)
    })

    it('si la petición termina antes del mínimo, se mantiene hasta los 400 ms', () => {
        const { refresh, rerender, advance, isRefreshing } = setup()
        refresh()
        rerender({ isFetching: true })
        advance(100)
        rerender({ isFetching: false })
        expect(isRefreshing()).toBe(true)

        advance(299)
        expect(isRefreshing()).toBe(true)
        advance(1)
        expect(isRefreshing()).toBe(false)
    })

    it('si la petición dura más que el mínimo, se apaga al terminar', () => {
        const { refresh, rerender, advance, isRefreshing } = setup()
        refresh()
        rerender({ isFetching: true })
        advance(MIN_REFRESH_MS * 3)
        expect(isRefreshing()).toBe(true)

        rerender({ isFetching: false })
        expect(isRefreshing()).toBe(false)
    })

    it('una recarga no manual no lo enciende, tampoco después de una manual', () => {
        const { refresh, rerender, advance, isRefreshing } = setup()
        rerender({ isFetching: true })
        expect(isRefreshing()).toBe(false)
        rerender({ isFetching: false })

        refresh()
        advance(MIN_REFRESH_MS)
        expect(isRefreshing()).toBe(false)
        rerender({ isFetching: true })
        expect(isRefreshing()).toBe(false)
    })

    it('un segundo refresh reinicia el mínimo', () => {
        const { refresh, reload, advance, isRefreshing } = setup()
        refresh()
        advance(300)
        refresh()
        expect(reload).toHaveBeenCalledTimes(2)

        advance(399)
        expect(isRefreshing()).toBe(true)
        advance(1)
        expect(isRefreshing()).toBe(false)
    })

    it('al desmontar limpia el temporizador', () => {
        const { refresh, unmount } = setup()
        refresh()
        expect(vi.getTimerCount()).toBe(1)
        unmount()
        expect(vi.getTimerCount()).toBe(0)
    })
})
