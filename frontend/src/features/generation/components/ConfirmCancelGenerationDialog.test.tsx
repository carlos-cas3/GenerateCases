import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { Generation } from '../types'

const mocks = vi.hoisted(() => ({
    cancelGeneration: vi.fn(),
}))

vi.mock('../services/generationService', () => ({
    generationService: { cancelGeneration: mocks.cancelGeneration },
}))

import { ConfirmCancelGenerationDialog } from './ConfirmCancelGenerationDialog'

const deferred = <T,>() => {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

const generation = (id = 'g1'): Generation => ({
    id,
    documentId: 'doc-1',
    documentName: 'informe.pdf',
    createdAt: '2026-01-01T00:00:00Z',
    status: 'in_progress',
    semanticGrouping: true,
    stages: [],
})

const successOutcome = {
    severity: 'success',
    message: 'Cancelación solicitada. La generación se detendrá al terminar la etapa o llamada en curso.',
}

describe('ConfirmCancelGenerationDialog', () => {
    beforeEach(() => {
        mocks.cancelGeneration.mockReset()
    })

    it('no renderiza el diálogo si está cerrado o no hay generación', () => {
        const { unmount } = render(
            <ConfirmCancelGenerationDialog
                open={false}
                generation={generation()}
                onClose={vi.fn()}
                onSettled={vi.fn()}
            />,
        )
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        unmount()

        render(
            <ConfirmCancelGenerationDialog
                open
                generation={null}
                onClose={vi.fn()}
                onSettled={vi.fn()}
            />,
        )
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('permite volver y confirma la cancelación avisando el resultado', async () => {
        const user = userEvent.setup()
        const onClose = vi.fn()
        const onSettled = vi.fn()
        mocks.cancelGeneration.mockResolvedValue(generation())

        render(
            <ConfirmCancelGenerationDialog
                open
                generation={generation()}
                onClose={onClose}
                onSettled={onSettled}
            />,
        )

        expect(screen.getByText('¿Cancelar esta generación?')).toBeInTheDocument()
        expect(screen.getByText('informe.pdf')).toBeInTheDocument()
        expect(screen.getByText(/Se detendrá el pipeline al terminar la etapa/)).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Volver' }))
        expect(onClose).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'Cancelar generación' }))
        await waitFor(() => expect(onSettled).toHaveBeenCalledWith(successOutcome))
        expect(mocks.cancelGeneration).toHaveBeenCalledWith('g1')
    })

    it('bloquea las acciones mientras la cancelación está en curso', async () => {
        const user = userEvent.setup()
        const pending = deferred<Generation>()
        const onClose = vi.fn()
        const onSettled = vi.fn()
        mocks.cancelGeneration.mockReturnValue(pending.promise)

        render(
            <ConfirmCancelGenerationDialog
                open
                generation={generation()}
                onClose={onClose}
                onSettled={onSettled}
            />,
        )

        await user.click(screen.getByRole('button', { name: 'Cancelar generación' }))

        const confirmButton = screen.getByRole('button', { name: 'Cancelar generación' })
        const backButton = screen.getByRole('button', { name: 'Volver' })
        expect(confirmButton).toBeDisabled()
        expect(backButton).toBeDisabled()
        expect(screen.getByRole('progressbar')).toBeInTheDocument()
        expect(onSettled).not.toHaveBeenCalled()

        await act(async () => {
            pending.resolve(generation())
            await pending.promise
        })
        await waitFor(() => expect(onSettled).toHaveBeenCalledWith(successOutcome))
        expect(onClose).not.toHaveBeenCalled()
    })

    it('muestra un error y permite reintentar la cancelación', async () => {
        const user = userEvent.setup()
        const onSettled = vi.fn()
        mocks.cancelGeneration.mockRejectedValueOnce(new Error('red'))

        render(
            <ConfirmCancelGenerationDialog
                open
                generation={generation()}
                onClose={vi.fn()}
                onSettled={onSettled}
            />,
        )

        await user.click(screen.getByRole('button', { name: 'Cancelar generación' }))
        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('No se pudo cancelar. Inténtalo nuevamente.')
        expect(onSettled).not.toHaveBeenCalled()

        mocks.cancelGeneration.mockResolvedValueOnce(generation())
        await user.click(screen.getByRole('button', { name: 'Cancelar generación' }))
        await waitFor(() => expect(onSettled).toHaveBeenCalledWith(successOutcome))
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    })

    it.each(['GENERATION_NOT_ACTIVE', 'GENERATION_NOT_FOUND'])(
        'avisa advertencia cuando el backend responde %s',
        async (code) => {
            const user = userEvent.setup()
            const onSettled = vi.fn()
            mocks.cancelGeneration.mockRejectedValueOnce(new ApiError(409, code, 'ya terminó'))

            render(
                <ConfirmCancelGenerationDialog
                    open
                    generation={generation()}
                    onClose={vi.fn()}
                    onSettled={onSettled}
                />,
            )

            await user.click(screen.getByRole('button', { name: 'Cancelar generación' }))
            await waitFor(() =>
                expect(onSettled).toHaveBeenCalledWith({
                    severity: 'warning',
                    message: 'La generación ya no está en curso.',
                }),
            )
            expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        },
    )
})
