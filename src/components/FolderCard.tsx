import { Link } from 'react-router-dom';
import { ArrowRight, Folder } from 'lucide-react';
import type { ReactNode } from 'react';

interface FolderCardProps {
  to: string;
  title: string;
  subtitle: string;
  actionLabel?: string;
  icon?: ReactNode;
}

export function FolderCard({
  to,
  title,
  subtitle,
  actionLabel = 'Open folder',
  icon,
}: FolderCardProps) {
  return (
    <Link to={to} className="folder-card">
      <div className="folder-card-top">
        <div className="folder-icon-tile">{icon ?? <Folder size={22} strokeWidth={1.9} />}</div>
      </div>

      <div className="folder-card-body">
        <h2 className="folder-card-title">{title}</h2>
        <p className="folder-card-subtitle">{subtitle}</p>
      </div>

      <div className="folder-card-action">
        <span>{actionLabel}</span>
        <ArrowRight size={15} strokeWidth={2.2} />
      </div>
    </Link>
  );
}
