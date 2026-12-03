import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { AppShell } from './components/AppShell';
import { HomePage } from './pages/HomePage';
import { CoursePage } from './pages/CoursePage';
import { YearPage } from './pages/YearPage';
import { SemesterPage } from './pages/SemesterPage';
import { SubjectPage } from './pages/SubjectPage';
import { PaperListPage } from './pages/PaperListPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { SubmitPage } from './pages/SubmitPage';
import { AdminPage } from './pages/AdminPage';
import { LegalPage } from './pages/LegalPage';
import { filterAnalyticsEvent } from './services/analyticsService';
import { initBackgroundTracker, trackRouteVisit } from './services/backgroundTracker';
import { ensureApprovedPapersLoaded } from './services/libraryService';

function BackgroundAnalyticsObserver() {
  const { pathname } = useLocation();

  useEffect(() => {
    initBackgroundTracker();
    ensureApprovedPapersLoaded();
  }, []);

  useEffect(() => {
    trackRouteVisit(pathname);
  }, [pathname]);

  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <BackgroundAnalyticsObserver />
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
          <Route path="/contribute" element={<SubmitPage initialTab="upload" />} />
          <Route path="/upload" element={<SubmitPage initialTab="upload" />} />
          <Route path="/feedback" element={<SubmitPage initialTab="feedback" />} />
          <Route path="/legal" element={<LegalPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <Analytics beforeSend={filterAnalyticsEvent} />
    </BrowserRouter>
  );
}

export default App;
