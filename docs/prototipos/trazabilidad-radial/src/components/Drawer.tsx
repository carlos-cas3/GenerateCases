import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ARTIFACT_META,
  type Artifact,
  type ArtifactType,
  type NeighborLink,
  RELATION_LABEL,
} from '../types';
import type { TraceabilityRepository } from '../data/repository';

interface DrawerProps {
  artifact: Artifact;
  repo: TraceabilityRepository;
  onClose: () => void;
  onNavigate: (artifactId: string) => void;
  onPathSelect: (artifactId: string) => void;
}

interface SectionDef {
  type: ArtifactType;
  direction: 'up' | 'down';
  label: string;
}

const SECTIONS: Record<ArtifactType, SectionDef[]> = {
  document: [{ type: 'cluster', direction: 'down', label: 'Clusters identificados' }],
  cluster: [
    { type: 'testcase', direction: 'down', label: 'Casos de prueba del cluster' },
    { type: 'document', direction: 'up', label: 'Documento de origen' },
  ],
  testcase: [
    { type: 'requirement', direction: 'down', label: 'Requisitos funcionales asociados' },
    { type: 'cluster', direction: 'up', label: 'Cluster de origen' },
  ],
  requirement: [
    { type: 'testcase', direction: 'up', label: 'Casos de prueba asociados' },
    { type: 'story', direction: 'down', label: 'Historias de usuario de origen' },
  ],
  story: [
    { type: 'requirement', direction: 'up', label: 'Requisitos funcionales derivados' },
  ],
};

const shortName = (name: string) => (name.length > 46 ? `${name.slice(0, 45)}…` : name);

