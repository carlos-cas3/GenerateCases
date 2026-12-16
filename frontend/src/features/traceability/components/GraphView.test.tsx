import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
    Artifact,
    ClusterArtifact,
    Dataset,
    DocumentArtifact,
    Relation,
    RequirementArtifact,
    StoryArtifact,
    TestCaseArtifact,
} from '../types'
import { TraceabilityGraph } from '../services/traceabilityGraph'
import { GraphView } from './GraphView'

const cyMock = vi.hoisted(() => {
    type Handler = (event: { target: unknown }) => void
    type ZoomCall = number | { level: number; renderedPosition?: { x: number; y: number } }

    interface NodeDefinition {
        group?: string
        data?: Record<string, unknown>
        position?: { x: number; y: number }
        classes?: string
    }

    interface CoreOptions {
        container?: HTMLElement
        style?: Array<{ selector: string; style: Record<string, unknown> }>
        elements?: NodeDefinition[]
        [key: string]: unknown
    }

    interface HandlerEntry {
        event: string
        selector?: string
        handler: Handler
    }

    class FakeNode {
        dataMap: Record<string, unknown>
        position: { x: number; y: number }
        classes: string[]
        width: number
        height: number
        core: FakeCore

        constructor(definition: NodeDefinition, core: FakeCore) {
            this.dataMap = { ...(definition.data ?? {}) }
            this.position = definition.position ? { ...definition.position } : { x: 0, y: 0 }
            this.classes = (definition.classes ?? '').split(' ').filter(Boolean)
            this.core = core
            this.width = this.classes.includes('center') ? 228 : 164
            this.height = this.classes.includes('center') ? 92 : 54
        }

        data(): Record<string, unknown>
        data(key: string): unknown
        data(key?: string) {
            return key === undefined ? this.dataMap : this.dataMap[key]
        }

        renderedPosition() {
            return {
                x: this.position.x * this.core.zoomValue + this.core.panValue.x,
                y: this.position.y * this.core.zoomValue + this.core.panValue.y,
            }
        }

        renderedOuterWidth() {
            return this.width * this.core.zoomValue
        }

        renderedOuterHeight() {
            return this.height * this.core.zoomValue
        }

        addClass(name: string) {
            if (!this.classes.includes(name)) this.classes.push(name)
        }

        removeClass(name: string) {
            this.classes = this.classes.filter((item) => item !== name)
        }
    }

    class FakeCollection {
        items: FakeNode[]

        constructor(items: FakeNode[]) {
            this.items = items
        }

        get length() {
            return this.items.length
        }

        forEach(callback: (node: FakeNode) => void) {
            this.items.forEach(callback)
        }

        filter(predicate: (node: FakeNode) => boolean) {
            return new FakeCollection(this.items.filter(predicate))
        }

        boundingBox() {
            if (this.items.length === 0) return { x1: 0, y1: 0, x2: 0, y2: 0 }
            const xs = this.items.map((node) => node.position.x)
            const ys = this.items.map((node) => node.position.y)
            return {
                x1: Math.min(...xs),
                y1: Math.min(...ys),
                x2: Math.max(...xs),
                y2: Math.max(...ys),
            }
        }
    }

    class FakeCore {
        options: CoreOptions
        containerResult: HTMLElement | null
        panValue = { x: 0, y: 0 }
        zoomValue = 1
        destroyedFlag = false
        destroyCalls = 0
        resizeCalls = 0
        batchCalls = 0
        elementsRemoveCalls = 0
        nodesList: FakeNode[] = []
        addCalls: NodeDefinition[][] = []
        zoomCalls: ZoomCall[] = []
        panCalls: Array<{ x: number; y: number }> = []
        animateCalls: Array<{
            zoom: number
            pan: { x: number; y: number }
            duration: number
            easing: string
        }> = []
        onCalls: Array<{ event: string; selector?: string }> = []
        operations: string[] = []
        extentValue = { x1: -400, y1: -300, x2: 400, y2: 300 }
        handlers: HandlerEntry[] = []

        constructor(options: CoreOptions) {
            this.options = options
            this.containerResult = options.container ?? null
        }

        container() {
            return this.containerResult
        }

        destroyed() {
            return this.destroyedFlag
        }

        destroy() {
            this.destroyedFlag = true
            this.destroyCalls += 1
        }

        on(event: string, selectorOrHandler: string | Handler, maybeHandler?: Handler) {
            const selector = typeof selectorOrHandler === 'string' ? selectorOrHandler : undefined
            const handler = typeof selectorOrHandler === 'string' ? maybeHandler : selectorOrHandler
            if (!handler) return this
            for (const name of event.split(' ')) {
                this.handlers.push({ event: name, selector, handler })
                this.onCalls.push({ event: name, selector })
            }
            return this
        }

        emit(event: string, target: unknown) {
            for (const name of event.split(' ')) {
                for (const entry of [...this.handlers]) {
                    if (entry.event !== name) continue
                    if (entry.selector === 'node' && !(target instanceof FakeNode)) continue
                    if (entry.selector !== undefined && entry.selector !== 'node') continue
                    entry.handler({ target })
                }
            }
        }

        nodes() {
            return new FakeCollection(this.nodesList)
        }

        pan(): { x: number; y: number }
        pan(next: { x: number; y: number }): { x: number; y: number }
        pan(next?: { x: number; y: number }) {
            if (!next) return this.panValue
            this.panValue = { ...next }
            this.panCalls.push({ ...next })
            return this.panValue
        }

        zoom(): number
        zoom(next: ZoomCall): number
        zoom(next?: ZoomCall) {
            if (next === undefined) return this.zoomValue
            const level = typeof next === 'number' ? next : next.level
            this.zoomCalls.push(typeof next === 'number' ? next : { ...next })
            this.zoomValue = level
            return this.zoomValue
        }

        extent() {
            return this.extentValue
        }

        animate(
            options: { zoom: number; pan: { x: number; y: number } },
            animation: { duration: number; easing: string },
        ) {
            this.animateCalls.push({
                zoom: options.zoom,
                pan: options.pan,
                duration: animation.duration,
                easing: animation.easing,
            })
            this.zoomValue = options.zoom
            this.panValue = { ...options.pan }
        }

        batch(callback: () => void) {
            this.batchCalls += 1
            callback()
            return this
        }

        elements() {
            return {
                remove: () => {
                    this.elementsRemoveCalls += 1
                    this.operations.push('remove')
                    this.nodesList = []
                },
            }
        }

        add(definitions: NodeDefinition[]) {
            this.operations.push('add')
            this.addCalls.push(definitions)
            for (const definition of definitions) {
                this.nodesList.push(new FakeNode(definition, this))
            }
            return this.nodes()
        }

        resize() {
            this.resizeCalls += 1
        }
    }

    const cores: FakeCore[] = []
    const create = (options: CoreOptions) => {
        const core = new FakeCore(options)
        cores.push(core)
        return core
    }

    return { cores, create, FakeCore, FakeNode }
})

