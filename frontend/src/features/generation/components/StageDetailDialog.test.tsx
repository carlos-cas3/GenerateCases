import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/shared/utils/formatDateTime'
import type { ExecutionStage, LlmRun } from '../types'
import { formatNumber } from '../utils/stageDetail'
import { StageDetailDialog } from './StageDetailDialog'
import type { StageDetailDialogProps } from './StageDetailDialog'

const theme = createTheme()

const renderWithTheme = (element: ReactNode) =>
    render(<ThemeProvider theme={theme}>{element}</ThemeProvider>)

const stage = (partial: Partial<ExecutionStage> & { id: string }): ExecutionStage => ({
    title: 'Etapa de prueba',
    status: 'completed',
    ...partial,
})

const run = (partial: Partial<LlmRun> = {}): LlmRun => ({
    provider: 'OpenAI',
    model: 'gpt-4o-mini',
    promptVersion: 'v1',
    attempts: 1,
    ...partial,
})

const renderDialog = (overrides: Partial<StageDetailDialogProps> = {}) => {
    const onClose = overrides.onClose ?? vi.fn()
    const props: StageDetailDialogProps = {
        open: true,
        stage: undefined,
        position: 1,
        total: 1,
        semanticGrouping: true,
        onClose,
        ...overrides,
    }
    return { onClose, ...renderWithTheme(<StageDetailDialog {...props} />) }
}

