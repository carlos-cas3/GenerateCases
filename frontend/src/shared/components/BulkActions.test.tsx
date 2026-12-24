import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BulkActions, type BulkActionsProps } from './BulkActions'

const renderActions = (overrides: Partial<BulkActionsProps> = {}) => {
    const props: BulkActionsProps = {
        targetCount: 3,
        selectedCount: 0,
        selectedLabel: { one: 'seleccionada', many: 'seleccionadas' },
        onClearSelection: vi.fn(),
        onDownloadAll: vi.fn(),
        onDeleteAll: vi.fn(),
        ...overrides,
    }
    return { ...render(<BulkActions {...props} />), props }
}
const button = (name: string) => screen.getByRole('button', { name })

describe('BulkActions', () => {
    it('muestra las cantidades, avisa cada acción y pinta los controles propios al final', async () => {
        const user = userEvent.setup()
        const { props } = renderActions({ children: <button>Actualizar</button> })

        await user.click(button('Descargar todo (3)'))
        expect(props.onDownloadAll).toHaveBeenCalledTimes(1)
        await user.click(button('Eliminar todo (3)'))
        expect(props.onDeleteAll).toHaveBeenCalledTimes(1)
        expect(screen.getAllByRole('button').at(-1)).toHaveTextContent('Actualizar')
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
    })

    it('muestra el conteo en singular y plural y limpia la selección', async () => {
        const user = userEvent.setup()
        const { props, rerender } = renderActions({ selectedCount: 1 })
        expect(screen.getByText('1 seleccionada')).toBeInTheDocument()
        rerender(<BulkActions {...props} selectedCount={2} />)
        expect(screen.getByText('2 seleccionadas')).toBeInTheDocument()
        await user.click(button('Limpiar selección'))
        expect(props.onClearSelection).toHaveBeenCalledTimes(1)
    })

    it.each([
        ['sin filas', { targetCount: 0, isDownloading: true }, 'Descargar todo (0)', 'No hay filas para descargar'],
        ['descargando', { isDownloading: true }, 'Descargar todo (3)', 'Hay una descarga en curso'],
        ['sin filas', { targetCount: 0, isDeleting: true }, 'Eliminar todo (0)', 'No hay filas para eliminar'],
        ['eliminando', { isDeleting: true, deleteBlockedReason: 'Otro' }, 'Eliminar todo (3)', 'Hay una eliminación en curso'],
        ['con motivo propio', { deleteBlockedReason: 'Todas en curso', deleteHint: 'Aviso' }, 'Eliminar todo (3)', 'Todas en curso'],
    ])('%s: %o deshabilita «%s» y explica el motivo', async (_, overrides, name, reason) => {
        const user = userEvent.setup()
        renderActions(overrides)
        expect(button(name)).toBeDisabled()
        await user.hover(button(name).parentElement as HTMLElement)
        expect(await screen.findByText(reason)).toBeInTheDocument()
    })

    it('habilitado, «Eliminar todo» muestra la aclaración', async () => {
        const user = userEvent.setup()
        renderActions({ deleteHint: 'Se omitirán 2 en curso' })
        expect(button('Eliminar todo (3)')).toBeEnabled()
        await user.hover(button('Eliminar todo (3)'))
        expect(await screen.findByText('Se omitirán 2 en curso')).toBeInTheDocument()
    })
})