vi.mock('cytoscape', () => ({
    default: (options: Parameters<typeof cyMock.create>[0]) => cyMock.create(options),
}))

interface MinimapMockProps {
    nodes: Array<{ id: string; x: number; y: number; color: string; kind: string }>
    rings: Array<{ radius: number; role: string; artifactType: string }>
    viewport: { x1: number; y1: number; x2: number; y2: number }
    onNavigate: (x: number, y: number) => void
}

const minimapMock = vi.hoisted(() => ({
    latest: null as MinimapMockProps | null,
}))

vi.mock('./Minimap', () => ({
    Minimap: (props: MinimapMockProps) => {
        minimapMock.latest = props
        return null
    },
}))

class FakeResizeObserver {
    static instances: FakeResizeObserver[] = []
    readonly observed: Element[] = []
    disconnected = false
    private readonly callback: ResizeObserverCallback

    constructor(callback: ResizeObserverCallback) {
        this.callback = callback
        FakeResizeObserver.instances.push(this)
    }

    observe(target: Element) {
        this.observed.push(target)
    }

    unobserve() {}

    disconnect() {
        this.disconnected = true
    }

    trigger() {
        this.callback([], this as unknown as ResizeObserver)
    }
}

const documentArtifact: DocumentArtifact = {
    id: 'D',
    type: 'document',
    code: 'DOC-1',
    name: 'informe.pdf',
    description: 'informe.pdf',
    generationId: 'g1',
    documentName: 'informe.pdf',
    status: 'completed',
    createdAt: '2026-01-01T00:00:00Z',
}

const clusterArtifact: ClusterArtifact = {
    id: 'c1',
    type: 'cluster',
    code: 'C1',
    name: 'Clúster 1',
    description: 'Clúster 1',
    clusterLabel: 1,
    rawDescription: null,
}

const requirementArtifact = (id: string, code: string): RequirementArtifact => ({
    id,
    type: 'requirement',
    code,
    name: `Requisito ${id}`,
    description: '',
    sourceText: null,
    unassigned: false,
    covered: null,
})

const storyArtifact: StoryArtifact = {
    id: 's1',
    type: 'story',
    code: 'HU-1',
    name: 'Historia 1',
    description: '',
    originalText: 'Como usuario quiero algo',
    role: null,
    action: null,
    goal: null,
    validationStatus: null,
    classification: 'candidata_funcional',
    classificationRationale: null,
    clarificationItems: [],
    position: null,
}

