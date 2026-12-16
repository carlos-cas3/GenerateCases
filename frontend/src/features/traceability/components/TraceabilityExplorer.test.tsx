import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Generation } from '@/features/generation'
import { ApiError } from '@/shared/api'
import type { TestCaseDto, TraceabilityBundleDto } from '../services/traceabilityDto'
import { TOO_MANY_PAGES, traceabilityService } from '../services/traceabilityService'
import { TraceabilityExplorer } from './TraceabilityExplorer'

const cyMock = vi.hoisted(() => {
    interface NodeData {
        kind?: string
        artifactId?: string
        code?: string
        ringIndex?: number
        tooltip?: string
    }

    interface MockNode {
        data: (key?: string) => unknown
        renderedPosition: () => { x: number; y: number }
        renderedOuterWidth: () => number
        renderedOuterHeight: () => number
        addClass: () => void
        removeClass: () => void
    }

    type Handler = (event: unknown) => void

    const state: {
        nodeData: NodeData[]
        handlers: Record<string, Handler[]>
        added: unknown[][]
        destroyCalls: number
    } = {
        nodeData: [],
        handlers: {},
        added: [],
        destroyCalls: 0,
    }

    const createNode = (data: NodeData): MockNode => ({
        data: (key?: string) => (key === undefined ? data : data[key as keyof NodeData]),
        renderedPosition: () => ({ x: 120, y: 80 }),
        renderedOuterWidth: () => 164,
        renderedOuterHeight: () => 54,
        addClass: () => undefined,
        removeClass: () => undefined,
    })

    const createCollection = (list: MockNode[]) => {
        const collection = {
            length: list.length,
            filter: (predicate: (node: MockNode) => boolean) =>
                createCollection(list.filter(predicate)),
            forEach: (callback: (node: MockNode, index: number) => void) => {
                list.forEach(callback)
            },
            boundingBox: () => ({ x1: -200, y1: -150, x2: 200, y2: 150 }),
            remove: () => undefined,
            addClass: () => undefined,
            removeClass: () => undefined,
        }
        return collection
    }

    const createCy = () => {
        let destroyed = false
        let panValue = { x: 0, y: 0 }
        let zoomValue = 1

        return {
            on: (event: string, selectorOrHandler: string | Handler, maybeHandler?: Handler) => {
                const handler =
                    typeof selectorOrHandler === 'function' ? selectorOrHandler : maybeHandler
                if (!handler) return
                const handlers = state.handlers[event] ?? []
                handlers.push(handler)
                state.handlers[event] = handlers
            },
            destroyed: () => destroyed,
            pan: (next?: { x: number; y: number }) => {
                if (next) panValue = next
                return panValue
            },
            zoom: (next?: number | { level: number }) => {
                if (typeof next === 'number') zoomValue = next
                else if (next) zoomValue = next.level
                return zoomValue
            },
            extent: () => ({ x1: -400, y1: -300, x2: 400, y2: 300 }),
            nodes: () => createCollection(state.nodeData.map(createNode)),
            edges: () => createCollection([]),
            elements: () => ({ remove: () => undefined }),
            add: (definitions: unknown[]) => {
                state.added.push(definitions)
            },
            batch: (callback: () => void) => {
                callback()
            },
            resize: () => undefined,
            destroy: () => {
                destroyed = true
                state.destroyCalls += 1
            },
            container: () => null,
            animate: () => undefined,
            fit: () => undefined,
            layout: () => ({ run: () => undefined }),
            $id: () => null,
            getElementById: () => null,
            style: () => undefined,
        }
    }

    const reset = () => {
        state.nodeData = []
        state.handlers = {}
        state.added = []
        state.destroyCalls = 0
    }

    return { state, createCy, reset }
})

vi.mock('cytoscape', () => ({
    default: vi.fn(() => cyMock.createCy()),
}))

vi.mock('../services/traceabilityService', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../services/traceabilityService')>()
    return {
        ...actual,
        traceabilityService: {
            getBundle: vi.fn(),
            getTestCase: vi.fn(),
        },
    }
})

class ResizeObserverStub {
    observe = vi.fn<(target: Element) => void>()
    unobserve = vi.fn<(target: Element) => void>()
    disconnect = vi.fn<() => void>()
}

const getBundle = vi.mocked(traceabilityService.getBundle)
const getTestCase = vi.mocked(traceabilityService.getTestCase)

