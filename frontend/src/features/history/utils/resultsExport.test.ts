import { strFromU8, unzipSync, Zip } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExecutionRecord, ResultArtifact, ResultsBundle } from '../types'
import { buildResultsZip, RESULT_ARTIFACTS, resultsFiles, resultsZipName } from './resultsExport'

const ALL = RESULT_ARTIFACTS.map(({ id }) => id)
const NOW = new Date(2026, 11, 28, 9, 5)

const record = (id: string, documentName = 'Sesión 1.pdf'): ExecutionRecord => ({
    id,
    documentName,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    cancelledAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
})

const bundle = (id: string): ResultsBundle => ({
    generation_id: id,
    user_stories: [
        {
            id: 'hu1', code: 'HU-001', original_text: 'Como «admin»…', role: null, action: 'A', goal: null,
            validation_status: 'valid', classification: null, classification_rationale: null,
            clarification_items: ['¿Qué?'], position: 1, requirement_ids: ['rf1'],
        },
    ],
    requirements: [
        { id: 'rf1', code: 'RF-001', description: 'd', source_text: null, user_story_ids: ['hu1'] },
        { id: 'rf2', code: 'RF-002', description: 'd', source_text: null, user_story_ids: [] },
    ],
    test_cases: [
        {
            id: 'cp1', code: 'CP-001', title: 't', objective: null, expected_result: null, steps_count: 1,
            requirement_ids: ['rf1'], created_at: '2026-01-01T00:00:00Z', preconditions: ['p'],
            test_data: { inputs: { monto: 1.5 }, notes: null },
            steps: [{ id: 's1', step_number: 1, action: 'a', expected_result: null }],
            requirements: [
                {
                    requirement_id: 'rf1', requirement_code: 'RF-001', relation_status: 'pending',
                    validation_method: null, validation_notes: null,
                },
            ],
        },
    ],
    clusters: {
        items: [
            {
                id: 'c1', name: 'G', description: null, cluster_label: 0,
                requirements: [
                    { requirement_id: 'rf1', code: 'RF-001', description: 'd', similarity_to_centroid: 0.91 },
                ],
            },
        ],
        unassigned_requirement_ids: ['rf2'],
    },
})

const empty = (id: string): ResultsBundle => ({
    generation_id: id,
    user_stories: [],
    requirements: [],
    test_cases: [],
    clusters: { items: [], unassigned_requirement_ids: [] },
})

const parse = (files: Record<string, string>) =>
    Object.fromEntries(Object.entries(files).map(([path, content]) => [path, JSON.parse(content)]))

const unzip = async (blob: Blob) => {
    const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    return Object.fromEntries(Object.entries(entries).map(([path, data]) => [path, strFromU8(data)]))
}

describe('resultsExport', () => {
    afterEach(() => {
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it('nombra el ZIP según sea una o varias generaciones', () => {
        const one = record('12345678-aaaa')
        expect(resultsZipName([one], NOW)).toBe('resultados_sesion-1_12345678.zip')
        expect(resultsZipName([one, record('b')], NOW)).toBe('resultados_2_20261228-0905.zip')
    })

    it('escribe cada artefacto tal como llega de la API, con su manifiesto', () => {
        const source = bundle('12345678-aaaa')
        const files = parse(resultsFiles({ record: record('12345678-aaaa'), bundle: source }, ALL, NOW))
        const folder = 'sesion-1_12345678'
        expect(files).toEqual({
            [`${folder}/manifiesto.json`]: {
                id: '12345678-aaaa',
                documentName: 'Sesión 1.pdf',
                status: 'completed',
                exportedAt: NOW.toISOString(),
                counts: { userStories: 1, requirements: 2, testCases: 1, clusters: 1, unassignedRequirements: 1 },
                files: [
                    'historias_usuario.json', 'requisitos_funcionales.json', 'casos_prueba.json', 'clusteres.json',
                ],
                source: 'resultados-f12-01',
            },
            [`${folder}/historias_usuario.json`]: source.user_stories,
            [`${folder}/requisitos_funcionales.json`]: source.requirements,
            [`${folder}/casos_prueba.json`]: source.test_cases,
            [`${folder}/clusteres.json`]: source.clusters,
        })
    })

    it('solo incluye lo elegido; lo no exportado queda con conteo null', () => {
        const chosen: ResultArtifact[] = ['testCases']
        const files = parse(resultsFiles({ record: record('a'), bundle: bundle('a') }, chosen, NOW))
        expect(Object.keys(files)).toEqual(['sesion-1_a/manifiesto.json', 'sesion-1_a/casos_prueba.json'])
        expect(files['sesion-1_a/manifiesto.json']).toMatchObject({
            files: ['casos_prueba.json'],
            counts: {
                userStories: null, requirements: null, testCases: 1, clusters: null, unassignedRequirements: null,
            },
        })
    })

    it('una generación sin resultados exporta listas vacías y conteos 0', () => {
        const files = parse(resultsFiles({ record: record('a'), bundle: empty('a') }, ALL, NOW))
        expect(files['sesion-1_a/historias_usuario.json']).toEqual([])
        expect(files['sesion-1_a/clusteres.json']).toEqual({ items: [], unassigned_requirement_ids: [] })
        expect(files['sesion-1_a/manifiesto.json'].counts).toEqual({
            userStories: 0, requirements: 0, testCases: 0, clusters: 0, unassignedRequirements: 0,
        })
    })

    it('arma un ZIP legible, en el orden recibido y sin Web Workers (la CSP bloquea blob:)', async () => {
        const worker = vi.fn()
        vi.stubGlobal('Worker', worker)
        // Un archivo de más de 160 kB: a partir de ahí la variante asíncrona de fflate usa workers.
        const big = bundle('b')
        big.requirements = Array.from({ length: 2000 }, (_, i) => ({
            ...big.requirements[0], id: `rf-${i}`, description: `descripción ${i}`,
        }))
        const items = [
            { record: record('b', 'z.txt'), bundle: big },
            ...Array.from({ length: 11 }, (_, i) => ({ record: record(`g${i}`, 'a.txt'), bundle: empty(`g${i}`) })),
        ]
        const blob = await buildResultsZip(items, ALL, NOW)
        expect(blob.type).toBe('application/zip')
        const files = await unzip(blob)
        expect(Object.keys(files)).toHaveLength(12 * 5)
        expect(Object.keys(files)[0]).toBe('z_b/manifiesto.json')
        expect(JSON.parse(files['z_b/requisitos_funcionales.json'])).toEqual(big.requirements)
        expect(files['z_b/requisitos_funcionales.json'].length).toBeGreaterThan(160_000)
        expect(worker).not.toHaveBeenCalled()
    })

    it('cede el hilo al agotar su turno y se detiene si se aborta', async () => {
        let clock = 0
        vi.spyOn(performance, 'now').mockImplementation(() => (clock += 100))
        const controller = new AbortController()
        const run = buildResultsZip([{ record: record('a'), bundle: bundle('a') }], ALL, NOW, controller.signal)
        setTimeout(() => controller.abort(), 0)
        await expect(run).rejects.toMatchObject({ name: 'AbortError' })
    })

    it('propaga un error de compresión en vez de devolver un ZIP incompleto', async () => {
        // fflate no lanza los fallos de compresión: los entrega por `ondata`.
        vi.spyOn(Zip.prototype, 'end').mockImplementation(function (this: Zip) {
            this.ondata(new Error('zip') as never, new Uint8Array(), true)
        })
        await expect(
            buildResultsZip([{ record: record('a'), bundle: bundle('a') }], ALL, NOW),
        ).rejects.toThrow('zip')
    })
})
