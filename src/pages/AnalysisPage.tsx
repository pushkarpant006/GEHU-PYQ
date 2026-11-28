import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Calendar, FileX2, Layers, Repeat, Sparkles } from 'lucide-react';
import { PageNavHeader } from '../components/PageNavHeader';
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

function getPriorityLabel(priority: ImportantTopicItem['priority']): string {
  if (priority === 'High') return 'High Priority';
  if (priority === 'Medium') return 'Medium Priority';
  return 'Core Topic';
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

  const analysis =
    course && semester && subject
      ? getSubjectAnalysis(course.id, semester.id, subject.id, normalizedType)
      : undefined;

  const availablePriorities = useMemo(() => {
    if (!analysis) return [];
    const seen = new Set(analysis.topics.map((t) => t.priority));
    return (['High', 'Medium', 'Core'] as const).filter((p) => seen.has(p));
  }, [analysis]);

  const filteredTopics = useMemo(() => {
    if (!analysis) return [];
    if (priorityFilter === 'All') return analysis.topics;
    return analysis.topics.filter((t) => t.priority === priorityFilter);
  }, [analysis, priorityFilter]);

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

  return (
    <>
      <PageNavHeader
        backTo={backTo}
        backLabel="Back"
        eyebrow="PAPER INSIGHTS"
        title="Important topics & analysis"
        subtitle={`${subject.title} / ${categoryLabel}`}
      />

      {papers.length === 0 || !analysis ? (
        <div className="dashed-banner" style={{ alignItems: 'flex-start', padding: '24px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileX2 size={18} color="var(--accent)" />
            <h2 className="dashed-banner-title">No exam paper for now</h2>
          </div>
          <p className="dashed-banner-text">
            Topic analysis requires uploaded {categoryLabel.toLowerCase()} question papers for{' '}
            <strong>{subject.title}</strong>.
          </p>
        </div>
      ) : (
        <>
          <section className="analysis-topic-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div className="folder-icon-tile" style={{ width: '44px', height: '44px' }}>
                <Sparkles size={20} />
              </div>
              <div>
                <span className="micro-label">EXAM PATTERN OVERVIEW</span>
                <h2 style={{ fontSize: '18px', fontWeight: 700 }}>
                  {analysis.papersAnalyzed} paper{analysis.papersAnalyzed === 1 ? '' : 's'} analyzed
                  {' · '}
                  {analysis.topics.length} key topics
                </h2>
              </div>
            </div>

            <p className="dashed-banner-text" style={{ color: 'var(--ink-primary)' }}>
              {analysis.summary}
            </p>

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
              <h2 className="section-title">Important Topics</h2>
              <span className="micro-label-muted">
                {String(filteredTopics.length).padStart(2, '0')} TOPIC
                {filteredTopics.length === 1 ? '' : 'S'}
              </span>
            </div>

            {availablePriorities.length > 1 && (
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
                      {getPriorityLabel(prio)} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="card-stack">
              {filteredTopics.map((item, idx) => (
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
                        {getPriorityLabel(item.priority)}
                      </span>
                      <span className="badge-pill">
                        <Repeat size={12} />
                        <span>{item.frequencyLabel}</span>
                      </span>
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
                    <span className="micro-label-muted">KEY CONCEPTS TESTED</span>
                    <ul className="topic-subtopics-list">
                      {item.subtopics.map((sub) => (
                        <li key={sub}>{sub}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="pattern-box">
                    <span className="micro-label-muted">HOW QUESTIONS APPEAR IN PAPERS</span>
                    <ul className="topic-subtopics-list">
                      {item.sampleQuestions.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
