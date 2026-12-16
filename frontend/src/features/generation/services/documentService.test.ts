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