const testCaseArtifact = (id: string, code: string): TestCaseArtifact => ({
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

const baseDataset = (): Dataset => ({
    rootId: 'D',
    clustered: true,
    artifacts: [
        documentArtifact,
        clusterArtifact,
        requirementArtifact('r1', 'RF-1'),
        requirementArtifact('r2', 'RF-2'),
        storyArtifact,
        testCaseArtifact('t1', 'CP-1'),
        testCaseArtifact('t2', 'CP-2'),
    ],
    relations: [
        { source: 'D', target: 'c1', kind: 'contiene', synthetic: true },
        { source: 'c1', target: 'r1', kind: 'contiene' },
        { source: 'c1', target: 'r2', kind: 'contiene' },
        { source: 'r1', target: 's1', kind: 'deriva' },
        { source: 'r1', target: 't1', kind: 'verifica' },
    ],
})

const groupDataset = (): Dataset => {
    const requirements = Array.from({ length: 14 }, (_, index) =>
        requirementArtifact(`g${index + 1}`, `RF-G${index + 1}`),
    )
    const testCases = Array.from({ length: 14 }, (_, index) =>
        testCaseArtifact(`tc${index + 1}`, `CP-G${index + 1}`),
    )
    const relations: Relation[] = [
        ...requirements.map((artifact) => ({
            source: 'D',
            target: artifact.id,
            kind: 'contiene' as const,
            synthetic: true,
        })),
        ...testCases.map((artifact) => ({
            source: 'g1',
            target: artifact.id,
            kind: 'verifica' as const,
        })),
    ]
    return {
        rootId: 'D',
        clustered: false,
        artifacts: [documentArtifact, ...requirements, ...testCases],
        relations,
    }
}

const baseGraph = new TraceabilityGraph(baseDataset())

const createCallbacks = () => ({
    onSelect: vi.fn<(artifactId: string) => void>(),
    onShowDetails: vi.fn<(artifactId: string) => void>(),
    onHome: vi.fn<() => void>(),
})

type GraphCallbacks = ReturnType<typeof createCallbacks>

const graphElement = (
    graph: TraceabilityGraph,
    focusId: string,
    trail: Artifact[],
    callbacks: GraphCallbacks,
) => (
    <GraphView
        graph={graph}
        focusId={focusId}
        trail={trail}
        onSelect={callbacks.onSelect}
        onShowDetails={callbacks.onShowDetails}
        onHome={callbacks.onHome}
    />
)

const renderGraphView = (options: {
    graph: TraceabilityGraph
    focusId?: string
    trail?: Artifact[]
    callbacks?: GraphCallbacks
}) => {
    const focusId = options.focusId ?? options.graph.rootId
    const trail = options.trail ?? options.graph.getPath(focusId)
    const callbacks = options.callbacks ?? createCallbacks()
    const view = render(graphElement(options.graph, focusId, trail, callbacks))
    return { ...view, callbacks, focusId, trail, graph: options.graph }
}

const getCore = () => {
    const core = cyMock.cores[0]
    if (!core) throw new Error('Cytoscape no fue instanciado')
    return core
}

const findNode = (core: ReturnType<typeof getCore>, id: string) => {
    const node = core.nodesList.find((item) => item.data('id') === id)
    if (!node) throw new Error(`Nodo no encontrado: ${id}`)
    return node
}

const lastDefinitions = (core: ReturnType<typeof getCore>) => {
    const calls = core.addCalls
    return calls[calls.length - 1] ?? []
}

const activeObserver = () => {
    const observer = FakeResizeObserver.instances[0]
    if (!observer) throw new Error('ResizeObserver no fue instanciado')
    return observer
}

const setCanvasSize = (element: HTMLElement, width: number, height: number) => {
    Object.defineProperty(element, 'clientWidth', { configurable: true, value: width })
    Object.defineProperty(element, 'clientHeight', { configurable: true, value: height })
}

const advance = (ms: number) => {
    act(() => {
        vi.advanceTimersByTime(ms)
    })
}

const zoomLevelOf = (call: unknown): number => {
    if (typeof call === 'number') return call
    return (call as { level: number }).level
}

beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    cyMock.cores.length = 0
    FakeResizeObserver.instances.length = 0
    minimapMock.latest = null
})

afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, '__traceabilityGraph')
})