const generation = (overrides: Partial<Generation> = {}): Generation => ({
    id: 'gen-1',
    documentId: 'doc-1',
    documentName: 'informe.pdf',
    createdAt: '2026-01-01T10:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
    ...overrides,
})

const emptyBundle = (): TraceabilityBundleDto => ({
    userStories: [],
    requirements: [],
    clusters: { items: [], unassigned_requirement_ids: [] },
    testCases: [],
    traceability: [],
})

const bundleWithClusters = (): TraceabilityBundleDto => ({
    userStories: [
        {
            id: 's1',
            code: 'HU-1',
            original_text: 'Historia uno',
            role: 'usuario',
            action: 'entrar',
            goal: 'gestionar',
            validation_status: 'valid',
            classification: 'candidata_funcional',
            classification_rationale: 'Correcta',
            clarification_items: ['Aclarar algo'],
            position: 1,
            requirement_ids: ['r1'],
        },
        {
            id: 's2',
            code: 'HU-2',
            original_text: 'Historia dos sin requisito',
            classification: 'candidata_funcional',
            position: 2,
        },
    ],
    requirements: [
        {
            id: 'r1',
            code: 'RF-1',
            description: 'Req uno',
            source_text: 'Texto origen RF-1',
            user_story_ids: ['s1'],
        },
        {
            id: 'r2',
            code: 'RF-2',
            description: 'Req dos sin relación',
        },
    ],
    clusters: {
        unassigned_requirement_ids: ['r2'],
        items: [
            {
                id: 'c1',
                name: 'Cluster 1',
                description: 'Descripción clúster',
                cluster_label: 1,
                requirements: [{ requirement_id: 'r1', code: 'RF-1', description: 'Req uno' }],
            },
        ],
    },
    testCases: [
        {
            id: 't1',
            code: 'CP-1',
            title: 'Probar login',
            objective: 'Validar acceso',
            expected_result: 'Acceso correcto',
            steps_count: 1,
            requirement_ids: ['r1'],
            created_at: '2026-01-01T00:00:00Z',
        },
    ],
    traceability: [
        {
            requirement: { id: 'r1', code: 'RF-1', description: 'Req uno' },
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
            requirement: { id: 'r2', code: 'RF-2', description: 'Req dos sin relación' },
            user_stories: [],
            test_cases: [],
            covered: false,
        },
    ],
})

const bundleWithoutClusters = (): TraceabilityBundleDto => ({
    userStories: [
        {
            id: 's1',
            code: 'HU-1',
            original_text: 'Historia uno',
            classification: 'candidata_funcional',
            position: 1,
            requirement_ids: ['r1'],
        },
    ],
    requirements: [{ id: 'r1', code: 'RF-1', description: 'Req uno', user_story_ids: ['s1'] }],
    clusters: { items: [], unassigned_requirement_ids: [] },
    testCases: [
        {
            id: 't1',
            code: 'CP-1',
            title: 'Probar login',
            steps_count: 1,
            requirement_ids: ['r1'],
            created_at: '2026-01-01T00:00:00Z',
        },
    ],
    traceability: [
        {
            requirement: { id: 'r1', code: 'RF-1', description: 'Req uno' },
            user_stories: [{ id: 's1', code: 'HU-1' }],
            test_cases: [
                {
                    id: 't1',
                    code: 'CP-1',
                    title: 'Probar login',
                    relation_status: 'pending',
                },
            ],
            covered: true,
        },
    ],
})

const bundleWithTwoClusters = (): TraceabilityBundleDto => ({
    userStories: [],
    requirements: [],
    clusters: {
        unassigned_requirement_ids: [],
        items: [
            {
                id: 'c1',
                name: 'Cluster 1',
                description: 'Uno',
                cluster_label: 1,
                requirements: [],
            },
            {
                id: 'c2',
                name: 'Cluster 2',
                description: 'Dos',
                cluster_label: 2,
                requirements: [],
            },
        ],
    },
    testCases: [],
    traceability: [],
})

