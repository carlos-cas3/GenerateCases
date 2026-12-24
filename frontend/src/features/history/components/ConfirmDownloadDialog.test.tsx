import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ExecutionRecord } from '../types'
import { ConfirmDownloadDialog } from './ConfirmDownloadDialog'

const record = (id: string, clustering = true): ExecutionRecord => ({
    id,
    documentName: `${id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering,
})

describe('ConfirmDownloadDialog', () => {
    it('cerrado no muestra contenido', () => {
        render(
            <ConfirmDownloadDialog
                open={false}
                items={[record('a'), record('b')]}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(screen.queryByText('Descargar documentos')).not.toBeInTheDocument()
    })

    it('lista los documentos con su clustering y dispara las acciones', async () => {
        const user = userEvent.setup()
        const onCancel = vi.fn()
        const onConfirm = vi.fn()

        render(
            <ConfirmDownloadDialog
                open
                items={[record('uno', true), record('dos', false)]}
                onCancel={onCancel}
                onConfirm={onConfirm}
            />,
        )

        expect(screen.getByText('Descargar documentos')).toBeInTheDocument()
        expect(screen.getByText('2 documentos')).toBeInTheDocument()
        expect(screen.getByText('uno.pdf (con clustering)')).toBeInTheDocument()
        expect(screen.getByText('dos.pdf (sin clustering)')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(onCancel).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'Descargar (2)' }))
        expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it('con más de cinco documentos resume el resto', () => {
        const items = Array.from({ length: 7 }, (_, index) => record(`doc-${index}`))
        render(
            <ConfirmDownloadDialog
                open
                items={items}
                onCancel={vi.fn()}
                onConfirm={vi.fn()}
            />,
        )

        expect(screen.getAllByRole('listitem')).toHaveLength(6)
        expect(screen.getByText('y 2 más…')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Descargar (7)' })).toBeInTheDocument()
    })

    it('mientras descarga bloquea los botones y no se cierra con Escape', async () => {
        const user = userEvent.setup()
        const onCancel = vi.fn()

        render(
            <ConfirmDownloadDialog
                open
                items={[record('a'), record('b')]}
                isDownloading
                onCancel={onCancel}
                onConfirm={vi.fn()}
            />,
        )

        expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Descargando…' })).toBeDisabled()
        expect(document.querySelector('.MuiCircularProgress-root')).not.toBeNull()

        await user.keyboard('{Escape}')
        expect(onCancel).not.toHaveBeenCalled()
    })
})
