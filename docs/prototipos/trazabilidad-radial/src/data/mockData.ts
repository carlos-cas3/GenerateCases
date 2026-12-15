import type {
  Artifact,
  ClusterArtifact,
  Dataset,
  DocumentArtifact,
  Relation,
  RelationKind,
  RequirementArtifact,
  StoryArtifact,
  TestCaseArtifact,
} from '../types';

const rel = (source: string, target: string, kind: RelationKind): Relation => ({
  source,
  target,
  kind,
});

function story(
  id: string,
  title: string,
  description: string,
  acceptanceCriteria: string[],
): StoryArtifact {
  const fullText = [
    description,
    '',
    'Criterios de aceptación:',
    ...acceptanceCriteria.map((c) => `• ${c}`),
  ].join('\n');
  return { id, type: 'story', name: title, description, acceptanceCriteria, fullText };
}

function requirement(id: string, name: string, description: string): RequirementArtifact {
  return { id, type: 'requirement', name, description };
}

function testCase(
  id: string,
  name: string,
  description: string,
  preconditions: string,
  steps: string[],
  expectedResult: string,
): TestCaseArtifact {
  return { id, type: 'testcase', name, description, preconditions, steps, expectedResult };
}

export function buildBaseDataset(): Dataset {
  const rootId = 'DOC-001';
  const artifacts: Artifact[] = [];

  const document: DocumentArtifact = {
    id: rootId,
    type: 'document',
    name: 'Especificación de requisitos — Sistema de Gestión de Citas Médicas',
    description:
      'Documento de entrada procesado por el generador de pruebas. Contiene la especificación funcional de una plataforma de gestión de citas médicas.',
    docType: 'PDF · Especificación de requisitos',
    processedAt: '2026-11-28 10:42',
  };
  artifacts.push(document);

  const clusters: ClusterArtifact[] = [
    {
      id: 'CL-001',
      type: 'cluster',
      name: 'Autenticación y acceso',
      description:
        'Agrupa los requisitos y casos relacionados con el inicio de sesión, el bloqueo de cuentas y la auditoría de accesos.',
      grouping: 'Similitud semántica con embeddings · cohesión 0.91',
    },
    {
      id: 'CL-002',
      type: 'cluster',
      name: 'Gestión de citas',
      description:
        'Reserva, validación de disponibilidad, cancelación, reprogramación y consulta del historial de citas médicas.',
      grouping: 'Similitud semántica con embeddings · cohesión 0.87',
    },
    {
      id: 'CL-003',
      type: 'cluster',
      name: 'Notificaciones y recordatorios',
      description:
        'Envío de confirmaciones, recordatorios automáticos y anulación de notificaciones cuando una cita cambia de estado.',
      grouping: 'Similitud semántica con embeddings · cohesión 0.89',
    },
  ];
  artifacts.push(...clusters);

  const testCases: TestCaseArtifact[] = [
    testCase(
      'CP-001',
      'Inicio de sesión con credenciales válidas',
      'Verifica que un usuario registrado accede al sistema con credenciales correctas.',
      'El usuario está registrado y activo; existe conectividad con el servicio de autenticación.',
      [
        'Abrir la pantalla de inicio de sesión.',
        'Ingresar un correo registrado y la contraseña correcta.',
        'Pulsar «Iniciar sesión».',
      ],
      'El sistema redirige al panel principal y registra el acceso en la auditoría.',
    ),
    testCase(
      'CP-002',
      'Inicio de sesión con credenciales inválidas',
      'Verifica el rechazo de credenciales incorrectas y el registro del intento fallido.',
      'El usuario está registrado y activo.',
      [
        'Abrir la pantalla de inicio de sesión.',
        'Ingresar un correo registrado y una contraseña incorrecta.',
        'Pulsar «Iniciar sesión».',
      ],
      'Se muestra un mensaje genérico de error y el intento fallido queda registrado.',
    ),
    testCase(
      'CP-003',
      'Bloqueo de cuenta tras tres intentos fallidos',
      'Verifica el bloqueo temporal de la cuenta tras tres intentos consecutivos fallidos.',
      'El usuario está registrado y acumula dos intentos fallidos previos.',
      [
        'Ingresar una contraseña incorrecta por tercera vez.',
        'Confirmar el mensaje de bloqueo.',
        'Intentar ingresar con la contraseña correcta.',
      ],
      'La cuenta se bloquea temporalmente y se rechaza el acceso incluso con la contraseña correcta.',
    ),
    testCase(
      'CP-004',
      'Reserva de cita en un horario disponible',
      'Registra una cita médica en un horario libre de la agenda del especialista.',
      'El paciente ha iniciado sesión; el especialista tiene horarios disponibles.',
      [
        'Seleccionar la especialidad y el especialista.',
        'Elegir un horario libre.',
        'Confirmar la reserva.',
      ],
      'La cita se crea en estado confirmado y aparece en la agenda del paciente y del especialista.',
    ),
    testCase(
      'CP-005',
      'Reserva de cita con solapamiento de horario',
      'Verifica que el sistema impide reservar un horario ya ocupado.',
      'El especialista tiene una cita confirmada en el horario seleccionado.',
      ['Seleccionar el especialista y el horario ocupado.', 'Confirmar la reserva.'],
      'El sistema rechaza la reserva e informa que el horario no está disponible.',
    ),
    testCase(
      'CP-006',
      'Cancelación de cita con anticipación',
      'Verifica la cancelación de una cita confirmada dentro del plazo permitido.',
      'El paciente tiene una cita confirmada con más de 24 horas de anticipación.',
      [
        'Abrir el detalle de la cita.',
        'Pulsar «Cancelar cita».',
        'Confirmar la cancelación.',
      ],
      'La cita pasa a estado cancelada y el horario vuelve a estar disponible.',
    ),
    testCase(
      'CP-007',
      'Reprogramación de una cita existente',
      'Verifica el cambio de fecha u hora de una cita confirmada.',
      'El paciente tiene una cita confirmada y existe un nuevo horario disponible.',
      [
        'Abrir el detalle de la cita.',
        'Seleccionar «Reprogramar».',
        'Elegir el nuevo horario y confirmar.',
      ],
      'La cita conserva su identificador, actualiza el horario y notifica al paciente.',
    ),
    testCase(
      'CP-008',
      'Envío de recordatorio 24 horas antes',
      'Verifica el envío automático del recordatorio un día antes de la cita.',
      'Existe una cita confirmada programada para las próximas 24 horas.',
      [
        'Ejecutar el proceso programado de recordatorios.',
        'Revisar la bandeja del paciente.',
      ],
      'Se envía un correo de recordatorio con la fecha, la hora y el especialista de la cita.',
    ),
    testCase(
      'CP-009',
      'Confirmación de cita por correo electrónico',
      'Verifica el envío de la confirmación inmediata al reservar una cita.',
      'El paciente tiene un correo válido registrado.',
      ['Reservar una cita en un horario disponible.', 'Revisar la bandeja del paciente.'],
      'El paciente recibe un correo de confirmación con el código de la cita.',
    ),
    testCase(
      'CP-010',
      'Cancelación del recordatorio al cancelar la cita',
      'Verifica que no se envíen recordatorios de citas canceladas.',
      'El paciente cancela una cita que tenía un recordatorio programado.',
      [
        'Cancelar la cita antes de la ejecución de recordatorios.',
        'Ejecutar el proceso programado.',
      ],
      'No se envía el recordatorio y el envío programado queda anulado.',
    ),
  ];
  artifacts.push(...testCases);

  const requirements: RequirementArtifact[] = [
    requirement('RF-001', 'Autenticación de usuarios registrados', 'El sistema debe autenticar a los usuarios registrados mediante correo y contraseña.'),
    requirement('RF-002', 'Bloqueo temporal de cuentas', 'El sistema debe bloquear temporalmente una cuenta tras tres intentos fallidos consecutivos.'),
    requirement('RF-003', 'Registro de sesiones', 'El sistema debe registrar la fecha, la hora y el resultado de cada intento de acceso.'),
    requirement('RF-004', 'Reserva de citas', 'El sistema debe permitir reservar una cita en un horario disponible del especialista.'),
    requirement('RF-005', 'Validación de disponibilidad', 'El sistema debe validar la disponibilidad del horario antes de confirmar una cita.'),
    requirement('RF-006', 'Prevención de solapamientos', 'El sistema debe impedir reservas que solapen horarios ya ocupados.'),
    requirement('RF-007', 'Cancelación de citas', 'El sistema debe permitir cancelar citas confirmadas dentro del plazo establecido.'),
    requirement('RF-008', 'Reprogramación de citas', 'El sistema debe permitir reprogramar citas confirmadas conservando su identificador.'),
    requirement('RF-009', 'Disponibilidad de horarios', 'El sistema debe liberar el horario cuando una cita se cancela o se reprograma.'),
    requirement('RF-010', 'Recordatorios automáticos', 'El sistema debe enviar un recordatorio automático 24 horas antes de la cita.'),
    requirement('RF-011', 'Confirmación por correo', 'El sistema debe enviar un correo de confirmación con el código de la cita reservada.'),
    requirement('RF-012', 'Notificaciones de cambios', 'El sistema debe notificar al paciente cualquier cambio en el estado de su cita.'),
    requirement('RF-013', 'Anulación de recordatorios', 'El sistema debe anular el recordatorio cuando la cita se cancela.'),
    requirement('RF-014', 'Auditoría de accesos', 'El sistema debe mantener un registro de auditoría de accesos e intentos fallidos.'),
    requirement('RF-015', 'Historial de citas', 'El sistema debe permitir consultar el historial de citas del paciente.'),
  ];
  artifacts.push(...requirements);

  const stories: StoryArtifact[] = [
    story(
      'HU-001',
      'Inicio de sesión seguro',
      'Como paciente registrado quiero iniciar sesión de forma segura para acceder a mi agenda de citas.',
      [
        'El acceso con credenciales válidas redirige al panel principal.',
        'Las credenciales inválidas muestran un mensaje genérico.',
        'Los intentos de acceso quedan registrados.',
      ],
    ),
    story(
      'HU-002',
      'Protección de la cuenta',
      'Como paciente quiero que mi cuenta se proteja ante intentos de acceso sospechosos.',
      [
        'La cuenta se bloquea tras tres intentos fallidos.',
        'El bloqueo es temporal y se notifica al usuario.',
        'El desbloqueo no requiere intervención del paciente.',
      ],
    ),
    story(
      'HU-003',
      'Reserva de citas',
      'Como paciente quiero reservar una cita con un especialista en un horario disponible.',
      [
        'La cita se confirma y aparece en la agenda.',
        'No se permiten reservas con horarios solapados.',
        'El paciente recibe la confirmación de la cita.',
      ],
    ),
    story(
      'HU-004',
      'Gestión de la agenda',
      'Como paciente quiero gestionar mis citas para cancelarlas o reprogramarlas según mi disponibilidad.',
      [
        'La cancelación libera el horario del especialista.',
        'La reprogramación conserva el identificador de la cita.',
        'El historial refleja cada cambio de estado.',
      ],
    ),
    story(
      'HU-005',
      'Recordatorios de citas',
      'Como paciente quiero recibir recordatorios antes de mis citas para no olvidarlas.',
      [
        'El recordatorio se envía 24 horas antes de la cita.',
        'El recordatorio incluye fecha, hora y especialista.',
        'No se envían recordatorios de citas canceladas.',
      ],
    ),
    story(
      'HU-006',
      'Notificaciones confiables',
      'Como paciente quiero recibir notificaciones por correo cuando mi cita cambie de estado.',
      [
        'El correo de confirmación incluye el código de la cita.',
        'Los cambios de estado generan una notificación.',
        'Los correos se envían a la dirección registrada.',
      ],
    ),
    story(
      'HU-007',
      'Historial de citas',
      'Como paciente quiero consultar el historial de mis citas para revisar mi atención médica.',
      [
        'El historial muestra todas las citas del paciente.',
        'El historial incluye estado y especialista.',
        'El historial se actualiza tras cada cambio.',
      ],
    ),
    story(
      'HU-008',
      'Seguridad y auditoría',
      'Como administrador quiero auditar los accesos al sistema para detectar comportamientos anómalos.',
      [
        'Todos los accesos quedan registrados.',
        'Los registros incluyen fecha, hora y resultado.',
        'Los registros son consultables por el administrador.',
      ],
    ),
  ];
  artifacts.push(...stories);

  const relations: Relation[] = [
    rel('DOC-001', 'CL-001', 'contiene'),
    rel('DOC-001', 'CL-002', 'contiene'),
    rel('DOC-001', 'CL-003', 'contiene'),

    rel('CL-001', 'CP-001', 'contiene'),
    rel('CL-001', 'CP-002', 'contiene'),
    rel('CL-001', 'CP-003', 'contiene'),
    rel('CL-002', 'CP-004', 'contiene'),
    rel('CL-002', 'CP-005', 'contiene'),
    rel('CL-002', 'CP-006', 'contiene'),
    rel('CL-002', 'CP-007', 'contiene'),
    rel('CL-003', 'CP-008', 'contiene'),
    rel('CL-003', 'CP-009', 'contiene'),
    rel('CL-003', 'CP-010', 'contiene'),

    rel('CP-001', 'RF-001', 'verifica'),
    rel('CP-001', 'RF-003', 'verifica'),
    rel('CP-002', 'RF-001', 'verifica'),
    rel('CP-002', 'RF-014', 'verifica'),
    rel('CP-003', 'RF-002', 'verifica'),
    rel('CP-003', 'RF-014', 'verifica'),
    rel('CP-004', 'RF-004', 'verifica'),
    rel('CP-004', 'RF-005', 'verifica'),
    rel('CP-004', 'RF-011', 'verifica'),
    rel('CP-005', 'RF-005', 'verifica'),
    rel('CP-005', 'RF-006', 'verifica'),
    // Huecos intencionales del escenario base (diagnóstico): CP-006 no verifica
    // ningún RF y RF-015 no recibe casos de prueba.
    rel('CP-007', 'RF-008', 'verifica'),
    rel('CP-007', 'RF-009', 'verifica'),
    rel('CP-008', 'RF-010', 'verifica'),
    rel('CP-008', 'RF-012', 'verifica'),
    rel('CP-009', 'RF-011', 'verifica'),
    rel('CP-009', 'RF-012', 'verifica'),
    rel('CP-010', 'RF-010', 'verifica'),
    rel('CP-010', 'RF-013', 'verifica'),

    rel('RF-001', 'HU-001', 'deriva'),
    rel('RF-002', 'HU-001', 'deriva'),
    rel('RF-002', 'HU-002', 'deriva'),
    rel('RF-003', 'HU-001', 'deriva'),
    rel('RF-004', 'HU-003', 'deriva'),
    rel('RF-005', 'HU-003', 'deriva'),
    rel('RF-005', 'HU-004', 'deriva'),
    rel('RF-006', 'HU-003', 'deriva'),
    rel('RF-007', 'HU-004', 'deriva'),
    rel('RF-008', 'HU-004', 'deriva'),
    rel('RF-009', 'HU-004', 'deriva'),
    rel('RF-009', 'HU-007', 'deriva'),
    rel('RF-010', 'HU-005', 'deriva'),
    rel('RF-011', 'HU-003', 'deriva'),
    rel('RF-011', 'HU-006', 'deriva'),
    // Huecos intencionales: RF-012 sin historia de origen y HU-008 sin RF entrante.
    rel('RF-013', 'HU-005', 'deriva'),
    rel('RF-013', 'HU-006', 'deriva'),
    rel('RF-014', 'HU-002', 'deriva'),
    rel('RF-015', 'HU-007', 'deriva'),
  ];

  return {
    key: 'base',
    title: 'Escenario base',
    description: 'Documento con 3 clusters, 10 casos de prueba, 15 RF y 8 HU.',
    rootId,
    artifacts,
    relations,
  };
}

