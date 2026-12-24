import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { DocumentRecord } from '../types'
import { DocumentsTableCard, type DocumentsTableCardProps } from './DocumentsTableCard'

const doc = (id: string, overrides: Partial<DocumentRecord> = {}): DocumentRecord => ({
    id,
    filename: `${id}.pdf`,
    fileType: 'pdf',
    sizeBytes: 1024,
    checksum: `sum-${id}`,
    uploadedAt: '2026-01-15T10:00:00Z',
    ...overrides,
})

const docA = doc('a', { filename: 'a.pdf', sizeBytes: 1024, uploadedAt: '2026-01-15T10:00:00Z' })
const docB = doc('b', { filename: 'b.docx', fileType: 'docx', sizeBytes: 2 * 1024 * 1024, uploadedAt: '2026-02-20T15:30:00Z' })
const docC = doc('c', { filename: 'c.txt', fileType: 'txt', sizeBytes: 2048, uploadedAt: '2026-03-05T08:00:00Z' })

const makeProps = (overrides: Partial<DocumentsTableCardProps> = {}): DocumentsTableCardProps => ({
    rows: [docA, docB],
    targetRows: overrides.rows ?? [docA, docB],
    filteredCount: 2,
    loadedCount: 2,
    serverTotal: 2,
    hasActiveFilters: false,
    onClearFilters: vi.fn(),
    page: 0,
    pageSize: 5,
    onPageChange: vi.fn(),
    onPageSizeChange: vi.fn(),
    selected: [],
    onToggleSelect: vi.fn(),
    onToggleAll: vi.fn(),
    onClearSelection: vi.fn(),
    onDownloadRequest: vi.fn(),
    onDeleteRequest: vi.fn(),
    onPreviewRequest: vi.fn(),
    ...overrides,
})

