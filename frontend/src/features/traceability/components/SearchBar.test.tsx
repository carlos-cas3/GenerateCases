import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { TraceabilityGraph } from '../services/traceabilityGraph'
import type { RequirementArtifact, SearchHit, TestCaseArtifact } from '../types'
import { SearchBar } from './SearchBar'

const requirement = (id: string, code: string, name = code): RequirementArtifact => ({
    id,
    type: 'requirement',
    code,
    name,
    description: `${name} descripción`,
    sourceText: null,
    unassigned: false,
    covered: null,
})

const testCase = (id: string, code: string, name = code): TestCaseArtifact => ({
    id,
    type: 'testcase',
    code,
    name,
    description: name,
    title: name,
    objective: null,
    expectedResult: null,
    stepsCount: 0,
})

const hit = (
    artifact: RequirementArtifact | TestCaseArtifact,
    path: Array<RequirementArtifact | TestCaseArtifact> = [artifact],
): SearchHit => ({ artifact, path })

const setup = (hits: SearchHit[] = []) => {
    const search = vi.fn<(query: string) => SearchHit[]>()
    search.mockReturnValue(hits)
    const onSelect = vi.fn<(selected: SearchHit) => void>()
    const graph = { search } as unknown as TraceabilityGraph
    const user = userEvent.setup()
    const utils = render(<SearchBar graph={graph} onSelect={onSelect} />)
    const input = screen.getByRole('combobox', { name: 'Búsqueda global de artefactos' })
    return { ...utils, input, search, onSelect, user }
}

