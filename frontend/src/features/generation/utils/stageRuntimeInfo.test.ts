import { describe, expect, it } from 'vitest'
import { formatStageCounts } from './stageRuntimeInfo'

describe('formatStageCounts', () => {
    it('p1 resume HU identificadas y desglose de válidas/advertencias/inválidas', () => {
        expect(
            formatStageCounts('p1', {
                stories_identified: 5,
                valid_count: 3,
                warning_count: 1,
                invalid_count: 1,
            }),
        ).toEqual(['5 HU identificadas', '3 válidas · 1 con advertencias · 1 inválidas'])
        expect(formatStageCounts('p1', { valid_count: 2 })).toEqual(['2 válidas'])
        expect(formatStageCounts('p1', { stories_identified: 'raro' })).toEqual([])
    })

    it('p2 y p3 muestran conteos de procesamiento y vectorización', () => {
        expect(
            formatStageCounts('p2', {
                stories_processed: 4,
                requirements_count: 6,
                batches: 2,
            }),
        ).toEqual(['4 HU procesadas', '6 RF extraídos', '2 lotes al modelo'])
        expect(formatStageCounts('p2', { batches: 1 })).toEqual(['1 lotes al modelo'])
        expect(formatStageCounts('p2', {})).toEqual([])
        expect(formatStageCounts('p3', { requirements_count: 7 })).toEqual(['7 RF vectorizados'])
        expect(formatStageCounts('p3', {})).toEqual([])
    })

    it('p4 y p5 resumen clústeres y unidades de contexto', () => {
        expect(
            formatStageCounts('p4', { clusters: 3, unassigned: 1 }),
        ).toEqual(['3 clusters', '1 RF sin cluster'])
        expect(formatStageCounts('p4', { clusters: Number.NaN })).toEqual([])
        expect(
            formatStageCounts('p5', { units: 2, requirements_covered: 10 }),
        ).toEqual(['2 unidades de contexto', '10 RF cubiertos'])
        expect(formatStageCounts('p5', { requirements_covered: Number.POSITIVE_INFINITY })).toEqual([])
    })

    it('p6 combina unidades con casos, total de casos y fallidas', () => {
        expect(
            formatStageCounts('p6', {
                units_succeeded: 2,
                units: 3,
                test_cases_count: 12,
                units_failed: 1,
            }),
        ).toEqual(['2/3 unidades con casos', '12 casos generados', '1 unidades fallidas'])
        expect(formatStageCounts('p6', { units_succeeded: 1 })).toEqual(['1/? unidades con casos'])
        expect(formatStageCounts('p6', { units: 4 })).toEqual(['0/4 unidades con casos'])
        expect(formatStageCounts('p6', { units_succeeded: 4, units_failed: 0 })).toEqual([
            '4/? unidades con casos',
        ])
        expect(formatStageCounts('p6', {})).toEqual([])
    })

    it('etapas desconocidas o sin runtimeInfo no aportan líneas', () => {
        expect(formatStageCounts('p7', { foo: 1 })).toEqual([])
        expect(formatStageCounts('p9', undefined)).toEqual([])
        expect(formatStageCounts('p1', undefined)).toEqual([])
    })
})
