import { getApiUrl } from './apiService';
import {
  getCourseById,
  getSemesterById,
  getSubjectById,
  getYearById,
} from './libraryService';
import type { PaperDocument } from '../types/library';

const VISITOR_ID_KEY = 'gehu_pyq_visitor_id';
const SESSION_ID_KEY = 'gehu_pyq_session_id';
const QUEUE_KEY = 'gehu_pyq_bg_queue';
const MAX_QUEUE_SIZE = 100;
const HEALTH_RETRY_DELAYS_MS = [12000, 20000, 25000];

interface QueuedEvent {
  type: 'pageview' | 'analysis_view' | 'pdf_view' | 'pdf_download';
  path: string;
  label?: string;
  courseId?: string;
  subjectId?: string;
  paperType?: string;
  durationMs: number;
  createdAt: string;
}

interface ActiveVisit {
  type: 'pageview' | 'analysis_view';
  path: string;
  label: string;
  courseId?: string;
  subjectId?: string;
  paperType?: string;
  startedAtIso: string;
  activeMs: number;
  lastResumedAt: number | null;
}

let initialized = false;
let backendReady = false;
let flushing = false;
let healthRetryIndex = 0;
let retryTimer: number | null = null;
let flushInterval: number | null = null;
let currentVisit: ActiveVisit | null = null;
let entryPath = '/';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateStorageId(storage: Storage, key: string): string {
  try {
    const existing = storage.getItem(key);
    if (existing) return existing;
    const created = generateId();
    storage.setItem(key, created);
    return created;
  } catch {
    return generateId();
  }
}

function getVisitorId(): string {
  return getOrCreateStorageId(localStorage, VISITOR_ID_KEY);
}

function getSessionId(): string {
  return getOrCreateStorageId(sessionStorage, SESSION_ID_KEY);
}

function readQueue(): QueuedEvent[] {
  try {
    const raw = sessionStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedEvent[]): void {
  try {
    sessionStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(-MAX_QUEUE_SIZE)));
  } catch {
    // Ignore storage quota errors
  }
}

function enqueueEvent(ev: QueuedEvent): void {
  const queue = readQueue();
  queue.push(ev);
  writeQueue(queue);
}

function detectDeviceType(): string {
  const ua = navigator.userAgent || '';
  const width = window.innerWidth || 1024;
  if (/iPad|Tablet/i.test(ua) || (width >= 640 && width <= 1024 && 'ontouchstart' in window)) {
    return 'Tablet';
  }
  if (/Mobi|Android|iPhone|iPod/i.test(ua) || width < 640) {
    return 'Mobile';
  }
  return 'Desktop';
}

function detectOs(): string {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Other';
}

function detectBrowser(): string {
  const ua = navigator.userAgent || '';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Chrome|CriOS/i.test(ua)) return 'Chrome';
  if (/Firefox|FxiOS/i.test(ua)) return 'Firefox';
  if (/Safari/i.test(ua)) return 'Safari';
  return 'Other';
}

function detectReferrer(): string {
  try {
    if (!document.referrer) return 'Direct';
    const refHost = new URL(document.referrer).hostname.replace(/^www\./, '');
    const curHost = window.location.hostname.replace(/^www\./, '');
    if (!refHost || refHost === curHost) return 'Direct';
    return refHost;
  } catch {
    return 'Direct';
  }
}

function resolveRouteInfo(pathname: string): {
  type: 'pageview' | 'analysis_view';
  label: string;
  courseId?: string;
  subjectId?: string;
  paperType?: string;
} {
  const clean = pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';
  if (clean === '/') return { type: 'pageview', label: 'Home' };
  if (clean === '/contribute' || clean === '/upload') {
    return { type: 'pageview', label: 'Upload PYQ' };
  }
  if (clean === '/feedback') {
    return { type: 'pageview', label: 'Send Feedback' };
  }

  const parts = clean.split('/').filter(Boolean);
  // /course/:c(/year/:y(/semester/:s(/subject/:sub(/:paperType(/analysis)?)?)?)?)?
  if (parts[0] === 'course' && parts[1]) {
    const courseId = parts[1];
    const yearId = parts[2] === 'year' ? parts[3] : undefined;
    const semesterId = parts[4] === 'semester' ? parts[5] : undefined;
    const subjectId = parts[6] === 'subject' ? parts[7] : undefined;
    const paperType = parts[8];
    const isAnalysis = parts[9] === 'analysis';

    if (yearId && semesterId && subjectId) {
      const { course, subject } = getSubjectById(courseId, yearId, semesterId, subjectId);
      const subjName = subject?.title ?? subjectId.toUpperCase();
      const courseName = course?.title ?? courseId.toUpperCase();
      if (isAnalysis) {
        const typeLabel = paperType === 'practical' ? 'Practical' : 'Theory';
        return {
          type: 'analysis_view',
          label: `${courseName} · ${subjName} (${typeLabel} Analysis)`,
          courseId,
          subjectId,
          paperType: typeLabel.toLowerCase(),
        };
      }
      if (paperType === 'theory' || paperType === 'practical') {
        const typeLabel = paperType === 'practical' ? 'Practical' : 'Theory';
        return {
          type: 'pageview',
          label: `${courseName} · ${subjName} (${typeLabel} Papers)`,
          courseId,
          subjectId,
          paperType,
        };
      }
      return {
        type: 'pageview',
        label: `${courseName} · ${subjName}`,
        courseId,
        subjectId,
      };
    }

    if (yearId && semesterId) {
      const { course, year, semester } = getSemesterById(courseId, yearId, semesterId);
      return {
        type: 'pageview',
        label: `${course?.title ?? courseId} / ${year?.title ?? yearId} / ${semester?.title ?? semesterId}`,
        courseId,
      };
    }

    if (yearId) {
      const { course, year } = getYearById(courseId, yearId);
      return {
        type: 'pageview',
        label: `${course?.title ?? courseId} / ${year?.title ?? yearId}`,
        courseId,
      };
    }

    const course = getCourseById(courseId);
    return {
      type: 'pageview',
      label: course?.title ?? courseId.toUpperCase(),
      courseId,
    };
  }

  return { type: 'pageview', label: clean };
}

