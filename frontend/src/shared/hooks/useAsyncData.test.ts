import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import { useAsyncData } from './useAsyncData'

const deferred = <T,>() => {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

const baseOptions = {
    errorMessage: 'Falló la carga',
    initialData: 'inicial',
}

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

describe('useAsyncData: carga, error y recarga', () => {
    it('pasa de carga a datos y entrega el AbortSignal al loader', async () => {
        let receivedSignal: AbortSignal | undefined
        const load = vi.fn(async (signal: AbortSignal) => {
            receivedSignal = signal
            return 'datos'
        })
        const { result } = renderHook(() => useAsyncData(load, [], baseOptions))
        expect(result.current.isLoading).toBe(true)
        expect(result.current.isFetching).toBe(true)
        expect(result.current.data).toBe('inicial')
        await waitFor(() => expect(result.current.isFetching).toBe(false))
        expect(result.current.data).toBe('datos')
        expect(result.current.isLoading).toBe(false)
        expect(result.current.error).toBeUndefined()
        expect(receivedSignal).toBeInstanceOf(AbortSignal)
    })

    it('con enabled false no consulta nada', () => {
        const load = vi.fn(async () => 'nunca')
        const { result } = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, enabled: false }),
        )
        expect(load).not.toHaveBeenCalled()
        expect(result.current.isLoading).toBe(false)
        expect(result.current.isFetching).toBe(false)
        expect(result.current.data).toBe('inicial')
    })

    it('expone el mensaje y la causa ante un error', async () => {
        const cause = new ApiError(404, 'NOT_FOUND', 'no existe')
        const load = vi.fn(async () => {
            throw cause
        })
        const { result } = renderHook(() => useAsyncData(load, [], baseOptions))
        await waitFor(() => expect(result.current.error).toBe('Falló la carga'))
        expect(result.current.errorCause).toBe(cause)
        expect(result.current.isLoading).toBe(false)
        expect(result.current.data).toBe('inicial')
    })

    it('ignora rechazos AbortError mientras sigue montado', async () => {
        const load = vi.fn(async () => {
            throw new DOMException('abortada', 'AbortError')
        })
        const { result } = renderHook(() => useAsyncData(load, [], baseOptions))
        await act(async () => {
            await Promise.resolve()
        })
        expect(result.current.error).toBeUndefined()
        expect(load).toHaveBeenCalledTimes(1)
    })

    it('aborta la petición al desmontar', async () => {
        const d = deferred<string>()
        let signal: AbortSignal | undefined
        const load = (s: AbortSignal) => {
            signal = s
            return d.promise
        }
        const { unmount } = renderHook(() => useAsyncData(load, [], baseOptions))
        expect(signal?.aborted).toBe(false)
        unmount()
        expect(signal?.aborted).toBe(true)
        d.resolve('tarde')
        await d.promise
    })

    it('reload vuelve a pedir los datos y limpia el error previo', async () => {
        const load = vi
            .fn<() => Promise<string>>()
            .mockRejectedValueOnce(new ApiError(500, 'E', 'x'))
            .mockResolvedValueOnce('recuperado')
        const { result } = renderHook(() => useAsyncData(load, [], baseOptions))
        await waitFor(() => expect(result.current.error).toBe('Falló la carga'))
        act(() => {
            result.current.reload()
        })
        await waitFor(() => expect(result.current.data).toBe('recuperado'))
        expect(result.current.error).toBeUndefined()
        expect(load).toHaveBeenCalledTimes(2)
    })
})