const testCaseDto = (overrides: Partial<TestCaseDto> = {}): TestCaseDto => ({
    id: 't1',
    code: 'CP-1',
    title: 'Probar login',
    objective: 'Validar acceso',
    expected_result: 'Acceso correcto',
    steps_count: 1,
    requirement_ids: ['r1'],
    created_at: '2026-01-01T00:00:00Z',
    preconditions: ['Estar registrado'],
    test_data: { usuario: 'demo' },
    steps: [
        {
            id: 'st1',
            step_number: 1,
            action: 'Ingresar credenciales',
            expected_result: 'Formulario enviado',
        },
    ],
    requirements: [
        {
            requirement_id: 'r1',
            requirement_code: 'RF-1',
            relation_status: 'validated',
            validation_method: 'Manual',
            validation_notes: 'Revisado',
        },
    ],
    ...overrides,
})

const emitCy = async (event: string, payload: unknown) => {
    const handlers = cyMock.state.handlers[event] ?? []
    await act(async () => {
        handlers.forEach((handler) => handler(payload))
    })
}

beforeEach(() => {
    cyMock.reset()
    getBundle.mockReset()
    getTestCase.mockReset()
    vi.stubGlobal('ResizeObserver', ResizeObserverStub)
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
})

describe('TraceabilityExplorer: estados de carga', () => {
    it('muestra el esqueleto mientras carga el bundle', () => {
        getBundle.mockReturnValue(new Promise<TraceabilityBundleDto>(() => undefined))
        const { container } = render(<TraceabilityExplorer generation={generation()} />)

        const root = container.querySelector('.traceability-root')
        expect(root).toHaveAttribute('aria-busy', 'true')
        expect(container.querySelector('.MuiSkeleton-root')).toBeInTheDocument()
        expect(getBundle).toHaveBeenCalledWith('gen-1', expect.anything())
    })

    it('muestra el error de carga y reintenta al pulsar Reintentar', async () => {
        getBundle
            .mockRejectedValueOnce(new Error('caída'))
            .mockResolvedValueOnce(bundleWithoutClusters())
        const user = userEvent.setup()
        render(<TraceabilityExplorer generation={generation()} />)

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'No se pudieron cargar los resultados de la generación.',
        )

        await user.click(screen.getByRole('button', { name: 'Reintentar' }))

        expect(
            await screen.findByText('1 HU · 1 RF · sin clústeres · 1 CP'),
        ).toBeInTheDocument()
        expect(getBundle).toHaveBeenCalledTimes(2)
    })

    it('prioriza el mensaje de ApiError cuando hay demasiadas páginas', async () => {
        getBundle.mockRejectedValue(
            new ApiError(200, TOO_MANY_PAGES, 'Demasiados elementos en una lista'),
        )
        render(<TraceabilityExplorer generation={generation()} />)

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Demasiados elementos en una lista',
        )
    })

    it('no renderiza nada si la carga termina sin datos', async () => {
        getBundle.mockResolvedValue(undefined as unknown as TraceabilityBundleDto)
        const { container } = render(<TraceabilityExplorer generation={generation()} />)

        await waitFor(() => expect(container).toBeEmptyDOMElement())
    })

    it('muestra el estado vacío cuando la generación no tiene artefactos', async () => {
        getBundle.mockResolvedValue(emptyBundle())
        render(<TraceabilityExplorer generation={generation({ status: 'failed' })} />)

        expect(
            await screen.findByRole('heading', {
                name: 'La generación no tiene resultados para mostrar.',
            }),
        ).toBeInTheDocument()
        expect(screen.getByText(/Estado: Fallida/)).toBeInTheDocument()
    })
})

