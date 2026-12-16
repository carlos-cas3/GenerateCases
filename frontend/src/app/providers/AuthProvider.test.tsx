import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'

const apiMocks = vi.hoisted(() => ({
    probeAccess: vi.fn(),
    getAccessToken: vi.fn(),
    setAccessToken: vi.fn(),
    clearAccessToken: vi.fn(),
    setUnauthorizedHandler: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/shared/api')>()
    return {
        ...actual,
        probeAccess: apiMocks.probeAccess,
        getAccessToken: apiMocks.getAccessToken,
        setAccessToken: apiMocks.setAccessToken,
        clearAccessToken: apiMocks.clearAccessToken,
        setUnauthorizedHandler: apiMocks.setUnauthorizedHandler,
    }
})

import { AuthProvider } from './AuthProvider'
import { useAuth } from './authContext'

const CONNECTION_ERROR =
    'No se pudo conectar con el servidor. Puede estar arrancando; reintenta en unos segundos.'

const renderAuth = () => renderHook(() => useAuth(), { wrapper: AuthProvider })

const signalOfLastProbe = () => {
    const call = apiMocks.probeAccess.mock.calls.at(-1)
    return (call?.[1] as { signal?: AbortSignal } | undefined)?.signal
}

describe('AuthProvider', () => {
    beforeEach(() => {
        apiMocks.probeAccess.mockReset()
        apiMocks.getAccessToken.mockReset()
        apiMocks.setAccessToken.mockReset()
        apiMocks.clearAccessToken.mockReset()
        apiMocks.setUnauthorizedHandler.mockReset()
        apiMocks.getAccessToken.mockReturnValue(null)
        apiMocks.setUnauthorizedHandler.mockReturnValue(vi.fn())
        apiMocks.probeAccess.mockResolvedValue('ok')
    })

    it('sin clave guardada y backend abierto pasa a disabled y aborta el sondeo al desmontar', async () => {
        const { result, unmount } = renderAuth()
        expect(result.current.status).toBe('checking')

        await waitFor(() => expect(result.current.status).toBe('disabled'))
        expect(result.current.notice).toBeNull()
        expect(result.current.hasToken).toBe(false)
        expect(apiMocks.probeAccess).toHaveBeenCalledTimes(1)
        expect(apiMocks.probeAccess.mock.calls[0]?.[0]).toBeNull()
        expect(signalOfLastProbe()).toBeInstanceOf(AbortSignal)
        expect(apiMocks.setUnauthorizedHandler).toHaveBeenCalledTimes(1)

        unmount()
        expect(signalOfLastProbe()?.aborted).toBe(true)
    })

    it('con clave guardada y backend que la acepta pasa a ready', async () => {
        apiMocks.getAccessToken.mockReturnValue('clave-ok')
        const { result } = renderAuth()

        await waitFor(() => expect(result.current.status).toBe('ready'))
        expect(result.current.hasToken).toBe(true)
        expect(result.current.notice).toBeNull()
        expect(apiMocks.probeAccess.mock.calls[0]?.[0]).toBe('clave-ok')
    })

    it('con clave guardada rechazada limpia el token y avisa expiración', async () => {
        apiMocks.getAccessToken.mockReturnValue('clave-vieja')
        apiMocks.probeAccess.mockResolvedValue('unauthorized')
        const { result } = renderAuth()

        await waitFor(() => expect(result.current.status).toBe('needs_token'))
        expect(result.current.notice).toBe('expired')
        expect(result.current.hasToken).toBe(false)
        expect(apiMocks.clearAccessToken).toHaveBeenCalled()
    })

    it('sin clave guardada y backend protegido avisa que se requiere clave', async () => {
        apiMocks.probeAccess.mockResolvedValue('unauthorized')
        const { result } = renderAuth()

        await waitFor(() => expect(result.current.status).toBe('needs_token'))
        expect(result.current.notice).toBe('required')
        expect(result.current.hasToken).toBe(false)
        expect(apiMocks.clearAccessToken).toHaveBeenCalled()
    })

    it('un fallo transitorio muestra error de conexión y retry relanza el sondeo', async () => {
        apiMocks.probeAccess.mockRejectedValueOnce(new ApiError(503, 'DOWN', 'Sin servicio'))
        const { result } = renderAuth()

        await waitFor(() => expect(result.current.connectionError).toBe(CONNECTION_ERROR))
        expect(result.current.status).toBe('checking')

        act(() => {
            result.current.retry()
        })
        expect(result.current.connectionError).toBeNull()
        expect(result.current.status).toBe('checking')

        await waitFor(() => expect(result.current.status).toBe('disabled'))
        expect(apiMocks.probeAccess).toHaveBeenCalledTimes(2)
    })

    it('un error no transitorio muestra el mensaje del backend', async () => {
        apiMocks.probeAccess.mockRejectedValue(
            new ApiError(400, 'VALIDATION_ERROR', 'Solicitud inválida'),
        )
        const { result } = renderAuth()

        await waitFor(() => expect(result.current.connectionError).toBe('Solicitud inválida'))
        expect(result.current.status).toBe('checking')
    })

    it('un error desconocido muestra el mensaje genérico de conexión', async () => {
        apiMocks.probeAccess.mockRejectedValue(new Error('boom'))
        const { result } = renderAuth()

        await waitFor(() => expect(result.current.connectionError).toBe(CONNECTION_ERROR))
    })

    it('ignora el aborto del sondeo sin mostrar error', async () => {
        apiMocks.probeAccess.mockRejectedValue(
            new DOMException('sondeo abortado', 'AbortError'),
        )
        const { result } = renderAuth()

        await act(async () => {
            await Promise.resolve()
        })
        expect(result.current.connectionError).toBeNull()
        expect(result.current.status).toBe('checking')
    })

    it('un 401 global limpia la sesión y pasa a needs_token con aviso de expiración', async () => {
        apiMocks.getAccessToken.mockReturnValue('clave-ok')
        const { result } = renderAuth()
        await waitFor(() => expect(result.current.status).toBe('ready'))

        const handler = apiMocks.setUnauthorizedHandler.mock.calls[0]?.[0] as () => void
        act(() => {
            handler()
        })

        expect(apiMocks.clearAccessToken).toHaveBeenCalled()
        expect(result.current.hasToken).toBe(false)
        expect(result.current.notice).toBe('expired')
        expect(result.current.status).toBe('needs_token')
    })

    it('signIn rechaza una clave vacía sin consultar al backend', async () => {
        const { result } = renderAuth()
        await waitFor(() => expect(result.current.status).toBe('disabled'))

        await expect(result.current.signIn('   ')).resolves.toBe('Escribe la clave de acceso.')
        expect(apiMocks.probeAccess).toHaveBeenCalledTimes(1)
    })

    it('signIn devuelve error cuando la clave no es válida', async () => {
        const { result } = renderAuth()
        await waitFor(() => expect(result.current.status).toBe('disabled'))

        apiMocks.probeAccess.mockResolvedValueOnce('unauthorized')
        await expect(result.current.signIn('mala')).resolves.toBe('Clave de acceso incorrecta.')
        expect(apiMocks.setAccessToken).not.toHaveBeenCalled()
    })

    it('signIn guarda la clave recortada y pasa a ready cuando es válida', async () => {
        const { result } = renderAuth()
        await waitFor(() => expect(result.current.status).toBe('disabled'))

        let message: string | null = 'pendiente'
        await act(async () => {
            message = await result.current.signIn('  clave-buena  ')
        })

        expect(message).toBeNull()
        expect(apiMocks.setAccessToken).toHaveBeenCalledWith('clave-buena')
        expect(result.current.status).toBe('ready')
        expect(result.current.hasToken).toBe(true)
        expect(result.current.notice).toBeNull()
    })

    it('signIn traduce los fallos de probeAccess a mensajes legibles', async () => {
        const { result } = renderAuth()
        await waitFor(() => expect(result.current.status).toBe('disabled'))

        apiMocks.probeAccess.mockRejectedValueOnce(new ApiError(502, 'DOWN', 'Sin servicio'))
        await expect(result.current.signIn('clave')).resolves.toBe(CONNECTION_ERROR)

        apiMocks.probeAccess.mockRejectedValueOnce(
            new ApiError(403, 'FORBIDDEN', 'Clave revocada'),
        )
        await expect(result.current.signIn('clave')).resolves.toBe('Clave revocada')
        expect(apiMocks.setAccessToken).not.toHaveBeenCalled()
    })

    it('signOut desde ready limpia el token y pide clave de nuevo', async () => {
        apiMocks.getAccessToken.mockReturnValue('clave-ok')
        const { result } = renderAuth()
        await waitFor(() => expect(result.current.status).toBe('ready'))

        act(() => {
            result.current.signOut()
        })

        expect(apiMocks.clearAccessToken).toHaveBeenCalled()
        expect(result.current.hasToken).toBe(false)
        expect(result.current.notice).toBe('required')
        expect(result.current.status).toBe('needs_token')
    })

    it('signOut con el acceso desactivado conserva el modo disabled', async () => {
        const { result } = renderAuth()
        await waitFor(() => expect(result.current.status).toBe('disabled'))

        act(() => {
            result.current.signOut()
        })

        expect(result.current.status).toBe('disabled')
        expect(result.current.notice).toBe('required')
        expect(result.current.hasToken).toBe(false)
    })

    it('useAuth lanza un error fuera de AuthProvider', () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        expect(() => renderHook(() => useAuth())).toThrow(
            'useAuth debe usarse dentro de <AuthProvider>.',
        )
        errorSpy.mockRestore()
    })
})
