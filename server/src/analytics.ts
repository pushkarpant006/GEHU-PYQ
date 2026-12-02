import type { PrismaClient } from '@prisma/client';
import type { Request, Response } from 'express';

const MAX_EVENTS_PER_BATCH = 50;
const MAX_SINGLE_DURATION_MS = 30 * 60 * 1000; // Cap single page stay at 30 mins
const VALID_EVENT_TYPES = new Set(['pageview', 'pdf_view', 'pdf_download', 'analysis_view']);

interface IncomingEvent {
  type?: unknown;
  path?: unknown;
  label?: unknown;
  courseId?: unknown;
  subjectId?: unknown;
  paperType?: unknown;
  durationMs?: unknown;
  createdAt?: unknown;
}

function cleanString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function clampInt(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function parseBody(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  return null;
}

function toBreakdown(counts: Map<string, number>, total: number, limit = 8) {
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({
      name,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    }));
}

function formatDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatHourKey(date: Date): string {
  return date.toISOString().slice(0, 13);
}

/**
 * Ensures analytics tables exist on boot so Render deployments work seamlessly
 * even if `prisma db push` was not run manually after pulling schema changes.
 */
export async function ensureAnalyticsTables(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AnalyticsSession" (
      "id" SERIAL NOT NULL,
      "sessionId" TEXT NOT NULL,
      "visitorId" TEXT NOT NULL,
      "entryPath" TEXT NOT NULL,
      "referrer" TEXT NOT NULL DEFAULT 'Direct',
      "deviceType" TEXT NOT NULL DEFAULT 'Desktop',
      "browser" TEXT NOT NULL DEFAULT 'Other',
      "os" TEXT NOT NULL DEFAULT 'Other',
      "screenWidth" INTEGER,
      "screenHeight" INTEGER,
      "totalDurationMs" INTEGER NOT NULL DEFAULT 0,
      "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "AnalyticsSession_pkey" PRIMARY KEY ("id")
    );
  `);
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "AnalyticsSession_sessionId_key" ON "AnalyticsSession"("sessionId");`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AnalyticsSession_startedAt_idx" ON "AnalyticsSession"("startedAt");`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AnalyticsSession_lastSeenAt_idx" ON "AnalyticsSession"("lastSeenAt");`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AnalyticsSession_visitorId_idx" ON "AnalyticsSession"("visitorId");`
  );

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AnalyticsEvent" (
      "id" SERIAL NOT NULL,
      "sessionId" TEXT NOT NULL,
      "type" TEXT NOT NULL,
      "path" TEXT NOT NULL,
      "label" TEXT,
      "courseId" TEXT,
      "subjectId" TEXT,
      "paperType" TEXT,
      "durationMs" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "AnalyticsEvent_sessionId_fkey"
        FOREIGN KEY ("sessionId") REFERENCES "AnalyticsSession"("sessionId")
        ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AnalyticsEvent_createdAt_idx" ON "AnalyticsEvent"("createdAt");`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AnalyticsEvent_sessionId_idx" ON "AnalyticsEvent"("sessionId");`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AnalyticsEvent_type_idx" ON "AnalyticsEvent"("type");`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AnalyticsEvent_path_idx" ON "AnalyticsEvent"("path");`
  );
}

