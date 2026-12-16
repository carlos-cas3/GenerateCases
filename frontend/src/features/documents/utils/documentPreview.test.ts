import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { PREVIEW_TEXT_LIMIT } from '../constants'
import { DocxPreviewError, extractDocxText, readTextPreview } from './documentPreview'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

const zipBlob = (entries: Record<string, string>): Blob => {
    const zipped = zipSync(
        Object.fromEntries(Object.entries(entries).map(([name, value]) => [name, strToU8(value)])),
    )
    return new Blob([new Uint8Array(zipped)])
}

const docxBlob = (bodyXml: string): Blob =>
    zipBlob({
        'word/document.xml': `<w:document xmlns:w="${W}"><w:body>${bodyXml}</w:body></w:document>`,
    })

describe('readTextPreview', () => {
    it('devuelve el texto y marca truncado si supera el límite', async () => {
        await expect(readTextPreview(new Blob(['hola']))).resolves.toEqual({
            text: 'hola',
            truncated: false,
        })
        const long = 'a'.repeat(PREVIEW_TEXT_LIMIT + 10)
        const preview = await readTextPreview(new Blob([long]))
        expect(preview.truncated).toBe(true)
        expect(preview.text).toHaveLength(PREVIEW_TEXT_LIMIT)
    })
})

describe('extractDocxText', () => {
    it('extrae párrafos con tabulaciones y saltos manuales, ignorando tablas', async () => {
        const blob = docxBlob(
            [
                '<w:p><w:r><w:t>Hola</w:t></w:r><w:r><w:t> mundo</w:t></w:r></w:p>',
                '<w:p><w:r><w:t>Linea</w:t><w:tab/><w:t>dos</w:t><w:br/><w:t>tres</w:t><w:cr/><w:t>cuatro</w:t></w:r></w:p>',
                '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>tabla</w:t></w:r></w:p></w:tc></w:tr></w:tbl>',
            ].join(''),
        )
        await expect(extractDocxText(blob)).resolves.toEqual({
            text: 'Hola mundo\nLinea\tdos\ntres\ncuatro',
            truncated: false,
        })
    })

    it('trunca el texto largo', async () => {
        const long = 'b'.repeat(PREVIEW_TEXT_LIMIT + 5)
        const preview = await extractDocxText(docxBlob(`<w:p><w:r><w:t>${long}</w:t></w:r></w:p>`))
        expect(preview.truncated).toBe(true)
        expect(preview.text).toHaveLength(PREVIEW_TEXT_LIMIT)
    })

    it('lanza DocxPreviewError si el ZIP no es válido', async () => {
        const error = await extractDocxText(new Blob(['no es un zip'])).catch((e: unknown) => e)
        expect(error).toBeInstanceOf(DocxPreviewError)
        expect((error as Error).name).toBe('DocxPreviewError')
    })

    it('lanza DocxPreviewError si falta word/document.xml', async () => {
        const blob = zipBlob({ 'otro.txt': 'contenido' })
        await expect(extractDocxText(blob)).rejects.toBeInstanceOf(DocxPreviewError)
    })

    it('lanza DocxPreviewError si el XML no se puede leer o no tiene body', async () => {
        const malformed = zipBlob({ 'word/document.xml': '<w:document><sin cerrar>' })
        await expect(extractDocxText(malformed)).rejects.toBeInstanceOf(DocxPreviewError)
        const noBody = zipBlob({ 'word/document.xml': '<root/>' })
        await expect(extractDocxText(noBody)).rejects.toBeInstanceOf(DocxPreviewError)
    })
})
