import { describe, expect, it } from 'vitest'
import type { ExecutionStage, LlmRun } from '../types'
import {
    emptyStageText,
    formatNumber,
    formatPrimitive,
    isRecord,
    llmRunsDetail,
    llmTotals,
    stageBlocks,
    stageModel,
    stageModelDetail,
    stageParameters,
    stageResults,
    toFields,
} from './stageDetail'

const stage = (partial: Partial<ExecutionStage> & { id: string }): ExecutionStage => ({
    title: partial.id,
    status: 'completed',
    ...partial,
})

const run = (partial: Partial<LlmRun> = {}): LlmRun => ({
    provider: 'prov',
    model: 'model',
    promptVersion: 'v1',
    attempts: 1,
    ...partial,
})

describe('stageDetail: valores y campos', () => {
    it('isRecord distingue objetos planos de arrays y primitivos', () => {
        expect(isRecord({ a: 1 })).toBe(true)
        expect(isRecord([])).toBe(false)
        expect(isRecord(null)).toBe(false)
        expect(isRecord('texto')).toBe(false)
    })

    it('formatNumber devuelve guion ante undefined y acepta sufijo', () => {
        expect(formatNumber(undefined)).toBe('—')
        expect(formatNumber(42, ' s')).toBe('42 s')
    })

    it('formatPrimitive formatea nulos, booleanos, números y textos', () => {
        expect(formatPrimitive(null)).toBe('—')
        expect(formatPrimitive(undefined)).toBe('—')
        expect(formatPrimitive('')).toBe('—')
        expect(formatPrimitive(true)).toBe('Sí')
        expect(formatPrimitive(false)).toBe('No')
        expect(formatPrimitive(7)).toBe('7')
        expect(formatPrimitive('hola')).toBe('hola')
        expect(formatPrimitive(10n)).toBe('10')
        expect(formatPrimitive(Symbol('x'))).toBe('Symbol(x)')
        expect(formatPrimitive({ a: 1 })).toBe('—')
    })

    it('toFields etiqueta claves conocidas y deja sin etiqueta las desconocidas', () => {
        expect(toFields({ provider: 'openai', desconocida: 1 })).toEqual([
            { key: 'provider', label: 'Proveedor', value: 'openai' },
            { key: 'desconocida', label: undefined, value: 1 },
        ])
    })
})

describe('stageDetail: stageBlocks', () => {
    it('etapas sin modelo no incluyen el bloque Modelo', () => {
        const blocks = stageBlocks(stage({ id: 'p1', status: 'pending' }))
        expect(blocks.map((b) => b.id)).toEqual([
            'resumen',
            'resultados',
            'advertencias',
            'parametros',
            'configuracion',
        ])
        expect(blocks[2].label).toBe('Advertencias (0)')
    })

    it('etapa fallida agrega Error y cuenta advertencias', () => {
        const blocks = stageBlocks(
            stage({
                id: 'p2',
                status: 'failed',
                warnings: [
                    { code: 'A', message: 'uno' },
                    { code: 'B', message: 'dos' },
                ],
            }),
        )
        expect(blocks.map((b) => b.id)).toEqual([
            'resumen',
            'resultados',
            'advertencias',
            'error',
            'modelo',
            'parametros',
            'configuracion',
        ])
        expect(blocks[2].label).toBe('Advertencias (2)')
    })
})

