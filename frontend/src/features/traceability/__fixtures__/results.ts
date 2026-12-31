import type { ResultsBundleDto, TestCaseDto } from '../services/traceabilityDto'

const testCase = (
    n: number,
    title: string,
    links: [id: string, code: string, status?: 'pending' | 'validated' | 'rejected'][],
    overrides: Partial<TestCaseDto> = {},
): TestCaseDto => ({
    id: `t${n}`,
    code: `CP-00${n}`,
    title,
    objective: `Objetivo ${n}`,
    expected_result: `Final ${n}`,
    steps_count: 1,
    requirement_ids: links.map(([id]) => id),
    created_at: '2026-01-01T00:00:00Z',
    preconditions: [],
    test_data: null,
    steps: [{ id: `st${n}`, step_number: 1, action: `Acción ${n}`, expected_result: `Respuesta ${n}` }],
    requirements: links.map(([requirement_id, requirement_code, relation_status = 'pending']) => ({
        requirement_id,
        requirement_code,
        relation_status,
    })),
    ...overrides,
})

/** Dos actores, un clúster, un RF fuera de clúster, un RF sin historia y un CP sin requisito. */
export const resultsBundle = (): ResultsBundleDto => ({
    generation_id: 'gen-1',
    user_stories: [
        {
            id: 's1',
            code: 'HU-001',
            original_text: '## Historia 1\nComo médico, quiero pedir pruebas.',
            role: 'médico',
            classification: 'candidata_funcional',
            classification_rationale: 'Es una función.',
            validation_status: 'valid_with_warnings',
            position: 1,
            requirement_ids: ['r1'],
        },
        {
            id: 's2',
            code: 'HU-002',
            original_text: 'Como Paciente, quiero entrar rápido.',
            role: 'Paciente',
            classification: 'requiere_aclaracion',
            validation_status: 'valid',
            clarification_items: ['¿Qué es rápido?'],
            position: 2,
            requirement_ids: ['r2'],
        },
        { id: 's3', code: null, original_text: 'Texto suelto', position: 3 },
    ],
    requirements: [
        {
            id: 'r1',
            code: 'RF-001',
            description: 'El sistema debe permitir al médico solicitar pruebas.',
            user_story_ids: ['s1'],
        },
        {
            id: 'r2',
            code: 'RF-002',
            description: 'El sistema debe permitir al paciente iniciar sesión.',
            user_story_ids: ['s2'],
        },
        { id: 'r3', code: 'RF-003', description: 'El sistema debe enviar avisos.' },
    ],
    clusters: {
        unassigned_requirement_ids: ['r2'],
        items: [
            {
                id: 'c1',
                name: 'Cluster 0',
                cluster_label: 0,
                requirements: [
                    { requirement_id: 'r1', code: 'RF-001', description: '', similarity_to_centroid: 0.92 },
                    { requirement_id: 'r3', code: 'RF-003', description: '', similarity_to_centroid: 0.97 },
                ],
            },
        ],
    },
    test_cases: [
        testCase(1, 'Pedir una prueba', [['r1', 'RF-001', 'validated'], ['r3', 'RF-003']], {
            preconditions: ['Sesión iniciada'],
            test_data: {
                inputs: { tipo_prueba: 'Glucosa', urgente: true, citas: [{ hora: '09:00' }], tags: ['a', 'b'], nulo: null, vacio: '' },
                notes: 'Datos ficticios',
            },
        }),
        testCase(2, 'Pedir sin elegir', [['r1', 'RF-001']]),
        testCase(3, 'Caso huérfano', []),
    ],
})
