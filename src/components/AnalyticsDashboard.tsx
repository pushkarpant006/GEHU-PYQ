import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  Download,
  Eye,
  FileText,
  Globe,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  fetchAdminAnalytics,
  type AdminAnalyticsResponse,
  type AnalyticsBreakdownItem,
  type AnalyticsRange,
} from '../services/apiService';

function formatDuration(ms: number): string {
  if (!ms || ms < 1000) return '< 1s';
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatShortEventLabel(type: string): string {
  if (type === 'pdf_view') return 'Opened PDF';
  if (type === 'pdf_download') return 'Downloaded PDF';
  if (type === 'analysis_view') return 'Analysis';
  return 'Page';
}

type EnvTab = 'devices' | 'os' | 'browsers' | 'referrers';
type ChartMetric = 'pageviews' | 'visitors';

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: '24h', label: 'Last 24h' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
];

export function AnalyticsDashboard() {
  const [range, setRange] = useState<AnalyticsRange>('7d');
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<ChartMetric>('pageviews');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [envTab, setEnvTab] = useState<EnvTab>('devices');

  const loadAnalytics = useCallback(async (selectedRange: AnalyticsRange) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminAnalytics(selectedRange);
      setData(res);
      setHoveredIdx(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics(range);
  }, [range, loadAnalytics]);

  const chartGeometry = useMemo(() => {
    const points = data?.timeline ?? [];
    if (points.length === 0) return null;

    const svgW = 720;
    const svgH = 220;
    const padL = 36;
    const padR = 14;
    const padT = 16;
    const padB = 28;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    const values = points.map((p) => (chartMetric === 'visitors' ? p.visitors : p.pageviews));
    const maxVal = Math.max(1, ...values);

    const coords = points.map((p, idx) => {
      const val = values[idx];
      const x =
        points.length === 1
          ? padL + plotW / 2
          : padL + (idx / (points.length - 1)) * plotW;
      const y = padT + plotH - (val / maxVal) * plotH;
      return { x, y, val, point: p, idx };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : '';

    const labelStep = Math.max(1, Math.ceil(points.length / 6));

    return {
      svgW,
      svgH,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      maxVal,
      coords,
      linePath,
      areaPath,
      labelStep,
    };
  }, [data?.timeline, chartMetric]);

  const activeEnvItems: AnalyticsBreakdownItem[] = useMemo(() => {
    if (!data) return [];
    if (envTab === 'devices') return data.devices;
    if (envTab === 'os') return data.operatingSystems;
    if (envTab === 'browsers') return data.browsers;
    return data.referrers;
  }, [data, envTab]);

  const activePoint =
    hoveredIdx !== null && data?.timeline[hoveredIdx]
      ? data.timeline[hoveredIdx]
      : data?.timeline[data.timeline.length - 1] ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="analytics-toolbar">
        <div className="analysis-filter-row" role="group" aria-label="Analytics time range">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`filter-chip ${range === opt.value ? 'filter-chip-active' : ''}`}
              onClick={() => setRange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {data && (
            <span className="analytics-live-pill" title="Sessions active in the last 5 minutes">
              <span className="analytics-live-dot" aria-hidden="true" />
              <span>{data.summary.activeNow} online now</span>
            </span>
          )}
          <button
            type="button"
            className="btn-outline"
            onClick={() => void loadAnalytics(range)}
            disabled={loading}
          >
            <RefreshCw size={14} />
            <span>{loading ? 'Loading...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {error && <div className="form-alert form-alert-error">{error}</div>}

      {loading && !data ? (
        <div className="card-stack">
          <div className="skeleton" style={{ height: '110px' }} />
          <div className="skeleton" style={{ height: '240px' }} />
        </div>
      ) : (
        data && (
          <>
            {/* KPI Summary Cards */}
            <div className="analytics-kpi-grid">
              <div className="analysis-topic-card analytics-kpi-card">
                <span className="micro-label-muted analytics-kpi-label">
                  <Users size={13} />
                  <span>VISITORS</span>
                </span>
                <strong className="analytics-kpi-value">{data.summary.visitors}</strong>
                <span className="analytics-kpi-sub">{data.summary.sessions} sessions</span>
              </div>

              <div className="analysis-topic-card analytics-kpi-card">
                <span className="micro-label-muted analytics-kpi-label">
                  <Eye size={13} />
                  <span>PAGEVIEWS</span>
                </span>
                <strong className="analytics-kpi-value">{data.summary.pageviews}</strong>
                <span className="analytics-kpi-sub">All routes tracked</span>
              </div>

              <div className="analysis-topic-card analytics-kpi-card">
                <span className="micro-label-muted analytics-kpi-label">
                  <Clock size={13} />
                  <span>AVG. VISIT TIME</span>
                </span>
                <strong className="analytics-kpi-value">
                  {formatDuration(data.summary.avgDurationMs)}
                </strong>
                <span className="analytics-kpi-sub">Active tab time</span>
              </div>

              <div className="analysis-topic-card analytics-kpi-card">
                <span className="micro-label-muted analytics-kpi-label">
                  <Activity size={13} />
                  <span>BOUNCE RATE</span>
                </span>
                <strong className="analytics-kpi-value">{data.summary.bounceRate}%</strong>
                <span className="analytics-kpi-sub">Single-page sessions</span>
              </div>

              <div className="analysis-topic-card analytics-kpi-card">
                <span className="micro-label-muted analytics-kpi-label">
                  <FileText size={13} />
                  <span>PDF OPENS</span>
                </span>
                <strong className="analytics-kpi-value">{data.summary.pdfViews}</strong>
                <span className="analytics-kpi-sub">
                  {data.summary.pdfDownloads} downloads
                </span>
              </div>
            </div>

            {/* Analysis Page Usage Spotlight */}
            <section className="analysis-topic-card analyzer-callout-card analytics-spotlight-card">
              <div className="analytics-spotlight-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div className="folder-icon-tile" style={{ width: '42px', height: '42px' }}>
                    <Sparkles size={19} />
                  </div>
                  <div>
                    <span className="micro-label">TOPIC ANALYSIS PAGE USAGE</span>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, marginTop: '2px' }}>
                      {data.analysisUsage.views > 0
                        ? `Yes — ${data.analysisUsage.uniqueVisitors} user${data.analysisUsage.uniqueVisitors === 1 ? '' : 's'} (${data.analysisUsage.adoptionPercent}% of visitors) used Analysis`
                        : 'No Analysis page visits recorded in this range yet'}
                    </h3>
                  </div>
                </div>

                <span
                  className={`badge-pill ${
                    data.analysisUsage.views > 0 ? 'badge-priority-high' : 'badge-priority-core'
                  }`}
                >
                  {data.analysisUsage.views > 0 ? 'ACTIVE FEATURE' : 'WAITING FOR DATA'}
                </span>
              </div>

              <div className="analytics-spotlight-stats">
                <div className="analytics-spotlight-stat">
                  <span className="micro-label-muted">ANALYSIS VIEWS</span>
                  <strong>{data.analysisUsage.views}</strong>
                </div>
                <div className="analytics-spotlight-stat">
                  <span className="micro-label-muted">UNIQUE USERS</span>
                  <strong>
                    {data.analysisUsage.uniqueVisitors}{' '}
                    <span className="analytics-spotlight-sub">
                      ({data.analysisUsage.adoptionPercent}%)
                    </span>
                  </strong>
                </div>
                <div className="analytics-spotlight-stat">
                  <span className="micro-label-muted">AVG. TIME ON ANALYSIS</span>
                  <strong>{formatDuration(data.analysisUsage.avgDurationMs)}</strong>
                </div>
                <div className="analytics-spotlight-stat">
                  <span className="micro-label-muted">TOTAL STUDY TIME</span>
                  <strong>{formatDuration(data.analysisUsage.totalTimeMs)}</strong>
                </div>
              </div>

              {data.analysisUsage.topPages.length > 0 && (
                <div className="analytics-bars-list" style={{ marginTop: '4px' }}>
                  {data.analysisUsage.topPages.map((ap) => {
                    const maxViews = data.analysisUsage.topPages[0]?.views || 1;
                    const pct = Math.max(4, Math.round((ap.views / maxViews) * 100));
                    return (
                      <div key={ap.path} className="analytics-bar-row">
                        <div
                          className="analytics-bar-fill"
                          style={{ width: `${pct}%` }}
                          aria-hidden="true"
                        />
                        <div className="analytics-bar-content">
                          <div style={{ minWidth: 0 }}>
                            <div className="analytics-bar-title">{ap.label}</div>
                            <div className="analytics-bar-sub">
                              {ap.visitors} unique user{ap.visitors === 1 ? '' : 's'}
                            </div>
                          </div>
                          <div className="analytics-bar-metrics">
                            <strong>{ap.views} views</strong>
                            <span>Avg {formatDuration(ap.avgDurationMs)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Traffic Chart */}
            <section className="analysis-topic-card" aria-label="Traffic over time chart">
              <div className="analytics-chart-header">
                <div>
                  <span className="micro-label">TRAFFIC GRAPH</span>
                  <h3 style={{ fontSize: '16px', fontWeight: 700, marginTop: '2px' }}>
                    {activePoint
                      ? `${activePoint.fullDate} — ${activePoint.pageviews} pageviews · ${activePoint.visitors} visitors`
                      : 'No traffic data in this range'}
                  </h3>
                </div>

                <div className="analysis-filter-row" role="group" aria-label="Chart metric">
                  <button
                    type="button"
                    className={`filter-chip ${chartMetric === 'pageviews' ? 'filter-chip-active' : ''}`}
                    onClick={() => setChartMetric('pageviews')}
                  >
                    Pageviews
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${chartMetric === 'visitors' ? 'filter-chip-active' : ''}`}
                    onClick={() => setChartMetric('visitors')}
                  >
                    Visitors
                  </button>
                </div>
              </div>

              {chartGeometry ? (
                <div className="analytics-chart-wrap">
                  <svg
                    viewBox={`0 0 ${chartGeometry.svgW} ${chartGeometry.svgH}`}
                    className="analytics-svg-chart"
                    role="img"
                    aria-label="Visitors and pageviews chart"
                  >
                    <defs>
                      <linearGradient id="analyticsAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal grid lines */}
                    {[0, 0.5, 1].map((ratio) => {
                      const y = chartGeometry.padT + chartGeometry.plotH * (1 - ratio);
                      const tickVal = Math.round(chartGeometry.maxVal * ratio);
                      return (
                        <g key={ratio}>
                          <line
                            x1={chartGeometry.padL}
                            x2={chartGeometry.svgW - chartGeometry.padR}
                            y1={y}
                            y2={y}
                            stroke="var(--border-subtle)"
                            strokeDasharray="4 4"
                          />
                          <text
                            x={chartGeometry.padL - 8}
                            y={y + 4}
                            textAnchor="end"
                            fontSize="11"
                            fill="var(--ink-muted)"
                          >
                            {tickVal}
                          </text>
                        </g>
                      );
                    })}

                    {/* Area & line */}
                    {chartGeometry.areaPath && (
                      <path d={chartGeometry.areaPath} fill="url(#analyticsAreaFill)" />
                    )}
                    {chartGeometry.linePath && (
                      <path
                        d={chartGeometry.linePath}
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* X-axis labels & interactive hover targets */}
                    {chartGeometry.coords.map((c) => {
                      const isActive = hoveredIdx === c.idx;
                      const showLabel =
                        c.idx % chartGeometry.labelStep === 0 ||
                        c.idx === chartGeometry.coords.length - 1;
                      const hitW = Math.max(
                        12,
                        chartGeometry.plotW / Math.max(1, chartGeometry.coords.length)
                      );

                      return (
                        <g key={c.point.fullDate}>
                          {isActive && (
                            <line
                              x1={c.x}
                              x2={c.x}
                              y1={chartGeometry.padT}
                              y2={chartGeometry.padT + chartGeometry.plotH}
                              stroke="var(--accent)"
                              strokeOpacity="0.4"
                              strokeDasharray="3 3"
                            />
                          )}
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={isActive ? 5 : 3}
                            fill={isActive ? 'var(--accent)' : 'var(--bg-surface)'}
                            stroke="var(--accent)"
                            strokeWidth="2"
                          />
                          {showLabel && (
                            <text
                              x={c.x}
                              y={chartGeometry.svgH - 6}
                              textAnchor="middle"
                              fontSize="10.5"
                              fill="var(--ink-muted)"
                            >
                              {c.point.label}
                            </text>
                          )}
                          <rect
                            x={c.x - hitW / 2}
                            y={chartGeometry.padT}
                            width={hitW}
                            height={chartGeometry.plotH + 10}
                            fill="transparent"
                            style={{ cursor: 'pointer' }}
                            onMouseEnter={() => setHoveredIdx(c.idx)}
                            onClick={() => setHoveredIdx(c.idx)}
                          />
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : (
                <p className="dashed-banner-text">
                  No visits recorded yet. Data will appear automatically once students browse the site.
                </p>
              )}
            </section>

            {/* 2-Column Vercel-like Breakdown Panels */}
            <div className="analytics-panels-grid">
              {/* Top Pages */}
              <section className="analysis-topic-card">
                <div className="section-header">
                  <span className="micro-label">TOP PAGES &amp; TIME SPENT</span>
                  <span className="micro-label-muted">VIEWS · AVG TIME</span>
                </div>

                {data.topPages.length === 0 ? (
                  <p className="dashed-banner-text">No pageviews recorded yet.</p>
                ) : (
                  <div className="analytics-bars-list">
                    {data.topPages.map((p) => {
                      const maxViews = data.topPages[0]?.views || 1;
                      const pct = Math.max(4, Math.round((p.views / maxViews) * 100));
                      return (
                        <div key={p.path} className="analytics-bar-row">
                          <div
                            className="analytics-bar-fill"
                            style={{ width: `${pct}%` }}
                            aria-hidden="true"
                          />
                          <div className="analytics-bar-content">
                            <div style={{ minWidth: 0 }}>
                              <div className="analytics-bar-title">{p.label}</div>
                              <div className="analytics-bar-sub">{p.path}</div>
                            </div>
                            <div className="analytics-bar-metrics">
                              <strong>{p.views}</strong>
                              <span>{formatDuration(p.avgDurationMs)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Top Subjects */}
              <section className="analysis-topic-card">
                <div className="section-header">
                  <span className="micro-label">POPULAR SUBJECTS</span>
                  <span className="micro-label-muted">VIEWS · AVG TIME</span>
                </div>

                {data.topSubjects.length === 0 ? (
                  <p className="dashed-banner-text">No subject views recorded yet.</p>
                ) : (
                  <div className="analytics-bars-list">
                    {data.topSubjects.map((s) => {
                      const maxViews = data.topSubjects[0]?.views || 1;
                      const pct = Math.max(4, Math.round((s.views / maxViews) * 100));
                      return (
                        <div key={s.subjectKey} className="analytics-bar-row">
                          <div
                            className="analytics-bar-fill"
                            style={{ width: `${pct}%` }}
                            aria-hidden="true"
                          />
                          <div className="analytics-bar-content">
                            <div style={{ minWidth: 0 }}>
                              <div className="analytics-bar-title">{s.label}</div>
                              <div className="analytics-bar-sub">{s.subjectKey}</div>
                            </div>
                            <div className="analytics-bar-metrics">
                              <strong>{s.views}</strong>
                              <span>{formatDuration(s.avgDurationMs)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Top PDFs */}
              <section className="analysis-topic-card">
                <div className="section-header">
                  <span className="micro-label">TOP PDFs VIEWED / DOWNLOADED</span>
                  <span className="micro-label-muted">OPENS · DL</span>
                </div>

                {data.topPdfs.length === 0 ? (
                  <p className="dashed-banner-text">No PDF interactions recorded yet.</p>
                ) : (
                  <div className="analytics-bars-list">
                    {data.topPdfs.map((pdf) => {
                      const total = pdf.views + pdf.downloads;
                      const maxTotal =
                        (data.topPdfs[0]?.views || 0) + (data.topPdfs[0]?.downloads || 0) || 1;
                      const pct = Math.max(4, Math.round((total / maxTotal) * 100));
                      return (
                        <div key={pdf.title} className="analytics-bar-row">
                          <div
                            className="analytics-bar-fill"
                            style={{ width: `${pct}%` }}
                            aria-hidden="true"
                          />
                          <div className="analytics-bar-content">
                            <div style={{ minWidth: 0 }}>
                              <div className="analytics-bar-title">{pdf.title}</div>
                            </div>
                            <div className="analytics-bar-metrics">
                              <strong>{pdf.views}</strong>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <Download size={11} />
                                {pdf.downloads}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Devices / OS / Browsers / Referrers */}
              <section className="analysis-topic-card">
                <div className="section-header" style={{ flexWrap: 'wrap' }}>
                  <span className="micro-label">AUDIENCE BREAKDOWN</span>
                  <div className="analysis-filter-row" role="group" aria-label="Audience dimension">
                    <button
                      type="button"
                      className={`filter-chip ${envTab === 'devices' ? 'filter-chip-active' : ''}`}
                      onClick={() => setEnvTab('devices')}
                    >
                      <Smartphone size={12} />
                      <span>Devices</span>
                    </button>
                    <button
                      type="button"
                      className={`filter-chip ${envTab === 'os' ? 'filter-chip-active' : ''}`}
                      onClick={() => setEnvTab('os')}
                    >
                      <Monitor size={12} />
                      <span>OS</span>
                    </button>
                    <button
                      type="button"
                      className={`filter-chip ${envTab === 'browsers' ? 'filter-chip-active' : ''}`}
                      onClick={() => setEnvTab('browsers')}
                    >
                      <BarChart3 size={12} />
                      <span>Browser</span>
                    </button>
                    <button
                      type="button"
                      className={`filter-chip ${envTab === 'referrers' ? 'filter-chip-active' : ''}`}
                      onClick={() => setEnvTab('referrers')}
                    >
                      <Globe size={12} />
                      <span>Referrers</span>
                    </button>
                  </div>
                </div>

                {activeEnvItems.length === 0 ? (
                  <p className="dashed-banner-text">No session data recorded yet.</p>
                ) : (
                  <div className="analytics-bars-list">
                    {activeEnvItems.map((item) => (
                      <div key={item.name} className="analytics-bar-row">
                        <div
                          className="analytics-bar-fill"
                          style={{ width: `${Math.max(4, item.percent)}%` }}
                          aria-hidden="true"
                        />
                        <div className="analytics-bar-content">
                          <span className="analytics-bar-title">{item.name}</span>
                          <div className="analytics-bar-metrics">
                            <strong>{item.count}</strong>
                            <span>{item.percent}%</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Recent User Journeys */}
            <section className="analysis-topic-card">
              <div className="section-header" style={{ flexWrap: 'wrap' }}>
                <div>
                  <span className="micro-label">USER JOURNEYS</span>
                  <h3 style={{ fontSize: '16px', fontWeight: 700, marginTop: '2px' }}>
                    Where users went &amp; time spent (latest 25 sessions)
                  </h3>
                </div>
                <span className="micro-label-muted">{data.recentSessions.length} SESSIONS</span>
              </div>

              {data.recentSessions.length === 0 ? (
                <p className="dashed-banner-text">No sessions recorded yet.</p>
              ) : (
                <div className="card-stack">
                  {data.recentSessions.map((sess) => (
                    <div key={sess.sessionId} className="analytics-journey-card">
                      <div className="analytics-journey-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span className="badge-pill badge-priority-high">
                            {sess.deviceType} · {sess.os} · {sess.browser}
                          </span>
                          <span className="badge-year">
                            <Clock size={11} style={{ marginRight: '4px' }} />
                            {formatDuration(sess.totalDurationMs)}
                          </span>
                          <span className="badge-year">Source: {sess.referrer}</span>
                        </div>
                        <span className="micro-label-muted">
                          {new Date(sess.lastSeenAt).toLocaleString()}
                        </span>
                      </div>

                      <div className="analytics-trail-row">
                        {sess.events.map((ev, idx) => (
                          <span key={`${ev.createdAt}-${idx}`} className="analytics-trail-step">
                            <span className="analytics-trail-kind">
                              {formatShortEventLabel(ev.type)}
                            </span>
                            <span className="analytics-trail-name">{ev.label || ev.path}</span>
                            {ev.durationMs > 0 && (
                              <span className="analytics-trail-time">
                                ({formatDuration(ev.durationMs)})
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )
      )}
    </div>
  );
}
