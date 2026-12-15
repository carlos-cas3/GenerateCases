import { ARTIFACT_META } from '../types';
import type {
  Artifact,
  ArtifactType,
  Dataset,
  NeighborLink,
  Relation,
  SearchHit,
  TraceGap,
} from '../types';

export interface ArtifactSummary {
  count: number;
  unit: string;
}

interface SearchEntry {
  artifact: Artifact;
  idNorm: string;
  nameNorm: string;
  descNorm: string;
  path: Artifact[];
}

const CHILD_TYPE: Partial<Record<ArtifactType, ArtifactType>> = {
  document: 'cluster',
  cluster: 'testcase',
  testcase: 'requirement',
  requirement: 'story',
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

function cloneWith<T extends Artifact>(artifact: T): T {
  return { ...artifact };
}

export class TraceabilityRepository {
  readonly dataset: Dataset;
  readonly rootId: string;

  private readonly artifacts = new Map<string, Artifact>();
  private readonly bySource = new Map<string, Relation[]>();
  private readonly byTarget = new Map<string, Relation[]>();
  private readonly neighborCache = new Map<string, NeighborLink[]>();
  private readonly pathCache = new Map<string, Artifact[]>();
  private readonly summaryCache = new Map<string, ArtifactSummary | null>();
  private readonly searchIndex: SearchEntry[];
  private readonly gaps: TraceGap[];
  private readonly gapIndex = new Map<string, TraceGap[]>();

  constructor(dataset: Dataset) {
    this.dataset = dataset;
    this.rootId = dataset.rootId;

    for (const artifact of dataset.artifacts) {
      this.artifacts.set(artifact.id, artifact);
    }
    for (const relation of dataset.relations) {
      const sources = this.bySource.get(relation.source);
      if (sources) sources.push(relation);
      else this.bySource.set(relation.source, [relation]);

      const targets = this.byTarget.get(relation.target);
      if (targets) targets.push(relation);
      else this.byTarget.set(relation.target, [relation]);
    }

    this.searchIndex = dataset.artifacts.map((artifact) => ({
      artifact,
      idNorm: normalize(artifact.id),
      nameNorm: normalize(artifact.name),
      descNorm: normalize(artifact.description),
      path: this.getPath(artifact.id),
    }));

    this.gaps = this.computeGaps();
    for (const gap of this.gaps) {
      const list = this.gapIndex.get(gap.artifact.id);
      if (list) list.push(gap);
      else this.gapIndex.set(gap.artifact.id, [gap]);
    }
  }

  get root(): Artifact {
    return this.artifacts.get(this.rootId) ?? this.dataset.artifacts[0];
  }

  getArtifactSync(id: string): Artifact | undefined {
    return this.artifacts.get(id);
  }

  /** Huecos de trazabilidad del dataset (diagnóstico completo). */
  getGaps(): TraceGap[] {
    return this.gaps;
  }

  /** ¿El artefacto tiene alguna relación esperada ausente? */
  hasGap(id: string): boolean {
    return this.gapIndex.has(id);
  }

  /** Comprueba si un artefacto es hijo directo de otro (relación hacia el siguiente nivel). */
  isDirectChild(parentId: string, childId: string): boolean {
    return (this.bySource.get(parentId) ?? []).some((relation) => relation.target === childId);
  }

  async getArtifact(id: string): Promise<Artifact | undefined> {
    await sleep(60);
    return this.artifacts.get(id);
  }

  /** Carga progresiva: solo se consultan las relaciones directas del nodo. */
  async getNeighbors(id: string): Promise<NeighborLink[]> {
    const cached = this.neighborCache.get(id);
    if (cached) return cached;

    await sleep(90 + Math.random() * 80);

    const links: NeighborLink[] = [];
    const seen = new Set<string>();

    for (const relation of this.bySource.get(id) ?? []) {
      const artifact = this.artifacts.get(relation.target);
      if (!artifact || artifact.id === id || seen.has(artifact.id)) continue;
      seen.add(artifact.id);
      links.push({ artifact, direction: 'down', relation });
    }
    for (const relation of this.byTarget.get(id) ?? []) {
      const artifact = this.artifacts.get(relation.source);
      if (!artifact || artifact.id === id || seen.has(artifact.id)) continue;
      seen.add(artifact.id);
      links.push({ artifact, direction: 'up', relation });
    }

    const level = (artifact: Artifact) => this.levelOf(artifact.type);
    links.sort((a, b) => {
      if (a.direction !== b.direction) return a.direction === 'down' ? -1 : 1;
      const byLevel = level(a.artifact) - level(b.artifact);
      if (byLevel !== 0) return byLevel;
      return a.artifact.id.localeCompare(b.artifact.id);
    });

    const frozen = links.map((link) => ({ ...link, artifact: cloneWith(link.artifact) }));
    this.neighborCache.set(id, frozen);
    return frozen;
  }

  /** Contenido extendido, simulado con una carga diferida. */
  async getFullContent(id: string): Promise<string> {
    const artifact = this.artifacts.get(id);
    if (!artifact) return '';
    await sleep(320 + Math.random() * 180);

    const related = (type: ArtifactType) =>
      this.neighborsSync(id)
        .filter((link) => link.artifact.type === type)
        .map((link) => link.artifact.id);

    switch (artifact.type) {
      case 'document':
        return [
          `Documento: ${artifact.name}`,
          `Identificador: ${artifact.id}`,
          `Tipo: ${artifact.docType}`,
          `Procesado: ${artifact.processedAt}`,
          `Clusters identificados: ${related('cluster').length}`,
          '',
          'Resumen del procesamiento:',
          'El documento se segmentó en secciones, se calcularon embeddings por fragmento y se agruparon los fragmentos por similitud semántica. Cada cluster se vinculó posteriormente con los casos de prueba generados y sus requisitos de origen.',
        ].join('\n');
      case 'cluster':
        return [
          `Cluster: ${artifact.name}`,
          `Identificador: ${artifact.id}`,
          `Descripción: ${artifact.description}`,
          `Agrupamiento: ${artifact.grouping}`,
          `Casos de prueba: ${related('testcase').length}`,
          '',
          'Casos contenidos:',
          ...related('testcase').map((cp) => `• ${cp}`),
        ].join('\n');
      case 'testcase':
        return [
          `Caso de prueba: ${artifact.name}`,
          `Identificador: ${artifact.id}`,
          `Descripción: ${artifact.description}`,
          '',
          'Precondiciones:',
          artifact.preconditions,
          '',
          'Pasos:',
          ...artifact.steps.map((step, index) => `${index + 1}. ${step}`),
          '',
          'Resultado esperado:',
          artifact.expectedResult,
          '',
          `Requisitos verificados: ${related('requirement').join(', ') || 'sin requisitos'}`,
        ].join('\n');
      case 'requirement':
        return [
          `Requisito funcional: ${artifact.name}`,
          `Identificador: ${artifact.id}`,
          '',
          'Descripción completa:',
          artifact.description,
          '',
          `Casos de prueba asociados: ${related('testcase').join(', ') || 'sin casos'}`,
          `Historias de origen: ${related('story').join(', ') || 'sin historias'}`,
        ].join('\n');
      case 'story':
        return [
          `Historia de usuario: ${artifact.name}`,
          `Identificador: ${artifact.id}`,
          '',
          artifact.fullText,
          '',
          `Requisitos derivados: ${related('requirement').join(', ') || 'sin requisitos'}`,
        ].join('\n');
    }
  }

  /** Búsqueda global sobre los cinco tipos de artefactos. */
  search(query: string, limit = 14): SearchHit[] {
    const q = normalize(query.trim());
    if (!q) return [];

    const scored: { entry: SearchEntry; score: number }[] = [];
    for (const entry of this.searchIndex) {
      let score = -1;
      if (entry.idNorm === q) score = 0;
      else if (entry.idNorm.startsWith(q)) score = 1;
      else if (entry.idNorm.includes(q)) score = 2;
      else if (entry.nameNorm.includes(q)) score = 3;
      else if (entry.descNorm.includes(q)) score = 4;
      if (score >= 0) scored.push({ entry, score });
    }

    scored.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      const levelDiff = this.levelOf(a.entry.artifact.type) - this.levelOf(b.entry.artifact.type);
      if (levelDiff !== 0) return levelDiff;
      return a.entry.artifact.id.localeCompare(b.entry.artifact.id);
    });

    return scored.slice(0, limit).map(({ entry }) => {
      const path = this.getPath(entry.artifact.id);
      return { artifact: entry.artifact, path: path.length ? path : entry.path };
    });
  }

  /** Ruta de trazabilidad desde el documento hasta el artefacto. */
  getPath(id: string): Artifact[] {
    const cached = this.pathCache.get(id);
    if (cached) return cached;

    const start = this.artifacts.get(id);
    if (!start) return [];

    const queue: string[] = [id];
    const previous = new Map<string, string | null>([[id, null]]);
    let found: string | null = null;

    while (queue.length > 0) {
      const current = queue.shift() as string;
      const artifact = this.artifacts.get(current);
      if (artifact?.type === 'document') {
        found = current;
        break;
      }
      for (const relation of this.byTarget.get(current) ?? []) {
        if (!previous.has(relation.source)) {
          previous.set(relation.source, current);
          queue.push(relation.source);
        }
      }
    }

    const path: Artifact[] = [];
    if (found) {
      let cursor: string | null = found;
      while (cursor) {
        const artifact = this.artifacts.get(cursor);
        if (artifact) path.push(artifact);
        cursor = previous.get(cursor) ?? null;
      }
    }

    const result = path.length ? path : [start];
    this.pathCache.set(id, result);
    return result;
  }

  /** Cantidad de hijos directos del tipo que corresponde al nivel siguiente. */
  summaryFor(id: string): ArtifactSummary | null {
    if (this.summaryCache.has(id)) return this.summaryCache.get(id) ?? null;

    const artifact = this.artifacts.get(id);
    if (!artifact) return null;
    const childType = CHILD_TYPE[artifact.type];
    if (!childType) {
      this.summaryCache.set(id, null);
      return null;
    }
    const count = this.neighborsSync(id).filter((link) => link.artifact.type === childType).length;
    const summary: ArtifactSummary = { count, unit: this.unitFor(childType) };
    this.summaryCache.set(id, summary);
    return summary;
  }

  private unitFor(type: ArtifactType): string {
    switch (type) {
      case 'cluster':
        return 'clusters';
      case 'testcase':
        return 'casos';
      case 'requirement':
        return 'RF';
      case 'story':
        return 'HU';
      default:
        return 'elementos';
    }
  }

  private neighborsSync(id: string): NeighborLink[] {
    const cached = this.neighborCache.get(id);
    if (cached) return cached;

    const links: NeighborLink[] = [];
    const seen = new Set<string>();
    for (const relation of this.bySource.get(id) ?? []) {
      const artifact = this.artifacts.get(relation.target);
      if (!artifact || artifact.id === id || seen.has(artifact.id)) continue;
      seen.add(artifact.id);
      links.push({ artifact, direction: 'down', relation });
    }
    for (const relation of this.byTarget.get(id) ?? []) {
      const artifact = this.artifacts.get(relation.source);
      if (!artifact || artifact.id === id || seen.has(artifact.id)) continue;
      seen.add(artifact.id);
      links.push({ artifact, direction: 'up', relation });
    }
    return links;
  }

  private levelOf(type: ArtifactType): number {
    return { document: 0, cluster: 1, testcase: 2, requirement: 3, story: 4 }[type];
  }

  /**
   * Diagnóstico de huecos: cada nivel debe enlazar con el siguiente
   * (documento→clusters→casos→RF→HU) y el inferior debe tener origen
   * (RF con casos que lo verifiquen, HU con RF que deriven). Además detecta
   * artefactos aislados. Se calcula una sola vez por dataset.
   */
  private computeGaps(): TraceGap[] {
    const gaps: TraceGap[] = [];
    const out = (id: string) => this.bySource.get(id) ?? [];
    const incoming = (id: string) => this.byTarget.get(id) ?? [];

    for (const artifact of this.artifacts.values()) {
      const linksOut = out(artifact.id);
      const linksIn = incoming(artifact.id);
      const push = (code: string, label: string) => gaps.push({ artifact, code, label });

      if (linksOut.length === 0 && linksIn.length === 0) {
        push('aislado', `${ARTIFACT_META[artifact.type].label} sin ninguna relación`);
        continue;
      }

      switch (artifact.type) {
        case 'document':
          if (!linksOut.some((relation) => relation.kind === 'contiene')) {
            push('doc-sin-clusters', 'Documento sin clusters');
          }
          break;
        case 'cluster':
          if (!linksOut.some((relation) => relation.kind === 'contiene')) {
            push('cluster-sin-casos', 'Cluster sin casos de prueba');
          }
          if (!linksIn.some((relation) => relation.kind === 'contiene')) {
            push('cluster-suelto', 'Cluster fuera del documento');
          }
          break;
        case 'testcase':
          if (!linksOut.some((relation) => relation.kind === 'verifica')) {
            push('cp-sin-rf', 'Caso de prueba sin RF que verifique');
          }
          if (!linksIn.some((relation) => relation.kind === 'contiene')) {
            push('cp-sin-cluster', 'Caso de prueba sin cluster');
          }
          break;
        case 'requirement':
          if (!linksIn.some((relation) => relation.kind === 'verifica')) {
            push('rf-sin-casos', 'Requisito sin casos de prueba');
          }
          if (!linksOut.some((relation) => relation.kind === 'deriva')) {
            push('rf-sin-hu', 'Requisito sin historia de origen');
          }
          break;
        case 'story':
          if (!linksIn.some((relation) => relation.kind === 'deriva')) {
            push('hu-sin-rf', 'Historia sin requisitos derivados');
          }
          break;
      }
    }

    return gaps;
  }
}
