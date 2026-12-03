import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, MessageSquareHeart, Send, ThumbsDown, ThumbsUp } from 'lucide-react';
import { submitFeedback } from '../services/apiService';

interface AnalysisReviewCardProps {
  courseTitle: string;
  semesterTitle: string;
  subjectTitle: string;
  categoryLabel: string;
  scopeLabel: string;
  reviewKey: string;
}

type HelpfulVote = 'yes' | 'no' | null;

export function AnalysisReviewCard({
  courseTitle,
  semesterTitle,
  subjectTitle,
  categoryLabel,
  scopeLabel,
  reviewKey,
}: AnalysisReviewCardProps) {
  const voteStorageKey = `gehu_analysis_vote_${reviewKey}`;
  const reviewStorageKey = `gehu_analysis_review_${reviewKey}`;
  const subjectContext = `${courseTitle} · ${semesterTitle} · ${subjectTitle} (${categoryLabel} · ${scopeLabel})`;

  const [vote, setVote] = useState<HelpfulVote>(null);
  const [voteSending, setVoteSending] = useState(false);
  const [voteSaved, setVoteSaved] = useState(false);

  const [comment, setComment] = useState('');
  const [studentName, setStudentName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setComment('');
    setError(null);
    setVoteSending(false);
    try {
      const savedVote = sessionStorage.getItem(voteStorageKey);
      if (savedVote === 'yes' || savedVote === 'no') {
        setVote(savedVote);
        setVoteSaved(true);
      } else {
        setVote(null);
        setVoteSaved(false);
      }
      setSubmitted(sessionStorage.getItem(reviewStorageKey) === '1');
    } catch {
      setVote(null);
      setVoteSaved(false);
      setSubmitted(false);
    }
  }, [voteStorageKey, reviewStorageKey]);

  async function handleInstantVote(selected: 'yes' | 'no') {
    if (voteSending || voteSaved) return;
    setError(null);
    setVote(selected);
    setVoteSending(true);

    const voteLabel = selected === 'yes' ? 'Helpful: Yes' : 'Helpful: Not helpful';
    try {
      await submitFeedback({
        category: 'analysis-vote',
        rating: selected === 'yes' ? 5 : 2,
        message: `[${voteLabel}] ${subjectContext}`,
      });
      setVoteSaved(true);
      try {
        sessionStorage.setItem(voteStorageKey, selected);
      } catch {
        // Ignore storage errors
      }
    } catch (err) {
      setVote(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save vote right now. Please try again in a moment.'
      );
    } finally {
      setVoteSending(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedComment = comment.trim();
    if (trimmedComment.length < 3) {
      setError('Please write at least a short suggestion (3+ characters) to submit a review.');
      return;
    }

    const helpfulTag =
      vote === 'yes'
        ? 'Suggestion · Helpful: Yes'
        : vote === 'no'
          ? 'Suggestion · Helpful: Not helpful'
          : 'Suggestion';

    setSubmitting(true);
    try {
      await submitFeedback({
        name: studentName.trim() || undefined,
        category: 'analysis-review',
        message: `[${helpfulTag}] ${subjectContext}\n${trimmedComment}`,
        rating: vote === 'yes' ? 5 : vote === 'no' ? 2 : undefined,
      });
      setSubmitted(true);
      try {
        sessionStorage.setItem(reviewStorageKey, '1');
      } catch {
        // Ignore storage errors
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send suggestion right now. Please try again in a moment.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <section
        className="analysis-topic-card analyzer-callout-card analysis-review-card"
        aria-label="Analysis feedback"
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="folder-icon-tile" style={{ width: '42px', height: '42px' }}>
              <CheckCircle2 size={20} />
            </div>
            <div>
              <span className="micro-label">SUGGESTION SUBMITTED</span>
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginTop: '2px' }}>
                Thank you for helping improve {subjectTitle}!
              </h3>
              <p className="dashed-banner-text" style={{ marginTop: '2px' }}>
                Your suggestion has been saved for the next update.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              setSubmitted(false);
              setComment('');
            }}
          >
            Send another note
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="analysis-topic-card analysis-review-card"
      aria-label="Rate this topic analysis"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div className="folder-icon-tile" style={{ width: '42px', height: '42px' }}>
          <MessageSquareHeart size={20} />
        </div>
        <div>
          <span className="micro-label">QUICK FEEDBACK</span>
          <h3 style={{ fontSize: '17px', fontWeight: 700, marginTop: '2px' }}>
            Was this Analysis page helpful?
          </h3>
          <p className="dashed-banner-text" style={{ marginTop: '2px' }}>
            One tap saves your vote directly — no submit needed unless you want to write a
            suggestion below.
          </p>
        </div>
      </div>

      <div className="analysis-review-votes" role="group" aria-label="Was this helpful">
        <button
          type="button"
          className={`review-vote-btn ${vote === 'yes' ? 'review-vote-yes-active' : ''}`}
          onClick={() => handleInstantVote('yes')}
          disabled={voteSending || voteSaved}
          aria-pressed={vote === 'yes'}
        >
          <ThumbsUp size={15} />
          <span>
            {voteSending && vote === 'yes' ? 'Saving...' : 'Yes, very helpful'}
          </span>
        </button>

        <button
          type="button"
          className={`review-vote-btn ${vote === 'no' ? 'review-vote-no-active' : ''}`}
          onClick={() => handleInstantVote('no')}
          disabled={voteSending || voteSaved}
          aria-pressed={vote === 'no'}
        >
          <ThumbsDown size={15} />
          <span>
            {voteSending && vote === 'no' ? 'Saving...' : 'Not helpful'}
          </span>
        </button>
      </div>

      {voteSaved && (
        <div className="form-alert form-alert-success">
          <CheckCircle2 size={16} />
          <span>
            Vote saved for <strong>{courseTitle} · {subjectTitle}</strong>! Want to suggest how we
            can make it better? Write below (optional).
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <label className="form-field">
          <span className="form-label">
            How can we make it better?{' '}
            <span style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>
              (only fill if you want to send a review)
            </span>
          </span>
          <textarea
            className="form-input"
            rows={3}
            maxLength={1500}
            placeholder="Missing any important topic, wrong info, or a feature you'd love to see?"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </label>

        <div className="analysis-review-footer">
          <input
            type="text"
            className="form-input analysis-review-name"
            maxLength={80}
            placeholder="Your name (optional)"
            aria-label="Your name (optional)"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
          />

          <button type="submit" className="btn-analyzer" disabled={submitting}>
            <Send size={15} />
            <span>{submitting ? 'Sending review...' : 'Submit Review'}</span>
          </button>
        </div>

        {error && <div className="form-alert form-alert-error">{error}</div>}
      </form>
    </section>
  );
}
