import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Generation } from '../types'
import { ConfirmDeleteGenerationDialog } from './ConfirmDeleteGenerationDialog'

const generation = (id: string, documentName = `${id}.pdf`): Generation => ({
    id,
    documentId: `doc-${id}`,
    documentName,
    createdAt: '2026-01-01T00:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [],
})

describe('ConfirmDeleteGenerationDialog', () => {
    it('no renderiza el diálogo cuando está cerrado', () => {
        render(
            <ConfirmDeleteGenerationDialog
                open={false}
                generations={[generation('g1')]}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('confirma la eliminación de una sola generación mostrando el documento', async () => {
        const user = userEvent.setup()
        const onCancel = vi.fn()
        const onConfirm = vi.fn()

        render(
            <ConfirmDeleteGenerationDialog
                open
                generations={[generation('g1', 'informe.pdf')]}
                onCancel={onCancel}
                onConfirm={onConfirm}
            />,
        )

        expect(screen.getByText('Eliminar generación')).toBeInTheDocument()
        expect(screen.getByText('«informe.pdf»')).toBeInTheDocument()
        expect(screen.getByText(/Esta acción no se puede deshacer/)).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Eliminar' }))
        expect(onConfirm).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(onCancel).toHaveBeenCalledTimes(1)
    })

    it('muestra la cantidad cuando hay varias generaciones', () => {
        render(
            <ConfirmDeleteGenerationDialog
                open
                generations={[generation('g1'), generation('g2'), generation('g3')]}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        expect(screen.getByText('Eliminar generaciones')).toBeInTheDocument()
        expect(screen.getByText('3 generaciones')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Eliminar (3)' })).toBeInTheDocument()
    })

    it('deshabilita las acciones y muestra el progreso mientras elimina', () => {
        const onCancel = vi.fn()
        const onConfirm = vi.fn()

        render(
            <ConfirmDeleteGenerationDialog
                open
                generations={[generation('g1')]}
                isDeleting
                onCancel={onCancel}
                onConfirm={onConfirm}
            />,
        )

        expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Eliminando…' })).toBeDisabled()
        expect(screen.getByRole('progressbar')).toBeInTheDocument()
        expect(onConfirm).not.toHaveBeenCalled()
        expect(onCancel).not.toHaveBeenCalled()
    })

    it('muestra el error de la petición dentro del diálogo', () => {
        render(
            <ConfirmDeleteGenerationDialog
                open
                generations={[generation('g1')]}
                errorMessage={'No se pudo eliminar.\nInténtalo nuevamente.'}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent('No se pudo eliminar.')
        expect(alert).toHaveTextContent('Inténtalo nuevamente.')
    })
})
