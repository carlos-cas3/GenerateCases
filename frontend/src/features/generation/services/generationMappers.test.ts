import { describe, expect, it } from 'vitest'
import type {
    GenerationDto,
    GenerationListDto,
    GenerationStageDto,
    LlmRunDto,
} from './generationDto'
import {
    formatDuration,
    isActiveStatus,
    isCancelling,
    mapGeneration,
    mapGenerationStatus,
    mapRecentExecution,
    mapRecentExecutions,
    mapStage,
    mapStageStatus,
    mapStages,
} from './generationMappers'

const stageDto = (partial: Partial<GenerationStageDto> = {}): GenerationStageDto => ({
    key: 'p1',
    name: 'Segmentación',
    status: 'pending',
    error_message: null,
    error_code: null,
    warnings: [],
    llm_runs: [],
    runtime_info: null,
    started_at: null,
    completed_at: null,
    order: 1,
    ...partial,
})

const runDto = (partial: Partial<LlmRunDto> = {}): LlmRunDto => ({
    provider: 'prov',
    model: 'model',
    prompt_version: 'v1',
    attempts: 1,
    ...partial,
})

const generationDto = (partial: Partial<GenerationDto> = {}): GenerationDto => ({
    id: 'gen-1',
    document_id: 'doc-1',
    document_name: 'informe.pdf',
    status: 'completed',
    configuration: { semantic_clustering_enabled: true, method_type: null },
    stages: [stageDto()],
    summary: null,
    error_message: null,
    created_at: '2026-01-01T10:00:00Z',
    started_at: null,
    completed_at: null,
    cancelled_at: null,
    ...partial,
})

describe('mapGenerationStatus y mapStageStatus', () => {
    it('traduce todos los estados del contrato', () => {
        expect(mapGenerationStatus('queued')).toBe('pending')
        expect(mapGenerationStatus('running')).toBe('in_progress')
        expect(mapGenerationStatus('completed')).toBe('completed')
        expect(mapGenerationStatus('failed')).toBe('failed')
        expect(mapGenerationStatus('cancelled')).toBe('cancelled')
        expect(mapStageStatus('pending')).toBe('pending')
        expect(mapStageStatus('running')).toBe('in_progress')
        expect(mapStageStatus('completed')).toBe('completed')
        expect(mapStageStatus('failed')).toBe('failed')
        expect(mapStageStatus('skipped')).toBe('skipped')
        expect(mapStageStatus('cancelled')).toBe('cancelled')
    })
})

describe('formatDuration', () => {
    it('devuelve undefined si faltan marcas o el rango es inválido', () => {
        expect(formatDuration(null, '2026-01-01T00:00:01Z')).toBeUndefined()
        expect(formatDuration('2026-01-01T00:00:00Z', null)).toBeUndefined()
        expect(formatDuration('no-es-fecha', '2026-01-01T00:00:01Z')).toBeUndefined()
        expect(formatDuration('2026-01-01T00:00:02Z', '2026-01-01T00:00:01Z')).toBeUndefined()
    })

    it('formatea milisegundos, segundos y minutos con resto', () => {
        expect(formatDuration('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.451Z')).toBe('451 ms')
        expect(formatDuration('2026-01-01T00:00:00Z', '2026-01-01T00:00:04Z')).toBe('4 s')
        expect(formatDuration('2026-01-01T00:00:00Z', '2026-01-01T00:01:03Z')).toBe('1 min 3 s')
        expect(formatDuration('2026-01-01T00:00:00Z', '2026-01-01T00:02:00Z')).toBe('2 min')
    })
})

describe('mapStage', () => {
    it('mapea etapa mínima con valores opcionales ausentes', () => {
        const mapped = mapStage(stageDto())
        expect(mapped).toEqual({
            id: 'p1',
            title: 'Segmentación',
            summary: expect.stringContaining('historias de usuario'),
            status: 'pending',
            warnings: undefined,
            runtimeInfo: undefined,
            llmRuns: undefined,
            errorMessage: undefined,
            errorCode: undefined,
            durationLabel: undefined,
            startedAt: undefined,
            completedAt: undefined,
        })
    })

    it('mapea advertencias, runtime, llamadas al modelo y error con duración', () => {
        const mapped = mapStage(
            stageDto({
                key: 'p2',
                status: 'failed',
                error_message: 'fallo',
                error_code: 'E1',
                runtime_info: { batches: 2 },
                started_at: '2026-01-01T00:00:00Z',
                completed_at: '2026-01-01T00:00:05Z',
                warnings: [
                    { code: 'W1', message: 'aviso 1', details: { a: 1 } },
                    { code: 'W2', message: 'aviso 2', details: null },
                ],
                llm_runs: [
                    runDto({ input_tokens: 10, output_tokens: 20, latency_ms: 150, unit_id: 'U1' }),
                    runDto({ input_tokens: null, output_tokens: null, latency_ms: null, unit_id: null }),
                ],
            }),
        )
        expect(mapped.summary).toEqual(expect.stringContaining('Clasifica'))
        expect(mapped.warnings).toEqual([
            { code: 'W1', message: 'aviso 1', details: { a: 1 } },
            { code: 'W2', message: 'aviso 2', details: undefined },
        ])
        expect(mapped.runtimeInfo).toEqual({ batches: 2 })
        expect(mapped.errorMessage).toBe('fallo')
        expect(mapped.errorCode).toBe('E1')
        expect(mapped.durationLabel).toBe('5 s')
        expect(mapped.llmRuns).toEqual([
            {
                provider: 'prov',
                model: 'model',
                promptVersion: 'v1',
                inputTokens: 10,
                outputTokens: 20,
                attempts: 1,
                latencyMs: 150,
                unitId: 'U1',
            },
            {
                provider: 'prov',
                model: 'model',
                promptVersion: 'v1',
                inputTokens: undefined,
                outputTokens: undefined,
                attempts: 1,
                latencyMs: undefined,
                unitId: undefined,
            },
        ])
    })

    it('mapStages ordena por order y oculta p7', () => {
        const stages = mapStages([
            stageDto({ key: 'p2', order: 2 }),
            stageDto({ key: 'p7', order: 7 }),
            stageDto({ key: 'p1', order: 1 }),
        ])
        expect(stages.map((s) => s.id)).toEqual(['p1', 'p2'])
    })
})