describe('SearchBar', () => {
    it('presenta el campo accesible y la pista del atajo', () => {
        const { input, search } = setup()

        expect(input).toHaveAttribute(
            'placeholder',
            'Buscar HU-001, RF-004, CP-012, Cluster 2…',
        )
        expect(input).toHaveAttribute('aria-expanded', 'false')
        expect(input).toHaveAttribute('aria-controls', 'traceability-search-results')
        expect(input).toHaveAttribute('aria-autocomplete', 'list')
        expect(input).toHaveAttribute('spellcheck', 'false')
        expect(screen.getByText('/')).toBeInTheDocument()
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
        expect(search).not.toHaveBeenCalled()
        expect(screen.queryByRole('button', { name: 'Limpiar búsqueda' })).not.toBeInTheDocument()
    })

    it('muestra coincidencias con tipo, nombre y ruta, y elige con clic', async () => {
        const doc = requirement('doc', 'informe', 'informe.pdf')
        const rf = requirement('r1', 'RF-1', 'Iniciar sesión')
        const cp = testCase('t1', 'CP-1')
        const hits = [hit(rf, [doc, rf]), hit(cp)]
        const { input, search, onSelect, user } = setup(hits)

        await user.type(input, 'RF')

        expect(search).toHaveBeenLastCalledWith('RF')
        expect(input).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByRole('listbox')).toBeInTheDocument()
        expect(screen.getByText('2 resultados · ruta de trazabilidad')).toBeInTheDocument()

        const options = screen.getAllByRole('option')
        expect(options).toHaveLength(2)
        expect(options[0]).toHaveAttribute('aria-selected', 'true')
        expect(options[1]).toHaveAttribute('aria-selected', 'false')

        const first = within(options[0] as HTMLElement)
        expect(first.getByText('RF-1')).toBeInTheDocument()
        expect(first.getByText('Requisito funcional')).toBeInTheDocument()
        expect(first.getByText('Iniciar sesión')).toBeInTheDocument()
        expect(first.getByText('informe → RF-1')).toBeInTheDocument()

        const second = within(options[1] as HTMLElement)
        expect(second.getByText('CP-1', { selector: 'strong' })).toBeInTheDocument()
        expect(second.getByText('Caso de prueba')).toBeInTheDocument()
        expect(options[1]?.querySelector('.hit-name')).toBeNull()

        await user.click(options[0] as HTMLElement)

        expect(onSelect).toHaveBeenCalledWith(hits[0])
        expect(input).toHaveValue('')
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
        expect(input).not.toHaveFocus()
        expect(screen.getByText('/')).toBeInTheDocument()
    })

    it('usa el singular cuando hay un solo resultado', async () => {
        const { input, user } = setup([hit(requirement('r1', 'RF-1'))])

        await user.type(input, 'RF')

        expect(screen.getByText('1 resultado · ruta de trazabilidad')).toBeInTheDocument()
        expect(screen.getAllByRole('option')).toHaveLength(1)
    })

    it('avisa cuando no hay coincidencias y Enter no elige nada', async () => {
        const { input, onSelect, user } = setup([])

        await user.type(input, 'zzz')

        expect(screen.getByText('0 resultados · ruta de trazabilidad')).toBeInTheDocument()
        expect(screen.getByText('Sin coincidencias para «zzz».')).toBeInTheDocument()

        await user.keyboard('{Enter}')
        expect(onSelect).not.toHaveBeenCalled()
    })

    it('navega las coincidencias con el teclado y el ratón', async () => {
        const hits = [
            hit(requirement('r1', 'RF-1')),
            hit(requirement('r2', 'RF-2')),
            hit(requirement('r3', 'RF-3')),
        ]
        const { input, onSelect, user } = setup(hits)

        await user.type(input, 'RF')
        const options = () => screen.getAllByRole('option')

        expect(options()[0]).toHaveAttribute('aria-selected', 'true')
        await user.keyboard('{ArrowUp}')
        expect(options()[0]).toHaveAttribute('aria-selected', 'true')

        await user.keyboard('{ArrowDown}')
        expect(options()[1]).toHaveAttribute('aria-selected', 'true')

        await user.keyboard('{ArrowDown}{ArrowDown}')
        expect(options()[2]).toHaveAttribute('aria-selected', 'true')

        await user.keyboard('{ArrowUp}')
        expect(options()[1]).toHaveAttribute('aria-selected', 'true')

        await user.hover(options()[2] as HTMLElement)
        expect(options()[2]).toHaveAttribute('aria-selected', 'true')

        await user.keyboard('{Enter}')
        expect(onSelect).toHaveBeenCalledWith(hits[2])
        expect(input).toHaveValue('')
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    it('limpia con el botón y con Escape, y cierra al repetir Escape', async () => {
        const { input, onSelect, user } = setup([hit(requirement('r1', 'RF-1'))])

        await user.type(input, 'RF')
        expect(screen.getByRole('listbox')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
        expect(input).toHaveValue('')
        expect(input).toHaveFocus()
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
        expect(screen.getByText('/')).toBeInTheDocument()

        await user.type(input, 'RF')
        await user.keyboard('{Escape}')
        expect(input).toHaveValue('')
        expect(input).toHaveFocus()
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

        await user.keyboard('{Escape}')
        expect(input).not.toHaveFocus()
        expect(onSelect).not.toHaveBeenCalled()
    })

    it('enfoca el buscador con / salvo al escribir o con modificadores', () => {
        const { input } = setup()
        const other = document.createElement('input')
        document.body.appendChild(other)
        other.focus()

        fireEvent.keyDown(window, { key: '/' })
        expect(other).toHaveFocus()
        expect(input).not.toHaveFocus()

        fireEvent.keyDown(window, { key: '/', ctrlKey: true })
        expect(input).not.toHaveFocus()
        fireEvent.keyDown(window, { key: '/', metaKey: true })
        expect(input).not.toHaveFocus()
        fireEvent.keyDown(window, { key: '/', altKey: true })
        expect(input).not.toHaveFocus()
        fireEvent.keyDown(window, { key: 'a' })
        expect(input).not.toHaveFocus()

        other.remove()
        const textarea = document.createElement('textarea')
        document.body.appendChild(textarea)
        textarea.focus()
        fireEvent.keyDown(window, { key: '/' })
        expect(input).not.toHaveFocus()
        textarea.remove()

        fireEvent.keyDown(window, { key: '/' })
        expect(input).toHaveFocus()
    })

    it('cierra la lista al pulsar fuera pero no dentro del buscador', async () => {
        const { input, user } = setup([hit(requirement('r1', 'RF-1'))])

        await user.type(input, 'RF')
        expect(screen.getByRole('listbox')).toBeInTheDocument()

        fireEvent.mouseDown(input)
        expect(screen.getByRole('listbox')).toBeInTheDocument()

        fireEvent.mouseDown(document.body)
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    it('trata una consulta de solo espacios como vacía', async () => {
        const { input, search, user } = setup([hit(requirement('r1', 'RF-1'))])

        await user.type(input, '   ')

        expect(search).not.toHaveBeenCalled()
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Limpiar búsqueda' })).toBeInTheDocument()
    })
})
