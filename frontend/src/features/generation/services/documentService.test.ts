import { beforeEach, describe, expect, it, vi } from 'vitest'

const { uploadFormDataMock, requestMock } = vi.hoisted(() => ({
    uploadFormDataMock: vi.fn(),
    requestMock: vi.fn(),
}))

vi.mock('@/shared/api', () => ({
    uploadFormData: uploadFormDataMock,
    request: requestMock,
}))

import { documentService } from './documentService'

describe('documentService (generation)', () => {
    beforeEach(() => {
        uploadFormDataMock.mockReset()
        requestMock.mockReset()
    })

    it('uploadDocument envía el archivo en FormData bajo el campo file', async () => {
        uploadFormDataMock.mockResolvedValue({ id: 'doc-1' })
        const file = new File(['contenido'], 'informe.txt', { type: 'text/plain' })
        const signal = new AbortController().signal
        await expect(documentService.uploadDocument(file, signal)).resolves.toBe('doc-1')
        expect(uploadFormDataMock).toHaveBeenCalledTimes(1)
        const [path, formData, options] = uploadFormDataMock.mock.calls[0]
        expect(path).toBe('/documents')
        expect(options).toEqual({ signal })
        expect(formData).toBeInstanceOf(FormData)
        expect((formData as FormData).get('file')).toBe(file)
    })

    const page = (from: number, count: number, total: number) => ({
        items: Array.from({ length: count }, (_, i) => ({ filename: `doc-${from + i}.pdf` })),
        pagination: { limit: 100, offset: from, total },
    })

    it('listDocumentRefs recorre las páginas y devuelve id, nombre y checksum', async () => {
        const refs = (from: number, count: number, total: number) => ({
            items: Array.from({ length: count }, (_, i) => ({
                id: `d-${from + i}`,
                filename: `doc-${from + i}.pdf`,
                checksum: `sum-${from + i}`,
                size_bytes: 10,
            })),
            pagination: { limit: 100, offset: from, total },
        })
        requestMock.mockResolvedValueOnce(refs(0, 100, 150)).mockResolvedValueOnce(refs(100, 50, 150))
        const signal = new AbortController().signal
        const result = await documentService.listDocumentRefs(signal)
        expect(result).toHaveLength(150)
        expect(result[149]).toEqual({ id: 'd-149', filename: 'doc-149.pdf', checksum: 'sum-149' })
        expect(requestMock.mock.calls).toEqual([
            ['/documents?limit=100&offset=0', { signal }],
            ['/documents?limit=100&offset=100', { signal }],
        ])
    })

    it('listDocumentRefs corta con una página vacía', async () => {
        requestMock.mockResolvedValue({ items: [], pagination: { limit: 100, offset: 0, total: 5 } })
        await expect(documentService.listDocumentRefs()).resolves.toEqual([])
        expect(requestMock).toHaveBeenCalledTimes(1)
    })

    it('listDocumentFilenames devuelve los nombres con una sola petición si caben en una página', async () => {
        requestMock.mockResolvedValue(page(0, 2, 2))
        const signal = new AbortController().signal
        await expect(documentService.listDocumentFilenames(signal)).resolves.toEqual([
            'doc-0.pdf',
            'doc-1.pdf',
        ])
        expect(requestMock.mock.calls).toEqual([['/documents?limit=100&offset=0', { signal }]])
    })

    it('listDocumentFilenames recorre todas las páginas hasta el total', async () => {
        requestMock.mockResolvedValueOnce(page(0, 100, 150)).mockResolvedValueOnce(page(100, 50, 150))
        const names = await documentService.listDocumentFilenames()
        expect(names).toHaveLength(150)
        expect(names[149]).toBe('doc-149.pdf')
        expect(requestMock.mock.calls.map(([path]) => path)).toEqual([
            '/documents?limit=100&offset=0',
            '/documents?limit=100&offset=100',
        ])
    })

    it('listDocumentFilenames corta con una página vacía aunque falte para el total', async () => {
        requestMock.mockResolvedValueOnce(page(0, 100, 150)).mockResolvedValueOnce(page(100, 0, 150))
        await expect(documentService.listDocumentFilenames()).resolves.toHaveLength(100)
        expect(requestMock).toHaveBeenCalledTimes(2)
    })

    it('listDocumentFilenames propaga la cancelación', async () => {
        const abort = new DOMException('cancelada', 'AbortError')
        requestMock.mockRejectedValue(abort)
        await expect(documentService.listDocumentFilenames()).rejects.toBe(abort)
    })

    it('deleteDocument hace DELETE del documento codificado', async () => {
        requestMock.mockResolvedValue(undefined)
        const signal = new AbortController().signal
        await documentService.deleteDocument('/id raro', signal)
        expect(requestMock).toHaveBeenCalledWith('/documents/%2Fid%20raro', {
            method: 'DELETE',
            signal,
        })
    })
})
