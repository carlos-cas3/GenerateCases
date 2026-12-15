import { useMemo, useState } from 'react';
import { buildDataset, SCENARIOS, type ScenarioDef } from './data/mockData';
import { TraceabilityRepository } from './data/repository';
import GraphView from './components/GraphView';
import SearchBar from './components/SearchBar';
import Drawer from "./components/Drawer";
import IssuesPanel from "./components/IssuesPanel";
import { HostNav } from "./components/HostNav";
import { type Artifact, type Dataset, type SearchHit } from './types';

interface WorkspaceProps {
  dataset: Dataset;
  scenarioKey: ScenarioDef['key'];
  onScenarioChange: (key: ScenarioDef['key']) => void;
}

function Workspace({ dataset, scenarioKey, onScenarioChange }: WorkspaceProps) {
  const repo = useMemo(() => new TraceabilityRepository(dataset), [dataset]);
  const [focusId, setFocusId] = useState(() => dataset.rootId);
  const [trail, setTrail] = useState<Artifact[]>(() => repo.getPath(dataset.rootId));
  const [drawer, setDrawer] = useState<Artifact | null>(null);
  const [issuesOpen, setIssuesOpen] = useState(false);
  const gaps = repo.getGaps();

  const focusArtifact = repo.getArtifactSync(focusId) ?? repo.root;

  const openExplore = (artifactId: string) => {
    const artifact = repo.getArtifactSync(artifactId);
    if (!artifact) return;
    const current = repo.getArtifactSync(focusId) ?? repo.root;
    setFocusId(artifact.id);
    setDrawer((previous) => (previous ? artifact : null));
    setIssuesOpen(false);
    setTrail((previous) => {
      const index = previous.findIndex((item) => item.id === artifact.id);
      if (index >= 0) return previous.slice(0, index + 1);
      if (repo.isDirectChild(current.id, artifact.id)) return [...previous, artifact];
      return repo.getPath(artifact.id);
    });
  };

  const openTrace = (artifactId: string) => {
    const artifact = repo.getArtifactSync(artifactId);
    if (!artifact) return;
    setFocusId(artifact.id);
    setDrawer((previous) => (previous ? artifact : null));
    setIssuesOpen(false);
    setTrail(repo.getPath(artifact.id));
  };

  const openSearchHit = (hit: SearchHit) => {
    setFocusId(hit.artifact.id);
    setDrawer((previous) => (previous ? hit.artifact : null));
    setIssuesOpen(false);
    setTrail(hit.path.length > 0 ? hit.path : repo.getPath(hit.artifact.id));
  };

  const openDetails = (artifactId: string) => {
    const artifact = repo.getArtifactSync(artifactId);
    if (!artifact) return;
    setIssuesOpen(false);
    setDrawer(artifact);
  };

  return (
    <div className="app">
      <HostNav />
      <header className="page-head">
        <div className="page-title">
          <h1>Trazabilidad de artefactos</h1>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className={`health-chip${issuesOpen ? " active" : ""}${gaps.length === 0 ? " ok" : ""}`}
            onClick={() => {
              setIssuesOpen((previous) => {
                if (!previous) setDrawer(null);
                return !previous;
              });
            }}
            title="Ver los huecos de trazabilidad"
          >
            <span className="health-dot" aria-hidden="true" />
            {gaps.length === 0 ? "Trazabilidad completa" : `${gaps.length} huecos`}
          </button>

          <SearchBar repo={repo} onSelect={openSearchHit} />

          <div className="scenario-switch" role="group" aria-label="Escenario de datos">
            {SCENARIOS.map((scenario) => (
              <button
                type="button"
                key={scenario.key}
                className={scenario.key === scenarioKey ? "active" : ""}
                onClick={() => onScenarioChange(scenario.key)}
                title={`${scenario.label} · ${scenario.short}`}
              >
                <span>{scenario.label}</span>
                <small>{scenario.short}</small>
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="workspace">
        <section className="stage">
          <GraphView
            repo={repo}
            focusId={focusArtifact.id}
            trail={trail}
            onSelect={openExplore}
            onShowDetails={openDetails}
            onHome={() => openTrace(repo.rootId)}
          />

          <div className="stage-corner">
            <span className="corner-dot" />
            {dataset.title}
          </div>
        </section>

        {issuesOpen ? (
          <IssuesPanel
            gaps={gaps}
            onClose={() => setIssuesOpen(false)}
            onSelect={openExplore}
          />
        ) : (
          drawer && (
            <Drawer
              artifact={drawer}
              repo={repo}
              onClose={() => setDrawer(null)}
              onNavigate={openExplore}
              onPathSelect={openTrace}
            />
          )
        )}
      </main>
    </div>
  );
}

export default function App() {
  const [scenarioKey, setScenarioKey] = useState<ScenarioDef['key']>('base');
  const dataset = useMemo(() => buildDataset(scenarioKey), [scenarioKey]);

  return (
    <Workspace
      key={scenarioKey}
      dataset={dataset}
      scenarioKey={scenarioKey}
      onScenarioChange={setScenarioKey}
    />
  );
}
