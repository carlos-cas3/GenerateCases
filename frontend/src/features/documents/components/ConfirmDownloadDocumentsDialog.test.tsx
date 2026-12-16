import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DocumentRecord } from '../types'
import { ConfirmDownloadDocumentsDialog } from './ConfirmDownloadDocumentsDialog'

const doc = (id: string, sizeBytes = 1024): DocumentRecord => ({
    id,
    filename: `${id}.pdf`,
    fileType: 'pdf',
    sizeBytes,
    checksum: `sum-${id}`,
    uploadedAt: '2026-01-15T10:00:00Z',
})

describe('ConfirmDownloadDocumentsDialog', () => {
    it('cerrado no muestra el diálogo', () => {
        render(
            <ConfirmDownloadDocumentsDialog
                open={false}
                items={[doc('a'), doc('b')]}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('resume la cantidad, el peso total y lista los documentos', async () => {
        const user = userEvent.setup()
        const onCancel = vi.fn()
        const onConfirm = vi.fn()
        render(
            <ConfirmDownloadDocumentsDialog
                open
                items={[doc('a', 1024), doc('b', 2048)]}
                onCancel={onCancel}
                onConfirm={onConfirm}
            />,
        )

        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(screen.getByText('Descargar documentos')).toBeInTheDocument()
        expect(screen.getByText('2 documentos')).toBeInTheDocument()
        expect(screen.getByText(/\(3 KB\) en un archivo ZIP con los originales\./)).toBeInTheDocument()
        expect(screen.getByText('a.pdf')).toBeInTheDocument()
        expect(screen.getByText('b.pdf')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(onCancel).toHaveBeenCalledTimes(1)
        expect(onConfirm).not.toHaveBeenCalled()

        await user.click(screen.getByRole('button', { name: 'Descargar (2)' }))
        expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it('con más de cinco documentos muestra «y N más…»', () => {
        const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => doc(id))
        render(
            <ConfirmDownloadDocumentsDialog open items={items} onCancel={vi.fn()} onConfirm={vi.fn()} />,
        )

        expect(screen.getByText('7 documentos')).toBeInTheDocument()
        expect(screen.getByText(/\(7 KB\)/)).toBeInTheDocument()
        expect(screen.getByText('e.pdf')).toBeInTheDocument()
        expect(screen.queryByText('f.pdf')).not.toBeInTheDocument()
        expect(screen.queryByText('g.pdf')).not.toBeInTheDocument()
        expect(screen.getByText('y 2 más…')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Descargar (7)' })).toBeInTheDocument()
    })

    it('mientras descarga deshabilita los botones y muestra el progreso', () => {
        const onCancel = vi.fn()
        const onConfirm = vi.fn()
        render(
            <ConfirmDownloadDocumentsDialog
                open
                items={[doc('a'), doc('b')]}
                isDownloading
                onCancel={onCancel}
                onConfirm={onConfirm}
            />,
        )

        const cancelar = screen.getByRole('button', { name: 'Cancelar' })
        const descargando = screen.getByRole('button', { name: 'Descargando…' })
        expect(cancelar).toBeDisabled()
        expect(descargando).toBeDisabled()
        expect(screen.getByRole('progressbar')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Descargar (2)' })).not.toBeInTheDocument()

        fireEvent.click(cancelar)
        fireEvent.click(descargando)
        expect(onCancel).not.toHaveBeenCalled()
        expect(onConfirm).not.toHaveBeenCalled()
    })
})
