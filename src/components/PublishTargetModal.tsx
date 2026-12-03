import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Dices, FolderTree, Loader2, X } from 'lucide-react';
import {
  updateAdminSubmission,
  type AdminSubmissionItem,
} from '../services/apiService';
import {
  getBaseCourses,
  getYearIdForSemester,
  pickRandomContributorName,
  refreshApprovedPapers,
  slugifyLibraryId,
} from '../services/libraryService';
import type { SubjectItem } from '../types/library';

interface PublishTargetModalProps {
  submission: AdminSubmissionItem | null;
  onClose: () => void;
  onUpdated: (updated: AdminSubmissionItem) => void;
}

function inferCourseId(rawCourse: string): string {
  const norm = rawCourse.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (norm === 'btech') return 'btech';
  if (norm === 'bca') return 'bca';
  if (norm === 'bba') return 'bba';
  if (norm === 'bcom') return 'bcom';
  return 'custom';
}

function inferSemesterId(rawSemester: string): string {
  const m = rawSemester.match(/\d+/);
  const num = m ? Number.parseInt(m[0], 10) : 1;
  const clamped = Number.isFinite(num) && num >= 1 && num <= 8 ? num : 1;
  return `sem-${clamped}`;
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function extractSubjectCode(text: string): string {
  const match = text.match(/\b([A-Za-z]{2,5})\s*[-_]?\s*(\d{3})\b/);
  if (!match) return '';
  return `${match[1].toUpperCase()}-${match[2]}`;
}

function splitSubjectTitleAndCode(raw: string): { title: string; code: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { title: '', code: '' };

  const parenMatch = trimmed.match(/^(.*?)\s*\(([A-Za-z]{2,5}\s*[-_]?\s*\d{3})\)\s*$/);
  if (parenMatch) {
    return {
      title: parenMatch[1].trim() || trimmed,
      code: extractSubjectCode(parenMatch[2]),
    };
  }

  const code = extractSubjectCode(trimmed);
  return { title: trimmed, code };
}

function findBestMatchingSubject(
  subjects: SubjectItem[],
  submission: AdminSubmissionItem
): SubjectItem | undefined {
  if (subjects.length === 0) return undefined;

  if (submission.targetSubjectId) {
    const byTargetId = subjects.find((s) => s.id === submission.targetSubjectId);
    if (byTargetId) return byTargetId;
  }

  const candidates = [submission.subject || '', submission.fileName || ''].filter(Boolean);
  for (const raw of candidates) {
    const trimmed = raw.trim();
    const normRaw = normalizeToken(trimmed);
    const extractedCode = extractSubjectCode(trimmed);
    const normCode = normalizeToken(extractedCode);

    const exact = subjects.find(
      (s) =>
        normalizeToken(s.id) === normRaw ||
        (normCode && normalizeToken(s.code) === normCode) ||
        normalizeToken(s.title) === normRaw
    );
    if (exact) return exact;

    const partial = subjects.find((s) => {
      const sTitle = normalizeToken(s.title);
      const sCode = normalizeToken(s.code);
      return (
        (normCode && sCode && sTitle.includes(normCode)) ||
        (normRaw.length >= 3 && sTitle.includes(normRaw)) ||
        (sCode.length >= 4 && normRaw.includes(sCode))
      );
    });
    if (partial) return partial;
  }

  return undefined;
}

function inferExamYear(submission: AdminSubmissionItem): string {
  if (submission.examYear && submission.examYear >= 2000 && submission.examYear <= 2100) {
    return String(submission.examYear);
  }
  const combined = `${submission.notes || ''} ${submission.fileName || ''}`;
  const yearMatch = combined.match(/\b(20[1-3]\d)\b/);
  if (yearMatch) return yearMatch[1];
  return String(new Date(submission.createdAt).getFullYear());
}

export function PublishTargetModal({ submission, onClose, onUpdated }: PublishTargetModalProps) {
  const baseCourses = useMemo(() => getBaseCourses(), []);

  const [courseId, setCourseId] = useState('btech');
  const [customCourseTitle, setCustomCourseTitle] = useState('');
  const [semesterId, setSemesterId] = useState('sem-1');
  const [subjectChoice, setSubjectChoice] = useState<string>('__custom__');
  const [customSubjectTitle, setCustomSubjectTitle] = useState('');
  const [customSubjectCode, setCustomSubjectCode] = useState('');
  const [paperType, setPaperType] = useState<'theory' | 'practical'>('theory');
  const [examYear, setExamYear] = useState('2025');
  const [paperTitle, setPaperTitle] = useState('2025 · End Term');
  const [fileName, setFileName] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableSubjects = useMemo(() => {
    const course = baseCourses.find((c) => c.id === courseId);
    if (!course) return [];
    const yearId = getYearIdForSemester(semesterId);
    const year = course.years.find((y) => y.id === yearId);
    const sem = year?.semesters.find((s) => s.id === semesterId);
    return sem?.subjects ?? [];
  }, [baseCourses, courseId, semesterId]);

  // Pre-fill all fields automatically from whatever the student provided on upload
  useEffect(() => {
    if (!submission) return;
    setError(null);

    const initCourseId = submission.targetCourseId || inferCourseId(submission.course);
    const matchesBaseCourse = baseCourses.some((c) => c.id === initCourseId);
    const nextCourseId = matchesBaseCourse ? initCourseId : 'custom';
    setCourseId(nextCourseId);
    setCustomCourseTitle(
      matchesBaseCourse ? '' : submission.targetCourseTitle || submission.course || 'Other'
    );

    const initSemId = submission.targetSemesterId || inferSemesterId(submission.semester);
    setSemesterId(initSemId);

    const yr = inferExamYear(submission);
    setExamYear(yr);

    const hintText = `${submission.notes || ''} ${submission.fileName || ''}`.toLowerCase();
    const inferredType: 'theory' | 'practical' =
      submission.targetPaperType === 'practical' ||
      hintText.includes('practical') ||
      hintText.includes('lab') ||
      hintText.includes('viva')
        ? 'practical'
        : 'theory';
    setPaperType(inferredType);

    const defaultTitle =
      submission.targetPaperTitle ||
      (hintText.includes('mid')
        ? `${yr} · Mid Term`
        : hintText.includes('sessional')
          ? `${yr} · Sessional`
          : inferredType === 'practical'
            ? `${yr} · Practical Lab Exam`
            : `${yr} · End Term`);
    setPaperTitle(defaultTitle);
    setFileName(submission.fileName);

    setContributorName(submission.contributorName ?? submission.uploaderName ?? '');

    const targetCourse = baseCourses.find((c) => c.id === nextCourseId);
    const targetYear = targetCourse?.years.find((y) => y.id === getYearIdForSemester(initSemId));
    const targetSem = targetYear?.semesters.find((s) => s.id === initSemId);
    const subjects = targetSem?.subjects ?? [];

    const matched = findBestMatchingSubject(subjects, submission);
    if (matched) {
      setSubjectChoice(matched.id);
      setCustomSubjectTitle(matched.title);
      setCustomSubjectCode(matched.code);
    } else {
      setSubjectChoice('__custom__');
      const rawSubject = submission.targetSubjectTitle || submission.subject || '';
      const parsed = splitSubjectTitleAndCode(rawSubject);
      const fallbackCode =
        submission.targetSubjectCode || parsed.code || extractSubjectCode(submission.fileName);
      setCustomSubjectTitle(parsed.title || fallbackCode);
      setCustomSubjectCode(fallbackCode);
    }
  }, [submission, baseCourses]);

  useEffect(() => {
    if (!submission) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submission, saving, onClose]);

  if (!submission) return null;

  function handleCourseChange(nextCourse: string) {
    setCourseId(nextCourse);
    const courseObj = baseCourses.find((c) => c.id === nextCourse);
    const yearObj = courseObj?.years.find((y) => y.id === getYearIdForSemester(semesterId));
    const semObj = yearObj?.semesters.find((s) => s.id === semesterId);
    const nextSubjects = semObj?.subjects ?? [];
    if (!nextSubjects.some((s) => s.id === subjectChoice)) {
      const matched = submission ? findBestMatchingSubject(nextSubjects, submission) : undefined;
      if (matched) {
        setSubjectChoice(matched.id);
      } else {
        setSubjectChoice('__custom__');
      }
    }
  }

  function handleSemesterChange(nextSem: string) {
    setSemesterId(nextSem);
    const courseObj = baseCourses.find((c) => c.id === courseId);
    const yearObj = courseObj?.years.find((y) => y.id === getYearIdForSemester(nextSem));
    const semObj = yearObj?.semesters.find((s) => s.id === nextSem);
    const nextSubjects = semObj?.subjects ?? [];
    if (!nextSubjects.some((s) => s.id === subjectChoice)) {
      const matched = submission ? findBestMatchingSubject(nextSubjects, submission) : undefined;
      if (matched) {
        setSubjectChoice(matched.id);
      } else {
        setSubjectChoice('__custom__');
      }
    }
  }

  const selectedCourseObj = baseCourses.find((c) => c.id === courseId);
  const resolvedCourseTitle =
    courseId === 'custom' ? customCourseTitle.trim() || 'Other' : selectedCourseObj?.title || 'B.Tech';
  const resolvedCourseId =
    courseId === 'custom' ? slugifyLibraryId(resolvedCourseTitle) : courseId;
  const resolvedYearId = getYearIdForSemester(semesterId);

  const selectedSubjectObj = availableSubjects.find((s) => s.id === subjectChoice);
  const resolvedSubjectTitle =
    subjectChoice !== '__custom__' && selectedSubjectObj
      ? selectedSubjectObj.title
      : customSubjectTitle.trim();
  const resolvedSubjectCode =
    subjectChoice !== '__custom__' && selectedSubjectObj
      ? selectedSubjectObj.code
      : customSubjectCode.trim();
  const resolvedSubjectId =
    subjectChoice !== '__custom__' && selectedSubjectObj
      ? selectedSubjectObj.id
      : slugifyLibraryId(resolvedSubjectCode || resolvedSubjectTitle || 'general');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!submission) return;
    setError(null);

    if (!resolvedSubjectTitle) {
      setError('Please select an existing subject or enter a subject name.');
      return;
    }

    const parsedYear = Number.parseInt(examYear, 10);
    if (!Number.isFinite(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      setError('Please enter a valid exam year (e.g. 2025).');
      return;
    }

    const finalContributor = contributorName.trim() || pickRandomContributorName();

    setSaving(true);
    try {
      const updated = await updateAdminSubmission(submission.id, {
        status: 'approved',
        examYear: parsedYear,
        fileName: fileName.trim() || submission.fileName,
        targetCourseId: resolvedCourseId,
        targetCourseTitle: resolvedCourseTitle,
        targetYearId: resolvedYearId,
        targetSemesterId: semesterId,
        targetSubjectId: resolvedSubjectId,
        targetSubjectTitle: resolvedSubjectTitle,
        targetSubjectCode: resolvedSubjectCode,
        targetPaperType: paperType,
        targetPaperTitle: paperTitle.trim() || `${parsedYear} · End Term`,
        contributorName: finalContributor,
      });
      await refreshApprovedPapers();
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve and publish paper.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Specify Upload Location and Approve PYQ"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="pdf-viewer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div className="folder-icon-tile" style={{ width: '40px', height: '40px' }}>
              <FolderTree size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <span className="micro-label">PUBLISH TO DATABASE LIBRARY</span>
              <h2 style={{ fontSize: '16px', fontWeight: 700 }}>
                Specify Target Location &amp; Contributor
              </h2>
            </div>
          </div>

          <button
            type="button"
            className="btn-outline"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            style={{ minHeight: '38px', padding: '6px 10px' }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          className="form-alert"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--ink-muted)',
            fontSize: '12.5px',
          }}
        >
          <span>
            <strong style={{ color: 'var(--ink-primary)' }}>Auto-filled from upload:</strong>{' '}
            {submission.course} / {submission.semester}
            {submission.subject ? ` / ${submission.subject}` : ''}
            {submission.examYear ? ` · ${submission.examYear}` : ''}
            {submission.uploaderName ? ` · By ${submission.uploaderName}` : ''}
            {submission.notes ? ` · "${submission.notes}"` : ''}
          </span>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="form-grid">
            <label className="form-field">
              <span className="form-label">Course *</span>
              <select
                className="form-input"
                value={courseId}
                onChange={(e) => handleCourseChange(e.target.value)}
              >
                {baseCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.fullName})
                  </option>
                ))}
                <option value="custom">+ Custom Course</option>
              </select>
            </label>

            {courseId === 'custom' ? (
              <label className="form-field">
                <span className="form-label">Custom Course Name *</span>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. MCA"
                  value={customCourseTitle}
                  onChange={(e) => setCustomCourseTitle(e.target.value)}
                  required
                />
              </label>
            ) : (
              <label className="form-field">
                <span className="form-label">Semester *</span>
                <select
                  className="form-input"
                  value={semesterId}
                  onChange={(e) => handleSemesterChange(e.target.value)}
                >
                  {Array.from({ length: 8 }, (_, idx) => {
                    const num = idx + 1;
                    const yr = Math.ceil(num / 2);
                    return (
                      <option key={num} value={`sem-${num}`}>
                        Semester {num} (Year {yr})
                      </option>
                    );
                  })}
                </select>
              </label>
            )}
          </div>

          {courseId === 'custom' && (
            <label className="form-field">
              <span className="form-label">Semester *</span>
              <select
                className="form-input"
                value={semesterId}
                onChange={(e) => handleSemesterChange(e.target.value)}
              >
                {Array.from({ length: 8 }, (_, idx) => {
                  const num = idx + 1;
                  const yr = Math.ceil(num / 2);
                  return (
                    <option key={num} value={`sem-${num}`}>
                      Semester {num} (Year {yr})
                    </option>
                  );
                })}
              </select>
            </label>
          )}

          <label className="form-field">
            <span className="form-label">Subject Folder *</span>
            <select
              className="form-input"
              value={subjectChoice}
              onChange={(e) => setSubjectChoice(e.target.value)}
            >
              {availableSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.title}
                </option>
              ))}
              <option value="__custom__">+ Specify New / Custom Subject Name</option>
            </select>
          </label>

          {subjectChoice === '__custom__' && (
            <div className="form-grid">
              <label className="form-field">
                <span className="form-label">New Subject Name *</span>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Operating Systems"
                  value={customSubjectTitle}
                  onChange={(e) => setCustomSubjectTitle(e.target.value)}
                  required
                />
              </label>

              <label className="form-field">
                <span className="form-label">Subject Code (optional)</span>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. TCS-401"
                  value={customSubjectCode}
                  onChange={(e) => setCustomSubjectCode(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="form-grid">
            <label className="form-field">
              <span className="form-label">Paper Category *</span>
              <select
                className="form-input"
                value={paperType}
                onChange={(e) =>
                  setPaperType(e.target.value === 'practical' ? 'practical' : 'theory')
                }
              >
                <option value="theory">Theory</option>
                <option value="practical">Practical</option>
              </select>
            </label>

            <label className="form-field">
              <span className="form-label">Exam Year *</span>
              <input
                type="number"
                min={2000}
                max={2100}
                className="form-input"
                value={examYear}
                onChange={(e) => setExamYear(e.target.value)}
                required
              />
            </label>
          </div>

          <div className="form-grid">
            <label className="form-field">
              <span className="form-label">Paper Display Name *</span>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 2025 · End Term"
                value={paperTitle}
                onChange={(e) => setPaperTitle(e.target.value)}
                required
              />
            </label>

            <label className="form-field">
              <span className="form-label">PDF File Name</span>
              <input
                type="text"
                className="form-input"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                required
              />
            </label>
          </div>

          <div className="form-field">
            <span className="form-label">
              Contributor Name (leave blank for automatic random name)
            </span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Rohan (or leave blank for random)"
                value={contributorName}
                onChange={(e) => setContributorName(e.target.value)}
              />
              <button
                type="button"
                className="btn-outline"
                onClick={() => setContributorName(pickRandomContributorName())}
                title="Pick a random contributor name"
                style={{ flexShrink: 0 }}
              >
                <Dices size={15} />
                <span>Random</span>
              </button>
            </div>
          </div>

          <div
            className="path-callout"
            style={{ fontSize: '12.5px', padding: '10px 12px' }}
          >
            <span>
              Destination:{' '}
              <strong>
                {resolvedCourseTitle} / {resolvedYearId.replace('year-', 'Year ')} /{' '}
                {semesterId.replace('sem-', 'Semester ')} /{' '}
                {resolvedSubjectTitle || '(Select subject)'} /{' '}
                {paperType === 'practical' ? 'Practical' : 'Theory'}
              </strong>
            </span>
          </div>

          {error && <div className="form-alert form-alert-error">{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-analyzer" disabled={saving}>
              {saving ? <Loader2 size={15} className="pdf-spinner" /> : <Check size={15} />}
              <span>
                {saving
                  ? 'Saving...'
                  : submission.status === 'approved'
                    ? 'Save Target Changes'
                    : 'Approve & List on Site'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
