import { afterEach, describe, expect, it, vi } from 'vitest'
import { delay } from './delay'
import { formatDateTime } from './formatDateTime'
import { formatFileSize } from './formatFileSize'
import { placeholderKeys, withListKeys } from './listKeys'
import { saveBlob } from './saveBlob'
import { MATCH_RANK, getMatchRank, normalize } from './textSearch'

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

describe('textSearch', () => {
    it('normalize quita tildes, pasa a minúsculas y recorta', () => {
        expect(normalize('  Información ÁRBOL  ')).toBe('informacion arbol')
        expect(MATCH_RANK).toEqual({ prefix: 0, partial: 1 })
    })

    it('getMatchRank distingue prefijo, coincidencia parcial y nula', () => {
        expect(getMatchRank('Informe final.pdf', 'informe')).toBe(MATCH_RANK.prefix)
        expect(getMatchRank('Informe final.pdf', 'final')).toBe(MATCH_RANK.partial)
        expect(getMatchRank('Informe final.pdf', 'zzz')).toBeNull()
    })
})

describe('formato y claves de lista', () => {
    it('formatFileSize usa KB redondeado y MB con un decimal', () => {
        expect(formatFileSize(0)).toBe('1 KB')
        expect(formatFileSize(48 * 1024)).toBe('48 KB')
        expect(formatFileSize(1024 * 1024)).toBe('1.0 MB')
        expect(formatFileSize(1024 * 1024 * 1.5)).toBe('1.5 MB')
    })

    it('formatDateTime devuelve un texto legible con el año', () => {
        const formatted = formatDateTime('2026-10-16T04:42:00Z')
        expect(formatted).toContain('2026')
        expect(formatDateTime(new Date('2026-10-16T04:42:00Z'))).toBe(formatted)
    })

    it('withListKeys y placeholderKeys derivan claves estables por posición', () => {
        expect(withListKeys(['a', 'b'])).toEqual([
            { key: 'item-0', item: 'a' },
            { key: 'item-1', item: 'b' },
        ])
        expect(withListKeys([1], 'fila')).toEqual([{ key: 'fila-0', item: 1 }])
        expect(placeholderKeys(2)).toEqual(['placeholder-0', 'placeholder-1'])
        expect(placeholderKeys(1, 'p')).toEqual(['p-0'])
    })
})

describe('delay y saveBlob', () => {
    it('delay resuelve tras el tiempo indicado', async () => {
        vi.useFakeTimers()
        const pending = delay(100)
        let resolved = false
        void pending.then(() => {
            resolved = true
        })
        await Promise.resolve()
        expect(resolved).toBe(false)
        await vi.advanceTimersByTimeAsync(100)
        await pending
        expect(resolved).toBe(true)
    })

    it('saveBlob crea un enlace temporal, lo pulsa y libera la URL luego de un segundo', () => {
        vi.useFakeTimers()
        const createUrl = vi
            .spyOn(URL, 'createObjectURL')
            .mockReturnValue('blob:url-temporal' as never)
        const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
        const realCreate = document.createElement.bind(document)
        const anchors: HTMLAnchorElement[] = []
        vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
            const element = realCreate(tag)
            if (tag === 'a') anchors.push(element as HTMLAnchorElement)
            return element
        }) as typeof document.createElement)
        const click = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {})

        const blob = new Blob(['contenido'])
        saveBlob(blob, 'archivo.txt')

        expect(createUrl).toHaveBeenCalledWith(blob)
        expect(anchors).toHaveLength(1)
        const anchor = anchors[0]
        expect(anchor.getAttribute('href')).toBe('blob:url-temporal')
        expect(anchor.getAttribute('download')).toBe('archivo.txt')
        expect(anchor.style.display).toBe('none')
        expect(click).toHaveBeenCalledTimes(1)
        expect(document.body.contains(anchor)).toBe(false)
        expect(revokeUrl).not.toHaveBeenCalled()

        vi.advanceTimersByTime(1000)
        expect(revokeUrl).toHaveBeenCalledWith('blob:url-temporal')
    })
})
