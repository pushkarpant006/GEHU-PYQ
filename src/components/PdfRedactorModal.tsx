import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Loader2,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  fetchAdminFileBuffer,
  replaceSubmissionFile,
  type AdminSubmissionItem,
} from '../services/apiService';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

interface RedactionBox {
  id: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
  color: 'white' | 'black';
}

interface PdfRedactorModalProps {
  submission: AdminSubmissionItem | null;
  onClose: () => void;
  onSaved: (updated: { id: number; fileName: string; mimeType: string; fileSize: number }) => void;
}

function toPdfFileName(original: string): string {
  const base = original.replace(/\.(png|jpe?g|webp|pdf)$/i, '').trim() || 'paper';
  return `${base}.pdf`;
}

function normalizeRotation(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function rotateBoxCoordinates(box: RedactionBox, delta: 90 | -90): RedactionBox {
  if (delta === 90) {
    return {
      ...box,
      x: Math.max(0, 1 - (box.y + box.h)),
      y: box.x,
      w: box.h,
      h: box.w,
    };
  }
  return {
    ...box,
    x: box.y,
    y: Math.max(0, 1 - (box.x + box.w)),
    w: box.h,
    h: box.w,
  };
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.92): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not encode edited page image.'));
          return;
        }
        blob.arrayBuffer().then(resolve).catch(reject);
      },
      'image/jpeg',
      quality
    );
  });
}