export default function Drawer({
  artifact,
  repo,
  onClose,
  onNavigate,
  onPathSelect,
}: DrawerProps) {
  const meta = ARTIFACT_META[artifact.type];
  const summary = repo.summaryFor(artifact.id);
  const path = useMemo(() => repo.getPath(artifact.id), [artifact.id, repo]);

  const [copied, setCopied] = useState(false);
  const [neighbors, setNeighbors] = useState<NeighborLink[] | null>(null);
  const [fullOpen, setFullOpen] = useState(false);
  const [fullContent, setFullContent] = useState<string | null>(null);
  const [fullLoading, setFullLoading] = useState(false);
  const artifactIdRef = useRef(artifact.id);
  artifactIdRef.current = artifact.id;

  useEffect(() => {
    setCopied(false);
    setNeighbors(null);
    setFullOpen(false);
    setFullContent(null);
    setFullLoading(false);
  }, [artifact.id]);

  useEffect(() => {
    let cancelled = false;
    repo.getNeighbors(artifact.id).then((links) => {
      if (!cancelled) setNeighbors(links);
    });
    return () => {
      cancelled = true;
    };
  }, [artifact.id, repo]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1700);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(artifact.id);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = artifact.id;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopied(true);
  };

  const toggleFullContent = async () => {
    if (fullOpen) {
      setFullOpen(false);
      return;
    }
    setFullOpen(true);
    if (fullContent !== null || fullLoading) return;
    const requestedId = artifact.id;
    setFullLoading(true);
    const text = await repo.getFullContent(requestedId);
    if (artifactIdRef.current !== requestedId) return;
    setFullContent(text);
    setFullLoading(false);
  };

  const sections = useMemo(() => {
    if (!neighbors) return [];
    return SECTIONS[artifact.type]
      .map((section) => ({
        ...section,
        items: neighbors.filter(
          (link) => link.artifact.type === section.type && link.direction === section.direction,
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [artifact.type, neighbors]);

  const countOf = (type: ArtifactType) =>
    neighbors ? neighbors.filter((link) => link.artifact.type === type).length : null;

  return (
    <aside className="drawer" aria-label={`Detalle de ${artifact.id}`} key={artifact.id}>
      <div className="drawer-scroll">
        <div className="drawer-head">
          <span
            className="drawer-badge"
            style={{ color: meta.strong, background: meta.soft, borderColor: `${meta.strong}40` }}
          >
            <span aria-hidden="true">{meta.icon}</span>
            {meta.label}
          </span>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Cerrar panel">
            ×
          </button>
        </div>

        <h2 className="drawer-title">{artifact.name}</h2>

        <div className="drawer-id-row">
          <code className="drawer-id">{artifact.id}</code>
          <button type="button" className={`copy-btn${copied ? ' copied' : ''}`} onClick={copyId}>
            {copied ? '✓ Copiado' : 'Copiar ID'}
          </button>
        </div>

        <p className="drawer-description">{artifact.description}</p>

        {artifact.type === 'document' && (
          <div className="info-grid">
            <div>
              <span className="info-label">Tipo</span>
              <span className="info-value">{artifact.docType}</span>
            </div>
            <div>
              <span className="info-label">Procesado</span>
              <span className="info-value">{artifact.processedAt}</span>
            </div>
            <div>
              <span className="info-label">Clusters</span>
              <span className="info-value">{summary?.count ?? '—'}</span>
            </div>
          </div>
        )}

        {artifact.type === 'cluster' && (
          <div className="info-grid">
            <div>
              <span className="info-label">Casos de prueba</span>
              <span className="info-value">{summary?.count ?? '—'}</span>
            </div>
            <div>
              <span className="info-label">Agrupamiento</span>
              <span className="info-value">{artifact.grouping}</span>
            </div>
          </div>
        )}

        {artifact.type === 'testcase' && (
          <>
            <div className="drawer-block">
              <h3>Precondiciones</h3>
              <p>{artifact.preconditions}</p>
            </div>
            <div className="drawer-block">
              <h3>Pasos</h3>
              <ol className="steps">
                {artifact.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
            <div className="drawer-block expected">
              <h3>Resultado esperado</h3>
              <p>{artifact.expectedResult}</p>
            </div>
          </>
        )}

        {artifact.type === 'requirement' && (
          <div className="info-grid">
            <div>
              <span className="info-label">Casos de prueba</span>
              <span className="info-value">{countOf('testcase') ?? '—'}</span>
            </div>
            <div>
              <span className="info-label">Historias de usuario</span>
              <span className="info-value">{countOf('story') ?? '—'}</span>
            </div>
          </div>
        )}

        {artifact.type === 'story' && (
          <div className="drawer-block">
            <h3>Criterios de aceptación</h3>
            <ul className="criteria">
              {artifact.acceptanceCriteria.map((criterion) => (
                <li key={criterion}>{criterion}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="drawer-block">
          <h3>Ruta de trazabilidad</h3>
          <div className="path-chips">
            {path.map((step, index) => {
              const stepMeta = ARTIFACT_META[step.type];
              return (
                <span className="path-chip-wrap" key={`${step.id}-${index}`}>
                  {index > 0 && <span className="path-arrow">→</span>}
                  <button
                    type="button"
                    className={`path-chip${step.id === artifact.id ? ' current' : ''}`}
                    onClick={() => onPathSelect(step.id)}
                    title={step.name}
                  >
                    <span
                      className="path-dot"
                      style={{ background: stepMeta.color }}
                      aria-hidden="true"
                    />
                    {step.id}
                  </button>
                </span>
              );
            })}
          </div>
        </div>

        {sections.length > 0 && (
          <div className="drawer-block related">
            <h3>Relaciones directas</h3>
            {sections.map((section) => {
              const sectionMeta = ARTIFACT_META[section.type];
              return (
                <div className="related-group" key={`${section.type}-${section.direction}`}>
                  <div className="related-title">
                    <span
                      className="related-dot"
                      style={{ background: sectionMeta.color }}
                      aria-hidden="true"
                    />
                    {section.label}
                    <span className="related-count">{section.items.length}</span>
                  </div>
                  <div className="related-list">
                    {section.items.map((link) => {
                      const linkMeta = ARTIFACT_META[link.artifact.type];
                      return (
                        <button
                          type="button"
                          key={link.artifact.id}
                          className="related-chip"
                          onClick={() => onNavigate(link.artifact.id)}
                          title={`${link.artifact.id} — ${link.artifact.name}\nRelación: ${RELATION_LABEL[link.relation.kind]}`}
                        >
                          <span
                            className="related-icon"
                            style={{ color: linkMeta.strong, background: linkMeta.soft }}
                            aria-hidden="true"
                          >
                            {linkMeta.icon}
                          </span>
                          <span className="related-id">{link.artifact.id}</span>
                          <span className="related-name">{shortName(link.artifact.name)}</span>
                          <span className="related-arrow">›</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!neighbors && (
          <div className="drawer-block">
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
          </div>
        )}

        <div className="drawer-block">
          <button type="button" className="full-toggle" onClick={toggleFullContent}>
            {fullOpen ? 'Ocultar contenido completo' : 'Ver contenido completo'}
            <span aria-hidden="true">{fullOpen ? '▴' : '▾'}</span>
          </button>
          {fullOpen && (
            <div className="full-content">
              {fullLoading ? (
                <span className="spinner small" aria-label="Cargando contenido" />
              ) : (
                <pre>{fullContent}</pre>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
