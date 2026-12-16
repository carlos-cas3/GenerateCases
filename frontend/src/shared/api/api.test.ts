import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, isAbortError, isApiError } from './ApiError'
import { clearAccessToken, getAccessToken, setAccessToken } from './accessToken'
import {
    API_PREFIX,
    probeAccess,
    request,
    requestBlob,
    setUnauthorizedHandler,
    uploadFormData,
} from './http'

type FakeResponse = Response & { __blob?: () => Promise<Blob> }

const response = (
    status: number,
    body?: unknown,
    { text, blob }: { text?: string; blob?: () => Promise<Blob> } = {},
): FakeResponse => {
    const ok = status >= 200 && status < 300
    const raw =
        text !== undefined
            ? text
            : body === undefined
              ? ''
              : typeof body === 'string'
                ? body
                : JSON.stringify(body)
    const fake = {
        ok,
        status,
        text: async () => raw,
        blob: blob ?? (async () => new Blob(['binario'])),
    }
    return fake as unknown as FakeResponse
}

const fetchMock = vi.fn()

const errorBody = (code: string, message: string, details?: unknown) => ({
    error: { code, message, ...(details !== undefined ? { details } : {}) },
})

describe('ApiError y errores del cliente', () => {
    it('expone status, code, details y distingue transitorios', () => {
        const error = new ApiError(500, 'E', 'mensaje', { campo: 'x' })
        expect(error.name).toBe('ApiError')
        expect(error.status).toBe(500)
        expect(error.code).toBe('E')
        expect(error.message).toBe('mensaje')
        expect(error.details).toEqual({ campo: 'x' })
        expect(error.isTransient).toBe(true)
        expect(new ApiError(0, 'NETWORK_ERROR', 'red').isTransient).toBe(true)
        expect(new ApiError(404, 'NOT_FOUND', 'no').isTransient).toBe(false)
        expect(isApiError(error)).toBe(true)
        expect(isApiError(new Error('x'))).toBe(false)
    })

    it('isAbortError solo reconoce DOMException AbortError', () => {
        expect(isAbortError(new DOMException('abortada', 'AbortError'))).toBe(true)
        expect(isAbortError(new DOMException('otra', 'OtherError'))).toBe(false)
        expect(isAbortError(new Error('x'))).toBe(false)
    })
})

describe('accessToken', () => {
    beforeEach(() => {
        clearAccessToken()
    })

    afterEach(() => {
        clearAccessToken()
        vi.restoreAllMocks()
    })

    it('guarda, lee y limpia la clave en localStorage', () => {
        expect(getAccessToken()).toBeNull()
        setAccessToken('tok-123')
        expect(getAccessToken()).toBe('tok-123')
        clearAccessToken()
        expect(getAccessToken()).toBeNull()
    })

    it('tolera localStorage no disponible', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('sin storage')
        })
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('sin storage')
        })
        vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
            throw new Error('sin storage')
        })
        expect(getAccessToken()).toBeNull()
        expect(() => setAccessToken('x')).not.toThrow()
        expect(() => clearAccessToken()).not.toThrow()
    })
})

