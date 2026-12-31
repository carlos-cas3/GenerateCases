import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Generation } from '@/features/generation'
import { resultsBundle } from '../__fixtures__/results'
import type { ResultsBundleDto } from '../services/traceabilityDto'
import { traceabilityService } from '../services/traceabilityService'
import type { TraceabilityLocation } from '../types'
import { TraceabilityExplorer } from './TraceabilityExplorer'

const getResults = vi.spyOn(traceabilityService, 'getResults')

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

const onChange = vi.fn()

function Harness({ initial, gen }: { initial: Partial<TraceabilityLocation>; gen: Generation }) {
    const [location, setLocation] = useState<TraceabilityLocation>({ view: 'map', selectedId: null, ...initial })
    return (
        <TraceabilityExplorer
            generation={gen}
            location={location}
            onLocationChange={(next) => {
                onChange(next)
                setLocation(next)
            }}
        />
    )
}

const setup = (initial: Partial<TraceabilityLocation> = {}, gen = generation()) => ({
    user: userEvent.setup(),
    ...render(<Harness initial={initial} gen={gen} />),
})

const open = async (initial: Partial<TraceabilityLocation> = {}, bundle = resultsBundle(), gen = generation()) => {
    getResults.mockResolvedValue(bundle)
    const view = setup(initial, gen)
    await screen.findByRole('group', { name: 'Modo de vista' })
    return view
}

const tile = (name: RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
    getResults.mockReset()
    onChange.mockReset()
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal('CSS', { escape: (value: string) => value })
})

describe('estados de carga', () => {
    it('muestra el esqueleto mientras carga', () => {
        getResults.mockReturnValue(new Promise<ResultsBundleDto>(() => undefined))
        const { container } = setup()
        expect(container.querySelector('.traceability-root')).toHaveAttribute('aria-busy', 'true')
        expect(getResults).toHaveBeenCalledWith('gen-1', expect.anything())
    })

    it('muestra el error y reintenta', async () => {
        getResults.mockRejectedValueOnce(new Error('caída')).mockResolvedValueOnce(resultsBundle())
        const { user } = setup()
        expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los resultados')
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(await screen.findByRole('heading', { name: 'informe.pdf' })).toBeInTheDocument()
    })

    it('no renderiza nada si la carga termina sin datos', async () => {
        getResults.mockResolvedValue(undefined as unknown as ResultsBundleDto)
        const { container } = setup()
        await waitFor(() => expect(container).toBeEmptyDOMElement())
    })

    it('avisa cuando la generación no tiene resultados', async () => {
        getResults.mockResolvedValue({
            generation_id: 'gen-1',
            user_stories: [],
            requirements: [],
            test_cases: [],
            clusters: { items: [], unassigned_requirement_ids: [] },
        })
        setup({}, generation({ status: 'failed' }))
        expect(await screen.findByText('La generación no tiene resultados para mostrar.')).toBeInTheDocument()
        expect(screen.getByText(/Estado: Fallida/)).toBeInTheDocument()
    })
})

