import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    DEFAULT_PREFERENCES,
    mergePreferences,
    PREFERENCES_STORAGE_KEY,
    readPreferences,
    writePreference,
} from './preferences'
import { usePreference } from './usePreference'

const store = (value: unknown) =>
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(value))
const stored = () => JSON.parse(window.localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? 'null')

beforeEach(() => window.localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('preferences', () => {
    it('sin nada guardado devuelve los valores por defecto', () => {
        expect(readPreferences()).toEqual({ shortcutsEnabled: true })
        expect(readPreferences()).toEqual(DEFAULT_PREFERENCES)
    })

    it.each(['{no es json', 'null', '[]', '"texto"', '{"version":1}', '{"values":[false]}'])(
        'con contenido corrupto (%s) usa los valores por defecto',
        (raw) => {
            window.localStorage.setItem(PREFERENCES_STORAGE_KEY, raw)
            expect(readPreferences()).toEqual(DEFAULT_PREFERENCES)
        },
    )

    it('ignora claves desconocidas y valores de otro tipo', () => {
        store({ version: 1, values: { shortcutsEnabled: 'no', otra: 3 } })
        expect(readPreferences()).toEqual({ shortcutsEnabled: true })
    })

    it('un campo con tipo incorrecto no arrastra a los demás y admite preferencias nuevas', () => {
        const defaults = { shortcutsEnabled: true, confirmBeforeDelete: true, pageSize: 5 }
        expect(
            mergePreferences({ shortcutsEnabled: false, confirmBeforeDelete: 'x', pageSize: 10 }, defaults),
        ).toEqual({ shortcutsEnabled: false, confirmBeforeDelete: true, pageSize: 10 })
    })

    it('guarda, vuelve a leer y conserva el resto sin tocar la clave de acceso', () => {
        window.localStorage.setItem('testgen.access_token', 'secreta')
        store({ version: 1, values: { otra: 3 } })
        writePreference('shortcutsEnabled', false)
        expect(readPreferences()).toEqual({ shortcutsEnabled: false })
        expect(stored()).toEqual({ version: 1, values: { otra: 3, shortcutsEnabled: false } })
        expect(window.localStorage.getItem('testgen.access_token')).toBe('secreta')
        expect(window.localStorage.getItem(PREFERENCES_STORAGE_KEY)).not.toContain('secreta')
    })

    it('si localStorage falla no lanza y el hook conserva el valor en memoria', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('bloqueado')
        })
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('bloqueado')
        })
        const { result } = renderHook(() => usePreference('shortcutsEnabled'))
        expect(result.current[0]).toBe(true)
        act(() => result.current[1](false))
        expect(result.current[0]).toBe(false)
    })

    it('usePreference lee lo guardado y persiste el cambio', () => {
        store({ version: 1, values: { shortcutsEnabled: false } })
        const { result } = renderHook(() => usePreference('shortcutsEnabled'))
        expect(result.current[0]).toBe(false)
        act(() => result.current[1](true))
        expect(stored().values.shortcutsEnabled).toBe(true)
    })
})