describe('StageDetailDialog', () => {
    it('no muestra el diálogo si está cerrado o no hay etapa', () => {
        const { unmount } = renderDialog({ open: false, stage: stage({ id: 'p1' }) })
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        unmount()

        renderDialog({ open: true, stage: undefined })
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('muestra la cabecera, el resumen y cierra desde el botón', async () => {
        const user = userEvent.setup()
        const startedAt = '2026-01-01T10:00:00Z'
        const completedAt = '2026-01-01T10:05:00Z'
        const { onClose } = renderDialog({
            stage: stage({
                id: 'p1',
                title: 'Segmentación',
                status: 'completed',
                summary: 'Agrupa historias de usuario',
                durationLabel: '5 min',
                startedAt,
                completedAt,
            }),
        })

        expect(screen.getByRole('heading', { name: '1. Segmentación' })).toBeInTheDocument()
        expect(screen.getByText('Agrupa historias de usuario')).toBeInTheDocument()
        expect(screen.getAllByText('Completada')).toHaveLength(1)
        expect(screen.queryByText('Estado')).not.toBeInTheDocument()
        expect(screen.getByText('Duración')).toBeInTheDocument()
        expect(screen.getByText('5 min')).toBeInTheDocument()
        expect(screen.getByText('Inicio')).toBeInTheDocument()
        expect(screen.getByText(formatDateTime(startedAt))).toBeInTheDocument()
        expect(screen.getByText('Fin')).toBeInTheDocument()
        expect(screen.getByText(formatDateTime(completedAt))).toBeInTheDocument()
        expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
            'Resumen',
            'Resultados',
            'Advertencias (0)',
            'Parámetros',
            'Configuración',
        ])
        expect(screen.getByRole('tab', { name: 'Resumen' })).toHaveAttribute(
            'aria-selected',
            'true',
        )

        await user.click(screen.getByRole('button', { name: 'Cerrar' }))
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('muestra guiones en el resumen cuando faltan datos', () => {
        renderDialog({ stage: stage({ id: 'p1', title: 'Segmentación' }) })

        const panel = screen.getByRole('tabpanel')
        expect(within(panel).getAllByText('—')).toHaveLength(3)
    })

    it('renderiza resultados con métricas, distribuciones y valores variados', () => {
        renderDialog({
            stage: stage({
                id: 'p1',
                title: 'Segmentación',
                status: 'completed',
                runtimeInfo: {
                    blocks_found: [],
                    stories_identified: 4,
                    stories_unresolved: ['fragmento', { code: 'C', detalle: 2 }],
                    valid_count: ['ok', 0, null],
                    warning_count: [{ code: 'W1', detected: false }],
                    invalid_count: {},
                    benefit_strength_counts: { strong: 2, weak: 1, none: 0 },
                    benefit_marker_counts: {},
                    discarded_marker_counts: { otro: 1 },
                },
            }),
            initialTab: 'resultados',
        })

        expect(screen.getByRole('tab', { name: 'Resultados' })).toHaveAttribute(
            'aria-selected',
            'true',
        )
        const panel = screen.getByRole('tabpanel')
        expect(within(panel).getByText('Bloques detectados')).toBeInTheDocument()
        expect(within(panel).getByText('HU identificadas')).toBeInTheDocument()
        expect(within(panel).getByText('4')).toBeInTheDocument()
        expect(within(panel).getByText('fragmento')).toBeInTheDocument()
        expect(within(panel).getByText('C')).toBeInTheDocument()
        expect(within(panel).getByText('ok')).toBeInTheDocument()
        expect(within(panel).getByText('W1')).toBeInTheDocument()
        expect(within(panel).getByText('No')).toBeInTheDocument()
        expect(within(panel).getAllByText('—')).toHaveLength(3)

        expect(within(panel).getByText('Fuerza del beneficio')).toBeInTheDocument()
        expect(within(panel).getByText('Fuerte')).toBeInTheDocument()
        expect(within(panel).getByText('Débil')).toBeInTheDocument()
        expect(within(panel).getByText('Sin marcador')).toBeInTheDocument()
        expect(within(panel).getByText('2 (50%)')).toBeInTheDocument()
        expect(within(panel).getByText('1 (25%)')).toBeInTheDocument()
        expect(within(panel).getByText('0 (0%)')).toBeInTheDocument()

        expect(within(panel).getByText('Marcadores de beneficio')).toBeInTheDocument()
        expect(within(panel).getByText('Ninguno.')).toBeInTheDocument()
        expect(within(panel).getByText('Marcadores descartados')).toBeInTheDocument()
        expect(within(panel).getByText('«otro»')).toBeInTheDocument()
        expect(within(panel).getByText('1')).toBeInTheDocument()
    })

    it('muestra p2 con distribución, ayuda, modelo, llamadas al modelo y configuración', async () => {
        const user = userEvent.setup()
        const requisitos = stage({
            id: 'p2',
            title: 'Requisitos',
            status: 'completed',
            runtimeInfo: {
                stories_processed: 5,
                requirements_count: 3,
                batches: 2,
                retries_used: 0,
                classification_counts: { candidata_funcional: 3, requiere_aclaracion: 2 },
                provider: 'OpenAI',
                model: 'gpt-4o-mini',
                prompt_version: 'v1',
                max_stories_per_call: 10,
                max_retries: 2,
            },
            llmRuns: [
                run({
                    unitId: 'Lote A',
                    inputTokens: 100,
                    outputTokens: 50,
                    attempts: 1,
                    latencyMs: 1200,
                }),
                run({ outputTokens: 20, attempts: 2 }),
            ],
        })

        renderDialog({ stage: requisitos, initialTab: 'resultados' })

        expect(screen.getByText('Clasificación de las HU')).toBeInTheDocument()
        expect(screen.getByText('3 (60%)')).toBeInTheDocument()
        expect(screen.getByText('2 (40%)')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: '¿Qué significa cada categoría?' }))
        expect(
            await screen.findByText(/La HU describe una funcionalidad del sistema/),
        ).toBeInTheDocument()

        await user.click(screen.getByRole('tab', { name: 'Modelo' }))
        let panel = screen.getByRole('tabpanel')
        expect(within(panel).getByText('Proveedor')).toBeInTheDocument()
        expect(within(panel).getByText('OpenAI')).toBeInTheDocument()
        expect(within(panel).getByText('Modelo')).toBeInTheDocument()
        expect(within(panel).getByText('gpt-4o-mini')).toBeInTheDocument()
        expect(within(panel).getByText('Versión del prompt')).toBeInTheDocument()
        expect(within(panel).getByText('v1')).toBeInTheDocument()
        expect(within(panel).getByText('Llamadas al modelo')).toBeInTheDocument()
        expect(within(panel).getByText('Llamadas')).toBeInTheDocument()
        expect(within(panel).getByText('Intentos')).toBeInTheDocument()
        expect(within(panel).getByText('Tokens de entrada')).toBeInTheDocument()
        expect(within(panel).getByText('Tokens de salida')).toBeInTheDocument()
        expect(within(panel).getByText('Latencia media')).toBeInTheDocument()
        expect(within(panel).getByText(formatNumber(1200, ' ms'))).toBeInTheDocument()

        await user.click(within(panel).getByRole('button', { name: 'Ver detalle por lote' }))
        const table = await screen.findByRole('table', { name: 'Llamadas al modelo' })
        expect(within(table).getByText('Lote')).toBeInTheDocument()
        expect(within(table).getByText('Tokens entrada')).toBeInTheDocument()
        expect(within(table).getByText('Tokens salida')).toBeInTheDocument()
        expect(within(table).getByText('Intentos')).toBeInTheDocument()
        expect(within(table).getByText('Latencia')).toBeInTheDocument()
        expect(within(table).getByText('Lote A')).toBeInTheDocument()
        expect(within(table).getByText('Lote 2')).toBeInTheDocument()
        expect(within(table).getByText(formatNumber(1200, ' ms'))).toBeInTheDocument()

        await user.click(screen.getByRole('tab', { name: 'Parámetros' }))
        panel = screen.getByRole('tabpanel')
        expect(within(panel).getByText('HU por lote')).toBeInTheDocument()
        expect(within(panel).getByText('10')).toBeInTheDocument()
        expect(within(panel).getByText('Reintentos máximos')).toBeInTheDocument()
        expect(within(panel).getByText('2')).toBeInTheDocument()

        await user.click(screen.getByRole('tab', { name: 'Configuración' }))
        const config = screen.getByLabelText('JSON de runtime_info')
        expect(config).toHaveTextContent('"provider": "OpenAI"')
        expect(config).toHaveTextContent('"stories_processed": 5')
    })

    it('muestra p4 con tabla de clústeres, algoritmo anidado y parámetros', async () => {
        const user = userEvent.setup()
        const clusters = stage({
            id: 'p4',
            title: 'Clústeres',
            status: 'completed',
            runtimeInfo: {
                requirements_count: 4,
                clusters: 2,
                unassigned: 1,
                cluster_sizes: { c1: 2, c2: 2 },
                algorithm_info: {
                    name: 'kmeans',
                    metric: 'cosine',
                    params: { min_cluster_size: 2, min_samples: 1, extra: 'x' },
                },
                embedding_model: 'text-embedding-3',
            },
        })

        renderDialog({ stage: clusters, initialTab: 'resultados' })

        const table = screen.getByRole('table', { name: 'Tamaño por clúster' })
        expect(within(table).getAllByRole('row')).toHaveLength(3)
        expect(within(table).getByText('Clúster')).toBeInTheDocument()
        expect(within(table).getByText('RF')).toBeInTheDocument()
        expect(within(table).getByText('c1')).toBeInTheDocument()
        expect(within(table).getByText('c2')).toBeInTheDocument()

        await user.click(screen.getByRole('tab', { name: 'Modelo' }))
        let panel = screen.getByRole('tabpanel')
        expect(within(panel).getByText('Algoritmo de agrupación')).toBeInTheDocument()
        expect(within(panel).getByText('Algoritmo')).toBeInTheDocument()
        expect(within(panel).getByText('kmeans')).toBeInTheDocument()
        expect(within(panel).getByText('Métrica')).toBeInTheDocument()
        expect(within(panel).getByText('cosine')).toBeInTheDocument()
        expect(
            within(panel).getByText(/Los hiperparámetros están en Parámetros/),
        ).toBeInTheDocument()

        await user.click(screen.getByRole('tab', { name: 'Parámetros' }))
        panel = screen.getByRole('tabpanel')
        expect(within(panel).getByText('Tamaño mínimo de clúster')).toBeInTheDocument()
        expect(within(panel).getByText('Mínimo de muestras')).toBeInTheDocument()
        expect(within(panel).getByText('extra')).toBeInTheDocument()
        expect(within(panel).getByText('x')).toBeInTheDocument()
    })

    it('muestra el vacío de la tabla de clústeres sin filas', () => {
        renderDialog({
            stage: stage({
                id: 'p4',
                title: 'Clústeres',
                status: 'completed',
                runtimeInfo: {
                    requirements_count: 0,
                    clusters: 0,
                    unassigned: 0,
                    cluster_sizes: {},
                },
            }),
            initialTab: 'resultados',
        })

        expect(screen.getByText('No se formó ningún clúster.')).toBeInTheDocument()
    })

    it('muestra chips de unidades y su estado vacío', () => {
        const onClose = vi.fn()
        const baseProps = {
            open: true,
            position: 1,
            total: 1,
            semanticGrouping: true,
            initialTab: 'resultados' as const,
            onClose,
        }
        const withChips = stage({
            id: 'p5',
            title: 'Contexto',
            status: 'completed',
            runtimeInfo: {
                units: 2,
                requirements_covered: 1,
                unassigned_requirements: 0,
                units_exceeding_limit: ['U1', 'U2'],
            },
        })
        const withoutChips = stage({
            id: 'p5',
            title: 'Contexto',
            status: 'completed',
            runtimeInfo: {
                units: 2,
                requirements_covered: 1,
                unassigned_requirements: 0,
                units_exceeding_limit: [],
            },
        })

        const { rerender } = renderWithTheme(
            <StageDetailDialog {...baseProps} stage={withChips} />,
        )
        expect(screen.getByText('Unidades sobre el límite')).toBeInTheDocument()
        expect(screen.getByText('U1')).toBeInTheDocument()
        expect(screen.getByText('U2')).toBeInTheDocument()

        rerender(
            <ThemeProvider theme={theme}>
                <StageDetailDialog {...baseProps} stage={withoutChips} />
            </ThemeProvider>,
        )
        expect(screen.getByText('Ninguna unidad supera el límite.')).toBeInTheDocument()
        expect(screen.queryByText('U1')).not.toBeInTheDocument()
    })

    it('muestra advertencias, error, parámetros y configuración vacíos en etapa fallida', async () => {
        const user = userEvent.setup()
        renderDialog({
            stage: stage({
                id: 'p1',
                title: 'Segmentación',
                status: 'failed',
                errorMessage: 'Falla de segmentación',
                errorCode: 'SEG_FAIL',
                warnings: [
                    {
                        code: 'W1',
                        message: 'Aviso con detalle',
                        details: { message: 'detalle', regla: 'R1' },
                    },
                    { code: 'W2', message: 'Aviso simple' },
                ],
            }),
            initialTab: 'error',
        })

        expect(screen.getByRole('tab', { name: 'Error' })).toHaveAttribute(
            'aria-selected',
            'true',
        )
        expect(screen.getByRole('tab', { name: 'Advertencias (2)' })).toBeInTheDocument()
        expect(screen.getByText('Falla de segmentación')).toBeInTheDocument()
        expect(screen.getByText('Código: SEG_FAIL')).toBeInTheDocument()

        await user.click(screen.getByRole('tab', { name: 'Advertencias (2)' }))
        const panel = screen.getByRole('tabpanel')
        expect(within(panel).getByText('Aviso con detalle')).toBeInTheDocument()
        expect(within(panel).getByText('Aviso simple')).toBeInTheDocument()
        expect(within(panel).getByText('W1')).toBeInTheDocument()
        expect(within(panel).getByText('W2')).toBeInTheDocument()
        expect(within(panel).getByText('Mensaje')).toBeInTheDocument()
        expect(within(panel).getByText('detalle')).toBeInTheDocument()
        expect(within(panel).getByText('regla')).toBeInTheDocument()
        expect(within(panel).getByText('R1')).toBeInTheDocument()

        const emptyText = 'La etapa falló antes de publicar resultados.'
        await user.click(screen.getByRole('tab', { name: 'Resultados' }))
        expect(screen.getByText(emptyText)).toBeInTheDocument()
        await user.click(screen.getByRole('tab', { name: 'Parámetros' }))
        expect(screen.getByText(emptyText)).toBeInTheDocument()
        await user.click(screen.getByRole('tab', { name: 'Configuración' }))
        expect(screen.getByText(emptyText)).toBeInTheDocument()
    })

    it('usa el mensaje de error por defecto y omite el código si no existe', () => {
        renderDialog({
            stage: stage({ id: 'p1', title: 'Segmentación', status: 'failed' }),
            initialTab: 'error',
        })

        expect(screen.getByText('La etapa falló sin informar el motivo.')).toBeInTheDocument()
        expect(screen.queryByText(/Código:/)).not.toBeInTheDocument()
    })

    it('muestra avisos vacíos, parámetros vacíos y configuración con datos', async () => {
        const user = userEvent.setup()
        renderDialog({
            stage: stage({
                id: 'p1',
                title: 'Segmentación',
                status: 'completed',
                runtimeInfo: { blocks_found: 1 },
            }),
            initialTab: 'advertencias',
        })

        expect(screen.getByText('Sin advertencias.')).toBeInTheDocument()

        await user.click(screen.getByRole('tab', { name: 'Parámetros' }))
        expect(screen.getByText('Esta etapa no publica parámetros.')).toBeInTheDocument()

        await user.click(screen.getByRole('tab', { name: 'Configuración' }))
        expect(screen.getByLabelText('JSON de runtime_info')).toHaveTextContent(
            '"blocks_found": 1',
        )
    })

    it('muestra el vacío del bloque Modelo en una etapa sin datos', () => {
        renderDialog({
            stage: stage({ id: 'p2', title: 'Requisitos', status: 'pending' }),
            initialTab: 'modelo',
        })

        expect(screen.getByRole('tab', { name: 'Modelo' })).toHaveAttribute(
            'aria-selected',
            'true',
        )
        expect(screen.getByText('La etapa aún no publica resultados.')).toBeInTheDocument()
    })

    it('vuelve al resumen si el bloque activo desaparece al actualizar la etapa', () => {
        const onClose = vi.fn()
        const failed = stage({
            id: 'p1',
            title: 'Segmentación',
            status: 'failed',
            errorMessage: 'Falló',
            errorCode: 'E1',
        })
        const completed = stage({
            id: 'p1',
            title: 'Segmentación',
            status: 'completed',
            durationLabel: '3 s',
        })
        const props: StageDetailDialogProps = {
            open: true,
            stage: failed,
            position: 1,
            total: 1,
            semanticGrouping: true,
            initialTab: 'error',
            onClose,
        }

        const { rerender } = renderWithTheme(<StageDetailDialog {...props} />)
        expect(screen.getByRole('tab', { name: 'Error' })).toHaveAttribute(
            'aria-selected',
            'true',
        )
        expect(screen.getByText('Falló')).toBeInTheDocument()

        rerender(
            <ThemeProvider theme={theme}>
                <StageDetailDialog {...props} stage={completed} />
            </ThemeProvider>,
        )

        expect(screen.queryByRole('tab', { name: 'Error' })).not.toBeInTheDocument()
        expect(screen.getByRole('tab', { name: 'Resumen' })).toHaveAttribute(
            'aria-selected',
            'true',
        )
        expect(screen.getByText('3 s')).toBeInTheDocument()
    })
})
