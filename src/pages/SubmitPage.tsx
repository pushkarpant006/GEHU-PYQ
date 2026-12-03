import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, FileUp, MessageSquarePlus, Send, UploadCloud } from 'lucide-react';
import { PageNavHeader } from '../components/PageNavHeader';
import { submitFeedback, uploadPaperSubmission } from '../services/apiService';
import { getBaseCourses, getYearIdForSemester } from '../services/libraryService';

interface SubmitPageProps {
  initialTab?: 'upload' | 'feedback';
}

export function SubmitPage({ initialTab = 'upload' }: SubmitPageProps) {
  const [tab, setTab] = useState<'upload' | 'feedback'>(initialTab);

  // Upload state
  const [course, setCourse] = useState('B.Tech');
  const [semester, setSemester] = useState('Semester 1');
  const [subject, setSubject] = useState('');
  const [examYear, setExamYear] = useState('2025');
  const [uploaderName, setUploaderName] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const baseCourses = useMemo(() => getBaseCourses(), []);
  const subjectSuggestions = useMemo(() => {
    const courseNorm = course.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const matchedCourse = baseCourses.find((c) => c.id === courseNorm);
    if (!matchedCourse) return [];
    const semMatch = semester.match(/\d+/);
    const semId = semMatch ? `sem-${semMatch[0]}` : 'sem-1';
    const yearId = getYearIdForSemester(semId);
    const year = matchedCourse.years.find((y) => y.id === yearId);
    const sem = year?.semesters.find((s) => s.id === semId);
    return sem?.subjects ?? [];
  }, [baseCourses, course, semester]);

  function handleFileChange(nextFile: File | null) {
    setFile(nextFile);
    if (!nextFile) return;

    const name = nextFile.name;
    const yearMatch = name.match(/\b(20[1-3]\d)\b/);
    if (yearMatch) {
      setExamYear(yearMatch[1]);
    }

    if (!subject.trim()) {
      const codeMatch = name.match(/\b([A-Za-z]{2,5})\s*[-_]?\s*(\d{3})\b/);
      if (codeMatch) {
        const formattedCode = `${codeMatch[1].toUpperCase()}-${codeMatch[2]}`;
        const matched = subjectSuggestions.find(
          (s) => s.code.toUpperCase() === formattedCode
        );
        setSubject(matched ? matched.title : formattedCode);
      }
    }

    if (!notes.trim()) {
      const lower = name.toLowerCase();
      if (lower.includes('practical') || lower.includes('lab')) {
        setNotes('Practical');
      } else if (lower.includes('mid')) {
        setNotes('Mid Term');
      } else if (lower.includes('end')) {
        setNotes('End Term');
      }
    }
  }

  // Feedback state
  const [fbName, setFbName] = useState('');
  const [fbEmail, setFbEmail] = useState('');
  const [fbCategory, setFbCategory] = useState('general');
  const [fbRating, setFbRating] = useState<number>(5);
  const [fbMessage, setFbMessage] = useState('');
  const [fbLoading, setFbLoading] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbSuccess, setFbSuccess] = useState<string | null>(null);

  async function handleUploadSubmit(e: FormEvent) {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!file) {
      setUploadError('Please select a PDF or image file (max 10 MB).');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('course', course.trim());
    formData.append('semester', semester.trim());
    if (subject.trim()) formData.append('subject', subject.trim());
    if (examYear.trim()) formData.append('examYear', examYear.trim());
    if (uploaderName.trim()) formData.append('uploaderName', uploaderName.trim());
    if (notes.trim()) formData.append('notes', notes.trim());

    setUploadLoading(true);
    try {
      const res = await uploadPaperSubmission(formData);
      setUploadSuccess(
        `Uploaded "${res.submission.fileName}" successfully! It has been saved for admin review.`
      );
      setSubject('');
      setNotes('');
      setFile(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setUploadLoading(false);
    }
  }

  async function handleFeedbackSubmit(e: FormEvent) {
    e.preventDefault();
    setFbError(null);
    setFbSuccess(null);

    if (fbMessage.trim().length < 3) {
      setFbError('Please write a message (at least 3 characters).');
      return;
    }

    setFbLoading(true);
    try {
      await submitFeedback({
        name: fbName.trim() || undefined,
        email: fbEmail.trim() || undefined,
        category: fbCategory,
        rating: fbRating,
        message: fbMessage.trim(),
      });
      setFbSuccess('Thank you! Your feedback has been submitted.');
      setFbMessage('');
    } catch (err) {
      setFbError(err instanceof Error ? err.message : 'Could not send feedback.');
    } finally {
      setFbLoading(false);
    }
  }

  return (
    <>
      <PageNavHeader
        backTo="/"
        backLabel="Back"
        eyebrow="STUDENT CONTRIBUTIONS"
        title="Upload PYQ or Send Feedback"
        subtitle="Share missing question papers (PDF or photo) or let us know what to improve."
      />

      <div className="analysis-filter-row" role="tablist" aria-label="Contribution options">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upload'}
          className={`filter-chip ${tab === 'upload' ? 'filter-chip-active' : ''}`}
          onClick={() => setTab('upload')}
        >
          <UploadCloud size={15} />
          <span>Upload PYQ (PDF / Image)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'feedback'}
          className={`filter-chip ${tab === 'feedback' ? 'filter-chip-active' : ''}`}
          onClick={() => setTab('feedback')}
        >
          <MessageSquarePlus size={15} />
          <span>Send Feedback</span>
        </button>
      </div>

      {tab === 'upload' ? (
        <form className="analysis-topic-card" onSubmit={handleUploadSubmit}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="folder-icon-tile" style={{ width: '42px', height: '42px' }}>
              <FileUp size={20} />
            </div>
            <div>
              <span className="micro-label">SHARE QUESTION PAPER</span>
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Upload a PDF or clear photo</h2>
            </div>
          </div>

          <div className="form-grid">
            <label className="form-field">
              <span className="form-label">Course *</span>
              <select
                className="form-input"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
              >
                <option value="B.Tech">B.Tech</option>
                <option value="BCA">BCA</option>
                <option value="BBA">BBA</option>
                <option value="B.Com">B.Com</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label className="form-field">
              <span className="form-label">Semester *</span>
              <select
                className="form-input"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
              >
                {Array.from({ length: 8 }, (_, idx) => `Semester ${idx + 1}`).map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span className="form-label">Subject Name / Paper Code (optional)</span>
              <input
                type="text"
                list="submit-subject-suggestions"
                className="form-input"
                placeholder="e.g. Engineering Chemistry (TCH-101)"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
              <datalist id="submit-subject-suggestions">
                {subjectSuggestions.map((sub) => (
                  <option key={sub.id} value={sub.title} />
                ))}
              </datalist>
            </label>

            <label className="form-field">
              <span className="form-label">Exam Year</span>
              <input
                type="number"
                min={2015}
                max={2035}
                className="form-input"
                placeholder="2025"
                value={examYear}
                onChange={(e) => setExamYear(e.target.value)}
              />
            </label>
          </div>

          <label className="form-field">
            <span className="form-label">Your Name (optional)</span>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Ananya (B.Tech CSE)"
              value={uploaderName}
              onChange={(e) => setUploaderName(e.target.value)}
            />
          </label>

          <label className="form-field">
            <span className="form-label">Notes (optional)</span>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. End Term Dec 2025 / Mid Term"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          <label className="form-field">
            <span className="form-label">Paper File (PDF, PNG, JPG, WEBP — max 10 MB) *</span>
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              className="form-input form-file-input"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              required
            />
          </label>

          {uploadError && <div className="form-alert form-alert-error">{uploadError}</div>}
          {uploadSuccess && (
            <div className="form-alert form-alert-success">
              <CheckCircle2 size={16} />
              <span>{uploadSuccess}</span>
            </div>
          )}

          <div className="form-alert" style={{ backgroundColor: 'var(--bg-tint)', border: '1px solid var(--border-dashed)', color: 'var(--ink-primary)' }}>
            <span>
              <strong>Privacy &amp; Legal Note:</strong> Please try to hide/crop your Roll No before
              uploading (our team also masks personal details before publishing). Papers are shared
              for student exam prep; takedown requests:{' '}
              <a href="mailto:rohangehu@gmail.com" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                rohangehu@gmail.com
              </a>
              .
            </span>
          </div>

          <div>
            <button type="submit" className="btn-analyzer" disabled={uploadLoading}>
              <UploadCloud size={16} />
              <span>{uploadLoading ? 'Uploading...' : 'Upload Paper'}</span>
            </button>
          </div>
        </form>
      ) : (
        <form className="analysis-topic-card" onSubmit={handleFeedbackSubmit}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="folder-icon-tile" style={{ width: '42px', height: '42px' }}>
              <MessageSquarePlus size={20} />
            </div>
            <div>
              <span className="micro-label">FEEDBACK</span>
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>
                Help improve Graphic Era PYQ with Analysis
              </h2>
            </div>
          </div>

          <div className="form-grid">
            <label className="form-field">
              <span className="form-label">Your Name (optional)</span>
              <input
                type="text"
                className="form-input"
                placeholder="Your name"
                value={fbName}
                onChange={(e) => setFbName(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span className="form-label">Email (optional)</span>
              <input
                type="email"
                className="form-input"
                placeholder="you@example.com"
                value={fbEmail}
                onChange={(e) => setFbEmail(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span className="form-label">Category</span>
              <select
                className="form-input"
                value={fbCategory}
                onChange={(e) => setFbCategory(e.target.value)}
              >
                <option value="general">General Feedback</option>
                <option value="missing-paper">Request Missing Paper</option>
                <option value="bug">Report a Bug</option>
                <option value="suggestion">Feature Suggestion</option>
              </select>
            </label>

            <label className="form-field">
              <span className="form-label">Rating</span>
              <select
                className="form-input"
                value={fbRating}
                onChange={(e) => setFbRating(Number(e.target.value))}
              >
                <option value={5}>5 / 5 — Great</option>
                <option value={4}>4 / 5 — Good</option>
                <option value={3}>3 / 5 — Okay</option>
                <option value={2}>2 / 5 — Needs work</option>
                <option value={1}>1 / 5 — Poor</option>
              </select>
            </label>
          </div>

          <label className="form-field">
            <span className="form-label">Message *</span>
            <textarea
              rows={4}
              className="form-input"
              placeholder="Write your feedback, missing paper request, or suggestion..."
              value={fbMessage}
              onChange={(e) => setFbMessage(e.target.value)}
              required
            />
          </label>

          {fbError && <div className="form-alert form-alert-error">{fbError}</div>}
          {fbSuccess && (
            <div className="form-alert form-alert-success">
              <CheckCircle2 size={16} />
              <span>{fbSuccess}</span>
            </div>
          )}

          <div>
            <button type="submit" className="btn-analyzer" disabled={fbLoading}>
              <Send size={16} />
              <span>{fbLoading ? 'Sending...' : 'Submit Feedback'}</span>
            </button>
          </div>
        </form>
      )}
    </>
  );
}