describe('GraphView: montaje y opciones de Cytoscape', () => {
    it('crea una única instancia con estilos y opciones y la destruye al desmontar', () => {
        const { unmount } = renderGraphView({ graph: baseGraph })
        const canvas = screen.getByTestId('graph-canvas')
        const core = getCore()

        expect(cyMock.cores).toHaveLength(1)
        expect(core.container()).toBe(canvas)
        expect(core.options).toMatchObject({
            elements: [],
            minZoom: 0.12,
            maxZoom: 2.6,
            boxSelectionEnabled: false,
            autoungrabify: true,
            userPanningEnabled: true,
            userZoomingEnabled: false,
        })

        const style = core.options.style ?? []
        expect(style).toHaveLength(6)
        expect(style.map((entry) => entry.selector)).toEqual([
            'node',
            'node.center',
            'node.group',
            'node.origin',
            'node.hover',
            'node.gap',
        ])
        expect(style[0]?.style['background-color']).toBe('data(color)')
        expect(style[1]?.style.width).toBe(228)
        expect(style[5]?.style['border-color']).toBe('#b42318')

        expect(core.onCalls.map((call) => call.event)).toEqual(
            expect.arrayContaining([
                'tap',
                'mouseover',
                'mouseout',
                'viewport',
                'pan',
                'zoom',
                'tapstart',
                'tapend',
            ]),
        )
        expect(activeObserver().observed).toEqual([canvas])
        expect((window as unknown as Record<string, unknown>).__traceabilityGraph).toBe(core)
        expect(document.querySelector('.graph-fade')).toHaveClass('active')

        unmount()

        expect(core.destroyCalls).toBe(1)
        expect(core.destroyed()).toBe(true)
        expect(activeObserver().disconnected).toBe(true)
        advance(200)
        expect(core.addCalls).toHaveLength(0)
        act(() => {
            core.emit('viewport', core)
        })
        expect(core.zoomCalls).toHaveLength(0)
    })

    it('no construye nodos si el foco no existe y conserva el fundido activo', () => {
        renderGraphView({ graph: baseGraph, focusId: 'inexistente', trail: [] })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)

        advance(130)

        const core = getCore()
        expect(core.addCalls).toHaveLength(0)
        expect(core.elementsRemoveCalls).toBe(0)
        expect(document.querySelector('.graph-fade')).toHaveClass('active')
        expect(minimapMock.latest?.nodes).toHaveLength(0)
    })

    it('omite el layout si la instancia ya estaba destruida al vencer el temporizador', () => {
        renderGraphView({ graph: baseGraph })
        const core = getCore()
        core.destroyedFlag = true

        advance(130)

        expect(core.addCalls).toHaveLength(0)
        expect(core.elementsRemoveCalls).toBe(0)
    })
})

