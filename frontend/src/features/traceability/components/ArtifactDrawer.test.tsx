import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { TraceabilityGraph } from '../services/traceabilityGraph'
import type {
    Artifact,
    ClusterArtifact,
    DocumentArtifact,
    NeighborLink,
    Relation,
    RequirementArtifact,
    StoryArtifact,
    TestCaseArtifact,
    TestCaseDetail,
} from '../types'
import { ArtifactDrawer } from './ArtifactDrawer'

type LoadTestCase = (testCaseId: string) => Promise<TestCaseDetail>

const documentArtifact = (overrides: Partial<DocumentArtifact> = {}): DocumentArtifact => ({
    id: 'document:gen-1',
    type: 'document',
    code: 'informe',
    name: 'informe.pdf',
    description: 'informe.pdf',
    generationId: 'gen-1',
    documentName: 'informe.pdf',
    status: 'completed',
    createdAt: '2026-01-01T10:00:00Z',
    ...overrides,
})

const clusterArtifact = (overrides: Partial<ClusterArtifact> = {}): ClusterArtifact => ({
    id: 'c1',
    type: 'cluster',
    code: 'Cluster 1',
    name: 'Cluster 1',
    description: 'Descripción del clúster',
    clusterLabel: 1,
    rawDescription: 'Descripción del clúster',
    ...overrides,
})

const requirementArtifact = (overrides: Partial<RequirementArtifact> = {}): RequirementArtifact => ({
    id: 'r1',
    type: 'requirement',
    code: 'RF-1',
    name: 'Descripción RF',
    description: 'Descripción RF',
    sourceText: null,
    unassigned: false,
    covered: true,
    ...overrides,
})

const testCaseArtifact = (overrides: Partial<TestCaseArtifact> = {}): TestCaseArtifact => ({
    id: 't1',
    type: 'testcase',
    code: 'CP-1',
    name: 'Caso uno',
    description: 'Caso uno',
    title: 'Caso uno',
    objective: null,
    expectedResult: null,
    stepsCount: 2,
    ...overrides,
})

const storyArtifact = (overrides: Partial<StoryArtifact> = {}): StoryArtifact => ({
    id: 's1',
    type: 'story',
    code: 'HU-1',
    name: 'Historia uno',
    description: 'Como usuario quiero entrar',
    originalText: 'Como usuario quiero entrar',
    role: null,
    action: null,
    goal: null,
    validationStatus: null,
    classification: null,
    classificationRationale: null,
    clarificationItems: [],
    position: 1,
    ...overrides,
})

const link = (artifact: Artifact, relation: Partial<Relation> = {}): NeighborLink => ({
    artifact,
    direction: 'down',
    relation: { source: 'origen', target: artifact.id, kind: 'contiene', ...relation },
})

const testDetail = (overrides: Partial<TestCaseDetail> = {}): TestCaseDetail => ({
    preconditions: ['Estar autenticado'],
    testData: { usuario: 'demo', intentos: 3, opciones: { activo: true } },
    expectedResult: 'Acceso concedido',
    steps: [
        { id: 'st1', number: 1, action: 'Abrir la pantalla', expectedResult: 'Se muestra el formulario' },
        { id: 'st2', number: 2, action: 'Enviar credenciales', expectedResult: null },
    ],
    requirements: [
        {
            requirementId: 'r1',
            code: 'RF-1',
            status: 'validated',
            validationMethod: 'Prueba manual',
            validationNotes: 'Revisado por QA',
        },
        {
            requirementId: 'r2',
            code: 'RF-2',
            status: 'pending',
            validationMethod: 'Automática',
            validationNotes: null,
        },
        {
            requirementId: 'r3',
            code: 'RF-3',
            status: 'rejected',
            validationMethod: null,
            validationNotes: null,
        },
    ],
    ...overrides,
})

const infoValue = (label: string) =>
    screen.getByText(label).parentElement?.querySelector('.info-value')?.textContent

interface SetupOptions {
    path?: Artifact[]
    neighbors?: NeighborLink[]
    rootId?: string
    loadTestCase?: LoadTestCase
    user?: ReturnType<typeof userEvent.setup>
}

const writeText = vi.fn<(text: string) => Promise<void>>()

const installClipboard = () => {
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
    })
}

beforeEach(() => {
    writeText.mockReset()
    installClipboard()
})

afterEach(() => {
    vi.useRealTimers()
})

