export type PaperType = 'theory' | 'practical';

export interface PaperDocument {
  id: string;
  year: number;
  title: string;
  subtitle: string;
  fileName: string;
  fileSize: string;
  pdfUrl: string;
  contributedBy?: string;
  mimeType?: string;
  isDatabasePaper?: boolean;
}

export interface SubjectItem {
  id: string;
  title: string;
  code: string;
  subtitle: string;
  papers: Record<PaperType, PaperDocument[]>;
}

export interface SemesterItem {
  id: string;
  title: string;
  subtitle: string;
  subjects: SubjectItem[];
}

export interface YearItem {
  id: string;
  title: string;
  subtitle: string;
  semesters: SemesterItem[];
}

export interface CourseItem {
  id: string;
  title: string;
  fullName: string;
  years: YearItem[];
}

export interface ImportantTopicItem {
  topic: string;
  priority: 'High' | 'Medium' | 'Core';
  frequencyLabel: string;
  years: number[];
  questionCount: number;
  subtopics: string[];
  sampleQuestions: string[];
}

export interface AnalysisReport {
  papersAnalyzed: number;
  yearsAnalyzed: number[];
  summary: string;
  topics: ImportantTopicItem[];
}

export interface SubjectAnalysis extends AnalysisReport {
  lastThreeYears?: AnalysisReport;
}