describe('stageDetail: stageResults', () => {
    it('sin runtimeInfo o etapa desconocida devuelve vacío', () => {
        expect(stageResults(stage({ id: 'p1' }))).toEqual([])
        expect(stageResults(stage({ id: 'zz', runtimeInfo: { a: 1 } }))).toEqual([])
    })

    it('p2 agrupa métricas y distribución con porcentajes y etiquetas', () => {
        const sections = stageResults(
            stage({
                id: 'p2',
                runtimeInfo: {
                    stories_processed: 3,
                    requirements_count: 5,
                    batches: 2,
                    retries_used: null,
                    classification_counts: {
                        candidata_funcional: 2,
                        requiere_aclaracion: 1,
                        otra_cosa: 2,
                    },
                },
            }),
        )
        expect(sections).toHaveLength(2)
        const [metrics, distribution] = sections
        expect(metrics).toEqual({
            kind: 'metrics',
            key: 'metrics',
            items: [
                { key: 'stories_processed', label: 'HU procesadas', value: 3 },
                { key: 'requirements_count', label: 'RF extraídos', value: 5 },
                { key: 'batches', label: 'Lotes', value: 2 },
            ],
        })
        expect(distribution.kind).toBe('distribution')
        if (distribution.kind !== 'distribution') return
        expect(distribution.title).toBe('Clasificación de las HU')
        expect(distribution.rows).toEqual([
            { key: 'candidata_funcional', label: 'Candidata funcional', count: 2, percent: 67 },
            { key: 'requiere_aclaracion', label: 'Requiere aclaración', count: 1, percent: 33 },
            { key: 'otra_cosa', label: 'otra_cosa', count: 2, percent: 67 },
        ])
        expect(distribution.help?.items).toHaveLength(3)
    })

    it('p1 calcula porcentajes con totalKey y deja sin porcentaje las distribuciones sin total', () => {
        const sections = stageResults(
            stage({
                id: 'p1',
                runtimeInfo: {
                    stories_identified: 4,
                    benefit_strength_counts: { strong: 2, weak: 1, none: 1 },
                    benefit_marker_counts: { marcador: 2 },
                },
            }),
        )
        const [, strength, markers] = sections
        expect(strength.kind).toBe('distribution')
        if (strength.kind !== 'distribution') return
        expect(strength.rows[0]).toEqual({
            key: 'strong',
            label: 'Fuerte',
            count: 2,
            percent: 50,
        })
        expect(markers.kind).toBe('distribution')
        if (markers.kind !== 'distribution') return
        expect(markers.rows[0]).toEqual({
            key: 'marcador',
            label: '«marcador»',
            count: 2,
            percent: undefined,
        })
    })

    it('p1 con total 0 deja los porcentajes sin definir', () => {
        const sections = stageResults(
            stage({
                id: 'p1',
                runtimeInfo: { stories_identified: 0, benefit_strength_counts: { strong: 1 } },
            }),
        )
        const distribution = sections[1]
        expect(distribution.kind).toBe('distribution')
        if (distribution.kind !== 'distribution') return
        expect(distribution.rows[0].percent).toBeUndefined()
    })

    it('p4 convierte counts en sección bars filtrando valores no numéricos', () => {
        const sections = stageResults(
            stage({
                id: 'p4',
                runtimeInfo: { clusters: 2, cluster_sizes: { A: 3, B: 1, roto: 'x' } },
            }),
        )
        expect(sections).toEqual([
            {
                kind: 'metrics',
                key: 'metrics',
                items: [{ key: 'clusters', label: 'Clústeres', value: 2 }],
            },
            {
                kind: 'bars',
                key: 'cluster_sizes',
                title: 'Tamaño por clúster',
                nameHeader: 'Clúster',
                countHeader: 'RF',
                emptyText: 'No se formó ningún clúster.',
                rows: [
                    { key: 'A', count: 3 },
                    { key: 'B', count: 1 },
                ],
            },
        ])
    })

    it('p4 con cluster_sizes inválido produce filas vacías', () => {
        const sections = stageResults(
            stage({ id: 'p4', runtimeInfo: { cluster_sizes: 'mal' } }),
        )
        expect(sections).toEqual([
            {
                kind: 'bars',
                key: 'cluster_sizes',
                title: 'Tamaño por clúster',
                nameHeader: 'Clúster',
                countHeader: 'RF',
                emptyText: 'No se formó ningún clúster.',
                rows: [],
            },
        ])
    })

    it('p5 chips formatea primitivos y tolera valores no arreglo', () => {
        const sections = stageResults(
            stage({
                id: 'p5',
                runtimeInfo: { units_exceeding_limit: ['u1', 2], unassigned_requirements: 1 },
            }),
        )
        expect(sections[0].kind).toBe('metrics')
        expect(sections[1]).toEqual({
            kind: 'chips',
            key: 'units_exceeding_limit',
            title: 'Unidades sobre el límite',
            items: ['u1', '2'],
            emptyText: 'Ninguna unidad supera el límite.',
        })
        const invalid = stageResults(
            stage({ id: 'p5', runtimeInfo: { units_exceeding_limit: 'no-es-arreglo' } }),
        )
        expect(invalid).toEqual([
            expect.objectContaining({ kind: 'chips', items: [] }),
        ])
    })
})

