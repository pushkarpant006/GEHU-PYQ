import { useEffect, useSyncExternalStore } from 'react';
import generatedLibrary from '../data/generatedLibrary.json';
import generatedAnalysis from '../data/generatedAnalysis.json';
import {
  fetchApprovedDatabasePapers,
  getApiUrl,
  type ApprovedDatabasePaper,
} from './apiService';
import type {
  CourseItem,
  PaperDocument,
  PaperType,
  SemesterItem,
  SubjectAnalysis,
  SubjectItem,
  YearItem,
} from '../types/library';

const BASE_COURSES: CourseItem[] = generatedLibrary as CourseItem[];
const ANALYSIS_MAP = generatedAnalysis as Record<string, SubjectAnalysis>;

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

export function slugifyLibraryId(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'general'
  );
}

export function getYearIdForSemester(semesterId: string): string {
  const match = semesterId.match(/\d+/);
  const semNum = match ? Number.parseInt(match[0], 10) : 1;
  const clamped = Number.isFinite(semNum) && semNum >= 1 && semNum <= 8 ? semNum : 1;
  return `year-${Math.ceil(clamped / 2)}`;
}

function formatBytesLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function ordinalLabel(num: number): string {
  if (num === 1) return '1st';
  if (num === 2) return '2nd';
  if (num === 3) return '3rd';
  return `${num}th`;
}

function numericOrder(id: string): number {
  const match = id.match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : 99;
}

function cloneCourses(courses: CourseItem[]): CourseItem[] {
  return courses.map((course) => ({
    ...course,
    years: course.years.map((year) => ({
      ...year,
      semesters: year.semesters.map((sem) => ({
        ...sem,
        subjects: sem.subjects.map((sub) => ({
          ...sub,
          papers: {
            theory: [...sub.papers.theory],
            practical: [...sub.papers.practical],
          },
        })),
      })),
    })),
  }));
}

function mergeDatabasePapers(
  baseCourses: CourseItem[],
  dbPapers: ApprovedDatabasePaper[]
): CourseItem[] {
  if (dbPapers.length === 0) return baseCourses;

  const merged = cloneCourses(baseCourses);

  for (const item of dbPapers) {
    let course = merged.find((c) => c.id === item.courseId);
    if (!course) {
      course = {
        id: item.courseId,
        title: item.courseTitle || item.courseId.toUpperCase(),
        fullName: item.courseTitle || item.courseId.toUpperCase(),
        years: [],
      };
      merged.push(course);
    }

    const resolvedYearId = item.yearId || getYearIdForSemester(item.semesterId);
    let year = course.years.find((y) => y.id === resolvedYearId);
    if (!year) {
      const yearNum = numericOrder(resolvedYearId);
      year = {
        id: resolvedYearId,
        title: `Year ${yearNum}`,
        subtitle: `${ordinalLabel(yearNum)} Year PYQs`,
        semesters: [],
      };
      course.years.push(year);
      course.years.sort((a, b) => numericOrder(a.id) - numericOrder(b.id));
    }

    let semester = year.semesters.find((s) => s.id === item.semesterId);
    if (!semester) {
      const semNum = numericOrder(item.semesterId);
      semester = {
        id: item.semesterId,
        title: `Semester ${semNum}`,
        subtitle: `${ordinalLabel(semNum)} Semester subjects`,
        subjects: [],
      };
      year.semesters.push(semester);
      year.semesters.sort((a, b) => numericOrder(a.id) - numericOrder(b.id));
    }

    const normalizedCode = (item.subjectCode || '').trim().toLowerCase();
    const normalizedTitle = (item.subjectTitle || '').trim().toLowerCase();
    let subject = semester.subjects.find(
      (sub) =>
        sub.id === item.subjectId ||
        (normalizedCode && sub.code.toLowerCase() === normalizedCode) ||
        (normalizedTitle && sub.title.toLowerCase() === normalizedTitle)
    );

    if (!subject) {
      const displayTitle =
        item.subjectCode && !item.subjectTitle.toLowerCase().includes(item.subjectCode.toLowerCase())
          ? `${item.subjectTitle} (${item.subjectCode})`
          : item.subjectTitle;
      subject = {
        id: item.subjectId || slugifyLibraryId(item.subjectCode || item.subjectTitle),
        title: displayTitle,
        code: item.subjectCode || '',
        subtitle: '0 question papers',
        papers: { theory: [], practical: [] },
      };
      semester.subjects.push(subject);
    }

    const docId = `db-paper-${item.id}`;
    const bucket = subject.papers[item.paperType];
    if (!bucket.some((p) => p.id === docId)) {
      bucket.push({
        id: docId,
        year: item.examYear,
        title: item.title,
        subtitle: item.fileName,
        fileName: item.fileName,
        fileSize: formatBytesLabel(item.fileSize),
        pdfUrl: getApiUrl(`/api/papers/approved/${item.id}/file`),
        contributedBy: item.contributedBy,
        mimeType: item.mimeType,
        isDatabasePaper: true,
      });
    }

    const totalCount = subject.papers.theory.length + subject.papers.practical.length;
    subject.subtitle = `${totalCount} question paper${totalCount === 1 ? '' : 's'}`;
  }

  return merged;
}

