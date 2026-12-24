import { act, renderHook, waitFor } from '@testing-library/react'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PREVIEW_TEXT_LIMIT } from '../constants'
import { localFileType, useLocalFilePreview } from './useLocalFilePreview'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const docxFile = (text: string) =>
    new File(
        [
            new Uint8Array(
                zipSync({
                    'word/document.xml': strToU8(
                        `<w:document xmlns:w="${W}"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
                    ),
                }),
            ),
        ],
        'historia.docx',
    )
const txtFile = (text = 'hola', name = 'a.txt') => new File([text], name, { type: 'text/plain' })
const pdfFile = (name = 'a.pdf') => new File(['%PDF-1.4'], name)

const LOADING = { status: 'loading' }
type Props = { file: File | null; open: boolean }
const renderPreview = (file: File | null, open = true) =>
    renderHook(({ file, open }: Props) => useLocalFilePreview(file, open), {
        initialProps: { file, open },
    })

describe('useLocalFilePreview', () => {
    const fetchMock = vi.fn()
    // jsdom no implementa las URL de objeto.
    const createObjectURL = vi.fn<(blob: Blob) => string>()
    const revokeObjectURL = vi.fn()

    beforeEach(() => {
        let n = 0
        fetchMock.mockReset()
        createObjectURL.mockReset()
        createObjectURL.mockImplementation(() => `blob:${++n}`)
        revokeObjectURL.mockReset()
        vi.stubGlobal('fetch', fetchMock)
        Object.assign(URL, { createObjectURL, revokeObjectURL })
    })

    afterEach(() => {
        expect(fetchMock).not.toHaveBeenCalled()
        vi.unstubAllGlobals()
        Reflect.deleteProperty(URL, 'createObjectURL')
        Reflect.deleteProperty(URL, 'revokeObjectURL')
    })

    it('deduce el tipo por la extensión sin distinguir mayúsculas', () => {
        expect(localFileType(pdfFile('A.PDF'))).toBe('pdf')
        expect(localFileType(pdfFile('a.b.Docx'))).toBe('docx')
        expect(localFileType(txtFile())).toBe('txt')
    })

    it('cerrado o sin archivo no lee nada', async () => {
        const file = txtFile()
        const text = vi.spyOn(file, 'text')
        const closed = renderPreview(file, false)
        const empty = renderPreview(null)
        await act(async () => {})
        expect(text).not.toHaveBeenCalled()
        expect(closed.result.current.state).toEqual(LOADING)
        expect(empty.result.current.state).toEqual(LOADING)
    })

    it('lee un TXT y marca truncado si supera el límite', async () => {
        const { result, rerender } = renderPreview(txtFile())
        expect(result.current.state).toEqual(LOADING)
        await waitFor(() =>
            expect(result.current.state).toEqual({
                status: 'ready',
                content: { kind: 'text', text: 'hola', truncated: false, extracted: false },
            }),
        )

        rerender({ file: txtFile('a'.repeat(PREVIEW_TEXT_LIMIT + 1)), open: true })
        expect(result.current.state).toEqual(LOADING)
        await waitFor(() =>
            expect(result.current.state).toMatchObject({
                content: { truncated: true, text: 'a'.repeat(PREVIEW_TEXT_LIMIT) },
            }),
        )
    })

    it('extrae el texto de un DOCX', async () => {
        const { result } = renderPreview(docxFile('Como usuario'))
        await waitFor(() =>
            expect(result.current.state).toEqual({
                status: 'ready',
                content: { kind: 'text', text: 'Como usuario', truncated: false, extracted: true },
            }),
        )
    })

    it('un DOCX ilegible queda en error local, sin reintento', async () => {
        const { result } = renderPreview(txtFile('no es un zip', 'roto.docx'))
        await waitFor(() =>
            expect(result.current.state).toEqual({
                status: 'error',
                message: 'No se pudo leer la vista previa de este DOCX. Puedes generar los casos igualmente.',
                retryable: false,
            }),
        )
    })

    it('un fallo de lectura muestra el mensaje genérico', async () => {
        const file = txtFile()
        vi.spyOn(file, 'text').mockRejectedValue(new Error('NotReadableError'))
        const { result } = renderPreview(file)
        await waitFor(() =>
            expect(result.current.state).toMatchObject({
                status: 'error',
                message: 'No se pudo mostrar la vista previa. Puedes generar los casos igualmente.',
            }),
        )
    })

    it('un PDF usa una URL con el tipo forzado y la revoca al cambiar, cerrar y desmontar', async () => {
        const file = pdfFile()
        const { result, rerender, unmount } = renderPreview(file)
        await waitFor(() =>
            expect(result.current.state).toEqual({ status: 'ready', content: { kind: 'pdf', url: 'blob:1' } }),
        )
        expect(createObjectURL.mock.calls[0][0].type).toBe('application/pdf')

        rerender({ file: pdfFile('b.pdf'), open: true })
        expect(revokeObjectURL.mock.calls).toEqual([['blob:1']])
        await waitFor(() => expect(result.current.state).toMatchObject({ content: { url: 'blob:2' } }))

        // Cerrándose conserva lo mostrado; `reset` lo suelta al terminar la animación.
        rerender({ file, open: false })
        expect(revokeObjectURL).toHaveBeenLastCalledWith('blob:2')
        expect(result.current.state).toMatchObject({ content: { url: 'blob:2' } })
        act(() => result.current.reset())
        expect(result.current.state).toEqual(LOADING)

        rerender({ file, open: true })
        await waitFor(() => expect(result.current.state).toMatchObject({ content: { url: 'blob:3' } }))
        unmount()
        expect(revokeObjectURL).toHaveBeenLastCalledWith('blob:3')
        expect(revokeObjectURL).toHaveBeenCalledTimes(3)
    })

    it('reabrir el mismo archivo antes de terminar de cerrar vuelve a cargar', async () => {
        const file = pdfFile()
        const { result, rerender } = renderPreview(file)
        await waitFor(() => expect(result.current.state).toMatchObject({ status: 'ready' }))
        rerender({ file, open: false })
        rerender({ file, open: true })
        expect(result.current.state).toEqual(LOADING)
        await waitFor(() => expect(result.current.state).toMatchObject({ content: { url: 'blob:2' } }))
    })

    it('cerrar durante la lectura descarta el resultado, el error y la URL', async () => {
        const pdf = renderPreview(pdfFile())
        pdf.unmount()
        await act(async () => {})
        expect(revokeObjectURL.mock.calls).toEqual([['blob:1']])

        for (const file of [txtFile(), txtFile('x', 'roto.docx')]) {
            const { result, rerender } = renderPreview(file)
            rerender({ file, open: false })
            await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
            expect(result.current.state).toEqual(LOADING)
        }
    })
})