describe('TraceabilityExplorer: espacio de trabajo', () => {
    it('muestra conteos, diagnóstico de huecos y permite cerrar el panel', async () => {
        cyMock.state.nodeData = [
            {
                kind: 'center',
                artifactId: 'document:gen-1',
                code: 'informe',
                ringIndex: 0,
            },
            { kind: 'artifact', artifactId: 'r1', code: 'RF-1', ringIndex: 1 },
        ]
        getBundle.mockResolvedValue(bundleWithClusters())
        const user = userEvent.setup()
        render(<TraceabilityExplorer generation={generation()} />)

        expect(
            await screen.findByRole('region', { name: 'Explorador de trazabilidad' }),
        ).toBeInTheDocument()
        expect(screen.getByText('2 HU · 2 RF · 1 clúster · 1 CP')).toBeInTheDocument()
        expect(screen.getByText('informe.pdf')).toHaveClass('stage-doc')

        const health = screen.getByRole('button', { name: '2 huecos' })
        expect(health).toHaveAttribute('aria-pressed', 'false')

        await user.click(await screen.findByRole('button', { name: 'Ver detalles de informe' }))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de informe' }),
        ).toBeInTheDocument()

        await user.click(health)
        expect(
            screen.queryByRole('complementary', { name: 'Detalle de informe' }),
        ).not.toBeInTheDocument()
        expect(health).toHaveAttribute('aria-pressed', 'true')

        const panel = screen.getByRole('complementary', {
            name: 'Diagnóstico de trazabilidad',
        })
        expect(
            within(panel).getByText(/^2 artefactos tienen una relación esperada que falta\./),
        ).toBeInTheDocument()
        expect(within(panel).getByText('Historia sin requisitos derivados')).toBeInTheDocument()
        expect(within(panel).getByText('Artefacto sin ninguna relación')).toBeInTheDocument()

        await user.click(within(panel).getByRole('button', { name: /RF-2/ }))
        expect(
            screen.queryByRole('complementary', { name: 'Diagnóstico de trazabilidad' }),
        ).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: '2 huecos' }))
        expect(
            screen.getByRole('complementary', { name: 'Diagnóstico de trazabilidad' }),
        ).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Cerrar diagnóstico' }))
        expect(
            screen.queryByRole('complementary', { name: 'Diagnóstico de trazabilidad' }),
        ).not.toBeInTheDocument()
    })

    it('cuenta clústeres en plural y muestra trazabilidad completa sin huecos', async () => {
        getBundle.mockResolvedValue(bundleWithTwoClusters())
        const first = render(<TraceabilityExplorer generation={generation()} />)

        expect(
            await screen.findByRole('region', { name: 'Explorador de trazabilidad' }),
        ).toBeInTheDocument()
        expect(screen.getByText('2 clústeres · 0 CP')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '2 huecos' })).toBeInTheDocument()
        first.unmount()

        getBundle.mockResolvedValue(bundleWithoutClusters())
        const user = userEvent.setup()
        render(<TraceabilityExplorer generation={generation()} />)
        expect(
            await screen.findByText('1 HU · 1 RF · sin clústeres · 1 CP'),
        ).toBeInTheDocument()
        const health = screen.getByRole('button', { name: 'Trazabilidad completa' })
        expect(health).toHaveClass('ok')
        expect(health).toHaveAttribute('aria-pressed', 'false')

        await user.click(health)
        const panel = screen.getByRole('complementary', {
            name: 'Diagnóstico de trazabilidad',
        })
        expect(within(panel).getByText('Trazabilidad completa')).toBeInTheDocument()

        await user.click(health)
        expect(
            screen.queryByRole('complementary', { name: 'Diagnóstico de trazabilidad' }),
        ).not.toBeInTheDocument()
    })
})