// Reactive store combining static offline library with live approved DB papers
let currentCourses: CourseItem[] = BASE_COURSES;
let loadStarted = false;
let inFlightPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): CourseItem[] {
  return currentCourses;
}

export async function refreshApprovedPapers(): Promise<void> {
  if (inFlightPromise) return inFlightPromise;
  inFlightPromise = fetchApprovedDatabasePapers()
    .then((papers) => {
      currentCourses = mergeDatabasePapers(BASE_COURSES, papers);
      notifyListeners();
    })
    .catch(() => {
      // Keep static offline PYQs intact if backend is offline or unreachable
    })
    .finally(() => {
      inFlightPromise = null;
    });
  return inFlightPromise;
}

export function ensureApprovedPapersLoaded(): void {
  if (loadStarted) return;
  loadStarted = true;
  void refreshApprovedPapers();
}

export function useLibraryCourses(): CourseItem[] {
  useEffect(() => {
    ensureApprovedPapersLoaded();
  }, []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getBaseCourses(): CourseItem[] {
  return BASE_COURSES;
}

export function getCourses(): CourseItem[] {
  return currentCourses;
}

export function getCourseById(courseId: string, courses: CourseItem[] = currentCourses): CourseItem | undefined {
  return courses.find((c) => c.id === courseId);
}

export function getYearById(
  courseId: string,
  yearId: string,
  courses: CourseItem[] = currentCourses
): {
  course?: CourseItem;
  year?: YearItem;
} {
  const course = getCourseById(courseId, courses);
  const year = course?.years.find((y) => y.id === yearId);
  return { course, year };
}

export function getSemesterById(
  courseId: string,
  yearId: string,
  semesterId: string,
  courses: CourseItem[] = currentCourses
): {
  course?: CourseItem;
  year?: YearItem;
  semester?: SemesterItem;
} {
  const { course, year } = getYearById(courseId, yearId, courses);
  const semester = year?.semesters.find((s) => s.id === semesterId);
  return { course, year, semester };
}

export function getSubjectById(
  courseId: string,
  yearId: string,
  semesterId: string,
  subjectId: string,
  courses: CourseItem[] = currentCourses
): {
  course?: CourseItem;
  year?: YearItem;
  semester?: SemesterItem;
  subject?: SubjectItem;
} {
  const { course, year, semester } = getSemesterById(courseId, yearId, semesterId, courses);
  const subject = semester?.subjects.find((sub) => sub.id === subjectId);
  return { course, year, semester, subject };
}

export function getPapersForSubject(
  subject: SubjectItem,
  paperType: PaperType
): PaperDocument[] {
  return [...subject.papers[paperType]].sort((a, b) => b.year - a.year);
}

export function getSubjectAnalysis(
  courseId: string,
  semesterId: string,
  subjectId: string,
  paperType: PaperType
): SubjectAnalysis | undefined {
  return ANALYSIS_MAP[`${courseId}/${semesterId}/${subjectId}/${paperType}`];
}
