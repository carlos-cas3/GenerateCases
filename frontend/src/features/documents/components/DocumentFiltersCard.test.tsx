import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DocumentFiltersCard } from './DocumentFiltersCard'

describe('DocumentFiltersCard', () => {
    it('muestra la búsqueda vacía y el botón de limpiar deshabilitado sin filtros activos', () => {
        render(
            <DocumentFiltersCard
                filters={{ query: '', type: 'all' }}
                onFiltersChange={vi.fn()}
                onClear={vi.fn()}
                hasActiveFilters={false}
            />,
        )

        const search = screen.getByLabelText('Buscar por nombre del documento')
        expect(search).toHaveValue('')
        expect(search).toHaveAttribute('placeholder', 'Ej.: historias_usuario')
        expect(screen.getByRole('search', { name: 'Filtros de documentos' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Limpiar búsqueda' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeDisabled()
    })

    it('al escribir en la búsqueda notifica los filtros con el nuevo texto', () => {
        const onFiltersChange = vi.fn()
        render(
            <DocumentFiltersCard
                filters={{ query: '', type: 'pdf' }}
                onFiltersChange={onFiltersChange}
                onClear={vi.fn()}
                hasActiveFilters
            />,
        )

        fireEvent.change(screen.getByLabelText('Buscar por nombre del documento'), {
            target: { value: 'acta' },
        })
        expect(onFiltersChange).toHaveBeenCalledWith({ query: 'acta', type: 'pdf' })
    })

    it('con texto escrito muestra el botón para limpiar solo la búsqueda', async () => {
        const user = userEvent.setup()
        const onFiltersChange = vi.fn()
        render(
            <DocumentFiltersCard
                filters={{ query: 'acta', type: 'pdf' }}
                onFiltersChange={onFiltersChange}
                onClear={vi.fn()}
                hasActiveFilters
            />,
        )

        const search = screen.getByLabelText('Buscar por nombre del documento')
        expect(search).toHaveValue('acta')
        const clearQuery = screen.getByRole('button', { name: 'Limpiar búsqueda' })
        await user.click(clearQuery)
        expect(onFiltersChange).toHaveBeenCalledWith({ query: '', type: 'pdf' })
    })

    it('permite cambiar el filtro de tipo conservando la búsqueda', async () => {
        const onFiltersChange = vi.fn()
        render(
            <DocumentFiltersCard
                filters={{ query: 'informe', type: 'all' }}
                onFiltersChange={onFiltersChange}
                onClear={vi.fn()}
                hasActiveFilters
            />,
        )

        const tipo = screen.getByRole('combobox', { name: 'Tipo' })
        fireEvent.mouseDown(tipo)
        const opcion = await screen.findByRole('option', { name: 'DOCX' })
        fireEvent.click(opcion)
        expect(onFiltersChange).toHaveBeenCalledWith({ query: 'informe', type: 'docx' })
    })

    it('con filtros activos habilita «Limpiar filtros» y llama a onClear', async () => {
        const user = userEvent.setup()
        const onClear = vi.fn()
        render(
            <DocumentFiltersCard
                filters={{ query: '', type: 'docx' }}
                onFiltersChange={vi.fn()}
                onClear={onClear}
                hasActiveFilters
            />,
        )

        const limpiar = screen.getByRole('button', { name: 'Limpiar filtros' })
        expect(limpiar).toBeEnabled()
        await user.click(limpiar)
        expect(onClear).toHaveBeenCalledTimes(1)
    })

    it('acepta estilos sx en arreglo', () => {
        render(
            <DocumentFiltersCard
                filters={{ query: '', type: 'all' }}
                onFiltersChange={vi.fn()}
                onClear={vi.fn()}
                hasActiveFilters={false}
                sx={[{ p: 1 }, { m: 1 }]}
            />,
        )

        expect(screen.getByLabelText('Buscar por nombre del documento')).toBeInTheDocument()
    })
})
