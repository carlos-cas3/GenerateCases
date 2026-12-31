import { describe, expect, it } from 'vitest'
import { resultsBundle } from '../__fixtures__/results'
import {
    buildCoverageModel,
    cleanStoryText,
    countCovered,
    gapReason,
    groupRequirements,
    requirementsOf,
    shortRequirement,
} from './coverageModel'

const build = () => buildCoverageModel(resultsBundle())

describe('shortRequirement', () => {
    it.each([
        ['El sistema debe permitir al médico solicitar pruebas.', 'médico', 'Solicitar pruebas'],
        ['El sistema debe permitir a la enfermera editar datos.', 'Enfermera', 'Editar datos'],
        // El actor del enunciado no es el de la historia: se conserva.
        ['El sistema debe permitir a los médicos revisar datos.', 'técnico', 'Permitir a los médicos revisar datos'],
        ['El sistema debe permitir a los médicos revisar datos.', 'médico', 'Permitir a los médicos revisar datos'],
        ['El sistema debe enviar avisos.', null, 'Enviar avisos'],
        ['Exportar en PDF', 'médico', 'Exportar en PDF'],
    ])('%s (%s) → %s', (text, role, expected) => {
        expect(shortRequirement(text, role)).toBe(expected)
    })
})

it('cleanStoryText quita solo el encabezado Markdown inicial', () => {
    expect(cleanStoryText('## Historia 1\nComo médico')).toBe('Como médico')
    expect(cleanStoryText('Como médico # 2')).toBe('Como médico # 2')
})

describe('buildCoverageModel', () => {
    it('enlaza la cadena HU → RF → CP en los dos sentidos', () => {
        const model = build()
        const [r1] = model.requirements
        expect(r1.stories.map((s) => s.code)).toEqual(['HU-001'])
        expect(r1.cases.map((l) => [l.testCase.code, l.status])).toEqual([
            ['CP-001', 'validated'],
            ['CP-002', 'pending'],
        ])
        expect(r1.cluster?.code).toBe('Cluster 0')
        expect(r1.similarity).toBe(0.92)
        expect(model.cases[0].requirements.map((r) => r.code)).toEqual(['RF-001', 'RF-003'])
        expect(model.stories[2].code).toBe('HU s/c · 3')
        expect(model.stories.map((s) => s.actor)).toEqual(['Médico', 'Paciente', 'Sin actor'])
    })

    it('no pierde lo que quedó sin enlazar', () => {
        const model = build()
        expect(model.looseRequirements.map((r) => r.code)).toEqual(['RF-003'])
        expect(model.looseCases.map((c) => c.code)).toEqual(['CP-003'])
    })

    it('agrupa por clúster con los no asignados primero, o por actor', () => {
        const model = build()
        expect(groupRequirements(model, 'cluster').map((g) => [g.name, g.requirements.length])).toEqual([
            ['Sin clúster', 1],
            ['Cluster 0', 2],
        ])
        expect(groupRequirements(model, 'actor').map((g) => g.name)).toEqual(['Médico', 'Paciente', 'Sin actor'])
        expect(countCovered(model.requirements)).toBe(2)
    })

    it('ignora vínculos a requisitos que no existen y une actores escritos distinto', () => {
        const bundle = resultsBundle()
        bundle.clusters.items[0].requirements.push({ requirement_id: 'x', code: 'X', description: '' })
        bundle.test_cases[2].requirements.push({ requirement_id: 'x', requirement_code: 'X', relation_status: 'pending' })
        bundle.user_stories[2].role = 'MEDICO'
        bundle.user_stories[2].position = null
        const model = buildCoverageModel(bundle)
        expect(model.clusters[0].requirements).toHaveLength(2)
        expect(model.looseCases).toHaveLength(1)
        expect(model.stories[2]).toMatchObject({ actor: 'Médico', code: 'HU s/c' })
    })

    it('requirementsOf y gapReason', () => {
        const model = build()
        const [r1, r2, r3] = model.requirements
        expect(requirementsOf(r1)).toEqual([r1])
        expect(requirementsOf(model.clusters[0])).toEqual([r1, r3])
        expect(gapReason(r2, true)).toMatch(/ningún clúster/)
        expect(gapReason(r3, true)).toMatch(/terminó sin casos/)
        expect(gapReason(r3, false)).toMatch(/no llegó a completarse/)
    })
})
