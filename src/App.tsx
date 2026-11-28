import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { AppShell } from './components/AppShell';
import { HomePage } from './pages/HomePage';
import { CoursePage } from './pages/CoursePage';
import { YearPage } from './pages/YearPage';
import { SemesterPage } from './pages/SemesterPage';
import { SubjectPage } from './pages/SubjectPage';
import { PaperListPage } from './pages/PaperListPage';
import { AnalysisPage } from './pages/AnalysisPage';

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/course/:courseId" element={<CoursePage />} />
          <Route path="/course/:courseId/year/:yearId" element={<YearPage />} />
          <Route
            path="/course/:courseId/year/:yearId/semester/:semesterId"
            element={<SemesterPage />}
          />
          <Route
            path="/course/:courseId/year/:yearId/semester/:semesterId/subject/:subjectId"
            element={<SubjectPage />}
          />
          <Route
            path="/course/:courseId/year/:yearId/semester/:semesterId/subject/:subjectId/:paperType"
            element={<PaperListPage />}
          />
          <Route
            path="/course/:courseId/year/:yearId/semester/:semesterId/subject/:subjectId/:paperType/analysis"
            element={<AnalysisPage />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <Analytics />
    </BrowserRouter>
  );
}

export default App;
