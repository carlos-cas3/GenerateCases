import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PREVIEW_TEXT_LIMIT } from '../constants'
import type { PreviewState } from '../hooks/useDocumentPreview'
import type { DocumentRecord } from '../types'
import { DocumentPreviewDialog, type DocumentPreviewDialogProps } from './DocumentPreviewDialog'

const previewHookMock = vi.hoisted(() => vi.fn())
vi.mock('../hooks/useDocumentPreview', () => ({
    useDocumentPreview: previewHookMock,
}))

const doc: DocumentRecord = {
    id: 'd1',
    filename: 'informe.pdf',
    fileType: 'pdf',
    sizeBytes: 2048,
    checksum: 'sum-1',
    uploadedAt: '2026-01-15T10:00:00Z',
}

const renderDialog = (
    state: PreviewState,
    overrides: Partial<DocumentPreviewDialogProps> = {},
) => {
    const retry = vi.fn()
    const reset = vi.fn()
    previewHookMock.mockReturnValue({ state, retry, reset })
    const props: DocumentPreviewDialogProps = {
        open: true,
        document: doc,
        onClose: vi.fn(),
        onDownload: vi.fn(),
        onDocumentGone: vi.fn(),
        ...overrides,
    }
    return { ...render(<DocumentPreviewDialog {...props} />), props, retry, reset }
}

describe('DocumentPreviewDialog', () => {
    beforeEach(() => {
        previewHookMock.mockReset()
    })

    it('cerrado o sin documento no muestra el diálogo y pasa los argumentos al hook', () => {
        const closed = renderDialog({ status: 'loading' }, { open: false })
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(previewHookMock).toHaveBeenCalledWith(doc, false, closed.props.onDocumentGone)
        closed.unmount()

        renderDialog({ status: 'loading' }, { document: null })
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('muestra la cabecera con tipo, tamaño, fecha y el estado de carga', () => {
        const { props } = renderDialog({ status: 'loading' })

        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(screen.getByText('Vista previa')).toBeInTheDocument()
        expect(screen.getByText('informe.pdf')).toBeInTheDocument()
        expect(screen.getByText(/PDF · 2 KB ·/)).toBeInTheDocument()
        expect(screen.getByText('Cargando vista previa…')).toBeInTheDocument()
        expect(previewHookMock).toHaveBeenCalledWith(doc, true, props.onDocumentGone)
    })

    it('en error reintentable muestra el mensaje y llama a retry', async () => {
        const user = userEvent.setup()
        const { retry } = renderDialog({
            status: 'error',
            message: 'No se pudo cargar la vista previa de «informe.pdf». Inténtalo nuevamente.',
            retryable: true,
        })

        expect(screen.getByRole('alert')).toHaveTextContent(
            'No se pudo cargar la vista previa de «informe.pdf». Inténtalo nuevamente.',
        )
        await user.click(screen.getByRole('button', { name: 'Reintentar' }))
        expect(retry).toHaveBeenCalledTimes(1)
    })

    it('en error no reintentable no ofrece el botón Reintentar', () => {
        renderDialog({
            status: 'error',
            message: 'No se pudo leer la vista previa de este DOCX. Descárgalo para verlo.',
            retryable: false,
        })

        expect(screen.getByRole('alert')).toHaveTextContent(
            'No se pudo leer la vista previa de este DOCX. Descárgalo para verlo.',
        )
        expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    })

    it('con PDF muestra el iframe con la URL de la vista previa', () => {
        renderDialog({ status: 'ready', content: { kind: 'pdf', url: 'blob:pdf-1' } })

        const iframe = screen.getByTitle('Vista previa de informe.pdf')
        expect(iframe).toBeInTheDocument()
        expect(iframe).toHaveAttribute('src', 'blob:pdf-1')
    })

    it('con texto plano muestra el contenido en un bloque de texto', () => {
        renderDialog({
            status: 'ready',
            content: { kind: 'text', text: 'contenido de prueba', truncated: false, extracted: false },
        })

        const content = screen.getByLabelText('Contenido de informe.pdf')
        expect(content).toHaveTextContent('contenido de prueba')
        expect(screen.queryByText(/Vista previa de texto/)).not.toBeInTheDocument()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('con DOCX extraído y truncado avisa del formato y del recorte', () => {
        const limit = PREVIEW_TEXT_LIMIT.toLocaleString('es')
        renderDialog({
            status: 'ready',
            content: { kind: 'text', text: 'párrafo extraído', truncated: true, extracted: true },
        })

        expect(
            screen.getByText('Vista previa de texto (sin formato, tablas ni imágenes).'),
        ).toBeInTheDocument()
        expect(
            screen.getByText(
                `Vista previa truncada a los primeros ${limit} caracteres; descarga el archivo para verlo completo.`,
            ),
        ).toBeInTheDocument()
        expect(screen.getByLabelText('Contenido de informe.pdf')).toHaveTextContent('párrafo extraído')
    })

    it('indica cuando un DOCX no tiene texto en sus párrafos', () => {
        renderDialog({
            status: 'ready',
            content: { kind: 'text', text: '   ', truncated: false, extracted: true },
        })

        expect(screen.getByText('El documento no tiene texto en sus párrafos.')).toBeInTheDocument()
        expect(screen.queryByLabelText(/Contenido de/)).not.toBeInTheDocument()
    })

    it('indica cuando un archivo de texto está vacío', () => {
        renderDialog({
            status: 'ready',
            content: { kind: 'text', text: '', truncated: false, extracted: false },
        })

        expect(screen.getByText('El archivo está vacío.')).toBeInTheDocument()
        expect(screen.queryByLabelText(/Contenido de/)).not.toBeInTheDocument()
    })

    it('los botones Cerrar y Descargar llaman a sus callbacks', async () => {
        const user = userEvent.setup()
        const { props } = renderDialog({ status: 'loading' })

        await user.click(screen.getByRole('button', { name: 'Cerrar' }))
        expect(props.onClose).toHaveBeenCalledTimes(1)

        await user.click(screen.getByRole('button', { name: 'Descargar' }))
        expect(props.onDownload).toHaveBeenCalledWith(doc)
        expect(props.onClose).toHaveBeenCalledTimes(2)
    })

    it('deshabilita Descargar mientras el documento se está descargando', () => {
        const { props } = renderDialog({ status: 'loading' }, { isDownloading: true })

        const descargar = screen.getByRole('button', { name: 'Descargar' })
        expect(descargar).toBeDisabled()
        fireEvent.click(descargar)
        expect(props.onDownload).not.toHaveBeenCalled()
    })
})
