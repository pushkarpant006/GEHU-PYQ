import generatedLibrary from '../data/generatedLibrary.json';
import generatedAnalysis from '../data/generatedAnalysis.json';
import type {
  CourseItem,
  PaperDocument,
  PaperType,
  SemesterItem,
  SubjectAnalysis,
  SubjectItem,
  YearItem,
} from '../types/library';

const COURSES: CourseItem[] = generatedLibrary as CourseItem[];
const ANALYSIS_MAP = generatedAnalysis as Record<string, SubjectAnalysis>;

export function getCourses(): CourseItem[] {
  return COURSES;
}

export function getCourseById(courseId: string): CourseItem | undefined {
  return COURSES.find((c) => c.id === courseId);
}

export function getYearById(courseId: string, yearId: string): {
  course?: CourseItem;
  year?: YearItem;
} {
  const course = getCourseById(courseId);
  const year = course?.years.find((y) => y.id === yearId);
  return { course, year };
}

export function getSemesterById(
  courseId: string,
  yearId: string,
  semesterId: string
): {
  course?: CourseItem;
  year?: YearItem;
  semester?: SemesterItem;
} {
  const { course, year } = getYearById(courseId, yearId);
  const semester = year?.semesters.find((s) => s.id === semesterId);
  return { course, year, semester };
}

export function getSubjectById(
  courseId: string,
  yearId: string,
  semesterId: string,
  subjectId: string
): {
  course?: CourseItem;
  year?: YearItem;
  semester?: SemesterItem;
  subject?: SubjectItem;
} {
  const { course, year, semester } = getSemesterById(courseId, yearId, semesterId);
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
