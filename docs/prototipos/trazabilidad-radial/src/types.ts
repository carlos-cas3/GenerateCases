export type ArtifactType = 'document' | 'cluster' | 'testcase' | 'requirement' | 'story';

export interface ArtifactMeta {
  label: string;
  plural: string;
  unit: string;
  pluralShort: string;
  ringLabel: string;
  icon: string;
  color: string;
  soft: string;
  /** Variante oscura del color para texto sobre fondos claros. */
  strong: string;
  level: number;
}

export const ARTIFACT_META: Record<ArtifactType, ArtifactMeta> = {
  document: {
    label: 'Documento',
    plural: 'Documentos',
    unit: 'clusters',
    pluralShort: 'documentos',
    ringLabel: 'Documento',
    icon: 'DOC',
    color: '#3b82f6',
    soft: 'rgba(59, 130, 246, 0.12)',
    strong: '#1d4ed8',
    level: 0,
  },
  cluster: {
    label: 'Cluster semántico',
    plural: 'Clusters',
    unit: 'casos',
    pluralShort: 'clusters',
    ringLabel: 'Clusters',
    icon: 'CL',
    color: '#8b5cf6',
    soft: 'rgba(139, 92, 246, 0.12)',
    strong: '#6d28d9',
    level: 1,
  },
  testcase: {
    label: 'Caso de prueba',
    plural: 'Casos de prueba',
    unit: 'RF',
    pluralShort: 'casos',
    ringLabel: 'Casos',
    icon: 'CP',
    color: '#10b981',
    soft: 'rgba(16, 185, 129, 0.12)',
    strong: '#047857',
    level: 2,
  },
  requirement: {
    label: 'Requisito funcional',
    plural: 'Requisitos funcionales',
    unit: 'HU',
    pluralShort: 'requisitos',
    ringLabel: 'Requisitos',
    icon: 'RF',
    color: '#f59e0b',
    soft: 'rgba(245, 158, 11, 0.12)',
    strong: '#b45309',
    level: 3,
  },
  story: {
    label: 'Historia de usuario',
    plural: 'Historias de usuario',
    unit: 'RF',
    pluralShort: 'historias',
    ringLabel: 'Historias',
    icon: 'HU',
    color: '#ec4899',
    soft: 'rgba(236, 72, 153, 0.12)',
    strong: '#be123c',
    level: 4,
  },
};

export interface ArtifactCommon {
  id: string;
  type: ArtifactType;
  name: string;
  description: string;
}

export interface DocumentArtifact extends ArtifactCommon {
  type: 'document';
  docType: string;
  processedAt: string;
}

export interface ClusterArtifact extends ArtifactCommon {
  type: 'cluster';
  grouping: string;
}

export interface TestCaseArtifact extends ArtifactCommon {
  type: 'testcase';
  preconditions: string;
  steps: string[];
  expectedResult: string;
}

export interface RequirementArtifact extends ArtifactCommon {
  type: 'requirement';
}

export interface StoryArtifact extends ArtifactCommon {
  type: 'story';
  acceptanceCriteria: string[];
  fullText: string;
}

export type Artifact =
  | DocumentArtifact
  | ClusterArtifact
  | TestCaseArtifact
  | RequirementArtifact
  | StoryArtifact;

export type RelationKind = 'contiene' | 'verifica' | 'deriva';

export interface Relation {
  source: string;
  target: string;
  kind: RelationKind;
}

export const RELATION_LABEL: Record<RelationKind, string> = {
  contiene: 'contiene',
  verifica: 'verifica',
  deriva: 'deriva de',
};

export interface NeighborLink {
  artifact: Artifact;
  direction: 'down' | 'up';
  relation: Relation;
}

export interface SearchHit {
  artifact: Artifact;
  path: Artifact[];
}

export interface Dataset {
  key: string;
  title: string;
  description: string;
  rootId: string;
  artifacts: Artifact[];
  relations: Relation[];
}

/** Hueco de trazabilidad detectado en el diagnóstico (relación esperada ausente). */
export interface TraceGap {
  artifact: Artifact;
  code: string;
  label: string;
}
