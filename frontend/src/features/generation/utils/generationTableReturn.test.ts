import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GenerationTableContext } from './generationTableContext'
import { clearTableReturn, peekTableReturn, saveTableReturn, TABLE_RETURN_KEY } from './generationTableReturn'

const context: GenerationTableContext = {
    rows: Array.from({ length: 12 }, (_, index) => ({
        id: `g${index + 1}`,
        documentName: `g${index + 1}.pdf`,
        createdAt: '2026-01-15T10:30:00Z',
    })),
    filters: { query: 'g', status: 'completed' },
    pageSize: 5,
    page: 0,
}
const saved = { filters: context.filters, pageSize: 5, page: 1, highlightId: 'g7' }

describe('generationTableReturn', () => {
    beforeEach(() => sessionStorage.clear())
    afterEach(() => vi.restoreAllMocks())

    it('guarda la vista con la página de la fila actual, la lee sin borrarla y la borra', () => {
        expect(peekTableReturn()).toBeUndefined()
        saveTableReturn(context, 'g7')
        expect(JSON.parse(sessionStorage.getItem(TABLE_RETURN_KEY) as string)).toEqual(saved)
        expect(peekTableReturn()).toEqual(saved)
        expect(peekTableReturn()).toEqual(saved)

        clearTableReturn()
        clearTableReturn()
        expect(peekTableReturn()).toBeUndefined()
    })

    it.each([
        ['JSON corrupto', '{'],
        ['otra forma', '"texto"'],
        ['sin filtros', JSON.stringify({ ...saved, filters: null })],
        ['sin fila', JSON.stringify({ ...saved, highlightId: undefined })],
    ])('ignora una vuelta con %s', (_name, value) => {
        sessionStorage.setItem(TABLE_RETURN_KEY, value)
        expect(peekTableReturn()).toBeUndefined()
    })

    it('no propaga los fallos de sessionStorage', () => {
        const fail = () => {
            throw new DOMException('bloqueado', 'SecurityError')
        }
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(fail)
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(fail)
        vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(fail)

        expect(() => saveTableReturn(context, 'g7')).not.toThrow()
        expect(peekTableReturn()).toBeUndefined()
        expect(() => clearTableReturn()).not.toThrow()
    })
})