describe('useAsyncData: deps, keepPreviousData y caché', () => {
    it('sin keepPreviousData vuelve a datos iniciales al cambiar deps; con la opción conserva los previos', async () => {
        const second = deferred<string>()
        let call = 0
        const load = () => {
            call += 1
            return call === 1 ? Promise.resolve('v1') : second.promise
        }
        const { result, rerender } = renderHook(
            ({ dep, keep }) =>
                useAsyncData(load, [dep], { ...baseOptions, keepPreviousData: keep }),
            { initialProps: { dep: 1, keep: false } },
        )
        await waitFor(() => expect(result.current.data).toBe('v1'))
        rerender({ dep: 2, keep: false })
        expect(result.current.data).toBe('inicial')
        expect(result.current.isLoading).toBe(true)
        second.resolve('v2')
        await waitFor(() => expect(result.current.data).toBe('v2'))

        const third = deferred<string>()
        const load2 = vi
            .fn<() => Promise<string>>()
            .mockResolvedValueOnce('a')
            .mockReturnValueOnce(third.promise)
        const kept = renderHook(
            ({ dep }) => useAsyncData(load2, [dep], { ...baseOptions, keepPreviousData: true }),
            { initialProps: { dep: 1 } },
        )
        await waitFor(() => expect(kept.result.current.data).toBe('a'))
        kept.rerender({ dep: 2 })
        expect(kept.result.current.isFetching).toBe(true)
        expect(kept.result.current.data).toBe('a')
        expect(kept.result.current.isLoading).toBe(false)
        third.resolve('b')
        await waitFor(() => expect(kept.result.current.data).toBe('b'))
    })

    it('cacheKey muestra lo último visto al remontar y revalida en segundo plano', async () => {
        const fresh = deferred<string>()
        const load = vi
            .fn<() => Promise<string>>()
            .mockResolvedValueOnce('cacheado')
            .mockReturnValueOnce(fresh.promise)
        const first = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, cacheKey: 'clave-cache' }),
        )
        await waitFor(() => expect(first.result.current.data).toBe('cacheado'))
        first.unmount()

        const second = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, cacheKey: 'clave-cache' }),
        )
        expect(second.result.current.data).toBe('cacheado')
        expect(second.result.current.isFetching).toBe(true)
        expect(second.result.current.isLoading).toBe(false)
        fresh.resolve('fresco')
        await waitFor(() => expect(second.result.current.data).toBe('fresco'))
    })

    it('mutate actualiza datos y caché, y no hace nada si no hay datos', async () => {
        const load = vi.fn(async () => 'base')
        const first = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, cacheKey: 'mutate-cache' }),
        )
        await waitFor(() => expect(first.result.current.data).toBe('base'))
        act(() => {
            first.result.current.mutate((value) => `${value}!`)
        })
        expect(first.result.current.data).toBe('base!')
        first.unmount()

        const remounted = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, cacheKey: 'mutate-cache' }),
        )
        expect(remounted.result.current.data).toBe('base!')

        const empty = deferred<string>()
        const sinDatos = renderHook(() =>
            useAsyncData(() => empty.promise, [], baseOptions),
        )
        act(() => {
            sinDatos.result.current.mutate(() => 'cambiado')
        })
        expect(sinDatos.result.current.data).toBe('inicial')
    })
})