describe('mapGeneration y ejecuciones recientes', () => {
    it('mapea generación completa con resumen y configuración', () => {
        const mapped = mapGeneration(
            generationDto({
                status: 'running',
                configuration: { semantic_clustering_enabled: false, method_type: 'embedding' },
                summary: {
                    user_stories_count: 5,
                    requirements_count: 8,
                    clusters_count: 2,
                    test_cases_count: 12,
                    test_cases_failed_units: 1,
                },
                error_message: 'interrumpida',
                started_at: '2026-01-01T10:01:00Z',
                completed_at: '2026-01-01T10:02:00Z',
                cancelled_at: '2026-01-01T10:01:30Z',
            }),
        )
        expect(mapped).toMatchObject({
            id: 'gen-1',
            documentId: 'doc-1',
            documentName: 'informe.pdf',
            status: 'in_progress',
            semanticGrouping: false,
            methodType: 'embedding',
            summary: {
                userStoriesCount: 5,
                requirementsCount: 8,
                clustersCount: 2,
                testCasesCount: 12,
                testCasesFailedUnits: 1,
            },
            errorMessage: 'interrumpida',
            startedAt: '2026-01-01T10:01:00Z',
            completedAt: '2026-01-01T10:02:00Z',
            cancelledAt: '2026-01-01T10:01:30Z',
        })
        expect(mapped.stages).toHaveLength(1)
    })

    it('sin resumen ni opcionales los deja undefined', () => {
        const mapped = mapGeneration(generationDto())
        expect(mapped.summary).toBeUndefined()
        expect(mapped.methodType).toBeUndefined()
        expect(mapped.errorMessage).toBeUndefined()
        expect(mapped.startedAt).toBeUndefined()
        expect(mapped.completedAt).toBeUndefined()
        expect(mapped.cancelledAt).toBeUndefined()
    })

    it('mapRecentExecutions proyecta la lista', () => {
        const list: GenerationListDto = {
            items: [
                generationDto(),
                generationDto({ id: 'gen-2', status: 'queued' }),
                generationDto({ id: 'gen-3', status: 'running', cancelled_at: '2026-01-01T10:00:05Z' }),
            ],
            pagination: { limit: 100, offset: 0, total: 3 },
        }
        expect(mapRecentExecution(list.items[1])).toEqual({
            id: 'gen-2',
            documentName: 'informe.pdf',
            createdAt: '2026-01-01T10:00:00Z',
            status: 'pending',
        })
        expect(mapRecentExecution(list.items[1]).cancelledAt).toBeUndefined()
        expect(mapRecentExecution(list.items[2]).cancelledAt).toBe('2026-01-01T10:00:05Z')
        expect(mapRecentExecutions(list)).toEqual([
            expect.objectContaining({ id: 'gen-1', status: 'completed' }),
            expect.objectContaining({ id: 'gen-2', status: 'pending' }),
            expect.objectContaining({ id: 'gen-3', status: 'in_progress' }),
        ])
    })

    it('isActiveStatus e isCancelling derivan del estado y cancelledAt', () => {
        expect(isActiveStatus('pending')).toBe(true)
        expect(isActiveStatus('in_progress')).toBe(true)
        expect(isActiveStatus('completed')).toBe(false)
        expect(isActiveStatus(undefined)).toBe(false)
        const base = {
            id: 'g',
            documentId: 'd',
            documentName: 'f',
            createdAt: 'c',
            semanticGrouping: true,
            stages: [],
        }
        expect(isCancelling({ ...base, status: 'in_progress', cancelledAt: 'x' })).toBe(true)
        expect(isCancelling({ ...base, status: 'completed', cancelledAt: 'x' })).toBe(false)
        expect(isCancelling({ ...base, status: 'pending' })).toBe(false)
    })
})
