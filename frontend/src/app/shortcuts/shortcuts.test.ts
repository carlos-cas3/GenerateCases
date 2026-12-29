import { afterEach, describe, expect, it } from 'vitest'
import { NAV_ITEMS } from '../navigation'
import { focusPageSearch, hasOpenModal, isEditableTarget, resolveShortcut, SHORTCUTS } from './shortcuts'

const press = (init: KeyboardEventInit) => new KeyboardEvent('keydown', { cancelable: true, ...init })
const resolve = (init: KeyboardEventInit) => resolveShortcut(press(init))?.id

const mount = (html: string) => {
    document.body.innerHTML = html
    return document.body.firstElementChild as HTMLElement
}

afterEach(() => {
    document.body.innerHTML = ''
})

describe('catálogo', () => {
    it('deriva la navegación de NAV_ITEMS y añade Ajustes en Alt+5', () => {
        const navigation = SHORTCUTS.filter(({ group }) => group === 'Navegación')
        expect(navigation.map(({ description }) => description)).toEqual([
            ...NAV_ITEMS.map(({ label }) => `Ir a ${label}`),
            'Ir a Ajustes',
        ])
        expect(navigation.map(({ keys }) => keys)).toEqual([1, 2, 3, 4, 5].map((n) => [['Alt', `${n}`]]))
        expect(navigation.map(({ action }) => action)).toEqual(
            ['/', '/generations', '/results', '/documents', '/settings'].map((to) => ({ type: 'navigate', to })),
        )
        expect(new Set(SHORTCUTS.map(({ id }) => id)).size).toBe(SHORTCUTS.length)
    })

    it('añade los atajos de «Vista» y «Tablas», que ejecuta la vista montada', () => {
        const added = SHORTCUTS.filter(({ group }) => group === 'Vista' || group === 'Tablas')
        expect(added.map(({ group, keys }) => [group, keys[0].join('+')])).toEqual([
            ['Vista', 'Alt+U'],
            ['Vista', 'Alt+A'],
            ['Vista', 'Alt+G'],
            ['Vista', 'Alt+6'],
            ['Vista', 'Alt+7'],
            ['Vista', 'Alt+8'],
            ['Tablas', 'Alt+↓'],
            ['Tablas', 'Alt+↑'],
        ])
        for (const { action, note } of added) {
            expect(action).toEqual({ type: 'page' })
            expect(note).toBeTruthy()
        }
    })
})

