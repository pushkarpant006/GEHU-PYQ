import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Download, Eye, FileText, FileX2, Sparkles } from 'lucide-react';
import { PageNavHeader } from '../components/PageNavHeader';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import { getPapersForSubject, getSubjectById } from '../services/libraryService';
import type { PaperDocument, PaperType } from '../types/library';

export function PaperListPage() {
  const {
    courseId = '',
    yearId = '',
    semesterId = '',
    subjectId = '',
    paperType = 'theory',
  } = useParams();

  const normalizedType: PaperType = paperType === 'practical' ? 'practical' : 'theory';
  const { course, year, semester, subject } = getSubjectById(
    courseId,
    yearId,
    semesterId,
    subjectId
  );

  const [selectedPaper, setSelectedPaper] = useState<PaperDocument | null>(null);

  if (!course || !year || !semester || !subject) {
    return (
      <PageNavHeader
        backTo="/"
        backLabel="Back"
        eyebrow="NOT FOUND"
        title="Papers not found"
        subtitle="Go back to browse courses."
      />
    );
  }

  const papers = getPapersForSubject(subject, normalizedType);
  const subjectPath = `/course/${course.id}/year/${year.id}/semester/${semester.id}/subject/${subject.id}`;
  const categoryLabel = normalizedType === 'theory' ? 'Theory' : 'Practical';

  return (
    <>
      <PageNavHeader
        backTo={subjectPath}
        backLabel="Back"
        eyebrow={`${course.title} / ${year.title} / ${semester.title} / ${subject.title}`}
        title={categoryLabel}
        subtitle="Tap any paper below — raat ke 2 baje WhatsApp groups chhanne se toh better hi hai 😮‍💨📄"
      />

      <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="section-header">
          <h2 className="section-title">PDF LIBRARY</h2>
          <span className="micro-label-muted">
            {String(papers.length).padStart(2, '0')} PAPER{papers.length === 1 ? '' : 'S'}
          </span>
        </div>

        {papers.length > 0 && (
          <div className="analyzer-callout-card">
            <div className="analyzer-callout-info">
              <div className="folder-icon-tile" style={{ width: '44px', height: '44px' }}>
                <Sparkles size={20} strokeWidth={2} />
              </div>
              <div style={{ minWidth: 0 }}>
                <span className="micro-label">⚡ LAST-NIGHT SHORTCUT</span>
                <h3 className="analyzer-callout-title">
                  Saare PDFs Padhne Ka Time Nahi Hai? 👀
                </h3>
                <p className="analyzer-callout-desc">
                  Smart ban, majdoor nahi 🧠 — yahaan dekho kaunse questions har saal chapte hain
                  before you panic-scroll {papers.length} PDF{papers.length === 1 ? '' : 's'} 🏃‍♂️💨
                </p>
              </div>
            </div>

            <Link
              to={`${subjectPath}/${normalizedType}/analysis`}
              className="btn-analyzer analyzer-callout-btn"
            >
              <Sparkles size={16} />
              <span>Show Repeated Gold 🏆</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        )}

        {papers.length === 0 ? (
          <div className="dashed-banner" style={{ alignItems: 'flex-start', padding: '24px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FileX2 size={18} color="var(--accent)" />
              <h3 className="dashed-banner-title">Paper Gayab Hai Bhai 🕳️💀</h3>
            </div>
            <p className="dashed-banner-text">
              Seniors ne abhi tak {categoryLabel.toLowerCase()} paper upload nahi kiya for{' '}
              <strong>{subject.title}</strong>... lagta hai aaj notes aur dost ke bharose jaana
              padega 🫂🙏
            </p>
          </div>
        ) : (
          <div className="card-stack">
            {papers.map((paper) => (
              <div
                key={paper.id}
                role="button"
                tabIndex={0}
                className="list-card list-card-interactive list-card-clickable"
                onClick={() => setSelectedPaper(paper)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedPaper(paper);
                  }
                }}
                aria-label={`Open ${paper.title} PDF`}
              >
                <div className="list-card-left">
                  <div className="folder-icon-tile">
                    <FileText size={20} strokeWidth={1.9} />
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <h3 className="folder-card-title" style={{ fontSize: '16px' }}>
                      {paper.title}
                    </h3>
                    <p
                      className="folder-card-subtitle"
                      style={{
                        fontSize: '13px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {paper.fileName} · {paper.fileSize}
                    </p>
                    {paper.contributedBy && (
                      <span className="contributor-pill">
                        🙏 Contributed by <strong>{paper.contributedBy}</strong> · Thank you!
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <span className="btn-secondary">
                    <Eye size={15} />
                    <span>View PDF</span>
                  </span>

                  <a
                    href={encodeURI(paper.pdfUrl)}
                    download={paper.fileName}
                    className="btn-outline"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Download ${paper.fileName}`}
                    title="Download PDF"
                  >
                    <Download size={15} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <PdfPreviewModal
        paper={selectedPaper}
        subjectTitle={`${subject.title} / ${categoryLabel}`}
        onClose={() => setSelectedPaper(null)}
      />
    </>
  );
}
