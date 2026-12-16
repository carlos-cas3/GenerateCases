import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { DocumentRecord } from '../types'

const mocks = vi.hoisted(() => ({
    downloadDocument: vi.fn(),
    buildZip: vi.fn(),
    zipName: vi.fn(),
    saveBlob: vi.fn(),
}))

vi.mock('../services/documentsService', () => ({
    documentsService: { downloadDocument: mocks.downloadDocument },
}))
vi.mock('../utils/documentsZip', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../utils/documentsZip')>()
    return {
        ...actual,
        buildDocumentsZip: mocks.buildZip,
        documentsZipName: mocks.zipName,
    }
})
vi.mock('@/shared/utils/saveBlob', () => ({ saveBlob: mocks.saveBlob }))

import { useDocumentDownload, type DownloadOutcome } from './useDocumentDownload'

const deferred = <T,>() => {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

const doc = (id: string): DocumentRecord => ({
    id,
    filename: `${id}.pdf`,
    fileType: 'pdf',
    sizeBytes: 1,
    checksum: 'x',
    uploadedAt: '2026-01-01T00:00:00Z',
})

describe('useDocumentDownload', () => {
    beforeEach(() => {
        mocks.downloadDocument.mockReset()
        mocks.buildZip.mockReset()
        mocks.zipName.mockReset()
        mocks.saveBlob.mockReset()
    })

    it('devuelve busy sin destinos y expone activeIds mientras descarga', async () => {
        const { result } = renderHook(() => useDocumentDownload())
        expect(await result.current.download([])).toEqual({ kind: 'busy' })

        const pending = deferred<Blob>()
        mocks.downloadDocument.mockReturnValue(pending.promise)
        let first: Promise<DownloadOutcome> = Promise.resolve({ kind: 'busy' })
        act(() => {
            first = result.current.download([doc('a')])
        })
        expect(result.current.isDownloading).toBe(true)
        expect(result.current.activeIds).toEqual(['a'])
        await expect(result.current.download([doc('b')])).resolves.toEqual({ kind: 'busy' })
        await act(async () => {
            pending.resolve(new Blob(['x']))
            await first
        })
        expect(result.current.isDownloading).toBe(false)
        expect(result.current.activeIds).toEqual([])
    })

    it('un solo documento se guarda con su nombre original', async () => {
        const blob = new Blob(['x'])
        mocks.downloadDocument.mockResolvedValue(blob)
        const { result } = renderHook(() => useDocumentDownload())
        let outcome: DownloadOutcome | undefined
        await act(async () => {
            outcome = await result.current.download([doc('a')])
        })
        expect(outcome).toEqual({ kind: 'saved', fileName: 'a.pdf', failed: [] })
        expect(mocks.saveBlob).toHaveBeenCalledWith(blob, 'a.pdf')
        expect(mocks.buildZip).not.toHaveBeenCalled()
    })

    it('varios documentos se empaquetan en ZIP con su nombre de lote', async () => {
        const blobA = new Blob(['a'])
        const blobB = new Blob(['b'])
        mocks.downloadDocument.mockImplementation((id: string) =>
            Promise.resolve(id === 'a' ? blobA : blobB),
        )
        const zip = new Blob(['zip'])
        mocks.buildZip.mockResolvedValue(zip)
        mocks.zipName.mockReturnValue('documentos.zip')
        const { result } = renderHook(() => useDocumentDownload())
        let outcome: DownloadOutcome | undefined
        await act(async () => {
            outcome = await result.current.download([doc('a'), doc('b')])
        })
        expect(outcome).toEqual({ kind: 'saved', fileName: 'documentos.zip', failed: [] })
        expect(mocks.buildZip).toHaveBeenCalledWith([
            { document: doc('a'), blob: blobA },
            { document: doc('b'), blob: blobB },
        ])
        expect(mocks.saveBlob).toHaveBeenCalledWith(zip, 'documentos.zip')
    })

    it('con fallos parciales guarda lo que sí llegó y reporta los fallidos', async () => {
        const blobA = new Blob(['a'])
        const unreadable = new ApiError(502, 'DOCUMENT_UNREADABLE', 'no')
        mocks.downloadDocument.mockImplementation((id: string) =>
            id === 'a' ? Promise.resolve(blobA) : Promise.reject(unreadable),
        )
        const zip = new Blob(['zip'])
        mocks.buildZip.mockResolvedValue(zip)
        mocks.zipName.mockReturnValue('parcial.zip')
        const { result } = renderHook(() => useDocumentDownload())
        let outcome: DownloadOutcome | undefined
        await act(async () => {
            outcome = await result.current.download([doc('a'), doc('b')])
        })
        expect(outcome).toEqual({
            kind: 'saved',
            fileName: 'parcial.zip',
            failed: [{ document: doc('b'), error: unreadable }],
        })
    })

    it('si no llega ninguno no guarda nada y permite reintentar de inmediato', async () => {
        const error = new ApiError(404, 'DOCUMENT_NOT_FOUND', 'no')
        mocks.downloadDocument.mockRejectedValue(error)
        const { result } = renderHook(() => useDocumentDownload())
        let outcome: DownloadOutcome | undefined
        await act(async () => {
            outcome = await result.current.download([doc('a'), doc('b')])
        })
        expect(outcome).toEqual({
            kind: 'failed',
            failed: [
                { document: doc('a'), error },
                { document: doc('b'), error },
            ],
        })
        expect(mocks.saveBlob).not.toHaveBeenCalled()

        mocks.downloadDocument.mockResolvedValueOnce(new Blob(['ok']))
        let retry: DownloadOutcome | undefined
        await act(async () => {
            retry = await result.current.download([doc('a')])
        })
        expect(retry).toEqual({ kind: 'saved', fileName: 'a.pdf', failed: [] })
    })

    it('un AbortError corta la descarga como abortada', async () => {
        mocks.downloadDocument.mockRejectedValueOnce(new DOMException('abortada', 'AbortError'))
        const { result } = renderHook(() => useDocumentDownload())
        let outcome: DownloadOutcome | undefined
        await act(async () => {
            outcome = await result.current.download([doc('a'), doc('b')])
        })
        expect(outcome).toEqual({ kind: 'aborted' })
        expect(mocks.downloadDocument).toHaveBeenCalledTimes(1)
        expect(result.current.isDownloading).toBe(false)
    })

    it('si el armado del ZIP falla devuelve zip-error', async () => {
        mocks.downloadDocument.mockResolvedValue(new Blob(['a']))
        mocks.buildZip.mockRejectedValue(new Error('zip'))
        mocks.zipName.mockReturnValue('x.zip')
        const { result } = renderHook(() => useDocumentDownload())
        let outcome: DownloadOutcome | undefined
        await act(async () => {
            outcome = await result.current.download([doc('a'), doc('b')])
        })
        expect(outcome).toEqual({ kind: 'zip-error' })
        expect(mocks.saveBlob).not.toHaveBeenCalled()
    })
})