const setup = (artifact: Artifact, options: SetupOptions = {}) => {
    const onClose = vi.fn<() => void>()
    const onNavigate = vi.fn<(artifactId: string) => void>()
    const onPathSelect = vi.fn<(artifactId: string) => void>()
    const defaultLoad: LoadTestCase = () => new Promise<TestCaseDetail>(() => undefined)
    const loadTestCase = vi.fn<LoadTestCase>()
    loadTestCase.mockImplementation(options.loadTestCase ?? defaultLoad)
    const getPath = vi.fn<(id: string) => Artifact[]>()
    getPath.mockReturnValue(options.path ?? [artifact])
    const neighborsFn = vi.fn<(id: string) => NeighborLink[]>()
    neighborsFn.mockReturnValue(options.neighbors ?? [])
    const graph = {
        rootId: options.rootId ?? artifact.id,
        getPath,
        neighbors: neighborsFn,
    } as unknown as TraceabilityGraph
    const user = options.user ?? userEvent.setup()
    installClipboard()

    const utils = render(
        <ArtifactDrawer
            artifact={artifact}
            graph={graph}
            onClose={onClose}
            onNavigate={onNavigate}
            onPathSelect={onPathSelect}
            loadTestCase={loadTestCase}
        />,
    )

    return { ...utils, user, onClose, onNavigate, onPathSelect, loadTestCase, getPath, neighborsFn }
}

