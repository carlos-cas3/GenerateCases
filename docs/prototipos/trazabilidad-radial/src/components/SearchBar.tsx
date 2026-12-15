import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ARTIFACT_META, type SearchHit } from '../types';
import type { TraceabilityRepository } from '../data/repository';

interface SearchBarProps {
  repo: TraceabilityRepository;
  onSelect: (hit: SearchHit) => void;
}

export default function SearchBar({ repo, onSelect }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const hits = useMemo(() => (query.trim() ? repo.search(query) : []), [query, repo]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (event.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const choose = (hit: SearchHit) => {
    onSelect(hit);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.min(index + 1, Math.max(hits.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const hit = hits[active] ?? hits[0];
      if (hit) choose(hit);
    } else if (event.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const visible = open && query.trim().length > 0;

  return (
    <div className="search" ref={rootRef}>
      <span className="search-icon" aria-hidden="true">
        ⌕
      </span>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder="Buscar CL-002, CP-005, RF-003, HU-012…"
        aria-label="Búsqueda global de artefactos"
        spellCheck={false}
      />
      {query && (
        <button
          type="button"
          className="search-clear"
          onClick={() => {
            setQuery('');
            inputRef.current?.focus();
          }}
          aria-label="Limpiar búsqueda"
        >
          ×
        </button>
      )}
      <kbd className="search-kbd">/</kbd>

      {visible && (
        <div className="search-pop" role="listbox">
          <div className="search-pop-head">
            {hits.length} resultado{hits.length === 1 ? '' : 's'} · ruta de trazabilidad
          </div>
          {hits.length === 0 ? (
            <div className="search-empty">Sin coincidencias para «{query.trim()}».</div>
          ) : (
            hits.map((hit, index) => {
              const meta = ARTIFACT_META[hit.artifact.type];
              return (
                <button
                  type="button"
                  key={hit.artifact.id}
                  className={`search-hit${index === active ? ' active' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(hit)}
                  role="option"
                  aria-selected={index === active}
                >
                  <span
                    className="hit-icon"
                    style={{ color: meta.strong, background: meta.soft }}
                    aria-hidden="true"
                  >
                    {meta.icon}
                  </span>
                  <span className="hit-main">
                    <span className="hit-line">
                      <strong>{hit.artifact.id}</strong>
                      <span className="hit-type">{meta.label}</span>
                    </span>
                    <span className="hit-name">{hit.artifact.name}</span>
                    <span className="hit-path">
                      {hit.path.map((artifact) => artifact.id).join(' → ')}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
