import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { Generation } from '@/features/generation/types'

const { listGenerationsMock, deleteGenerationMock, requestMock } = vi.hoisted(() => ({
    listGenerationsMock: vi.fn(),
    deleteGenerationMock: vi.fn(),
    requestMock: vi.fn(),
}))

vi.mock('@/features/generation', () => ({
    generationService: {
        listGenerations: listGenerationsMock,
        deleteGeneration: deleteGenerationMock,
    },
}))
vi.mock('@/shared/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/shared/api')>()),
    request: requestMock,
}))

import { historyService } from './historyService'

const generation = (id: string, partial: Partial<Generation> = {}): Generation => ({
    id,
    documentId: `doc-${id}`,
    documentName: `${id}.pdf`,
    createdAt: '2026-01-01T00:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
    summary: {
        userStoriesCount: 1,
        requirementsCount: 1,
        clustersCount: 1,
        testCasesCount: 1,
        testCasesFailedUnits: 0,
    },
    ...partial,
})

describe('historyService', () => {
    beforeEach(() => {
        listGenerationsMock.mockReset()
        deleteGenerationMock.mockReset()
        requestMock.mockReset()
    })

    it('listExecutions pide 100 generaciones y las mapea a registros con el total', async () => {
        listGenerationsMock.mockResolvedValue({ items: [generation('g1'), generation('g2')], total: 145 })
        const signal = new AbortController().signal
        const { records, total } = await historyService.listExecutions(signal)
        expect(listGenerationsMock).toHaveBeenCalledWith(100, signal)
        expect(records.map((r) => r.id)).toEqual(['g1', 'g2'])
        expect(total).toBe(145)
        expect(records[0]).toMatchObject({ huCount: 1, rfCount: 1, cpCount: 1 })
    })

    it('deleteExecutions elimina cada id', async () => {
        deleteGenerationMock.mockResolvedValue(undefined)
        await expect(historyService.deleteExecutions(['a', 'b'])).resolves.toEqual({
            deletedIds: ['a', 'b'],
            failures: [],
        })
        expect(deleteGenerationMock).toHaveBeenCalledTimes(2)
        expect(deleteGenerationMock).toHaveBeenCalledWith('a')
        expect(deleteGenerationMock).toHaveBeenCalledWith('b')
    })

    it('deleteExecutions no lanza si una falla y separa borradas de fallidas', async () => {
        const conflict = new ApiError(409, 'GENERATION_CONFLICT', 'x')
        const network = new Error('red')
        const errors: Record<string, Error> = {
            b: conflict,
            c: new ApiError(404, 'GENERATION_NOT_FOUND', 'x'),
            d: network,
        }
        deleteGenerationMock.mockImplementation((id: string) =>
            id in errors ? Promise.reject(errors[id]) : Promise.resolve(),
        )
        await expect(historyService.deleteExecutions(['a', 'b', 'c', 'd'])).resolves.toEqual({
            deletedIds: ['a', 'c'],
            failures: [
                { id: 'b', error: conflict },
                { id: 'd', error: network },
            ],
        })
    })

    it('getResultsBundle hace una sola petición al paquete de la generación', async () => {
        const bundle = { generation_id: 'g/1' }
        requestMock.mockResolvedValue(bundle)
        const { signal } = new AbortController()
        await expect(historyService.getResultsBundle('g/1', signal)).resolves.toBe(bundle)
        expect(requestMock).toHaveBeenCalledTimes(1)
        expect(requestMock).toHaveBeenCalledWith('/generations/g%2F1/results-bundle', { signal })
    })
})
