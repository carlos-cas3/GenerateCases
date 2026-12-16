import { describe, expect, it } from 'vitest'
import {
    type Artifact,
    type ClusterArtifact,
    type DocumentArtifact,
    type NeighborLink,
    type RequirementArtifact,
    type TestCaseArtifact,
} from '../types'
import {
    CENTER_HEIGHT,
    CENTER_WIDTH,
    MAX_PER_GROUP,
    NODE_HEIGHT,
    NODE_WIDTH,
    boxLabel,
    computeRadialLayout,
    tooltipFor,
} from './radial'

const doc: DocumentArtifact = {
    id: 'D',
    type: 'document',
    code: 'Doc',
    name: 'informe.pdf',
    description: 'informe.pdf',
    generationId: 'g1',
    documentName: 'informe.pdf',
    status: 'completed',
    createdAt: '2026-01-01T00:00:00Z',
}

const cluster: ClusterArtifact = {
    id: 'C',
    type: 'cluster',
    code: 'Clúster',
    name: 'Clúster',
    description: 'Clúster',
    clusterLabel: 1,
    rawDescription: null,
}

const req = (id: string, name = `Nombre ${id}`): RequirementArtifact => ({
    id,
    type: 'requirement',
    code: `RF-${id}`,
    name,
    description: '',
    sourceText: null,
    unassigned: false,
    covered: null,
})

const tc = (id: string): TestCaseArtifact => ({
    id,
    type: 'testcase',
    code: `CP-${id}`,
    name: `Caso ${id}`,
    description: 'Caso',
    title: `Caso ${id}`,
    objective: null,
    expectedResult: null,
    stepsCount: 1,
})

const link = (artifact: Artifact, direction: 'down' | 'up'): NeighborLink => ({
    artifact,
    direction,
    relation: { source: 'origen', target: artifact.id, kind: 'contiene' },
})

const noSummary = () => ''
const summaries: Record<string, string> = { D: '2 RF', C: '1 RF' }
const withSummary = (id: string) => summaries[id] ?? ''

describe('radial: etiquetas y tooltips', () => {
    it('boxLabel agrega el resumen debajo del código solo si existe', () => {
        expect(boxLabel(req('1'), '3 CP')).toBe('RF-1\n3 CP')
        expect(boxLabel(req('1'), '')).toBe('RF-1')
    })

    it('tooltipFor compone tipo, nombre distinto, resumen y nota de origen', () => {
        expect(tooltipFor(req('1'), '3 CP')).toBe('RF-1\nRequisito funcional · Nombre 1\n3 CP')
        expect(tooltipFor(req('1'), '')).toBe('RF-1\nRequisito funcional · Nombre 1')
        expect(tooltipFor(req('1'), '3 CP', true)).toBe(
            'RF-1\nRequisito funcional · Nombre 1\n3 CP\nNivel de origen · clic para volver',
        )
        // Cuando el nombre coincide con el código no se repite.
        expect(tooltipFor(cluster, '')).toBe('Clúster\nClúster semántico')
        // Los nombres muy largos se recortan con elipsis.
        const longName = 'x'.repeat(200)
        const tooltip = tooltipFor(req('1', longName), '')
        expect(tooltip).toContain('…')
        expect(tooltip).toContain('Requisito funcional · ')
        expect(tooltip.split('\n')[1].endsWith('…')).toBe(true)
    })

    it('exporta las constantes de tamaño y el tope de agrupación', () => {
        expect(NODE_WIDTH).toBe(164)
        expect(NODE_HEIGHT).toBe(54)
        expect(CENTER_WIDTH).toBe(228)
        expect(CENTER_HEIGHT).toBe(92)
        expect(MAX_PER_GROUP).toBe(12)
    })
})

