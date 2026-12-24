import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PreviewState } from '../utils/previewTypes'
import { LocalFilePreviewDialog, type LocalFilePreviewDialogProps } from './LocalFilePreviewDialog'

const previewHookMock = vi.hoisted(() => vi.fn())
vi.mock('../hooks/useLocalFilePreview', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../hooks/useLocalFilePreview')>()),
    useLocalFilePreview: previewHookMock,
}))

const makeFile = (name: string) => new File(['x'.repeat(2048)], name)
const text = (overrides: Partial<{ text: string; truncated: boolean; extracted: boolean }> = {}): PreviewState => ({
    status: 'ready',
    content: { kind: 'text', text: 'Como usuario', truncated: false, extracted: false, ...overrides },
})

const renderDialog = (state: PreviewState, overrides: Partial<LocalFilePreviewDialogProps> = {}) => {
    previewHookMock.mockReturnValue({ state, reset: vi.fn() })
    const props: LocalFilePreviewDialogProps = {
        open: true,
        file: makeFile('historia.txt'),
        onClose: vi.fn(),
        ...overrides,
    }
    return { ...render(<LocalFilePreviewDialog {...props} />), props }
}

describe('LocalFilePreviewDialog', () => {
    beforeEach(() => {
        previewHookMock.mockReset()
    })

    it.each([{ open: false }, { file: null }])('con %o no muestra el diálogo', (overrides) => {
        renderDialog({ status: 'loading' }, overrides)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('muestra nombre, tipo, tamaño y texto, sin ofrecer descarga', () => {
        const { props } = renderDialog(text())
        expect(previewHookMock).toHaveBeenCalledWith(props.file, true)
        expect(screen.getByRole('dialog', { name: /Vista previa/ })).toBeInTheDocument()
        expect(screen.getByText('historia.txt')).toBeInTheDocument()
        expect(screen.getByText('TXT · 2 KB')).toBeInTheDocument()
        expect(screen.getByLabelText('Contenido de historia.txt')).toHaveTextContent('Como usuario')
        expect(screen.queryByRole('button', { name: 'Descargar' })).not.toBeInTheDocument()
        expect(screen.getAllByRole('button')).toHaveLength(1)
    })

    it('muestra el PDF en el visor nativo', () => {
        renderDialog({ status: 'ready', content: { kind: 'pdf', url: 'blob:1' } }, { file: makeFile('acta.pdf') })
        expect(screen.getByTitle('Vista previa de acta.pdf')).toHaveAttribute('src', 'blob:1')
        expect(screen.getByText('PDF · 2 KB')).toBeInTheDocument()
    })

    it('avisa que el DOCX es solo texto y que está truncado, con el texto del flujo local', () => {
        renderDialog(text({ extracted: true, truncated: true }), { file: makeFile('acta.docx') })
        expect(screen.getByText('Vista previa de texto (sin formato, tablas ni imágenes).')).toBeInTheDocument()
        expect(
            screen.getByText(/^Vista previa truncada a los primeros 200.000 caracteres; el archivo completo está en tu equipo\.$/),
        ).toBeInTheDocument()
        expect(screen.queryByText(/descarga el archivo/)).not.toBeInTheDocument()
    })

    it('muestra la carga, el vacío y el error sin «Reintentar»', () => {
        const loading = renderDialog({ status: 'loading' })
        expect(screen.getByText('Cargando vista previa…')).toBeInTheDocument()
        loading.unmount()

        const empty = renderDialog(text({ text: '  \n' }))
        expect(screen.getByText('El archivo está vacío.')).toBeInTheDocument()
        empty.unmount()

        renderDialog({ status: 'error', message: 'No se pudo leer', retryable: true })
        expect(screen.getByRole('alert')).toHaveTextContent('No se pudo leer')
        expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    })

    it('se cierra con el botón, con Escape y con un clic fuera', async () => {
        const user = userEvent.setup()
        const { props } = renderDialog(text())
        await user.click(screen.getByRole('button', { name: 'Cerrar' }))
        expect(props.onClose).toHaveBeenCalledTimes(1)
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
        expect(props.onClose).toHaveBeenCalledTimes(2)
        await user.click(document.querySelector('.MuiDialog-container') as HTMLElement)
        expect(props.onClose).toHaveBeenCalledTimes(3)
    })
})
