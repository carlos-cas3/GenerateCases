import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { ExecutionRecord } from '../types'

const { listExecutionsMock, deleteExecutionsMock } = vi.hoisted(() => ({
    listExecutionsMock: vi.fn(),
    deleteExecutionsMock: vi.fn(),
}))
vi.mock('../services/historyService', () => ({
    historyService: {
        listExecutions: listExecutionsMock,
        deleteExecutions: deleteExecutionsMock,
    },
}))

import { useExecutions } from './useExecutions'

const record = (id: string): ExecutionRecord => ({
    id,
    documentName: `${id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
})

describe('useExecutions', () => {
    beforeEach(() => {
        listExecutionsMock.mockReset()
        deleteExecutionsMock.mockReset()
    })

    it('carga las ejecuciones y elimina en servicio y en memoria', async () => {
        listExecutionsMock.mockResolvedValue({ records: [record('a'), record('b'), record('c')], total: 145 })
        const { result } = renderHook(() => useExecutions())
        await waitFor(() => expect(result.current.records).toHaveLength(3))
        expect(listExecutionsMock).toHaveBeenCalledTimes(1)
        expect(result.current.total).toBe(145)

        deleteExecutionsMock.mockResolvedValue({ deletedIds: ['a', 'c'], failures: [] })
        await act(async () => {
            await expect(result.current.remove([record('a'), record('c')])).resolves.toEqual({
                deletedIds: ['a', 'c'],
                failures: [],
            })
        })
        expect(deleteExecutionsMock).toHaveBeenCalledWith(['a', 'c'])
        expect(result.current.records.map((r) => r.id)).toEqual(['b'])
        expect(result.current.total).toBe(143)
    })

    it('al eliminar, el total no baja de 0', async () => {
        listExecutionsMock.mockResolvedValue({ records: [record('a'), record('b')], total: 1 })
        const { result } = renderHook(() => useExecutions())
        await waitFor(() => expect(result.current.records).toHaveLength(2))
        deleteExecutionsMock.mockResolvedValue({ deletedIds: ['a', 'b'], failures: [] })
        await act(async () => {
            await result.current.remove([record('a'), record('b')])
        })
        expect(result.current.total).toBe(0)
    })

    it('con fallo parcial quita solo las borradas y devuelve las fallidas con su registro', async () => {
        listExecutionsMock.mockResolvedValue({ records: [record('a'), record('b'), record('c')], total: 3 })
        const { result } = renderHook(() => useExecutions())
        await waitFor(() => expect(result.current.records).toHaveLength(3))
        const error = new Error('boom')
        deleteExecutionsMock.mockResolvedValue({ deletedIds: ['a'], failures: [{ id: 'b', error }] })
        await act(async () => {
            await expect(result.current.remove([record('a'), record('b')])).resolves.toEqual({
                deletedIds: ['a'],
                failures: [{ record: record('b'), error }],
            })
        })
        expect(result.current.records.map((r) => r.id)).toEqual(['b', 'c'])
        expect(result.current.total).toBe(2)
    })

    it('propaga el fallo al eliminar sin tocar la lista local', async () => {
        listExecutionsMock.mockResolvedValue({ records: [record('a')], total: 1 })
        const { result } = renderHook(() => useExecutions())
        await waitFor(() => expect(result.current.records).toHaveLength(1))
        deleteExecutionsMock.mockRejectedValue(new Error('boom'))
        await act(async () => {
            await expect(result.current.remove([record('a')])).rejects.toThrow('boom')
        })
        expect(result.current.records.map((r) => r.id)).toEqual(['a'])
        expect(result.current.total).toBe(1)
    })

    it('expone el mensaje de error de carga', async () => {
        listExecutionsMock.mockRejectedValue(new ApiError(500, 'E', 'x'))
        const { result } = renderHook(() => useExecutions())
        await waitFor(() =>
            expect(result.current.error).toBe(
                'No se pudieron cargar los resultados. Inténtalo nuevamente.',
            ),
        )
    })
})
