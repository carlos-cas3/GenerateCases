import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Generation } from '../types'

const mocks = vi.hoisted(() => ({
    getGeneration: vi.fn(),
    buildZip: vi.fn(),
    zipName: vi.fn(),
    saveBlob: vi.fn(),
}))

vi.mock('../services/generationService', () => ({
    generationService: { getGeneration: mocks.getGeneration },
}))
vi.mock('../utils/generationExport', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../utils/generationExport')>()
    return {
        ...actual,
        buildGenerationsZip: mocks.buildZip,
        zipFileName: mocks.zipName,
    }
})
vi.mock('@/shared/utils/saveBlob', () => ({ saveBlob: mocks.saveBlob }))

import { useGenerationDownload, type GenerationDownloadResult } from './useGenerationDownload'

const deferred = <T,>() => {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

const generation = (id: string): Generation => ({
    id,
    documentId: 'd',
    documentName: `${id}.pdf`,
    createdAt: '2026-01-01T00:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
})

describe('useGenerationDownload', () => {
    beforeEach(() => {
        mocks.getGeneration.mockReset()
        mocks.buildZip.mockReset()
        mocks.zipName.mockReset()
        mocks.saveBlob.mockReset()
    })

    it('devuelve busy sin destinos, sin secciones o con otra descarga en curso', async () => {
        const { result } = renderHook(() => useGenerationDownload())
        expect(await result.current.download([], ['p1'])).toEqual({ ok: false, reason: 'busy' })
        expect(await result.current.download([generation('g1')], [])).toEqual({
            ok: false,
            reason: 'busy',
        })
        const pending = deferred<Generation>()
        mocks.getGeneration.mockReturnValue(pending.promise)
        let first: Promise<GenerationDownloadResult> = Promise.resolve({
            ok: false,
            reason: 'busy',
        })
        act(() => {
            first = result.current.download([generation('g1')], ['p1'])
        })
        await expect(result.current.download([generation('g2')], ['p1'])).resolves.toEqual({
            ok: false,
            reason: 'busy',
        })
        pending.resolve(generation('g1'))
        mocks.buildZip.mockResolvedValue(new Blob(['zip']))
        mocks.zipName.mockReturnValue('archivo.zip')
        await act(async () => {
            await first
        })
    })

    it('descarga el ZIP de una o varias generaciones y guarda el archivo', async () => {
        mocks.getGeneration.mockImplementation(async (id: string) => generation(id))
        const blob = new Blob(['zip'])
        mocks.buildZip.mockResolvedValue(blob)
        mocks.zipName.mockReturnValue('generaciones.zip')
        const { result } = renderHook(() => useGenerationDownload())
        let outcome: GenerationDownloadResult | undefined
        await act(async () => {
            outcome = await result.current.download([generation('g1'), generation('g2')], ['p1'])
        })
        expect(outcome).toEqual({ ok: true, fileName: 'generaciones.zip' })
        expect(mocks.getGeneration).toHaveBeenCalledTimes(2)
        expect(mocks.getGeneration).toHaveBeenCalledWith('g1', expect.any(AbortSignal))
        expect(mocks.buildZip).toHaveBeenCalledWith(
            [expect.objectContaining({ id: 'g1' }), expect.objectContaining({ id: 'g2' })],
            ['p1'],
        )
        expect(mocks.zipName).toHaveBeenCalledWith(expect.any(Array), expect.any(Date))
        expect(mocks.saveBlob).toHaveBeenCalledWith(blob, 'generaciones.zip')
        expect(result.current.isDownloading).toBe(false)
    })

    it('informa error si falla la consulta o el armado del ZIP', async () => {
        mocks.getGeneration.mockRejectedValueOnce(new Error('red'))
        mocks.zipName.mockReturnValue('x.zip')
        const { result } = renderHook(() => useGenerationDownload())
        let outcome: GenerationDownloadResult | undefined
        await act(async () => {
            outcome = await result.current.download([generation('g1')], ['p1'])
        })
        expect(outcome).toEqual({ ok: false, reason: 'error' })
        expect(result.current.isDownloading).toBe(false)

        mocks.getGeneration.mockResolvedValueOnce(generation('g1'))
        mocks.buildZip.mockRejectedValueOnce(new Error('zip'))
        await act(async () => {
            outcome = await result.current.download([generation('g1')], ['p1'])
        })
        expect(outcome).toEqual({ ok: false, reason: 'error' })
        expect(mocks.saveBlob).not.toHaveBeenCalled()
    })

    it('si se desmonta mientras se arma el ZIP no guarda nada', async () => {
        mocks.getGeneration.mockResolvedValue(generation('g1'))
        const zip = deferred<Blob>()
        mocks.buildZip.mockReturnValue(zip.promise)
        mocks.zipName.mockReturnValue('x.zip')
        const { result, unmount } = renderHook(() => useGenerationDownload())
        let outcome: Promise<GenerationDownloadResult> = Promise.resolve({
            ok: false,
            reason: 'busy',
        })
        act(() => {
            outcome = result.current.download([generation('g1')], ['p1'])
        })
        await waitFor(() => expect(mocks.buildZip).toHaveBeenCalled())
        expect(result.current.isDownloading).toBe(true)
        unmount()
        zip.resolve(new Blob(['zip']))
        await expect(outcome).resolves.toEqual({ ok: false, reason: 'error' })
        expect(mocks.saveBlob).not.toHaveBeenCalled()
    })
})
