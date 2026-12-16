import { describe, expect, it } from 'vitest'
import {
    GAP_LABEL,
    type Artifact,
    type ClusterArtifact,
    type Dataset,
    type DocumentArtifact,
    type Relation,
    type RequirementArtifact,
    type StoryArtifact,
    type TestCaseArtifact,
} from '../types'
import { TraceabilityGraph, compareArtifacts } from './traceabilityGraph'

const doc = (id = 'D'): DocumentArtifact => ({
    id,
    type: 'document',
    code: 'Doc',
    name: 'informe.pdf',
    description: 'informe.pdf',
    generationId: 'g1',
    documentName: 'informe.pdf',
    status: 'completed',
    createdAt: '2026-01-01T00:00:00Z',
})

const cluster = (id: string, label: number | null, name = 'Clúster'): ClusterArtifact => ({
    id,
    type: 'cluster',
    code: label === null ? `${id} s/n` : `${id} ${label}`,
    name,
    description: name,
    clusterLabel: label,
    rawDescription: null,
})

const req = (
    id: string,
    code: string,
    description = 'Descripción',
    unassigned = false,
): RequirementArtifact => ({
    id,
    type: 'requirement',
    code,
    name: `Req ${id}`,
    description,
    sourceText: null,
    unassigned,
    covered: null,
})

const story = (id: string, classification: string | null): StoryArtifact => ({
    id,
    type: 'story',
    code: id.toUpperCase(),
    name: `Historia ${id}`,
    description: '',
    originalText: 'texto',
    role: null,
    action: null,
    goal: null,
    validationStatus: null,
    classification,
    classificationRationale: null,
    clarificationItems: [],
    position: null,
})

const tc = (id: string, code: string): TestCaseArtifact => ({
    id,
    type: 'testcase',
    code,
    name: `Caso ${id}`,
    description: 'Caso',
    title: `Caso ${id}`,
    objective: null,
    expectedResult: null,
    stepsCount: 1,
})

const mainDataset = (): Dataset => ({
    rootId: 'D',
    clustered: true,
    artifacts: [
        doc(),
        cluster('c1', 2),
        cluster('c2', null),
        story('s1', 'candidata_funcional'),
        story('s5', 'candidata_funcional'),
        story('s3', null),
        req('r1', 'RF-1', 'Uno del sistema'),
        req('r2', 'RF-2', 'Dos del sistema', true),
        req('r3', 'RF-3', 'Tres del sistema'),
        req('r4', 'RF-4', 'Cuatro del sistema', true),
        req('r5', 'RF-5', 'Cinco del sistema'),
        tc('t1', 'CP-1'),
        tc('t2', 'CP-2'),
    ],
    relations: [
        { source: 'D', target: 'c1', kind: 'contiene', synthetic: true },
        { source: 'D', target: 'c2', kind: 'contiene', synthetic: true },
        { source: 'c1', target: 'r1', kind: 'contiene' },
        { source: 'c1', target: 'r2', kind: 'contiene' },
        { source: 'c1', target: 'r3', kind: 'contiene' },
        { source: 'c1', target: 'r5', kind: 'contiene' },
        { source: 'c1', target: 'fantasma', kind: 'contiene' },
        { source: 'r1', target: 's1', kind: 'deriva' },
        { source: 'r1', target: 's1', kind: 'deriva' },
        { source: 'r2', target: 's1', kind: 'deriva' },
        { source: 'r3', target: 's3', kind: 'deriva' },
        { source: 'r1', target: 't1', kind: 'verifica' },
    ],
})

describe('TraceabilityGraph: acceso básico', () => {
    const graph = new TraceabilityGraph(mainDataset())

    it('expone raíz, artefactos y relaciones directas', () => {
        expect(graph.root.id).toBe('D')
        expect(graph.get('r1')?.type).toBe('requirement')
        expect(graph.get('fantasma')).toBeUndefined()
        expect(graph.isDirectChild('c1', 'r1')).toBe(true)
        expect(graph.isDirectChild('r1', 'c1')).toBe(false)
    })

    it('si rootId no existe cae al primer artefacto', () => {
        const g = new TraceabilityGraph({ ...mainDataset(), rootId: 'inexistente' })
        expect(g.root.id).toBe('D')
    })

    it('neighbors devuelve hijos primero, luego padres, con caché y sin duplicados', () => {
        const links = graph.neighbors('r1')
        expect(links.map((l) => `${l.direction}:${l.artifact.id}`)).toEqual([
            'down:t1',
            'down:s1',
            'up:c1',
        ])
        expect(graph.neighbors('r1')).toBe(links)
        expect(graph.neighbors('nadie')).toEqual([])
    })

    it('summaryFor cuenta hijos directos con singular de clúster', () => {
        expect(graph.summaryFor('D')).toBe('2 clústeres')
        expect(graph.summaryFor('r1')).toBe('1 CP · 1 HU')
        expect(graph.summaryFor('c1')).toBe('4 RF')
        expect(graph.summaryFor('c2')).toBe('')
        const single = new TraceabilityGraph({
            rootId: 'D3',
            clustered: true,
            artifacts: [doc('D3'), cluster('c3', 1)],
            relations: [{ source: 'D3', target: 'c3', kind: 'contiene', synthetic: true }],
        })
        expect(single.summaryFor('D3')).toBe('1 clúster')
    })
})

