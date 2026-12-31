import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { PageDto } from './traceabilityDto'

const { requestMock } = vi.hoisted(() => ({ requestMock: vi.fn() }))

vi.mock('@/shared/api', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/shared/api')>()
    return { ...actual, request: requestMock }
})

import { MAX_PAGES, PAGE_LIMIT, TOO_MANY_PAGES, traceabilityService } from './traceabilityService'

const page = <T,>(items: T[], total: number): PageDto<T> => ({
    items,
    pagination: { limit: PAGE_LIMIT, offset: 0, total },
})

describe('traceabilityService', () => {
    beforeEach(() => {
        requestMock.mockReset()
    })

    it('getBundle pagina cada lista y devuelve el bundle completo', async () => {
        requestMock.mockImplementation((url: string) => {
            if (url.includes('/user-stories?limit=100&offset=0'))
                return Promise.resolve(page([{ id: 's1' }], 2))
            if (url.includes('/user-stories?limit=100&offset=100'))
                return Promise.resolve(page([{ id: 's2' }], 2))
            if (url.includes('/requirements')) return Promise.resolve(page([], 0))
            if (url.includes('/clusters')) return Promise.resolve({ items: [], unassigned_requirement_ids: [] })
            if (url.includes('/test-cases')) return Promise.resolve(page([], 0))
            if (url.includes('/traceability')) return Promise.resolve(page([], 0))
            return Promise.reject(new Error(`URL inesperada: ${url}`))
        })
        const signal = new AbortController().signal
        const bundle = await traceabilityService.getBundle('g/1', signal)
        expect(bundle.userStories.map((s) => s.id)).toEqual(['s1', 's2'])
        expect(bundle.requirements).toEqual([])
        expect(bundle.clusters).toEqual({ items: [], unassigned_requirement_ids: [] })
        expect(bundle.testCases).toEqual([])
        expect(bundle.traceability).toEqual([])
        expect(requestMock).toHaveBeenCalledWith(
            '/generations/g%2F1/user-stories?limit=100&offset=100',
            { signal },
        )
        const urls = requestMock.mock.calls.map(([url]) => url as string)
        expect(urls).toContain('/generations/g%2F1/clusters')
    })

    it('se detiene cuando una página llega vacía aunque el total sea mayor', async () => {
        requestMock.mockImplementation((url: string) => {
            if (url.includes('/user-stories')) return Promise.resolve(page([], 5))
            if (url.includes('/requirements')) return Promise.resolve(page([], 0))
            if (url.includes('/clusters')) return Promise.resolve({ items: [], unassigned_requirement_ids: [] })
            if (url.includes('/test-cases')) return Promise.resolve(page([], 0))
            return Promise.resolve(page([], 0))
        })
        const bundle = await traceabilityService.getBundle('g1')
        expect(bundle.userStories).toEqual([])
        const storyCalls = requestMock.mock.calls.filter(([url]) =>
            (url as string).includes('/user-stories'),
        )
        expect(storyCalls).toHaveLength(1)
    })

    it('si la respuesta no trae paginación usa la longitud acumulada', async () => {
        requestMock.mockImplementation((url: string) => {
            if (url.includes('/user-stories')) {
                return Promise.resolve({ items: [{ id: 's1' }] })
            }
            if (url.includes('/clusters')) return Promise.resolve({ items: [], unassigned_requirement_ids: [] })
            return Promise.resolve(page([], 0))
        })
        const bundle = await traceabilityService.getBundle('g1')
        expect(bundle.userStories.map((s) => s.id)).toEqual(['s1'])
    })

    it('lanza TOO_MANY_PAGES cuando supera el tope de páginas', async () => {
        requestMock.mockImplementation((url: string) => {
            if (url.includes('/user-stories')) return Promise.resolve(page([{ id: 's' }], 5000))
            if (url.includes('/clusters')) return Promise.resolve({ items: [], unassigned_requirement_ids: [] })
            return Promise.resolve(page([], 0))
        })
        const error = await traceabilityService.getBundle('g1').catch((e: unknown) => e)
        expect(error).toBeInstanceOf(ApiError)
        expect((error as ApiError).code).toBe(TOO_MANY_PAGES)
        expect((error as ApiError).status).toBe(200)
        expect((error as ApiError).message).toContain(String(MAX_PAGES * PAGE_LIMIT))
        const storyCalls = requestMock.mock.calls.filter(([url]) =>
            (url as string).includes('/user-stories'),
        )
        expect(storyCalls).toHaveLength(MAX_PAGES)
    })

    it('getTestCase consulta el detalle codificando ambos ids', async () => {
        requestMock.mockResolvedValue({ id: 't1' })
        const signal = new AbortController().signal
        await expect(traceabilityService.getTestCase('g/1', 't/2', signal)).resolves.toEqual({
            id: 't1',
        })
        expect(requestMock).toHaveBeenCalledWith('/generations/g%2F1/test-cases/t%2F2', { signal })
    })
})

it('getResults pide results-bundle una sola vez', async () => {
    requestMock.mockReset().mockResolvedValue({ generation_id: 'g/1' })
    const signal = new AbortController().signal
    await expect(traceabilityService.getResults('g/1', signal)).resolves.toEqual({ generation_id: 'g/1' })
    expect(requestMock.mock.calls).toEqual([['/generations/g%2F1/results-bundle', { signal }]])
})
