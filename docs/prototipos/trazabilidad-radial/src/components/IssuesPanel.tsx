import { ARTIFACT_META, type TraceGap } from '../types';

interface IssuesPanelProps {
  gaps: TraceGap[];
  onClose: () => void;
  onSelect: (artifactId: string) => void;
}

/** Panel de diagnóstico: artefactos con relaciones esperadas ausentes. */
export default function IssuesPanel({ gaps, onClose, onSelect }: IssuesPanelProps) {
  const groups = new Map<string, TraceGap[]>();
  for (const gap of gaps) {
    const list = groups.get(gap.label);
    if (list) list.push(gap);
    else groups.set(gap.label, [gap]);
  }

  return (
    <aside className="drawer issues-panel" aria-label="Diagnóstico de trazabilidad">
      <div className="drawer-scroll">
        <div className="drawer-head">
          <span className="drawer-badge issues-badge">
            <span aria-hidden="true">⚠</span>
            Diagnóstico
          </span>
          <button
            type="button"
            className="drawer-close"
            aria-label="Cerrar diagnóstico"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <h2 className="drawer-title">Huecos de trazabilidad</h2>
        <p className="drawer-description">
          {gaps.length === 0
            ? 'No se detectaron huecos: todos los artefactos tienen las relaciones esperadas entre niveles.'
            : `Se detectaron ${gaps.length} artefactos con relaciones faltantes. Selecciona uno para llevarlo al centro del grafo.`}
        </p>

        {gaps.length === 0 ? (
          <div className="issues-empty">✓ Trazabilidad completa</div>
        ) : (
          [...groups.entries()].map(([label, list]) => {
            const meta = ARTIFACT_META[list[0].artifact.type];
            return (
              <div className="related-group" key={label}>
                <div className="related-title">
                  <span className="related-dot" style={{ background: meta.strong }} />
                  {label}
                  <span className="related-count">{list.length}</span>
                </div>
                <div className="related-list">
                  {list.map((gap) => (
                    <button
                      type="button"
                      key={gap.artifact.id}
                      className="related-chip"
                      title={gap.artifact.name}
                      onClick={() => onSelect(gap.artifact.id)}
                    >
                      <span
                        className="related-icon"
                        style={{ color: meta.strong, background: meta.soft }}
                        aria-hidden="true"
                      >
                        {meta.icon}
                      </span>
                      <span className="related-id">{gap.artifact.id}</span>
                      <span className="related-name">{gap.artifact.name}</span>
                      <span className="related-arrow">→</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })
        )}

        <p className="issues-note">
          En el producto este diagnóstico se calcula en el backend con una
          consulta agregada por tipo (anti-join sobre relaciones) y viaja como
          resumen + lista; aquí se deriva del índice local. Ver README: «Datos
          en un servicio real».
        </p>
      </div>
    </aside>
  );
}
