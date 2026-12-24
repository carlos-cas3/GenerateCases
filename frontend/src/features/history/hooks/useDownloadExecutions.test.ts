import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExecutionRecord } from '../types'

const mocks = vi.hoisted(() => ({
    downloadExecutions: vi.fn(),
    saveBlob: vi.fn(),
}))

vi.mock('../services/historyService', () => ({
    historyService: { downloadExecutions: mocks.downloadExecutions },
}))
vi.mock('@/shared/utils/saveBlob', () => ({ saveBlob: mocks.saveBlob }))

import { useDownloadExecutions, type DownloadResult } from './useDownloadExecutions'

const deferred = <T,>() => {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

const record = (id: string): ExecutionRecord => ({
    id,
    documentName: `${id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
})

const downloaded = { blob: new Blob(['zip']), fileName: 'ejecuciones.zip' }

describe('useDownloadExecutions', () => {
    beforeEach(() => {
        mocks.downloadExecutions.mockReset()
        mocks.saveBlob.mockReset()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('descarga, guarda el archivo y aplica la espera antes de permitir otra descarga', async () => {
        vi.useFakeTimers()
        mocks.downloadExecutions.mockResolvedValue(downloaded)
        const { result } = renderHook(() => useDownloadExecutions())

        let first: DownloadResult | undefined
        await act(async () => {
            first = await result.current.download([record('a')])
        })
        expect(first).toEqual({ ok: true, fileName: 'ejecuciones.zip' })
        expect(mocks.downloadExecutions).toHaveBeenCalledWith(['a'])
        expect(mocks.saveBlob).toHaveBeenCalledWith(downloaded.blob, 'ejecuciones.zip')
        expect(result.current.isBusy).toBe(true)

        let blocked: DownloadResult | undefined
        await act(async () => {
            blocked = await result.current.download([record('a')])
        })
        expect(blocked).toEqual({ ok: false, reason: 'busy' })

        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000)
        })
        expect(result.current.isBusy).toBe(false)

        let third: DownloadResult | undefined
        await act(async () => {
            third = await result.current.download([record('a')])
        })
        expect(third).toEqual({ ok: true, fileName: 'ejecuciones.zip' })
    })

    it('devuelve busy sin destinos y bloquea dobles clics simultáneos', async () => {
        const pending = deferred<typeof downloaded>()
        mocks.downloadExecutions.mockReturnValue(pending.promise)
        const { result } = renderHook(() => useDownloadExecutions())
        expect(await result.current.download([])).toEqual({ ok: false, reason: 'busy' })

        let first: Promise<DownloadResult> = Promise.resolve({ ok: false, reason: 'busy' })
        act(() => {
            first = result.current.download([record('a')])
        })
        await act(async () => {
            await expect(result.current.download([record('b')])).resolves.toEqual({
                ok: false,
                reason: 'busy',
            })
            pending.resolve(downloaded)
            await first
        })
        expect(result.current.isBusy).toBe(true)
    })

    it('ante un error permite reintentar de inmediato sin espera', async () => {
        mocks.downloadExecutions.mockRejectedValueOnce(new Error('red'))
        const { result } = renderHook(() => useDownloadExecutions())
        let failed: DownloadResult | undefined
        await act(async () => {
            failed = await result.current.download([record('a')])
        })
        expect(failed).toEqual({ ok: false, reason: 'error' })
        expect(result.current.isBusy).toBe(false)
        expect(mocks.saveBlob).not.toHaveBeenCalled()

        mocks.downloadExecutions.mockResolvedValueOnce(downloaded)
        let retry: DownloadResult | undefined
        await act(async () => {
            retry = await result.current.download([record('a')])
        })
        expect(retry).toEqual({ ok: true, fileName: 'ejecuciones.zip' })
    })
})