describe('mapa', () => {
    it('es la entrada: recorrido, grupos y requisitos sin clúster primero', async () => {
        await open()
        const steps = within(screen.getByRole('list', { name: 'De las historias a los casos' }))
        expect(steps.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
            '3 historias1 por aclarar',
            '3 requisitos',
            '2 en 1 clúster1 fuera',
            '2 con casos1 sin casos',
            '3 casos de prueba',
        ])
        expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual([
            'Sin clúster',
            'Cluster 0',
        ])
        expect(tile(/^RF-001/)).toHaveTextContent('RF-001Solicitar pruebas2 casos')
        expect(tile(/^RF-002/)).toHaveTextContent('Sin casos')
    })

    it('los avisos del recorrido destacan sus requisitos y se quitan al repetir', async () => {
        const { user } = await open()
        await user.click(screen.getByRole('button', { name: '1 sin casos' }))
        expect(tile(/^RF-001/)).toHaveClass('dimmed')
        expect(tile(/^RF-002/)).not.toHaveClass('dimmed')
        await user.click(screen.getByRole('button', { name: '1 por aclarar' }))
        expect(tile(/^RF-003/)).toHaveClass('dimmed')
        await user.click(screen.getByRole('button', { name: '1 por aclarar' }))
        expect(tile(/^RF-003/)).not.toHaveClass('dimmed')
    })

    it('cambia la agrupación y el criterio de color', async () => {
        const { user } = await open()
        await user.click(screen.getByRole('button', { name: 'Actor' }))
        expect(screen.getByRole('region', { name: 'Médico' })).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Calidad de la historia' }))
        expect(tile(/^RF-001/)).toHaveTextContent('Con avisos')
        expect(tile(/^RF-002/)).toHaveTextContent('Por aclarar')
        expect(tile(/^RF-003/)).toHaveTextContent('Sin historia')
        await user.click(screen.getByRole('button', { name: 'Afinidad con su clúster' }))
        expect(tile(/^RF-001/)).toHaveTextContent('0,92')
        expect(tile(/^RF-002/)).toHaveTextContent('Sin dato')
    })

    it('sin clústeres agrupa por actor y no ofrece las opciones de clúster', async () => {
        const bundle = resultsBundle()
        bundle.clusters = { items: [], unassigned_requirement_ids: [] }
        await open({}, bundle)
        expect(screen.queryByRole('group', { name: 'Agrupar por' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Afinidad con su clúster' })).not.toBeInTheDocument()
        expect(screen.getByRole('region', { name: 'Paciente' })).toBeInTheDocument()
    })

    it('sin requisitos remite a la lectura', async () => {
        const bundle = resultsBundle()
        await open({}, { ...bundle, requirements: [], test_cases: [], clusters: { items: [], unassigned_requirement_ids: [] } })
        expect(screen.getByText(/no tiene requisitos/)).toBeInTheDocument()
    })
})

describe('panel de detalle', () => {
    it('muestra la cadena del requisito y despliega los pasos sin otra petición', async () => {
        const { user } = await open()
        await user.click(tile(/^RF-001/))
        const panel = within(screen.getByRole('complementary', { name: 'Detalle de RF-001' }))
        expect(panel.getByText(/Como médico, quiero pedir pruebas/)).toBeInTheDocument()
        expect(panel.getByText('Validada')).toBeInTheDocument()
        expect(panel.getByText(/similitud con el centroide 0,92/)).toBeInTheDocument()

        await user.click(panel.getByRole('button', { name: /^CP-001/ }))
        expect(panel.getByText('Acción 1')).toBeInTheDocument()
        expect(panel.getByText('Sesión iniciada')).toBeInTheDocument()
        expect(panel.getByText('Tipo prueba')).toBeInTheDocument()
        expect(panel.getByText('Sí')).toBeInTheDocument()
        expect(panel.getByText('09:00')).toBeInTheDocument()
        expect(panel.getByText('a, b')).toBeInTheDocument()
        expect(panel.getByText('Datos ficticios')).toBeInTheDocument()
        expect(panel.queryByText('Nulo')).not.toBeInTheDocument()
        expect(getResults).toHaveBeenCalledTimes(1)
    })

    it('explica por qué un requisito no tiene casos', async () => {
        await open({ selectedId: 'r2' })
        expect(screen.getByRole('complementary')).toHaveTextContent(/no lo asignó a ningún clúster/)
    })

    it('recorre clúster, historia y caso, y se cierra con el botón, Escape o la misma tarjeta', async () => {
        const { user } = await open({ selectedId: 'r1' })
        const go = (name: string | RegExp) =>
            user.click(within(screen.getByRole('complementary')).getByRole('button', { name }))
        await go('Cluster 0')
        expect(screen.getByRole('complementary', { name: 'Detalle de Cluster 0' })).toBeInTheDocument()
        expect(tile(/^RF-002Ini/)).toHaveClass('dimmed')
        await go(/^RF-003/)
        expect(screen.getByRole('complementary')).toHaveTextContent('Sin historia vinculada.')
        await go('Cerrar detalle')
        expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

        await user.click(tile(/^RF-002/))
        await go('HU-002')
        expect(screen.getByRole('complementary')).toHaveTextContent('¿Qué es rápido?')
        fireEvent.keyDown(document.body, { key: 'a' })
        expect(screen.getByRole('complementary')).toBeInTheDocument()
        fireEvent.keyDown(document.body, { key: 'Escape' })
        expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

        await user.click(tile(/^RF-002/))
        await user.click(screen.getByRole('button', { name: /^RF-002Ini/, pressed: true }))
        expect(onChange).toHaveBeenLastCalledWith({ view: 'map', selectedId: null })
    })

    it('Escape dentro del buscador no cierra el panel', async () => {
        await open({ selectedId: 'r1' })
        fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
        expect(screen.getByRole('complementary')).toBeInTheDocument()
    })

    it.each([
        ['t1', 'Pedir una prueba'],
        ['t3', 'Ningún requisito.'],
        ['s3', 'Ninguno.'],
        ['s1', 'Es una función.'],
    ])('muestra %s', async (selectedId, text) => {
        await open({ selectedId })
        expect(screen.getByRole('complementary')).toHaveTextContent(text)
    })

    it('ignora un identificador desconocido en la URL', async () => {
        await open({ selectedId: 'no-existe' })
        expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    })
})

describe('lectura', () => {
    it('se conserva la selección al cambiar de modo', async () => {
        const { user } = await open({ selectedId: 'r1' })
        await user.click(screen.getByRole('button', { name: 'Lectura' }))
        expect(onChange).toHaveBeenLastCalledWith({ view: 'reading', selectedId: 'r1' })
        expect(screen.getByRole('article', { name: 'HU-001' })).toHaveClass('highlighted')
        expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
        await user.click(screen.getByRole('button', { name: 'Mapa' }))
        expect(screen.getByRole('complementary', { name: 'Detalle de RF-001' })).toBeInTheDocument()
    })

    it('muestra todas las historias y lo que quedó sin enlazar', async () => {
        await open({ view: 'reading' })
        expect(screen.getAllByRole('article').map((article) => article.getAttribute('aria-label'))).toEqual([
            'HU-001',
            'HU-002',
            'HU s/c · 3',
            'Requisitos sin historia de origen',
            'Casos sin requisito',
        ])
        expect(screen.getByRole('article', { name: 'HU-002' })).toHaveTextContent(/Sin casos de prueba/)
        expect(screen.getByRole('article', { name: 'HU s/c · 3' })).toHaveTextContent('Sin requisitos derivados')
    })

    it('filtra las historias', async () => {
        const { user } = await open({ view: 'reading' })
        const names = () => screen.queryAllByRole('article').map((a) => a.getAttribute('aria-label'))
        await user.click(screen.getByRole('button', { name: 'Con huecos (2)' }))
        expect(names()).toEqual(['HU-002', 'HU s/c · 3'])
        await user.click(screen.getByRole('button', { name: 'Requieren aclaración (1)' }))
        expect(names()).toEqual(['HU-002'])
        await user.click(screen.getByRole('button', { name: 'Con avisos (1)' }))
        expect(names()).toEqual(['HU-001'])
    })

    it('un filtro que oculta la selección la suelta; una búsqueda que cae fuera quita el filtro', async () => {
        const { user } = await open({ view: 'reading', selectedId: 'r1' })
        await user.click(screen.getByRole('button', { name: 'Con huecos (2)' }))
        expect(onChange).toHaveBeenLastCalledWith({ view: 'reading', selectedId: null })

        await user.type(screen.getByRole('combobox'), 'CP-002{Enter}')
        expect(onChange).toHaveBeenLastCalledWith({ view: 'reading', selectedId: 't2' })
        expect(screen.getByRole('button', { name: /^Todas las historias/ })).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByText('Acción 2')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Con avisos (1)' }))
        expect(screen.getByText('Acción 2')).toBeInTheDocument()
    })

    it('un caso sin requisito se abre al elegirlo', async () => {
        const { user } = await open({ view: 'reading', selectedId: 't3' })
        expect(screen.getByText('Acción 3')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Con avisos (1)' }))
        expect(onChange).toHaveBeenLastCalledWith({ view: 'reading', selectedId: null })
    })

    it('despliega y pliega todos los pasos, y salta a otro requisito del caso', async () => {
        const { user } = await open({ view: 'reading' })
        await user.click(screen.getByRole('button', { name: 'Desplegar pasos' }))
        expect(screen.getAllByText('Acción 1')).toHaveLength(2)
        await user.click(screen.getAllByRole('button', { name: 'RF-003' })[0])
        expect(onChange).toHaveBeenLastCalledWith({ view: 'reading', selectedId: 'r3' })
        await user.click(screen.getByRole('button', { name: 'Plegar pasos' }))
        expect(screen.queryByText('Acción 1')).not.toBeInTheDocument()
    })

    it('el índice lleva al actor y sigue el desplazamiento', async () => {
        const { user, container } = await open({ view: 'reading' })
        const index = within(screen.getByRole('navigation', { name: 'Actores' }))
        expect(index.getByRole('button', { name: /^Médico/ })).toHaveAttribute('aria-current', 'true')
        await user.click(index.getByRole('button', { name: /^Paciente/ }))
        expect(Element.prototype.scrollIntoView).toHaveBeenCalled()

        const scroller = container.querySelector('.cv-reading') as HTMLElement
        Object.defineProperty(scroller, 'scrollHeight', { value: 1000, configurable: true })
        const tops = [-100, 50, 400]
        container.querySelectorAll('[data-actor]').forEach((heading, i) => {
            heading.getBoundingClientRect = () => ({ top: tops[i] }) as DOMRect
        })
        fireEvent.scroll(scroller)
        expect(index.getByRole('button', { name: /^Paciente/ })).toHaveAttribute('aria-current', 'true')
        Object.defineProperty(scroller, 'scrollHeight', { value: 0 })
        fireEvent.scroll(scroller)
        expect(index.getByRole('button', { name: /^Sin actor/ })).toHaveAttribute('aria-current', 'true')
    })
})
