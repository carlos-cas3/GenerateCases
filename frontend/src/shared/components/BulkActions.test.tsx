import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BulkActions, type BulkActionsProps } from './BulkActions'

const renderActions = (overrides: Partial<BulkActionsProps> = {}) => {
    const props: BulkActionsProps = {
        selectedCount: 2,
        onClearSelection: vi.fn(),
        onDownloadAll: vi.fn(),
        onDeleteAll: vi.fn(),
        ...overrides,
    }
    return { ...render(<BulkActions {...props} />), props }
}
const button = (name: string) => screen.getByRole('button', { name })

describe('BulkActions', () => {
    it('con 2+ seleccionadas muestra los controles, avisa cada acción y deja los propios al final', async () => {
        const user = userEvent.setup()
        const { props } = renderActions({ selectedCount: 3, children: <button>Actualizar</button> })
        const clear = button('Limpiar selección')

        expect(clear).toHaveClass('MuiButton-outlined')
        expect(screen.queryByText('3 seleccionadas')).not.toBeInTheDocument()
        await user.click(clear)
        expect(props.onClearSelection).toHaveBeenCalledTimes(1)

        await user.click(button('Descargar todo (3)'))
        expect(props.onDownloadAll).toHaveBeenCalledTimes(1)
        await user.click(button('Eliminar todo (3)'))
        expect(props.onDeleteAll).toHaveBeenCalledTimes(1)
        expect(screen.getAllByRole('button').at(-1)).toHaveTextContent('Actualizar')
    })

    it('con 1 seleccionada solo muestra «Limpiar selección»', async () => {
        const user = userEvent.setup()
        const { props, rerender } = renderActions({ selectedCount: 1 })
        await user.click(button('Limpiar selección'))
        expect(props.onClearSelection).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()

        rerender(<BulkActions {...props} selectedCount={0} />)
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
    })

    it('sin selección no muestra controles de lote', () => {
        renderActions({ selectedCount: 0 })
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()
    })

    it.each([
        ['descargando', { isDownloading: true }, 'Descargar todo (3)', 'Hay una descarga en curso'],
        ['eliminando', { isDeleting: true, deleteBlockedReason: 'Otro' }, 'Eliminar todo (3)', 'Hay una eliminación en curso'],
        ['con motivo propio', { deleteBlockedReason: 'Todas en curso', deleteHint: 'Aviso' }, 'Eliminar todo (3)', 'Todas en curso'],
    ])('%s: deshabilita «%s» y explica el motivo', async (_, overrides, name, reason) => {
        const user = userEvent.setup()
        renderActions({ selectedCount: 3, ...overrides })
        expect(button(name)).toBeDisabled()
        await user.hover(button(name).parentElement as HTMLElement)
        expect(await screen.findByText(reason)).toBeInTheDocument()
    })

    it('habilitado, «Eliminar todo» muestra la aclaración', async () => {
        const user = userEvent.setup()
        renderActions({ selectedCount: 3, deleteHint: 'Se omitirán 2 en curso' })
        expect(button('Eliminar todo (3)')).toBeEnabled()
        await user.hover(button('Eliminar todo (3)'))
        expect(await screen.findByText('Se omitirán 2 en curso')).toBeInTheDocument()
    })
})