describe('request', () => {
    beforeEach(() => {
        fetchMock.mockReset()
        vi.stubGlobal('fetch', fetchMock)
        clearAccessToken()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        clearAccessToken()
        vi.restoreAllMocks()
    })

    it('hace GET con la base de la API y cabecera Accept', async () => {
        fetchMock.mockResolvedValue(response(200, { items: [] }))
        await expect(request('/documents')).resolves.toEqual({ items: [] })
        const [url, init] = fetchMock.mock.calls[0]
        expect(url).toBe(`${API_PREFIX}/documents`)
        expect(init.method).toBe('GET')
        expect(init.body).toBeUndefined()
        const headers = init.headers as Headers
        expect(headers.get('Accept')).toBe('application/json')
        expect(headers.get('Authorization')).toBeNull()
    })

    it('envía token, Content-Type y cuerpo JSON en POST', async () => {
        setAccessToken('tok')
        fetchMock.mockResolvedValue(response(200, { ok: true }))
        await request('/generations', { method: 'POST', body: { a: 1 } })
        const init = fetchMock.mock.calls[0][1]
        expect(init.body).toBe('{"a":1}')
        const headers = init.headers as Headers
        expect(headers.get('Content-Type')).toBe('application/json')
        expect(headers.get('Authorization')).toBe('Bearer tok')
    })

    it('204 devuelve undefined y acepta respuestas en arreglo', async () => {
        fetchMock.mockResolvedValueOnce(response(204))
        await expect(request('/x', { method: 'DELETE' })).resolves.toBeUndefined()
        fetchMock.mockResolvedValueOnce(response(200, [1, 2]))
        await expect(request('/lista')).resolves.toEqual([1, 2])
    })

    it('rechaza respuestas que no son JSON de objeto o arreglo', async () => {
        fetchMock.mockResolvedValueOnce(response(200, undefined, { text: 'texto plano' }))
        const plain = await request('/x').catch((e: unknown) => e)
        expect(plain).toBeInstanceOf(ApiError)
        expect((plain as ApiError).code).toBe('UNEXPECTED_RESPONSE')
        expect((plain as ApiError).message).toContain('formato esperado')
        fetchMock.mockResolvedValueOnce(response(200, undefined, { text: '' }))
        await expect(request('/x')).rejects.toBeInstanceOf(ApiError)
    })

    it('traduce el cuerpo de error estructurado', async () => {
        fetchMock.mockResolvedValue(
            response(400, errorBody('VALIDATION_ERROR', 'Solicitud inválida', { f: 1 })),
        )
        const error = await request('/x').catch((e: unknown) => e)
        expect(error).toBeInstanceOf(ApiError)
        expect(error as ApiError).toMatchObject({
            status: 400,
            code: 'VALIDATION_ERROR',
            message: 'Solicitud inválida',
            details: { f: 1 },
        })
    })

    it('usa detail cuando el error no trae estructura {error}', async () => {
        fetchMock.mockResolvedValue(response(422, { detail: 'Campo requerido' }))
        const error = await request('/x').catch((e: unknown) => e)
        expect(error as ApiError).toMatchObject({
            status: 422,
            code: 'UNEXPECTED_RESPONSE',
            message: 'Campo requerido',
        })
    })

    it('genera mensaje genérico si el cuerpo del error no es JSON', async () => {
        fetchMock.mockResolvedValue(response(503, undefined, { text: 'servicio caído' }))
        const error = await request('/x').catch((e: unknown) => e)
        expect((error as ApiError).message).toBe(
            'Respuesta inesperada del servidor (HTTP 503).',
        )
    })

    it('traduce fallos de red y relanza AbortError sin envolver', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'))
        const network = await request('/x').catch((e: unknown) => e)
        expect(network as ApiError).toMatchObject({
            status: 0,
            code: 'NETWORK_ERROR',
            message: 'No se pudo conectar con el servidor.',
        })
        const abort = new DOMException('abortada', 'AbortError')
        fetchMock.mockRejectedValueOnce(abort)
        await expect(request('/x')).rejects.toBe(abort)
    })

    it('avisa al manejador global ante 401 UNAUTHORIZED con la misma clave y permite desregistrarlo', async () => {
        const handler = vi.fn()
        const dispose = setUnauthorizedHandler(handler)
        const other = vi.fn()
        const disposeOther = setUnauthorizedHandler(other)
        // Registrar otro reemplaza al anterior; desregistrar el viejo no lo borra.
        dispose()
        setAccessToken('tok-1')
        fetchMock.mockResolvedValue(response(401, errorBody('UNAUTHORIZED', 'Clave inválida')))
        await expect(request('/x')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
        expect(handler).not.toHaveBeenCalled()
        expect(other).toHaveBeenCalledTimes(1)
        disposeOther()
        fetchMock.mockClear()
        await expect(request('/x')).rejects.toBeInstanceOf(ApiError)
        expect(other).toHaveBeenCalledTimes(1)
    })

    it('no avisa al manejador si la clave cambió mientras la petición estaba en vuelo', async () => {
        const handler = vi.fn()
        const dispose = setUnauthorizedHandler(handler)
        setAccessToken('vieja')
        fetchMock.mockImplementation(async () => {
            setAccessToken('nueva')
            return response(401, errorBody('UNAUTHORIZED', 'Clave inválida'))
        })
        await expect(request('/x')).rejects.toMatchObject({ status: 401 })
        expect(handler).not.toHaveBeenCalled()
        dispose()
    })
})

