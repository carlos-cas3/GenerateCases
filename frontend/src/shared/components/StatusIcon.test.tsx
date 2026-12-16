import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { StageStatus } from '../types'
import { StatusIcon } from './StatusIcon'

describe('StatusIcon', () => {
    it.each<StageStatus>([
        'completed',
        'failed',
        'skipped',
        'cancelled',
        'in_progress',
        'pending',
    ])('pinta un icono con forma propia para el estado %s', (status) => {
        const { container } = render(<StatusIcon status={status} size={24} />)
        const hidden = container.querySelector('[aria-hidden="true"]')
        expect(hidden).not.toBeNull()

        const spinner = container.querySelector('.MuiCircularProgress-root')
        if (status === 'in_progress') {
            expect(spinner).not.toBeNull()
        } else {
            expect(spinner).toBeNull()
            expect(container.querySelector('svg')).not.toBeNull()
        }
    })
})
