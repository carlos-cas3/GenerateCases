import { describe, expect, it } from 'vitest'
import type { Generation } from '@/features/generation/types'
import type { TestCaseDto, TraceabilityBundleDto } from './traceabilityDto'
import {
    documentLabel,
    documentNodeId,
    isEmptyBundle,
    toDataset,
    toTestCaseDetail,
} from './traceabilityMapper'

const generation = (partial: Partial<Generation> = {}): Generation => ({
    id: 'gen-1',
    documentId: 'doc-1',
    documentName: 'informe.pdf',
    createdAt: '2026-01-01T10:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
    ...partial,
})

const emptyBundle = (): TraceabilityBundleDto => ({
    userStories: [],
    requirements: [],
    clusters: { items: [], unassigned_requirement_ids: [] },
    testCases: [],
    traceability: [],
})

describe('traceabilityMapper: etiquetas e identificadores', () => {
    it('documentLabel recorta la extensión o cae a Documento si no cabe', () => {
        expect(documentLabel('informe.pdf')).toBe('informe')
        expect(documentLabel('sinpunto')).toBe('sinpunto')
        expect(documentLabel('.oculto')).toBe('.oculto')
        expect(documentLabel('   .pdf')).toBe('Documento')
        expect(documentLabel('nombre-muy-largo-que-supera-veintidos-caracteres.pdf')).toBe('Documento')
    })

    it('documentNodeId usa el prefijo document:', () => {
        expect(documentNodeId('g1')).toBe('document:g1')
    })
})

describe('traceabilityMapper: toDataset sin clústeres', () => {
    const bundle: TraceabilityBundleDto = {
        userStories: [
            {
                id: 's1',
                code: '  ',
                original_text: 'Como usuario quiero entrar',
                role: ' usuario ',
                action: 'entrar',
                goal: '  ',
                validation_status: 'valid',
                classification: 'candidata_funcional',
                classification_rationale: ' ok ',
                clarification_items: ['falta detalle'],
                position: null,
                requirement_ids: ['r1', 'r-desconocido'],
            },
            {
                id: 's2',
                code: null,
                original_text: 'Otra historia',
                position: 3,
            },
        ],
        requirements: [
            {
                id: 'r1',
                code: 'RF-1',
                description: 'Iniciar sesión',
                source_text: '  ',
                user_story_ids: ['s1'],
            },
            {
                id: 'r2',
                code: 'RF-2',
                description: 'Cerrar sesión',
                source_text: 'Texto de origen',
            },
        ],
        clusters: { items: [], unassigned_requirement_ids: ['r2'] },
        testCases: [
            {
                id: 't1',
                code: 'CP-1',
                title: 'Probar login',
                objective: null,
                expected_result: '  ',
                steps_count: 2,
                requirement_ids: ['r1', 'r2'],
                created_at: '2026-01-01T00:00:00Z',
            },
        ],
        traceability: [
            {
                requirement: { id: 'r1', code: 'RF-1', description: 'Iniciar sesión' },
                user_stories: [{ id: 's1', code: 'HU-1' }],
                test_cases: [
                    {
                        id: 't1',
                        code: 'CP-1',
                        title: 'Probar login',
                        relation_status: 'validated',
                    },
                ],
                covered: true,
            },
            {
                requirement: { id: 'r2', code: 'RF-2', description: 'Cerrar sesión' },
                user_stories: [],
                test_cases: [],
                covered: false,
            },
        ],
    }

    it('arma documento, historias, requisitos, casos y aristas derivadas', () => {
        const dataset = toDataset(generation(), bundle)
        expect(dataset.rootId).toBe('document:gen-1')
        expect(dataset.clustered).toBe(false)
        expect(dataset.artifacts.map((a) => a.id)).toEqual([
            'document:gen-1',
            's1',
            's2',
            'r1',
            'r2',
            't1',
        ])

        const doc = dataset.artifacts[0]
        expect(doc).toMatchObject({
            type: 'document',
            code: 'informe',
            name: 'informe.pdf',
            generationId: 'gen-1',
            documentName: 'informe.pdf',
            status: 'completed',
            createdAt: '2026-01-01T10:00:00.000Z',
        })

        const s1 = dataset.artifacts.find((a) => a.id === 's1')
        expect(s1).toMatchObject({
            type: 'story',
            code: 'HU s/c',
            name: 'Como usuario quiero entrar',
            role: 'usuario',
            action: 'entrar',
            goal: null,
            validationStatus: 'valid',
            classification: 'candidata_funcional',
            classificationRationale: 'ok',
            clarificationItems: ['falta detalle'],
            position: null,
        })
        const s2 = dataset.artifacts.find((a) => a.id === 's2')
        expect(s2).toMatchObject({
            code: 'HU s/c · 3',
            clarificationItems: [],
            role: null,
            position: 3,
        })

        const r1 = dataset.artifacts.find((a) => a.id === 'r1')
        expect(r1).toMatchObject({
            type: 'requirement',
            code: 'RF-1',
            sourceText: null,
            unassigned: false,
            covered: true,
        })
        const r2 = dataset.artifacts.find((a) => a.id === 'r2')
        expect(r2).toMatchObject({ sourceText: 'Texto de origen', unassigned: true, covered: false })
        const t1 = dataset.artifacts.find((a) => a.id === 't1')
        expect(t1).toMatchObject({
            type: 'testcase',
            code: 'CP-1',
            name: 'Probar login',
            description: 'Probar login',
            objective: null,
            expectedResult: null,
            stepsCount: 2,
        })

        expect(dataset.relations).toEqual([
            { source: 'document:gen-1', target: 's1', kind: 'contiene', synthetic: true },
            { source: 'document:gen-1', target: 's2', kind: 'contiene', synthetic: true },
            { source: 's1', target: 'r1', kind: 'deriva' },
            { source: 'r1', target: 't1', kind: 'verifica', status: 'validated' },
            { source: 'r2', target: 't1', kind: 'verifica', status: 'pending' },
        ])
    })

    it('vacío produce solo el documento raíz', () => {
        const dataset = toDataset(generation({ documentName: 'nota.txt' }), emptyBundle())
        expect(dataset.artifacts).toHaveLength(1)
        expect(dataset.relations).toEqual([])
        expect(dataset.clustered).toBe(false)
    })
})