describe('resolveShortcut', () => {
    it.each([
        ['Alt+1', { key: '1', code: 'Digit1', altKey: true }, 'go-/'],
        ['Alt+5', { key: '5', code: 'Digit5', altKey: true }, 'go-/settings'],
        ['Alt+2 con Option de macOS', { key: '™', code: 'Digit2', altKey: true }, 'go-/generations'],
        ['?', { key: '?', code: 'Slash', shiftKey: true }, 'help'],
        ['? en teclado español', { key: '?', code: 'Minus', shiftKey: true }, 'help'],
        ['Ctrl+/', { key: '/', code: 'Slash', ctrlKey: true }, 'help'],
        ['Cmd+/', { key: '/', code: 'Slash', metaKey: true }, 'help'],
        ['Ctrl+Shift+/ en teclado inglés', { key: '?', code: 'Slash', ctrlKey: true, shiftKey: true }, 'help'],
        ['Ctrl+Shift+7 en teclado español', { key: '/', code: 'Digit7', ctrlKey: true, shiftKey: true }, 'help'],
        ['Alt+/', { key: '/', code: 'Slash', altKey: true }, 'focus-search'],
        ['Alt+/ con Option de macOS', { key: '÷', code: 'Slash', altKey: true }, 'focus-search'],
        ['Alt+Shift+7 en teclado español', { key: '/', code: 'Digit7', altKey: true, shiftKey: true }, 'focus-search'],
        ['/', { key: '/', code: 'Slash' }, 'traceability-search'],
        ['/ en teclado español', { key: '/', code: 'Digit7', shiftKey: true }, 'traceability-search'],
        ['Alt+U', { key: 'u', code: 'KeyU', altKey: true }, 'generation-upload'],
        ['Alt+A', { key: 'a', code: 'KeyA', altKey: true }, 'generation-toggle-grouping'],
        ['Alt+A con Option de macOS', { key: 'å', code: 'KeyA', altKey: true }, 'generation-toggle-grouping'],
        ['Alt+G', { key: 'g', code: 'KeyG', altKey: true }, 'generation-submit'],
        ['Alt+6', { key: '6', code: 'Digit6', altKey: true }, 'generation-open-recent-1'],
        ['Alt+7', { key: '7', code: 'Digit7', altKey: true }, 'generation-open-recent-2'],
        ['Alt+8', { key: '8', code: 'Digit8', altKey: true }, 'generation-open-recent-3'],
        ['Alt+↓', { key: 'ArrowDown', code: 'ArrowDown', altKey: true }, 'table-next-row'],
        ['Alt+↑', { key: 'ArrowUp', code: 'ArrowUp', altKey: true }, 'table-prev-row'],
    ])('%s', (_name, init, id) => {
        expect(resolve(init)).toBe(id)
    })

    it.each([
        ['AltGr+1 (Ctrl+Alt)', { key: '|', code: 'Digit1', altKey: true, ctrlKey: true }],
        ['Alt+Shift+1', { key: '!', code: 'Digit1', altKey: true, shiftKey: true }],
        ['Alt+Meta+1', { key: '1', code: 'Digit1', altKey: true, metaKey: true }],
        ['Alt+9', { key: '9', code: 'Digit9', altKey: true }],
        ['AltGr+U (Ctrl+Alt)', { key: 'u', code: 'KeyU', altKey: true, ctrlKey: true }],
        ['AltGr+A (Ctrl+Alt)', { key: 'a', code: 'KeyA', altKey: true, ctrlKey: true }],
        ['AltGr+G (Ctrl+Alt)', { key: 'g', code: 'KeyG', altKey: true, ctrlKey: true }],
        ['Alt+Shift+U', { key: 'U', code: 'KeyU', altKey: true, shiftKey: true }],
        ['Alt+Shift+A', { key: 'A', code: 'KeyA', altKey: true, shiftKey: true }],
        ['Alt+Shift+G', { key: 'G', code: 'KeyG', altKey: true, shiftKey: true }],
        ['Alt+Shift+6', { key: '&', code: 'Digit6', altKey: true, shiftKey: true }],
        ['Alt+Shift+↓', { key: 'ArrowDown', code: 'ArrowDown', altKey: true, shiftKey: true }],
        ['↓ sin modificador', { key: 'ArrowDown', code: 'ArrowDown' }],
        ['u sin modificador', { key: 'u', code: 'KeyU' }],
        ['a sin modificador', { key: 'a', code: 'KeyA' }],
        ['Alt+↓ mantenida', { key: 'ArrowDown', code: 'ArrowDown', altKey: true, repeat: true }],
        ['1 sin modificador', { key: '1', code: 'Digit1' }],
        ['Ctrl+Alt+/', { key: '/', code: 'Slash', ctrlKey: true, altKey: true }],
        ['Alt+? sin la tecla /', { key: '?', code: 'Minus', altKey: true, shiftKey: true }],
        // En los teclados en español la posición «Slash» lleva «-»: es el zoom del navegador.
        ['Ctrl+- en teclado español', { key: '-', code: 'Slash', ctrlKey: true }],
        ['una letra', { key: 'g', code: 'KeyG' }],
        ['tecla mantenida', { key: '?', repeat: true }],
    ])('%s no activa nada', (_name, init) => {
        expect(resolve(init)).toBeUndefined()
    })

    it('ignora los eventos ya manejados', () => {
        const event = press({ key: '?' })
        event.preventDefault()
        expect(resolveShortcut(event)).toBeUndefined()
    })

    it('ignora lo que se pulsa en un campo de escritura', () => {
        const input = mount('<input type="text" />')
        input.focus()
        expect(resolve({ key: '?' })).toBeUndefined()
    })
})

describe('isEditableTarget', () => {
    it.each([
        ['<input />', true],
        ['<input type="password" />', true],
        ['<textarea></textarea>', true],
        ['<select></select>', true],
        ['<div contenteditable="true"></div>', true],
        ['<div contenteditable></div>', true],
        ['<div contenteditable="false"></div>', false],
        ['<input type="checkbox" />', false],
        ['<button></button>', false],
        ['<div></div>', false],
    ])('%s → %s', (html, expected) => {
        expect(isEditableTarget(mount(html))).toBe(expected)
    })

    it('cubre los hijos de un elemento editable y descarta lo que no es un elemento', () => {
        expect(isEditableTarget(mount('<div contenteditable="true"><b>x</b></div>').firstElementChild)).toBe(true)
        expect(isEditableTarget(null)).toBe(false)
        expect(isEditableTarget(window)).toBe(false)
    })
})

describe('hasOpenModal y focusPageSearch', () => {
    it('solo cuenta los diálogos modales', () => {
        mount('<aside role="dialog"></aside>')
        expect(hasOpenModal()).toBe(false)
        mount('<div role="dialog" aria-modal="true"></div>')
        expect(hasOpenModal()).toBe(true)
    })

    it('enfoca el primer campo marcado que no esté oculto', () => {
        mount('<p></p>')
        expect(focusPageSearch()).toBe(false)
        document.body.innerHTML =
            '<div aria-hidden="true"><input data-shortcut-search /></div><input id="ok" data-shortcut-search />'
        expect(focusPageSearch()).toBe(true)
        expect(document.activeElement?.id).toBe('ok')
    })
})
