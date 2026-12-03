import type { PrismaClient } from '@prisma/client';
import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from './auth';

export const RANDOM_CONTRIBUTOR_NAMES = [
  'Campus Knight',
  '2 AM Scholar',
  'GEHU Senior',
  'Silent Topper',
  'Night Owl',
  'Library Legend',
  'Backbench Savior',
  'Maggi Warrior',
  'Exam Comrade',
  'Sem Saver',
  'Chai & PYQ',
  'Anonymous Legend',
];

export function pickRandomContributorName(): string {
  const idx = Math.floor(Math.random() * RANDOM_CONTRIBUTOR_NAMES.length);
  return RANDOM_CONTRIBUTOR_NAMES[idx] || 'GEHU Contributor';
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'general';
}

function cleanOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function inferCourseMapping(course: string): { courseId: string; courseTitle: string } {
  const norm = course.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (norm === 'btech') return { courseId: 'btech', courseTitle: 'B.Tech' };
  if (norm === 'bca') return { courseId: 'bca', courseTitle: 'BCA' };
  if (norm === 'bba') return { courseId: 'bba', courseTitle: 'BBA' };
  if (norm === 'bcom') return { courseId: 'bcom', courseTitle: 'B.Com' };
  const cleanTitle = course.trim() || 'Other';
  return { courseId: slugify(cleanTitle), courseTitle: cleanTitle };
}

function inferSemesterAndYear(semester: string): { yearId: string; semesterId: string } {
  const match = semester.match(/\d+/);
  const semNum = match ? Number.parseInt(match[0], 10) : 1;
  const clampedSem = Number.isFinite(semNum) && semNum >= 1 && semNum <= 8 ? semNum : 1;
  const yearNum = Math.ceil(clampedSem / 2);
  return {
    yearId: `year-${yearNum}`,
    semesterId: `sem-${clampedSem}`,
  };
}

export interface SubmissionMetadataRow {
  id: number;
  uploaderName: string | null;
  course: string;
  semester: string;
  subject: string | null;
  examYear: number | null;
  notes: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  status: string;
  targetCourseId: string | null;
  targetCourseTitle: string | null;
  targetYearId: string | null;
  targetSemesterId: string | null;
  targetSubjectId: string | null;
  targetSubjectTitle: string | null;
  targetSubjectCode: string | null;
  targetPaperType: string | null;
  targetPaperTitle: string | null;
  contributorName: string | null;
  approvedAt: Date | null;
  createdAt: Date;
}

/**
 * Ensures PaperSubmission target/contributor columns exist on boot so deployments
 * work seamlessly even if `prisma db push` was not run manually.
 */