describe('GraphView: layout, estilos y marcadores', () => {
    it('pinta anillos, marcadores y minimapa con el layout radial y oculta el fundido al terminar', () => {
        const { callbacks } = renderGraphView({ graph: baseGraph })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)

        advance(90)

        const core = getCore()
        expect(core.addCalls).toHaveLength(1)
        const definitions = lastDefinitions(core)
        expect(definitions).toHaveLength(2)
        expect(definitions[0]).toMatchObject({
            group: 'nodes',
            classes: 'center',
            position: { x: 0, y: 0 },
            data: {
                id: 'D',
                kind: 'center',
                artifactId: 'D',
                code: 'DOC-1',
                groupKey: '',
                color: '#3b82f6',
                ringIndex: 0,
            },
        })
        expect(definitions[1]).toMatchObject({
            classes: 'orbit',
            data: {
                id: 'c1',
                kind: 'artifact',
                artifactId: 'c1',
                code: 'C1',
                color: '#8b5cf6',
                ringIndex: 1,
            },
        })
        expect(core.operations).toEqual(['remove', 'add'])
        expect(core.panCalls.at(-1)).toEqual({ x: 400, y: 300 })
        expect(typeof core.zoomCalls.at(-1)).toBe('number')

        const marker = screen.getByRole('button', { name: 'Ver detalles de DOC-1' })
        expect(marker).toHaveClass('node-marker', 'hidden')
        expect(minimapMock.latest?.nodes).toHaveLength(2)
        expect(minimapMock.latest?.rings).toHaveLength(1)
        expect(minimapMock.latest?.viewport).toEqual(core.extentValue)
        expect(minimapMock.latest?.nodes[0]).toMatchObject({
            id: 'D',
            kind: 'center',
            color: '#ffffff',
        })
        expect(minimapMock.latest?.nodes[1]).toMatchObject({
            id: 'c1',
            kind: 'artifact',
            color: '#8b5cf6',
        })

        const zoomLevel = core.zoomValue
        const width = 228 * zoomLevel
        const height = 92 * zoomLevel
        const inset = (Math.min(width, height) / 4) * (1 - Math.SQRT1_2)
        expect(Number.parseFloat(marker.style.left)).toBeCloseTo(400 + width / 2 - inset, 1)
        expect(Number.parseFloat(marker.style.top)).toBeCloseTo(300 - height / 2 + inset, 1)

        const circles = document.querySelectorAll('.orbit-svg circle')
        expect(circles).toHaveLength(1)
        expect(circles[0]).toHaveAttribute('stroke', '#8b5cf6')
        expect(Number.parseFloat(circles[0]?.getAttribute('r') ?? '0')).toBeGreaterThan(0)
        expect(document.querySelector('.graph-fade')).toHaveClass('active')

        advance(40)

        expect(marker).not.toHaveClass('hidden')
        expect(document.querySelector('.graph-fade')).not.toHaveClass('active')
        expect(screen.queryByRole('button', { name: 'Inicio: volver al documento' })).toBeNull()

        fireEvent.click(marker)
        expect(callbacks.onShowDetails).toHaveBeenCalledWith('D')
    })

    it('actualiza nodos, anillos y ancestros cuando cambian foco, recorrido o grafo', () => {
        const callbacks = createCallbacks()
        const { rerender } = renderGraphView({ graph: baseGraph, callbacks })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)
        const core = getCore()
        expect(lastDefinitions(core)).toHaveLength(2)

        rerender(graphElement(baseGraph, 'r1', baseGraph.getPath('r1'), callbacks))
        advance(130)

        expect(core.addCalls).toHaveLength(2)
        expect(core.elementsRemoveCalls).toBe(2)
        expect(core.operations.slice(-2)).toEqual(['remove', 'add'])
        const r1Definitions = lastDefinitions(core)
        expect(r1Definitions).toHaveLength(5)
        const definitionOf = (id: string) =>
            r1Definitions.find((definition) => definition.data?.id === id)
        expect(definitionOf('r1')?.classes).toBe('center')
        expect(definitionOf('t1')?.classes).toBe('orbit')
        expect(definitionOf('s1')?.classes).toBe('orbit')
        expect(definitionOf('c1')?.classes).toBe('orbit origin')
        expect(definitionOf('D')?.classes).toBe('orbit origin')
        const circles = Array.from(document.querySelectorAll('.orbit-svg circle'))
        expect(circles).toHaveLength(3)
        expect(circles[0]).not.toHaveAttribute('stroke-dasharray')
        expect(circles[1]).toHaveAttribute('stroke-dasharray', '10 6')
        expect(circles[2]).toHaveAttribute('stroke-dasharray', '2 6')
        expect(circles[0]).toHaveAttribute('stroke', '#10b981')
        expect(circles[1]).toHaveAttribute('stroke', '#8b5cf6')
        expect(circles[2]).toHaveAttribute('stroke', '#3b82f6')
        expect(document.querySelectorAll('.node-marker')).toHaveLength(5)
        expect(screen.getByRole('button', { name: 'Inicio: volver al documento' })).toBeInTheDocument()

        rerender(graphElement(baseGraph, 'r1', [], callbacks))
        advance(130)
        expect(lastDefinitions(core)).toHaveLength(3)
        expect(document.querySelectorAll('.node-marker')).toHaveLength(3)
        expect(screen.getByRole('button', { name: 'Inicio: volver al documento' })).toBeInTheDocument()

        const otherGraph = new TraceabilityGraph(baseDataset())
        rerender(graphElement(otherGraph, 'D', otherGraph.getPath('D'), callbacks))
        advance(130)
        expect(core.addCalls).toHaveLength(4)
        expect(lastDefinitions(core)).toHaveLength(2)
        expect(screen.queryByRole('button', { name: 'Inicio: volver al documento' })).toBeNull()
    })

    it('marca con gap los artefactos con hueco, con origin los ancestros y vuelve con Inicio', () => {
        const { callbacks } = renderGraphView({ graph: baseGraph, focusId: 'c1' })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)

        const core = getCore()
        const definitions = lastDefinitions(core)
        expect(definitions).toHaveLength(4)
        const definitionOf = (id: string) =>
            definitions.find((definition) => definition.data?.id === id)
        expect(definitionOf('c1')?.classes).toBe('center')
        expect(definitionOf('r1')?.classes).toBe('orbit')
        expect(definitionOf('r2')?.classes).toBe('orbit gap')
        expect(definitionOf('D')?.classes).toBe('orbit origin')
        expect(definitionOf('r2')?.data).toMatchObject({ code: 'RF-2', ringIndex: 1 })
        expect(document.querySelectorAll('.orbit-svg circle')).toHaveLength(2)

        const home = screen.getByRole('button', { name: 'Inicio: volver al documento' })
        expect(home).toHaveAttribute('title', 'Volver al documento')
        fireEvent.click(home)
        expect(callbacks.onHome).toHaveBeenCalledTimes(1)
    })
})

