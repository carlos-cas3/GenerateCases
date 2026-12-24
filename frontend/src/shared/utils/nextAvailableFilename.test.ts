import { describe, expect, it } from 'vitest'
import { nextAvailableFilename } from './nextAvailableFilename'

describe('nextAvailableFilename', () => {
    it.each([
        ['lista vacía', 'informe.pdf', [], 'informe.pdf'],
        ['nombre libre', 'informe.pdf', ['otro.pdf', 'informe.docx'], 'informe.pdf'],
        ['una colisión', 'informe.pdf', ['informe.pdf'], 'informe (1).pdf'],
        ['varias colisiones', 'informe.pdf', ['informe.pdf', 'informe (1).pdf'], 'informe (2).pdf'],
        ['hueco intermedio', 'informe.pdf', ['informe.pdf', 'informe (2).pdf'], 'informe (1).pdf'],
        ['extensión tras el último punto', 'acta.v2.docx', ['acta.v2.docx'], 'acta.v2 (1).docx'],
        ['sin extensión', 'notas', ['notas'], 'notas (1)'],
        ['punto inicial', '.notas', ['.notas'], '.notas (1)'],
        ['mayúsculas: no colisiona', 'historia.pdf', ['Historia.PDF'], 'historia.pdf'],
        ['mayúsculas: misma forma colisiona', 'Historia.PDF', ['Historia.PDF', 'Historia (1).PDF'], 'Historia (2).PDF'],
        ['espacios en los extremos', 'informe.pdf', [' informe.pdf '], 'informe (1).pdf'],
        ['acentos: no colisiona', 'actá.pdf', ['acta.pdf'], 'actá.pdf'],
        ['sufijo propio', 'informe (1).pdf', ['informe (1).pdf'], 'informe (1) (1).pdf'],
    ])('%s: «%s»', (_, name, existing, expected) => {
        expect(nextAvailableFilename(name, existing)).toBe(expected)
    })

    it('acepta cualquier iterable y no muta los existentes', () => {
        const existing = Object.freeze(['a.txt', 'a (1).txt'])
        expect(nextAvailableFilename('a.txt', existing)).toBe('a (2).txt')
        expect(nextAvailableFilename('a.txt', new Set(existing))).toBe('a (2).txt')
        expect(existing).toEqual(['a.txt', 'a (1).txt'])
    })
})