describe('DocumentsTableCard', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('muestra la cabecera de la tarjeta y las columnas de la tabla', () => {
        render(<DocumentsTableCard {...makeProps()} />)

        expect(screen.getByText('Documentos subidos')).toBeInTheDocument()
        expect(
            screen.getByText('Archivos originales que se usaron para generar casos de prueba.'),
        ).toBeInTheDocument()
        expect(screen.getByRole('table', { name: 'Documentos' })).toBeInTheDocument()
        expect(screen.getByText('Documento')).toBeInTheDocument()
        expect(screen.getByText('Tipo')).toBeInTheDocument()
        expect(screen.getByText('Tamaño')).toBeInTheDocument()
        expect(screen.getByText('Subido')).toBeInTheDocument()
        expect(screen.getByText('Acciones')).toBeInTheDocument()
    })

    it('mientras carga muestra esqueletos y deshabilita el checkbox de cabecera', () => {
        render(<DocumentsTableCard {...makeProps({ isLoading: true, rows: [], loadedCount: 0 })} />)

        expect(document.querySelectorAll('tbody tr[aria-busy="true"]')).toHaveLength(5)
        expect(
            screen.getByRole('checkbox', { name: 'Seleccionar todos los documentos' }),
        ).toBeDisabled()
        expect(screen.queryByText('Aún no hay documentos subidos.')).not.toBeInTheDocument()
        expect(screen.queryByText('Filas por página')).not.toBeInTheDocument()
    })

    it('muestra el error y reintenta cuando hay callback', async () => {
        const user = userEvent.setup()
        const onRetry = vi.fn()
        render(
            <DocumentsTableCard
                {...makeProps({
                    errorMessage: 'No se pudieron cargar los documentos. Inténtalo nuevamente.',
                    onRetry,
                })}
            />,
        )

        expect(screen.getByRole('alert')).toHaveTextContent(
            'No se pudieron cargar los documentos. Inténtalo nuevamente.',
        )
        expect(screen.queryByRole('table', { name: 'Documentos' })).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(onRetry).toHaveBeenCalledTimes(1)
    })

    it('sin callback de reintento no muestra el botón Reintentar', () => {
        render(<DocumentsTableCard {...makeProps({ errorMessage: 'Fallo de carga' })} />)

        expect(screen.getByRole('alert')).toHaveTextContent('Fallo de carga')
        expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    })

    it('avisa que solo se muestran los primeros documentos cuando el servidor tiene más', () => {
        render(
            <DocumentsTableCard
                {...makeProps({ loadedCount: 2, filteredCount: 2, serverTotal: 5 })}
            />,
        )

        expect(
            screen.getByText(
                'Mostrando los primeros 2 de 5 documentos (los más recientes). La búsqueda solo cubre los mostrados.',
            ),
        ).toBeInTheDocument()
    })

    it('sin documentos cargados muestra el estado vacío y la acción de nueva generación', async () => {
        const user = userEvent.setup()
        const onCreateGeneration = vi.fn()
        render(
            <DocumentsTableCard
                {...makeProps({
                    rows: [],
                    loadedCount: 0,
                    filteredCount: 0,
                    serverTotal: 0,
                    onCreateGeneration,
                })}
            />,
        )

        expect(screen.getByText('Aún no hay documentos subidos.')).toBeInTheDocument()
        expect(
            screen.getByRole('checkbox', { name: 'Seleccionar todos los documentos' }),
        ).toBeDisabled()
        await user.click(screen.getByRole('button', { name: 'Ir a Nueva generación' }))
        expect(onCreateGeneration).toHaveBeenCalledTimes(1)
    })

    it('en el estado vacío sin callback no muestra el botón de nueva generación', () => {
        render(
            <DocumentsTableCard
                {...makeProps({ rows: [], loadedCount: 0, filteredCount: 0, serverTotal: 0 })}
            />,
        )

        expect(screen.getByText('Aún no hay documentos subidos.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Ir a Nueva generación' })).not.toBeInTheDocument()
    })

    it('sin coincidencias con filtros activos muestra el vacío y permite limpiar filtros', async () => {
        const user = userEvent.setup()
        const onClearFilters = vi.fn()
        render(
            <DocumentsTableCard
                {...makeProps({
                    rows: [],
                    loadedCount: 2,
                    filteredCount: 0,
                    hasActiveFilters: true,
                    onClearFilters,
                })}
            />,
        )

        expect(
            screen.getByText('No se encontraron documentos con los filtros aplicados.'),
        ).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
        expect(onClearFilters).toHaveBeenCalledTimes(1)
    })

    it('sin filtros activos no muestra el botón de limpiar filtros en el vacío', () => {
        render(
            <DocumentsTableCard
                {...makeProps({ rows: [], loadedCount: 2, filteredCount: 0, hasActiveFilters: false })}
            />,
        )

        expect(
            screen.getByText('No se encontraron documentos con los filtros aplicados.'),
        ).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
    })

    it('renderiza las filas con tipo, tamaño, fecha, icono y acciones', () => {
        render(
            <DocumentsTableCard
                {...makeProps({
                    rows: [docA, docB, docC],
                    loadedCount: 3,
                    filteredCount: 3,
                    serverTotal: 3,
                })}
            />,
        )

        expect(screen.getByText('a.pdf')).toBeInTheDocument()
        expect(screen.getByText('b.docx')).toBeInTheDocument()
        expect(screen.getByText('c.txt')).toBeInTheDocument()
        expect(screen.getByText('PDF')).toBeInTheDocument()
        expect(screen.getByText('DOCX')).toBeInTheDocument()
        expect(screen.getByText('TXT')).toBeInTheDocument()
        expect(screen.getByText('1 KB')).toBeInTheDocument()
        expect(screen.getByText('2 KB')).toBeInTheDocument()
        expect(screen.getByText('2.0 MB')).toBeInTheDocument()
        expect(screen.getByText(formatDateTime(docA.uploadedAt))).toBeInTheDocument()
        expect(screen.getByText(formatDateTime(docB.uploadedAt))).toBeInTheDocument()
        expect(screen.getByText(formatDateTime(docC.uploadedAt))).toBeInTheDocument()
        expect(screen.getByTestId('PictureAsPdfOutlinedIcon')).toBeInTheDocument()
        expect(screen.getByTestId('DescriptionOutlinedIcon')).toBeInTheDocument()
        expect(screen.getByTestId('ArticleOutlinedIcon')).toBeInTheDocument()
        expect(screen.getByRole('group', { name: 'Acciones de a.pdf' })).toBeInTheDocument()
        expect(screen.getByText('1–3 de 3')).toBeInTheDocument()
    })

    it('con 1 seleccionado muestra solo «Limpiar selección» y con 2+ los botones de lote', async () => {
        const user = userEvent.setup()
        const props = makeProps({ selected: [docA] })
        const { rerender } = render(<DocumentsTableCard {...props} />)

        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()

        rerender(<DocumentsTableCard {...props} selected={[docA, docB]} />)
        expect(screen.getByRole('button', { name: 'Descargar todo (2)' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Eliminar todo (2)' })).toBeInTheDocument()
        expect(screen.queryByText('2 seleccionados')).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        expect(props.onClearSelection).toHaveBeenCalledTimes(1)
    })

    it('marca y desmarca filas y todo lo filtrado con los checkboxes', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [docA, docB] })
        const { rerender } = render(<DocumentsTableCard {...props} />)

        const header = screen.getByRole('checkbox', {
            name: 'Seleccionar todos los documentos',
        })
        expect(header).not.toBeChecked()

        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar a.pdf' }))
        expect(props.onToggleSelect).toHaveBeenCalledWith(docA)

        await user.click(header)
        expect(props.onToggleAll).toHaveBeenCalledWith(true)

        rerender(<DocumentsTableCard {...props} selected={[docA]} />)
        expect(header).not.toBeChecked()
        expect(
            (screen.getByRole('checkbox', {
                name: 'Seleccionar todos los documentos',
            }) as HTMLInputElement).indeterminate,
        ).toBe(true)

        rerender(<DocumentsTableCard {...props} selected={[docA, docB]} />)
        const allSelected = screen.getByRole('checkbox', {
            name: 'Deseleccionar todos los documentos',
        })
        expect(allSelected).toBeChecked()
        fireEvent.click(allSelected)
        expect(props.onToggleAll).toHaveBeenLastCalledWith(false)
    })

    it('las acciones de fila actúan sobre el documento cuando no hay selección', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [docA, docB] })
        render(<DocumentsTableCard {...props} />)

        await user.click(screen.getByRole('button', { name: 'Ver vista previa de a.pdf' }))
        expect(props.onPreviewRequest).toHaveBeenCalledWith(docA)

        await user.click(screen.getByRole('button', { name: 'Descargar a.pdf' }))
        expect(props.onDownloadRequest).toHaveBeenCalledWith([docA])

        await user.click(screen.getByRole('button', { name: 'Eliminar a.pdf' }))
        expect(props.onDeleteRequest).toHaveBeenCalledWith([docA])
    })

    it('con varios seleccionados agrupa las acciones y bloquea la vista previa', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [docA, docB, docC], selected: [docA, docB] })
        render(<DocumentsTableCard {...props} />)

        expect(screen.getByRole('button', { name: 'Ver vista previa de a.pdf' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Ver vista previa de c.txt' })).toBeDisabled()

        await user.click(
            screen.getAllByRole('button', { name: 'Descargar los 2 documentos seleccionados' })[0],
        )
        expect(props.onDownloadRequest).toHaveBeenCalledWith([docA, docB])

        await user.click(
            screen.getAllByRole('button', { name: 'Eliminar los 2 documentos seleccionados' })[0],
        )
        expect(props.onDeleteRequest).toHaveBeenCalledWith([docA, docB])

        await user.click(screen.getByRole('button', { name: 'Descargar c.txt' }))
        expect(props.onDownloadRequest).toHaveBeenLastCalledWith([docC])
    })

    it('durante una descarga muestra el progreso en las filas activas y deshabilita las descargas', () => {
        const props = makeProps({ rows: [docA, docB], downloadingIds: ['a'] })
        render(<DocumentsTableCard {...props} />)

        const activeDownload = screen.getByRole('button', { name: 'Descargando a.pdf' })
        const otherDownload = screen.getByRole('button', { name: 'Descargar b.docx' })
        expect(activeDownload).toBeDisabled()
        expect(otherDownload).toBeDisabled()
        expect(
            within(screen.getByRole('group', { name: 'Acciones de a.pdf' })).getByRole('progressbar'),
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Ver vista previa de a.pdf' })).toBeEnabled()

        fireEvent.click(activeDownload)
        fireEvent.click(otherDownload)
        expect(props.onDownloadRequest).not.toHaveBeenCalled()
    })

    it('pagina con los botones y permite cambiar las filas por página', async () => {
        const user = userEvent.setup()
        const props = makeProps({
            rows: [docA, docB],
            loadedCount: 6,
            filteredCount: 6,
            serverTotal: 6,
        })
        render(<DocumentsTableCard {...props} />)

        expect(screen.getByText('1–5 de 6')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Go to previous page' })).toBeDisabled()
        await user.click(screen.getByRole('button', { name: 'Go to next page' }))
        expect(props.onPageChange).toHaveBeenCalledWith(1)

        const pageSizeSelect = screen.getByRole('combobox', { name: 'Filas por página' })
        fireEvent.mouseDown(pageSizeSelect)
        const option = await screen.findByRole('option', { name: '10' })
        fireEvent.click(option)
        expect(props.onPageSizeChange).toHaveBeenCalledWith(10)
    })

    it('sin resultados no muestra la paginación', () => {
        render(
            <DocumentsTableCard
                {...makeProps({ rows: [], loadedCount: 0, filteredCount: 0, serverTotal: 0 })}
            />,
        )

        expect(screen.queryByText('Filas por página')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Go to next page' })).not.toBeInTheDocument()
    })
})

describe('DocumentsTableCard: seleccionar, descargar y eliminar todo', () => {
    it('el checkbox de cabecera refleja todas las filas filtradas, no solo la página', () => {
        const props = makeProps({ rows: [docA, docB], targetRows: [docA, docB, docC], selected: [docA, docB] })
        const { rerender } = render(<DocumentsTableCard {...props} />)

        const header = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Seleccionar todos los documentos' })
        expect(header).not.toBeChecked()
        expect(header.indeterminate).toBe(true)

        rerender(<DocumentsTableCard {...props} selected={[docA, docB, docC]} />)
        expect(screen.getByRole('checkbox', { name: 'Deseleccionar todos los documentos' })).toBeChecked()
    })

    it('con 2+ seleccionados los botones de lote actúan sobre lo seleccionado, no sobre todo lo filtrado', async () => {
        const user = userEvent.setup()
        const props = makeProps({ rows: [docA, docB], targetRows: [docA, docB, docC], selected: [docA, docB] })
        render(<DocumentsTableCard {...props} />)

        await user.click(screen.getByRole('button', { name: 'Descargar todo (2)' }))
        expect(props.onDownloadRequest).toHaveBeenCalledWith([docA, docB])
        await user.click(screen.getByRole('button', { name: 'Eliminar todo (2)' }))
        expect(props.onDeleteRequest).toHaveBeenCalledWith([docA, docB])
    })

    it.each([
        ['sin filas', { rows: [] }],
        ['cargando', { isLoading: true }],
        ['con error', { errorMessage: 'Fallo de carga' }],
    ])('%s y sin selección no muestra controles de lote', (_, overrides) => {
        render(<DocumentsTableCard {...makeProps({ ...overrides, selected: [] })} />)

        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()
    })

    it('con una operación en curso deshabilita su botón de lote y explica el motivo', async () => {
        const user = userEvent.setup()
        render(
            <DocumentsTableCard
                {...makeProps({
                    selected: [docA, docB],
                    downloadingIds: ['a'],
                    isDeleting: true,
                })}
            />,
        )

        const download = screen.getByRole('button', { name: 'Descargar todo (2)' })
        const remove = screen.getByRole('button', { name: 'Eliminar todo (2)' })
        expect(download).toBeDisabled()
        expect(remove).toBeDisabled()
        await user.hover(download.parentElement as HTMLElement)
        expect(await screen.findByText('Hay una descarga en curso')).toBeInTheDocument()
        await user.hover(remove.parentElement as HTMLElement)
        expect(await screen.findByText('Hay una eliminación en curso')).toBeInTheDocument()
    })
})
