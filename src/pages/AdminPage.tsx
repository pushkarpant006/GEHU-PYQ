import { useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Check,
  Download,
  Eraser,
  Eye,
  FileText,
  FolderTree,
  Image as ImageIcon,
  Lock,
  LogOut,
  MessageSquare,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { AnalyticsDashboard } from '../components/AnalyticsDashboard';
import { PageNavHeader } from '../components/PageNavHeader';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import { PdfRedactorModal } from '../components/PdfRedactorModal';
import { PublishTargetModal } from '../components/PublishTargetModal';
import {
  adminLogin,
  adminLogout,
  deleteFeedback,
  deleteSubmission,
  fetchAdminOverview,
  fetchAdminSession,
  getAdminFileUrl,
  updateSubmissionStatus,
  type AdminFeedbackItem,
  type AdminSubmissionItem,
} from '../services/apiService';
import { refreshApprovedPapers } from '../services/libraryService';
import type { PaperDocument } from '../types/library';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AdminPage() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [adminUser, setAdminUser] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  const [tab, setTab] = useState<'submissions' | 'feedback' | 'analytics'>('submissions');
  const [submissions, setSubmissions] = useState<AdminSubmissionItem[]>([]);
  const [feedback, setFeedback] = useState<AdminFeedbackItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [previewPdf, setPreviewPdf] = useState<{ paper: PaperDocument; title: string } | null>(
    null
  );
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [redactingSubmission, setRedactingSubmission] = useState<AdminSubmissionItem | null>(null);
  const [publishingSubmission, setPublishingSubmission] = useState<AdminSubmissionItem | null>(
    null
  );
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  async function loadOverview() {
    setLoadingData(true);
    setDataError(null);
    try {
      const data = await fetchAdminOverview();
      setSubmissions(data.submissions);
      setFeedback(data.feedback);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchAdminSession()
      .then((session) => {
        if (!active) return;
        if (session?.username) {
          setAdminUser(session.username);
          loadOverview();
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await adminLogin(username.trim(), password);
      setAdminUser(res.username);
      setPassword('');
      await loadOverview();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Invalid username or password.');
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    await adminLogout();
    setAdminUser(null);
    setSubmissions([]);
    setFeedback([]);
  }

  async function handleStatus(id: number, status: 'pending' | 'approved' | 'rejected') {
    const updated = await updateSubmissionStatus(id, status);
    setSubmissions((prev) => prev.map((s) => (s.id === id ? { ...s, ...updated } : s)));
    await refreshApprovedPapers();
  }

  async function handleDeleteSubmission(id: number) {
    await deleteSubmission(id);
    setSubmissions((prev) => prev.filter((s) => s.id !== id));
    await refreshApprovedPapers();
  }

  function handleRedactionSaved(updatedFile: {
    id: number;
    fileName: string;
    mimeType: string;
    fileSize: number;
  }) {
    setSubmissions((prev) =>
      prev.map((s) => (s.id === updatedFile.id ? { ...s, ...updatedFile } : s))
    );
    setActionNotice(
      `Saved updated PDF "${updatedFile.fileName}" (rotations & redactions applied).`
    );
    void refreshApprovedPapers();
  }

  function handleTargetUpdated(updated: AdminSubmissionItem) {
    setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
    setActionNotice(
      `Approved & listed "${updated.targetSubjectTitle || updated.subject || updated.fileName}" (${updated.contributorName || 'Contributor'}) on the PYQ site.`
    );
  }

  async function handleDeleteFeedback(id: number) {
    await deleteFeedback(id);
    setFeedback((prev) => prev.filter((f) => f.id !== id));
  }

  function openSubmissionPreview(item: AdminSubmissionItem) {
    const fileUrl = getAdminFileUrl(item.id, false);
    const subjectLabel = item.subject || 'Subject not specified';
    if (item.mimeType === 'application/pdf') {
      setPreviewPdf({
        title: `${item.course} / ${item.semester} / ${subjectLabel}`,
        paper: {
          id: `admin-upload-${item.id}`,
          year: item.examYear || new Date(item.createdAt).getFullYear(),
          title: subjectLabel,
          subtitle: item.fileName,
          fileName: item.fileName,
          fileSize: formatBytes(item.fileSize),
          pdfUrl: fileUrl,
        },
      });
    } else {
      setPreviewImage({
        url: fileUrl,
        title: `${subjectLabel} — ${item.fileName}`,
      });
    }
  }

  if (checkingSession) {
    return (
      <PageNavHeader
        backTo="/"
        backLabel="Back"
        eyebrow="ADMIN PORTAL"
        title="Checking session..."
      />
    );
  }

  if (!adminUser) {
    return (
      <>
        <PageNavHeader
          backTo="/"
          backLabel="Back"
          eyebrow="RESTRICTED ACCESS"
          title="Admin Login"
          subtitle="Sign in to view uploaded question papers and student feedback."
        />

        <form className="analysis-topic-card" style={{ maxWidth: '460px' }} onSubmit={handleLogin}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="folder-icon-tile" style={{ width: '42px', height: '42px' }}>
              <Lock size={20} />
            </div>
            <div>
              <span className="micro-label">AUTHENTICATION</span>
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Admin Credentials</h2>
            </div>
          </div>

          <label className="form-field">
            <span className="form-label">Username</span>
            <input
              type="text"
              className="form-input"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>

          <label className="form-field">
            <span className="form-label">Password</span>
            <input
              type="password"
              className="form-input"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          {loginError && <div className="form-alert form-alert-error">{loginError}</div>}

          <button type="submit" className="btn-analyzer" disabled={loginLoading}>
            <Lock size={16} />
            <span>{loginLoading ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>
      </>
    );
  }

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  return (
    <>
      <PageNavHeader
        backTo="/"
        backLabel="Home"
        eyebrow={`SIGNED IN AS ${adminUser.toUpperCase()}`}
        title="Admin Dashboard"
        subtitle="Review student-submitted PYQ PDFs/images and feedback stored in PostgreSQL."
        rightAction={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-outline"
              onClick={loadOverview}
              disabled={loadingData}
            >
              <RefreshCw size={15} />
              <span>Refresh</span>
            </button>
            <button type="button" className="btn-outline" onClick={handleLogout}>
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>
        }
      />

      <div className="card-grid card-grid-3">
        <div className="analysis-topic-card">
          <span className="micro-label-muted">UPLOADED PAPERS</span>
          <strong style={{ fontSize: '28px', fontWeight: 700 }}>{submissions.length}</strong>
        </div>
        <div className="analysis-topic-card">
          <span className="micro-label-muted">PENDING REVIEW</span>
          <strong style={{ fontSize: '28px', fontWeight: 700, color: '#92400e' }}>
            {pendingCount}
          </strong>
        </div>
        <div className="analysis-topic-card">
          <span className="micro-label-muted">FEEDBACK MESSAGES</span>
          <strong style={{ fontSize: '28px', fontWeight: 700 }}>{feedback.length}</strong>
        </div>
      </div>

      {dataError && <div className="form-alert form-alert-error">{dataError}</div>}
      {actionNotice && (
        <div className="form-alert form-alert-success">
          <Check size={16} />
          <span>{actionNotice}</span>
        </div>
      )}

      <div className="analysis-filter-row" role="tablist">
        <button
          type="button"
          className={`filter-chip ${tab === 'submissions' ? 'filter-chip-active' : ''}`}
          onClick={() => setTab('submissions')}
        >
          <FileText size={15} />
          <span>Uploaded Papers ({submissions.length})</span>
        </button>
        <button
          type="button"
          className={`filter-chip ${tab === 'feedback' ? 'filter-chip-active' : ''}`}
          onClick={() => setTab('feedback')}
        >
          <MessageSquare size={15} />
          <span>Feedback ({feedback.length})</span>
        </button>
        <button
          type="button"
          className={`filter-chip ${tab === 'analytics' ? 'filter-chip-active' : ''}`}
          onClick={() => setTab('analytics')}
        >
          <BarChart3 size={15} />
          <span>Site Analytics</span>
        </button>
      </div>

      {tab === 'analytics' ? (
        <AnalyticsDashboard />
      ) : tab === 'submissions' ? (
        submissions.length === 0 ? (
          <div className="dashed-banner">
            <p className="dashed-banner-title">No uploaded papers yet</p>
            <p className="dashed-banner-text">
              Papers submitted by students via /contribute will appear here.
            </p>
          </div>
        ) : (
          <div className="card-stack">
            {submissions.map((item) => {
              const isPdf = item.mimeType === 'application/pdf';
              return (
                <article key={item.id} className="analysis-topic-card">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        className={`badge-pill ${
                          item.status === 'approved'
                            ? 'badge-priority-high'
                            : item.status === 'rejected'
                              ? 'badge-priority-core'
                              : 'badge-priority-medium'
                        }`}
                      >
                        {item.status.toUpperCase()}
                      </span>
                      <span className="badge-year">{item.course}</span>
                      <span className="badge-year">{item.semester}</span>
                      {item.examYear && <span className="badge-year">{item.examYear}</span>}
                    </div>
                    <span className="micro-label-muted">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <div>
                    <h3 style={{ fontSize: '17px', fontWeight: 700 }}>
                      {item.subject || 'Subject not specified'}
                    </h3>
                    <p style={{ fontSize: '13.5px', color: 'var(--ink-muted)', marginTop: '4px' }}>
                      {isPdf ? 'PDF' : 'Image'} · {item.fileName} · {formatBytes(item.fileSize)}
                      {item.uploaderName ? ` · Uploaded by ${item.uploaderName}` : ''}
                    </p>
                    {item.notes && (
                      <p style={{ fontSize: '13.5px', marginTop: '6px' }}>Notes: {item.notes}</p>
                    )}
                    {item.status === 'approved' && (
                      <p
                        style={{
                          fontSize: '12.5px',
                          color: 'var(--accent)',
                          fontWeight: 600,
                          marginTop: '6px',
                        }}
                      >
                        Live on Site: {item.targetCourseTitle || item.course} /{' '}
                        {(item.targetSemesterId || item.semester).replace('sem-', 'Semester ')} /{' '}
                        {item.targetSubjectTitle || item.subject || 'General Paper'} (
                        {item.targetPaperType === 'practical' ? 'Practical' : 'Theory'}) ·
                        Contributor: {item.contributorName || item.uploaderName || 'GEHU Contributor'}
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => openSubmissionPreview(item)}
                    >
                      {isPdf ? <Eye size={15} /> : <ImageIcon size={15} />}
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => setRedactingSubmission(item)}
                      title="Rotate horizontal pages or hide Roll No / personal details"
                    >
                      <Eraser size={15} />
                      <span>Rotate / Hide Roll No</span>
                    </button>
                    <a
                      href={getAdminFileUrl(item.id, true)}
                      download={item.fileName}
                      className="btn-outline"
                    >
                      <Download size={15} />
                      <span>Download</span>
                    </a>
                    <button
                      type="button"
                      className={item.status === 'approved' ? 'btn-outline' : 'btn-analyzer'}
                      onClick={() => setPublishingSubmission(item)}
                      style={
                        item.status === 'approved'
                          ? undefined
                          : { minHeight: '38px', padding: '8px 14px', fontSize: '13px' }
                      }
                    >
                      {item.status === 'approved' ? (
                        <>
                          <FolderTree size={15} />
                          <span>Edit Path / Contributor</span>
                        </>
                      ) : (
                        <>
                          <Check size={15} />
                          <span>Set Path &amp; Approve</span>
                        </>
                      )}
                    </button>
                    {item.status !== 'rejected' && (
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => handleStatus(item.id, 'rejected')}
                      >
                        <X size={15} />
                        <span>Reject</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => handleDeleteSubmission(item.id)}
                    >
                      <Trash2 size={15} />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : feedback.length === 0 ? (
        <div className="dashed-banner">
          <p className="dashed-banner-title">No feedback messages yet</p>
          <p className="dashed-banner-text">
            Feedback submitted by students via /contribute will appear here.
          </p>
        </div>
      ) : (
        <div className="card-stack">
          {feedback.map((item) => (
            <article key={item.id} className="analysis-topic-card">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="badge-pill">{item.category}</span>
                  {item.rating && <span className="badge-year">Rating: {item.rating}/5</span>}
                  {item.name && <span className="badge-year">{item.name}</span>}
                  {item.email && <span className="badge-year">{item.email}</span>}
                </div>
                <span className="micro-label-muted">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </div>

              <p style={{ fontSize: '14.5px', lineHeight: 1.55 }}>{item.message}</p>

              <div>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => handleDeleteFeedback(item.id)}
                >
                  <Trash2 size={15} />
                  <span>Delete</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <PdfPreviewModal
        paper={previewPdf?.paper ?? null}
        subjectTitle={previewPdf?.title ?? ''}
        onClose={() => setPreviewPdf(null)}
      />

      <PdfRedactorModal
        submission={redactingSubmission}
        onClose={() => setRedactingSubmission(null)}
        onSaved={handleRedactionSaved}
      />

      <PublishTargetModal
        submission={publishingSubmission}
        onClose={() => setPublishingSubmission(null)}
        onUpdated={handleTargetUpdated}
      />

      {previewImage && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewImage(null)}
        >
          <div className="modal-panel pdf-viewer-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pdf-viewer-header">
              <h2 style={{ fontSize: '16px', fontWeight: 700 }}>{previewImage.title}</h2>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setPreviewImage(null)}
                aria-label="Close image preview"
              >
                <X size={16} />
              </button>
            </div>
            <div className="pdf-canvas-scroll" style={{ textAlign: 'center' }}>
              <img
                src={previewImage.url}
                alt={previewImage.title}
                style={{ maxWidth: '100%', height: 'auto', borderRadius: '8px' }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
