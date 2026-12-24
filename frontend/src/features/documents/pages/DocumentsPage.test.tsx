import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import type { DeleteOutcome } from '../hooks/useDocuments'
import type { DocumentRecord } from '../types'

const mocks = vi.hoisted(() => ({
    useDocuments: vi.fn(),
    useDocumentDownload: vi.fn(),
    downloadDocument: vi.fn(),
}))

vi.mock('../hooks/useDocuments', () => ({ useDocuments: mocks.useDocuments }))
vi.mock('../hooks/useDocumentDownload', () => ({ useDocumentDownload: mocks.useDocumentDownload }))
vi.mock('../services/documentsService', () => ({
    documentsService: { downloadDocument: mocks.downloadDocument },
}))

import { DocumentsPage } from './DocumentsPage'

const doc = (id: string, overrides: Partial<DocumentRecord> = {}): DocumentRecord => ({
    id,
    filename: `${id}.pdf`,
    fileType: 'pdf',
    sizeBytes: 1024,
    checksum: `sum-${id}`,
    uploadedAt: '2026-01-15T10:00:00Z',
    ...overrides,
})

const docA = doc('a', { filename: 'Acta reunión.pdf', fileType: 'pdf', sizeBytes: 2048 })
const docB = doc('b', { filename: 'contrato.docx', fileType: 'docx', sizeBytes: 1048576 })
const docC = doc('c', { filename: 'notas.txt', fileType: 'txt', sizeBytes: 1024 })
const docD = doc('d', { filename: 'resumen.pdf', fileType: 'pdf', sizeBytes: 3072 })
const docE = doc('e', { filename: 'guia.docx', fileType: 'docx', sizeBytes: 512 })
const docF = doc('f', { filename: 'anexo.pdf', fileType: 'pdf', sizeBytes: 4096 })
const allDocs = [docA, docB, docC, docD, docE, docF]

interface SetupOptions {
    documents?: DocumentRecord[]
    total?: number
    isLoading?: boolean
    error?: string
    removeDocuments?: ReturnType<typeof vi.fn>
    download?: ReturnType<typeof vi.fn>
    isDownloading?: boolean
    activeIds?: string[]
    onCreateGeneration?: () => void
}

const setup = (options: SetupOptions = {}) => {
    const documents = options.documents ?? []
    const reload = vi.fn()
    const removeDocuments = options.removeDocuments ?? vi.fn()
    const download = options.download ?? vi.fn()
    mocks.useDocuments.mockReturnValue({
        documents,
        total: options.total ?? documents.length,
        isLoading: options.isLoading ?? false,
        error: options.error,
        reload,
        removeDocuments,
    })
    mocks.useDocumentDownload.mockReturnValue({
        download,
        isDownloading: options.isDownloading ?? false,
        activeIds: options.activeIds ?? [],
    })
    const view = render(<DocumentsPage onCreateGeneration={options.onCreateGeneration} />)
    return { ...view, reload, removeDocuments, download }
}

