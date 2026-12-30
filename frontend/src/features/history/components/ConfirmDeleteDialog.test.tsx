import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ExecutionRecord } from '../types'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'

const record = (id: string, documentName = `${id}.pdf`): ExecutionRecord => ({
    id,
    documentName,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    cancelledAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering: true,
})

describe('ConfirmDeleteDialog', () => {
    it('cerrado no muestra contenido', () => {
        render(
            <ConfirmDeleteDialog
                open={false}
                items={[record('a')]}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(screen.queryByText('Eliminar generación')).not.toBeInTheDocument()
    })

    it('con una generación muestra su documento y dispara cancelar y confirmar', async () => {
        const user = userEvent.setup()
        const onCancel = vi.fn()
        const onConfirm = vi.fn()

        render(
            <ConfirmDeleteDialog
                open
                items={[record('a', 'uno.pdf')]}
                onCancel={onCancel}
                onConfirm={onConfirm}
            />,
        )

        expect(screen.getByText('Eliminar generación')).toBeInTheDocument()
        expect(screen.getByText('«uno.pdf»')).toBeInTheDocument()
        expect(screen.getByText(/Esta acción no se puede deshacer\./)).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(onCancel).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'Eliminar' }))
        expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it('con varias generaciones muestra la cantidad y el botón con el total', () => {
        render(
            <ConfirmDeleteDialog
                open
                items={[record('a'), record('b')]}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        expect(screen.getByText('Eliminar generaciones')).toBeInTheDocument()
        expect(screen.getByText('2 generaciones')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Eliminar (2)' })).toBeInTheDocument()
    })

    it('mientras elimina bloquea botones, muestra el error y no se cierra con Escape', async () => {
        const user = userEvent.setup()
        const onCancel = vi.fn()

        render(
            <ConfirmDeleteDialog
                open
                items={[record('a')]}
                isDeleting
                errorMessage="No se pudo completar la eliminación."
                onCancel={onCancel}
                onConfirm={vi.fn()}
            />,
        )

        expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Eliminando…' })).toBeDisabled()
        expect(screen.getByText('No se pudo completar la eliminación.')).toBeInTheDocument()

        await user.keyboard('{Escape}')
        expect(onCancel).not.toHaveBeenCalled()
    })
})
