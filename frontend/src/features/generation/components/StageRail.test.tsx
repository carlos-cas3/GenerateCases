import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ExecutionStage } from '../types'
import { StageRail } from './StageRail'

const stage = (partial: Partial<ExecutionStage> & { id: string }): ExecutionStage => ({
    title: partial.id.toUpperCase(),
    status: 'completed',
    ...partial,
})

describe('StageRail', () => {
    it('muestra seis columnas de esqueleto durante la primera carga', () => {
        render(<StageRail stages={[]} isLoading onSelectStage={vi.fn()} />)

        const rail = screen.getByRole('list', { name: 'Etapas del pipeline' })
        expect(rail).toHaveAttribute('aria-busy', 'true')
        expect(within(rail).getAllByRole('listitem')).toHaveLength(6)
        expect(within(rail).queryByRole('button')).not.toBeInTheDocument()
    })

    it('sin etapas no muestra elementos ni marca ocupado', () => {
        render(<StageRail stages={[]} onSelectStage={vi.fn()} sx={[{ p: 0 }]} />)

        const rail = screen.getByRole('list', { name: 'Etapas del pipeline' })
        expect(rail).not.toHaveAttribute('aria-busy')
        expect(within(rail).queryAllByRole('listitem')).toHaveLength(0)
    })

    it('pinta las etapas con sus estados, conteos y selecciona al hacer clic', async () => {
        const user = userEvent.setup()
        const onSelectStage = vi.fn()
        const stages: ExecutionStage[] = [
            stage({
                id: 'p1',
                title: 'Segmentación',
                status: 'completed',
                durationLabel: '12 s',
                runtimeInfo: {
                    stories_identified: 3,
                    valid_count: 2,
                    warning_count: 1,
                    invalid_count: 0,
                },
            }),
            stage({
                id: 'p2',
                title: 'Requisitos',
                status: 'in_progress',
                warnings: [
                    { code: 'W1', message: 'Aviso uno' },
                    { code: 'W2', message: 'Aviso dos' },
                ],
                runtimeInfo: { stories_processed: 2, requirements_count: 1, batches: 1 },
            }),
            stage({
                id: 'p3',
                title: 'Embeddings',
                status: 'skipped',
                summary: 'Se omitió por agrupación',
            }),
            stage({
                id: 'p4',
                title: 'Clústeres',
                status: 'failed',
                errorMessage: 'No se pudo agrupar',
            }),
            stage({
                id: 'p5',
                title: 'Contexto',
                status: 'cancelled',
                runtimeInfo: { units: 1 },
            }),
            stage({
                id: 'p6',
                title: 'Casos',
                status: 'pending',
                warnings: [{ code: 'W3', message: 'Aviso tres' }],
                runtimeInfo: {
                    units_succeeded: 1,
                    units: 2,
                    test_cases_count: 4,
                    units_failed: 1,
                },
            }),
            stage({ id: 'p7', title: 'Sin datos', status: 'pending' }),
        ]

        render(<StageRail stages={stages} onSelectStage={onSelectStage} sx={{ mt: 1 }} />)

        const rail = screen.getByRole('list', { name: 'Etapas del pipeline' })
        expect(within(rail).getAllByRole('listitem')).toHaveLength(7)
        expect(screen.getAllByText('En espera')).toHaveLength(2)
        expect(screen.getByText('Completada')).toBeInTheDocument()
        expect(screen.getByText('En ejecución')).toBeInTheDocument()
        expect(screen.getByText('Omitida')).toBeInTheDocument()
        expect(screen.getByText('Fallida')).toBeInTheDocument()
        expect(screen.getByText('Cancelada')).toBeInTheDocument()
        expect(screen.getByText('Se omitió por agrupación')).toBeInTheDocument()
        expect(screen.getByText('No se pudo agrupar')).toBeInTheDocument()
        expect(screen.getByText('3 HU identificadas')).toBeInTheDocument()
        expect(screen.getByText('2 válidas · 1 con advertencias · 0 inválidas')).toBeInTheDocument()
        expect(screen.getByText('1 unidades de contexto')).toBeInTheDocument()
        expect(screen.getByText('1/2 unidades con casos')).toBeInTheDocument()
        expect(screen.getByText('4 casos generados')).toBeInTheDocument()
        expect(screen.getByText('1 unidades fallidas')).toBeInTheDocument()

        const p1Tile = screen.getByRole('button', {
            name: 'Ver detalle de la etapa 1: Segmentación',
        })
        const p2Tile = screen.getByRole('button', {
            name: 'Ver detalle de la etapa 2: Requisitos',
        })
        const p4Tile = screen.getByRole('button', {
            name: 'Ver detalle de la etapa 4: Clústeres',
        })
        expect(p1Tile.closest('li')).not.toHaveAttribute('aria-current')
        expect(p2Tile.closest('li')).toHaveAttribute('aria-current', 'step')
        expect(within(p2Tile).getByText('2')).toBeInTheDocument()
        expect(within(p4Tile).getByText('P4')).toBeInTheDocument()
        expect(within(p1Tile).getByText('P1 (12 s)')).toBeInTheDocument()
        expect(screen.getAllByText(/12 s/)).toHaveLength(1)

        // Un solo indicador visual (el icono); el estado se anuncia como descripción del botón.
        expect(rail.querySelector('.MuiChip-root')).toBeNull()
        const descriptions = [
            'Completada',
            'En ejecución',
            'Omitida',
            'Fallida',
            'Cancelada',
            'En espera',
            'En espera',
        ]
        within(rail)
            .getAllByRole('button')
            .forEach((tile, index) => expect(tile).toHaveAccessibleDescription(descriptions[index]))

        await user.click(p1Tile)
        expect(onSelectStage).toHaveBeenCalledWith('p1')

        await user.click(p2Tile)
        expect(onSelectStage).toHaveBeenLastCalledWith('p2')
    })
})