describe('GraphView: eventos, tooltip y navegación', () => {
    it('selecciona artefactos al hacer tap y muestra tooltip y hover al pasar el ratón', () => {
        const { callbacks } = renderGraphView({ graph: baseGraph })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)

        const core = getCore()
        const centerNode = findNode(core, 'D')
        const clusterNode = findNode(core, 'c1')
        const tooltip = () => document.querySelector('.graph-tooltip')

        expect(tooltip()).toBeNull()
        act(() => {
            core.emit('tap', clusterNode)
        })
        expect(callbacks.onSelect).toHaveBeenCalledWith('c1')
        act(() => {
            core.emit('tap', centerNode)
        })
        expect(callbacks.onSelect).toHaveBeenCalledWith('D')
        expect(callbacks.onSelect).toHaveBeenCalledTimes(2)

        act(() => {
            core.emit('mouseover', clusterNode)
        })
        expect(clusterNode.classes).toContain('hover')
        const aboveTooltip = tooltip() as HTMLElement | null
        expect(aboveTooltip).not.toBeNull()
        expect(aboveTooltip?.textContent).toBe(String(clusterNode.data('tooltip')))
        const clusterPosition = clusterNode.renderedPosition()
        expect(aboveTooltip?.style.left).toBe('400px')
        expect(Number.parseFloat(aboveTooltip?.style.top ?? '')).toBeCloseTo(
            clusterPosition.y - 14,
            1,
        )

        act(() => {
            core.emit('mouseout', clusterNode)
        })
        expect(clusterNode.classes).not.toContain('hover')
        expect(tooltip()).toBeNull()

        const centerTooltip = centerNode.data('tooltip')
        centerNode.dataMap.tooltip = undefined
        act(() => {
            core.emit('mouseover', centerNode)
        })
        expect(tooltip()?.textContent).toBe('')
        act(() => {
            core.emit('mouseout', centerNode)
        })
        centerNode.dataMap.tooltip = centerTooltip

        act(() => {
            core.pan({ x: 400, y: 0 })
        })
        act(() => {
            core.emit('mouseover', centerNode)
        })
        const belowTooltip = tooltip() as HTMLElement | null
        expect(belowTooltip?.style.left).toBe('400px')
        expect(belowTooltip?.style.top).toBe('18px')

        act(() => {
            core.emit('pan zoom', core)
        })
        expect(tooltip()).toBeNull()
    })

    it('oculta marcadores e Inicio durante el arrastre del fondo y los restaura al soltar', () => {
        renderGraphView({ graph: baseGraph, focusId: 'c1' })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)

        const core = getCore()
        const marker = screen.getByRole('button', { name: 'Ver detalles de RF-1' })
        const home = screen.getByRole('button', { name: 'Inicio: volver al documento' })
        expect(marker).not.toHaveClass('hidden')
        expect(home).not.toHaveClass('hidden')

        const node = findNode(core, 'r1')
        act(() => {
            core.emit('tapstart', node)
        })
        expect(marker).not.toHaveClass('hidden')
        expect(home).not.toHaveClass('hidden')

        act(() => {
            core.emit('tapstart', core)
        })
        expect(marker).toHaveClass('hidden')
        expect(home).toHaveClass('hidden')

        core.zoomValue = 0.4
        act(() => {
            core.emit('tapend', core)
        })
        expect(marker).not.toHaveClass('hidden')
        expect(home).not.toHaveClass('hidden')
        expect(marker.style.width).toBe('14px')
        expect(home.style.fontSize).toBe('10px')
        expect(document.querySelector('.orbit-svg circle')).toHaveAttribute('r', '96')
    })

    it('ajusta el tamaño de marcadores e Inicio al zoom con sus topes', () => {
        renderGraphView({ graph: baseGraph, focusId: 'c1' })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)

        const core = getCore()
        core.zoomValue = 2.4
        act(() => {
            core.emit('viewport', core)
        })

        const marker = screen.getByRole('button', { name: 'Ver detalles de RF-1' })
        const home = screen.getByRole('button', { name: 'Inicio: volver al documento' })
        expect(marker.style.width).toBe('22px')
        expect(marker.style.height).toBe('22px')
        expect(marker.style.fontSize).toBe('14px')
        expect(home.style.fontSize).toBe('14px')
    })

    it('ignora la sincronización de vista cuando la instancia está destruida', () => {
        renderGraphView({ graph: baseGraph })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)

        const core = getCore()
        const zoomCallsBefore = core.zoomCalls.length
        core.destroyedFlag = true
        act(() => {
            core.emit('viewport', core)
        })
        expect(core.zoomCalls).toHaveLength(zoomCallsBefore)
    })
})