describe('radial: computeRadialLayout', () => {
    it('sin vecinos ni recorrido solo ubica el foco en el centro', () => {
        for (const trail of [[doc], []]) {
            const layout = computeRadialLayout(doc, [], trail, new Set(), withSummary)
            expect(layout.centerId).toBe('D')
            expect(layout.rings).toEqual([])
            expect(layout.nodes).toEqual([
                {
                    id: 'D',
                    kind: 'center',
                    artifactType: 'document',
                    artifactId: 'D',
                    label: 'Doc\n2 RF',
                    tooltip: 'Doc\nDocumento · informe.pdf\n2 RF',
                    direction: 'self',
                    ringIndex: 0,
                    x: 0,
                    y: 0,
                },
            ])
        }
    })

    it('coloca los hijos directos en la primera órbita y marca los ancestros como origen', () => {
        const center = req('2')
        const links: NeighborLink[] = [
            link(tc('1'), 'down'),
            link(cluster, 'down'),
            link(doc, 'up'),
        ]
        const trail = [doc, cluster, center]
        const layout = computeRadialLayout(center, links, trail, new Set(), withSummary)
        expect(layout.rings).toEqual([
            { radius: 240, role: 'next', artifactType: 'testcase' },
            { radius: 385, role: 'origin', artifactType: 'cluster' },
            { radius: 500, role: 'origin', artifactType: 'document' },
        ])
        const byId = (id: string) => layout.nodes.find((node) => node.id === id)
        const child = byId('1')
        expect(child).toMatchObject({
            kind: 'artifact',
            artifactType: 'testcase',
            direction: 'down',
            ringIndex: 1,
            x: 0,
            y: -240,
            label: 'CP-1',
        })
        // El ancestro directo no se repite en la órbita interior aunque venga como down.
        expect(byId('C')).toMatchObject({
            kind: 'artifact',
            direction: 'up',
            ringIndex: 2,
            x: 0,
            y: 385,
            label: 'Clúster\n1 RF',
        })
        expect(byId('C')?.tooltip).toContain('Nivel de origen · clic para volver')
        expect(byId('D')).toMatchObject({
            direction: 'up',
            ringIndex: 3,
            x: -500,
            y: 0,
        })
        expect(layout.nodes.filter((node) => node.direction === 'down')).toHaveLength(1)
    })

    it('sin hijos usa fase de origen inicial y radios consecutivos', () => {
        const center = req('2')
        const links = [link(cluster, 'down'), link(doc, 'up')]
        const trail = [doc, cluster, center]
        const layout = computeRadialLayout(center, links, trail, new Set(), noSummary)
        expect(layout.rings.map((ring) => ring.radius)).toEqual([230, 345])
        expect(layout.rings.every((ring) => ring.role === 'origin')).toBe(true)
        const originNode = layout.nodes.find((node) => node.id === 'C')
        expect(originNode).toMatchObject({ ringIndex: 1, direction: 'up' })
        expect(Number.isFinite(originNode?.x)).toBe(true)
        expect(Number.isFinite(originNode?.y)).toBe(true)
    })

    it('ordena por tipo y calcula el radio según la cantidad de nodos', () => {
        const layout = computeRadialLayout(
            doc,
            [link(req('1'), 'down'), link(req('2'), 'down'), link(tc('C1'), 'down')],
            [doc],
            new Set(),
            noSummary,
        )
        expect(layout.rings).toEqual([
            { radius: 290, role: 'next', artifactType: 'requirement' },
        ])
        expect(layout.nodes[1]).toMatchObject({ id: '1', ringIndex: 1, x: 0, y: -290 })
        expect(layout.nodes[3]).toMatchObject({
            id: 'C1',
            artifactType: 'testcase',
            ringIndex: 1,
        })
        expect(layout.nodes[0].id).toBe('D')
    })

    it('con hasta cuatro nodos usa radio base 290 y con doce crece por necesidad', () => {
        const four = computeRadialLayout(
            doc,
            ['1', '2', '3', '4'].map((id) => link(req(id), 'down')),
            [doc],
            new Set(),
            noSummary,
        )
        expect(four.rings[0].radius).toBe(290)
        const twelveLinks = Array.from({ length: 12 }, (_, i) => link(req(String(i)), 'down'))
        const twelve = computeRadialLayout(doc, twelveLinks, [doc], new Set(), noSummary)
        expect(twelve.nodes.filter((node) => node.kind === 'artifact')).toHaveLength(12)
        expect(twelve.rings[0].radius).toBeCloseTo(362.87, 1)
    })

    it('agrupa en bloques «N · expandir» cuando supera el máximo y expande los grupos pedidos', () => {
        const many = Array.from({ length: 30 }, (_, i) => link(req(String(i)), 'down'))
        const grouped = computeRadialLayout(doc, many, [doc], new Set(), noSummary)
        expect(grouped.nodes).toHaveLength(4)
        const groupNodes = grouped.nodes.filter((node) => node.kind === 'group')
        expect(groupNodes).toHaveLength(3)
        expect(groupNodes[0]).toMatchObject({
            id: 'group:grp:down:requirement:0',
            groupKey: 'grp:down:requirement:0',
            artifactType: 'requirement',
            direction: 'down',
            label: '10 requisitos · expandir',
            tooltip: 'Grupo de 10 requisitos\nClic para expandirlo',
            ringIndex: 1,
        })
        expect(groupNodes[0].artifactId).toBeUndefined()

        const expanded = computeRadialLayout(
            doc,
            many,
            [doc],
            new Set(['grp:down:requirement:0']),
            noSummary,
        )
        const children = expanded.nodes.filter((node) => node.kind === 'artifact')
        expect(children).toHaveLength(10)
        expect(children.map((node) => node.id)).toEqual(
            Array.from({ length: 10 }, (_, i) => String(i)),
        )
        expect(expanded.nodes.filter((node) => node.kind === 'group')).toHaveLength(2)
    })

    it('con trece nodos reparte en dos grupos de 7 y 6', () => {
        const thirteen = Array.from({ length: 13 }, (_, i) => link(req(String(i)), 'down'))
        const layout = computeRadialLayout(doc, thirteen, [doc], new Set(), noSummary)
        const groups = layout.nodes.filter((node) => node.kind === 'group')
        expect(groups.map((node) => node.label)).toEqual([
            '7 requisitos · expandir',
            '6 requisitos · expandir',
        ])
    })
})