export function PdfRedactorModal({ submission, onClose, onSaved }: PdfRedactorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const rawBytesRef = useRef<Uint8Array | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const imageElRef = useRef<HTMLImageElement | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [boxColor, setBoxColor] = useState<'white' | 'black'>('white');
  const [boxesByPage, setBoxesByPage] = useState<Record<number, RedactionBox[]>>({});
  const [rotationsByPage, setRotationsByPage] = useState<Record<number, number>>({});
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // Active drag drawing state
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  const isPdf = submission?.mimeType === 'application/pdf';

  useEffect(() => {
    if (!submission) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submission, saving, onClose]);

  // Load original PDF or Image bytes when modal opens
  useEffect(() => {
    if (!submission) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    setLoading(true);
    setError(null);
    setNumPages(0);
    setCurrentPage(1);
    setZoom(1);
    setBoxesByPage({});
    setRotationsByPage({});
    setCanvasSize({ w: 0, h: 0 });
    rawBytesRef.current = null;
    pdfDocRef.current = null;
    imageElRef.current = null;

    async function loadSource() {
      try {
        const buf = await fetchAdminFileBuffer(submission!.id);
        if (cancelled) return;
        const bytes = new Uint8Array(buf);
        rawBytesRef.current = bytes;

        if (submission!.mimeType === 'application/pdf') {
          loadingTask = pdfjsLib.getDocument({
            data: bytes.slice(0),
            wasmUrl: '/pdfjs/wasm/',
            cMapUrl: '/pdfjs/cmaps/',
            cMapPacked: true,
            iccUrl: '/pdfjs/iccs/',
            standardFontDataUrl: '/pdfjs/standard_fonts/',
          });
          const doc = await loadingTask.promise;
          if (cancelled) {
            loadingTask.destroy().catch(() => {});
            return;
          }
          pdfDocRef.current = doc;
          setNumPages(doc.numPages);
        } else {
          const blob = new Blob([bytes], { type: submission!.mimeType });
          objectUrl = URL.createObjectURL(blob);
          const img = new Image();
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('Could not decode uploaded image.'));
            img.src = objectUrl!;
          });
          if (cancelled) return;
          imageElRef.current = img;
          setNumPages(1);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load paper for editing.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadSource();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      pdfDocRef.current = null;
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [submission]);

  const currentPageRotation = normalizeRotation(rotationsByPage[currentPage] ?? 0);

  // Render active page onto preview canvas
  useEffect(() => {
    if (!submission || loading || numPages === 0) return;
    let cancelled = false;
    let activeRender: pdfjsLib.RenderTask | null = null;

    async function renderCurrentPage() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const baseDisplayWidth = Math.min(window.innerWidth - 64, 760);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (pdfDocRef.current) {
        const page = await pdfDocRef.current.getPage(currentPage);
        if (cancelled) {
          page.cleanup();
          return;
        }
        const totalRotation = normalizeRotation(page.rotate + currentPageRotation);
        const baseViewport = page.getViewport({ scale: 1, rotation: totalRotation });
        const fitScale = (Math.max(baseDisplayWidth, 260) / baseViewport.width) * zoom;
        const viewport = page.getViewport({ scale: fitScale, rotation: totalRotation });
        const cssW = Math.floor(viewport.width);
        const cssH = Math.floor(viewport.height);

        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
        setCanvasSize({ w: cssW, h: cssH });

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cssW, cssH);

        activeRender = page.render({ canvasContext: ctx, canvas, viewport });
        await activeRender.promise;
        activeRender = null;
        page.cleanup();
      } else if (imageElRef.current) {
        const img = imageElRef.current;
        const isSwapped = currentPageRotation === 90 || currentPageRotation === 270;
        const natW = isSwapped ? img.naturalHeight : img.naturalWidth;
        const natH = isSwapped ? img.naturalWidth : img.naturalHeight;
        const cssW = Math.floor(Math.max(baseDisplayWidth, 260) * zoom);
        const cssH = Math.floor((natH / Math.max(natW, 1)) * cssW);

        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
        setCanvasSize({ w: cssW, h: cssH });

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cssW, cssH);

        ctx.save();
        ctx.translate(cssW / 2, cssH / 2);
        ctx.rotate((currentPageRotation * Math.PI) / 180);
        if (isSwapped) {
          ctx.drawImage(img, -cssH / 2, -cssW / 2, cssH, cssW);
        } else {
          ctx.drawImage(img, -cssW / 2, -cssH / 2, cssW, cssH);
        }
        ctx.restore();
      }
    }

    renderCurrentPage().catch((err) => {
      if (!cancelled) {
        console.error('Redactor render error:', err);
        setError('Could not render this page.');
      }
    });

    return () => {
      cancelled = true;
      if (activeRender) activeRender.cancel();
    };
  }, [submission, loading, numPages, currentPage, zoom, currentPageRotation]);

  if (!submission) return null;

  const currentBoxes = boxesByPage[currentPage] ?? [];
  const totalBoxes = Object.values(boxesByPage).reduce((sum, list) => sum + list.length, 0);
  const hasAnyRotation = Object.values(rotationsByPage).some(
    (deg) => normalizeRotation(deg) !== 0
  );

  function rotatePage(pageNum: number, delta: 90 | -90) {
    setRotationsByPage((prev) => ({
      ...prev,
      [pageNum]: normalizeRotation((prev[pageNum] ?? 0) + delta),
    }));
    setBoxesByPage((prev) => {
      const list = prev[pageNum];
      if (!list || list.length === 0) return prev;
      return {
        ...prev,
        [pageNum]: list.map((b) => rotateBoxCoordinates(b, delta)),
      };
    });
  }

  function rotateAllPages(delta: 90 | -90) {
    if (numPages <= 0) return;
    setRotationsByPage((prev) => {
      const next: Record<number, number> = { ...prev };
      for (let p = 1; p <= numPages; p++) {
        next[p] = normalizeRotation((prev[p] ?? 0) + delta);
      }
      return next;
    });
    setBoxesByPage((prev) => {
      const next: Record<number, RedactionBox[]> = {};
      for (const [pageKey, list] of Object.entries(prev)) {
        const pageNum = Number(pageKey);
        next[pageNum] = list.map((b) => rotateBoxCoordinates(b, delta));
      }
      return next;
    });
  }

  function getNormalizedPoint(clientX: number, clientY: number): { x: number; y: number } {
    const el = overlayRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(rect.width, 1)));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(rect.height, 1)));
    return { x, y };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (saving || loading) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    setDragStart(pt);
    setDragCurrent(pt);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart) return;
    setDragCurrent(getNormalizedPoint(e.clientX, e.clientY));
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart || !dragCurrent) {
      setDragStart(null);
      setDragCurrent(null);
      return;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const x = Math.min(dragStart.x, dragCurrent.x);
    const y = Math.min(dragStart.y, dragCurrent.y);
    const w = Math.abs(dragCurrent.x - dragStart.x);
    const h = Math.abs(dragCurrent.y - dragStart.y);

    setDragStart(null);
    setDragCurrent(null);

    if (w < 0.008 || h < 0.008) return;

    const newBox: RedactionBox = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      x,
      y,
      w,
      h,
      color: boxColor,
    };

    setBoxesByPage((prev) => ({
      ...prev,
      [currentPage]: [...(prev[currentPage] ?? []), newBox],
    }));
  }

  function removeBox(pageNum: number, boxId: string) {
    setBoxesByPage((prev) => ({
      ...prev,
      [pageNum]: (prev[pageNum] ?? []).filter((b) => b.id !== boxId),
    }));
  }

  function undoLastBox() {
    setBoxesByPage((prev) => {
      const list = prev[currentPage] ?? [];
      if (list.length === 0) return prev;
      return {
        ...prev,
        [currentPage]: list.slice(0, -1),
      };
    });
  }

  function clearCurrentPage() {
    setBoxesByPage((prev) => ({
      ...prev,
      [currentPage]: [],
    }));
  }

  async function handleSaveEditedPdf() {
    if (!submission || !rawBytesRef.current) return;
    if (isPdf && totalBoxes === 0 && !hasAnyRotation) {
      setError('Rotate a page or draw at least one redaction box before saving.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      let outputBlob: Blob;
      const outputName = toPdfFileName(submission.fileName);

      if (isPdf && pdfDocRef.current) {
        const outPdf = await PDFDocument.load(rawBytesRef.current.slice(0), {
          ignoreEncryption: true,
        });

        for (let pageNum = 1; pageNum <= pdfDocRef.current.numPages; pageNum++) {
          const pageBoxes = boxesByPage[pageNum] ?? [];
          const extraRot = normalizeRotation(rotationsByPage[pageNum] ?? 0);
          if (pageBoxes.length === 0 && extraRot === 0) continue;

          const pageIndex = pageNum - 1;

          // Rotation-only change: update PDF page rotation directly without rasterizing
          if (pageBoxes.length === 0 && extraRot !== 0) {
            const origPage = outPdf.getPage(pageIndex);
            const existingAngle = origPage.getRotation().angle;
            origPage.setRotation(degrees(normalizeRotation(existingAngle + extraRot)));
            continue;
          }

          // Has redactions (with or without rotation): flatten page cleanly
          const pdfJsPage = await pdfDocRef.current.getPage(pageNum);
          const totalRotation = normalizeRotation(pdfJsPage.rotate + extraRot);
          const unscaledVp = pdfJsPage.getViewport({ scale: 1, rotation: totalRotation });
          const maxDim = Math.max(unscaledVp.width, unscaledVp.height);
          const renderScale = Math.min(2.2, 2200 / Math.max(maxDim, 1));
          const vp = pdfJsPage.getViewport({ scale: renderScale, rotation: totalRotation });

          const offCanvas = document.createElement('canvas');
          offCanvas.width = Math.max(1, Math.floor(vp.width));
          offCanvas.height = Math.max(1, Math.floor(vp.height));
          const offCtx = offCanvas.getContext('2d');
          if (!offCtx) {
            pdfJsPage.cleanup();
            throw new Error('Could not initialize offscreen canvas.');
          }

          offCtx.fillStyle = '#ffffff';
          offCtx.fillRect(0, 0, offCanvas.width, offCanvas.height);
          await pdfJsPage.render({ canvasContext: offCtx, canvas: offCanvas, viewport: vp }).promise;
          pdfJsPage.cleanup();

          // Burn redaction boxes permanently into the rasterized page
          for (const box of pageBoxes) {
            offCtx.fillStyle = box.color === 'white' ? '#ffffff' : '#111827';
            offCtx.fillRect(
              box.x * offCanvas.width,
              box.y * offCanvas.height,
              box.w * offCanvas.width,
              box.h * offCanvas.height
            );
          }

          const jpgBytes = await canvasToJpegBytes(offCanvas, 0.92);
          const embedded = await outPdf.embedJpg(jpgBytes);

          outPdf.removePage(pageIndex);
          const newPage = outPdf.insertPage(pageIndex, [unscaledVp.width, unscaledVp.height]);
          newPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: unscaledVp.width,
            height: unscaledVp.height,
          });
        }

        const savedBytes = await outPdf.save();
        outputBlob = new Blob([new Uint8Array(savedBytes)], { type: 'application/pdf' });
      } else if (imageElRef.current) {
        const img = imageElRef.current;
        const extraRot = normalizeRotation(rotationsByPage[1] ?? 0);
        const isSwapped = extraRot === 90 || extraRot === 270;
        const srcW = isSwapped ? img.naturalHeight : img.naturalWidth;
        const srcH = isSwapped ? img.naturalWidth : img.naturalHeight;

        const maxDim = 1800;
        const scale = Math.max(srcW, srcH) > maxDim ? maxDim / Math.max(srcW, srcH) : 1;
        const outW = Math.max(1, Math.floor(srcW * scale));
        const outH = Math.max(1, Math.floor(srcH * scale));

        const offCanvas = document.createElement('canvas');
        offCanvas.width = outW;
        offCanvas.height = outH;
        const offCtx = offCanvas.getContext('2d');
        if (!offCtx) throw new Error('Could not initialize image canvas.');

        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, outW, outH);

        offCtx.save();
        offCtx.translate(outW / 2, outH / 2);
        offCtx.rotate((extraRot * Math.PI) / 180);
        if (isSwapped) {
          offCtx.drawImage(img, -outH / 2, -outW / 2, outH, outW);
        } else {
          offCtx.drawImage(img, -outW / 2, -outH / 2, outW, outH);
        }
        offCtx.restore();

        for (const box of boxesByPage[1] ?? []) {
          offCtx.fillStyle = box.color === 'white' ? '#ffffff' : '#111827';
          offCtx.fillRect(
            box.x * outW,
            box.y * outH,
            box.w * outW,
            box.h * outH
          );
        }

        const jpgBytes = await canvasToJpegBytes(offCanvas, 0.92);
        const outPdf = await PDFDocument.create();
        const embedded = await outPdf.embedJpg(jpgBytes);
        const pageW = 595;
        const pageH = (outH / outW) * pageW;
        const page = outPdf.addPage([pageW, pageH]);
        page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });

        const savedBytes = await outPdf.save();
        outputBlob = new Blob([new Uint8Array(savedBytes)], { type: 'application/pdf' });
      } else {
        throw new Error('Paper content is not loaded.');
      }

      const updated = await replaceSubmissionFile(submission.id, outputBlob, outputName);
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save edited PDF.');
    } finally {
      setSaving(false);
    }
  }

  const previewDragBox =
    dragStart && dragCurrent
      ? {
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          w: Math.abs(dragCurrent.x - dragStart.x),
          h: Math.abs(dragCurrent.y - dragStart.y),
        }
      : null;

  const saveButtonLabel = saving
    ? 'Saving PDF...'
    : !isPdf && totalBoxes === 0 && !hasAnyRotation
      ? 'Convert Image to PDF'
      : totalBoxes > 0 && hasAnyRotation
        ? 'Save Rotated & Redacted PDF'
        : hasAnyRotation
          ? 'Save Rotated PDF'
          : 'Save Redacted PDF';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Rotate PDF and Hide Roll Number"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div className="modal-panel pdf-viewer-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pdf-viewer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div className="folder-icon-tile" style={{ width: '40px', height: '40px' }}>
              <ShieldAlert size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <span className="micro-label-muted">
                ROTATE PAGES &amp; HIDE ROLL NO · SAVED TO DATABASE
              </span>
              <h2
                style={{
                  fontSize: '16px',
                  fontWeight: 700,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                Edit Paper — {submission.fileName}
              </h2>
            </div>
          </div>

          <button
            type="button"
            className="btn-outline"
            onClick={onClose}
            disabled={saving}
            aria-label="Close editor"
            style={{ minHeight: '38px', padding: '6px 10px' }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="pdf-toolbar" style={{ flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-outline pdf-zoom-btn"
              onClick={() => rotatePage(currentPage, -90)}
              disabled={saving || loading}
              title="Rotate current page 90° left"
            >
              <RotateCcw size={14} />
              <span>Rotate Left</span>
            </button>
            <button
              type="button"
              className="btn-outline pdf-zoom-btn"
              onClick={() => rotatePage(currentPage, 90)}
              disabled={saving || loading}
              title="Rotate current page 90° right"
            >
              <RotateCw size={14} />
              <span>Rotate Right</span>
            </button>
            {numPages > 1 && (
              <button
                type="button"
                className="btn-outline pdf-zoom-btn"
                onClick={() => rotateAllPages(90)}
                disabled={saving || loading}
                title="Rotate all pages 90° right"
              >
                <RotateCw size={14} />
                <span>Rotate All</span>
              </button>
            )}

            <span style={{ color: 'var(--border-subtle)', userSelect: 'none' }}>|</span>

            <button
              type="button"
              className={`filter-chip ${boxColor === 'white' ? 'filter-chip-active' : ''}`}
              style={{ minHeight: '32px', padding: '4px 10px' }}
              onClick={() => setBoxColor('white')}
            >
              Whiteout
            </button>
            <button
              type="button"
              className={`filter-chip ${boxColor === 'black' ? 'filter-chip-active' : ''}`}
              style={{ minHeight: '32px', padding: '4px 10px' }}
              onClick={() => setBoxColor('black')}
            >
              Blackout
            </button>
            <button
              type="button"
              className="btn-outline pdf-zoom-btn"
              onClick={undoLastBox}
              disabled={currentBoxes.length === 0 || saving}
              title="Undo last box on this page"
            >
              <Undo2 size={14} />
              <span>Undo</span>
            </button>
            <button
              type="button"
              className="btn-outline pdf-zoom-btn"
              onClick={clearCurrentPage}
              disabled={currentBoxes.length === 0 || saving}
              title="Clear all boxes on this page"
            >
              <Trash2 size={14} />
              <span>Clear</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {numPages > 1 && (
              <>
                <button
                  type="button"
                  className="btn-outline pdf-zoom-btn"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1 || saving}
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="pdf-zoom-readout" style={{ minWidth: '72px' }}>
                  Page {currentPage}/{numPages}
                </span>
                <button
                  type="button"
                  className="btn-outline pdf-zoom-btn"
                  onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                  disabled={currentPage >= numPages || saving}
                >
                  <ChevronRight size={15} />
                </button>
              </>
            )}

            <button
              type="button"
              className="btn-outline pdf-zoom-btn"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
              disabled={zoom <= 0.75 || saving}
              aria-label="Zoom out"
            >
              <ZoomOut size={15} />
            </button>
            <span className="pdf-zoom-readout">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="btn-outline pdf-zoom-btn"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
              disabled={zoom >= 2 || saving}
              aria-label="Zoom in"
            >
              <ZoomIn size={15} />
            </button>
          </div>
        </div>

        <div
          className="form-alert"
          style={{
            backgroundColor: 'var(--bg-tint)',
            border: '1px solid var(--border-dashed)',
            color: 'var(--ink-primary)',
            padding: '8px 12px',
          }}
        >
          <Eraser size={15} />
          <span>
            Use <strong>Rotate Left / Right</strong> to fix horizontal/sideways scans, or click
            &amp; drag over any Roll No to hide it. ({currentPageRotation}° rotated on this page ·{' '}
            {totalBoxes} box{totalBoxes === 1 ? '' : 'es'} placed)
          </span>
        </div>

        {error && <div className="form-alert form-alert-error">{error}</div>}

        <div
          className="pdf-canvas-scroll"
          style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}
        >
          {loading ? (
            <div className="pdf-loading-pill">
              <Loader2 size={16} className="pdf-spinner" />
              <span>Loading paper for editing...</span>
            </div>
          ) : (
            <div
              className="redactor-stage"
              style={{
                position: 'relative',
                width: canvasSize.w || 'auto',
                height: canvasSize.h || 'auto',
                boxShadow: '0 2px 12px rgba(0, 0, 0, 0.16)',
                backgroundColor: '#ffffff',
                borderRadius: '6px',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              <canvas ref={canvasRef} style={{ display: 'block' }} />

              <div
                ref={overlayRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                style={{
                  position: 'absolute',
                  inset: 0,
                  cursor: 'crosshair',
                  touchAction: 'none',
                  userSelect: 'none',
                }}
              >
                {currentBoxes.map((box) => (
                  <div
                    key={box.id}
                    style={{
                      position: 'absolute',
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                      backgroundColor: box.color === 'white' ? '#ffffff' : '#111827',
                      border: '2px dashed #187657',
                      boxSizing: 'border-box',
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeBox(currentPage, box.id);
                      }}
                      title="Remove this box"
                      aria-label="Remove redaction box"
                      style={{
                        position: 'absolute',
                        top: '-10px',
                        right: '-10px',
                        width: '20px',
                        height: '20px',
                        borderRadius: '999px',
                        border: 'none',
                        backgroundColor: '#dc2626',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        lineHeight: 1,
                        padding: 0,
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}

                {previewDragBox && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${previewDragBox.x * 100}%`,
                      top: `${previewDragBox.y * 100}%`,
                      width: `${previewDragBox.w * 100}%`,
                      height: `${previewDragBox.h * 100}%`,
                      backgroundColor:
                        boxColor === 'white' ? 'rgba(255,255,255,0.88)' : 'rgba(17,24,39,0.88)',
                      border: '2px solid #187657',
                      pointerEvents: 'none',
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>
            {!isPdf
              ? 'Image submissions will be saved upright as a clean PDF.'
              : 'Rotation-only changes preserve crisp vectors; redacted pages are flattened.'}
          </span>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-analyzer"
              onClick={handleSaveEditedPdf}
              disabled={saving || loading || (isPdf && totalBoxes === 0 && !hasAnyRotation)}
            >
              {saving ? <Loader2 size={15} className="pdf-spinner" /> : <Check size={15} />}
              <span>{saveButtonLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
