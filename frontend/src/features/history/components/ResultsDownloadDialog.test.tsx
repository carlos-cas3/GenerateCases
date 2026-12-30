import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { ExecutionRecord } from '../types'
import { ResultsDownloadDialog, type ResultsDownloadDialogProps } from './ResultsDownloadDialog'

const record = (id: string, clustering = true): ExecutionRecord => ({
    id,
    documentName: `${id}.pdf`,
    uploadedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    startedAt: null,
    cancelledAt: null,
    status: 'completed',
    huCount: null,
    rfCount: null,
    cpCount: null,
    clustering,
})

const LABELS = ['Historias de usuario (HU)', 'Requisitos funcionales (RF)', 'Casos de prueba (CP)', 'Clústeres']

const setup = (overrides: Partial<ResultsDownloadDialogProps> = {}) => {
    const props: ResultsDownloadDialogProps = {
        open: true,
        items: [record('uno'), record('dos', false)],
        download: vi.fn().mockResolvedValue({ ok: true, fileName: 'r.zip' }),
        progress: null,
        onClose: vi.fn(),
        onDownloaded: vi.fn(),
        ...overrides,
    }
    return { props, user: userEvent.setup(), ...render(<ResultsDownloadDialog {...props} />) }
}

const submit = () => screen.getByRole('button', { name: 'Descargar ZIP' })

describe('ResultsDownloadDialog', () => {
    it('cerrado no muestra contenido', () => {
        setup({ open: false })
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('empieza con todo marcado, resume los destinos y no habla de documentos', () => {
        setup()
        expect(screen.getByRole('dialog', { name: 'Descargar resultados de 2 generaciones' })).toBeInTheDocument()
        for (const name of LABELS) expect(screen.getByRole('checkbox', { name })).toBeChecked()
        expect(screen.getByText('uno.pdf (con clustering)')).toBeInTheDocument()
        expect(screen.getByText('dos.pdf (sin clustering)')).toBeInTheDocument()
        expect(screen.getByRole('dialog')).not.toHaveTextContent(/documento/i)
    })

    it('con más de cinco generaciones resume el resto', () => {
        setup({ items: Array.from({ length: 7 }, (_, index) => record(`g${index}`)) })
        expect(screen.getAllByRole('listitem')).toHaveLength(6)
        expect(screen.getByText('y 2 más…')).toBeInTheDocument()
    })

    it('descarga solo lo marcado y sin nada marcado no deja confirmar', async () => {
        const { props, user } = setup()
        for (const name of LABELS) await user.click(screen.getByRole('checkbox', { name }))
        expect(submit()).toBeDisabled()

        await user.click(screen.getByRole('checkbox', { name: 'Clústeres' }))
        await user.click(submit())
        expect(props.download).toHaveBeenCalledWith(props.items, ['clusters'])
        expect(props.onDownloaded).toHaveBeenCalledWith('r.zip')
    })

    it('mientras descarga muestra el progreso y no se puede cerrar', async () => {
        const { props, user, rerender } = setup({ progress: { done: 1, total: 2 } })
        expect(screen.getByRole('status')).toHaveTextContent('Generaciones leídas: 1/2')
        expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Descargando…' })).toBeDisabled()
        expect(screen.getByRole('checkbox', { name: LABELS[0] })).toBeDisabled()
        await user.keyboard('{Escape}')
        expect(props.onClose).not.toHaveBeenCalled()

        rerender(<ResultsDownloadDialog {...props} progress={{ done: 2, total: 2 }} />)
        expect(screen.getByRole('status')).toHaveTextContent('Armando el archivo ZIP…')
    })

    it('se cierra con Escape y con Cancelar', async () => {
        const { props, user } = setup()
        await user.keyboard('{Escape}')
        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(props.onClose).toHaveBeenCalledTimes(2)
    })

    it.each([
        [new ApiError(404, 'GENERATION_NOT_FOUND', 'x'), 'Una de las generaciones ya no existe'],
        [new ApiError(0, 'NETWORK_ERROR', 'x'), 'No se pudo conectar con el servidor'],
        [new Error('x'), 'No se pudo preparar la descarga'],
    ])('muestra el error dentro del modal y lo limpia al reintentar (%#)', async (error, message) => {
        const download = vi
            .fn()
            .mockResolvedValueOnce({ ok: false, reason: 'error', error })
            .mockResolvedValueOnce({ ok: false, reason: 'busy' })
        const { props, user } = setup({ download })
        await user.click(submit())
        expect(await screen.findByRole('alert')).toHaveTextContent(message)
        expect(props.onDownloaded).not.toHaveBeenCalled()

        await user.click(submit())
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
})
