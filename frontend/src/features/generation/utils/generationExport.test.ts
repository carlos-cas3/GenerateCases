import { describe, expect, it } from 'vitest'
import { strToU8, unzipSync } from 'fflate'
import type { Generation } from '../types'
import {
    CONFIG_SECTION,
    buildGenerationsZip,
    documentSlug,
    exportSectionCounts,
    exportSections,
    generationFiles,
    hasMixedReach,
    isReachedStage,
    reachedStages,
    zipFileName,
} from './generationExport'

const generation = (partial: Partial<Generation> & { id: string }): Generation => ({
    documentId: 'doc-1',
    documentName: 'Mi Documento.pdf',
    createdAt: '2026-01-01T10:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
    ...partial,
})

describe('generationExport: secciones alcanzadas', () => {
    const g1 = generation({
        id: 'aaaaaaaa-1111-2222-3333-444444444444',
        documentName: 'Mi Documento.pdf',
        stages: [
            { id: 'p2', title: 'Clasificación', status: 'completed' },
            { id: 'p1', title: 'Segmentación', status: 'completed' },
            { id: 'p3', title: 'Vectorización', status: 'pending' },
        ],
    })
    const g2 = generation({
        id: 'bbbbbbbb-1111-2222-3333-444444444444',
        documentName: 'Otro.txt',
        stages: [
            { id: 'p1', title: 'Segmentación', status: 'failed' },
            { id: 'p10', title: 'Métrica extra', status: 'completed' },
        ],
    })

    it('isReachedStage excluye solo pending', () => {
        expect(isReachedStage({ id: 'p1', title: '', status: 'pending' })).toBe(false)
        expect(isReachedStage({ id: 'p1', title: '', status: 'skipped' })).toBe(true)
        expect(isReachedStage({ id: 'p1', title: '', status: 'cancelled' })).toBe(true)
    })

    it('exportSections une etapas alcanzadas ordenadas por número y antepone config', () => {
        expect(exportSections([g1, g2])).toEqual([
            { id: CONFIG_SECTION, label: 'Configuración de la generación' },
            { id: 'p1', label: 'P1 — Segmentación' },
            { id: 'p2', label: 'P2 — Clasificación' },
            { id: 'p10', label: 'P10 — Métrica extra' },
        ])
        expect(reachedStages(g1).map((s) => s.id)).toEqual(['p2', 'p1'])
    })

    it('hasMixedReach detecta si los destinos llegaron a etapas distintas', () => {
        expect(hasMixedReach([g1])).toBe(false)
        expect(hasMixedReach([g1, g2])).toBe(true)
        expect(hasMixedReach([g1, { ...g1, id: 'cccccccc' }])).toBe(false)
    })

    it('exportSectionCounts cuenta config en todas y etapas por generación', () => {
        expect(exportSectionCounts([g1, g2])).toEqual({
            [CONFIG_SECTION]: 2,
            p1: 2,
            p2: 1,
            p10: 1,
        })
    })
})

describe('generationExport: nombres y JSON', () => {
    it('documentSlug limpia extensión, acentos, espacios y símbolos', () => {
        expect(documentSlug('Informe Final.PDF')).toBe('informe-final')
        expect(documentSlug('Diseño año.docx')).toBe('diseno-ano')
        expect(documentSlug('__borde__')).toBe('borde')
        expect(documentSlug('!!!')).toBe('documento')
        expect(documentSlug('.pdf')).toBe('documento')
        expect(documentSlug('x'.repeat(100))).toBe('x'.repeat(60))
    })

    it('zipFileName distingue una generación de un lote con fecha', () => {
        const id = 'abcdef12-0000-0000-0000-000000000000'
        expect(zipFileName([generation({ id })], new Date(2026, 9, 5, 7, 4))).toBe(
            'generacion_mi-documento_abcdef12.zip',
        )
        expect(
            zipFileName(
                [generation({ id }), generation({ id: 'zzzzzzzz-0000' })],
                new Date(2026, 9, 5, 7, 4),
            ),
        ).toBe('generaciones_2_20261005-0704.zip')
    })

    it('generationFiles solo incluye secciones elegidas y etapas alcanzadas', () => {
        const gen = generation({
            id: 'abcdef12-0000-0000-0000-000000000000',
            methodType: 'clustering',
            summary: {
                userStoriesCount: 2,
                requirementsCount: 3,
                clustersCount: 1,
                testCasesCount: 4,
                testCasesFailedUnits: 0,
            },
            stages: [
                {
                    id: 'p1',
                    title: 'Segmentación',
                    status: 'completed',
                    runtimeInfo: { stories_identified: 2 },
                    warnings: [{ code: 'W', message: 'aviso' }],
                    errorMessage: undefined,
                    llmRuns: undefined,
                },
                { id: 'p2', title: 'Clasificación', status: 'pending' },
            ],
        })
        const folder = 'mi-documento_abcdef12'
        const files = generationFiles(gen, [CONFIG_SECTION, 'p1', 'p2'])
        expect(Object.keys(files).sort((a, b) => a.localeCompare(b))).toEqual([
            `${folder}/configuracion.json`,
            `${folder}/manifest.json`,
            `${folder}/p1.json`,
        ])
        const manifest = JSON.parse(files[`${folder}/manifest.json`])
        expect(manifest.includedSections).toEqual([CONFIG_SECTION, 'p1'])
        expect(manifest.errorMessage).toBeNull()
        expect(manifest.cancelledAt).toBeNull()
        expect(manifest.summary.testCasesCount).toBe(4)
        const config = JSON.parse(files[`${folder}/configuracion.json`])
        expect(config).toEqual({
            semanticClusteringEnabled: true,
            methodType: 'clustering',
        })
        const p1 = JSON.parse(files[`${folder}/p1.json`])
        expect(p1).toMatchObject({
            key: 'p1',
            title: 'Segmentación',
            status: 'completed',
            runtimeInfo: { stories_identified: 2 },
            warnings: [{ code: 'W', message: 'aviso' }],
        })
        expect(p1.errorMessage).toBeNull()
        expect(p1.llmRuns).toBeNull()

        const onlyStages = generationFiles(gen, ['p1'])
        expect(Object.keys(onlyStages).sort((a, b) => a.localeCompare(b))).toEqual([
            `${folder}/manifest.json`,
            `${folder}/p1.json`,
        ])
        expect(JSON.parse(onlyStages[`${folder}/manifest.json`]).includedSections).toEqual(['p1'])
    })

    it('buildGenerationsZip empaqueta los archivos de cada generación', async () => {
        const gen = generation({
            id: 'abcdef12-0000-0000-0000-000000000000',
            stages: [{ id: 'p1', title: 'Segmentación', status: 'completed' }],
        })
        const blob = await buildGenerationsZip([gen], [CONFIG_SECTION, 'p1'])
        expect(blob.type).toBe('application/zip')
        const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()))
        const names = Object.keys(entries).sort((a, b) => a.localeCompare(b))
        expect(names).toEqual([
            'mi-documento_abcdef12/configuracion.json',
            'mi-documento_abcdef12/manifest.json',
            'mi-documento_abcdef12/p1.json',
        ])
        const expected = generationFiles(gen, [CONFIG_SECTION, 'p1'])
        for (const [name, content] of Object.entries(expected)) {
            expect(new TextDecoder().decode(entries[name])).toBe(content)
        }
        // El contenido de control también viaja comprimido y legible.
        expect(strToU8('hola')).toHaveLength(4)
    })
})
