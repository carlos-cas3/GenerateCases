import { afterEach, describe, expect, it, vi } from 'vitest'
import { sha256Hex } from './fileChecksum'

const HOLA = 'b221d9dbb083a7f33428d7c2a3c3198ae925614d70210e28716ccaa7cd4ddb79'

afterEach(() => vi.unstubAllGlobals())

describe('sha256Hex', () => {
    it('devuelve el SHA-256 en hexadecimal y depende solo de los bytes', async () => {
        await expect(sha256Hex(new File(['hola'], 'a.txt'))).resolves.toBe(HOLA)
        await expect(sha256Hex(new File(['hola'], 'otro.pdf'))).resolves.toBe(HOLA)
        const other = await sha256Hex(new File(['hola '], 'a.txt'))
        expect(other).toMatch(/^[0-9a-f]{64}$/)
        expect(other).not.toBe(HOLA)
    })

    it('devuelve null sin Web Crypto', async () => {
        vi.stubGlobal('crypto', {})
        await expect(sha256Hex(new File(['hola'], 'a.txt'))).resolves.toBeNull()
    })

    it('devuelve null si falla la lectura o el cálculo', async () => {
        const unreadable = new File(['hola'], 'a.txt')
        unreadable.arrayBuffer = () => Promise.reject(new Error('lectura'))
        await expect(sha256Hex(unreadable)).resolves.toBeNull()

        vi.stubGlobal('crypto', { subtle: { digest: () => Promise.reject(new Error('digest')) } })
        await expect(sha256Hex(new File(['hola'], 'a.txt'))).resolves.toBeNull()
    })
})