describe('traceabilityMapper: toDataset con clústeres', () => {
    const bundle: TraceabilityBundleDto = {
        userStories: [
            { id: 's1', code: 'HU-1', original_text: 'Historia uno', requirement_ids: ['r1'] },
            { id: 's1', code: 'HU-1', original_text: 'Historia duplicada', requirement_ids: ['r1'] },
        ],
        requirements: [
            { id: 'r1', code: 'RF-1', description: 'Req uno', user_story_ids: ['s1'] },
            { id: 'r2', code: 'RF-2', description: 'Req dos' },
        ],
        clusters: {
            unassigned_requirement_ids: ['r2'],
            items: [
                {
                    id: 'c2',
                    name: 'Clúster B',
                    description: null,
                    cluster_label: null,
                    requirements: [],
                },
                {
                    id: 'c1',
                    name: 'Clúster A',
                    description: '  descripción A  ',
                    cluster_label: 1,
                    requirements: [
                        { requirement_id: 'r1', code: 'RF-1', description: 'Req uno' },
                        { requirement_id: 'fantasma', code: 'RF-X', description: 'No existe' },
                    ],
                },
            ],
        },
        testCases: [],
        traceability: [
            {
                requirement: { id: 'r1', code: 'RF-1', description: 'Req uno' },
                user_stories: [{ id: 's1', code: 'HU-1' }],
                test_cases: [],
                covered: false,
            },
        ],
    }

    it('ordena clústeres por etiqueta, deduplica artefactos y orienta la derivación', () => {
        const dataset = toDataset(generation(), bundle)
        expect(dataset.clustered).toBe(true)
        expect(dataset.artifacts.map((a) => a.id)).toEqual([
            'document:gen-1',
            's1',
            'r1',
            'r2',
            'c1',
            'c2',
        ])
        const c1 = dataset.artifacts.find((a) => a.id === 'c1')
        expect(c1).toMatchObject({
            type: 'cluster',
            code: 'Clúster A',
            name: 'Clúster A',
            description: 'descripción A',
            clusterLabel: 1,
            rawDescription: 'descripción A',
        })
        const c2 = dataset.artifacts.find((a) => a.id === 'c2')
        expect(c2).toMatchObject({ description: 'Clúster B', clusterLabel: null, rawDescription: null })

        expect(dataset.relations).toEqual([
            { source: 'document:gen-1', target: 'c1', kind: 'contiene', synthetic: true },
            { source: 'c1', target: 'r1', kind: 'contiene' },
            { source: 'document:gen-1', target: 'c2', kind: 'contiene', synthetic: true },
            { source: 'r1', target: 's1', kind: 'deriva' },
        ])
    })
})