export function createCollectAnalyticsHandler(prisma: PrismaClient) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const body = parseBody(req.body);
      if (!body) {
        res.status(400).json({ error: 'Invalid analytics payload.' });
        return;
      }

      const sessionId = cleanString(body.sessionId, 80);
      const visitorId = cleanString(body.visitorId, 80);
      if (!sessionId || !visitorId) {
        res.status(400).json({ error: 'sessionId and visitorId are required.' });
        return;
      }

      const rawEvents = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS_PER_BATCH) : [];
      const sanitizedEvents: Array<{
        sessionId: string;
        type: string;
        path: string;
        label: string | null;
        courseId: string | null;
        subjectId: string | null;
        paperType: string | null;
        durationMs: number;
        createdAt: Date;
      }> = [];

      let addedDurationMs = 0;
      for (const rawItem of rawEvents as IncomingEvent[]) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const type = cleanString(rawItem.type, 30, 'pageview');
        const path = cleanString(rawItem.path, 260, '/');
        if (!VALID_EVENT_TYPES.has(type)) continue;
        if (path === '/admin' || path.startsWith('/admin/')) continue;

        const durationMs = clampInt(rawItem.durationMs, 0, MAX_SINGLE_DURATION_MS) ?? 0;
        addedDurationMs += durationMs;

        let createdAt = new Date();
        if (typeof rawItem.createdAt === 'string' || typeof rawItem.createdAt === 'number') {
          const parsed = new Date(rawItem.createdAt);
          if (!Number.isNaN(parsed.getTime())) {
            createdAt = parsed;
          }
        }

        sanitizedEvents.push({
          sessionId,
          type,
          path,
          label: cleanString(rawItem.label, 180) || null,
          courseId: cleanString(rawItem.courseId, 60) || null,
          subjectId: cleanString(rawItem.subjectId, 80) || null,
          paperType: cleanString(rawItem.paperType, 30) || null,
          durationMs,
          createdAt,
        });
      }

      if (sanitizedEvents.length === 0) {
        res.status(202).json({ ok: true, accepted: 0 });
        return;
      }

      const entryPath = cleanString(body.entryPath, 260, sanitizedEvents[0].path);
      if (entryPath === '/admin' || entryPath.startsWith('/admin/')) {
        res.status(202).json({ ok: true, accepted: 0 });
        return;
      }

      const now = new Date();
      await prisma.analyticsSession.upsert({
        where: { sessionId },
        create: {
          sessionId,
          visitorId,
          entryPath,
          referrer: cleanString(body.referrer, 120, 'Direct'),
          deviceType: cleanString(body.deviceType, 20, 'Desktop'),
          browser: cleanString(body.browser, 40, 'Other'),
          os: cleanString(body.os, 40, 'Other'),
          screenWidth: clampInt(body.screenWidth, 100, 10000),
          screenHeight: clampInt(body.screenHeight, 100, 10000),
          totalDurationMs: addedDurationMs,
          startedAt: sanitizedEvents[0].createdAt,
          lastSeenAt: now,
        },
        update: {
          lastSeenAt: now,
          totalDurationMs: { increment: addedDurationMs },
        },
      });

      await prisma.analyticsEvent.createMany({
        data: sanitizedEvents,
      });

      res.status(202).json({ ok: true, accepted: sanitizedEvents.length });
    } catch (err) {
      console.error('Analytics collect error:', err);
      res.status(500).json({ error: 'Failed to store analytics batch.' });
    }
  };
}

