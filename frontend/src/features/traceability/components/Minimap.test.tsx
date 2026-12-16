import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LayoutRing } from '../layout/radial'
import { Minimap, type MiniNode, type MiniViewport } from './Minimap'

const ring = (
    radius: number,
    role: LayoutRing['role'] = 'next',
    artifactType: LayoutRing['artifactType'] = 'cluster',
): LayoutRing => ({ radius, role, artifactType })

const node = (
    id: string,
    x: number,
    y: number,
    kind: MiniNode['kind'] = 'artifact',
): MiniNode => ({ id, x, y, color: '#123456', kind })

const viewport: MiniViewport = { x1: -100, y1: -50, x2: 100, y2: 50 }

interface SetupOverrides {
    nodes?: MiniNode[]
    rings?: LayoutRing[]
    viewport?: MiniViewport
}

const setup = (overrides: SetupOverrides = {}) => {
    const onNavigate = vi.fn<(x: number, y: number) => void>()
    const utils = render(
        <Minimap
            nodes={overrides.nodes ?? [node('n1', 0, 0, 'center')]}
            rings={overrides.rings ?? [ring(230)]}
            viewport={overrides.viewport ?? viewport}
            onNavigate={onNavigate}
        />,
    )
    return { ...utils, onNavigate }
}

const prepareSvg = (container: HTMLElement, localX: number, localY: number) => {
    const svg = container.querySelector('svg') as SVGSVGElement
    const inverse = vi.fn(() => ({}))
    const matrix = { inverse }
    const point = { x: 0, y: 0, matrixTransform: vi.fn(() => ({ x: localX, y: localY })) }
    const setPointerCapture = vi.fn()
    const releasePointerCapture = vi.fn()
    const hasPointerCapture = vi.fn(() => true)

    Object.defineProperty(svg, 'getScreenCTM', { configurable: true, value: vi.fn(() => matrix) })
    Object.defineProperty(svg, 'createSVGPoint', { configurable: true, value: vi.fn(() => point) })
    Object.defineProperty(svg, 'setPointerCapture', { configurable: true, value: setPointerCapture })
    Object.defineProperty(svg, 'releasePointerCapture', {
        configurable: true,
        value: releasePointerCapture,
    })
    Object.defineProperty(svg, 'hasPointerCapture', { configurable: true, value: hasPointerCapture })

    return { svg, matrix, point, setPointerCapture, releasePointerCapture, hasPointerCapture }
}

