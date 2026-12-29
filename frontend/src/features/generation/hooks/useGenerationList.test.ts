import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { Generation, RecentExecution } from '../types'

const { listGenerationsMock, listRecentExecutionsMock } = vi.hoisted(() => ({
    listGenerationsMock: vi.fn(),
    listRecentExecutionsMock: vi.fn(),
}))
vi.mock('../services/generationService', () => ({
    generationService: {
        listGenerations: listGenerationsMock,
        listRecentExecutions: listRecentExecutionsMock,
    },
}))

import { LIST_LIMIT, useGenerationList } from './useGenerationList'
import { useRecentExecutions } from './useRecentExecutions'

const generation = (id: string, status: Generation['status']): Generation => ({
    id,
    documentId: 'd',
    documentName: `${id}.pdf`,
    createdAt: '2026-01-01T00:00:00Z',
    status,
    semanticGrouping: true,
    stages: [],
})

describe('useGenerationList', () => {
    beforeEach(() => {
        listGenerationsMock.mockReset()
        listRecentExecutionsMock.mockReset()
    })

    it('carga las generaciones con el límite del contrato y permite reload', async () => {
        listGenerationsMock.mockResolvedValue({ items: [generation('g1', 'completed')], total: 145 })
        const { result } = renderHook(() => useGenerationList())
        expect(LIST_LIMIT).toBe(100)
        expect(result.current.total).toBe(0)
        await waitFor(() => expect(result.current.generations).toHaveLength(1))
        expect(result.current.total).toBe(145)
        expect(listGenerationsMock).toHaveBeenCalledWith(100, expect.any(AbortSignal))
        expect(result.current.error).toBeUndefined()
        expect(result.current.isFetching).toBe(false)
        act(() => {
            result.current.reload()
        })
        await waitFor(() => expect(listGenerationsMock).toHaveBeenCalledTimes(2))
    })

    it('expone el error de carga', async () => {
        listGenerationsMock.mockRejectedValue(new ApiError(500, 'E', 'x'))
        const { result } = renderHook(() => useGenerationList())
        await waitFor(() =>
            expect(result.current.error).toBe('No se pudo cargar la lista de generaciones.'),
        )
    })
})

describe('useRecentExecutions', () => {
    beforeEach(() => {
        listRecentExecutionsMock.mockReset()
    })

    it('consulta con el límite pedido y expone las recientes', async () => {
        const recent: RecentExecution[] = [
            { id: 'r1', documentName: 'a.pdf', createdAt: '2026-01-01T00:00:00Z', status: 'pending' },
        ]
        listRecentExecutionsMock.mockResolvedValue(recent)
        const { result, unmount } = renderHook(() => useRecentExecutions(5))
        await waitFor(() => expect(result.current.executions).toEqual(recent))
        expect(listRecentExecutionsMock).toHaveBeenCalledWith(5, expect.any(AbortSignal))
        expect(result.current.isLoading).toBe(false)
        unmount()
    })

    it('sin ejecuciones activas no programa polling y con activas sí', async () => {
        const done: RecentExecution[] = [
            { id: 'r1', documentName: 'a.pdf', createdAt: '2026-01-01T00:00:00Z', status: 'completed' },
        ]
        listRecentExecutionsMock.mockResolvedValueOnce(done)
        const quiet = renderHook(() => useRecentExecutions(5))
        await waitFor(() => expect(quiet.result.current.executions).toEqual(done))
        expect(quiet.result.current.error).toBeUndefined()
        quiet.unmount()

        const active: RecentExecution[] = [
            { id: 'r2', documentName: 'b.pdf', createdAt: '2026-01-01T00:00:00Z', status: 'pending' },
        ]
        listRecentExecutionsMock.mockResolvedValue(active)
        const polling = renderHook(() => useRecentExecutions(5))
        await waitFor(() => expect(polling.result.current.executions).toEqual(active))
        polling.unmount()
    })

    it('muestra el error de carga', async () => {
        listRecentExecutionsMock.mockRejectedValue(new ApiError(400, 'OTRO', 'x'))
        const { result } = renderHook(() => useRecentExecutions(5))
        await waitFor(() =>
            expect(result.current.error).toBe('No se pudieron cargar las generaciones recientes.'),
        )
    })
})
