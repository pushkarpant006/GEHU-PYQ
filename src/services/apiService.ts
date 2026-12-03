const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';
const ADMIN_TOKEN_KEY = 'gehu_pyq_admin_token';

export function getApiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

/** Silently wake up the backend (e.g. Render free tier) without blocking frontend rendering. */
export function wakeUpBackend(): void {
  fetch(getApiUrl('/api/health'), {
    method: 'GET',
    keepalive: true,
  }).catch(() => {
    // Ignore errors so static frontend never shows a backend failure on initial load
  });
}

export interface FeedbackPayload {
  name?: string;
  email?: string;
  category: string;
  message: string;
  rating?: number;
}

export async function submitFeedback(payload: FeedbackPayload): Promise<{ id: number }> {
  const res = await fetch(getApiUrl('/api/feedback'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not submit feedback.');
  }
  return data;
}

export async function uploadPaperSubmission(formData: FormData): Promise<{
  submission: { id: number; fileName: string; fileSize: number };
}> {
  const res = await fetch(getApiUrl('/api/uploads'), {
    method: 'POST',
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not upload file.');
  }
  return data;
}

export interface AdminFeedbackItem {
  id: number;
  name: string | null;
  email: string | null;
  category: string;
  message: string;
  rating: number | null;
  createdAt: string;
}

export interface AdminSubmissionItem {
  id: number;
  uploaderName: string | null;
  course: string;
  semester: string;
  subject: string | null;
  examYear: number | null;
  notes: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  status: string;
  targetCourseId?: string | null;
  targetCourseTitle?: string | null;
  targetYearId?: string | null;
  targetSemesterId?: string | null;
  targetSubjectId?: string | null;
  targetSubjectTitle?: string | null;
  targetSubjectCode?: string | null;
  targetPaperType?: string | null;
  targetPaperTitle?: string | null;
  contributorName?: string | null;
  approvedAt?: string | null;
  createdAt: string;
}

export interface ApprovedDatabasePaper {
  id: number;
  courseId: string;
  courseTitle: string;
  yearId: string;
  semesterId: string;
  subjectId: string;
  subjectTitle: string;
  subjectCode: string;
  paperType: 'theory' | 'practical';
  title: string;
  examYear: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  contributedBy: string;
  approvedAt: string;
}

export interface AdminSubmissionUpdatePayload {
  status?: 'pending' | 'approved' | 'rejected';
  examYear?: number;
  fileName?: string;
  targetCourseId?: string;
  targetCourseTitle?: string;
  targetYearId?: string;
  targetSemesterId?: string;
  targetSubjectId?: string;
  targetSubjectTitle?: string;
  targetSubjectCode?: string;
  targetPaperType?: 'theory' | 'practical';
  targetPaperTitle?: string;
  contributorName?: string;
}

export function getStoredAdminToken(): string {
  return sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
}

export function setStoredAdminToken(token: string): void {
  if (token) {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

function adminHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export async function adminLogin(
  username: string,
  password: string
): Promise<{ username: string; token: string }> {
  const res = await fetch(getApiUrl('/api/admin/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Invalid credentials.');
  }
  setStoredAdminToken(data.token);
  return data;
}

export async function adminLogout(): Promise<void> {
  const token = getStoredAdminToken();
  setStoredAdminToken('');
  await fetch(getApiUrl('/api/admin/logout'), {
    method: 'POST',
    headers: adminHeaders(token),
    credentials: 'include',
  }).catch(() => {});
}

export async function fetchAdminSession(): Promise<{ username: string } | null> {
  const token = getStoredAdminToken();
  if (!token) return null;
  const res = await fetch(getApiUrl('/api/admin/me'), {
    headers: adminHeaders(token),
    credentials: 'include',
  });
  if (!res.ok) return null;
  return res.json();
}

export async function fetchAdminOverview(): Promise<{
  feedback: AdminFeedbackItem[];
  submissions: AdminSubmissionItem[];
}> {
  const token = getStoredAdminToken();
  const res = await fetch(getApiUrl('/api/admin/overview'), {
    headers: adminHeaders(token),
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load admin dashboard.');
  }
  return data;
}

export async function fetchApprovedDatabasePapers(): Promise<ApprovedDatabasePaper[]> {
  const res = await fetch(getApiUrl('/api/papers/approved'));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load approved papers.');
  }
  return Array.isArray(data.papers) ? data.papers : [];
}

export async function updateSubmissionStatus(
  id: number,
  status: 'pending' | 'approved' | 'rejected'
): Promise<AdminSubmissionItem> {
  return updateAdminSubmission(id, { status });
}

export async function updateAdminSubmission(
  id: number,
  payload: AdminSubmissionUpdatePayload
): Promise<AdminSubmissionItem> {
  const token = getStoredAdminToken();
  const res = await fetch(getApiUrl(`/api/admin/uploads/${id}`), {
    method: 'PATCH',
    headers: adminHeaders(token, { 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update submission.');
  return data.submission;
}

export async function replaceSubmissionFile(
  id: number,
  fileBlob: Blob,
  fileName: string
): Promise<{ id: number; fileName: string; mimeType: string; fileSize: number }> {
  const token = getStoredAdminToken();
  const formData = new FormData();
  formData.append('file', fileBlob, fileName);
  const res = await fetch(getApiUrl(`/api/admin/uploads/${id}/file`), {
    method: 'PUT',
    headers: adminHeaders(token),
    credentials: 'include',
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save redacted file.');
  return data.submission;
}

export async function fetchAdminFileBuffer(id: number): Promise<ArrayBuffer> {
  const token = getStoredAdminToken();
  const res = await fetch(getApiUrl(`/api/admin/uploads/${id}/file`), {
    headers: adminHeaders(token),
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to load file for redaction.');
  }
  return res.arrayBuffer();
}

export async function deleteSubmission(id: number): Promise<void> {
  const token = getStoredAdminToken();
  const res = await fetch(getApiUrl(`/api/admin/uploads/${id}`), {
    method: 'DELETE',
    headers: adminHeaders(token),
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete submission.');
}

export async function deleteFeedback(id: number): Promise<void> {
  const token = getStoredAdminToken();
  const res = await fetch(getApiUrl(`/api/admin/feedback/${id}`), {
    method: 'DELETE',
    headers: adminHeaders(token),
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete feedback.');
}

export function getAdminFileUrl(id: number, download = false): string {
  const token = encodeURIComponent(getStoredAdminToken());
  const dl = download ? '&download=1' : '';
  return getApiUrl(`/api/admin/uploads/${id}/file?token=${token}${dl}`);
}

export type AnalyticsRange = '24h' | '7d' | '30d' | 'all';

export interface AnalyticsBreakdownItem {
  name: string;
  count: number;
  percent: number;
}

export interface AnalyticsTimelinePoint {
  label: string;
  fullDate: string;
  visitors: number;
  sessions: number;
  pageviews: number;
}

export interface AnalyticsPageStat {
  path: string;
  label: string;
  views: number;
  visitors: number;
  avgDurationMs: number;
}

export interface AnalyticsSubjectStat {
  subjectKey: string;
  label: string;
  views: number;
  avgDurationMs: number;
}

export interface AnalyticsPdfStat {
  title: string;
  path: string;
  views: number;
  downloads: number;
}

export interface AnalyticsJourneyEvent {
  type: string;
  path: string;
  label: string | null;
  durationMs: number;
  createdAt: string;
}

export interface AnalyticsSessionItem {
  sessionId: string;
  visitorId: string;
  deviceType: string;
  os: string;
  browser: string;
  referrer: string;
  entryPath: string;
  totalDurationMs: number;
  startedAt: string;
  lastSeenAt: string;
  events: AnalyticsJourneyEvent[];
}

export interface AdminAnalyticsResponse {
  range: AnalyticsRange;
  summary: {
    visitors: number;
    sessions: number;
    pageviews: number;
    avgDurationMs: number;
    bounceRate: number;
    pdfViews: number;
    pdfDownloads: number;
    activeNow: number;
  };
  analysisUsage: {
    views: number;
    uniqueVisitors: number;
    sessionsUsingAnalysis: number;
    adoptionPercent: number;
    avgDurationMs: number;
    totalTimeMs: number;
    topPages: AnalyticsPageStat[];
  };
  timeline: AnalyticsTimelinePoint[];
  topPages: AnalyticsPageStat[];
  topSubjects: AnalyticsSubjectStat[];
  topPdfs: AnalyticsPdfStat[];
  devices: AnalyticsBreakdownItem[];
  operatingSystems: AnalyticsBreakdownItem[];
  browsers: AnalyticsBreakdownItem[];
  referrers: AnalyticsBreakdownItem[];
  recentSessions: AnalyticsSessionItem[];
}

export async function fetchAdminAnalytics(
  range: AnalyticsRange
): Promise<AdminAnalyticsResponse> {
  const token = getStoredAdminToken();
  const res = await fetch(getApiUrl(`/api/admin/analytics?range=${encodeURIComponent(range)}`), {
    headers: adminHeaders(token),
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load analytics.');
  }
  return data;
}