export function createAdminAnalyticsHandler(prisma: PrismaClient) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const rangeParam = typeof req.query.range === 'string' ? req.query.range : '7d';
      const range = ['24h', '7d', '30d', 'all'].includes(rangeParam) ? rangeParam : '7d';

      const now = new Date();
      let since: Date | null = null;
      if (range === '24h') {
        since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      } else if (range === '7d') {
        since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (range === '30d') {
        since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }

      const fiveMinsAgo = new Date(now.getTime() - 5 * 60 * 1000);

      const [sessions, events, activeNow] = await Promise.all([
        prisma.analyticsSession.findMany({
          where: since ? { startedAt: { gte: since } } : undefined,
          orderBy: { lastSeenAt: 'desc' },
          take: 5000,
        }),
        prisma.analyticsEvent.findMany({
          where: since ? { createdAt: { gte: since } } : undefined,
          orderBy: { createdAt: 'asc' },
          take: 25000,
        }),
        prisma.analyticsSession.count({
          where: { lastSeenAt: { gte: fiveMinsAgo } },
        }),
      ]);

      const sessionMap = new Map(sessions.map((s) => [s.sessionId, s]));
      const uniqueVisitors = new Set(sessions.map((s) => s.visitorId));

      // Count page/analysis views per session for bounce rate & timeline
      const sessionPageCount = new Map<string, number>();
      const sessionEventsMap = new Map<string, typeof events>();

      const pageStats = new Map<
        string,
        { path: string; label: string; views: number; visitors: Set<string>; durationSum: number; durationCount: number }
      >();
      const subjectStats = new Map<
        string,
        { subjectKey: string; label: string; views: number; durationSum: number; durationCount: number }
      >();
      const pdfStats = new Map<string, { title: string; path: string; views: number; downloads: number }>();
      const analysisPageStats = new Map<
        string,
        { path: string; label: string; views: number; visitors: Set<string>; durationSum: number; durationCount: number }
      >();
      const analysisVisitors = new Set<string>();
      const analysisSessions = new Set<string>();
      let analysisViews = 0;
      let analysisDurationSum = 0;
      let analysisDurationCount = 0;

      const timelineBuckets = new Map<
        string,
        { label: string; fullDate: string; visitors: Set<string>; sessions: Set<string>; pageviews: number }
      >();

      // Pre-populate timeline buckets for 24h / 7d / 30d so charts show smooth continuous axes
      if (range === '24h') {
        for (let h = 23; h >= 0; h--) {
          const d = new Date(now.getTime() - h * 60 * 60 * 1000);
          const key = formatHourKey(d);
          const hourLabel = `${String(d.getHours()).padStart(2, '0')}:00`;
          timelineBuckets.set(key, {
            label: hourLabel,
            fullDate: `${formatDayKey(d)} ${hourLabel}`,
            visitors: new Set(),
            sessions: new Set(),
            pageviews: 0,
          });
        }
      } else if (range === '7d' || range === '30d') {
        const days = range === '7d' ? 7 : 30;
        for (let i = days - 1; i >= 0; i--) {
          const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
          const key = formatDayKey(d);
          const shortLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          timelineBuckets.set(key, {
            label: shortLabel,
            fullDate: key,
            visitors: new Set(),
            sessions: new Set(),
            pageviews: 0,
          });
        }
      }

      let totalPageviews = 0;
      let totalPdfViews = 0;
      let totalPdfDownloads = 0;

      for (const ev of events) {
        const list = sessionEventsMap.get(ev.sessionId) ?? [];
        list.push(ev);
        sessionEventsMap.set(ev.sessionId, list);

        const sess = sessionMap.get(ev.sessionId);
        const visitorId = sess?.visitorId ?? ev.sessionId;

        if (ev.type === 'pdf_view') {
          totalPdfViews += 1;
          const key = `${ev.label || ev.path}`;
          const cur = pdfStats.get(key) ?? {
            title: ev.label || ev.path,
            path: ev.path,
            views: 0,
            downloads: 0,
          };
          cur.views += 1;
          pdfStats.set(key, cur);
          continue;
        }

        if (ev.type === 'pdf_download') {
          totalPdfDownloads += 1;
          const key = `${ev.label || ev.path}`;
          const cur = pdfStats.get(key) ?? {
            title: ev.label || ev.path,
            path: ev.path,
            views: 0,
            downloads: 0,
          };
          cur.downloads += 1;
          pdfStats.set(key, cur);
          continue;
        }

        // Pageview or analysis_view
        totalPageviews += 1;
        sessionPageCount.set(ev.sessionId, (sessionPageCount.get(ev.sessionId) ?? 0) + 1);

        const bucketKey = range === '24h' ? formatHourKey(ev.createdAt) : formatDayKey(ev.createdAt);
        let bucket = timelineBuckets.get(bucketKey);
        if (!bucket) {
          bucket = {
            label:
              range === '24h'
                ? `${String(ev.createdAt.getHours()).padStart(2, '0')}:00`
                : ev.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            fullDate: bucketKey,
            visitors: new Set(),
            sessions: new Set(),
            pageviews: 0,
          };
          timelineBuckets.set(bucketKey, bucket);
        }
        bucket.pageviews += 1;
        bucket.visitors.add(visitorId);
        bucket.sessions.add(ev.sessionId);

        const pStat = pageStats.get(ev.path) ?? {
          path: ev.path,
          label: ev.label || ev.path,
          views: 0,
          visitors: new Set<string>(),
          durationSum: 0,
          durationCount: 0,
        };
        pStat.views += 1;
        pStat.visitors.add(visitorId);
        if (ev.label && pStat.label === pStat.path) pStat.label = ev.label;
        if (ev.durationMs > 0) {
          pStat.durationSum += ev.durationMs;
          pStat.durationCount += 1;
        }
        pageStats.set(ev.path, pStat);

        if (ev.subjectId) {
          const subjKey = `${ev.courseId || 'course'}/${ev.subjectId}`;
          const sStat = subjectStats.get(subjKey) ?? {
            subjectKey: subjKey,
            label: ev.label || ev.subjectId.toUpperCase(),
            views: 0,
            durationSum: 0,
            durationCount: 0,
          };
          sStat.views += 1;
          if (ev.durationMs > 0) {
            sStat.durationSum += ev.durationMs;
            sStat.durationCount += 1;
          }
          subjectStats.set(subjKey, sStat);
        }

        if (ev.type === 'analysis_view') {
          analysisViews += 1;
          analysisVisitors.add(visitorId);
          analysisSessions.add(ev.sessionId);
          if (ev.durationMs > 0) {
            analysisDurationSum += ev.durationMs;
            analysisDurationCount += 1;
          }

          const aStat = analysisPageStats.get(ev.path) ?? {
            path: ev.path,
            label: ev.label || ev.path,
            views: 0,
            visitors: new Set<string>(),
            durationSum: 0,
            durationCount: 0,
          };
          aStat.views += 1;
          aStat.visitors.add(visitorId);
          if (ev.durationMs > 0) {
            aStat.durationSum += ev.durationMs;
            aStat.durationCount += 1;
          }
          analysisPageStats.set(ev.path, aStat);
        }
      }

      // Summary calculations
      let durationSumMs = 0;
      let bouncedSessions = 0;
      const deviceCounts = new Map<string, number>();
      const osCounts = new Map<string, number>();
      const browserCounts = new Map<string, number>();
      const referrerCounts = new Map<string, number>();

      for (const s of sessions) {
        durationSumMs += s.totalDurationMs;
        if ((sessionPageCount.get(s.sessionId) ?? 0) <= 1) {
          bouncedSessions += 1;
        }
        deviceCounts.set(s.deviceType, (deviceCounts.get(s.deviceType) ?? 0) + 1);
        osCounts.set(s.os, (osCounts.get(s.os) ?? 0) + 1);
        browserCounts.set(s.browser, (browserCounts.get(s.browser) ?? 0) + 1);
        referrerCounts.set(s.referrer, (referrerCounts.get(s.referrer) ?? 0) + 1);
      }

      const sessionCount = sessions.length;
      const timeline = Array.from(timelineBuckets.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([, b]) => ({
          label: b.label,
          fullDate: b.fullDate,
          visitors: b.visitors.size,
          sessions: b.sessions.size,
          pageviews: b.pageviews,
        }));

      const topPages = Array.from(pageStats.values())
        .sort((a, b) => b.views - a.views)
        .slice(0, 15)
        .map((p) => ({
          path: p.path,
          label: p.label,
          views: p.views,
          visitors: p.visitors.size,
          avgDurationMs: p.durationCount > 0 ? Math.round(p.durationSum / p.durationCount) : 0,
        }));

      const topSubjects = Array.from(subjectStats.values())
        .sort((a, b) => b.views - a.views)
        .slice(0, 10)
        .map((s) => ({
          subjectKey: s.subjectKey,
          label: s.label,
          views: s.views,
          avgDurationMs: s.durationCount > 0 ? Math.round(s.durationSum / s.durationCount) : 0,
        }));

      const topPdfs = Array.from(pdfStats.values())
        .sort((a, b) => b.views + b.downloads - (a.views + a.downloads))
        .slice(0, 10);

      const topAnalysisPages = Array.from(analysisPageStats.values())
        .sort((a, b) => b.views - a.views)
        .slice(0, 10)
        .map((a) => ({
          path: a.path,
          label: a.label,
          views: a.views,
          visitors: a.visitors.size,
          avgDurationMs: a.durationCount > 0 ? Math.round(a.durationSum / a.durationCount) : 0,
        }));

      const recentSessions = sessions.slice(0, 25).map((s) => ({
        sessionId: s.sessionId,
        visitorId: s.visitorId,
        deviceType: s.deviceType,
        os: s.os,
        browser: s.browser,
        referrer: s.referrer,
        entryPath: s.entryPath,
        totalDurationMs: s.totalDurationMs,
        startedAt: s.startedAt,
        lastSeenAt: s.lastSeenAt,
        events: (sessionEventsMap.get(s.sessionId) ?? []).map((ev) => ({
          type: ev.type,
          path: ev.path,
          label: ev.label,
          durationMs: ev.durationMs,
          createdAt: ev.createdAt,
        })),
      }));

      res.json({
        range,
        summary: {
          visitors: uniqueVisitors.size,
          sessions: sessionCount,
          pageviews: totalPageviews,
          avgDurationMs: sessionCount > 0 ? Math.round(durationSumMs / sessionCount) : 0,
          bounceRate: sessionCount > 0 ? Math.round((bouncedSessions / sessionCount) * 100) : 0,
          pdfViews: totalPdfViews,
          pdfDownloads: totalPdfDownloads,
          activeNow,
        },
        timeline,
        analysisUsage: {
          views: analysisViews,
          uniqueVisitors: analysisVisitors.size,
          sessionsUsingAnalysis: analysisSessions.size,
          adoptionPercent:
            uniqueVisitors.size > 0
              ? Math.round((analysisVisitors.size / uniqueVisitors.size) * 100)
              : 0,
          avgDurationMs:
            analysisDurationCount > 0
              ? Math.round(analysisDurationSum / analysisDurationCount)
              : 0,
          totalTimeMs: analysisDurationSum,
          topPages: topAnalysisPages,
        },
        topPages,
        topSubjects,
        topPdfs,
        devices: toBreakdown(deviceCounts, sessionCount),
        operatingSystems: toBreakdown(osCounts, sessionCount),
        browsers: toBreakdown(browserCounts, sessionCount),
        referrers: toBreakdown(referrerCounts, sessionCount),
        recentSessions,
      });
    } catch (err) {
      console.error('Admin analytics error:', err);
      res.status(500).json({ error: 'Failed to load analytics.' });
    }
  };
}
