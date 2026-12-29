import { describe, expect, it, vi } from 'vitest'
import { runPool } from './exportPool'

/** Tareas que se resuelven a mano, para observar cuáles están en vuelo. */
function manualTasks() {
    const pending = new Map<number, { resolve: (value: string) => void; reject: (error: unknown) => void }>()
    const started: number[] = []
    const signals: AbortSignal[] = []
    const task = (item: number, signal: AbortSignal) => {
        started.push(item)
        signals.push(signal)
        return new Promise<string>((resolve, reject) => pending.set(item, { resolve, reject }))
    }
    const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
    const finish = async (item: number) => {
        pending.get(item)?.resolve(`r${item}`)
        await flush()
    }
    const fail = async (item: number, error: unknown) => {
        pending.get(item)?.reject(error)
        await flush()
    }
    return { task, started, signals, finish, fail }
}

const range = (length: number) => Array.from({ length }, (_, index) => index)

describe('runPool', () => {
    it('no pasa de 4 a la vez y repone en cuanto termina una (ventana deslizante)', async () => {
        const { task, started, finish } = manualTasks()
        const onProgress = vi.fn()
        const run = runPool(range(6), task, { onProgress })
        expect(started).toEqual([0, 1, 2, 3])

        await finish(2)
        expect(started).toEqual([0, 1, 2, 3, 4])
        expect(onProgress).toHaveBeenLastCalledWith(1, 6)
        await finish(4)
        expect(started).toEqual([0, 1, 2, 3, 4, 5])

        for (const item of [5, 3, 1, 0]) await finish(item)
        await expect(run).resolves.toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5'])
        expect(onProgress).toHaveBeenLastCalledWith(6, 6)
    })

    it.each([
        [99, 10, 6],
        [0, 10, 1],
        [4, 2, 2],
    ])('con tamaño %i y %i elementos lanza %i', (size, count, expected) => {
        const { task, started } = manualTasks()
        void runPool(range(count), task, { size })
        expect(started).toHaveLength(expected)
    })

    it('sin elementos devuelve una lista vacía', async () => {
        await expect(runPool([], vi.fn())).resolves.toEqual([])
    })

    it('ante el primer fallo aborta las que están en vuelo y no lanza más', async () => {
        const { task, started, signals, finish, fail } = manualTasks()
        const run = runPool(range(8), task)
        const outcome = expect(run).rejects.toThrow('404')
        await fail(1, new Error('404'))
        await outcome
        expect(signals.every((signal) => signal.aborted)).toBe(true)

        await finish(0)
        expect(started).toEqual([0, 1, 2, 3])
    })

    it('al abortar desde fuera aborta las tareas; con la señal ya abortada no lanza ninguna', async () => {
        const { task, started, signals, finish } = manualTasks()
        const controller = new AbortController()
        const outcome = expect(runPool(range(8), task, { signal: controller.signal })).rejects.toMatchObject({
            name: 'AbortError',
        })
        controller.abort()
        expect(signals.every((signal) => signal.aborted)).toBe(true)
        await finish(0)
        await outcome
        expect(started).toHaveLength(4)

        const late = vi.fn()
        await expect(runPool([1], late, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
        expect(late).not.toHaveBeenCalled()
    })
})
