import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GenerationDto } from './generationDto'

const {
    requestMock,
    sha256HexMock,
    listDocumentRefsMock,
    listDocumentFilenamesMock,
    uploadDocumentMock,
    deleteDocumentMock,
} = vi.hoisted(() => ({
    requestMock: vi.fn(),
    sha256HexMock: vi.fn(),
    listDocumentRefsMock: vi.fn(),
    listDocumentFilenamesMock: vi.fn(),
    uploadDocumentMock: vi.fn(),
    deleteDocumentMock: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/shared/api')>()),
    request: requestMock,
}))
vi.mock('../utils/fileChecksum', () => ({ sha256Hex: sha256HexMock }))
vi.mock('./documentService', () => ({
    documentService: {
        listDocumentRefs: listDocumentRefsMock,
        listDocumentFilenames: listDocumentFilenamesMock,
        uploadDocument: uploadDocumentMock,
        deleteDocument: deleteDocumentMock,
    },
}))

import generationCompleted from '../__fixtures__/generation-completed-clustering.json'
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
        sha256HexMock.mockReset()
        listDocumentRefsMock.mockReset()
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

    it('createGeneration añade reuse_from_generation_id solo si se indica', async () => {
        requestMock.mockResolvedValue(dto())
        await generationService.createGeneration('doc-1', { semanticGrouping: true }, undefined, 'g-1')
        expect(requestMock.mock.calls[0][1].body).toEqual({
            document_id: 'doc-1',
            configuration: { semantic_clustering_enabled: true },
            reuse_from_generation_id: 'g-1',
        })
        await generationService.createGeneration('doc-1', { semanticGrouping: true })
        expect(requestMock.mock.calls[1][1].body).not.toHaveProperty('reuse_from_generation_id')
    })

    describe('findReuseOffer', () => {
        const file = new File(['hola'], 'copia.pdf')
        const ref = (id: string, checksum = 'suma') => ({ id, filename: `${id}.pdf`, checksum })
        const source = (partial: Partial<GenerationDto> = {}) =>
            dto({
                status: 'completed',
                stages: [
                    {
                        ...(generationCompleted.stages.find(({ key }) => key === 'p2') as GenerationDto['stages'][number]),
                        status: 'completed',
                        runtime_info: { requirements_count: 4 },
                    },
                ],
                ...partial,
            })

        it('sin hash o sin contenido coincidente no consulta generaciones', async () => {
            sha256HexMock.mockResolvedValueOnce(null)
            await expect(generationService.findReuseOffer(file, false)).resolves.toBeNull()
            expect(listDocumentRefsMock).not.toHaveBeenCalled()

            sha256HexMock.mockResolvedValue('suma')
            listDocumentRefsMock.mockResolvedValue([ref('doc-1', 'otra')])
            await expect(generationService.findReuseOffer(file, false)).resolves.toBeNull()
            expect(requestMock).not.toHaveBeenCalled()
        })

        it('recorre las generaciones del documento y devuelve los datos de la candidata', async () => {
            sha256HexMock.mockResolvedValue('suma')
            listDocumentRefsMock.mockResolvedValue([ref('doc-1'), ref('doc-2', 'otra')])
            const same = dto({ configuration: { semantic_clustering_enabled: false, method_type: null } })
            const first = Array.from({ length: 100 }, (_, i) => ({ ...same, id: `x-${i}` }))
            requestMock
                .mockResolvedValueOnce({ items: first, pagination: { limit: 100, offset: 0, total: 101 } })
                .mockResolvedValueOnce({
                    items: [source({ id: 'g-1' })],
                    pagination: { limit: 100, offset: 100, total: 101 },
                })
            const signal = new AbortController().signal
            const offer = await generationService.findReuseOffer(file, false, signal)

            expect(requestMock.mock.calls).toEqual([
                ['/generations?document_id=doc-1&limit=100&offset=0', { signal }],
                ['/generations?document_id=doc-1&limit=100&offset=100', { signal }],
            ])
            expect(offer).toMatchObject({
                kind: 'reuse',
                sourceGenerationId: 'g-1',
                sourceDocumentId: 'doc-1',
                sourceCreatedAt: '2026-01-01T10:00:00Z',
                sourceSemanticGrouping: true,
                requirementsCount: 4,
                documentName: 'informe.pdf',
            })
            expect(offer?.knownGenerationIds).toHaveLength(101)
        })

        it('entre varios documentos con el mismo contenido elige la candidata más reciente', async () => {
            sha256HexMock.mockResolvedValue('suma')
            listDocumentRefsMock.mockResolvedValue([ref('doc-1'), ref('doc-2')])
            requestMock
                .mockResolvedValueOnce(listDto(source({ id: 'g-1' })))
                .mockResolvedValueOnce(
                    listDto(source({ id: 'g-2', document_id: 'doc-2', created_at: '2026-02-01T10:00:00Z' })),
                )
            await expect(generationService.findReuseOffer(file, false)).resolves.toMatchObject({
                sourceGenerationId: 'g-2',
                sourceDocumentId: 'doc-2',
                knownGenerationIds: ['g-1', 'g-2'],
            })
        })

        it('sin candidata elegible devuelve null', async () => {
            sha256HexMock.mockResolvedValue('suma')
            listDocumentRefsMock.mockResolvedValue([ref('doc-1')])
            requestMock.mockResolvedValue(listDto(dto()))
            await expect(generationService.findReuseOffer(file, true)).resolves.toBeNull()
        })

        it('sin candidata opuesta devuelve la de la misma configuración como duplicate', async () => {
            sha256HexMock.mockResolvedValue('suma')
            listDocumentRefsMock.mockResolvedValue([ref('doc-1')])
            requestMock.mockResolvedValue(
                listDto(source({ configuration: { semantic_clustering_enabled: false, method_type: null } })),
            )
            await expect(generationService.findReuseOffer(file, false)).resolves.toMatchObject({
                kind: 'duplicate',
                sourceGenerationId: 'gen-1',
                sourceDocumentId: 'doc-1',
                sourceSemanticGrouping: false,
                requirementsCount: 4,
            })
        })

        it('con ambas candidatas prioriza la configuración opuesta (reuse)', async () => {
            sha256HexMock.mockResolvedValue('suma')
            listDocumentRefsMock.mockResolvedValue([ref('doc-1'), ref('doc-2')])
            requestMock
                .mockResolvedValueOnce(
                    listDto(
                        source({
                            id: 'g-igual',
                            configuration: { semantic_clustering_enabled: false, method_type: null },
                        }),
                    ),
                )
                .mockResolvedValueOnce(
                    listDto(source({ id: 'g-opuesta', document_id: 'doc-2', created_at: '2025-12-01T10:00:00Z' })),
                )
            await expect(generationService.findReuseOffer(file, false)).resolves.toMatchObject({
                kind: 'reuse',
                sourceGenerationId: 'g-opuesta',
                sourceDocumentId: 'doc-2',
            })
        })

        it('propaga los errores y la cancelación', async () => {
            sha256HexMock.mockResolvedValue('suma')
            const failure = new Error('sin red')
            listDocumentRefsMock.mockRejectedValueOnce(failure)
            await expect(generationService.findReuseOffer(file, true)).rejects.toBe(failure)
            const abort = new DOMException('cancelada', 'AbortError')
            listDocumentRefsMock.mockResolvedValue([ref('doc-1')])
            requestMock.mockRejectedValue(abort)
            await expect(generationService.findReuseOffer(file, true)).rejects.toBe(abort)
        })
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
        expect(full.items.map((g) => g.id)).toEqual(['a', 'b'])
        expect(full.total).toBe(2)
    })

    it('listGenerations devuelve el total del servidor aunque supere lo cargado', async () => {
        requestMock.mockResolvedValue({
            items: [dto({ id: 'a' })],
            pagination: { limit: 100, offset: 0, total: 145 },
        })
        const page = await generationService.listGenerations(100)
        expect(page.items).toHaveLength(1)
        expect(page.total).toBe(145)
    })

    it('deleteGeneration hace DELETE y propaga errores', async () => {
        requestMock.mockResolvedValue(undefined)
        await generationService.deleteGeneration('g/1')
        expect(requestMock).toHaveBeenCalledWith('/generations/g%2F1', { method: 'DELETE' })
        requestMock.mockRejectedValue(new Error('boom'))
        await expect(generationService.deleteGeneration('g/1')).rejects.toThrow('boom')
    })
})
