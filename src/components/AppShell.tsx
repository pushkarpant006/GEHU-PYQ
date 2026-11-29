import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Library } from 'lucide-react';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const currentYear = new Date().getFullYear();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link to="/" className="brand-link" aria-label="Graphic Era PYQ Library home">
            <span className="brand-icon-tile">
              <Library size={20} strokeWidth={2} />
            </span>
            <span className="brand-text">
              <span className="brand-name">Graphic Era PYQ Library</span>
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
        <p>© {currentYear} Graphic Era PYQ Library. All rights reserved.</p>
        <p className="app-footer-sub">Created by Graphic Era students</p>
      </footer>
    </div>
  );
}
