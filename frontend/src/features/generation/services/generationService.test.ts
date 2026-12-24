import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GenerationDto } from './generationDto'

const { requestMock, listDocumentFilenamesMock, uploadDocumentMock, deleteDocumentMock } = vi.hoisted(() => ({
    requestMock: vi.fn(),
    listDocumentFilenamesMock: vi.fn(),
    uploadDocumentMock: vi.fn(),
    deleteDocumentMock: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/shared/api')>()),
    request: requestMock,
}))
vi.mock('./documentService', () => ({
    documentService: {
        listDocumentFilenames: listDocumentFilenamesMock,
        uploadDocument: uploadDocumentMock,
        deleteDocument: deleteDocumentMock,
    },
}))

import { generationService } from './generationService'

const dto = (partial: Partial<GenerationDto> = {}): GenerationDto => ({
    id: 'gen-1',
    document_id: 'doc-1',
    document_name: 'informe.pdf',
    status: 'queued',
    configuration: { semantic_clustering_enabled: true, method_type: null },
    stages: [],
    summary: null,
    error_message: null,
    created_at: '2026-01-01T10:00:00Z',
    started_at: null,
    completed_at: null,
    cancelled_at: null,
    ...partial,
})

const listDto = (...items: GenerationDto[]) => ({
    items,
    pagination: { limit: 100, offset: 0, total: items.length },
})

describe('generationService', () => {
    beforeEach(() => {
        requestMock.mockReset()
        listDocumentFilenamesMock.mockReset()
        listDocumentFilenamesMock.mockResolvedValue([])
        uploadDocumentMock.mockReset()
        deleteDocumentMock.mockReset()
    })

    it('uploadDocument sube el archivo original si el nombre está libre', async () => {
        listDocumentFilenamesMock.mockResolvedValue(['otro.txt'])
        uploadDocumentMock.mockResolvedValue('doc-9')
        const file = new File(['hola'], 'a.txt', { type: 'text/plain' })
        const signal = new AbortController().signal
        await expect(generationService.uploadDocument(file, signal)).resolves.toBe('doc-9')
        expect(listDocumentFilenamesMock).toHaveBeenCalledWith(signal)
        expect(uploadDocumentMock).toHaveBeenCalledTimes(1)
        expect(uploadDocumentMock.mock.calls[0][0]).toBe(file)
        expect(uploadDocumentMock.mock.calls[0][1]).toBe(signal)
    })

    it('uploadDocument renombra con «(1)» si el nombre ya existe y conserva el contenido', async () => {
        listDocumentFilenamesMock.mockResolvedValue(['informe.pdf'])
        uploadDocumentMock.mockResolvedValue('doc-9')
        const file = new File(['contenido'], 'informe.pdf', { type: 'application/pdf', lastModified: 1234 })
        await generationService.uploadDocument(file)
        const uploaded: File = uploadDocumentMock.mock.calls[0][0]
        expect(uploaded).toMatchObject({
            name: 'informe (1).pdf',
            type: 'application/pdf',
            size: file.size,
            lastModified: 1234,
        })
        await expect(uploaded.text()).resolves.toBe('contenido')
    })

    it('uploadDocument sube el original si falla la consulta de nombres', async () => {
        listDocumentFilenamesMock.mockRejectedValue(new Error('sin red'))
        uploadDocumentMock.mockResolvedValue('doc-9')
        const file = new File(['hola'], 'a.txt', { type: 'text/plain' })
        await expect(generationService.uploadDocument(file)).resolves.toBe('doc-9')
        expect(uploadDocumentMock).toHaveBeenCalledTimes(1)
        expect(uploadDocumentMock.mock.calls[0][0]).toBe(file)
    })

    it('uploadDocument no sube nada si se cancela durante la consulta de nombres', async () => {
        const file = new File(['hola'], 'a.txt', { type: 'text/plain' })
        const abort = new DOMException('cancelada', 'AbortError')
        listDocumentFilenamesMock.mockRejectedValueOnce(abort)
        await expect(generationService.uploadDocument(file)).rejects.toBe(abort)

        // Con la señal abortada se propaga aunque el error no sea de cancelación.
        const controller = new AbortController()
        controller.abort()
        const failure = new Error('corte')
        listDocumentFilenamesMock.mockRejectedValueOnce(failure)
        await expect(generationService.uploadDocument(file, controller.signal)).rejects.toBe(failure)
        expect(uploadDocumentMock).not.toHaveBeenCalled()
    })

    it('createGeneration envía configuración y mapea la respuesta', async () => {
        requestMock.mockResolvedValue(dto({ status: 'running' }))
        const signal = new AbortController().signal
        const result = await generationService.createGeneration(
            'doc-1',
            { semanticGrouping: false },
            signal,
        )
        expect(requestMock).toHaveBeenCalledWith('/generations', {
            method: 'POST',
            body: {
                document_id: 'doc-1',
                configuration: { semantic_clustering_enabled: false },
            },
            signal,
        })
        expect(result.id).toBe('gen-1')
        expect(result.status).toBe('in_progress')
        expect(result.semanticGrouping).toBe(true)
    })

    it('listByDocument consulta con document_id, limit 1 y offset 0', async () => {
        requestMock.mockResolvedValue(listDto(dto({ id: 'gen-2' })))
        const result = await generationService.listByDocument('doc con espacio')
        expect(requestMock).toHaveBeenCalledWith(
            '/generations?document_id=doc+con+espacio&limit=1&offset=0',
            { signal: undefined },
        )
        expect(result.map((g) => g.id)).toEqual(['gen-2'])
    })

    it('getGeneration y cancelGeneration codifican el id', async () => {
        requestMock.mockResolvedValue(dto())
        await generationService.getGeneration('id/con barra')
        expect(requestMock).toHaveBeenCalledWith('/generations/id%2Fcon%20barra', {
            signal: undefined,
        })
        requestMock.mockResolvedValue(dto({ status: 'cancelled' }))
        const cancelled = await generationService.cancelGeneration('id/con barra')
        expect(requestMock).toHaveBeenCalledWith('/generations/id%2Fcon%20barra/cancel', {
            method: 'POST',
            signal: undefined,
        })
        expect(cancelled.status).toBe('cancelled')
    })

    it('listRecentExecutions y listGenerations paginan desde el inicio', async () => {
        requestMock.mockResolvedValue(listDto(dto({ id: 'a' }), dto({ id: 'b' })))
        const recent = await generationService.listRecentExecutions(5)
        expect(requestMock).toHaveBeenCalledWith('/generations?limit=5&offset=0', {
            signal: undefined,
        })
        expect(recent).toEqual([
            {
                id: 'a',
                documentName: 'informe.pdf',
                createdAt: '2026-01-01T10:00:00Z',
                status: 'pending',
            },
            {
                id: 'b',
                documentName: 'informe.pdf',
                createdAt: '2026-01-01T10:00:00Z',
                status: 'pending',
            },
        ])
        const full = await generationService.listGenerations(100)
        expect(requestMock).toHaveBeenLastCalledWith('/generations?limit=100&offset=0', {
            signal: undefined,
        })
        expect(full.map((g) => g.id)).toEqual(['a', 'b'])
    })

    it('deleteGeneration hace DELETE y propaga errores', async () => {
        requestMock.mockResolvedValue(undefined)
        await generationService.deleteGeneration('g/1')
        expect(requestMock).toHaveBeenCalledWith('/generations/g%2F1', { method: 'DELETE' })
        requestMock.mockRejectedValue(new Error('boom'))
        await expect(generationService.deleteGeneration('g/1')).rejects.toThrow('boom')
    })
})
