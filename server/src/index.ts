import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { PrismaClient } from '@prisma/client';
import {
  clearSessionCookie,
  createSessionToken,
  hashPassword,
  requireAdmin,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth';
import {
  createAdminAnalyticsHandler,
  createCollectAnalyticsHandler,
  ensureAnalyticsTables,
} from './analytics';
import {
  createAdminReplaceSubmissionFileHandler,
  createAdminUpdateSubmissionHandler,
  createListApprovedPapersHandler,
  createStreamApprovedPaperFileHandler,
  ensureSubmissionColumns,
  listAllSubmissionMetadata,
} from './submissions';

const prisma = new PrismaClient();
const app = express();
const PORT = Number(process.env.PORT || 4000);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per upload
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, PNG, JPG, or WEBP files are allowed.'));
    }
  },
});

const adminFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB for redacted PDFs
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, PNG, JPG, or WEBP files are allowed.'));
    }
  },
});

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow same-origin / proxy / curl requests with no Origin header
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        cb(null, true);
      }
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.text({ type: 'text/plain', limit: '256kb' }));

ensureAnalyticsTables(prisma).catch((err) => {
  console.error('Analytics table initialization warning:', err);
});

ensureSubmissionColumns(prisma).catch((err) => {
  console.error('Submission schema initialization warning:', err);
});

/** Ensure the default admin user from env exists in AdminUser table. */
async function ensureDefaultAdmin(): Promise<void> {
  const username = process.env.ADMIN_USERNAME || 'pushkar006';
  const password = process.env.ADMIN_PASSWORD || 'pushkar@123';
  const existing = await prisma.adminUser.findUnique({ where: { username } });
  if (!existing) {
    await prisma.adminUser.create({
      data: {
        username,
        passwordHash: hashPassword(password),
      },
    });
  }
}

// Wake-up & health check endpoint (lightweight, called silently by frontend on load)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'graphic-era-pyq-backend',
    timestamp: new Date().toISOString(),
  });
});

// Submit feedback
app.post('/api/feedback', async (req: Request, res: Response) => {
  try {
    const { name, email, category, message, rating } = req.body ?? {};
    const cleanMessage = typeof message === 'string' ? message.trim() : '';
    if (!cleanMessage || cleanMessage.length < 3) {
      res.status(400).json({ error: 'Please write a feedback message (at least 3 characters).' });
      return;
    }
    if (cleanMessage.length > 2000) {
      res.status(400).json({ error: 'Feedback message is too long (max 2000 characters).' });
      return;
    }

    const parsedRating =
      typeof rating === 'number' && rating >= 1 && rating <= 5 ? Math.round(rating) : null;

    const saved = await prisma.feedback.create({
      data: {
        name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : null,
        email: typeof email === 'string' && email.trim() ? email.trim().slice(0, 150) : null,
        category:
          typeof category === 'string' && category.trim()
            ? category.trim().slice(0, 50)
            : 'general',
        message: cleanMessage,
        rating: parsedRating,
      },
    });

    res.status(201).json({ ok: true, id: saved.id });
  } catch (err) {
    console.error('Feedback error:', err);
    res.status(500).json({ error: 'Failed to save feedback. Check database connection.' });
  }
});

// Upload a PDF or image PYQ directly into PostgreSQL
app.post('/api/uploads', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please attach a PDF or image file.' });
      return;
    }

    const { uploaderName, course, semester, subject, examYear, notes } = req.body ?? {};
    const cleanCourse = typeof course === 'string' ? course.trim() : '';
    const cleanSemester = typeof semester === 'string' ? semester.trim() : '';
    const cleanSubject = typeof subject === 'string' ? subject.trim() : '';

    if (!cleanCourse || !cleanSemester) {
      res.status(400).json({ error: 'Course and semester are required.' });
      return;
    }

    const yearNum = examYear ? Number.parseInt(String(examYear), 10) : NaN;
    const validYear = Number.isFinite(yearNum) && yearNum >= 2000 && yearNum <= 2100 ? yearNum : null;

    const saved = await prisma.paperSubmission.create({
      data: {
        uploaderName:
          typeof uploaderName === 'string' && uploaderName.trim()
            ? uploaderName.trim().slice(0, 100)
            : null,
        course: cleanCourse.slice(0, 80),
        semester: cleanSemester.slice(0, 60),
        subject: cleanSubject ? cleanSubject.slice(0, 160) : null,
        examYear: validYear,
        notes: typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 500) : null,
        fileName: file.originalname.slice(0, 200),
        mimeType: file.mimetype,
        fileSize: file.size,
        fileData: new Uint8Array(file.buffer),
      },
      select: {
        id: true,
        fileName: true,
        fileSize: true,
        createdAt: true,
      },
    });

    res.status(201).json({ ok: true, submission: saved });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to upload paper. Check database connection.' });
  }
});

