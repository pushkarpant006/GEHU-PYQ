import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PaperDocument } from '../types/library';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

interface PdfPreviewModalProps {
  paper: PaperDocument | null;
  subjectTitle: string;
  onClose: () => void;
}

export function PdfPreviewModal({ paper, subjectTitle, onClose }: PdfPreviewModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [renderedPages, setRenderedPages] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    if (!paper) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paper, onClose]);

  useEffect(() => {
    setZoom(1);
    setRotation(0);
  }, [paper?.id]);

  const isImage = Boolean(paper?.mimeType && paper.mimeType.startsWith('image/'));

  useEffect(() => {
    if (!paper) return;

    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let activeRenderTask: pdfjsLib.RenderTask | null = null;
    const container = containerRef.current;
    const scrollEl = scrollRef.current;
    if (!container || !scrollEl) return;

    if (isImage) {
      setLoading(false);
      setRenderError(null);
      setNumPages(1);
      setRenderedPages(1);
      container.innerHTML = '';
      return;
    }

    const pdfSrc = encodeURI(paper.pdfUrl);
    setLoading(true);
    setRenderError(null);
    setNumPages(0);
    setRenderedPages(0);
    container.innerHTML = '';

    async function renderPdf() {
      try {
        loadingTask = pdfjsLib.getDocument({
          url: pdfSrc,
          wasmUrl: '/pdfjs/wasm/',
          cMapUrl: '/pdfjs/cmaps/',
          cMapPacked: true,
          iccUrl: '/pdfjs/iccs/',
          standardFontDataUrl: '/pdfjs/standard_fonts/',
        });

        const pdfDoc = await loadingTask.promise;
        if (cancelled || !container || !scrollEl) return;

        setNumPages(pdfDoc.numPages);
        const availableWidth = Math.max((scrollEl.clientWidth || window.innerWidth) - 28, 260);
        // Cap DPR on long multi-page PDFs so mobile Safari/Chrome don't hit canvas memory limits
        const rawDpr = window.devicePixelRatio || 1;
        const dpr = Math.min(rawDpr, pdfDoc.numPages > 8 ? 1.5 : 2);

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) return;

          const totalRot = (page.rotate + rotation) % 360;
          const baseViewport = page.getViewport({ scale: 1, rotation: totalRot });
          const fitScale = (availableWidth / baseViewport.width) * zoom;
          const viewport = page.getViewport({ scale: fitScale, rotation: totalRot });

          const pageWrap = document.createElement('div');
          pageWrap.className = 'pdf-page-sheet';

          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          if (!context) {
            page.cleanup();
            continue;
          }

          const cssW = Math.floor(viewport.width);
          const cssH = Math.floor(viewport.height);
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${cssW}px`;
          canvas.style.height = `${cssH}px`;

          context.setTransform(dpr, 0, 0, dpr, 0, 0);
          // Fill white background before rendering transparent/masked scans
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, cssW, cssH);

          const pageLabel = document.createElement('span');
          pageLabel.className = 'pdf-page-badge';
          pageLabel.textContent = `Page ${pageNum} of ${pdfDoc.numPages}`;

          pageWrap.appendChild(canvas);
          pageWrap.appendChild(pageLabel);
          container.appendChild(pageWrap);

          activeRenderTask = page.render({ canvasContext: context, canvas, viewport });
          await activeRenderTask.promise;
          activeRenderTask = null;
          page.cleanup();

          if (!cancelled) {
            setRenderedPages(pageNum);
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error('PDF render error:', err);
          setRenderError('Could not render PDF pages inline. Use Open or Download above.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    renderPdf();

    return () => {
      cancelled = true;
      if (activeRenderTask) {
        activeRenderTask.cancel();
      }
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [paper, zoom, rotation]);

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
                {numPages > 0 ? ` · ${numPages} page${numPages === 1 ? '' : 's'}` : ''}
                {paper.contributedBy ? ` · Contributed by ${paper.contributedBy}` : ''}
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

        <div className="pdf-toolbar">
          <span className="micro-label-muted">
            {numPages > 0
              ? loading && renderedPages < numPages
                ? `RENDERING ${renderedPages}/${numPages}`
                : `${numPages} PAGE${numPages === 1 ? '' : 'S'}`
              : 'LOADING PDF'}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {!isImage && (
              <button
                type="button"
                className="btn-outline pdf-zoom-btn"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                aria-label="Rotate 90 degrees"
                title="Rotate view 90° clockwise"
              >
                <RotateCw size={15} />
              </button>
            )}
            <button
              type="button"
              className="btn-outline pdf-zoom-btn"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
              disabled={zoom <= 0.75}
              aria-label="Zoom out"
              title="Zoom out"
            >
              <ZoomOut size={15} />
            </button>
            <span className="pdf-zoom-readout">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="btn-outline pdf-zoom-btn"
              onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
              disabled={zoom >= 2.25}
              aria-label="Zoom in"
              title="Zoom in"
            >
              <ZoomIn size={15} />
            </button>
            {zoom !== 1 && (
              <button
                type="button"
                className="btn-outline pdf-zoom-btn"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
                title="Fit width"
              >
                <RotateCcw size={14} />
              </button>
            )}
          </div>
        </div>

        <div ref={scrollRef} className="pdf-canvas-scroll">
          {loading && (
            <div className="pdf-loading-pill">
              <Loader2 size={16} className="pdf-spinner" />
              <span>
                {numPages > 0
                  ? `Rendering page ${Math.min(renderedPages + 1, numPages)} of ${numPages}...`
                  : 'Loading PDF...'}
              </span>
            </div>
          )}

          {renderError ? (
            <div className="dashed-banner" style={{ margin: '16px' }}>
              <p className="dashed-banner-title">Unable to display PDF inline</p>
              <p className="dashed-banner-text">{renderError}</p>
            </div>
          ) : isImage ? (
            <div className="pdf-pages-stack">
              <div className="pdf-page-sheet" style={{ width: '100%', alignItems: 'center' }}>
                <img
                  src={pdfSrc}
                  alt={paper.title}
                  style={{
                    maxWidth: '100%',
                    width: `${Math.round(zoom * 100)}%`,
                    height: 'auto',
                    borderRadius: '6px',
                    backgroundColor: '#ffffff',
                    boxShadow: '0 2px 10px rgba(25, 46, 41, 0.12)',
                  }}
                />
              </div>
            </div>
          ) : (
            <div ref={containerRef} className="pdf-pages-stack" />
          )}
        </div>

        <div className="pdf-viewer-footer">
          <span>
            {paper.contributedBy
              ? `🙏 Special thanks to ${paper.contributedBy} for contributing this paper! `
              : ''}
            Viewing inside Graphic Era PYQ with Analysis — scroll to read all pages directly on
            mobile or desktop.
          </span>
        </div>
      </div>
    </div>
  );
}