describe('stageDetail: modelo y parámetros', () => {
    it('stageModel extrae solo las claves del modelo y abre objetos como grupos', () => {
        expect(
            stageModel(
                stage({
                    id: 'p2',
                    runtimeInfo: {
                        provider: 'openai',
                        model: 'gpt',
                        prompt_version: 'v2',
                        batches: 1,
                    },
                }),
            ),
        ).toEqual([
            {
                fields: [
                    { key: 'provider', label: 'Proveedor', value: 'openai' },
                    { key: 'model', label: 'Modelo', value: 'gpt' },
                    { key: 'prompt_version', label: 'Versión del prompt', value: 'v2' },
                ],
            },
        ])

        expect(
            stageModel(
                stage({
                    id: 'p3',
                    runtimeInfo: {
                        embedding_model: {
                            model_name: 'mpnet',
                            model_version: '1',
                            dimension: 384,
                            extra: 'x',
                        },
                    },
                }),
            ),
        ).toEqual([
            {
                title: 'Modelo de embeddings',
                fields: [
                    { key: 'model_name', label: 'Modelo', value: 'mpnet' },
                    { key: 'model_version', label: 'Versión', value: '1' },
                    { key: 'dimension', label: 'Dimensión', value: 384 },
                    { key: 'extra', label: undefined, value: 'x' },
                ],
            },
        ])
        expect(stageModel(stage({ id: 'p1', runtimeInfo: { a: 1 } }))).toEqual([])
        expect(stageModel(stage({ id: 'p2' }))).toEqual([])
        expect(stageModel(stage({ id: 'zz', runtimeInfo: { a: 1 } }))).toEqual([])
    })

    it('stageModelDetail omite las claves de modelOmit y adjunta la nota', () => {
        const detail = stageModelDetail(
            stage({
                id: 'p4',
                runtimeInfo: {
                    algorithm_info: { name: 'agglomerative', params: { min_cluster_size: 2 }, embedding_model: 'mpnet' },
                },
            }),
        )
        expect(detail.groups).toEqual([
            {
                title: 'Algoritmo de agrupación',
                fields: [{ key: 'name', label: 'Algoritmo', value: 'agglomerative' }],
            },
        ])
        expect(detail.note).toContain('hiperparámetros')
        expect(stageModelDetail(stage({ id: 'p2', runtimeInfo: { nada: 1 } }))).toEqual({
            groups: [],
            note: undefined,
        })
        expect(stageModelDetail(stage({ id: 'p1', runtimeInfo: { a: 1 } }))).toEqual({ groups: [] })
        expect(stageModelDetail(stage({ id: 'p2' }))).toEqual({ groups: [] })
    })

    it('stageParameters extrae los parámetros de la raíz y traduce valores conocidos', () => {
        expect(
            stageParameters(
                stage({
                    id: 'p1',
                    runtimeInfo: { rules_version: 'v1', language: 'es', max_story_chars: 4000, extra: 'no' },
                }),
            ),
        ).toEqual([
            { key: 'rules_version', label: 'Versión de reglas', value: 'v1' },
            { key: 'language', label: 'Idioma', value: 'es' },
            { key: 'max_story_chars', label: 'Máx. caracteres por HU', value: 4000 },
        ])
        expect(stageParameters(stage({ id: 'p5', runtimeInfo: { strategy: 'by_cluster' } }))).toEqual([
            { key: 'strategy', label: 'Estrategia', value: 'Por clúster' },
        ])
        expect(stageParameters(stage({ id: 'p6', runtimeInfo: { strategy: 'by_user_story' } }))).toEqual([
            { key: 'strategy', label: 'Estrategia', value: 'Por historia de usuario' },
        ])
        expect(stageParameters(stage({ id: 'p6', runtimeInfo: { strategy: 'otra' } }))).toEqual([
            { key: 'strategy', label: 'Estrategia', value: 'otra' },
        ])
    })

    it('stageParameters de p4 lee paramsPath y agrega claves extra sin etiqueta', () => {
        expect(
            stageParameters(
                stage({
                    id: 'p4',
                    runtimeInfo: {
                        algorithm_info: {
                            params: { min_cluster_size: 2, min_samples: 1, silhouette: true },
                        },
                    },
                }),
            ),
        ).toEqual([
            { key: 'min_cluster_size', label: 'Tamaño mínimo de clúster', value: 2 },
            { key: 'min_samples', label: 'Mínimo de muestras', value: 1 },
            { key: 'silhouette', value: true },
        ])
        expect(stageParameters(stage({ id: 'p4', runtimeInfo: { algorithm_info: { params: 'x' } } }))).toEqual([])
        expect(stageParameters(stage({ id: 'p4', runtimeInfo: {} }))).toEqual([])
        expect(stageParameters(stage({ id: 'zz', runtimeInfo: { a: 1 } }))).toEqual([])
        expect(stageParameters(stage({ id: 'p1' }))).toEqual([])
    })
})