describe('requestBlob', () => {
    beforeEach(() => {
        fetchMock.mockReset()
        vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('devuelve el blob con Accept */*', async () => {
        fetchMock.mockResolvedValue(response(200, undefined, { blob: async () => new Blob(['ok']) }))
        const blob = await requestBlob('/documents/1/download')
        expect(blob).toBeInstanceOf(Blob)
        expect((fetchMock.mock.calls[0][1].headers as Headers).get('Accept')).toBe('*/*')
    })

    it('traduce errores HTTP y fallos al leer el cuerpo', async () => {
        fetchMock.mockResolvedValueOnce(
            response(404, errorBody('DOCUMENT_NOT_FOUND', 'No existe')),
        )
        await expect(requestBlob('/x')).rejects.toMatchObject({ code: 'DOCUMENT_NOT_FOUND' })

        fetchMock.mockResolvedValueOnce(
            response(200, undefined, {
                blob: async () => {
                    throw new TypeError('cortada')
                },
            }),
        )
        const network = await requestBlob('/x').catch((e: unknown) => e)
        expect((network as ApiError).code).toBe('NETWORK_ERROR')

        const abort = new DOMException('abortada', 'AbortError')
        fetchMock.mockResolvedValueOnce(
            response(200, undefined, {
                blob: async () => {
                    throw abort
                },
            }),
        )
        await expect(requestBlob('/x')).rejects.toBe(abort)
    })
})

describe('uploadFormData', () => {
    beforeEach(() => {
        fetchMock.mockReset()
        vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('envía POST multipart sin Content-Type', async () => {
        fetchMock.mockResolvedValue(response(201, { id: 'doc-1' }))
        const form = new FormData()
        form.append('file', new File(['x'], 'a.txt'))
        await expect(uploadFormData('/documents', form)).resolves.toEqual({ id: 'doc-1' })
        const init = fetchMock.mock.calls[0][1]
        expect(init.method).toBe('POST')
        expect(init.body).toBe(form)
        const headers = init.headers as Headers
        expect(headers.get('Content-Type')).toBeNull()
        expect(headers.get('Accept')).toBe('application/json')
    })
})

describe('probeAccess', () => {
    beforeEach(() => {
        fetchMock.mockReset()
        vi.stubGlobal('fetch', fetchMock)
        clearAccessToken()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        clearAccessToken()
        vi.restoreAllMocks()
    })

    it('devuelve ok ante 200 y usa la clave candidata sin tocar la guardada', async () => {
        setAccessToken('guardada')
        fetchMock.mockResolvedValue(response(200))
        await expect(probeAccess('candidata')).resolves.toBe('ok')
        const [url, init] = fetchMock.mock.calls[0]
        expect(url).toBe(`${API_PREFIX}/documents?limit=1`)
        expect((init.headers as Headers).get('Authorization')).toBe('Bearer candidata')
        fetchMock.mockClear()
        await probeAccess(null)
        expect((fetchMock.mock.calls[0][1].headers as Headers).get('Authorization')).toBeNull()
    })

    it('devuelve unauthorized ante 401 e informa otros errores HTTP', async () => {
        fetchMock.mockResolvedValueOnce(response(401, { detail: 'sin token' }))
        await expect(probeAccess('bad')).resolves.toBe('unauthorized')
        fetchMock.mockResolvedValueOnce(response(403, errorBody('FORBIDDEN', 'Prohibido')))
        await expect(probeAccess('bad')).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' })
    })

    it('traduce fallos de red y relanza AbortError', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('fail'))
        const error = await probeAccess(null).catch((e: unknown) => e)
        expect((error as ApiError).code).toBe('NETWORK_ERROR')
        const abort = new DOMException('abortada', 'AbortError')
        fetchMock.mockRejectedValueOnce(abort)
        await expect(probeAccess(null)).rejects.toBe(abort)
    })
})
