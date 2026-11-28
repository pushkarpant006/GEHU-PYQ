import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Library } from 'lucide-react';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const isHome = pathname === '/';

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link to="/" className="brand-link" aria-label="Paperpath home">
            <span className="brand-icon-tile">
              <Library size={20} strokeWidth={2} />
            </span>
            <span className="brand-text">
              <span className="brand-name">paperpath</span>
              <span className="brand-tag">UNIVERSITY ARCHIVE</span>
            </span>
          </Link>

          {!isHome && (
            <Link to="/" className="header-home-pill">
              All courses
            </Link>
          )}
        </div>
      </header>

      <main className="app-main">
        <div className="app-container">{children}</div>
      </main>

      <footer className="app-footer">
        A little less searching. A little more studying.
      </footer>
    </div>
  );
}
