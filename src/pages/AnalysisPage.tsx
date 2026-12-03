import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileX2,
  Flame,
  Layers,
  Repeat,
  Sparkles,
} from 'lucide-react';
import { AnalysisReviewCard } from '../components/AnalysisReviewCard';
import { PageNavHeader } from '../components/PageNavHeader';
import {
  getDynamicMemeVerdict,
  getFrequencySarcasmTag,
  getSarcasticPriorityLabel,
} from '../data/sarcasmMemes';
import {
  getPapersForSubject,
  getSubjectAnalysis,
  getSubjectById,
  useLibraryCourses,
} from '../services/libraryService';
import type { ImportantTopicItem, PaperType } from '../types/library';

type PriorityFilter = 'All' | ImportantTopicItem['priority'];
type AnalysisScope = 'all' | 'last3';

function formatYearRange(years: number[]): string {
  if (years.length === 0) return '';
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);
  return minYear === maxYear ? `${maxYear}` : `${minYear}–${maxYear}`;
}

function getPriorityBadgeClass(priority: ImportantTopicItem['priority']): string {
  if (priority === 'High') return 'badge-pill badge-priority-high';
  if (priority === 'Medium') return 'badge-pill badge-priority-medium';
  return 'badge-pill badge-priority-core';
}

function buildTopicPrompt(
  subjectTitle: string,
  categoryLabel: string,
  item: ImportantTopicItem
): string {
  const concepts = item.subtopics.map((s) => `- ${s}`).join('\n');
  const questions = item.sampleQuestions.map((q) => `- ${q}`).join('\n');
  return [
    `Explain this exam topic simply with solved examples and quick revision notes:`,
    `Subject: ${subjectTitle} (${categoryLabel})`,
    `Topic: ${item.topic}`,
    '',
    'Key Concepts:',
    concepts,
    '',
    'Past Exam Questions:',
    questions,
  ].join('\n');
}

