import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { ReuseOffer } from '../utils/reuseCandidate'
import { ReuseRequirementsDialog } from './ReuseRequirementsDialog'

const offer: ReuseOffer = {
    kind: 'reuse',
    sourceGenerationId: 'g-1',
    sourceDocumentId: 'doc-1',
    sourceCreatedAt: '2026-01-15T10:30:00Z',
    sourceSemanticGrouping: true,
    requirementsCount: 12,
    documentName: 'informe.pdf',
    knownGenerationIds: ['g-1'],
}

const setup = (props: { open?: boolean; offer?: ReuseOffer | null } = {}) => {
    const handlers = { onAccept: vi.fn(), onReject: vi.fn(), onCancel: vi.fn() }
    render(<ReuseRequirementsDialog open offer={offer} {...props} {...handlers} />)
    return handlers
}

describe('ReuseRequirementsDialog', () => {
    it('muestra los datos de la generación origen y enfoca «Cancelar»', () => {
        setup()
        const dialog = screen.getByRole('dialog', { name: 'Reutilizar los RF de una generación anterior' })
        expect(dialog).toHaveTextContent('«informe.pdf» con agrupación semántica')
        expect(dialog).toHaveTextContent(formatDateTime(offer.sourceCreatedAt))
        expect(dialog).toHaveTextContent('con 12 RF')
        expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
            'Cancelar',
            'Generar todo de nuevo',
            'Reutilizar RF',
        ])
        expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    })

    it('describe la configuración sin agrupación', () => {
        setup({ offer: { ...offer, sourceSemanticGrouping: false } })
        expect(screen.getByRole('dialog')).toHaveTextContent('«informe.pdf» sin agrupación semántica')
    })

    it('cada botón llama solo a su acción', async () => {
        const user = userEvent.setup()
        const { onAccept, onReject, onCancel } = setup()
        const counts = () => [onAccept, onReject, onCancel].map((fn) => fn.mock.calls.length)
        await user.click(screen.getByRole('button', { name: 'Reutilizar RF' }))
        expect(counts()).toEqual([1, 0, 0])
        await user.click(screen.getByRole('button', { name: 'Generar todo de nuevo' }))
        expect(counts()).toEqual([1, 1, 0])
        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(counts()).toEqual([1, 1, 1])
    })

    it('Escape y el clic fuera equivalen a cancelar', async () => {
        const user = userEvent.setup()
        const { onAccept, onReject, onCancel } = setup()
        await user.keyboard('{Escape}')
        expect(onCancel).toHaveBeenCalledTimes(1)
        const container = document.querySelector('.MuiDialog-container') as HTMLElement
        fireEvent.mouseDown(container)
        fireEvent.click(container)
        expect(onCancel).toHaveBeenCalledTimes(2)
        expect(onAccept).not.toHaveBeenCalled()
        expect(onReject).not.toHaveBeenCalled()
    })

    it.each([{ open: false }, { offer: null }])('no se muestra con %o', (props) => {
        setup(props)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
})

describe('ReuseRequirementsDialog con oferta de la misma configuración', () => {
    const duplicate: ReuseOffer = { ...offer, kind: 'duplicate', sourceSemanticGrouping: false }

    it('avisa de que ya existe la generación y ofrece «Generar de nuevo»', () => {
        setup({ offer: duplicate })
        const dialog = screen.getByRole('dialog', { name: 'Ya existe una generación con esta configuración' })
        expect(dialog).toHaveTextContent('«informe.pdf» sin agrupación semántica')
        expect(dialog).toHaveTextContent(formatDateTime(offer.sourceCreatedAt))
        expect(dialog).toHaveTextContent('con 12 RF')
        expect(dialog).toHaveTextContent('los RF pueden ser distintos')
        expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
            'Cancelar',
            'Generar de nuevo',
        ])
        expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    })

    it('cada botón llama solo a su acción y Escape cancela', async () => {
        const user = userEvent.setup()
        const { onAccept, onReject, onCancel } = setup({ offer: duplicate })
        await user.click(screen.getByRole('button', { name: 'Generar de nuevo' }))
        expect(onReject).toHaveBeenCalledTimes(1)
        expect(onAccept).not.toHaveBeenCalled()
        expect(onCancel).not.toHaveBeenCalled()
        await user.keyboard('{Escape}')
        expect(onCancel).toHaveBeenCalledTimes(1)
    })
})