export function buildBaseCompleteDataset(): Dataset {
  const base = buildBaseDataset();
  return {
    ...base,
    key: 'base-completa',
    title: 'Escenario base completo',
    description:
      'El mismo escenario base sin huecos: todos los artefactos tienen las relaciones esperadas, para comparar el diagnóstico.',
    relations: [
      ...base.relations,
      rel('CP-006', 'RF-007', 'verifica'),
      rel('CP-006', 'RF-009', 'verifica'),
      rel('CP-007', 'RF-015', 'verifica'),
      rel('RF-003', 'HU-008', 'deriva'),
      rel('RF-012', 'HU-005', 'deriva'),
      rel('RF-012', 'HU-006', 'deriva'),
      rel('RF-014', 'HU-008', 'deriva'),
    ],
  };
}

export function buildLargeDataset(): Dataset {
  const rootId = 'DOC-100';
  const artifacts: Artifact[] = [];
  const relations: Relation[] = [];
  const themes = [
    'Autenticación',
    'Pacientes',
    'Agenda clínica',
    'Historia clínica',
    'Recetas',
    'Laboratorio',
    'Facturación',
    'Reportes',
    'Notificaciones',
    'Telemedicina',
    'Inventario',
    'Configuración',
  ];
  const sizes = [10, 9, 11, 8, 40, 10, 9, 11, 10, 8, 12, 10];

  artifacts.push({
    id: rootId,
    type: 'document',
    name: 'Especificación consolidada — Plataforma de telemedicina (escenario grande)',
    description:
      'Documento extendido utilizado para evaluar agrupación visual, carga progresiva y rendimiento con un volumen mayor de artefactos.',
    docType: 'PDF · Especificación consolidada',
    processedAt: '2026-12-02 16:18',
  });

  const cpIds: string[] = [];
  let cpCounter = 100;

  sizes.forEach((size, ci) => {
    const theme = themes[ci];
    const clusterId = `CL-${101 + ci}`;
    artifacts.push({
      id: clusterId,
      type: 'cluster',
      name: `Módulo de ${theme.toLowerCase()}`,
      description: `Cluster semántico ${ci + 1} del escenario grande, dedicado al módulo de ${theme.toLowerCase()}.`,
      grouping: `Similitud semántica con embeddings · cohesión ${(0.82 + (ci % 5) * 0.02).toFixed(2)}`,
    });
    relations.push(rel(rootId, clusterId, 'contiene'));

    for (let i = 0; i < size; i += 1) {
      cpCounter += 1;
      const id = `CP-${cpCounter}`;
      artifacts.push({
        id,
        type: 'testcase',
        name: `Validación de ${theme.toLowerCase()} — escenario ${i + 1}`,
        description: `Caso de prueba generado para el módulo de ${theme.toLowerCase()} (${clusterId}).`,
        preconditions:
          'El usuario ha iniciado sesión y el módulo se encuentra disponible en el entorno de pruebas.',
        steps: [
          `Acceder al módulo de ${theme.toLowerCase()}.`,
          `Ejecutar la acción del escenario ${i + 1}.`,
          'Verificar el resultado obtenido.',
        ],
        expectedResult: `El sistema responde correctamente al escenario ${i + 1} del módulo de ${theme.toLowerCase()}.`,
      });
      relations.push(rel(clusterId, id, 'contiene'));
      cpIds.push(id);
    }
  });

  for (let j = 0; j < 60; j += 1) {
    const id = `RF-${101 + j}`;
    const theme = themes[j % themes.length];
    artifacts.push({
      id,
      type: 'requirement',
      name: `${theme} — regla de negocio ${j + 1}`,
      description: `El sistema debe cumplir la regla de negocio ${j + 1} asociada al módulo de ${theme.toLowerCase()}.`,
    });
  }

  for (let j = 0; j < 30; j += 1) {
    const id = `HU-${101 + j}`;
    const theme = themes[j % themes.length];
    artifacts.push(
      story(
        id,
        `Necesidad de ${theme.toLowerCase()} — escenario ${j + 1}`,
        `Como usuario de la plataforma quiero cubrir la necesidad ${j + 1} del módulo de ${theme.toLowerCase()} para completar mi flujo de trabajo.`,
        [
          `La necesidad ${j + 1} queda cubierta por el módulo.`,
          'Los datos se conservan tras la operación.',
          'El sistema informa el resultado al usuario.',
        ],
      ),
    );
  }

  cpIds.forEach((cpId, g) => {
    const rfA = `RF-${101 + (g % 60)}`;
    relations.push(rel(cpId, rfA, 'verifica'));
    if (g % 3 === 0) {
      const rfB = `RF-${101 + ((g * 7 + 11) % 60)}`;
      if (rfB !== rfA) relations.push(rel(cpId, rfB, 'verifica'));
    }
  });

  for (let j = 0; j < 60; j += 1) {
    const rfId = `RF-${101 + j}`;
    const huA = `HU-${101 + (j % 30)}`;
    relations.push(rel(rfId, huA, 'deriva'));
    if (j % 2 === 0) {
      const huB = `HU-${101 + ((j * 7 + 3) % 30)}`;
      if (huB !== huA) relations.push(rel(rfId, huB, 'deriva'));
    }
  }

  return {
    key: 'grande',
    title: 'Escenario grande',
    description: `${sizes.reduce((a, b) => a + b, 0)} casos de prueba, 60 RF y 30 HU para probar agrupación y rendimiento.`,
    rootId,
    artifacts,
    relations,
  };
}

export interface ScenarioDef {
  key: 'base' | 'base-completa' | 'grande';
  label: string;
  short: string;
  build: () => Dataset;
}

export const SCENARIOS: ScenarioDef[] = [
  { key: 'base', label: 'Escenario base', short: '10 CP', build: buildBaseDataset },
  {
    key: 'base-completa',
    label: 'Base completa',
    short: 'sin huecos',
    build: buildBaseCompleteDataset,
  },
  { key: 'grande', label: 'Escenario grande', short: '148 CP', build: buildLargeDataset },
];

export function buildDataset(key: string): Dataset {
  const scenario = SCENARIOS.find((s) => s.key === key) ?? SCENARIOS[0];
  return scenario.build();
}
