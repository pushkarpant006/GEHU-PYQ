import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

interface PageNavHeaderProps {
  backTo: string;
  backLabel?: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  rightAction?: ReactNode;
}

export function PageNavHeader({
  backTo,
  backLabel = 'Back',
  eyebrow,
  title,
  subtitle,
  rightAction,
}: PageNavHeaderProps) {
  const navigate = useNavigate();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="nested-nav-row">
        <button
          type="button"
          className="btn-back"
          onClick={() => navigate(backTo)}
          aria-label={`Go back to ${backLabel}`}
        >
          <ArrowLeft size={16} strokeWidth={2.2} />
          <span>{backLabel}</span>
        </button>

        {rightAction}
      </div>

      <div className="hero-block">
        <span className="micro-label">{eyebrow}</span>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
    </div>
  );
}
