import { Mail, Scale, ShieldCheck, FileText, AlertTriangle } from 'lucide-react';
import { PageNavHeader } from '../components/PageNavHeader';

export function LegalPage() {
  return (
    <>
      <PageNavHeader
        backTo="/"
        backLabel="Home"
        eyebrow="LEGAL & TRANSPARENCY"
        title="Legal Notice, Disclaimer & Takedown Policy"
        subtitle="Source attribution, student privacy protection, and college/copyright contact details for Graphic Era PYQ with Analysis."
      />

      <div className="card-stack">
        <article className="analysis-topic-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="folder-icon-tile" style={{ width: '40px', height: '40px' }}>
              <FileText size={18} />
            </div>
            <div>
              <span className="micro-label">CONTENT SOURCES &amp; ATTRIBUTION</span>
              <h2 style={{ fontSize: '17px', fontWeight: 700 }}>
                GEHU Google Drive Repository &amp; Student Uploads
              </h2>
            </div>
          </div>
          <p className="dashed-banner-text" style={{ color: 'var(--ink-primary)' }}>
            All previous-year question papers (PYQs) and academic study materials hosted on{' '}
            <strong>Graphic Era PYQ with Analysis</strong> are either sourced from the publicly
            accessible <strong>GEHU (Graphic Era Hill University) Google Drive repository</strong>{' '}
            or voluntarily uploaded and contributed by Graphic Era students for peer exam
            preparation.
          </p>
        </article>

        <article className="analysis-topic-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="folder-icon-tile" style={{ width: '40px', height: '40px' }}>
              <Scale size={18} />
            </div>
            <div>
              <span className="micro-label">NON-AFFILIATION &amp; FAIR USE</span>
              <h2 style={{ fontSize: '17px', fontWeight: 700 }}>
                Independent Student Initiative
              </h2>
            </div>
          </div>
          <p className="dashed-banner-text" style={{ color: 'var(--ink-primary)' }}>
            This platform is an independent, non-commercial, student-built archive created solely to
            help students revise and prepare for university exams. It is{' '}
            <strong>not officially affiliated with, endorsed by, or operated by</strong> Graphic Era
            Hill University (GEHU) or Graphic Era (Deemed to be University). All trademarks, paper
            titles, and university names belong to their respective owners.
          </p>
        </article>

        <article className="analysis-topic-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="folder-icon-tile" style={{ width: '40px', height: '40px' }}>
              <Mail size={18} />
            </div>
            <div>
              <span className="micro-label">TAKEDOWN &amp; COLLEGE GRIEVANCE CONTACT</span>
              <h2 style={{ fontSize: '17px', fontWeight: 700 }}>
                Have an Issue? Contact Us for Prompt Removal
              </h2>
            </div>
          </div>
          <p className="dashed-banner-text" style={{ color: 'var(--ink-primary)' }}>
            If the college/university administration, faculty, or any copyright holder has any
            concern or objection regarding any question paper or content listed on this website,
            please email{' '}
            <a
              href="mailto:rohangehu@gmail.com"
              style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'underline' }}
            >
              rohangehu@gmail.com
            </a>{' '}
            with the paper name or URL. Any verified takedown request will be honored promptly.
          </p>
        </article>

        <article className="analysis-topic-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="folder-icon-tile" style={{ width: '40px', height: '40px' }}>
              <ShieldCheck size={18} />
            </div>
            <div>
              <span className="micro-label">STUDENT PRIVACY</span>
              <h2 style={{ fontSize: '17px', fontWeight: 700 }}>
                Roll Number &amp; Personal Detail Protection
              </h2>
            </div>
          </div>
          <p className="dashed-banner-text" style={{ color: 'var(--ink-primary)' }}>
            Student-submitted question papers are manually reviewed before being published. If a
            student submits a paper containing personal identifiers (such as a University Roll
            Number, name, or seat number), we redact/hide those details before listing the PDF.
            If you spot any personal detail that was missed, please write to{' '}
            <a
              href="mailto:rohangehu@gmail.com"
              style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'underline' }}
            >
              rohangehu@gmail.com
            </a>{' '}
            for immediate redaction or removal.
          </p>
        </article>

        <article className="analysis-topic-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="folder-icon-tile" style={{ width: '40px', height: '40px' }}>
              <AlertTriangle size={18} />
            </div>
            <div>
              <span className="micro-label">STUDY AID DISCLAIMER</span>
              <h2 style={{ fontSize: '17px', fontWeight: 700 }}>
                Topic Analysis &amp; Accuracy
              </h2>
            </div>
          </div>
          <p className="dashed-banner-text" style={{ color: 'var(--ink-primary)' }}>
            Topic frequency analysis and highlighted important topics are statistical study aids
            derived solely from archived past papers. They do not guarantee future exam questions
            or replace official university syllabi and classroom instruction.
          </p>
        </article>
      </div>
    </>
  );
}
