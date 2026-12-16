import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { DocumentFileType, DocumentRecord } from '../types'
import { DocxPreviewError } from '../utils/documentPreview'

const mocks = vi.hoisted(() => ({
    downloadDocument: vi.fn(),
    readTextPreview: vi.fn(),
    extractDocxText: vi.fn(),
}))

vi.mock('../services/documentsService', () => ({
    documentsService: { downloadDocument: mocks.downloadDocument },
}))
vi.mock('../utils/documentPreview', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../utils/documentPreview')>()
    return {
        ...actual,
        readTextPreview: mocks.readTextPreview,
        extractDocxText: mocks.extractDocxText,
    }
})

import { useDocumentPreview, type PreviewState } from './useDocumentPreview'

const doc = (fileType: DocumentFileType): DocumentRecord => ({
    id: 'd1',
    filename: 'informe.txt',
    fileType,
    sizeBytes: 4,
    checksum: 'x',
    uploadedAt: '2026-01-01T00:00:00Z',
})

describe('useDocumentPreview', () => {
    beforeEach(() => {
        mocks.downloadDocument.mockReset()
        mocks.readTextPreview.mockReset()
        mocks.extractDocxText.mockReset()
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('cerrado no consulta nada y queda cargando', () => {
        const { result } = renderHook(() => useDocumentPreview(doc('txt'), false))
        expect(result.current.state).toEqual({ status: 'loading' })
        expect(mocks.downloadDocument).not.toHaveBeenCalled()
    })

    it('abre un TXT y muestra el texto leído', async () => {
        const blob = new Blob(['hola'])
        mocks.downloadDocument.mockResolvedValue(blob)
        mocks.readTextPreview.mockResolvedValue({ text: 'hola', truncated: false })
        const { result } = renderHook(() => useDocumentPreview(doc('txt'), true))
        await waitFor(() => expect(result.current.state.status).toBe('ready'))
        expect(result.current.state).toEqual({
            status: 'ready',
            content: { kind: 'text', text: 'hola', truncated: false, extracted: false },
        })
        expect(mocks.downloadDocument).toHaveBeenCalledWith('d1', expect.any(AbortSignal))
        expect(mocks.readTextPreview).toHaveBeenCalledWith(blob)
        expect(mocks.extractDocxText).not.toHaveBeenCalled()
    })

    it('abre un DOCX y marca el contenido como extraído', async () => {
        mocks.downloadDocument.mockResolvedValue(new Blob(['docx']))
        mocks.extractDocxText.mockResolvedValue({ text: 'párrafos', truncated: true })
        const { result } = renderHook(() => useDocumentPreview(doc('docx'), true))
        await waitFor(() => expect(result.current.state.status).toBe('ready'))
        expect(result.current.state).toEqual({
            status: 'ready',
            content: { kind: 'text', text: 'párrafos', truncated: true, extracted: true },
        })
        expect(mocks.extractDocxText).toHaveBeenCalled()
        expect(mocks.readTextPreview).not.toHaveBeenCalled()
    })

    it('abre un PDF con URL de objeto forzando el tipo y la revoca al desmontar', async () => {
        const createUrl = vi.fn<(blob: Blob) => string>().mockReturnValue('blob:pdf-1')
        const revokeUrl = vi.fn()
        Object.defineProperty(URL, 'createObjectURL', {
            value: createUrl,
            configurable: true,
            writable: true,
        })
        Object.defineProperty(URL, 'revokeObjectURL', {
            value: revokeUrl,
            configurable: true,
            writable: true,
        })
        mocks.downloadDocument.mockResolvedValue(new Blob(['pdf']))
        const { result, unmount } = renderHook(() => useDocumentPreview(doc('pdf'), true))
        await waitFor(() => expect(result.current.state.status).toBe('ready'))
        expect(result.current.state).toEqual({
            status: 'ready',
            content: { kind: 'pdf', url: 'blob:pdf-1' },
        })
        const created = createUrl.mock.calls[0][0] as Blob
        expect(created.type).toBe('application/pdf')
        unmount()
        expect(revokeUrl).toHaveBeenCalledWith('blob:pdf-1')
    })

    it('informa error de descarga, avisa onGone ante 404 y permite reintentar', async () => {
        mocks.downloadDocument.mockRejectedValueOnce(new ApiError(404, 'DOCUMENT_NOT_FOUND', 'no'))
        const onGone = vi.fn()
        const { result } = renderHook(() => useDocumentPreview(doc('txt'), true, onGone))
        await waitFor(() => expect(result.current.state.status).toBe('error'))
        expect(result.current.state).toEqual({
            status: 'error',
            message: 'El documento «informe.txt» ya no existe.',
            retryable: true,
        })
        expect(onGone).toHaveBeenCalledTimes(1)

        mocks.downloadDocument.mockResolvedValueOnce(new Blob(['hola']))
        mocks.readTextPreview.mockResolvedValueOnce({ text: 'ok', truncated: false })
        act(() => {
            result.current.retry()
        })
        await waitFor(() => expect(result.current.state.status).toBe('ready'))
        expect(mocks.downloadDocument).toHaveBeenCalledTimes(2)
    })

    it('ante un error de red genérico mantiene el mensaje reintentable', async () => {
        mocks.downloadDocument.mockRejectedValue(new Error('red'))
        const { result } = renderHook(() => useDocumentPreview(doc('txt'), true))
        await waitFor(() => expect(result.current.state.status).toBe('error'))
        expect(result.current.state).toEqual({
            status: 'error',
            message: 'No se pudo cargar la vista previa de «informe.txt». Inténtalo nuevamente.',
            retryable: true,
        })
    })

    it('distingue errores al interpretar el DOCX y al leer el contenido', async () => {
        mocks.downloadDocument.mockResolvedValue(new Blob(['docx']))
        mocks.extractDocxText.mockRejectedValue(new DocxPreviewError())
        const docx = renderHook(() => useDocumentPreview(doc('docx'), true))
        await waitFor(() => expect(docx.result.current.state.status).toBe('error'))
        expect(docx.result.current.state).toEqual({
            status: 'error',
            message: 'No se pudo leer la vista previa de este DOCX. Descárgalo para verlo.',
            retryable: false,
        })

        mocks.readTextPreview.mockRejectedValue(new Error('codificación'))
        const txt = renderHook(() => useDocumentPreview(doc('txt'), true))
        await waitFor(() => expect(txt.result.current.state.status).toBe('error'))
        expect(txt.result.current.state).toEqual({
            status: 'error',
            message: 'No se pudo mostrar la vista previa.',
            retryable: false,
        })
    })

    it('conserva lo último mostrado al cerrarse, lo suelta con reset y recarga al reabrir', async () => {
        mocks.downloadDocument.mockResolvedValue(new Blob(['hola']))
        mocks.readTextPreview.mockResolvedValue({ text: 'hola', truncated: false })
        const { result, rerender } = renderHook(
            ({ open }: { open: boolean }) => useDocumentPreview(doc('txt'), open),
            { initialProps: { open: true } },
        )
        await waitFor(() => expect(result.current.state.status).toBe('ready'))
        rerender({ open: false })
        expect(result.current.state.status).toBe('ready')
        act(() => {
            result.current.reset()
        })
        expect(result.current.state).toEqual({ status: 'loading' })
        rerender({ open: true })
        await waitFor(() => expect(result.current.state.status).toBe('ready'))
        expect(mocks.downloadDocument).toHaveBeenCalledTimes(2)
    })

    it('aborta la descarga al desmontar y no actualiza el estado', async () => {
        let signal: AbortSignal | undefined
        mocks.downloadDocument.mockImplementation((_id: string, s: AbortSignal) => {
            signal = s
            return new Promise<Blob>(() => {})
        })
        const { result, unmount } = renderHook(() => useDocumentPreview(doc('txt'), true))
        await waitFor(() => expect(mocks.downloadDocument).toHaveBeenCalled())
        expect(signal?.aborted).toBe(false)
        unmount()
        expect(signal?.aborted).toBe(true)
        const state: PreviewState = result.current.state
        expect(state.status).toBe('loading')
    })
})
