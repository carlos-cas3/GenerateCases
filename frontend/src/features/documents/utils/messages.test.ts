import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api'
import type { DocumentRecord } from '../types'
import {
    DOCX_PREVIEW_UNREADABLE,
    deleteErrorReason,
    downloadErrorMessage,
    isDocumentGone,
    isDocumentInUse,
    previewErrorMessage,
} from './messages'

const document: DocumentRecord = {
    id: 'd1',
    filename: 'informe.pdf',
    fileType: 'pdf',
    sizeBytes: 10,
    checksum: 'x',
    uploadedAt: '2026-01-01T00:00:00Z',
}

describe('mensajes de documentos', () => {
    it('downloadErrorMessage traduce 404, 502 y errores genéricos', () => {
        expect(
            downloadErrorMessage(document, new ApiError(404, 'DOCUMENT_NOT_FOUND', 'no')),
        ).toBe('El documento «informe.pdf» ya no existe.')
        expect(
            downloadErrorMessage(document, new ApiError(502, 'DOCUMENT_UNREADABLE', 'no')),
        ).toBe('El archivo «informe.pdf» no está disponible en el almacenamiento.')
        expect(downloadErrorMessage(document, new ApiError(500, 'OTRO', 'no'))).toBe(
            'No se pudo descargar «informe.pdf». Inténtalo nuevamente.',
        )
        expect(downloadErrorMessage(document, new Error('x'))).toBe(
            'No se pudo descargar «informe.pdf». Inténtalo nuevamente.',
        )
    })

    it('previewErrorMessage comparte los mismos casos con otro texto genérico', () => {
        expect(
            previewErrorMessage(document, new ApiError(404, 'DOCUMENT_NOT_FOUND', 'no')),
        ).toBe('El documento «informe.pdf» ya no existe.')
        expect(
            previewErrorMessage(document, new ApiError(502, 'DOCUMENT_UNREADABLE', 'no')),
        ).toBe('El archivo «informe.pdf» no está disponible en el almacenamiento.')
        expect(previewErrorMessage(document, new Error('x'))).toBe(
            'No se pudo cargar la vista previa de «informe.pdf». Inténtalo nuevamente.',
        )
        expect(DOCX_PREVIEW_UNREADABLE).toContain('DOCX')
    })

    it('detecta DOCUMENT_IN_USE y DOCUMENT_GONE', () => {
        const inUse = new ApiError(409, 'DOCUMENT_IN_USE', 'En uso')
        expect(isDocumentInUse(inUse)).toBe(true)
        expect(isDocumentInUse(new Error('x'))).toBe(false)
        expect(isDocumentGone(new ApiError(404, 'DOCUMENT_NOT_FOUND', 'no'))).toBe(true)
        expect(isDocumentGone(inUse)).toBe(false)
    })

    it('deleteErrorReason prioriza el mensaje del backend en 409 y red', () => {
        expect(deleteErrorReason(new ApiError(409, 'DOCUMENT_IN_USE', 'Tiene generaciones'))).toBe(
            'Tiene generaciones',
        )
        expect(
            deleteErrorReason(new ApiError(0, 'NETWORK_ERROR', 'No se pudo conectar con el servidor.')),
        ).toBe('No se pudo conectar con el servidor.')
        expect(deleteErrorReason(new ApiError(500, 'OTRO', 'detalle'))).toBe(
            'No se pudo eliminar. Inténtalo nuevamente.',
        )
        expect(deleteErrorReason(new Error('x'))).toBe(
            'No se pudo eliminar. Inténtalo nuevamente.',
        )
    })
})