export async function ensureSubmissionColumns(prisma: PrismaClient): Promise<void> {
  const statements = [
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetCourseId" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetCourseTitle" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetYearId" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetSemesterId" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetSubjectId" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetSubjectTitle" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetSubjectCode" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetPaperType" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "targetPaperTitle" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "contributorName" TEXT;`,
    `ALTER TABLE "PaperSubmission" ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);`,
    `CREATE INDEX IF NOT EXISTS "PaperSubmission_status_idx" ON "PaperSubmission"("status");`,
  ];

  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }
}

export async function listAllSubmissionMetadata(
  prisma: PrismaClient
): Promise<SubmissionMetadataRow[]> {
  return prisma.$queryRawUnsafe<SubmissionMetadataRow[]>(`
    SELECT
      "id",
      "uploaderName",
      "course",
      "semester",
      "subject",
      "examYear",
      "notes",
      "fileName",
      "mimeType",
      "fileSize",
      "status",
      "targetCourseId",
      "targetCourseTitle",
      "targetYearId",
      "targetSemesterId",
      "targetSubjectId",
      "targetSubjectTitle",
      "targetSubjectCode",
      "targetPaperType",
      "targetPaperTitle",
      "contributorName",
      "approvedAt",
      "createdAt"
    FROM "PaperSubmission"
    ORDER BY "createdAt" DESC
  `);
}

export function createListApprovedPapersHandler(prisma: PrismaClient) {
  return async (_req: Request, res: Response): Promise<void> => {
    try {
      const rows = await prisma.$queryRawUnsafe<SubmissionMetadataRow[]>(`
        SELECT
          "id",
          "uploaderName",
          "course",
          "semester",
          "subject",
          "examYear",
          "notes",
          "fileName",
          "mimeType",
          "fileSize",
          "status",
          "targetCourseId",
          "targetCourseTitle",
          "targetYearId",
          "targetSemesterId",
          "targetSubjectId",
          "targetSubjectTitle",
          "targetSubjectCode",
          "targetPaperType",
          "targetPaperTitle",
          "contributorName",
          "approvedAt",
          "createdAt"
        FROM "PaperSubmission"
        WHERE "status" = 'approved'
        ORDER BY COALESCE("examYear", EXTRACT(YEAR FROM "createdAt")::int) DESC,
                 COALESCE("approvedAt", "createdAt") DESC
      `);

      const papers = rows.map((row) => {
        const inferredCourse = inferCourseMapping(row.course);
        const inferredSem = inferSemesterAndYear(row.semester);
        const courseId = row.targetCourseId || inferredCourse.courseId;
        const courseTitle = row.targetCourseTitle || inferredCourse.courseTitle;
        const yearId = row.targetYearId || inferredSem.yearId;
        const semesterId = row.targetSemesterId || inferredSem.semesterId;
        const subjectTitle = row.targetSubjectTitle || row.subject || 'General Paper';
        const subjectCode = row.targetSubjectCode || '';
        const subjectId = row.targetSubjectId || slugify(subjectCode || subjectTitle);
        const paperType = row.targetPaperType === 'practical' ? 'practical' : 'theory';
        const examYear = row.examYear || new Date(row.createdAt).getFullYear();
        const title = row.targetPaperTitle || `${examYear} · End Term`;
        const contributedBy = row.contributorName || row.uploaderName || 'GEHU Contributor';

        return {
          id: row.id,
          courseId,
          courseTitle,
          yearId,
          semesterId,
          subjectId,
          subjectTitle,
          subjectCode,
          paperType,
          title,
          examYear,
          fileName: row.fileName,
          mimeType: row.mimeType,
          fileSize: row.fileSize,
          contributedBy,
          approvedAt: row.approvedAt ? row.approvedAt.toISOString() : row.createdAt.toISOString(),
        };
      });

      res.json({ papers });
    } catch (err) {
      console.error('List approved papers error:', err);
      res.status(500).json({ error: 'Failed to load approved papers.' });
    }
  };
}

export function createStreamApprovedPaperFileHandler(prisma: PrismaClient) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Invalid paper id.' });
        return;
      }

      const rows = await prisma.$queryRawUnsafe<
        Array<{
          fileName: string;
          mimeType: string;
          fileSize: number;
          fileData: Uint8Array;
          status: string;
        }>
      >(
        `SELECT "fileName", "mimeType", "fileSize", "fileData", "status"
         FROM "PaperSubmission"
         WHERE "id" = $1
         LIMIT 1`,
        id
      );

      const item = rows[0];
      if (!item || item.status !== 'approved') {
        res.status(404).json({ error: 'Approved paper not found.' });
        return;
      }

      const isDownload = req.query.download === '1';
      const safeName = item.fileName.replace(/["\r\n]/g, '_');
      res.setHeader('Content-Type', item.mimeType);
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
      );
      res.send(Buffer.from(item.fileData));
    } catch (err) {
      console.error('Stream approved paper error:', err);
      res.status(500).json({ error: 'Failed to fetch approved paper.' });
    }
  };
}

export function createAdminUpdateSubmissionHandler(prisma: PrismaClient) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Invalid submission id.' });
        return;
      }

      const existingRows = await prisma.$queryRawUnsafe<SubmissionMetadataRow[]>(
        `SELECT
          "id", "uploaderName", "course", "semester", "subject", "examYear", "notes",
          "fileName", "mimeType", "fileSize", "status", "targetCourseId", "targetCourseTitle",
          "targetYearId", "targetSemesterId", "targetSubjectId", "targetSubjectTitle",
          "targetSubjectCode", "targetPaperType", "targetPaperTitle", "contributorName",
          "approvedAt", "createdAt"
         FROM "PaperSubmission" WHERE "id" = $1 LIMIT 1`,
        id
      );
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Submission not found.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const nextStatus =
        typeof body.status === 'string' && ['pending', 'approved', 'rejected'].includes(body.status)
          ? body.status
          : existing.status;

      const nextCourseTitle =
        cleanOptionalText(body.targetCourseTitle, 80) ??
        existing.targetCourseTitle ??
        inferCourseMapping(existing.course).courseTitle;
      const nextCourseId =
        cleanOptionalText(body.targetCourseId, 80) ??
        existing.targetCourseId ??
        inferCourseMapping(nextCourseTitle).courseId;

      const inferredSem = inferSemesterAndYear(existing.semester);
      const nextSemesterId =
        cleanOptionalText(body.targetSemesterId, 40) ??
        existing.targetSemesterId ??
        inferredSem.semesterId;
      const nextYearId =
        cleanOptionalText(body.targetYearId, 40) ??
        existing.targetYearId ??
        inferSemesterAndYear(nextSemesterId).yearId;

      const nextSubjectTitle =
        cleanOptionalText(body.targetSubjectTitle, 180) ??
        existing.targetSubjectTitle ??
        existing.subject ??
        'General Paper';
      const nextSubjectCode =
        body.targetSubjectCode !== undefined
          ? cleanOptionalText(body.targetSubjectCode, 60)
          : existing.targetSubjectCode;
      const nextSubjectId =
        cleanOptionalText(body.targetSubjectId, 120) ??
        existing.targetSubjectId ??
        slugify(nextSubjectCode || nextSubjectTitle);

      const nextPaperType =
        body.targetPaperType === 'practical' || body.targetPaperType === 'theory'
          ? body.targetPaperType
          : existing.targetPaperType === 'practical'
            ? 'practical'
            : 'theory';

      const parsedExamYear =
        typeof body.examYear === 'number' && Number.isFinite(body.examYear)
          ? Math.round(body.examYear)
          : typeof body.examYear === 'string' && body.examYear.trim()
            ? Number.parseInt(body.examYear, 10)
            : existing.examYear;
      const nextExamYear =
        parsedExamYear && Number.isFinite(parsedExamYear) && parsedExamYear >= 2000 && parsedExamYear <= 2100
          ? parsedExamYear
          : existing.examYear ?? new Date(existing.createdAt).getFullYear();

      const nextPaperTitle =
        cleanOptionalText(body.targetPaperTitle, 160) ??
        existing.targetPaperTitle ??
        `${nextExamYear} · End Term`;

      const nextFileName =
        cleanOptionalText(body.fileName, 200) ?? existing.fileName;

      // Contributor resolution:
      // - If caller passed contributorName explicitly (even empty string), use it or fall back to random if empty.
      // - If caller did not pass contributorName, keep existing contributorName or uploaderName, or random on approval.
      let nextContributorName: string | null = existing.contributorName;
      if (Object.prototype.hasOwnProperty.call(body, 'contributorName')) {
        const provided = cleanOptionalText(body.contributorName, 100);
        nextContributorName = provided ?? (nextStatus === 'approved' ? pickRandomContributorName() : null);
      } else if (nextStatus === 'approved' && !nextContributorName) {
        nextContributorName = cleanOptionalText(existing.uploaderName, 100) ?? pickRandomContributorName();
      }

      const nextApprovedAt =
        nextStatus === 'approved' ? existing.approvedAt ?? new Date() : existing.approvedAt;

      const updatedRows = await prisma.$queryRawUnsafe<SubmissionMetadataRow[]>(
        `UPDATE "PaperSubmission"
         SET
           "status" = $2,
           "examYear" = $3,
           "fileName" = $4,
           "targetCourseId" = $5,
           "targetCourseTitle" = $6,
           "targetYearId" = $7,
           "targetSemesterId" = $8,
           "targetSubjectId" = $9,
           "targetSubjectTitle" = $10,
           "targetSubjectCode" = $11,
           "targetPaperType" = $12,
           "targetPaperTitle" = $13,
           "contributorName" = $14,
           "approvedAt" = $15
         WHERE "id" = $1
         RETURNING
           "id", "uploaderName", "course", "semester", "subject", "examYear", "notes",
           "fileName", "mimeType", "fileSize", "status", "targetCourseId", "targetCourseTitle",
           "targetYearId", "targetSemesterId", "targetSubjectId", "targetSubjectTitle",
           "targetSubjectCode", "targetPaperType", "targetPaperTitle", "contributorName",
           "approvedAt", "createdAt"`,
        id,
        nextStatus,
        nextExamYear,
        nextFileName,
        nextCourseId,
        nextCourseTitle,
        nextYearId,
        nextSemesterId,
        nextSubjectId,
        nextSubjectTitle,
        nextSubjectCode,
        nextPaperType,
        nextPaperTitle,
        nextContributorName,
        nextApprovedAt
      );

      res.json({ ok: true, submission: updatedRows[0] });
    } catch (err) {
      console.error('Update submission error:', err);
      res.status(500).json({ error: 'Failed to update submission.' });
    }
  };
}

export function createAdminReplaceSubmissionFileHandler(prisma: PrismaClient) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Invalid submission id.' });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please provide the updated PDF or image file.' });
        return;
      }

      const updated = await prisma.paperSubmission.update({
        where: { id },
        data: {
          fileName: file.originalname.slice(0, 200),
          mimeType: file.mimetype,
          fileSize: file.size,
          fileData: new Uint8Array(file.buffer),
        },
        select: {
          id: true,
          fileName: true,
          mimeType: true,
          fileSize: true,
        },
      });

      res.json({ ok: true, submission: updated });
    } catch (err) {
      console.error('Replace file error:', err);
      res.status(500).json({ error: 'Failed to save redacted file.' });
    }
  };
}
