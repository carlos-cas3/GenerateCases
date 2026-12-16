import { describe, expect, it } from 'vitest'
import { unzipSync } from 'fflate'
import type { DocumentRecord } from '../types'
import { buildDocumentsZip, documentsZipName, uniqueEntryNames } from './documentsZip'

const doc = (id: string, filename: string): DocumentRecord => ({
    id,
    filename,
    fileType: 'txt',
    sizeBytes: 4,
    checksum: 'x',
    uploadedAt: '2026-01-01T00:00:00Z',
})

describe('documentsZipName', () => {
    it('compone el nombre con conteo y marca de tiempo', () => {
        expect(documentsZipName(3, new Date(2026, 0, 9, 8, 7))).toBe('documentos_3_20260109-0807.zip')
    })
})

describe('uniqueEntryNames', () => {
    it('resuelve duplicados con sufijo antes de la extensión sin distinguir mayúsculas', () => {
        expect(uniqueEntryNames(['a.txt', 'a.txt', 'A.TXT', 'b'])).toEqual([
            'a.txt',
            'a (2).txt',
            'A (3).TXT',
            'b',
        ])
    })

    it('soporta nombres sin extensión y sanea separadores de ruta', () => {
        expect(uniqueEntryNames(['nota', 'nota'])).toEqual(['nota', 'nota (2)'])
        expect(uniqueEntryNames(['dir\\a.txt', 'dir/a.txt'])).toEqual([
            'dir_a.txt',
            'dir_a (2).txt',
        ])
        expect(uniqueEntryNames(['   '])).toEqual(['documento'])
        expect(uniqueEntryNames(['.env', '.env'])).toEqual(['.env', '.env (2)'])
    })

    it('reproduce el límite conocido cuando un original ya ocupa el sufijo', () => {
        expect(uniqueEntryNames(['a.txt', 'a.txt', 'a (2).txt'])).toEqual([
            'a.txt',
            'a (2).txt',
            'a (2) (2).txt',
        ])
    })
})

describe('buildDocumentsZip', () => {
    it('empaqueta los blobs originales con nombres únicos', async () => {
        const blob = await buildDocumentsZip([
            { document: doc('1', 'informe.txt'), blob: new Blob(['primero']) },
            { document: doc('2', 'informe.txt'), blob: new Blob(['segundo']) },
        ])
        expect(blob.type).toBe('application/zip')
        const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()))
        expect(Object.keys(entries).sort((a, b) => a.localeCompare(b))).toEqual(['informe (2).txt', 'informe.txt'])
        expect(new TextDecoder().decode(entries['informe.txt'])).toBe('primero')
        expect(new TextDecoder().decode(entries['informe (2).txt'])).toBe('segundo')
    })
})
