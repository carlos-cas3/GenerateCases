import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { Generation } from '@/features/generation/types'

const { listGenerationsMock, deleteGenerationMock, delayMock, buildMockDownloadMock } =
    vi.hoisted(() => ({
        listGenerationsMock: vi.fn(),
        deleteGenerationMock: vi.fn(),
        delayMock: vi.fn(),
        buildMockDownloadMock: vi.fn(),
    }))

vi.mock('@/features/generation', () => ({
    generationService: {
        listGenerations: listGenerationsMock,
        deleteGeneration: deleteGenerationMock,
    },
}))
vi.mock('@/shared/utils/delay', () => ({ delay: delayMock }))
vi.mock('../mocks/downloadMocks', () => ({ buildMockDownload: buildMockDownloadMock }))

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
        delayMock.mockReset()
        buildMockDownloadMock.mockReset()
        delayMock.mockResolvedValue(undefined)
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

    it('downloadExecutions espera la latencia simulada y arma el archivo con los ids pedidos', async () => {
        listGenerationsMock.mockResolvedValue({ items: [generation('g1'), generation('g2')], total: 2 })
        const downloaded = { blob: new Blob(['x']), fileName: 'g2.zip' }
        buildMockDownloadMock.mockReturnValue(downloaded)
        const result = await historyService.downloadExecutions(['g2', 'no-existe'])
        expect(delayMock).toHaveBeenCalledWith(600)
        expect(buildMockDownloadMock).toHaveBeenCalledTimes(1)
        const [records] = buildMockDownloadMock.mock.calls[0]
        expect(records.map((r: { id: string }) => r.id)).toEqual(['g2'])
        expect(result).toBe(downloaded)
    })

    it('downloadExecutions falla si no encuentra ninguna generación', async () => {
        listGenerationsMock.mockResolvedValue({ items: [generation('g1')], total: 1 })
        await expect(historyService.downloadExecutions(['otra'])).rejects.toThrow(
            'No se encontraron generaciones para descargar.',
        )
        expect(buildMockDownloadMock).not.toHaveBeenCalled()
    })
})