describe('ArtifactDrawer: documento', () => {
    it('muestra estado, fechas y resumen de la generación', () => {
        const artifact = documentArtifact({
            completedAt: '2026-01-01T10:05:00Z',
            summary: {
                userStoriesCount: 3,
                requirementsCount: 4,
                clustersCount: 1,
                testCasesCount: 5,
                testCasesFailedUnits: 2,
            },
        })
        setup(artifact)

        expect(
            screen.getByRole('complementary', { name: 'Detalle de informe' }),
        ).toBeInTheDocument()
        expect(screen.getByText('Documento')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'informe.pdf' })).toBeInTheDocument()
        expect(screen.getByText('gen-1')).toBeInTheDocument()
        expect(screen.getByText('Completada')).toBeInTheDocument()
        expect(screen.getByText(formatDateTime(artifact.createdAt))).toBeInTheDocument()
        expect(screen.getByText(formatDateTime(artifact.completedAt ?? ''))).toBeInTheDocument()
        expect(infoValue('HU')).toBe('3')
        expect(infoValue('RF')).toBe('4')
        expect(infoValue('Clústeres')).toBe('1')
        expect(infoValue('CP')).toBe('5')
        expect(infoValue('Unidades fallidas')).toBe('2')
        expect(screen.queryByText('La generación no informó su resumen.')).not.toBeInTheDocument()
    })

    it('usa guiones y avisa cuando falta el resumen', () => {
        setup(documentArtifact())

        expect(infoValue('Terminada')).toBe('—')
        expect(infoValue('HU')).toBe('—')
        expect(infoValue('RF')).toBe('—')
        expect(infoValue('Clústeres')).toBe('—')
        expect(infoValue('CP')).toBe('—')
        expect(infoValue('Unidades fallidas')).toBe('—')
        expect(screen.getByText('La generación no informó su resumen.')).toBeInTheDocument()
    })

    it('copia el identificador y restaura la etiqueta tras el tiempo', async () => {
        vi.useFakeTimers()
        writeText.mockResolvedValue(undefined)
        setup(documentArtifact())

        fireEvent.click(screen.getByRole('button', { name: 'Copiar ID' }))
        await act(async () => {
            await Promise.resolve()
        })

        expect(writeText).toHaveBeenCalledWith('gen-1')
        expect(screen.getByRole('button', { name: 'Copiado' })).toBeInTheDocument()

        await act(async () => {
            vi.advanceTimersByTime(1700)
        })
        expect(screen.getByRole('button', { name: 'Copiar ID' })).toBeInTheDocument()
    })

    it('ignora el fallo del portapapeles sin cambiar la etiqueta', async () => {
        writeText.mockRejectedValue(new Error('permiso denegado'))
        const { user } = setup(documentArtifact())

        await user.click(screen.getByRole('button', { name: 'Copiar ID' }))

        expect(writeText).toHaveBeenCalledWith('gen-1')
        expect(screen.queryByRole('button', { name: 'Copiado' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Copiar ID' })).toBeInTheDocument()
    })

    it('copia el código de un artefacto y no duplica su identificador', async () => {
        writeText.mockResolvedValue(undefined)
        const { user, container } = setup(clusterArtifact())

        expect(container.querySelector('.drawer-id')).toBeNull()
        await user.click(screen.getByRole('button', { name: 'Copiar código' }))

        expect(writeText).toHaveBeenCalledWith('Cluster 1')
        expect(screen.getByRole('button', { name: 'Copiado' })).toBeInTheDocument()
    })

    it('cierra con el botón y con Escape', async () => {
        const { onClose, user } = setup(documentArtifact())

        await user.click(screen.getByRole('button', { name: 'Cerrar panel' }))
        expect(onClose).toHaveBeenCalledTimes(1)

        fireEvent.keyDown(window, { key: 'Escape' })
        expect(onClose).toHaveBeenCalledTimes(2)

        fireEvent.keyDown(window, { key: 'Enter' })
        expect(onClose).toHaveBeenCalledTimes(2)
    })
})

describe('ArtifactDrawer: relaciones y ruta', () => {
    it('agrupa vecinos por tipo, recorta nombres largos y navega al pulsar', async () => {
        const longName =
            'Una historia de usuario con un nombre tan largo que necesita recorte en el panel lateral'
        const doc = documentArtifact()
        const cluster = clusterArtifact()
        const story = storyArtifact({ name: longName })
        const hiddenReq = requirementArtifact()
        const { onNavigate, neighborsFn, user } = setup(doc, {
            neighbors: [link(cluster), link(story), link(hiddenReq)],
        })

        expect(neighborsFn).toHaveBeenCalledWith(doc.id)
        expect(screen.getByText('Relaciones directas')).toBeInTheDocument()
        const relatedBlock = screen
            .getByText('Relaciones directas')
            .closest('.drawer-block') as HTMLElement
        expect(within(relatedBlock).getByText('Clústeres')).toBeInTheDocument()
        expect(within(relatedBlock).getByText('Historias de usuario')).toBeInTheDocument()
        expect(screen.queryByTitle('RF-1 — Descripción RF')).not.toBeInTheDocument()
        expect(screen.queryByText('Validada')).not.toBeInTheDocument()

        const clusterGroup = within(relatedBlock)
            .getByText('Clústeres')
            .closest('.related-group') as HTMLElement
        expect(within(clusterGroup).getByText('1')).toBeInTheDocument()
        expect(within(clusterGroup).getByText('Cluster 1')).toBeInTheDocument()
        expect(clusterGroup.querySelector('.related-name')?.textContent).toBe('')
        expect(within(clusterGroup).getByText('›')).toBeInTheDocument()

        const storyGroup = within(relatedBlock)
            .getByText('Historias de usuario')
            .closest('.related-group') as HTMLElement
        expect(within(storyGroup).getByText('HU-1')).toBeInTheDocument()
        expect(within(storyGroup).getByText(`${longName.slice(0, 59)}…`)).toBeInTheDocument()

        await user.click(screen.getByTitle('Cluster 1 — Cluster 1'))
        expect(onNavigate).toHaveBeenCalledWith('c1')

        await user.click(screen.getByTitle(`HU-1 — ${longName}`))
        expect(onNavigate).toHaveBeenCalledWith('s1')
    })

    it('muestra el estado de los vínculos RF–CP y la flecha si falta', async () => {
        const req = requirementArtifact()
        const validated = testCaseArtifact({ id: 't1', code: 'CP-1', name: 'Caso uno' })
        const pending = testCaseArtifact({ id: 't2', code: 'CP-2', name: 'Caso dos' })
        const rejected = testCaseArtifact({ id: 't3', code: 'CP-3', name: 'Caso tres' })
        const withoutStatus = testCaseArtifact({ id: 't4', code: 'CP-4', name: 'Caso cuatro' })
        const { user, container, onNavigate } = setup(req, {
            neighbors: [
                link(validated, { kind: 'verifica', status: 'validated' }),
                link(pending, { kind: 'verifica', status: 'pending' }),
                link(rejected, { kind: 'verifica', status: 'rejected' }),
                link(withoutStatus, { kind: 'verifica' }),
            ],
        })

        expect(screen.getByText('Con cobertura validada')).toBeInTheDocument()
        expect(screen.getByText('Casos de prueba')).toBeInTheDocument()
        expect(screen.getByText('Validada')).toBeInTheDocument()
        expect(screen.getByText('Pendiente')).toBeInTheDocument()
        expect(screen.getByText('Rechazada')).toBeInTheDocument()
        expect(container.querySelectorAll('.relation-status')).toHaveLength(3)
        expect(container.querySelectorAll('.related-arrow')).toHaveLength(1)
        expect(container.querySelectorAll('.related-chip.with-status')).toHaveLength(4)

        await user.click(screen.getByTitle('CP-3 — Caso tres'))
        expect(onNavigate).toHaveBeenCalledWith('t3')
    })

    it('muestra la ruta canónica, marca el actual y permite navegar por sus pasos', async () => {
        const doc = documentArtifact()
        const cluster = clusterArtifact()
        const req = requirementArtifact()
        const { onPathSelect, user, container } = setup(req, {
            path: [doc, cluster, req],
            rootId: doc.id,
        })

        expect(screen.getByText('Ruta de trazabilidad')).toBeInTheDocument()
        expect(container.querySelectorAll('.path-arrow')).toHaveLength(2)
        const chips = Array.from(container.querySelectorAll<HTMLButtonElement>('.path-chip'))
        expect(chips).toHaveLength(3)
        expect(chips[0]).not.toHaveClass('current')
        expect(chips[2]).toHaveClass('current')
        expect(chips[0]).toHaveAttribute('title', 'informe.pdf')

        await user.click(chips[1])
        expect(onPathSelect).toHaveBeenCalledWith('c1')
        expect(
            screen.queryByText('Sin camino hasta el documento: no tiene padre en el grafo.'),
        ).not.toBeInTheDocument()
    })

    it('avisa cuando el artefacto no tiene camino hasta el documento', () => {
        const req = requirementArtifact()
        setup(req, { path: [req], rootId: 'document:gen-1' })

        expect(
            screen.getByText('Sin camino hasta el documento: no tiene padre en el grafo.'),
        ).toBeInTheDocument()
    })

    it('no muestra el aviso en el documento raíz ni secciones sin vecinos', () => {
        const doc = documentArtifact()
        const { container } = setup(doc, { path: [doc], rootId: doc.id })

        expect(
            screen.queryByText('Sin camino hasta el documento: no tiene padre en el grafo.'),
        ).not.toBeInTheDocument()
        expect(screen.queryByText('Relaciones directas')).not.toBeInTheDocument()
        const chips = container.querySelectorAll<HTMLButtonElement>('.path-chip')
        expect(chips).toHaveLength(1)
        expect(chips[0]).toHaveClass('current')
    })
})

describe('ArtifactDrawer: detalles por tipo', () => {
    it('muestra detalles de clúster con descripción y conteo de requisitos', () => {
        const cluster = clusterArtifact({ rawDescription: 'Descripción propia', clusterLabel: 2 })
        const req1 = requirementArtifact({ id: 'r1', code: 'RF-1' })
        const req2 = requirementArtifact({ id: 'r2', code: 'RF-2' })
        const story = storyArtifact()
        setup(cluster, { neighbors: [link(req1), link(req2), link(story)] })

        expect(screen.getByText('Clúster semántico')).toBeInTheDocument()
        expect(screen.getByText('Descripción propia')).toBeInTheDocument()
        expect(infoValue('Etiqueta')).toBe('2')
        expect(infoValue('Requisitos')).toBe('2')
    })

    it('usa guiones en clúster sin descripción ni etiqueta', () => {
        const cluster = clusterArtifact({ rawDescription: null, clusterLabel: null })
        const { container } = setup(cluster)

        expect(container.querySelector('.drawer-description')?.textContent).toBe('—')
        expect(infoValue('Etiqueta')).toBe('—')
        expect(infoValue('Requisitos')).toBe('0')
    })

    it.each([
        [null, '—'],
        [true, 'Con cobertura validada'],
        [false, 'Sin cobertura validada'],
    ] as const)('muestra la cobertura %s como %s', (covered, expected) => {
        setup(requirementArtifact({ covered }))
        expect(infoValue('Cobertura')).toBe(expected)
    })

    it('enlaza al clúster del requisito y navega', async () => {
        const req = requirementArtifact()
        const cluster = clusterArtifact({ id: 'c7', code: 'Cluster 7', name: 'Cluster 7' })
        const { onNavigate, user, container } = setup(req, {
            neighbors: [link(cluster, { source: 'c7', target: req.id, kind: 'contiene' })],
        })

        const inlineLink = container.querySelector<HTMLButtonElement>('.inline-link')
        expect(inlineLink).toHaveTextContent('Cluster 7')
        await user.click(inlineLink as HTMLButtonElement)
        expect(onNavigate).toHaveBeenCalledWith('c7')
    })

    it.each([
        [true, 'Sin clúster (no asignado)'],
        [false, '—'],
    ] as const)('muestra un requisito con unassigned=%s como %s', (unassigned, expected) => {
        setup(requirementArtifact({ unassigned }))
        expect(infoValue('Clúster')).toBe(expected)
    })

    it('muestra el texto de origen solo cuando existe', () => {
        const first = setup(requirementArtifact({ sourceText: 'Texto literal de origen' }))
        expect(screen.getByText('Texto de origen')).toBeInTheDocument()
        expect(screen.getByText('Texto literal de origen')).toBeInTheDocument()
        first.unmount()

        setup(requirementArtifact({ sourceText: null }))
        expect(screen.queryByText('Texto de origen')).not.toBeInTheDocument()
    })

    it('muestra la historia completa con validación, clasificación y aclaraciones', () => {
        setup(
            storyArtifact({
                role: 'usuario',
                action: 'iniciar sesión',
                goal: 'ver mis datos',
                validationStatus: 'valid_with_warnings',
                classification: 'candidata_funcional',
                classificationRationale: 'Tiene sujeto y verbo',
                clarificationItems: ['Definir formato', 'Aclarar moneda'],
            }),
        )

        expect(screen.getByText('Historia de usuario')).toBeInTheDocument()
        expect(screen.getByText('Como usuario quiero entrar')).toBeInTheDocument()
        expect(infoValue('Como')).toBe('usuario')
        expect(infoValue('Quiero')).toBe('iniciar sesión')
        expect(infoValue('Para')).toBe('ver mis datos')
        expect(infoValue('Validación')).toBe('Válida con avisos')
        expect(infoValue('Clasificación')).toBe('Candidata funcional')
        expect(screen.getByText('Motivo de la clasificación')).toBeInTheDocument()
        expect(screen.getByText('Tiene sujeto y verbo')).toBeInTheDocument()
        expect(screen.getByText('Puntos a aclarar')).toBeInTheDocument()
        expect(screen.getByText('Definir formato')).toBeInTheDocument()
        expect(screen.getByText('Aclarar moneda')).toBeInTheDocument()
    })

    it('muestra valores desconocidos tal cual y omite bloques vacíos', () => {
        setup(
            storyArtifact({
                validationStatus: 'revisar',
                classification: 'otra',
                classificationRationale: null,
                clarificationItems: [],
            }),
        )

        expect(infoValue('Validación')).toBe('revisar')
        expect(infoValue('Clasificación')).toBe('otra')
        expect(screen.queryByText('Como')).not.toBeInTheDocument()
        expect(screen.queryByText('Motivo de la clasificación')).not.toBeInTheDocument()
        expect(screen.queryByText('Puntos a aclarar')).not.toBeInTheDocument()
    })

    it('completa con guiones los campos del relato ausentes', () => {
        setup(
            storyArtifact({
                role: 'usuario',
                action: '',
                goal: null,
                validationStatus: null,
                classification: null,
            }),
        )

        expect(infoValue('Como')).toBe('usuario')
        expect(infoValue('Quiero')).toBe('—')
        expect(infoValue('Para')).toBe('—')
        expect(infoValue('Validación')).toBe('—')
        expect(infoValue('Clasificación')).toBe('—')
    })

    it('muestra el esqueleto mientras carga el detalle del caso', () => {
        const { container, loadTestCase } = setup(testCaseArtifact())

        expect(loadTestCase).toHaveBeenCalledWith('t1')
        expect(screen.getByText('Caso uno')).toBeInTheDocument()
        expect(container.querySelector('.drawer-block[aria-busy="true"]')).toBeInTheDocument()
        expect(container.querySelectorAll('.skeleton-line')).toHaveLength(3)
    })

    it('muestra pasos, datos, precondiciones, resultado y vínculos del caso', async () => {
        const artifact = testCaseArtifact({
            objective: 'Comprobar login',
            expectedResult: 'Resultado del resumen',
        })
        const detail = testDetail()
        setup(artifact, { loadTestCase: () => Promise.resolve(detail) })

        expect(await screen.findByText('Precondiciones')).toBeInTheDocument()
        expect(screen.getByText('Caso de prueba')).toBeInTheDocument()
        expect(screen.getByText('Comprobar login')).toBeInTheDocument()
        expect(screen.getByText('Estar autenticado')).toBeInTheDocument()
        expect(screen.getByText('Datos de prueba')).toBeInTheDocument()
        expect(screen.getByText('usuario')).toBeInTheDocument()
        expect(screen.getByText('demo')).toBeInTheDocument()
        expect(screen.getByText('intentos')).toBeInTheDocument()
        expect(screen.getByText('3')).toBeInTheDocument()
        expect(screen.getByText('opciones')).toBeInTheDocument()
        expect(screen.getByText('{"activo":true}')).toBeInTheDocument()
        expect(screen.getByText('Pasos (2)')).toBeInTheDocument()
        expect(screen.getByText('Abrir la pantalla')).toBeInTheDocument()
        expect(screen.getByText('Se muestra el formulario')).toBeInTheDocument()
        expect(screen.getByText('Enviar credenciales')).toBeInTheDocument()
        expect(screen.getByText('Resultado esperado')).toBeInTheDocument()
        expect(screen.getByText('Acceso concedido')).toBeInTheDocument()
        expect(screen.queryByText('Resultado del resumen')).not.toBeInTheDocument()
        expect(screen.getByText('Vínculos con requisitos')).toBeInTheDocument()
        expect(screen.getByText('RF-1')).toBeInTheDocument()
        expect(screen.getByText('RF-2')).toBeInTheDocument()
        expect(screen.getByText('RF-3')).toBeInTheDocument()
        expect(screen.getByText('Validada')).toBeInTheDocument()
        expect(screen.getByText('Pendiente')).toBeInTheDocument()
        expect(screen.getByText('Rechazada')).toBeInTheDocument()
        expect(screen.getByText('Prueba manual · Revisado por QA')).toBeInTheDocument()
        expect(screen.getByText('Automática')).toBeInTheDocument()
    })

    it('usa el resultado del resumen y tolera listas vacías', async () => {
        const artifact = testCaseArtifact({
            expectedResult: 'Resultado del resumen',
            objective: null,
        })
        const detail = testDetail({
            preconditions: [],
            testData: {},
            expectedResult: null,
            steps: [],
            requirements: [],
        })
        const { container } = setup(artifact, { loadTestCase: () => Promise.resolve(detail) })

        expect(await screen.findByText('Pasos (0)')).toBeInTheDocument()
        expect(screen.getByText('Precondiciones')).toBeInTheDocument()
        expect(screen.getByText('Vínculos con requisitos')).toBeInTheDocument()
        expect(screen.queryByText('Datos de prueba')).not.toBeInTheDocument()
        expect(screen.queryByText('Objetivo')).not.toBeInTheDocument()
        expect(screen.getAllByText('—')).toHaveLength(3)
        expect(container.querySelector('.drawer-block.expected p')?.textContent).toBe(
            'Resultado del resumen',
        )
    })

    it('usa guion como resultado esperado si tampoco lo trae el resumen', async () => {
        const detail = testDetail({
            preconditions: [],
            testData: null,
            expectedResult: null,
            steps: [],
            requirements: [],
        })
        const { container } = setup(testCaseArtifact(), {
            loadTestCase: () => Promise.resolve(detail),
        })

        expect(await screen.findByText('Pasos (0)')).toBeInTheDocument()
        expect(container.querySelector('.drawer-block.expected p')?.textContent).toBe('—')
    })

    it('muestra el error del detalle y reintenta al pulsar el botón', async () => {
        let attempt = 0
        let resolveRetry: (detail: TestCaseDetail) => void = () => undefined
        const retryPromise = new Promise<TestCaseDetail>((resolve) => {
            resolveRetry = resolve
        })
        const detail = testDetail()
        const { loadTestCase, user, container } = setup(testCaseArtifact(), {
            loadTestCase: () => {
                attempt += 1
                if (attempt === 1) return Promise.reject(new Error('red caída'))
                return retryPromise
            },
        })

        expect(
            await screen.findByText('No se pudo cargar el detalle del caso de prueba.'),
        ).toBeInTheDocument()
        expect(loadTestCase).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(container.querySelector('.drawer-block[aria-busy="true"]')).toBeInTheDocument()
        expect(loadTestCase).toHaveBeenCalledTimes(2)

        await act(async () => {
            resolveRetry(detail)
            await retryPromise
        })

        expect(await screen.findByText('Precondiciones')).toBeInTheDocument()
        expect(screen.getByText('Abrir la pantalla')).toBeInTheDocument()
    })
})
