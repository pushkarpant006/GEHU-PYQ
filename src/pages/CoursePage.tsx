import { useParams } from 'react-router-dom';
import { FolderCard } from '../components/FolderCard';
import { PageNavHeader } from '../components/PageNavHeader';
import { getCourseById, useLibraryCourses } from '../services/libraryService';

export function CoursePage() {
  const { courseId = '' } = useParams();
  const courses = useLibraryCourses();
  const course = getCourseById(courseId, courses);

  if (!course) {
    return (
      <PageNavHeader
        backTo="/"
        backLabel="Back"
        eyebrow="NOT FOUND"
        title="Course not found"
        subtitle="Return to all courses to browse available university folders."
      />
    );
  }

  return (
    <>
      <PageNavHeader
        backTo="/"
        backLabel="Back"
        eyebrow="COURSE FOLDER"
        title={course.title}
        subtitle={course.fullName}
      />

      <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="section-header">
          <h2 className="section-title">Select year</h2>
          <span className="micro-label-muted">
            {String(course.years.length).padStart(2, '0')} YEARS
          </span>
        </div>

        <div className="card-grid">
          {course.years.map((year) => (
            <FolderCard
              key={year.id}
              to={`/course/${course.id}/year/${year.id}`}
              title={year.title}
              subtitle={year.subtitle}
              actionLabel="Open year"
            />
          ))}
        </div>
      </section>

      <section className="dashed-banner">
        <span className="micro-label-muted">PDF LIBRARY</span>
        <p className="dashed-banner-text">
          Select a year folder to browse semesters, question papers, and topic analysis.
        </p>
      </section>
    </>
  );
}