describe('stageDetail: llamadas al modelo', () => {
    it('llmRunsDetail devuelve undefined sin llamadas', () => {
        expect(llmRunsDetail(stage({ id: 'p2' }))).toBeUndefined()
        expect(llmRunsDetail(stage({ id: 'p2', llmRuns: [] }))).toBeUndefined()
    })

    it('llmRunsDetail usa el encabezado de la etapa y cae al fallback numerado', () => {
        const p2 = llmRunsDetail(
            stage({
                id: 'p2',
                llmRuns: [run({ unitId: 'Lote A', inputTokens: 5 }), run()],
            }),
        )
        expect(p2?.summary).toBe('Ver detalle por lote')
        expect(p2?.unitHeader).toBe('Lote')
        expect(p2?.rows.map((r) => r.label)).toEqual(['Lote A', 'Lote 2'])
        expect(Object.keys(p2?.rows[0] ?? {}).sort((a, b) => a.localeCompare(b))).toEqual([
            'attempts',
            'inputTokens',
            'label',
            'latencyMs',
            'outputTokens',
        ])
        expect(p2?.rows[0].inputTokens).toBe(5)

        const p6 = llmRunsDetail(stage({ id: 'p6', llmRuns: [run()] }))
        expect(p6?.summary).toBe('Ver detalle por unidad')
        expect(p6?.unitHeader).toBe('Unidad')
        expect(p6?.rows[0].label).toBe('Unidad 1')

        const fallback = llmRunsDetail(stage({ id: 'p1', llmRuns: [run()] }))
        expect(fallback?.summary).toBe('Ver detalle por llamada')
        expect(fallback?.unitHeader).toBe('Llamada')
        expect(fallback?.rows[0].label).toBe('Llamada 1')
    })

    it('llmTotals suma tokens, intentos y promedio de latencia', () => {
        expect(llmTotals([])).toEqual({
            calls: 0,
            inputTokens: undefined,
            outputTokens: undefined,
            averageLatencyMs: undefined,
            attempts: undefined,
        })
        expect(
            llmTotals([
                run({ inputTokens: 10, outputTokens: 5, attempts: 1, latencyMs: 100 }),
                run({ attempts: 2, latencyMs: 301 }),
            ]),
        ).toEqual({
            calls: 2,
            inputTokens: 10,
            outputTokens: 5,
            averageLatencyMs: 201,
            attempts: 3,
        })
    })
})

describe('stageDetail: emptyStageText', () => {
    it('explica el motivo según el estado y la agrupación semántica', () => {
        expect(emptyStageText(stage({ id: 'p1', status: 'pending' }), true)).toBe(
            'La etapa aún no publica resultados.',
        )
        expect(emptyStageText(stage({ id: 'p1', status: 'in_progress' }), true)).toBe(
            'La etapa aún no publica resultados.',
        )
        expect(emptyStageText(stage({ id: 'p3', status: 'skipped' }), false)).toBe(
            'Se ejecutó sin agrupación semántica.',
        )
        expect(emptyStageText(stage({ id: 'p4', status: 'skipped' }), false)).toBe(
            'Se ejecutó sin agrupación semántica.',
        )
        expect(emptyStageText(stage({ id: 'p3', status: 'skipped' }), true)).toBe(
            'La etapa se omitió en esta generación.',
        )
        expect(emptyStageText(stage({ id: 'p1', status: 'skipped' }), false)).toBe(
            'La etapa se omitió en esta generación.',
        )
        expect(emptyStageText(stage({ id: 'p1', status: 'failed' }), true)).toBe(
            'La etapa falló antes de publicar resultados.',
        )
        expect(emptyStageText(stage({ id: 'p1', status: 'cancelled' }), true)).toBe(
            'La etapa se canceló antes de publicar resultados.',
        )
        expect(emptyStageText(stage({ id: 'p1', status: 'completed' }), true)).toBe(
            'Esta etapa no publica métricas.',
        )
    })
})