describe('GraphView: rueda, controles y ResizeObserver', () => {
    it('gestiona la rueda con zoom al cursor, topes, deltaMode y exclusión del minimapa', () => {
        renderGraphView({ graph: baseGraph })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)

        const core = getCore()
        vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
            x: 10,
            y: 20,
            left: 10,
            top: 20,
            right: 810,
            bottom: 620,
            width: 800,
            height: 600,
            toJSON: () => ({}),
        })
        core.zoomValue = 1
        core.zoomCalls.length = 0
        const targetListener = vi.fn()
        canvas.addEventListener('wheel', targetListener)

        const dispatchWheel = (options: {
            deltaY: number
            deltaMode?: number
            clientX?: number
            clientY?: number
            target?: Element
        }) => {
            const event = new WheelEvent('wheel', {
                deltaY: options.deltaY,
                deltaMode: options.deltaMode ?? 0,
                clientX: options.clientX ?? 0,
                clientY: options.clientY ?? 0,
                bubbles: true,
                cancelable: true,
            })
            act(() => {
                ;(options.target ?? canvas).dispatchEvent(event)
            })
            return event
        }

        const normal = dispatchWheel({ deltaY: -120, clientX: 510, clientY: 320 })
        expect(normal.defaultPrevented).toBe(true)
        expect(targetListener).not.toHaveBeenCalled()
        expect(core.zoomCalls).toHaveLength(1)
        expect(core.zoomCalls[0]).toMatchObject({ renderedPosition: { x: 500, y: 300 } })
        const firstLevel = zoomLevelOf(core.zoomCalls[0])
        expect(firstLevel).toBeCloseTo(Math.exp(120 * 0.0018), 5)

        dispatchWheel({ deltaY: -10, deltaMode: 1 })
        expect(core.zoomCalls).toHaveLength(2)
        const secondLevel = zoomLevelOf(core.zoomCalls[1])
        expect(secondLevel).toBeCloseTo(firstLevel * Math.exp(160 * 0.0018), 5)

        dispatchWheel({ deltaY: 1, deltaMode: 2 })
        expect(core.zoomCalls).toHaveLength(3)
        const thirdLevel = zoomLevelOf(core.zoomCalls[2])
        expect(thirdLevel).toBeLessThan(secondLevel)

        const zeroDelta = dispatchWheel({ deltaY: 0 })
        expect(zeroDelta.defaultPrevented).toBe(true)
        expect(core.zoomCalls).toHaveLength(3)

        const title = document.querySelector<HTMLElement>('.minimap-title')
        if (!title) throw new Error('Falta el título del minimapa')
        const minimapEvent = dispatchWheel({ deltaY: -120, target: title })
        expect(minimapEvent.defaultPrevented).toBe(false)
        expect(core.zoomCalls).toHaveLength(3)

        core.zoomValue = 2.5
        dispatchWheel({ deltaY: -120 })
        expect(zoomLevelOf(core.zoomCalls.at(-1))).toBe(2.6)

        core.zoomValue = 0.15
        dispatchWheel({ deltaY: 400 })
        expect(zoomLevelOf(core.zoomCalls.at(-1))).toBe(0.12)
    })

    it('encuadra el foco al medir el contenedor y en el botón Centrar, con animación', () => {
        renderGraphView({ graph: baseGraph })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        const core = getCore()
        const centerButton = screen.getByRole('button', { name: 'Centrar foco' })

        fireEvent.click(centerButton)
        expect(core.animateCalls).toHaveLength(0)
        expect(core.zoomCalls).toHaveLength(0)

        setCanvasSize(canvas, 5, 600)
        fireEvent.click(centerButton)
        expect(core.animateCalls).toHaveLength(0)

        setCanvasSize(canvas, 800, 600)
        core.containerResult = null
        fireEvent.click(centerButton)
        expect(core.animateCalls).toHaveLength(0)
        core.containerResult = canvas

        advance(130)
        expect(core.zoomCalls).toHaveLength(1)
        expect(core.panCalls.at(-1)).toEqual({ x: 400, y: 300 })

        fireEvent.click(centerButton)
        expect(core.animateCalls).toHaveLength(1)
        const animation = core.animateCalls[0]
        expect(animation).toMatchObject({
            duration: 320,
            easing: 'ease-in-out-cubic',
            pan: { x: 400, y: 300 },
        })
        expect(animation?.zoom).toBeGreaterThanOrEqual(0.12)
        expect(animation?.zoom).toBeLessThanOrEqual(1.8)
    })

    it('acerca, aleja, centra y navega el encuadre desde los controles del minimapa', () => {
        renderGraphView({ graph: baseGraph })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)

        const core = getCore()
        core.zoomCalls.length = 0
        core.animateCalls.length = 0
        core.panCalls.length = 0
        core.zoomValue = 1

        fireEvent.click(screen.getByRole('button', { name: 'Acercar' }))
        expect(core.zoomCalls).toHaveLength(1)
        expect(zoomLevelOf(core.zoomCalls[0])).toBeCloseTo(1.25, 5)
        expect(core.zoomCalls[0]).toMatchObject({ renderedPosition: { x: 400, y: 300 } })

        fireEvent.click(screen.getByRole('button', { name: 'Alejar' }))
        expect(core.zoomCalls).toHaveLength(2)
        expect(zoomLevelOf(core.zoomCalls[1])).toBeCloseTo(1, 5)

        core.zoomValue = 2.5
        fireEvent.click(screen.getByRole('button', { name: 'Acercar' }))
        expect(zoomLevelOf(core.zoomCalls[2])).toBe(2.6)

        core.zoomValue = 0.15
        fireEvent.click(screen.getByRole('button', { name: 'Alejar' }))
        expect(zoomLevelOf(core.zoomCalls[3])).toBe(0.12)

        core.zoomValue = 1.5
        expect(minimapMock.latest).not.toBeNull()
        act(() => {
            minimapMock.latest?.onNavigate(120, -80)
        })
        expect(core.panCalls.at(-1)).toEqual({ x: 220, y: 420 })

        fireEvent.click(screen.getByRole('button', { name: 'Centrar foco' }))
        expect(core.animateCalls).toHaveLength(1)
        expect(core.animateCalls[0]).toMatchObject({
            duration: 320,
            pan: { x: 400, y: 300 },
        })
    })

    it('redimensiona y reencuadra solo cuando hay nodos al disparar ResizeObserver', () => {
        renderGraphView({ graph: baseGraph })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        const core = getCore()
        const observer = activeObserver()
        expect(observer.observed).toEqual([canvas])

        act(() => {
            observer.trigger()
        })
        expect(core.resizeCalls).toBe(1)
        expect(core.zoomCalls).toHaveLength(0)
        expect(minimapMock.latest?.rings).toHaveLength(0)

        advance(130)
        core.zoomCalls.length = 0
        core.panCalls.length = 0
        act(() => {
            observer.trigger()
        })
        expect(core.resizeCalls).toBe(2)
        expect(core.zoomCalls).toHaveLength(1)
        expect(core.panCalls.at(-1)).toEqual({ x: 400, y: 300 })
        expect(document.querySelectorAll('.orbit-svg circle')).toHaveLength(1)
    })
})