describe('useAsyncData: polling', () => {
    it('repite la carga según el intervalo y se detiene al desmontar', async () => {
        vi.useFakeTimers()
        const load = vi.fn(async () => 'ok')
        const { result, unmount } = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, refreshInterval: 1000 }),
        )
        await act(async () => {
            await Promise.resolve()
        })
        expect(load).toHaveBeenCalledTimes(1)
        expect(result.current.data).toBe('ok')
        await act(async () => {
            await vi.advanceTimersByTimeAsync(1000)
        })
        expect(load).toHaveBeenCalledTimes(2)
        await act(async () => {
            await vi.advanceTimersByTimeAsync(1000)
        })
        expect(load).toHaveBeenCalledTimes(3)
        unmount()
        await act(async () => {
            await vi.advanceTimersByTimeAsync(5000)
        })
        expect(load).toHaveBeenCalledTimes(3)
    })

    it('un intervalo función puede detener el polling según los datos', async () => {
        vi.useFakeTimers()
        const load = vi.fn(async () => 'stop')
        renderHook(() =>
            useAsyncData(load, [], {
                ...baseOptions,
                refreshInterval: (data) => (data === 'stop' ? undefined : 1000),
            }),
        )
        await act(async () => {
            await Promise.resolve()
        })
        expect(load).toHaveBeenCalledTimes(1)
        await act(async () => {
            await vi.advanceTimersByTimeAsync(5000)
        })
        expect(load).toHaveBeenCalledTimes(1)
    })

    it('reintenta errores transitorios con espera creciente y se recupera', async () => {
        vi.useFakeTimers()
        const load = vi
            .fn<() => Promise<string>>()
            .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'red'))
            .mockResolvedValueOnce('recuperado')
        const { result } = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, refreshInterval: 1000 }),
        )
        await act(async () => {
            await Promise.resolve()
        })
        expect(result.current.isReconnecting).toBe(true)
        expect(result.current.error).toBeUndefined()
        expect(load).toHaveBeenCalledTimes(1)
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000)
        })
        expect(load).toHaveBeenCalledTimes(2)
        expect(result.current.data).toBe('recuperado')
        expect(result.current.isReconnecting).toBe(false)
    })

    it('tras agotar los reintentos expone el error y conserva los datos previos', async () => {
        vi.useFakeTimers()
        const transient = new ApiError(503, 'DOWN', 'caído')
        const load = vi
            .fn<() => Promise<string>>()
            .mockResolvedValueOnce('previo')
            .mockRejectedValueOnce(transient)
            .mockRejectedValueOnce(transient)
            .mockRejectedValueOnce(transient)
            .mockRejectedValueOnce(transient)
        const { result } = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, refreshInterval: 1000 }),
        )
        await act(async () => {
            await Promise.resolve()
        })
        expect(result.current.data).toBe('previo')
        await act(async () => {
            await vi.advanceTimersByTimeAsync(1000)
        })
        expect(result.current.isReconnecting).toBe(true)
        expect(result.current.data).toBe('previo')
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000)
        })
        await act(async () => {
            await vi.advanceTimersByTimeAsync(4000)
        })
        expect(result.current.error).toBeUndefined()
        await act(async () => {
            await vi.advanceTimersByTimeAsync(8000)
        })
        expect(result.current.error).toBe('Falló la carga')
        expect(result.current.errorCause).toBe(transient)
        expect(result.current.data).toBe('previo')
        expect(load).toHaveBeenCalledTimes(5)
    })

    it('un error no transitorio detiene el polling de inmediato', async () => {
        vi.useFakeTimers()
        const notFound = new ApiError(404, 'NOT_FOUND', 'no')
        const load = vi.fn<() => Promise<string>>().mockRejectedValue(notFound)
        const { result } = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, refreshInterval: 1000 }),
        )
        await act(async () => {
            await Promise.resolve()
        })
        expect(result.current.error).toBe('Falló la carga')
        expect(result.current.errorCause).toBe(notFound)
        expect(result.current.isReconnecting).toBe(false)
        await act(async () => {
            await vi.advanceTimersByTimeAsync(10000)
        })
        expect(load).toHaveBeenCalledTimes(1)
    })

    it('un error desconocido durante el polling también detiene la consulta', async () => {
        vi.useFakeTimers()
        const load = vi.fn(async () => {
            throw new Error('inesperado')
        })
        const { result } = renderHook(() =>
            useAsyncData(load, [], { ...baseOptions, refreshInterval: 1000 }),
        )
        await act(async () => {
            await Promise.resolve()
        })
        expect(result.current.error).toBe('Falló la carga')
        await act(async () => {
            await vi.advanceTimersByTimeAsync(5000)
        })
        expect(load).toHaveBeenCalledTimes(1)
    })

    it('al volver a la pestaña visible recarga si el polling está activo', async () => {
        vi.useFakeTimers()
        const load = vi.fn(async () => 'ok')
        const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
        renderHook(() => useAsyncData(load, [], { ...baseOptions, refreshInterval: 1000 }))
        await act(async () => {
            await Promise.resolve()
        })
        expect(load).toHaveBeenCalledTimes(1)
        act(() => {
            document.dispatchEvent(new Event('visibilitychange'))
        })
        expect(load).toHaveBeenCalledTimes(1)
        visibility.mockReturnValue('visible')
        act(() => {
            document.dispatchEvent(new Event('visibilitychange'))
        })
        expect(load.mock.calls.length).toBeGreaterThanOrEqual(2)
    })

    it('sin polling no registra el manejador de visibilidad', async () => {
        const addSpy = vi.spyOn(document, 'addEventListener')
        const { result } = renderHook(() => useAsyncData(async () => 'x', [], baseOptions))
        await waitFor(() => expect(result.current.data).toBe('x'))
        expect(addSpy.mock.calls.some(([type]) => type === 'visibilitychange')).toBe(false)
    })
})
