import { useEffect } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import type { PaperDocument } from '../types/library';

interface PdfPreviewModalProps {
  paper: PaperDocument | null;
  subjectTitle: string;
  onClose: () => void;
}

export function PdfPreviewModal({ paper, subjectTitle, onClose }: PdfPreviewModalProps) {
  useEffect(() => {
    if (!paper) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paper, onClose]);

  if (!paper) return null;

  const pdfSrc = encodeURI(paper.pdfUrl);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${paper.title} PDF viewer`}
      onClick={onClose}
    >
      <div className="modal-panel pdf-viewer-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pdf-viewer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div className="folder-icon-tile" style={{ width: '40px', height: '40px' }}>
              <FileText size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p
                className="micro-label-muted"
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {subjectTitle}
              </p>
              <h2
                style={{
                  fontSize: '16px',
                  fontWeight: 700,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {paper.title}
              </h2>
              <p style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                {paper.fileName} · {paper.fileSize}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <a
              href={pdfSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline"
              style={{ minHeight: '38px', padding: '6px 10px' }}
              title="Open PDF in new tab"
            >
              <ExternalLink size={15} />
              <span className="hide-xs">Open</span>
            </a>

            <a
              href={pdfSrc}
              download={paper.fileName}
              className="btn-secondary"
              style={{ minHeight: '38px', padding: '6px 12px' }}
              title="Download PDF"
            >
              <Download size={15} />
              <span className="hide-xs">Download</span>
            </a>

            <button
              type="button"
              className="btn-outline"
              onClick={onClose}
              aria-label="Close PDF viewer"
              style={{ minHeight: '38px', padding: '6px 10px' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="pdf-iframe-wrap">
          <iframe
            src={pdfSrc}
            title={`${subjectTitle} — ${paper.title}`}
            className="pdf-iframe"
          />
        </div>

        <div className="pdf-viewer-footer">
          <span>
            Viewing inside Paperpath. If inline PDF rendering is unsupported on your mobile browser,
            use <strong>Open</strong> or <strong>Download</strong> above.
          </span>
        </div>
      </div>
    </div>
  );
}
