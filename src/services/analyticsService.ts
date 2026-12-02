import type { BeforeSendEvent } from '@vercel/analytics/react';

const SEEN_PATHS_KEY = 'gehu_va_seen_paths';
const TRACKED_SINGLE_SEGMENTS = new Set(['contribute', 'upload', 'feedback']);

function normalizePathname(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    const trimmed = parsed.pathname.replace(/\/+$/, '');
    return trimmed || '/';
  } catch {
    return '/';
  }
}

function isTrackableRoute(pathname: string): boolean {
  if (pathname === '/') return true;
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return false;

  const segments = pathname.split('/').filter(Boolean);

  // Contribution / feedback pages
  if (segments.length === 1 && TRACKED_SINGLE_SEGMENTS.has(segments[0])) {
    return true;
  }

  // Only track actual paper list & topic analysis destinations,
  // skipping intermediate course/year/semester/subject folder hops.
  // /course/:c/year/:y/semester/:s/subject/:sub/:paperType[/analysis]
  return segments.length >= 9;
}

function hasSeenInSession(pathname: string): boolean {
  try {
    const raw = sessionStorage.getItem(SEEN_PATHS_KEY);
    const seen: string[] = raw ? JSON.parse(raw) : [];
    if (seen.includes(pathname)) {
      return true;
    }
    seen.push(pathname);
    // Cap stored entries so sessionStorage stays tiny
    const bounded = seen.slice(-50);
    sessionStorage.setItem(SEEN_PATHS_KEY, JSON.stringify(bounded));
    return false;
  } catch {
    return false;
  }
}

/**
 * Filters Vercel Web Analytics events to reduce unnecessary trigger volume:
 * 1. Ignores /admin routes.
 * 2. Skips intermediate drill-down folder routes (/course, /year, /semester, /subject).
 * 3. Deduplicates repeated visits/refreshes/back-navigation to the same path within a session.
 */
export function filterAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  if (typeof window === 'undefined') return null;

  const pathname = normalizePathname(event.url);

  if (!isTrackableRoute(pathname)) {
    return null;
  }

  if (hasSeenInSession(pathname)) {
    return null;
  }

  return event;
}
