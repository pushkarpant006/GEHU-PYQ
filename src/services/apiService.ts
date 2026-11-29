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
  createdAt: string;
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

export async function updateSubmissionStatus(
  id: number,
  status: 'pending' | 'approved' | 'rejected'
): Promise<void> {
  const token = getStoredAdminToken();
  const res = await fetch(getApiUrl(`/api/admin/uploads/${id}`), {
    method: 'PATCH',
    headers: adminHeaders(token, { 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update status.');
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
