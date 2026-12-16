import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { ExecutionStage, Generation } from '../types'

const mocks = vi.hoisted(() => ({
    useGenerationDownload: vi.fn(),
    download: vi.fn(),
}))

vi.mock('../hooks/useGenerationDownload', () => ({
    useGenerationDownload: mocks.useGenerationDownload,
}))

import { GenerationDownloadDialog } from './GenerationDownloadDialog'

const stage = (
    id: string,
    status: ExecutionStage['status'] = 'completed',
    title = `Etapa ${id}`,
): ExecutionStage => ({
    id,
    title,
    status,
})

const generation = (id: string, overrides: Partial<Generation> = {}): Generation => ({
    id,
    documentId: `doc-${id}`,
    documentName: `${id}.pdf`,
    createdAt: '2026-01-01T00:00:00Z',
    status: 'completed',
    semanticGrouping: true,
    stages: [stage('p1'), stage('p2')],
    ...overrides,
})

describe('GenerationDownloadDialog', () => {
    beforeEach(() => {
        mocks.download.mockReset()
        mocks.useGenerationDownload.mockReset()
        mocks.useGenerationDownload.mockReturnValue({
            download: mocks.download,
            isDownloading: false,
        })
    })

    it('no renderiza el diálogo cuando está cerrado', () => {
        render(
            <GenerationDownloadDialog
                open={false}
                generations={[generation('g1')]}
                onClose={vi.fn()}
                onDownloaded={vi.fn()}
            />,
        )

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('descarga una generación con todas sus secciones y avisa el archivo', async () => {
        const user = userEvent.setup()
        const onClose = vi.fn()
        const onDownloaded = vi.fn()
        const target = generation('g1')
        mocks.download.mockResolvedValue({ ok: true, fileName: 'generacion_informe.zip' })

        render(
            <GenerationDownloadDialog
                open
                generations={[target]}
                onClose={onClose}
                onDownloaded={onDownloaded}
            />,
        )

        expect(screen.getByRole('heading', { name: 'Descargar generación' })).toBeInTheDocument()
        const list = screen.getByRole('list', { name: 'Generaciones a descargar' })
        expect(within(list).getAllByRole('listitem')).toHaveLength(1)
        expect(within(list).getByText('g1.pdf')).toBeInTheDocument()
        expect(within(list).getByText(formatDateTime(target.createdAt))).toBeInTheDocument()

        expect(screen.getByRole('checkbox', { name: 'Todo' })).toBeChecked()
        expect(
            screen.getByRole('checkbox', { name: 'Configuración de la generación' }),
        ).toBeChecked()
        expect(screen.getByRole('checkbox', { name: 'P1 — Etapa p1' })).toBeChecked()
        expect(screen.getByRole('checkbox', { name: 'P2 — Etapa p2' })).toBeChecked()
        expect(screen.queryByText('1/1')).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(onClose).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'Descargar ZIP' }))
        await waitFor(() => expect(onDownloaded).toHaveBeenCalledWith('generacion_informe.zip'))
        expect(mocks.download).toHaveBeenCalledWith([target], ['config', 'p1', 'p2'])
    })

    it('resume varias generaciones con cobertura por etapa y lista truncada', () => {
        const generations: Generation[] = [
            generation('g1', { stages: [stage('p1', 'completed'), stage('p2', 'pending')] }),
            generation('g2', { stages: [stage('p1', 'completed'), stage('p2', 'pending')] }),
            generation('g3', { stages: [stage('p1', 'completed'), stage('p2', 'pending')] }),
            generation('g4', { stages: [stage('p1', 'completed'), stage('p2', 'pending')] }),
            generation('g5', { stages: [stage('p1', 'completed'), stage('p2', 'pending')] }),
            generation('g6', { stages: [stage('p1', 'completed'), stage('p2', 'completed')] }),
        ]

        render(
            <GenerationDownloadDialog
                open
                generations={generations}
                onClose={vi.fn()}
                onDownloaded={vi.fn()}
            />,
        )

        expect(
            screen.getByRole('heading', { name: 'Descargar 6 generaciones' }),
        ).toBeInTheDocument()
        const list = screen.getByRole('list', { name: 'Generaciones a descargar' })
        expect(within(list).getAllByRole('listitem')).toHaveLength(6)
        expect(within(list).getByText('g5.pdf')).toBeInTheDocument()
        expect(within(list).queryByText('g6.pdf')).not.toBeInTheDocument()
        expect(within(list).getByText('y 1 más…')).toBeInTheDocument()

        const p2Checkbox = screen.getByRole('checkbox', { name: /P2 — Etapa p2/ })
        expect(p2Checkbox).toBeChecked()
        const coverage = screen.getByText('1/6')
        expect(coverage).toHaveAttribute('title', 'Incluida en 1 de 6 generaciones')
        expect(screen.queryByText('6/6')).not.toBeInTheDocument()
        expect(
            screen.getByText(/Las generaciones elegidas llegaron a etapas distintas/),
        ).toBeInTheDocument()
    })

    it('alterna secciones, marca estado indeterminado y deshabilita sin selección', async () => {
        const user = userEvent.setup()
        const onDownloaded = vi.fn()
        const target = generation('g1')
        mocks.download.mockResolvedValue({ ok: true, fileName: 'solo-p2.zip' })

        render(
            <GenerationDownloadDialog
                open
                generations={[target]}
                onClose={vi.fn()}
                onDownloaded={onDownloaded}
            />,
        )

        const todo = screen.getByRole('checkbox', { name: 'Todo' })
        const config = screen.getByRole('checkbox', { name: 'Configuración de la generación' })
        const p1 = screen.getByRole('checkbox', { name: 'P1 — Etapa p1' })
        const p2 = screen.getByRole('checkbox', { name: 'P2 — Etapa p2' })
        const submit = screen.getByRole('button', { name: 'Descargar ZIP' })

        await user.click(todo)
        expect(todo).not.toBeChecked()
        expect(config).not.toBeChecked()
        expect(p1).not.toBeChecked()
        expect(p2).not.toBeChecked()
        expect(submit).toBeDisabled()

        await user.click(p1)
        expect(p1).toBeChecked()
        expect(todo).not.toBeChecked()
        expect(todo).toHaveAttribute('data-indeterminate', 'true')
        expect(submit).toBeEnabled()

        await user.click(todo)
        expect(todo).toBeChecked()
        expect(config).toBeChecked()
        expect(p2).toBeChecked()
        expect(submit).toBeEnabled()

        await user.click(p1)
        expect(p1).not.toBeChecked()
        expect(config).toBeChecked()
        expect(p2).toBeChecked()
        expect(todo).not.toBeChecked()
        expect(todo).toHaveAttribute('data-indeterminate', 'true')

        await user.click(p1)
        expect(p1).toBeChecked()
        expect(todo).toBeChecked()

        await user.click(todo)
        expect(submit).toBeDisabled()

        await user.click(p2)
        await user.click(submit)
        await waitFor(() => expect(onDownloaded).toHaveBeenCalledWith('solo-p2.zip'))
        expect(mocks.download).toHaveBeenCalledWith([target], ['p2'])
    })

    it('muestra error si falla la descarga y no avisa en caso ocupado', async () => {
        const user = userEvent.setup()
        const onDownloaded = vi.fn()
        mocks.download
            .mockResolvedValueOnce({ ok: false, reason: 'error' })
            .mockResolvedValueOnce({ ok: false, reason: 'busy' })

        render(
            <GenerationDownloadDialog
                open
                generations={[generation('g1')]}
                onClose={vi.fn()}
                onDownloaded={onDownloaded}
            />,
        )

        await user.click(screen.getByRole('button', { name: 'Descargar ZIP' }))
        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('No se pudo preparar la descarga. Inténtalo nuevamente.')
        expect(onDownloaded).not.toHaveBeenCalled()

        await user.click(screen.getByRole('button', { name: 'Descargar ZIP' }))
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
        expect(mocks.download).toHaveBeenCalledTimes(2)
        expect(onDownloaded).not.toHaveBeenCalled()
    })

    it('deshabilita el formulario y muestra progreso mientras prepara el ZIP', () => {
        mocks.useGenerationDownload.mockReturnValue({
            download: mocks.download,
            isDownloading: true,
        })

        render(
            <GenerationDownloadDialog
                open
                generations={[generation('g1')]}
                onClose={vi.fn()}
                onDownloaded={vi.fn()}
            />,
        )

        const submit = screen.getByRole('button', { name: 'Preparando ZIP…' })
        expect(submit).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
        expect(screen.getByRole('checkbox', { name: 'Todo' })).toBeDisabled()
        expect(screen.getByRole('checkbox', { name: 'P1 — Etapa p1' })).toBeDisabled()
        expect(screen.getByRole('progressbar')).toBeInTheDocument()
        expect(
            screen.getByText(/Solo se ofrecen las etapas hasta donde llegó cada generación/),
        ).toBeInTheDocument()
    })
})