describe('GraphView: grupos', () => {
    it('agrupa por tipo, expande y colapsa grupos al hacer tap y reinicia al cambiar de foco', () => {
        const groupGraph = new TraceabilityGraph(groupDataset())
        const callbacks = createCallbacks()
        const { rerender } = renderGraphView({ graph: groupGraph, callbacks })
        const canvas = screen.getByTestId('graph-canvas')
        setCanvasSize(canvas, 800, 600)
        advance(130)

        const core = getCore()
        const groupedDefinitions = lastDefinitions(core)
        expect(groupedDefinitions).toHaveLength(3)
        const groupDefinition = groupedDefinitions.find(
            (definition) => definition.data?.id === 'group:grp:down:requirement:0',
        )
        expect(groupDefinition?.classes).toBe('group orbit')
        expect(groupDefinition?.data).toMatchObject({
            id: 'group:grp:down:requirement:0',
            kind: 'group',
            artifactId: '',
            code: '',
            groupKey: 'grp:down:requirement:0',
            ringIndex: 1,
        })
        expect(document.querySelectorAll('.node-marker')).toHaveLength(1)
        expect(minimapMock.latest?.nodes).toHaveLength(3)
        const miniGroup = minimapMock.latest?.nodes.find((node) => node.kind === 'group')
        expect(miniGroup).toMatchObject({ kind: 'group', color: '#f59e0b' })

        const groupNode = findNode(core, 'group:grp:down:requirement:0')
        const groupKey = groupNode.data('groupKey')
        groupNode.dataMap.groupKey = ''
        act(() => {
            core.emit('tap', groupNode)
        })
        expect(callbacks.onSelect).not.toHaveBeenCalled()
        groupNode.dataMap.groupKey = groupKey

        act(() => {
            core.emit('tap', groupNode)
        })
        expect(callbacks.onSelect).not.toHaveBeenCalled()
        advance(130)

        const expandedDefinitions = lastDefinitions(core)
        expect(expandedDefinitions).toHaveLength(9)
        expect(expandedDefinitions.filter((definition) => definition.data?.kind === 'artifact')).toHaveLength(7)
        expect(
            expandedDefinitions.some((definition) =>
                (definition.classes ?? '').split(' ').includes('gap'),
            ),
        ).toBe(true)
        expect(document.querySelectorAll('.node-marker')).toHaveLength(8)

        rerender(graphElement(groupGraph, 'g1', groupGraph.getPath('g1'), callbacks))
        advance(130)
        expect(lastDefinitions(core)).toHaveLength(4)

        const testCaseGroup = findNode(core, 'group:grp:down:testcase:0')
        act(() => {
            core.emit('tap', testCaseGroup)
        })
        advance(130)
        expect(lastDefinitions(core)).toHaveLength(10)

        const testCaseGroup1 = findNode(core, 'group:grp:down:testcase:1')
        act(() => {
            core.emit('tap', testCaseGroup1)
        })
        advance(130)
        expect(lastDefinitions(core)).toHaveLength(16)

        act(() => {
            core.emit('tap', testCaseGroup1)
        })
        advance(130)
        expect(lastDefinitions(core)).toHaveLength(10)

        act(() => {
            core.emit('tap', testCaseGroup)
        })
        advance(130)
        expect(lastDefinitions(core)).toHaveLength(4)
    })
})
