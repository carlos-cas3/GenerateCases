import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DocumentTypeIcon } from './DocumentTypeIcon'

describe('DocumentTypeIcon', () => {
    it('muestra el icono correspondiente a PDF, DOCX y TXT', () => {
        const { rerender } = render(<DocumentTypeIcon fileType="pdf" />)
        const pdfIcon = screen.getByTestId('PictureAsPdfOutlinedIcon')
        expect(pdfIcon).toBeInTheDocument()
        expect(pdfIcon).toHaveAttribute('aria-hidden', 'true')

        rerender(<DocumentTypeIcon fileType="docx" />)
        expect(screen.getByTestId('DescriptionOutlinedIcon')).toBeInTheDocument()
        expect(screen.queryByTestId('PictureAsPdfOutlinedIcon')).not.toBeInTheDocument()

        rerender(<DocumentTypeIcon fileType="txt" />)
        expect(screen.getByTestId('ArticleOutlinedIcon')).toBeInTheDocument()
        expect(screen.queryByTestId('DescriptionOutlinedIcon')).not.toBeInTheDocument()
    })
})
