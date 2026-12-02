import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Library, Moon, Sun, UploadCloud } from 'lucide-react';

interface AppShellProps {
  children: ReactNode;
}

type ThemeMode = 'light' | 'dark';

function getInitialTheme(): ThemeMode {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.theme;
    if (attr === 'dark' || attr === 'light') return attr;
  }
  try {
    const saved = localStorage.getItem('pyq-theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors.
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('pyq-theme', theme);
    } catch {
      // Ignore storage access errors.
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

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

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Link to="/contribute" className="header-home-pill header-contribute-pill">
              <UploadCloud size={15} />
              <span>Upload / Feedback</span>
            </Link>
            {!isHome && (
              <Link to="/" className="header-home-pill">
                All courses
              </Link>
            )}
            <button
              type="button"
              className="header-home-pill theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              <span className="hide-xs">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        <div className="app-container">{children}</div>
      </main>

      <footer className="app-footer">
        <div className="app-container" style={{ gap: '16px' }}>
          <section className="dashed-banner footer-cta-banner" aria-label="Archive information">
            <h3 className="dashed-banner-title">Paper deke aaye ho? Juniors ki dua le lo 🤲✨</h3>
            <p className="dashed-banner-text">
              Missing PYQ upload kar do — raat ke 3 baje kisi ki back bach jayegi 😭🙏 (PDF ya photo
              bhi chalega, ya feedback bhej do).
            </p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
              <Link to="/upload" className="btn-secondary">
                Upload PYQ 📄
              </Link>
              <Link to="/feedback" className="btn-outline">
                Send Feedback 💬
              </Link>
            </div>
          </section>

          <p className="app-footer-sub">
            Created by Graphic Era students ☕🔥 (Powered by 2 AM Maggi &amp; Panic)
          </p>
        </div>
      </footer>
    </div>
  );
}
