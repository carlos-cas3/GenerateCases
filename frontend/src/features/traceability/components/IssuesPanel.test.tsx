import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { RequirementArtifact, StoryArtifact, TraceGap } from '../types'
import { IssuesPanel } from './IssuesPanel'

const requirement = (id: string, code: string, name = code): RequirementArtifact => ({
    id,
    type: 'requirement',
    code,
    name,
    description: name,
    sourceText: null,
    unassigned: false,
    covered: null,
})

const story = (id: string, code: string, name = code): StoryArtifact => ({
    id,
    type: 'story',
    code,
    name,
    description: name,
    originalText: name,
    role: null,
    action: null,
    goal: null,
    validationStatus: null,
    classification: null,
    classificationRationale: null,
    clarificationItems: [],
    position: null,
})

const gap = (
    artifact: RequirementArtifact | StoryArtifact,
    label: string,
    rule: TraceGap['rule'] = 'R5',
): TraceGap => ({
    artifact,
    rule,
    label,
})

describe('IssuesPanel', () => {
    it('muestra el estado vacío y cierra con el botón y con Escape', async () => {
        const onClose = vi.fn<() => void>()
        const onSelect = vi.fn<(artifactId: string) => void>()
        const user = userEvent.setup()

        render(<IssuesPanel gaps={[]} onClose={onClose} onSelect={onSelect} />)

        expect(
            screen.getByRole('complementary', { name: 'Diagnóstico de trazabilidad' }),
        ).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'Huecos de trazabilidad' })).toBeInTheDocument()
        expect(
            screen.getByText(
                'No se detectaron huecos: cada artefacto tiene las relaciones esperadas.',
            ),
        ).toBeInTheDocument()
        expect(screen.getByText('Trazabilidad completa')).toBeInTheDocument()
        expect(document.querySelectorAll('.related-chip')).toHaveLength(0)

        await user.click(screen.getByRole('button', { name: 'Cerrar diagnóstico' }))
        expect(onClose).toHaveBeenCalledTimes(1)

        fireEvent.keyDown(window, { key: 'Escape' })
        expect(onClose).toHaveBeenCalledTimes(2)

        fireEvent.keyDown(window, { key: 'Enter' })
        expect(onClose).toHaveBeenCalledTimes(2)
    })

    it('usa el singular cuando hay un solo hueco', () => {
        const onClose = vi.fn<() => void>()
        const onSelect = vi.fn<(artifactId: string) => void>()

        render(
            <IssuesPanel
                gaps={[gap(story('s1', 'HU-1', 'Historia uno'), 'Historia sin requisitos derivados', 'R1')]}
                onClose={onClose}
                onSelect={onSelect}
            />,
        )

        expect(
            screen.getByText(/^1 artefacto tiene una relación esperada que falta\./),
        ).toBeInTheDocument()
        expect(screen.getByText('Historia sin requisitos derivados')).toBeInTheDocument()
        expect(screen.getByText('HU-1')).toBeInTheDocument()
        expect(screen.getByText('Historia uno')).toBeInTheDocument()
    })

    it('agrupa por etiqueta, recorta nombres largos y avisa al seleccionar', async () => {
        const onClose = vi.fn<() => void>()
        const onSelect = vi.fn<(artifactId: string) => void>()
        const user = userEvent.setup()
        const longName =
            'Requisito con un nombre extremadamente largo que supera los sesenta caracteres permitidos'
        const truncated = `${longName.slice(0, 59)}…`

        render(
            <IssuesPanel
                gaps={[
                    gap(requirement('r1', 'RF-1', longName), 'Requisito sin casos de prueba'),
                    gap(requirement('r2', 'RF-2', 'RF-2'), 'Requisito sin casos de prueba'),
                    gap(story('s1', 'HU-1', 'Historia uno'), 'Historia sin requisitos derivados', 'R1'),
                ]}
                onClose={onClose}
                onSelect={onSelect}
            />,
        )

        expect(
            screen.getByText(/^3 artefactos tienen una relación esperada que falta\./),
        ).toBeInTheDocument()

        const groupRequirements = screen
            .getByText('Requisito sin casos de prueba')
            .closest('.related-group') as HTMLElement
        const groupStories = screen
            .getByText('Historia sin requisitos derivados')
            .closest('.related-group') as HTMLElement

        expect(within(groupRequirements).getByText('2')).toBeInTheDocument()
        expect(within(groupRequirements).getAllByText('RF')).toHaveLength(2)
        expect(within(groupStories).getByText('1')).toBeInTheDocument()
        expect(within(groupStories).getByText('HU')).toBeInTheDocument()

        const names = groupRequirements.querySelectorAll('.related-name')
        expect(names).toHaveLength(2)
        expect(names[0]).toHaveTextContent(truncated)
        expect(names[1]?.textContent).toBe('')

        await user.click(screen.getByTitle(longName))
        expect(onSelect).toHaveBeenCalledWith('r1')

        await user.click(screen.getByTitle('Historia uno'))
        expect(onSelect).toHaveBeenCalledWith('s1')
    })
})
