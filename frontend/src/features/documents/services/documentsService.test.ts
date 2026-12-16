import { beforeEach, describe, expect, it, vi } from 'vitest'

const { requestMock, requestBlobMock } = vi.hoisted(() => ({
    requestMock: vi.fn(),
    requestBlobMock: vi.fn(),
}))

vi.mock('@/shared/api', () => ({ request: requestMock, requestBlob: requestBlobMock }))

import { documentsService } from './documentsService'

describe('documentsService', () => {
    beforeEach(() => {
        requestMock.mockReset()
        requestBlobMock.mockReset()
    })

    it('listDocuments mapea el DTO y conserva el total del servidor', async () => {
        requestMock.mockResolvedValue({
            items: [
                {
                    id: 'd1',
                    filename: 'informe.pdf',
                    file_type: 'pdf',
                    size_bytes: 1234,
                    checksum: 'abc',
                    uploaded_at: '2026-01-01T00:00:00Z',
                },
            ],
            pagination: { limit: 10, offset: 20, total: 7 },
        })
        const signal = new AbortController().signal
        const page = await documentsService.listDocuments(10, 20, signal)
        expect(requestMock).toHaveBeenCalledWith('/documents?limit=10&offset=20', { signal })
        expect(page).toEqual({
            items: [
                {
                    id: 'd1',
                    filename: 'informe.pdf',
                    fileType: 'pdf',
                    sizeBytes: 1234,
                    checksum: 'abc',
                    uploadedAt: '2026-01-01T00:00:00Z',
                },
            ],
            total: 7,
        })
    })

    it('downloadDocument y deleteDocument codifican el id', async () => {
        const blob = new Blob(['contenido'])
        requestBlobMock.mockResolvedValue(blob)
        await expect(documentsService.downloadDocument('id/raro')).resolves.toBe(blob)
        expect(requestBlobMock).toHaveBeenCalledWith('/documents/id%2Fraro/download', {
            signal: undefined,
        })
        requestMock.mockResolvedValue(undefined)
        await documentsService.deleteDocument('id/raro')
        expect(requestMock).toHaveBeenCalledWith('/documents/id%2Fraro', { method: 'DELETE' })
    })
})
