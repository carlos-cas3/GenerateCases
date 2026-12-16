import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { Generation } from '../types'

const { getGenerationMock } = vi.hoisted(() => ({ getGenerationMock: vi.fn() }))
vi.mock('../services/generationService', () => ({
    generationService: { getGeneration: getGenerationMock },
}))

import { useExecutionProgress } from './useExecutionProgress'

const generation = (status: Generation['status']): Generation => ({
    id: 'g1',
    documentId: 'd1',
    documentName: 'informe.pdf',
    createdAt: '2026-01-01T00:00:00Z',
    status,
    semanticGrouping: true,
    stages: [{ id: 'p1', title: 'Segmentación', status: 'completed' }],
})

describe('useExecutionProgress', () => {
    beforeEach(() => {
        getGenerationMock.mockReset()
    })

    it('sin id no consulta y expone estado vacío', () => {
        const { result } = renderHook(() => useExecutionProgress(null))
        expect(getGenerationMock).not.toHaveBeenCalled()
        expect(result.current.generation).toBeNull()
        expect(result.current.stages).toEqual([])
        expect(result.current.status).toBeUndefined()
        expect(result.current.isLoading).toBe(false)
    })

    it('sigue una generación activa y expone etapas y estado', async () => {
        getGenerationMock.mockResolvedValue(generation('in_progress'))
        const { result, unmount } = renderHook(() => useExecutionProgress('g1'))
        await waitFor(() => expect(result.current.status).toBe('in_progress'))
        expect(result.current.stages).toHaveLength(1)
        expect(result.current.error).toBeUndefined()
        unmount()
    })

    it('se detiene cuando la generación ya terminó', async () => {
        getGenerationMock.mockResolvedValue(generation('completed'))
        const { result } = renderHook(() => useExecutionProgress('g1'))
        await waitFor(() => expect(result.current.status).toBe('completed'))
        expect(result.current.isReconnecting).toBe(false)
    })

    it('avisa onGone cuando la generación no existe o el id es inválido', async () => {
        getGenerationMock.mockRejectedValueOnce(
            new ApiError(404, 'GENERATION_NOT_FOUND', 'no existe'),
        )
        const onGone = vi.fn()
        const first = renderHook(() => useExecutionProgress('g1', onGone))
        await waitFor(() => expect(onGone).toHaveBeenCalledWith('La generación ya no existe.'))
        expect(first.result.current.error).toBeUndefined()

        getGenerationMock.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_ERROR', 'inválido'))
        const second = renderHook(() => useExecutionProgress('g1', onGone))
        await waitFor(() =>
            expect(onGone).toHaveBeenCalledWith('El enlace de la generación no es válido.'),
        )
        expect(second.result.current.error).toBeUndefined()
    })

    it('muestra error genérico sin invocar onGone en fallos no relacionados', async () => {
        getGenerationMock.mockRejectedValue(new ApiError(400, 'OTRO', 'error'))
        const onGone = vi.fn()
        const { result } = renderHook(() => useExecutionProgress('g1', onGone))
        await waitFor(() =>
            expect(result.current.error).toBe('No se pudo consultar el progreso de la generación.'),
        )
        expect(onGone).not.toHaveBeenCalled()
    })
})