describe('DocumentsPage', () => {
    beforeEach(() => {
        mocks.useDocuments.mockReset()
        mocks.useDocumentDownload.mockReset()
        mocks.downloadDocument.mockReset()
        mocks.downloadDocument.mockImplementation(() => new Promise<Blob>(() => {}))
    })

    it('muestra el encabezado y los esqueletos mientras carga', () => {
        setup({ documents: [docA], isLoading: true })

        expect(screen.getByRole('heading', { name: 'Documentos' })).toBeInTheDocument()
        expect(
            screen.getByText(
                'Consulta, descarga o elimina los documentos que se subieron para generar casos de prueba.',
            ),
        ).toBeInTheDocument()
        expect(document.querySelectorAll('tbody tr[aria-busy="true"]')).toHaveLength(5)
        expect(screen.queryByText('Aún no hay documentos subidos.')).not.toBeInTheDocument()
    })

    it('muestra el error de carga y reintenta al pulsar Reintentar', async () => {
        const user = userEvent.setup()
        const { reload } = setup({
            error: 'No se pudieron cargar los documentos. Inténtalo nuevamente.',
        })

        expect(screen.getByRole('alert')).toHaveTextContent(
            'No se pudieron cargar los documentos. Inténtalo nuevamente.',
        )
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(reload).toHaveBeenCalledTimes(1)
    })

    it('sin documentos muestra el estado vacío y lleva a nueva generación', async () => {
        const user = userEvent.setup()
        const onCreateGeneration = vi.fn()
        setup({ onCreateGeneration })

        expect(screen.getByText('Aún no hay documentos subidos.')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Ir a Nueva generación' }))
        expect(onCreateGeneration).toHaveBeenCalledTimes(1)
    })

    it('sin callback de nueva generación no muestra ese botón en el estado vacío', () => {
        setup()

        expect(screen.getByText('Aún no hay documentos subidos.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Ir a Nueva generación' })).not.toBeInTheDocument()
    })

    it('filtra por búsqueda normalizada y por tipo, y limpia los filtros', async () => {
        const user = userEvent.setup()
        setup({ documents: allDocs })

        expect(screen.getByText('1–5 de 6')).toBeInTheDocument()
        const search = screen.getByLabelText('Buscar por nombre del documento')
        fireEvent.change(search, { target: { value: 'acta reunion' } })
        expect(screen.getByText('Acta reunión.pdf')).toBeInTheDocument()
        expect(screen.queryByText('contrato.docx')).not.toBeInTheDocument()
        expect(screen.getByText('1–1 de 1')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
        expect(screen.getByText('contrato.docx')).toBeInTheDocument()
        expect(screen.getByText('1–5 de 6')).toBeInTheDocument()

        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Tipo' }))
        fireEvent.click(await screen.findByRole('option', { name: 'DOCX' }))
        expect(screen.getByText('contrato.docx')).toBeInTheDocument()
        expect(screen.getByText('guia.docx')).toBeInTheDocument()
        expect(screen.queryByText('Acta reunión.pdf')).not.toBeInTheDocument()
        expect(screen.getByText('1–2 de 2')).toBeInTheDocument()

        const limpiar = screen.getByRole('button', { name: 'Limpiar filtros' })
        expect(limpiar).toBeEnabled()
        await user.click(limpiar)
        expect(screen.getByText('Acta reunión.pdf')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeDisabled()
    })

    it('sin coincidencias muestra el vacío de filtros y permite limpiarlos desde la tabla', async () => {
        const user = userEvent.setup()
        setup({ documents: allDocs })

        const search = screen.getByLabelText('Buscar por nombre del documento')
        fireEvent.change(search, { target: { value: 'inexistente' } })
        expect(
            screen.getByText('No se encontraron documentos con los filtros aplicados.'),
        ).toBeInTheDocument()

        const clearButtons = screen.getAllByRole('button', { name: 'Limpiar filtros' })
        expect(clearButtons).toHaveLength(2)
        await user.click(clearButtons[1])
        expect(screen.getByText('Acta reunión.pdf')).toBeInTheDocument()
        expect(search).toHaveValue('')
    })

    it('pagina en cliente y vuelve a la primera página al cambiar el filtro', async () => {
        const user = userEvent.setup()
        const pdfDocs = Array.from({ length: 6 }, (_, index) =>
            doc(`p${index + 1}`, { filename: `documento-${index + 1}.pdf` }),
        )
        setup({ documents: pdfDocs })

        await user.click(screen.getByRole('button', { name: 'Go to next page' }))
        expect(screen.getByText('documento-6.pdf')).toBeInTheDocument()
        expect(screen.queryByText('documento-1.pdf')).not.toBeInTheDocument()
        expect(screen.getByText('6–6 de 6')).toBeInTheDocument()

        fireEvent.change(screen.getByLabelText('Buscar por nombre del documento'), {
            target: { value: 'documento' },
        })
        expect(screen.getByText('1–5 de 6')).toBeInTheDocument()
        expect(screen.getByText('documento-1.pdf')).toBeInTheDocument()
        expect(screen.queryByText('documento-6.pdf')).not.toBeInTheDocument()
    })

    it('al cambiar las filas por página vuelve a la primera página y muestra todas', async () => {
        const user = userEvent.setup()
        setup({ documents: allDocs })

        await user.click(screen.getByRole('button', { name: 'Go to next page' }))
        expect(screen.getByText('anexo.pdf')).toBeInTheDocument()

        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Filas por página' }))
        fireEvent.click(await screen.findByRole('option', { name: '10' }))
        expect(screen.getByText('1–6 de 6')).toBeInTheDocument()
        expect(screen.getByText('Acta reunión.pdf')).toBeInTheDocument()
        expect(screen.getByText('anexo.pdf')).toBeInTheDocument()
    })

    it('selecciona y desmarca filas y la lista completa', async () => {
        const user = userEvent.setup()
        setup({ documents: [docA, docB, docC] })

        const header = () =>
            screen.getByRole('checkbox', { name: /^(S|Des)eleccionar todos los documentos$/ })

        await user.click(header())
        expect(screen.getByRole('button', { name: 'Descargar todo (3)' })).toBeInTheDocument()
        await user.click(header())
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()

        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar Acta reunión.pdf' }))
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()

        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar Acta reunión.pdf' }))
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar Acta reunión.pdf' }))
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
    })

    it('abre la vista previa del documento y muestra la cabecera y la carga', async () => {
        const user = userEvent.setup()
        setup({ documents: [docA] })

        await user.click(screen.getByRole('button', { name: 'Ver vista previa de Acta reunión.pdf' }))
        expect(await screen.findByText('Cargando vista previa…')).toBeInTheDocument()
        expect(screen.getByText('Vista previa')).toBeInTheDocument()
        expect(screen.getByText(/PDF · 2 KB ·/)).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    })

    it('descarga desde la vista previa y muestra el aviso de éxito', async () => {
        const user = userEvent.setup()
        const download = vi
            .fn()
            .mockResolvedValue({ kind: 'saved', fileName: 'Acta reunión.pdf', failed: [] })
        setup({ documents: [docA], download })

        await user.click(screen.getByRole('button', { name: 'Ver vista previa de Acta reunión.pdf' }))
        await user.click(screen.getByRole('button', { name: 'Descargar' }))
        expect(download).toHaveBeenCalledWith([docA])
        expect(await screen.findByText('Descarga iniciada: Acta reunión.pdf')).toBeInTheDocument()
    })

    it('recarga la lista si la vista previa informa que el documento ya no existe', async () => {
        const user = userEvent.setup()
        mocks.downloadDocument.mockReset()
        mocks.downloadDocument.mockRejectedValue(new ApiError(404, 'DOCUMENT_NOT_FOUND', 'no'))
        const { reload } = setup({ documents: [docA] })

        await user.click(screen.getByRole('button', { name: 'Ver vista previa de Acta reunión.pdf' }))
        expect(
            await screen.findByText('El documento «Acta reunión.pdf» ya no existe.'),
        ).toBeInTheDocument()
        expect(reload).toHaveBeenCalledTimes(1)
        await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    })

    it('deshabilita la descarga del pie de la vista previa mientras el documento se descarga', async () => {
        const user = userEvent.setup()
        setup({ documents: [docA], activeIds: [docA.id], isDownloading: true })

        expect(screen.getByRole('button', { name: 'Descargando Acta reunión.pdf' })).toBeDisabled()
        await user.click(screen.getByRole('button', { name: 'Ver vista previa de Acta reunión.pdf' }))
        expect(screen.getByRole('button', { name: 'Descargar' })).toBeDisabled()
    })

    it('descarga un documento directo, muestra el aviso y lo cierra', async () => {
        const user = userEvent.setup()
        const download = vi
            .fn()
            .mockResolvedValue({ kind: 'saved', fileName: 'Acta reunión.pdf', failed: [] })
        setup({ documents: [docA], download })

        await user.click(screen.getByRole('button', { name: 'Descargar Acta reunión.pdf' }))
        expect(download).toHaveBeenCalledWith([docA])
        expect(await screen.findByText('Descarga iniciada: Acta reunión.pdf')).toBeInTheDocument()

        const alert = screen.getByRole('alert')
        await user.click(within(alert).getByRole('button'))
        await waitFor(() =>
            expect(screen.queryByText('Descarga iniciada: Acta reunión.pdf')).not.toBeInTheDocument(),
        )
    })

    it('mantiene el aviso al hacer clic fuera y lo cierra con el botón del aviso', async () => {
        const user = userEvent.setup()
        const download = vi
            .fn()
            .mockResolvedValue({ kind: 'saved', fileName: 'Acta reunión.pdf', failed: [] })
        setup({ documents: [docA], download })

        await user.click(screen.getByRole('button', { name: 'Descargar Acta reunión.pdf' }))
        expect(await screen.findByText('Descarga iniciada: Acta reunión.pdf')).toBeInTheDocument()

        fireEvent.click(document.body)
        expect(screen.getByText('Descarga iniciada: Acta reunión.pdf')).toBeInTheDocument()

        await user.click(within(screen.getByRole('alert')).getByRole('button'))
        await waitFor(() =>
            expect(screen.queryByText('Descarga iniciada: Acta reunión.pdf')).not.toBeInTheDocument(),
        )
    })

    it.each(['busy', 'aborted'] as const)(
        'no muestra aviso cuando la descarga queda en estado %s',
        async (kind) => {
            const user = userEvent.setup()
            const download = vi.fn().mockResolvedValue({ kind })
            setup({ documents: [docA], download })

            await user.click(screen.getByRole('button', { name: 'Descargar Acta reunión.pdf' }))
            await waitFor(() => expect(download).toHaveBeenCalledTimes(1))
            expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        },
    )

    it('avisa cuando no se pudo armar el ZIP', async () => {
        const user = userEvent.setup()
        const download = vi.fn().mockResolvedValue({ kind: 'zip-error' })
        setup({ documents: [docA], download })

        await user.click(screen.getByRole('button', { name: 'Descargar Acta reunión.pdf' }))
        expect(
            await screen.findByText('No se pudo armar el ZIP. Inténtalo nuevamente.'),
        ).toBeInTheDocument()
    })

    it('informa el fallo de una descarga y recarga la lista si el documento ya no existe', async () => {
        const user = userEvent.setup()
        const download = vi.fn().mockResolvedValue({
            kind: 'failed',
            failed: [{ document: docA, error: new ApiError(404, 'DOCUMENT_NOT_FOUND', 'no') }],
        })
        const { reload } = setup({ documents: [docA], download })

        await user.click(screen.getByRole('button', { name: 'Descargar Acta reunión.pdf' }))
        expect(
            await screen.findByText('El documento «Acta reunión.pdf» ya no existe.'),
        ).toBeInTheDocument()
        expect(reload).toHaveBeenCalledTimes(1)
    })

    it('avisa de un fallo parcial de una descarga individual', async () => {
        const user = userEvent.setup()
        const download = vi.fn().mockResolvedValue({
            kind: 'saved',
            fileName: 'Acta reunión.pdf',
            failed: [
                { document: docA, error: new ApiError(502, 'DOCUMENT_UNREADABLE', 'sin archivo') },
            ],
        })
        setup({ documents: [docA], download })

        await user.click(screen.getByRole('button', { name: 'Descargar Acta reunión.pdf' }))
        expect(
            await screen.findByText(
                'ZIP descargado sin un archivo. El archivo «Acta reunión.pdf» no está disponible en el almacenamiento.',
            ),
        ).toBeInTheDocument()
    })

    it('pide confirmación para descargar varios documentos y permite cancelar', async () => {
        const user = userEvent.setup()
        const download = vi.fn()
        setup({ documents: [docA, docB], download })

        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar Acta reunión.pdf' }))
        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar contrato.docx' }))
        await user.click(
            screen.getAllByRole('button', { name: 'Descargar los 2 documentos seleccionados' })[0],
        )
        expect(screen.getByText('Descargar documentos')).toBeInTheDocument()
        expect(screen.getByText('2 documentos')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(download).not.toHaveBeenCalled()
    })

    it('confirma la descarga de varios documentos y avisa el éxito', async () => {
        const user = userEvent.setup()
        const download = vi
            .fn()
            .mockResolvedValue({ kind: 'saved', fileName: 'documentos.zip', failed: [] })
        setup({ documents: [docA, docB], download })

        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar Acta reunión.pdf' }))
        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar contrato.docx' }))
        await user.click(
            screen.getAllByRole('button', { name: 'Descargar los 2 documentos seleccionados' })[0],
        )
        await user.click(screen.getByRole('button', { name: 'Descargar (2)' }))
        expect(download).toHaveBeenCalledWith([docA, docB])
        expect(await screen.findByText('Descarga iniciada: documentos.zip')).toBeInTheDocument()
    })

    it('avisa cuando no se pudo descargar ninguno de varios documentos', async () => {
        const user = userEvent.setup()
        const download = vi.fn().mockResolvedValue({
            kind: 'failed',
            failed: [
                { document: docA, error: new Error('red') },
                { document: docB, error: new Error('red') },
            ],
        })
        setup({ documents: [docA, docB], download })

        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar Acta reunión.pdf' }))
        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar contrato.docx' }))
        await user.click(
            screen.getAllByRole('button', { name: 'Descargar los 2 documentos seleccionados' })[0],
        )
        await user.click(screen.getByRole('button', { name: 'Descargar (2)' }))
        expect(
            await screen.findByText(
                'No se pudo descargar ningún archivo («Acta reunión.pdf», «contrato.docx»). Inténtalo nuevamente.',
            ),
        ).toBeInTheDocument()
    })

    it('avisa de un fallo parcial de la descarga en ZIP', async () => {
        const user = userEvent.setup()
        const download = vi.fn().mockResolvedValue({
            kind: 'saved',
            fileName: 'documentos.zip',
            failed: [
                { document: docB, error: new Error('red') },
                { document: docC, error: new Error('red') },
            ],
        })
        setup({ documents: [docA, docB, docC], download })

        await user.click(
            screen.getByRole('checkbox', { name: 'Seleccionar todos los documentos' }),
        )
        await user.click(
            screen.getAllByRole('button', { name: 'Descargar los 3 documentos seleccionados' })[0],
        )
        await user.click(screen.getByRole('button', { name: 'Descargar (3)' }))
        expect(download).toHaveBeenCalledWith([docA, docB, docC])
        expect(
            await screen.findByText(
                'ZIP descargado sin 2 archivos que no se pudieron obtener: «contrato.docx», «notas.txt».',
            ),
        ).toBeInTheDocument()
    })

    it('cancela la eliminación sin llamar al hook de borrado', async () => {
        const user = userEvent.setup()
        const { removeDocuments } = setup({ documents: [docA, docB] })

        await user.click(screen.getByRole('button', { name: 'Eliminar Acta reunión.pdf' }))
        expect(screen.getByText('Eliminar documento')).toBeInTheDocument()
        expect(screen.getByText('«Acta reunión.pdf»')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(removeDocuments).not.toHaveBeenCalled()
    })

    it('elimina un documento, limpia la selección y muestra el aviso', async () => {
        const user = userEvent.setup()
        const removeDocuments = vi
            .fn()
            .mockResolvedValue({ deletedIds: ['a'], failed: [] })
        setup({ documents: [docA, docB], removeDocuments })

        await user.click(screen.getByRole('checkbox', { name: 'Seleccionar Acta reunión.pdf' }))
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Eliminar Acta reunión.pdf' }))
        await user.click(screen.getByRole('button', { name: 'Eliminar' }))
        await waitFor(() => expect(removeDocuments).toHaveBeenCalledWith([docA]))
        expect(await screen.findByText('Documento eliminado')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
    })

    it('muestra el error de documento en uso dentro del diálogo de eliminar', async () => {
        const user = userEvent.setup()
        const removeDocuments = vi.fn().mockResolvedValue({
            deletedIds: [],
            failed: [
                {
                    document: docA,
                    error: new ApiError(409, 'DOCUMENT_IN_USE', 'Tiene generaciones asociadas'),
                },
            ],
        })
        setup({ documents: [docA], removeDocuments })

        await user.click(screen.getByRole('button', { name: 'Eliminar Acta reunión.pdf' }))
        await user.click(screen.getByRole('button', { name: 'Eliminar' }))
        expect(await screen.findByText('Tiene generaciones asociadas')).toBeInTheDocument()
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(
            screen.getByText(
                'Para eliminar un documento con generaciones, elimina primero sus generaciones en Resultados.',
            ),
        ).toBeInTheDocument()
        expect(removeDocuments).toHaveBeenCalledTimes(1)
    })

    it('muestra el error genérico cuando falla la eliminación de un documento', async () => {
        const user = userEvent.setup()
        const removeDocuments = vi.fn().mockResolvedValue({
            deletedIds: [],
            failed: [{ document: docA, error: new Error('red') }],
        })
        setup({ documents: [docA], removeDocuments })

        await user.click(screen.getByRole('button', { name: 'Eliminar Acta reunión.pdf' }))
        await user.click(screen.getByRole('button', { name: 'Eliminar' }))
        expect(
            await screen.findByText('No se pudo eliminar. Inténtalo nuevamente.'),
        ).toBeInTheDocument()
    })

    it('informa fallos parciales al eliminar varios y reintenta solo con los fallidos', async () => {
        const user = userEvent.setup()
        const removeDocuments = vi
            .fn()
            .mockResolvedValueOnce({
                deletedIds: ['a'],
                failed: [
                    { document: docB, error: new Error('red') },
                    { document: docC, error: new ApiError(409, 'DOCUMENT_IN_USE', 'En uso') },
                ],
            })
            .mockResolvedValueOnce({ deletedIds: ['b', 'c'], failed: [] })
        setup({ documents: [docA, docB, docC], removeDocuments })

        await user.click(
            screen.getByRole('checkbox', { name: 'Seleccionar todos los documentos' }),
        )
        expect(screen.getByRole('button', { name: 'Descargar todo (3)' })).toBeInTheDocument()
        await user.click(
            screen.getAllByRole('button', { name: 'Eliminar los 3 documentos seleccionados' })[0],
        )
        expect(screen.getByText('Eliminar documentos')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Eliminar (3)' }))
        await waitFor(() => expect(removeDocuments).toHaveBeenCalledWith([docA, docB, docC]))

        expect(await screen.findByText('2 de 3 no se pudieron eliminar.')).toBeInTheDocument()
        expect(
            screen.getByText('contrato.docx: No se pudo eliminar. Inténtalo nuevamente.'),
        ).toBeInTheDocument()
        expect(screen.getByText('notas.txt: En uso')).toBeInTheDocument()
        expect(
            screen.getByText(
                'Para eliminar un documento con generaciones, elimina primero sus generaciones en Resultados.',
            ),
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Descargar todo (2)', hidden: true })).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Eliminar (2)' }))
        await waitFor(() => expect(removeDocuments).toHaveBeenLastCalledWith([docB, docC]))
        expect(await screen.findByText('2 documentos eliminados')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
    })

    it('muestra el estado eliminando mientras el borrado está en curso', async () => {
        const user = userEvent.setup()
        let resolveDelete!: (outcome: DeleteOutcome) => void
        const pending = new Promise<DeleteOutcome>((resolve) => {
            resolveDelete = resolve
        })
        const removeDocuments = vi.fn().mockReturnValue(pending)
        setup({ documents: [docA], removeDocuments })

        await user.click(screen.getByRole('button', { name: 'Eliminar Acta reunión.pdf' }))
        await user.click(screen.getByRole('button', { name: 'Eliminar' }))
        await waitFor(() => expect(removeDocuments).toHaveBeenCalledWith([docA]))
        expect(screen.getByRole('button', { name: 'Eliminando…' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()

        await act(async () => {
            resolveDelete({ deletedIds: ['a'], failed: [] })
        })
        expect(await screen.findByText('Documento eliminado')).toBeInTheDocument()
    })
})

describe('DocumentsPage: seleccionar, descargar y eliminar todo', () => {
    const twelve = Array.from({ length: 12 }, (_, index) =>
        doc(`n${index + 1}`, { filename: `nota-${index + 1}.${index < 7 ? 'pdf' : 'txt'}`, fileType: index < 7 ? 'pdf' : 'txt' }),
    )
    const header = () =>
        screen.getByRole<HTMLInputElement>('checkbox', { name: /^(S|Des)eleccionar todos los documentos$/ })
    const filterBy = (value: string) =>
        fireEvent.change(screen.getByLabelText('Buscar por nombre del documento'), { target: { value } })

    beforeEach(() => {
        mocks.useDocuments.mockReset()
        mocks.useDocumentDownload.mockReset()
    })

    it('la cabecera selecciona los documentos de todas las páginas y los vuelve a quitar', () => {
        setup({ documents: twelve })

        fireEvent.click(header())
        expect(screen.getByRole('button', { name: 'Descargar todo (12)' })).toBeInTheDocument()
        expect(header()).toBeChecked()

        fireEvent.click(screen.getByRole('checkbox', { name: 'Seleccionar nota-1.pdf' }))
        expect(header()).not.toBeChecked()
        expect(header().indeterminate).toBe(true)
        expect(screen.getByRole('button', { name: 'Descargar todo (11)' })).toBeInTheDocument()

        fireEvent.click(header())
        expect(screen.getByRole('button', { name: 'Descargar todo (12)' })).toBeInTheDocument()
        fireEvent.click(header())
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
    })

    it('con filtro, marcar y desmarcar todo no toca lo seleccionado fuera del filtro', () => {
        setup({ documents: twelve })

        fireEvent.click(screen.getByRole('checkbox', { name: 'Seleccionar nota-1.pdf' }))
        filterBy('.txt')
        expect(header().indeterminate).toBe(false)
        fireEvent.click(header())
        expect(screen.getByRole('button', { name: 'Descargar todo (6)' })).toBeInTheDocument()
        fireEvent.click(header())
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()

        filterBy('')
        expect(screen.getByRole('checkbox', { name: 'Seleccionar nota-1.pdf' })).toBeChecked()
        fireEvent.click(screen.getByRole('button', { name: 'Limpiar selección' }))
        expect(screen.queryByRole('button', { name: 'Limpiar selección' })).not.toBeInTheDocument()
    })

    it('«Descargar todo» confirma con lo seleccionado', async () => {
        const user = userEvent.setup()
        const download = vi.fn().mockResolvedValue({ kind: 'saved', fileName: 'documentos.zip', failed: [] })
        setup({ documents: twelve, download })

        filterBy('.pdf')
        fireEvent.click(header())
        await user.click(screen.getByRole('button', { name: 'Descargar todo (7)' }))
        expect(screen.getByText('Descargar documentos')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Descargar (7)' }))
        expect(download).toHaveBeenCalledWith(twelve.slice(0, 7))
        expect(await screen.findByText('Descarga iniciada: documentos.zip')).toBeInTheDocument()
    })

    it('con una sola fila seleccionada no aparecen los botones de lote', () => {
        setup({ documents: twelve })

        filterBy('nota-12')
        fireEvent.click(header())
        expect(screen.getByRole('button', { name: 'Limpiar selección' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Descargar todo/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Eliminar todo/ })).not.toBeInTheDocument()
    })

    it('«Eliminar todo» confirma, elimina lo seleccionado y avisa el resultado', async () => {
        const user = userEvent.setup()
        const targets = twelve.slice(7)
        const removeDocuments = vi.fn().mockResolvedValue({ deletedIds: targets.map(({ id }) => id), failed: [] })
        setup({ documents: twelve, removeDocuments })

        filterBy('.txt')
        fireEvent.click(header())
        await user.click(screen.getByRole('button', { name: 'Eliminar todo (5)' }))
        expect(removeDocuments).not.toHaveBeenCalled()
        await user.click(screen.getByRole('button', { name: 'Eliminar (5)' }))
        await waitFor(() => expect(removeDocuments).toHaveBeenCalledWith(targets))
        expect(await screen.findByText('5 documentos eliminados')).toBeInTheDocument()
    })

    it('«Eliminar todo» con un 409 conserva el fallido en el diálogo', async () => {
        const user = userEvent.setup()
        const removeDocuments = vi.fn().mockResolvedValue({
            deletedIds: ['a'],
            failed: [{ document: docB, error: new ApiError(409, 'DOCUMENT_IN_USE', 'En uso') }],
        })
        setup({ documents: [docA, docB], removeDocuments })

        fireEvent.click(screen.getByRole('checkbox', { name: 'Seleccionar todos los documentos' }))
        await user.click(screen.getByRole('button', { name: 'Eliminar todo (2)' }))
        await user.click(screen.getByRole('button', { name: 'Eliminar (2)' }))
        const dialog = await screen.findByRole('dialog')
        expect(await within(dialog).findByText(/En uso/)).toBeInTheDocument()
        expect(within(dialog).getByText('«contrato.docx»')).toBeInTheDocument()
    })
})
