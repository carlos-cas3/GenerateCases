import { act, renderHook } from '@testing-library/react'
import { unzipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExecutionRecord, ResultArtifact, ResultsBundle } from '../types'

const mocks = vi.hoisted(() => ({ getResultsBundle: vi.fn(), saveBlob: vi.fn() }))

vi.mock('../services/historyService', () => ({
    historyService: { getResultsBundle: mocks.getResultsBundle },
}))
vi.mock('@/shared/utils/saveBlob', () => ({ saveBlob: mocks.saveBlob }))

import { useDownloadExecutions, type DownloadResult } from './useDownloadExecutions'

const ALL: ResultArtifact[] = ['userStories', 'requirements', 'testCases', 'clusters']

const record = (id: string): ExecutionRecord => ({
    id,
    documentName: `${id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    cancelledAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
})

const bundle = (id: string): ResultsBundle => ({
    generation_id: id,
    user_stories: [],
    requirements: [],
    test_cases: [],
    clusters: { items: [], unassigned_requirement_ids: [] },
})

const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

describe('useDownloadExecutions', () => {
    beforeEach(() => {
        mocks.getResultsBundle.mockReset()
        mocks.saveBlob.mockReset()
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('hace 1 petición por generación, conserva el orden y espera antes de otra descarga', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const resolvers: Record<string, () => void> = {}
        mocks.getResultsBundle.mockImplementation(
            (id: string) => new Promise((resolve) => (resolvers[id] = () => resolve(bundle(id)))),
        )
        const { result } = renderHook(() => useDownloadExecutions())
        let first!: Promise<DownloadResult>
        act(() => {
            first = result.current.download([record('a'), record('b')], ALL)
        })
        expect(result.current.progress).toEqual({ done: 0, total: 2 })
        await act(async () => resolvers.b()) // la segunda responde antes
        expect(result.current.progress).toEqual({ done: 1, total: 2 })
        await act(async () => {
            resolvers.a()
            await first
        })

        const outcome = await first
        expect(outcome).toMatchObject({ ok: true, fileName: expect.stringMatching(/^resultados_2_\d{8}-\d{4}\.zip$/) })
        expect(mocks.getResultsBundle.mock.calls.map(([id]) => id)).toEqual(['a', 'b'])
        const [blob] = mocks.saveBlob.mock.calls[0]
        const paths = Object.keys(unzipSync(new Uint8Array(await blob.arrayBuffer())))
        expect(paths).toHaveLength(10)
        expect(paths[0]).toBe('a_a/manifiesto.json')
        expect(paths[5]).toBe('b_b/manifiesto.json')

        expect(result.current).toMatchObject({ progress: null, isDownloading: false, isBusy: true })
        expect(await result.current.download([record('a')], ALL)).toEqual({ ok: false, reason: 'busy' })
        await act(async () => vi.advanceTimersByTimeAsync(3000))
        expect(result.current.isBusy).toBe(false)
    })

    it('sin destinos, sin artefactos o con otra en curso responde busy', async () => {
        mocks.getResultsBundle.mockReturnValue(new Promise(() => {}))
        const { result } = renderHook(() => useDownloadExecutions())
        const busy = { ok: false, reason: 'busy' }
        expect(await result.current.download([], ALL)).toEqual(busy)
        expect(await result.current.download([record('a')], [])).toEqual(busy)
        act(() => void result.current.download([record('a')], ALL))
        expect(await result.current.download([record('a')], ALL)).toEqual(busy)
        expect(mocks.getResultsBundle).toHaveBeenCalledTimes(1)
    })

    it('si falla una no guarda nada, aborta las demás y se puede reintentar enseguida', async () => {
        const error = new Error('404')
        const signals: AbortSignal[] = []
        mocks.getResultsBundle.mockImplementation((id: string, signal: AbortSignal) => {
            signals.push(signal)
            return id === 'b' ? Promise.reject(error) : new Promise(() => {})
        })
        const { result } = renderHook(() => useDownloadExecutions())
        let failed: DownloadResult | undefined
        await act(async () => {
            failed = await result.current.download(['a', 'b', 'c', 'd', 'e', 'f'].map(record), ALL)
        })
        expect(failed).toEqual({ ok: false, reason: 'error', error })
        expect(signals).toHaveLength(4)
        expect(signals.every((signal) => signal.aborted)).toBe(true)
        expect(mocks.saveBlob).not.toHaveBeenCalled()
        expect(result.current.isBusy).toBe(false)

        mocks.getResultsBundle.mockImplementation(async (id: string) => bundle(id))
        await act(async () => {
            expect(await result.current.download([record('a')], ALL)).toEqual({ ok: true, fileName: 'resultados_a_a.zip' })
        })
    })

    it('al salir de la vista aborta lo pendiente y no guarda el archivo', async () => {
        let signal: AbortSignal | undefined
        let resolve!: (value: ResultsBundle) => void
        mocks.getResultsBundle.mockImplementation((_id: string, taskSignal: AbortSignal) => {
            signal = taskSignal
            return new Promise((res) => (resolve = res))
        })
        const { result, unmount } = renderHook(() => useDownloadExecutions())
        let outcome!: Promise<DownloadResult>
        act(() => {
            outcome = result.current.download([record('a')], ALL)
        })
        unmount()
        expect(signal?.aborted).toBe(true)
        resolve(bundle('a'))
        await flush()
        expect(await outcome).toMatchObject({ ok: false, reason: 'error' })
        expect(mocks.saveBlob).not.toHaveBeenCalled()
    })
})
