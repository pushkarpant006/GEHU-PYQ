import { useParams } from 'react-router-dom';
import { FolderCard } from '../components/FolderCard';
import { PageNavHeader } from '../components/PageNavHeader';
import { getYearById, useLibraryCourses } from '../services/libraryService';

export function YearPage() {
  const { courseId = '', yearId = '' } = useParams();
  const courses = useLibraryCourses();
  const { course, year } = getYearById(courseId, yearId, courses);

  if (!course || !year) {
    return (
      <PageNavHeader
        backTo={course ? `/course/${course.id}` : '/'}
        backLabel="Back"
        eyebrow="NOT FOUND"
        title="Year folder not found"
        subtitle="Go back to choose another academic year."
      />
    );
  }

  return (
    <>
      <PageNavHeader
        backTo={`/course/${course.id}`}
        backLabel="Back"
        eyebrow={course.title}
        title={year.title}
        subtitle={year.subtitle}
      />

      {year.semesters.length > 0 ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="section-header">
            <h2 className="section-title">Select semester</h2>
            <span className="micro-label-muted">
              {String(year.semesters.length).padStart(2, '0')} SEMESTERS
            </span>
          </div>

          <div className="card-grid">
            {year.semesters.map((semester) => (
              <FolderCard
                key={semester.id}
                to={`/course/${course.id}/year/${year.id}/semester/${semester.id}`}
                title={semester.title}
                subtitle={semester.subtitle}
                actionLabel="Open semester"
              />
            ))}
          </div>
        </section>
      ) : (
        <section className="dashed-banner">
          <span className="micro-label-muted">PDF LIBRARY</span>
          <h2 className="dashed-banner-title">This folder is ready for content.</h2>
          <p className="dashed-banner-text">
            No PDFs here yet. Explore <strong>B.Tech / Year 1</strong> for the complete sample flow.
          </p>
        </section>
      )}
    </>
  );
}