describe('TraceabilityExplorer: panel de artefacto y navegación', () => {
    beforeEach(() => {
        cyMock.state.nodeData = [
            {
                kind: 'center',
                artifactId: 'document:gen-1',
                code: 'informe',
                ringIndex: 0,
            },
            { kind: 'artifact', artifactId: 'r1', code: 'RF-1', ringIndex: 1 },
        ]
    })

    it('abre el panel, navega por relaciones y vuelve por la ruta', async () => {
        getBundle.mockResolvedValue(bundleWithClusters())
        const user = userEvent.setup()
        render(<TraceabilityExplorer generation={generation()} />)

        expect(
            await screen.findByRole('region', { name: 'Explorador de trazabilidad' }),
        ).toBeInTheDocument()

        await user.click(await screen.findByRole('button', { name: 'Ver detalles de informe' }))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de informe' }),
        ).toBeInTheDocument()

        await user.click(screen.getByTitle('Cluster 1 — Cluster 1'))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de Cluster 1' }),
        ).toBeInTheDocument()
        expect(screen.getByText('Clúster semántico')).toBeInTheDocument()

        await user.click(screen.getByTitle('RF-1 — Req uno'))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de RF-1' }),
        ).toBeInTheDocument()

        await user.click(screen.getByTitle('Cluster 1 — Cluster 1'))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de Cluster 1' }),
        ).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'informe' }))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de informe' }),
        ).toBeInTheDocument()
    })

    it('selecciona coincidencias de búsqueda y el panel sigue al nuevo foco', async () => {
        getBundle.mockResolvedValue(bundleWithClusters())
        const user = userEvent.setup()
        render(<TraceabilityExplorer generation={generation()} />)
        await screen.findByRole('region', { name: 'Explorador de trazabilidad' })

        const search = screen.getByRole('combobox', { name: 'Búsqueda global de artefactos' })
        await user.type(search, 'HU-1')
        await user.click(await screen.findByRole('option', { name: /HU-1/ }))

        expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
        expect(search).toHaveValue('')

        await user.click(await screen.findByRole('button', { name: 'Ver detalles de informe' }))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de informe' }),
        ).toBeInTheDocument()

        await user.type(search, 'HU-1')
        await user.click(await screen.findByRole('option', { name: /HU-1/ }))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de HU-1' }),
        ).toBeInTheDocument()
        expect(screen.getByText('Historia uno')).toBeInTheDocument()
    })

    it('resuelve clics del grafo, ignora artefactos inexistentes y vuelve al inicio', async () => {
        getBundle.mockResolvedValue(bundleWithClusters())
        const user = userEvent.setup()
        render(<TraceabilityExplorer generation={generation()} />)
        await screen.findByRole('region', { name: 'Explorador de trazabilidad' })

        await user.click(await screen.findByRole('button', { name: 'Ver detalles de informe' }))
        expect(
            screen.getByRole('complementary', { name: 'Detalle de informe' }),
        ).toBeInTheDocument()

        await emitCy('tap', {
            target: { data: () => ({ kind: 'artifact', artifactId: 's1' }) },
        })
        expect(
            screen.getByRole('complementary', { name: 'Detalle de HU-1' }),
        ).toBeInTheDocument()

        await emitCy('tap', {
            target: { data: () => ({ kind: 'artifact', artifactId: 'fantasma' }) },
        })
        expect(
            screen.getByRole('complementary', { name: 'Detalle de HU-1' }),
        ).toBeInTheDocument()

        const home = await screen.findByRole('button', {
            name: 'Inicio: volver al documento',
        })
        await waitFor(() => expect(home).not.toHaveClass('hidden'))
        await user.click(home)
        expect(
            screen.getByRole('complementary', { name: 'Detalle de informe' }),
        ).toBeInTheDocument()
    })

    it('carga el detalle del caso, reintenta tras error y reutiliza la caché', async () => {
        cyMock.state.nodeData = [
            {
                kind: 'center',
                artifactId: 'document:gen-1',
                code: 'informe',
                ringIndex: 0,
            },
            { kind: 'artifact', artifactId: 't1', code: 'CP-1', ringIndex: 1 },
        ]
        getBundle.mockResolvedValue(bundleWithClusters())
        getTestCase
            .mockRejectedValueOnce(new Error('red'))
            .mockResolvedValueOnce(testCaseDto())
        const user = userEvent.setup()
        render(<TraceabilityExplorer generation={generation()} />)
        await screen.findByRole('region', { name: 'Explorador de trazabilidad' })

        await user.click(await screen.findByRole('button', { name: 'Ver detalles de CP-1' }))
        expect(
            await screen.findByText('No se pudo cargar el detalle del caso de prueba.'),
        ).toBeInTheDocument()
        expect(getTestCase).toHaveBeenCalledWith('gen-1', 't1')

        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(await screen.findByText('Ingresar credenciales')).toBeInTheDocument()
        expect(getTestCase).toHaveBeenCalledTimes(2)
        expect(screen.getByText('Precondiciones')).toBeInTheDocument()
        expect(screen.getByText('Estar registrado')).toBeInTheDocument()
        expect(screen.getByText('Datos de prueba')).toBeInTheDocument()
        expect(screen.getByText('demo')).toBeInTheDocument()
        expect(screen.getByText('Formulario enviado')).toBeInTheDocument()
        expect(screen.getByText('Acceso correcto')).toBeInTheDocument()
        expect(screen.getByText('Manual · Revisado')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cerrar panel' }))
        expect(
            screen.queryByRole('complementary', { name: 'Detalle de CP-1' }),
        ).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Ver detalles de CP-1' }))
        expect(await screen.findByText('Ingresar credenciales')).toBeInTheDocument()
        expect(getTestCase).toHaveBeenCalledTimes(2)
    })
})