describe('Minimap', () => {
    it('dibuja anillos, nodos y el encuadre de la vista', () => {
        const { container } = setup({
            rings: [ring(200, 'origin', 'requirement'), ring(300, 'next', 'cluster')],
            nodes: [
                node('center', 0, 0, 'center'),
                node('group', 10, 20, 'group'),
                node('leaf', -30, 40, 'artifact'),
            ],
        })

        expect(
            screen.getByRole('application', {
                name: 'Minimapa de navegación. Arrastra para mover la vista.',
            }),
        ).toBeInTheDocument()

        const svg = container.querySelector('svg') as SVGSVGElement
        expect(svg).toHaveAttribute('viewBox', '0 0 220 116')

        const circles = Array.from(svg.querySelectorAll('circle'))
        expect(circles).toHaveLength(5)
        expect(circles[0]).toHaveAttribute('stroke-dasharray', '2 3')
        expect(circles[0]).toHaveAttribute('stroke', '#f59e0b')
        expect(circles[1]).not.toHaveAttribute('stroke-dasharray')
        expect(circles[1]).toHaveAttribute('stroke', '#8b5cf6')
        expect(circles[2]).toHaveAttribute('r', '4.2')
        expect(circles[2]).toHaveAttribute('stroke-width', '0.9')
        expect(circles[3]).toHaveAttribute('r', '2.4')
        expect(circles[3]).toHaveAttribute('fill-opacity', '0.7')
        expect(circles[3]).toHaveAttribute('stroke-width', '0.4')
        expect(circles[4]).toHaveAttribute('fill-opacity', '1')

        const rects = Array.from(svg.querySelectorAll('rect'))
        expect(rects).toHaveLength(2)
        expect(rects[0]).toHaveAttribute('fill', '#f1f5f9')
        expect(rects[1]).toHaveAttribute('pointer-events', 'none')
    })

    it('tolera listas vacías y un viewport invertido', () => {
        const { container } = setup({
            rings: [],
            nodes: [],
            viewport: { x1: 150, y1: 90, x2: -150, y2: -90 },
        })

        const svg = container.querySelector('svg') as SVGSVGElement
        expect(svg.querySelectorAll('circle')).toHaveLength(0)

        const rects = Array.from(svg.querySelectorAll('rect'))
        expect(rects).toHaveLength(2)
        const viewRect = rects[1]
        expect(Number(viewRect.getAttribute('width'))).toBeGreaterThan(0)
        expect(Number(viewRect.getAttribute('height'))).toBeGreaterThan(0)
        expect(Number(viewRect.getAttribute('x'))).toBeLessThan(110)
    })

    it('navega al pulsar y arrastrar, y libera la captura al soltar', () => {
        const { container, onNavigate } = setup({ rings: [], nodes: [] })
        const scale = (116 - 16) / (220 * 2)
        const localX = 110 + 40 * scale
        const localY = 58 - 20 * scale
        const { svg, matrix, point, setPointerCapture, releasePointerCapture } = prepareSvg(
            container,
            localX,
            localY,
        )

        fireEvent.pointerMove(svg, { clientX: 1, clientY: 1, pointerId: 3 })
        expect(onNavigate).not.toHaveBeenCalled()

        fireEvent.pointerDown(svg, { clientX: 15, clientY: 25, pointerId: 3 })
        expect(setPointerCapture).toHaveBeenCalledWith(3)
        expect(point.x).toBe(15)
        expect(point.y).toBe(25)
        expect(matrix.inverse).toHaveBeenCalledTimes(1)
        expect(point.matrixTransform).toHaveBeenCalledTimes(1)
        expect(onNavigate).toHaveBeenCalledTimes(1)
        const firstCall = onNavigate.mock.calls[0]
        expect(firstCall?.[0]).toBeCloseTo(40)
        expect(firstCall?.[1]).toBeCloseTo(-20)

        fireEvent.pointerMove(svg, { clientX: 16, clientY: 26, pointerId: 3 })
        expect(onNavigate).toHaveBeenCalledTimes(2)

        fireEvent.pointerUp(svg, { clientX: 16, clientY: 26, pointerId: 3 })
        expect(releasePointerCapture).toHaveBeenCalledWith(3)

        fireEvent.pointerMove(svg, { clientX: 17, clientY: 27, pointerId: 3 })
        expect(onNavigate).toHaveBeenCalledTimes(2)
    })

    it('cancela el arrastre y no libera captura si no la tiene', () => {
        const { container, onNavigate } = setup({ rings: [], nodes: [] })
        const { svg, releasePointerCapture, hasPointerCapture } = prepareSvg(container, 110, 58)
        hasPointerCapture.mockReturnValue(false)

        fireEvent.pointerDown(svg, { clientX: 10, clientY: 20, pointerId: 5 })
        expect(onNavigate).toHaveBeenCalledTimes(1)

        fireEvent.pointerCancel(svg, { clientX: 10, clientY: 20, pointerId: 5 })
        expect(hasPointerCapture).toHaveBeenCalledWith(5)
        expect(releasePointerCapture).not.toHaveBeenCalled()

        fireEvent.pointerMove(svg, { clientX: 10, clientY: 20, pointerId: 5 })
        expect(onNavigate).toHaveBeenCalledTimes(1)
    })

    it('no navega si el SVG aún no tiene matriz de pantalla', () => {
        const { container, onNavigate } = setup({ rings: [], nodes: [] })
        const svg = container.querySelector('svg') as SVGSVGElement
        const setPointerCapture = vi.fn()
        Object.defineProperty(svg, 'getScreenCTM', { configurable: true, value: vi.fn(() => null) })
        Object.defineProperty(svg, 'setPointerCapture', { configurable: true, value: setPointerCapture })

        fireEvent.pointerDown(svg, { clientX: 10, clientY: 20, pointerId: 1 })

        expect(setPointerCapture).toHaveBeenCalledWith(1)
        expect(onNavigate).not.toHaveBeenCalled()
    })
})