function buildChatGptUrl(
  subjectTitle: string,
  categoryLabel: string,
  item: ImportantTopicItem
): string {
  const fullPrompt = buildTopicPrompt(subjectTitle, categoryLabel, item);
  const encoded = encodeURIComponent(fullPrompt);
  if (encoded.length <= 1800) {
    return `https://chatgpt.com/?q=${encoded}`;
  }
  const compactPrompt = [
    `Explain this exam topic simply with solved examples and quick revision notes:`,
    `Subject: ${subjectTitle} (${categoryLabel})`,
    `Topic: ${item.topic}`,
    `Key Concepts: ${item.subtopics.join('; ')}`,
  ].join('\n');
  return `https://chatgpt.com/?q=${encodeURIComponent(compactPrompt)}`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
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
  const courses = useLibraryCourses();
  const { course, year, semester, subject } = getSubjectById(
    courseId,
    yearId,
    semesterId,
    subjectId,
    courses
  );

  const [analysisScope, setAnalysisScope] = useState<AnalysisScope>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('All');
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [nightBeforeMode, setNightBeforeMode] = useState(false);
  const [copiedTopic, setCopiedTopic] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const analysis =
    course && semester && subject
      ? getSubjectAnalysis(course.id, semester.id, subject.id, normalizedType)
      : undefined;

  const hasSeparateLast3 = Boolean(analysis?.lastThreeYears);
  const lastThreeYearsAnalysis = analysis?.lastThreeYears ?? analysis;
  const activeAnalysis =
    analysisScope === 'last3' ? lastThreeYearsAnalysis : analysis;

  const handleScopeChange = (nextScope: AnalysisScope) => {
    setAnalysisScope(nextScope);
    setPriorityFilter('All');
    setSummaryExpanded(false);
  };

  const availablePriorities = useMemo(() => {
    if (!activeAnalysis) return [];
    const seen = new Set(activeAnalysis.topics.map((t) => t.priority));
    return (['High', 'Medium', 'Core'] as const).filter((p) => seen.has(p));
  }, [activeAnalysis]);

  const hasHighPriority = useMemo(
    () => Boolean(activeAnalysis?.topics.some((t) => t.priority === 'High')),
    [activeAnalysis]
  );

  const filteredTopics = useMemo(() => {
    if (!activeAnalysis) return [];
    if (nightBeforeMode && hasHighPriority) {
      return activeAnalysis.topics.filter((t) => t.priority === 'High');
    }
    if (priorityFilter === 'All') return activeAnalysis.topics;
    return activeAnalysis.topics.filter((t) => t.priority === priorityFilter);
  }, [activeAnalysis, hasHighPriority, nightBeforeMode, priorityFilter]);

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
  const availableYears = activeAnalysis
    ? [...activeAnalysis.yearsAnalyzed].sort((a, b) => b - a)
    : [];
  const highTopicCount = activeAnalysis?.topics.filter((t) => t.priority === 'High').length ?? 0;

  const handleCopyPrompt = async (item: ImportantTopicItem) => {
    const ok = await copyTextToClipboard(buildTopicPrompt(subject.title, categoryLabel, item));
    if (!ok) return;
    setCopiedTopic(item.topic);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedTopic(null);
    }, 2200);
  };

  return (
    <>
      <PageNavHeader
        backTo={backTo}
        backLabel="Back"
        eyebrow="🌙 2 AM LAST-NIGHT WAR ROOM"
        title="Exam Kal Hai? Chill, Ye Padh Ke Pass Ho Jaoge 😮‍💨"
        subtitle={`${subject.title} / ${categoryLabel}`}
      />

      {papers.length === 0 || !analysis || !activeAnalysis || !lastThreeYearsAnalysis ? (
        <div className="dashed-banner" style={{ alignItems: 'flex-start', padding: '24px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileX2 size={18} color="var(--accent)" />
            <h2 className="dashed-banner-title">
              {papers.length > 0 ? 'Topic Analysis Coming Soon ⏳' : 'Paper Gayab Hai Bhai 🕳️💀'}
            </h2>
          </div>
          <p className="dashed-banner-text">
            {papers.length > 0 ? (
              <>
                Community-uploaded {categoryLabel.toLowerCase()} paper{papers.length === 1 ? ' is' : 's are'}{' '}
                available for <strong>{subject.title}</strong>, par repeated-topic analysis abhi
                pending hai — jab offline archive update hoga tab analysis bhi aa jayega!
              </>
            ) : (
              <>
                Analysis karne ke liye pehle {categoryLabel.toLowerCase()} question papers chahiye for{' '}
                <strong>{subject.title}</strong>... lagta hai aaj notes aur dost ke bharose jaana padega 🫂🙏
              </>
            )}
          </p>
        </div>
      ) : (
        <>
          <section className="analysis-scope-section" aria-label="Analysis range selector">
            <div className="section-header" style={{ flexWrap: 'wrap' }}>
              <span className="micro-label">ANALYSIS RANGE</span>
              <span className="micro-label-muted">
                {hasSeparateLast3
                  ? 'SWITCH BETWEEN LAST 3 YEARS & ALL PAPERS'
                  : 'ALL AVAILABLE PAPERS ARE WITHIN LAST 3 YEARS'}
              </span>
            </div>

            <div className="analysis-scope-grid" role="tablist" aria-label="Analysis range">
              <button
                type="button"
                role="tab"
                aria-selected={analysisScope === 'all'}
                className={`analysis-scope-card ${
                  analysisScope === 'all' ? 'analysis-scope-card-active' : ''
                }`}
                onClick={() => handleScopeChange('all')}
              >
                <div className="analysis-scope-card-top">
                  <span className="analysis-scope-icon">
                    <Layers size={16} />
                  </span>
                  <span className="analysis-scope-badge">
                    {analysis.papersAnalyzed} paper
                    {analysis.papersAnalyzed === 1 ? '' : 's'} ·{' '}
                    {formatYearRange(analysis.yearsAnalyzed)}
                  </span>
                </div>
                <strong className="analysis-scope-title">All Papers Analysis</strong>
                <span className="analysis-scope-desc">
                  Full multi-year topic frequency across every archived paper
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={analysisScope === 'last3'}
                className={`analysis-scope-card ${
                  analysisScope === 'last3' ? 'analysis-scope-card-active' : ''
                }`}
                onClick={() => handleScopeChange('last3')}
              >
                <div className="analysis-scope-card-top">
                  <span className="analysis-scope-icon">
                    <Clock size={16} />
                  </span>
                  <span className="analysis-scope-badge">
                    {lastThreeYearsAnalysis.papersAnalyzed} paper
                    {lastThreeYearsAnalysis.papersAnalyzed === 1 ? '' : 's'} ·{' '}
                    {formatYearRange(lastThreeYearsAnalysis.yearsAnalyzed)}
                  </span>
                </div>
                <strong className="analysis-scope-title">Last 3 Years Analysis</strong>
                <span className="analysis-scope-desc">
                  Recent exam trend &amp; most frequent topics from the latest 3 years
                </span>
              </button>
            </div>
          </section>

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
                  <span className="micro-label">
                    {analysisScope === 'last3'
                      ? 'LAST 3 YEARS OVERVIEW'
                      : 'ALL PAPERS OVERVIEW'}
                  </span>
                  <h2 className="analysis-overview-heading">
                    {activeAnalysis.papersAnalyzed} paper
                    {activeAnalysis.papersAnalyzed === 1 ? '' : 's'} analyzed
                    {' · '}
                    {activeAnalysis.topics.length} key topics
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
                {activeAnalysis.summary}
              </p>
              {activeAnalysis.summary.length > 130 && (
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
                🎯{' '}
                {getDynamicMemeVerdict(
                  highTopicCount,
                  activeAnalysis.topics.length,
                  activeAnalysis.papersAnalyzed
                )}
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
                  All ({activeAnalysis.topics.length})
                </button>
                {availablePriorities.map((prio) => {
                  const count = activeAnalysis.topics.filter((t) => t.priority === prio).length;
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
                  activeAnalysis.papersAnalyzed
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

                    <div className="topic-card-actions">
                      <span className="topic-card-action-hint">
                        Need a quick explanation? Open directly in ChatGPT with this topic pre-filled
                      </span>
                      <div className="topic-card-action-btns">
                        <a
                          href={buildChatGptUrl(subject.title, categoryLabel, item)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="chatgpt-link-btn"
                        >
                          <Sparkles size={14} />
                          <span>Explain with ChatGPT</span>
                          <ExternalLink size={13} />
                        </a>
                        <button
                          type="button"
                          className={`copy-ai-btn ${
                            copiedTopic === item.topic ? 'copy-ai-btn-done' : ''
                          }`}
                          onClick={() => handleCopyPrompt(item)}
                        >
                          {copiedTopic === item.topic ? (
                            <>
                              <Check size={14} />
                              <span>Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy size={14} />
                              <span>Copy Prompt</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <AnalysisReviewCard
            courseTitle={course.title}
            semesterTitle={semester.title}
            subjectTitle={subject.title}
            categoryLabel={categoryLabel}
            scopeLabel={analysisScope === 'last3' ? 'Last 3 Years' : 'All Papers'}
            reviewKey={`${course.id}-${semester.id}-${subject.id}-${normalizedType}`}
          />
        </>
      )}
    </>
  );
}
