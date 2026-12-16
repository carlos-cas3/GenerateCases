import { describe, expect, it } from 'vitest'
import type { ExecutionStage } from '../types'
import { isFinalStage, stageProgress } from './stageProgress'
import { getStageUi } from './stageUi'
import { HIDDEN_STAGE_KEYS, visibleStages } from './stageVisibility'

const stage = (id: string, status: ExecutionStage['status']): ExecutionStage => ({
    id,
    title: id,
    status,
})

describe('stageProgress', () => {
    it('isFinalStage reconoce completadas y omitidas', () => {
        expect(isFinalStage('completed')).toBe(true)
        expect(isFinalStage('skipped')).toBe(true)
        expect(isFinalStage('pending')).toBe(false)
        expect(isFinalStage('failed')).toBe(false)
        expect(isFinalStage('in_progress')).toBe(false)
        expect(isFinalStage('cancelled')).toBe(false)
    })

    it('cuenta completadas y omitidas sobre el total con porcentaje redondeado', () => {
        expect(
            stageProgress([
                stage('p1', 'completed'),
                stage('p2', 'skipped'),
                stage('p3', 'in_progress'),
            ]),
        ).toEqual({ completed: 1, skipped: 1, total: 3, percent: 67 })
    })

    it('sin etapas devuelve porcentaje 0', () => {
        expect(stageProgress([])).toEqual({ completed: 0, skipped: 0, total: 0, percent: 0 })
    })
})

describe('stageUi y stageVisibility', () => {
    it('getStageUi devuelve la descripción de claves conocidas y undefined en las demás', () => {
        expect(getStageUi('p1')?.summary).toContain('historias de usuario')
        expect(getStageUi('p6')?.summary).toContain('modelo de lenguaje')
        expect(getStageUi('pX')).toBeUndefined()
    })

    it('visibleStages oculta p7 y conserva orden y tipo', () => {
        expect(HIDDEN_STAGE_KEYS.has('p7')).toBe(true)
        const stages = [stage('p1', 'completed'), stage('p7', 'completed'), stage('p2', 'pending')]
        expect(visibleStages(stages).map((s) => s.id)).toEqual(['p1', 'p2'])
    })
})
