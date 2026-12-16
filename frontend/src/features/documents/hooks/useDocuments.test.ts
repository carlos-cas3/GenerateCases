import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { DocumentPage, DocumentRecord } from '../types'

const { listDocumentsMock, deleteDocumentMock } = vi.hoisted(() => ({
    listDocumentsMock: vi.fn(),
    deleteDocumentMock: vi.fn(),
}))
vi.mock('../services/documentsService', () => ({
    documentsService: {
        listDocuments: listDocumentsMock,
        deleteDocument: deleteDocumentMock,
    },
}))

import { useDocuments } from './useDocuments'

const doc = (id: string): DocumentRecord => ({
    id,
    filename: `${id}.pdf`,
    fileType: 'pdf',
    sizeBytes: 1,
    checksum: 'x',
    uploadedAt: '2026-01-01T00:00:00Z',
})

describe('useDocuments', () => {
    beforeEach(() => {
        listDocumentsMock.mockReset()
        deleteDocumentMock.mockReset()
    })

    it('carga la primera página de 100 documentos', async () => {
        const page: DocumentPage = { items: [doc('a'), doc('b')], total: 2 }
        listDocumentsMock.mockResolvedValue(page)
        const { result } = renderHook(() => useDocuments())
        await waitFor(() => expect(result.current.documents).toHaveLength(2))
        expect(result.current.total).toBe(2)
        expect(result.current.isLoading).toBe(false)
        expect(listDocumentsMock).toHaveBeenCalledWith(100, 0, expect.any(AbortSignal))
        expect(result.current.error).toBeUndefined()
    })

    it('expone el error de carga', async () => {
        listDocumentsMock.mockRejectedValue(new ApiError(500, 'E', 'x'))
        const { result } = renderHook(() => useDocuments())
        await waitFor(() =>
            expect(result.current.error).toBe(
                'No se pudieron cargar los documentos. Inténtalo nuevamente.',
            ),
        )
    })

    it('removeDocuments trata 404 como eliminado, agrupa fallos y recarga la lista', async () => {
        listDocumentsMock.mockResolvedValue({ items: [doc('a'), doc('b'), doc('c')], total: 3 })
        const { result } = renderHook(() => useDocuments())
        await waitFor(() => expect(result.current.documents).toHaveLength(3))

        const inUse = new ApiError(409, 'DOCUMENT_IN_USE', 'en uso')
        deleteDocumentMock.mockImplementation((id: string) => {
            if (id === 'a') return Promise.resolve(undefined)
            if (id === 'b') return Promise.reject(new ApiError(404, 'DOCUMENT_NOT_FOUND', 'no'))
            return Promise.reject(inUse)
        })
        listDocumentsMock.mockResolvedValue({ items: [doc('c')], total: 1 })
        let outcome: Awaited<ReturnType<typeof result.current.removeDocuments>> | undefined
        await act(async () => {
            outcome = await result.current.removeDocuments([doc('a'), doc('b'), doc('c')])
        })
        expect(outcome?.deletedIds).toEqual(['a', 'b'])
        expect(outcome?.failed).toEqual([{ document: doc('c'), error: inUse }])
        expect(result.current.documents.map((document) => document.id)).toEqual(['c'])
        expect(result.current.total).toBe(1)
        expect(listDocumentsMock).toHaveBeenCalledTimes(2)
    })

    it('removeDocuments informa fallos no ApiError y no muta si no borró nada', async () => {
        listDocumentsMock.mockResolvedValue({ items: [doc('a')], total: 1 })
        const { result } = renderHook(() => useDocuments())
        await waitFor(() => expect(result.current.documents).toHaveLength(1))
        const error = new Error('red')
        deleteDocumentMock.mockRejectedValue(error)
        let outcome: Awaited<ReturnType<typeof result.current.removeDocuments>> | undefined
        await act(async () => {
            outcome = await result.current.removeDocuments([doc('a')])
        })
        expect(outcome?.deletedIds).toEqual([])
        expect(outcome?.failed).toEqual([{ document: doc('a'), error }])
        expect(result.current.documents.map((document) => document.id)).toEqual(['a'])
    })
})