describe('traceabilityMapper: toTestCaseDetail e isEmptyBundle', () => {
    const base: TestCaseDto = {
        id: 't1',
        code: 'CP-1',
        title: 'Caso',
        created_at: '2026-01-01T00:00:00Z',
        steps_count: 2,
        steps: [
            { id: 'st2', step_number: 2, action: 'Verificar', expected_result: 'ok' },
            { id: 'st1', step_number: 1, action: 'Abrir', expected_result: '  ' },
        ],
        requirements: [
            {
                requirement_id: 'r1',
                requirement_code: 'RF-1',
                relation_status: 'pending',
            },
            {
                requirement_id: 'r2',
                requirement_code: 'RF-2',
                relation_status: 'validated',
                validation_method: '  ',
                validation_notes: '  notas ',
            },
        ],
        expected_result: '  esperado ',
        preconditions: ['Estar logueado'],
        test_data: { usuario: 'demo' },
    }

    it('ordena pasos y normaliza textos opcionales', () => {
        expect(toTestCaseDetail(base)).toEqual({
            preconditions: ['Estar logueado'],
            testData: { usuario: 'demo' },
            expectedResult: 'esperado',
            steps: [
                { id: 'st1', number: 1, action: 'Abrir', expectedResult: null },
                { id: 'st2', number: 2, action: 'Verificar', expectedResult: 'ok' },
            ],
            requirements: [
                {
                    requirementId: 'r1',
                    code: 'RF-1',
                    status: 'pending',
                    validationMethod: null,
                    validationNotes: null,
                },
                {
                    requirementId: 'r2',
                    code: 'RF-2',
                    status: 'validated',
                    validationMethod: null,
                    validationNotes: 'notas',
                },
            ],
        })
    })

    it('tolera campos opcionales ausentes', () => {
        const minimal: TestCaseDto = {
            id: 't2',
            code: 'CP-2',
            title: 'Mínimo',
            created_at: '2026-01-01T00:00:00Z',
            steps_count: 0,
            steps: [],
            requirements: [],
        }
        expect(toTestCaseDetail(minimal)).toEqual({
            preconditions: [],
            testData: null,
            expectedResult: null,
            steps: [],
            requirements: [],
        })
    })

    it('isEmptyBundle exige las cuatro listas vacías', () => {
        expect(isEmptyBundle(emptyBundle())).toBe(true)
        expect(
            isEmptyBundle({
                ...emptyBundle(),
                userStories: [{ id: 's', code: null, original_text: 'x' }],
            }),
        ).toBe(false)
        expect(
            isEmptyBundle({
                ...emptyBundle(),
                requirements: [{ id: 'r', code: 'RF', description: 'd' }],
            }),
        ).toBe(false)
        expect(
            isEmptyBundle({
                ...emptyBundle(),
                clusters: { items: [], unassigned_requirement_ids: ['r'] } as never,
            }),
        ).toBe(true)
        expect(
            isEmptyBundle({
                ...emptyBundle(),
                clusters: {
                    unassigned_requirement_ids: [],
                    items: [{ id: 'c', name: 'C', requirements: [] }],
                },
            }),
        ).toBe(false)
        expect(
            isEmptyBundle({
                ...emptyBundle(),
                testCases: [
                    {
                        id: 't',
                        code: 'CP',
                        title: 'T',
                        steps_count: 0,
                        created_at: '2026-01-01T00:00:00Z',
                    },
                ],
            }),
        ).toBe(false)
    })
})