describe('TraceabilityGraph: ruta canónica', () => {
    const graph = new TraceabilityGraph(mainDataset())

    it('construye la ruta desde el documento y tolera ids desconocidos', () => {
        expect(graph.getPath('t1').map((a) => a.id)).toEqual(['D', 'c1', 'r1', 't1'])
        expect(graph.getPath('r2').map((a) => a.id)).toEqual(['D', 'c1', 'r2'])
        expect(graph.getPath('D').map((a) => a.id)).toEqual(['D'])
        expect(graph.getPath('inexistente')).toEqual([])
    })

    it('con varios padres elige el de menor etiqueta de clúster', () => {
        const g = new TraceabilityGraph({
            rootId: 'D2',
            clustered: true,
            artifacts: [
                doc('D2'),
                cluster('ca', 5),
                cluster('cb', 1),
                req('r', 'RF-9'),
            ],
            relations: [
                { source: 'D2', target: 'ca', kind: 'contiene', synthetic: true },
                { source: 'D2', target: 'cb', kind: 'contiene', synthetic: true },
                { source: 'ca', target: 'r', kind: 'contiene' },
                { source: 'cb', target: 'r', kind: 'contiene' },
            ],
        })
        expect(g.getPath('r').map((a) => a.id)).toEqual(['D2', 'cb', 'r'])
    })
})

describe('TraceabilityGraph: huecos R1–R7', () => {
    const graph = new TraceabilityGraph(mainDataset())

    it('asigna una regla por artefacto ordenada por regla y artefacto', () => {
        expect(graph.getGaps().map((gap) => [gap.rule, gap.artifact.id, gap.label])).toEqual([
            ['R1', 's5', GAP_LABEL.R1],
            ['R2', 'c2', GAP_LABEL.R2],
            ['R3', 'r5', GAP_LABEL.R3],
            ['R4', 'r2', GAP_LABEL.R4],
            ['R5', 'r3', GAP_LABEL.R5],
            ['R6', 't2', GAP_LABEL.R6],
            ['R7', 'r4', GAP_LABEL.R7],
        ])
        expect(graph.hasGap('s5')).toBe(true)
        expect(graph.hasGap('r1')).toBe(false)
    })
})

describe('TraceabilityGraph: búsqueda global', () => {
    const graph = new TraceabilityGraph(mainDataset())

    it('devuelve vacío con consulta vacía o sin coincidencias', () => {
        expect(graph.search('   ')).toEqual([])
        expect(graph.search('zzzz')).toEqual([])
    })

    it('ordena por exactitud de código y prioriza prefijo', () => {
        const exact = graph.search('rf-1')
        expect(exact[0].artifact.id).toBe('r1')
        expect(exact[0].path.map((a) => a.id)).toEqual(['D', 'c1', 'r1'])
        expect(graph.search('rf').map((h) => h.artifact.id)).toEqual([
            'r1',
            'r2',
            'r3',
            'r4',
            'r5',
        ])
        expect(graph.search('-4')[0].artifact.id).toBe('r4')
    })

    it('busca por nombre y descripción y respeta el límite', () => {
        expect(graph.search('uno').map((h) => h.artifact.id)).toEqual(['r1'])
        expect(graph.search('sistema', 2).map((h) => h.artifact.id)).toEqual(['r1', 'r2'])
        expect(graph.search('historia').map((h) => h.artifact.id)).toEqual(['s1', 's3', 's5'])
    })

    it('ordena clústeres por etiqueta al comparar artefactos del mismo tipo', () => {
        expect(graph.search('clúster').map((h) => h.artifact.id)).toEqual(['c1', 'c2'])
        const a: Artifact = cluster('x', 2)
        const b: Artifact = cluster('y', null)
        expect(compareArtifacts(a, b)).toBeLessThan(0)
        expect(compareArtifacts(b, a)).toBeGreaterThan(0)
        const r1 = req('r1', 'RF-2')
        const r2 = req('r2', 'RF-10')
        expect(compareArtifacts(r1, r2)).toBeLessThan(0)
        const rel: Relation = { source: 'a', target: 'b', kind: 'contiene' }
        expect(rel.kind).toBe('contiene')
    })
})
