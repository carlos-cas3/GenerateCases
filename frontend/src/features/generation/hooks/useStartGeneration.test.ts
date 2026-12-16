import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { Generation } from '../types'

const mocks = vi.hoisted(() => ({
    upload: vi.fn(),
    create: vi.fn(),
    listByDoc: vi.fn(),
    deleteDoc: vi.fn(),
}))

vi.mock('../services/generationService', () => ({
    generationService: {
        uploadDocument: mocks.upload,
        createGeneration: mocks.create,
        listByDocument: mocks.listByDoc,
    },
}))
vi.mock('../services/documentService', () => ({
    documentService: { deleteDocument: mocks.deleteDoc },
}))

import { useStartGeneration } from './useStartGeneration'

type Deferred<T> = {
    promise: Promise<T>
    resolve: (value: T) => void
    reject: (reason?: unknown) => void
}

const deferred = <T,>(): Deferred<T> => {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

const abortableUpload = (pending: Deferred<string>) => (_file: unknown, signal: AbortSignal) => {
    signal.addEventListener('abort', () =>
        pending.reject(new DOMException('abortada', 'AbortError')),
    )
    return pending.promise
}

const abortableCreate =
    (pending: Deferred<Generation>) =>
    (_id: unknown, _configuration: unknown, signal: AbortSignal) => {
        signal.addEventListener('abort', () =>
            pending.reject(new DOMException('abortada', 'AbortError')),
        )
        return pending.promise
    }

const file = new File(['contenido'], 'informe.txt', { type: 'text/plain' })
const input = { file, semanticGrouping: true }

const generation: Generation = {
    id: 'g1',
    documentId: 'doc-1',
    documentName: 'informe.txt',
    createdAt: '2026-01-01T00:00:00Z',
    status: 'pending',
    semanticGrouping: true,
    stages: [],
}

describe('useStartGeneration: flujo feliz y errores', () => {
    beforeEach(() => {
        mocks.upload.mockReset()
        mocks.create.mockReset()
        mocks.listByDoc.mockReset()
        mocks.deleteDoc.mockReset()
    })

    it('expone las fases uploading/creating y llama a onStarted al crear', async () => {
        const upload = deferred<string>()
        const create = deferred<Generation>()
        mocks.upload.mockReturnValue(upload.promise)
        mocks.create.mockReturnValue(create.promise)
        const onStarted = vi.fn()
        const { result } = renderHook(() => useStartGeneration(onStarted))

        let promise: Promise<Generation | null> = Promise.resolve(null)
        act(() => {
            promise = result.current.start(input)
        })
        expect(result.current.phase).toBe('uploading')
        expect(result.current.isCreating).toBe(true)

        await act(async () => {
            upload.resolve('doc-1')
            await Promise.resolve()
        })
        await waitFor(() => expect(result.current.phase).toBe('creating'))
        expect(mocks.create).toHaveBeenCalledWith(
            'doc-1',
            { semanticGrouping: true },
            expect.any(AbortSignal),
        )
        expect(result.current.isCreating).toBe(true)

        await act(async () => {
            create.resolve(generation)
            await promise
        })
        expect(onStarted).toHaveBeenCalledWith(generation)
        await expect(promise).resolves.toBe(generation)
        expect(result.current.phase).toBe('idle')
        expect(result.current.isCreating).toBe(false)
        expect(result.current.error).toBeUndefined()
        expect(result.current.notice).toBeUndefined()
    })

    it('traduce los códigos de error a mensajes visibles y limpia el error al reintentar', async () => {
        mocks.upload.mockResolvedValue('doc-1')
        const { result } = renderHook(() => useStartGeneration())
        const cases: [unknown, string][] = [
            [new ApiError(413, 'PAYLOAD_TOO_LARGE', 'x'), 'El archivo supera el límite de 20 MB.'],
            [
                new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'x'),
                'Tipo de archivo no soportado. Usa un archivo TXT, PDF o DOCX.',
            ],
            [
                new ApiError(404, 'DOCUMENT_NOT_FOUND', 'x'),
                'El documento subido ya no existe. Vuelve a seleccionarlo e inténtalo de nuevo.',
            ],
            [new ApiError(400, 'VALIDATION_ERROR', 'x'), 'La solicitud no es válida.'],
            [new ApiError(0, 'NETWORK_ERROR', 'x'), 'No se pudo conectar con el servidor.'],
            [new ApiError(500, 'OTRO', 'x'), 'Error del servidor. Inténtalo de nuevo.'],
            [new Error('raro'), 'No se pudo iniciar la generación. Inténtalo nuevamente.'],
        ]
        for (const [error, expected] of cases) {
            mocks.create.mockRejectedValueOnce(error)
            let outcome: Generation | null = generation
            await act(async () => {
                outcome = await result.current.start(input)
            })
            expect(outcome).toBeNull()
            expect(result.current.error).toBe(expected)
            expect(result.current.phase).toBe('idle')
        }
        mocks.create.mockResolvedValueOnce(generation)
        await act(async () => {
            await result.current.start(input)
        })
        expect(result.current.error).toBeUndefined()
    })

    it('ignora un segundo envío mientras el primero está en curso', async () => {
        const upload = deferred<string>()
        const create = deferred<Generation>()
        mocks.upload.mockReturnValue(upload.promise)
        mocks.create.mockReturnValue(create.promise)
        const onStarted = vi.fn()
        const { result } = renderHook(() => useStartGeneration(onStarted))
        let first: Promise<Generation | null> = Promise.resolve(null)
        let second: Promise<Generation | null> = Promise.resolve(null)
        act(() => {
            first = result.current.start(input)
            second = result.current.start(input)
        })
        await expect(second).resolves.toBeNull()
        expect(mocks.upload).toHaveBeenCalledTimes(1)
        await act(async () => {
            upload.resolve('doc-1')
            await Promise.resolve()
        })
        await act(async () => {
            create.resolve(generation)
            await first
        })
        await expect(first).resolves.toBe(generation)
    })
})