function buildPayload(events: QueuedEvent[]): string {
  return JSON.stringify({
    sessionId: getSessionId(),
    visitorId: getVisitorId(),
    entryPath,
    referrer: detectReferrer(),
    deviceType: detectDeviceType(),
    browser: detectBrowser(),
    os: detectOs(),
    screenWidth: window.screen?.width ?? window.innerWidth,
    screenHeight: window.screen?.height ?? window.innerHeight,
    events,
  });
}

async function flushQueue(useBeacon = false): Promise<void> {
  if (flushing) return;
  const queue = readQueue();
  if (queue.length === 0) return;

  const endpoint = getApiUrl('/api/analytics/collect');
  const payload = buildPayload(queue);

  if (useBeacon && typeof navigator.sendBeacon === 'function') {
    const ok = navigator.sendBeacon(endpoint, new Blob([payload], { type: 'text/plain' }));
    if (ok) {
      writeQueue([]);
    }
    return;
  }

  if (!backendReady) return;

  flushing = true;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    });
    if (res.ok) {
      // Remove only the events we sent (in case more were queued while sending)
      const current = readQueue();
      writeQueue(current.slice(queue.length));
    }
  } catch {
    // Backend may be sleeping/unreachable; keep queue in sessionStorage silently
  } finally {
    flushing = false;
  }
}

async function pingBackendUntilAwake(): Promise<void> {
  try {
    const res = await fetch(getApiUrl('/api/health'), {
      method: 'GET',
      keepalive: true,
    });
    if (res.ok) {
      backendReady = true;
      await flushQueue(false);
      return;
    }
  } catch {
    // Render is likely cold-starting (30-40s); schedule silent retry below
  }

  if (healthRetryIndex < HEALTH_RETRY_DELAYS_MS.length) {
    const delay = HEALTH_RETRY_DELAYS_MS[healthRetryIndex++];
    retryTimer = window.setTimeout(() => {
      void pingBackendUntilAwake();
    }, delay);
  }
}

function finalizeCurrentVisit(): void {
  if (!currentVisit) return;
  let elapsed = currentVisit.activeMs;
  if (currentVisit.lastResumedAt !== null) {
    elapsed += Math.max(0, Date.now() - currentVisit.lastResumedAt);
  }
  enqueueEvent({
    type: currentVisit.type,
    path: currentVisit.path,
    label: currentVisit.label,
    courseId: currentVisit.courseId,
    subjectId: currentVisit.subjectId,
    paperType: currentVisit.paperType,
    durationMs: Math.round(elapsed),
    createdAt: currentVisit.startedAtIso,
  });
  currentVisit = null;
}

export function initBackgroundTracker(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  entryPath = window.location.pathname || '/';

  // Start non-blocking Render wake-up and flush queued events once ready
  void pingBackendUntilAwake();

  flushInterval = window.setInterval(() => {
    if (backendReady && readQueue().length > 0) {
      void flushQueue(false);
    }
  }, 15000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (currentVisit) {
        const pausedVisit = currentVisit;
        finalizeCurrentVisit();
        // Keep metadata so if user returns to the tab, we resume a fresh timed slice
        currentVisit = {
          ...pausedVisit,
          startedAtIso: new Date().toISOString(),
          activeMs: 0,
          lastResumedAt: null,
        };
      }
      if (backendReady) {
        void flushQueue(true);
      }
    } else if (document.visibilityState === 'visible') {
      if (currentVisit && currentVisit.lastResumedAt === null) {
        currentVisit.startedAtIso = new Date().toISOString();
        currentVisit.lastResumedAt = Date.now();
      }
    }
  });

  window.addEventListener('pagehide', () => {
    finalizeCurrentVisit();
    if (backendReady) {
      void flushQueue(true);
    }
  });
}

export function trackRouteVisit(pathname: string): void {
  if (typeof window === 'undefined') return;
  const cleanPath = pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';

  if (currentVisit && currentVisit.path === cleanPath) return;

  finalizeCurrentVisit();

  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    return;
  }

  const info = resolveRouteInfo(cleanPath);
  currentVisit = {
    type: info.type,
    path: cleanPath,
    label: info.label,
    courseId: info.courseId,
    subjectId: info.subjectId,
    paperType: info.paperType,
    startedAtIso: new Date().toISOString(),
    activeMs: 0,
    lastResumedAt: document.visibilityState === 'hidden' ? null : Date.now(),
  };

  if (backendReady && readQueue().length > 0) {
    void flushQueue(false);
  }
}

export function trackPdfInteraction(
  action: 'pdf_view' | 'pdf_download',
  paper: PaperDocument,
  subjectLabel: string
): void {
  if (typeof window === 'undefined') return;
  const pathname = window.location.pathname || '/';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return;

  enqueueEvent({
    type: action,
    path: pathname,
    label: `${subjectLabel} — ${paper.title}`,
    durationMs: 0,
    createdAt: new Date().toISOString(),
  });

  if (backendReady) {
    void flushQueue(false);
  }
}

export function cleanupBackgroundTracker(): void {
  if (retryTimer !== null) window.clearTimeout(retryTimer);
  if (flushInterval !== null) window.clearInterval(flushInterval);
}
