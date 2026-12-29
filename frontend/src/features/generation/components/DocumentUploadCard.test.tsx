import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DocumentUploadCard } from './DocumentUploadCard'
import type { DocumentUploadCardProps } from './DocumentUploadCard'

const makeFile = (name: string, content = 'contenido') =>
    new File([content], name, { type: 'application/pdf' })

const baseProps = {
    file: null as File | null,
    onFileChange: vi.fn(),
    semanticGrouping: true,
    onSemanticGroupingChange: vi.fn(),
    onSubmit: vi.fn(),
}

describe('DocumentUploadCard: estado inicial y selección', () => {
    it('renderiza la zona de carga, la pista de tamaño y el envío deshabilitado', async () => {
        const user = userEvent.setup()
        const onSemanticGroupingChange = vi.fn()
        const { container } = render(
            <DocumentUploadCard {...baseProps} onSemanticGroupingChange={onSemanticGroupingChange} />,
        )

        expect(screen.getByText('Nueva generación')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Seleccionar o arrastrar un documento' })).toBeInTheDocument()
        expect(screen.getByText('PDF, DOCX o TXT · máximo 20 MB')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeDisabled()
        expect(screen.getByLabelText('Seleccionar documento')).not.toBeDisabled()
        expect(container.querySelector('[aria-busy="false"]')).toBeInTheDocument()

        const switchControl = screen.getByRole('switch', { name: 'Agrupación semántica' })
        expect(switchControl).toBeChecked()
        await user.click(switchControl)
        expect(onSemanticGroupingChange).toHaveBeenCalledWith(false)
    })

    it('sube un archivo válido desde el input file y notifica el archivo', async () => {
        const user = userEvent.setup()
        const onFileChange = vi.fn()
        render(<DocumentUploadCard {...baseProps} onFileChange={onFileChange} />)

        const file = makeFile('historia.pdf')
        await user.upload(screen.getByLabelText('Seleccionar documento'), file)
        expect(onFileChange).toHaveBeenCalledWith(file)
    })

    it('muestra el archivo seleccionado con extensión y tamaño y permite reemplazarlo', async () => {
        const user = userEvent.setup()
        const onFileChange = vi.fn()
        const file = makeFile('req.docx', 'x'.repeat(2048))
        render(<DocumentUploadCard {...baseProps} file={file} onFileChange={onFileChange} />)

        expect(screen.getByText('req.docx')).toBeInTheDocument()
        expect(screen.getByText('DOCX · 2 KB')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Seleccionar o arrastrar un documento' })).not.toBeInTheDocument()

        const input = screen.getByLabelText('Seleccionar documento') as HTMLInputElement
        const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {})
        await user.click(screen.getByRole('button', { name: 'Reemplazar archivo' }))
        expect(clickSpy).toHaveBeenCalledTimes(1)
        clickSpy.mockRestore()
    })

    it('elimina el archivo seleccionado y limpia el error de validación', async () => {
        const user = userEvent.setup({ applyAccept: false })
        const onFileChange = vi.fn()
        const { rerender } = render(
            <DocumentUploadCard {...baseProps} onFileChange={onFileChange} />,
        )

        await user.upload(
            screen.getByLabelText('Seleccionar documento'),
            makeFile('script.exe'),
        )
        expect(
            screen.getByText('Formato no permitido. Usa un archivo PDF, DOCX o TXT.'),
        ).toBeInTheDocument()
        expect(onFileChange).not.toHaveBeenCalled()

        rerender(
            <DocumentUploadCard {...baseProps} file={makeFile('valido.pdf')} onFileChange={onFileChange} />,
        )
        expect(
            screen.getByText('Formato no permitido. Usa un archivo PDF, DOCX o TXT.'),
        ).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Eliminar archivo' }))
        expect(onFileChange).toHaveBeenCalledWith(null)
        expect(
            screen.queryByText('Formato no permitido. Usa un archivo PDF, DOCX o TXT.'),
        ).not.toBeInTheDocument()
    })
})

describe('DocumentUploadCard: validaciones', () => {
    it('rechaza archivos vacíos', async () => {
        const user = userEvent.setup()
        const onFileChange = vi.fn()
        render(<DocumentUploadCard {...baseProps} onFileChange={onFileChange} />)

        await user.upload(
            screen.getByLabelText('Seleccionar documento'),
            new File([], 'vacio.pdf', { type: 'application/pdf' }),
        )
        expect(screen.getByText('El archivo está vacío.')).toBeInTheDocument()
        expect(onFileChange).not.toHaveBeenCalled()
    })

    it('rechaza archivos que superan el límite configurado', async () => {
        const user = userEvent.setup()
        const onFileChange = vi.fn()
        render(
            <DocumentUploadCard
                {...baseProps}
                onFileChange={onFileChange}
                maxSizeMB={1}
            />,
        )

        expect(screen.getByText('PDF, DOCX o TXT · máximo 1 MB')).toBeInTheDocument()
        const tooBig = new File([new Uint8Array(1024 * 1024 + 1)], 'grande.pdf', {
            type: 'application/pdf',
        })
        await user.upload(screen.getByLabelText('Seleccionar documento'), tooBig)
        expect(screen.getByText('El archivo supera el límite de 1 MB.')).toBeInTheDocument()
        expect(onFileChange).not.toHaveBeenCalled()
    })

    it('muestra el error externo y el aviso informativo', () => {
        render(
            <DocumentUploadCard
                {...baseProps}
                errorMessage="Error del servidor. Inténtalo de nuevo."
                notice="Hay una generación en curso."
            />,
        )
        expect(screen.getByText('Error del servidor. Inténtalo de nuevo.')).toBeInTheDocument()
        expect(screen.getByText('Hay una generación en curso.')).toBeInTheDocument()
    })
})

describe('DocumentUploadCard: arrastrar, teclado y bloqueos', () => {
    it('acepta archivos soltados y notifica arrastre', () => {
        const onFileChange = vi.fn()
        render(<DocumentUploadCard {...baseProps} onFileChange={onFileChange} />)
        const zone = screen.getByRole('button', { name: 'Seleccionar o arrastrar un documento' })
        const file = makeFile('drop.txt')

        fireEvent.dragOver(zone, { dataTransfer: { files: [file] } })
        fireEvent.dragLeave(zone)
        fireEvent.drop(zone, { dataTransfer: { files: [file] } })
        expect(onFileChange).toHaveBeenCalledWith(file)

        onFileChange.mockClear()
        fireEvent.drop(zone, { dataTransfer: { files: [] } })
        expect(onFileChange).not.toHaveBeenCalled()
    })

    it('abre el selector con Enter, Espacio y clic', async () => {
        const user = userEvent.setup()
        render(<DocumentUploadCard {...baseProps} />)
        const zone = screen.getByRole('button', { name: 'Seleccionar o arrastrar un documento' })
        const input = screen.getByLabelText('Seleccionar documento') as HTMLInputElement
        const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {})

        zone.focus()
        await user.keyboard('{Enter}')
        await user.keyboard(' ')
        await user.keyboard('a')
        await user.click(zone)
        expect(clickSpy).toHaveBeenCalledTimes(3)
        clickSpy.mockRestore()
    })

    it('bloquea la zona, el input, el switch y el envío cuando está deshabilitado', async () => {
        const user = userEvent.setup()
        const onSemanticGroupingChange = vi.fn()
        const file = makeFile('historia.pdf')
        const { rerender } = render(
            <DocumentUploadCard
                {...baseProps}
                file={file}
                disabled
                onSemanticGroupingChange={onSemanticGroupingChange}
            />,
        )

        expect(screen.getByLabelText('Seleccionar documento')).toBeDisabled()
        expect(screen.getByRole('switch', { name: 'Agrupación semántica' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Reemplazar archivo' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Eliminar archivo' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeDisabled()
        await user.click(screen.getByLabelText('Seleccionar documento'))
        expect(onSemanticGroupingChange).not.toHaveBeenCalled()

        rerender(
            <DocumentUploadCard
                {...baseProps}
                disabled
                onSemanticGroupingChange={onSemanticGroupingChange}
            />,
        )
        const zone = screen.getByRole('button', { name: 'Seleccionar o arrastrar un documento' })
        expect(zone).toHaveAttribute('aria-disabled', 'true')
        expect(zone).toHaveAttribute('tabindex', '-1')
        const input = screen.getByLabelText('Seleccionar documento') as HTMLInputElement
        const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {})
        fireEvent.dragOver(zone, { dataTransfer: { files: [makeFile('otro.pdf')] } })
        fireEvent.keyDown(zone, { key: 'Enter' })
        fireEvent.click(zone)
        fireEvent.drop(zone, { dataTransfer: { files: [makeFile('otro.pdf')] } })
        expect(clickSpy).not.toHaveBeenCalled()

        rerender(
            <DocumentUploadCard
                {...baseProps}
                file={file}
                submitDisabled
                onSemanticGroupingChange={onSemanticGroupingChange}
            />,
        )
        expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeDisabled()
        clickSpy.mockRestore()
    })

    it('habilita el envío con archivo válido y llama a onSubmit', async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn()
        render(<DocumentUploadCard {...baseProps} file={makeFile('historia.pdf')} onSubmit={onSubmit} />)

        const submit = screen.getByRole('button', { name: 'Generar casos de prueba' })
        expect(submit).toBeEnabled()
        await user.click(submit)
        expect(onSubmit).toHaveBeenCalledTimes(1)
    })
})

describe('DocumentUploadCard: fases de arranque y cancelación', () => {
    it('muestra las etiquetas y el botón Cancelar según la fase', async () => {
        const user = userEvent.setup()
        const onCancel = vi.fn()
        const file = makeFile('historia.pdf')
        const { rerender } = render(
            <DocumentUploadCard {...baseProps} file={file} phase="uploading" onCancel={onCancel} />,
        )

        expect(screen.getByText('Subiendo documento…')).toBeInTheDocument()
        expect(screen.getByText('Subiendo documento…').closest('button')).toBeDisabled()
        await user.click(screen.getByRole('button', { name: 'Cancelar la generación en curso' }))
        expect(onCancel).toHaveBeenCalledTimes(1)

        rerender(
            <DocumentUploadCard {...baseProps} file={file} phase="creating" onCancel={onCancel} />,
        )
        expect(screen.getByText('Creando ejecución…')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Cancelar la generación en curso' })).toBeEnabled()

        rerender(
            <DocumentUploadCard {...baseProps} file={file} phase="cancelling" onCancel={onCancel} />,
        )
        const cancelButton = screen.getByRole('button', { name: 'Cancelar la generación en curso' })
        expect(cancelButton).toBeDisabled()
        expect(cancelButton).toHaveTextContent('Cancelando…')
        expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeDisabled()

        rerender(<DocumentUploadCard {...baseProps} file={file} phase="idle" onCancel={onCancel} />)
        expect(screen.queryByRole('button', { name: 'Cancelar la generación en curso' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toBeEnabled()
    })

    it.each([
        ['checking', 'Comprobando documento…', true],
        ['awaiting_reuse', 'Esperando decisión…', false],
    ] as const)('en la fase %s muestra «%s» y bloquea el formulario', (phase, label, spinner) => {
        render(<DocumentUploadCard {...baseProps} file={makeFile('historia.pdf')} phase={phase} onCancel={vi.fn()} />)
        const submit = screen.getByRole('button', { name: label })
        expect(submit).toBeDisabled()
        expect(submit.querySelectorAll('.MuiCircularProgress-root')).toHaveLength(spinner ? 1 : 0)
        expect(screen.getByRole('switch', { name: 'Agrupación semántica' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Cancelar la generación en curso' })).toBeEnabled()
    })

    it('sin fase muestra Iniciando generación… y oculta Cancelar si no hay callback', () => {
        const file = makeFile('historia.pdf')
        const { rerender } = render(
            <DocumentUploadCard {...baseProps} file={file} isSubmitting onCancel={vi.fn()} />,
        )
        expect(screen.getByText('Iniciando generación…')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Cancelar la generación en curso' })).toBeInTheDocument()

        rerender(<DocumentUploadCard {...baseProps} file={file} isSubmitting />)
        expect(screen.getByText('Iniciando generación…')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Cancelar la generación en curso' })).not.toBeInTheDocument()
    })

    it('devuelve el foco al botón principal o al contenedor al terminar la cancelación', async () => {
        const user = userEvent.setup()
        const file = makeFile('historia.pdf')
        const { rerender, container } = render(
            <DocumentUploadCard
                {...baseProps}
                file={file}
                phase="uploading"
                onCancel={vi.fn()}
            />,
        )
        await user.click(screen.getByRole('button', { name: 'Cancelar la generación en curso' }))
        rerender(
            <DocumentUploadCard {...baseProps} file={file} phase="idle" onCancel={vi.fn()} />,
        )
        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Generar casos de prueba' })).toHaveFocus(),
        )

        rerender(
            <DocumentUploadCard
                {...baseProps}
                file={file}
                phase="uploading"
                onCancel={vi.fn()}
            />,
        )
        await user.click(screen.getByRole('button', { name: 'Cancelar la generación en curso' }))
        rerender(
            <DocumentUploadCard
                {...baseProps}
                file={file}
                phase="idle"
                submitDisabled
                onCancel={vi.fn()}
            />,
        )
        await waitFor(() =>
            expect(container.querySelector('[tabindex="-1"]')).toHaveFocus(),
        )
    })
})

describe('DocumentUploadCard: atajos de teclado', () => {
    const file = makeFile('historia.pdf')
    const press = (letter: string) =>
        fireEvent.keyDown(document.body, { key: letter, code: `Key${letter.toUpperCase()}`, altKey: true })

    const setup = (props: Partial<DocumentUploadCardProps> = {}) => {
        const handlers = { onSubmit: vi.fn(), onSemanticGroupingChange: vi.fn() }
        render(<DocumentUploadCard {...baseProps} {...handlers} {...props} />)
        const picker = vi
            .spyOn(screen.getByLabelText('Seleccionar documento') as HTMLInputElement, 'click')
            .mockImplementation(() => {})
        return { ...handlers, picker }
    }

    it('Alt+U abre el selector, con y sin archivo elegido', () => {
        const { picker } = setup()
        press('u')
        expect(picker).toHaveBeenCalledTimes(1)
        cleanup()
        const chosen = setup({ file })
        press('u')
        expect(chosen.picker).toHaveBeenCalledTimes(1)
    })

    it.each([true, false])('Alt+A invierte la agrupación semántica (%s)', (semanticGrouping) => {
        const { onSemanticGroupingChange } = setup({ semanticGrouping })
        press('a')
        expect(onSemanticGroupingChange).toHaveBeenCalledExactlyOnceWith(!semanticGrouping)
    })

    it('Alt+G envía con un archivo válido', () => {
        const { onSubmit } = setup({ file })
        press('g')
        expect(onSubmit).toHaveBeenCalledTimes(1)
    })

    it.each([
        ['sin archivo', {}],
        ['con submitDisabled', { file, submitDisabled: true }],
    ])('Alt+G no hace nada %s', (_name, props) => {
        const { onSubmit } = setup(props)
        press('g')
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it('Alt+G no hace nada con un error de validación', async () => {
        const user = userEvent.setup({ applyAccept: false })
        const { onSubmit } = setup({ file })
        await user.upload(screen.getByLabelText('Seleccionar documento'), makeFile('script.exe'))
        press('g')
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it.each([{ disabled: true }, { isSubmitting: true }])('con %o ningún atajo actúa', (props) => {
        const { picker, onSubmit, onSemanticGroupingChange } = setup({ file, ...props })
        for (const letter of ['u', 'a', 'g']) press(letter)
        for (const action of [picker, onSubmit, onSemanticGroupingChange]) expect(action).not.toHaveBeenCalled()
    })

    it('con la vista previa abierta ningún atajo actúa', async () => {
        const user = userEvent.setup()
        const text = new File(['Como usuario'], 'historia.txt', { type: 'text/plain' })
        const { picker, onSubmit, onSemanticGroupingChange } = setup({ file: text })
        await user.click(screen.getByRole('button', { name: 'Ver vista previa de historia.txt' }))
        expect(await screen.findByText('Como usuario')).toBeInTheDocument()
        for (const letter of ['u', 'a', 'g']) press(letter)
        for (const action of [picker, onSubmit, onSemanticGroupingChange]) expect(action).not.toHaveBeenCalled()
    })
})

describe('DocumentUploadCard: vista previa', () => {
    const file = new File(['Como usuario quiero'], 'historia.txt', { type: 'text/plain' })
    const previewButton = () => screen.queryByRole('button', { name: 'Ver vista previa de historia.txt', hidden: true })

    it('sin archivo no ofrece la vista previa', () => {
        render(<DocumentUploadCard {...baseProps} />)
        expect(screen.queryByRole('button', { name: /Ver vista previa/ })).not.toBeInTheDocument()
    })

    it('abre y cierra la vista previa sin red ni efectos en el formulario, y devuelve el foco', async () => {
        const user = userEvent.setup()
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
        const onFileChange = vi.fn()
        const onSubmit = vi.fn()
        render(<DocumentUploadCard {...baseProps} file={file} onFileChange={onFileChange} onSubmit={onSubmit} />)

        await user.click(previewButton() as HTMLElement)
        expect(screen.getByRole('dialog', { name: /historia\.txt/ })).toBeInTheDocument()
        expect(await screen.findByText('Como usuario quiero')).toBeInTheDocument()

        await user.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(previewButton()).toHaveFocus()
        expect(onFileChange).not.toHaveBeenCalled()
        expect(onSubmit).not.toHaveBeenCalled()
        expect(fetchMock).not.toHaveBeenCalled()
        vi.unstubAllGlobals()
    })

    it.each([{ phase: 'uploading' as const }, { disabled: true }])('con %o queda deshabilitada', (props) => {
        render(<DocumentUploadCard {...baseProps} file={file} {...props} />)
        expect(previewButton()).toBeDisabled()
    })

    it('quitar o cambiar el archivo cierra la vista previa', async () => {
        const user = userEvent.setup()
        const onFileChange = vi.fn()
        const props = { ...baseProps, onFileChange }
        const { rerender } = render(<DocumentUploadCard {...props} file={file} />)

        await user.click(previewButton() as HTMLElement)
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: 'Eliminar archivo', hidden: true }))
        expect(onFileChange).toHaveBeenCalledWith(null)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(previewButton() as HTMLElement)
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        rerender(<DocumentUploadCard {...props} file={makeFile('otro.pdf')} />)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('un DOCX ilegible no impide generar', async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn()
        render(<DocumentUploadCard {...baseProps} file={makeFile('roto.docx')} onSubmit={onSubmit} />)

        await user.click(screen.getByRole('button', { name: 'Ver vista previa de roto.docx' }))
        expect(await screen.findByText(/Puedes generar los casos igualmente/)).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Cerrar' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        await user.click(screen.getByRole('button', { name: 'Generar casos de prueba' }))
        expect(onSubmit).toHaveBeenCalledTimes(1)
    })
})
