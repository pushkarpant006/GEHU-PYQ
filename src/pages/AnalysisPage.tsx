import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Calendar, FileX2, Flame, Layers, RefreshCw, Repeat, Sparkles } from 'lucide-react';
import { PageNavHeader } from '../components/PageNavHeader';
import {
  ENGINEERING_MEMES,
  getDynamicMemeVerdict,
  getFrequencySarcasmTag,
  getSarcasticPriorityLabel,
} from '../data/sarcasmMemes';
import {
  getPapersForSubject,
  getSubjectAnalysis,
  getSubjectById,
} from '../services/libraryService';
import type { ImportantTopicItem, PaperType } from '../types/library';

type PriorityFilter = 'All' | ImportantTopicItem['priority'];

function getPriorityBadgeClass(priority: ImportantTopicItem['priority']): string {
  if (priority === 'High') return 'badge-pill badge-priority-high';
  if (priority === 'Medium') return 'badge-pill badge-priority-medium';
  return 'badge-pill badge-priority-core';
}

export function AnalysisPage() {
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

  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('All');
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [nightBeforeMode, setNightBeforeMode] = useState(false);
  const [memeIndex, setMemeIndex] = useState(0);
  const [relatableTaps, setRelatableTaps] = useState(0);

  const analysis =
    course && semester && subject
      ? getSubjectAnalysis(course.id, semester.id, subject.id, normalizedType)
      : undefined;

  const availablePriorities = useMemo(() => {
    if (!analysis) return [];
    const seen = new Set(analysis.topics.map((t) => t.priority));
    return (['High', 'Medium', 'Core'] as const).filter((p) => seen.has(p));
  }, [analysis]);

  const hasHighPriority = useMemo(
    () => Boolean(analysis?.topics.some((t) => t.priority === 'High')),
    [analysis]
  );

  const filteredTopics = useMemo(() => {
    if (!analysis) return [];
    if (nightBeforeMode && hasHighPriority) {
      return analysis.topics.filter((t) => t.priority === 'High');
    }
    if (priorityFilter === 'All') return analysis.topics;
    return analysis.topics.filter((t) => t.priority === priorityFilter);
  }, [analysis, hasHighPriority, nightBeforeMode, priorityFilter]);

  if (!course || !year || !semester || !subject) {
    return (
      <PageNavHeader
        backTo="/"
        backLabel="Back"
        eyebrow="NOT FOUND"
        title="Analysis not available"
        subtitle="Return to the course archive to pick a subject."
      />
    );
  }

  const backTo = `/course/${course.id}/year/${year.id}/semester/${semester.id}/subject/${subject.id}/${normalizedType}`;
  const categoryLabel = normalizedType === 'theory' ? 'Theory' : 'Practical';
  const papers = getPapersForSubject(subject, normalizedType);
  const availableYears = Array.from(new Set(papers.map((p) => p.year))).sort((a, b) => b - a);
  const currentMeme = ENGINEERING_MEMES[memeIndex % ENGINEERING_MEMES.length];
  const highTopicCount = analysis?.topics.filter((t) => t.priority === 'High').length ?? 0;

  return (
    <>
      <PageNavHeader
        backTo={backTo}
        backLabel="Back"
        eyebrow="🌙 2 AM LAST-NIGHT WAR ROOM"
        title="Exam Kal Hai? Chill, Ye Padh Ke Pass Ho Jaoge 😮‍💨"
        subtitle={`${subject.title} / ${categoryLabel}`}
      />

      {papers.length === 0 || !analysis ? (
        <div className="dashed-banner" style={{ alignItems: 'flex-start', padding: '24px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileX2 size={18} color="var(--accent)" />
            <h2 className="dashed-banner-title">Paper Gayab Hai Bhai 🕳️💀</h2>
          </div>
          <p className="dashed-banner-text">
            Analysis karne ke liye pehle {categoryLabel.toLowerCase()} question papers chahiye for{' '}
            <strong>{subject.title}</strong>... lagta hai aaj notes aur dost ke bharose jaana padega 🫂🙏
          </p>
        </div>
      ) : (
        <>
          <section className="analysis-topic-card analysis-overview-card">
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="folder-icon-tile analysis-overview-icon">
                  <Sparkles size={19} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <span className="micro-label">EXAM PATTERN OVERVIEW</span>
                  <h2 className="analysis-overview-heading">
                    {analysis.papersAnalyzed} paper{analysis.papersAnalyzed === 1 ? '' : 's'} analyzed
                    {' · '}
                    {analysis.topics.length} key topics
                  </h2>
                </div>
              </div>

              <button
                type="button"
                className={`night-mode-toggle ${nightBeforeMode ? 'night-mode-active' : ''}`}
                onClick={() => setNightBeforeMode((prev) => !prev)}
                aria-pressed={nightBeforeMode}
              >
                <Flame size={15} />
                <span>
                  {nightBeforeMode ? '🚨 Kal Subah Exam Hai Mode: ON' : '😌 Normal Mode (Switch to Panic)'}
                </span>
              </button>
            </div>

            {nightBeforeMode && (
              <div className="survival-banner" role="status">
                <strong>🚨 Last-Night Fight Protocol Activated:</strong>{' '}
                {hasHighPriority
                  ? 'Phone rakh, Maggi bana, aur sirf ye Ratta Maar Lo topics chaat ja. Topper nahi, par pass zaroor ho jayega 🍜☕🫡'
                  : 'Is subject mein sab mix hai bhai — neeche ke saare topics upar-upar se dekh ja, bhagwan bharose nahi smartly ladna hai 🧠⚔️'}
              </div>
            )}

            <div className="analysis-summary-wrap">
              <p
                className={`dashed-banner-text analysis-summary-text ${
                  summaryExpanded ? '' : 'analysis-summary-clamped'
                }`}
              >
                {analysis.summary}
              </p>
              {analysis.summary.length > 130 && (
                <button
                  type="button"
                  className="analysis-summary-toggle"
                  onClick={() => setSummaryExpanded((prev) => !prev)}
                >
                  {summaryExpanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>

            <div className="verdict-pill-row">
              <span className="verdict-pill">
                🎯 {getDynamicMemeVerdict(highTopicCount, analysis.topics.length, analysis.papersAnalyzed)}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                className="micro-label-muted"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Calendar size={13} />
                <span>Years covered:</span>
              </span>
              {availableYears.map((yr) => (
                <span key={yr} className="badge-year">
                  {yr}
                </span>
              ))}
            </div>
          </section>

          <section className="meme-card" aria-label="Engineering meme reality check">
            <div className="meme-card-header">
              <span className="micro-label">{currentMeme.tag}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="meme-reaction-btn"
                  onClick={() => setRelatableTaps((count) => count + 1)}
                >
                  <span>😭 Relatable</span>
                  {relatableTaps > 0 && <span className="meme-reaction-count">{relatableTaps}</span>}
                </button>
                <button
                  type="button"
                  className="meme-reaction-btn meme-next-btn"
                  onClick={() => setMemeIndex((idx) => (idx + 1) % ENGINEERING_MEMES.length)}
                >
                  <RefreshCw size={13} />
                  <span>Next Meme</span>
                </button>
              </div>
            </div>

            <div className="meme-card-body">
              <div className="meme-card-visual" aria-hidden="true">
                {currentMeme.emojiScene}
              </div>
              <div className="meme-card-lines">
                <p className="meme-line-top">{currentMeme.topLine}</p>
                <p className="meme-line-bottom">{currentMeme.bottomLine}</p>
                <p className="meme-caption">{currentMeme.caption}</p>
              </div>
            </div>
          </section>

          <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="section-header" style={{ flexWrap: 'wrap' }}>
              <h2 className="section-title">
                {nightBeforeMode && hasHighPriority
                  ? '🔥 Sirf Pass Hone Jitna (High Priority Only)'
                  : 'Important Topics'}
              </h2>
              <span className="micro-label-muted">
                {String(filteredTopics.length).padStart(2, '0')} TOPIC
                {filteredTopics.length === 1 ? '' : 'S'}
              </span>
            </div>

            {availablePriorities.length > 1 && !(nightBeforeMode && hasHighPriority) && (
              <div className="analysis-filter-row" role="group" aria-label="Filter topics by priority">
                <button
                  type="button"
                  className={`filter-chip ${priorityFilter === 'All' ? 'filter-chip-active' : ''}`}
                  onClick={() => setPriorityFilter('All')}
                >
                  All ({analysis.topics.length})
                </button>
                {availablePriorities.map((prio) => {
                  const count = analysis.topics.filter((t) => t.priority === prio).length;
                  return (
                    <button
                      key={prio}
                      type="button"
                      className={`filter-chip ${priorityFilter === prio ? 'filter-chip-active' : ''}`}
                      onClick={() => setPriorityFilter(prio)}
                    >
                      {getSarcasticPriorityLabel(prio)} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="card-stack">
              {filteredTopics.map((item, idx) => {
                const sarcasmTag = getFrequencySarcasmTag(
                  item.years.length,
                  analysis.papersAnalyzed
                );

                return (
                  <article key={item.topic} className="analysis-topic-card">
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
                        <span className="micro-label-muted">
                          #{String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className={getPriorityBadgeClass(item.priority)}>
                          {getSarcasticPriorityLabel(item.priority)}
                        </span>
                        <span className="badge-pill">
                          <Repeat size={12} />
                          <span>{item.frequencyLabel}</span>
                        </span>
                        {sarcasmTag && <span className="badge-sarcasm">{sarcasmTag}</span>}
                        <span className="badge-year">
                          <Layers size={12} style={{ marginRight: '5px' }} />
                          {item.questionCount} question{item.questionCount === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {item.years.map((yr) => (
                          <span key={yr} className="badge-year">
                            {yr}
                          </span>
                        ))}
                      </div>
                    </div>

                    <h3 style={{ fontSize: '17px', fontWeight: 700, letterSpacing: '-0.015em' }}>
                      {item.topic}
                    </h3>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <span className="micro-label-muted">
                        🧠 BAS ITNA YAAD RAKH LENA (KEY CONCEPTS)
                      </span>
                      <ul className="topic-subtopics-list">
                        {item.subtopics.map((sub) => (
                          <li key={sub}>{sub}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="pattern-box">
                      <span className="micro-label-muted">
                        🎯 YAHI POOCHTE HAIN HAR BAAR (HOW QUESTIONS APPEAR)
                      </span>
                      <ul className="topic-subtopics-list">
                        {item.sampleQuestions.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}
    </>
  );
}