// Background analytics collection (public, non-blocking)
app.post('/api/analytics/collect', createCollectAnalyticsHandler(prisma));

// Public approved PYQ papers from database
app.get('/api/papers/approved', createListApprovedPapersHandler(prisma));
app.get('/api/papers/approved/:id/file', createStreamApprovedPaperFileHandler(prisma));

// Admin auth
app.post('/api/admin/login', async (req: Request, res: Response) => {
  try {
    await ensureDefaultAdmin();
    const { username, password } = req.body ?? {};
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    const cleanPass = typeof password === 'string' ? password : '';

    if (!cleanUser || !cleanPass) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const admin = await prisma.adminUser.findUnique({ where: { username: cleanUser } });
    if (!admin || !verifyPassword(cleanPass, admin.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = createSessionToken(admin.username);
    setSessionCookie(res, token);
    res.json({ ok: true, username: admin.username, token });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Login failed. Check database connection.' });
  }
});

app.post('/api/admin/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/admin/me', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  res.json({ ok: true, username: req.adminUsername });
});

// Admin analytics dashboard data
app.get('/api/admin/analytics', requireAdmin, createAdminAnalyticsHandler(prisma));

// Admin dashboard data (feedback + uploaded papers metadata without binary blobs)
app.get('/api/admin/overview', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const [feedback, submissions] = await Promise.all([
      prisma.feedback.findMany({
        orderBy: { createdAt: 'desc' },
      }),
      listAllSubmissionMetadata(prisma),
    ]);

    res.json({ feedback, submissions });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

// Stream uploaded PDF or image from PostgreSQL
app.get('/api/admin/uploads/:id/file', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid submission id.' });
      return;
    }

    const item = await prisma.paperSubmission.findUnique({
      where: { id },
      select: {
        fileName: true,
        mimeType: true,
        fileData: true,
      },
    });

    if (!item) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    const isDownload = req.query.download === '1';
    const safeName = item.fileName.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', item.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    res.send(Buffer.from(item.fileData));
  } catch (err) {
    console.error('File stream error:', err);
    res.status(500).json({ error: 'Failed to fetch uploaded file.' });
  }
});

// Update submission status, target path, or contributor name
app.patch('/api/admin/uploads/:id', requireAdmin, createAdminUpdateSubmissionHandler(prisma));

// Replace submission file (e.g. after redacting Roll No / personal details)
app.put(
  '/api/admin/uploads/:id/file',
  requireAdmin,
  adminFileUpload.single('file'),
  createAdminReplaceSubmissionFileHandler(prisma)
);

// Delete submission
app.delete('/api/admin/uploads/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid id.' });
      return;
    }
    await prisma.paperSubmission.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete upload error:', err);
    res.status(500).json({ error: 'Failed to delete submission.' });
  }
});

// Delete feedback
app.delete('/api/admin/feedback/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid id.' });
      return;
    }
    await prisma.feedback.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete feedback error:', err);
    res.status(500).json({ error: 'Failed to delete feedback.' });
  }
});

// Multer & global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    res.status(400).json({ error: 'File is too large. Maximum allowed size is 10 MB.' });
    return;
  }
  res.status(400).json({ error: err.message || 'Bad request.' });
});

app.listen(PORT, () => {
  console.log(`Graphic Era PYQ backend listening on http://localhost:${PORT}`);
});