describe('useStartGeneration: cancelación y limpieza', () => {
    beforeEach(() => {
        mocks.upload.mockReset()
        mocks.create.mockReset()
        mocks.listByDoc.mockReset()
        mocks.deleteDoc.mockReset()
        mocks.listByDoc.mockResolvedValue([])
        mocks.deleteDoc.mockResolvedValue(undefined)
    })

    it('cancelar sin arranque en curso no hace nada y es idempotente', () => {
        const { result } = renderHook(() => useStartGeneration())
        act(() => {
            result.current.cancel()
        })
        expect(result.current.phase).toBe('idle')
        expect(result.current.notice).toBeUndefined()
    })

    it('cancelar durante la subida muestra aviso neutro y no intenta limpiar', async () => {
        const upload = deferred<string>()
        mocks.upload.mockImplementation(abortableUpload(upload))
        const { result } = renderHook(() => useStartGeneration())
        let promise: Promise<Generation | null> = Promise.resolve(null)
        act(() => {
            promise = result.current.start(input)
        })
        expect(result.current.phase).toBe('uploading')
        act(() => {
            result.current.cancel()
            result.current.cancel()
        })
        expect(result.current.phase).toBe('cancelling')
        await act(async () => {
            await promise
        })
        await expect(promise).resolves.toBeNull()
        expect(result.current.notice).toEqual({ severity: 'info', message: 'Carga cancelada.' })
        expect(mocks.listByDoc).not.toHaveBeenCalled()
        expect(result.current.phase).toBe('idle')
    })

    it('cancelar tras subir y borrar el documento avisa que no se guardó nada', async () => {
        const upload = deferred<string>()
        const create = deferred<Generation>()
        mocks.upload.mockResolvedValueOnce('doc-1')
        mocks.create.mockImplementation(abortableCreate(create))
        const { result } = renderHook(() => useStartGeneration())
        let promise: Promise<Generation | null> = Promise.resolve(null)
        act(() => {
            promise = result.current.start(input)
        })
        await waitFor(() => expect(result.current.phase).toBe('creating'))
        act(() => {
            result.current.cancel()
        })
        await act(async () => {
            await promise
        })
        await expect(promise).resolves.toBeNull()
        await waitFor(() =>
            expect(result.current.notice).toEqual({
                severity: 'info',
                message: 'Cancelada. No se guardó nada.',
            }),
        )
        expect(mocks.listByDoc).toHaveBeenCalledWith('doc-1')
        expect(mocks.deleteDoc).toHaveBeenCalledWith('doc-1')
        expect(upload.promise).toBeDefined()
        act(() => {
            result.current.dismissNotice()
        })
        expect(result.current.notice).toBeUndefined()
    })

    it('si la generación ya existía avisa con advertencia y llama a onRegisteredAfterCancel', async () => {
        mocks.upload.mockResolvedValue('doc-1')
        const create = deferred<Generation>()
        mocks.create.mockImplementation(abortableCreate(create))
        mocks.listByDoc.mockResolvedValue([generation])
        const onRegistered = vi.fn()
        const { result } = renderHook(() => useStartGeneration(undefined, onRegistered))
        let promise: Promise<Generation | null> = Promise.resolve(null)
        act(() => {
            promise = result.current.start(input)
        })
        await waitFor(() => expect(result.current.phase).toBe('creating'))
        act(() => {
            result.current.cancel()
            result.current.cancel()
        })
        await act(async () => {
            await promise
        })
        await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1))
        expect(result.current.notice).toEqual({
            severity: 'warning',
            message:
                'La ejecución ya se había registrado y continúa en el servidor; aparecerá en Recientes.',
        })
        expect(mocks.deleteDoc).not.toHaveBeenCalled()
    })

    it('trata DOCUMENT_IN_USE como generación ya registrada', async () => {
        mocks.upload.mockResolvedValue('doc-1')
        const create = deferred<Generation>()
        mocks.create.mockImplementation(abortableCreate(create))
        mocks.deleteDoc.mockRejectedValue(new ApiError(409, 'DOCUMENT_IN_USE', 'en uso'))
        const onRegistered = vi.fn()
        const { result } = renderHook(() => useStartGeneration(undefined, onRegistered))
        let promise: Promise<Generation | null> = Promise.resolve(null)
        act(() => {
            promise = result.current.start(input)
        })
        await waitFor(() => expect(result.current.phase).toBe('creating'))
        act(() => {
            result.current.cancel()
        })
        await act(async () => {
            await promise
        })
        await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1))
        expect(result.current.notice?.severity).toBe('warning')
    })

    it('avisa cuando la limpieza del documento falla', async () => {
        mocks.upload.mockResolvedValue('doc-1')
        const create = deferred<Generation>()
        mocks.create.mockImplementation(abortableCreate(create))
        mocks.deleteDoc.mockRejectedValue(new Error('red'))
        const { result } = renderHook(() => useStartGeneration())
        let promise: Promise<Generation | null> = Promise.resolve(null)
        act(() => {
            promise = result.current.start(input)
        })
        await waitFor(() => expect(result.current.phase).toBe('creating'))
        act(() => {
            result.current.cancel()
        })
        await act(async () => {
            await promise
        })
        await waitFor(() =>
            expect(result.current.notice).toEqual({
                severity: 'warning',
                message: 'Cancelada, pero no se pudo limpiar el documento.',
            }),
        )
    })

    it('si la creación resuelve después de cancelar, trata el arranque como cancelado', async () => {
        mocks.upload.mockResolvedValue('doc-1')
        const create = deferred<Generation>()
        mocks.create.mockReturnValue(create.promise)
        const onStarted = vi.fn()
        const { result } = renderHook(() => useStartGeneration(onStarted))
        let promise: Promise<Generation | null> = Promise.resolve(null)
        act(() => {
            promise = result.current.start(input)
        })
        await waitFor(() => expect(result.current.phase).toBe('creating'))
        act(() => {
            result.current.cancel()
        })
        await act(async () => {
            create.resolve(generation)
            await promise
        })
        await expect(promise).resolves.toBeNull()
        expect(onStarted).not.toHaveBeenCalled()
        await waitFor(() =>
            expect(result.current.notice?.message).toBe('Cancelada. No se guardó nada.'),
        )
    })
})
