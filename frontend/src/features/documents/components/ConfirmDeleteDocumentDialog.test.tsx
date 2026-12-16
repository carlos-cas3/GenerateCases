import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DocumentRecord } from '../types'
import { ConfirmDeleteDocumentDialog } from './ConfirmDeleteDocumentDialog'

const doc = (id: string): DocumentRecord => ({
    id,
    filename: `${id}.pdf`,
    fileType: 'pdf',
    sizeBytes: 1024,
    checksum: `sum-${id}`,
    uploadedAt: '2026-01-15T10:00:00Z',
})

describe('ConfirmDeleteDocumentDialog', () => {
    it('cerrado no muestra el diálogo', () => {
        render(
            <ConfirmDeleteDocumentDialog
                open={false}
                items={[doc('a')]}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('con un solo documento muestra su nombre y confirma o cancela', async () => {
        const user = userEvent.setup()
        const onCancel = vi.fn()
        const onConfirm = vi.fn()
        render(
            <ConfirmDeleteDocumentDialog
                open
                items={[doc('a')]}
                onCancel={onCancel}
                onConfirm={onConfirm}
            />,
        )

        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(screen.getByText('Eliminar documento')).toBeInTheDocument()
        expect(screen.getByText('«a.pdf»')).toBeInTheDocument()
        expect(screen.getByText(/¿Deseas eliminar el documento/)).toBeInTheDocument()
        expect(screen.getByText(/Esta acción no se puede deshacer\./)).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(onCancel).toHaveBeenCalledTimes(1)
        expect(onConfirm).not.toHaveBeenCalled()

        await user.click(screen.getByRole('button', { name: 'Eliminar' }))
        expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it('con varios documentos lista los nombres y el botón lleva la cantidad', async () => {
        const user = userEvent.setup()
        const onConfirm = vi.fn()
        const items = [doc('a'), doc('b'), doc('c')]
        render(
            <ConfirmDeleteDocumentDialog open items={items} onCancel={vi.fn()} onConfirm={onConfirm} />,
        )

        expect(screen.getByText('Eliminar documentos')).toBeInTheDocument()
        expect(screen.getByText('3 documentos')).toBeInTheDocument()
        expect(screen.getByText('a.pdf')).toBeInTheDocument()
        expect(screen.getByText('b.pdf')).toBeInTheDocument()
        expect(screen.getByText('c.pdf')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Eliminar (3)' }))
        expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it('con más de cinco documentos resume el resto con «y N más…»', () => {
        const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(doc)
        render(
            <ConfirmDeleteDocumentDialog open items={items} onCancel={vi.fn()} onConfirm={vi.fn()} />,
        )

        expect(screen.getByText('e.pdf')).toBeInTheDocument()
        expect(screen.queryByText('f.pdf')).not.toBeInTheDocument()
        expect(screen.queryByText('g.pdf')).not.toBeInTheDocument()
        expect(screen.getByText('y 2 más…')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Eliminar (7)' })).toBeInTheDocument()
    })

    it('mientras elimina deshabilita los botones y muestra el progreso', () => {
        const onCancel = vi.fn()
        const onConfirm = vi.fn()
        render(
            <ConfirmDeleteDocumentDialog
                open
                items={[doc('a')]}
                isDeleting
                onCancel={onCancel}
                onConfirm={onConfirm}
            />,
        )

        const cancelar = screen.getByRole('button', { name: 'Cancelar' })
        const eliminando = screen.getByRole('button', { name: 'Eliminando…' })
        expect(cancelar).toBeDisabled()
        expect(eliminando).toBeDisabled()
        expect(screen.getByRole('progressbar')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument()

        fireEvent.click(cancelar)
        fireEvent.click(eliminando)
        expect(onCancel).not.toHaveBeenCalled()
        expect(onConfirm).not.toHaveBeenCalled()
    })

    it('muestra el error con los detalles y la ayuda de documento en uso', () => {
        render(
            <ConfirmDeleteDocumentDialog
                open
                items={[doc('a'), doc('b'), doc('c')]}
                error={{
                    message: '2 de 3 no se pudieron eliminar.',
                    details: ['b.pdf: No se pudo eliminar.', 'c.pdf: En uso'],
                    inUse: true,
                }}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent('2 de 3 no se pudieron eliminar.')
        expect(screen.getByText('b.pdf: No se pudo eliminar.')).toBeInTheDocument()
        expect(screen.getByText('c.pdf: En uso')).toBeInTheDocument()
        expect(
            screen.getByText(
                'Para eliminar un documento con generaciones, elimina primero sus generaciones en Resultados.',
            ),
        ).toBeInTheDocument()
    })

    it('sin detalles ni documento en uso muestra solo el mensaje', () => {
        render(
            <ConfirmDeleteDocumentDialog
                open
                items={[doc('a')]}
                error={{ message: 'No se pudo eliminar. Inténtalo nuevamente.', details: [] }}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent('No se pudo eliminar. Inténtalo nuevamente.')
        expect(screen.queryByRole('list')).not.toBeInTheDocument()
        expect(screen.queryByText(/Para eliminar un documento con generaciones/)).not.toBeInTheDocument()
    })
})
