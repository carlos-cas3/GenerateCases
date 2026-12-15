import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';

/**
 * Réplica del topbar del AppLayout de GenerateCases (TestGen): marca, ítems
 * de navegación con icono y subrayado del activo, y drawer en pantallas
 * pequeñas. En el producto, «Trazabilidad» es la vista que este prototipo
 * valida; los demás ítems son enlaces del host sin pantalla aquí.
 */

const ACTIVE_KEY = 'trazabilidad';

function IconGeneration() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
    </svg>
  );
}

function IconHistory() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 1.8" />
    </svg>
  );
}

function IconComparison() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 7h12" />
      <path d="M17 4l3 3-3 3" />
      <path d="M16 17H4" />
      <path d="M7 20l-3-3 3-3" />
    </svg>
  );
}

function IconTraceability() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3.6" />
      <path d="M12 2v1.8M12 20.2V22M2 12h1.8M20.2 12H22" />
    </svg>
  );
}

interface HostNavItem {
  key: string;
  label: string;
  icon: ReactNode;
}

const NAV_ITEMS: HostNavItem[] = [
  { key: 'generation', label: 'Generación', icon: <IconGeneration /> },
  { key: 'history', label: 'Historial', icon: <IconHistory /> },
  { key: 'comparison', label: 'Comparación', icon: <IconComparison /> },
  { key: 'trazabilidad', label: 'Trazabilidad', icon: <IconTraceability /> },
];

export function HostNav() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  /** Los ítems del host no tienen pantalla en este prototipo: no navegan. */
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setDrawerOpen(false);
  };

  return (
    <header className="host-nav">
      <div className="host-nav-inner">
        <button
          type="button"
          className="host-menu"
          aria-label="Abrir menú de navegación"
          onClick={() => setDrawerOpen(true)}
        >
          <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>

        <div className="host-brand">TestGen</div>

        <nav className="host-links" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => {
            const active = item.key === ACTIVE_KEY;
            return (
              <a
                key={item.key}
                href={`#${item.key}`}
                className={active ? 'active' : ''}
                aria-current={active ? 'page' : undefined}
                title={active ? 'Vista actual' : 'Vista del producto (no incluida en este prototipo)'}
                onClick={handleClick}
              >
                {item.icon}
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="host-nav-spacer" />
      </div>

      {drawerOpen && (
        <>
          <div className="host-drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <nav className="host-drawer" aria-label="Navegación principal">
            <div className="host-drawer-head">
              <span>TestGen</span>
              <button
                type="button"
                className="host-drawer-close"
                aria-label="Cerrar menú"
                onClick={() => setDrawerOpen(false)}
              >
                ×
              </button>
            </div>
            {NAV_ITEMS.map((item) => (
              <a
                key={item.key}
                href={`#${item.key}`}
                className={item.key === ACTIVE_KEY ? 'active' : ''}
                aria-current={item.key === ACTIVE_KEY ? 'page' : undefined}
                onClick={handleClick}
              >
                {item.icon}
                {item.label}
              </a>
            ))}
          </nav>
        </>
      )}
    </header>
  );
}
