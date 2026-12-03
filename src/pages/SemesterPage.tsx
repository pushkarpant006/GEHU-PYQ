import { useParams } from 'react-router-dom';
import { FolderCard } from '../components/FolderCard';
import { PageNavHeader } from '../components/PageNavHeader';
import { getSemesterById, useLibraryCourses } from '../services/libraryService';

export function SemesterPage() {
  const { courseId = '', yearId = '', semesterId = '' } = useParams();
  const courses = useLibraryCourses();
  const { course, year, semester } = getSemesterById(courseId, yearId, semesterId, courses);

  if (!course || !year || !semester) {
    return (
      <PageNavHeader
        backTo={course && year ? `/course/${course.id}/year/${year.id}` : '/'}
        backLabel="Back"
        eyebrow="NOT FOUND"
        title="Semester not found"
        subtitle="Go back to choose another semester."
      />
    );
  }

  return (
    <>
      <PageNavHeader
        backTo={`/course/${course.id}/year/${year.id}`}
        backLabel="Back"
        eyebrow={`${course.title} / ${year.title}`}
        title={semester.title}
        subtitle={semester.subtitle}
      />

      <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="section-header">
          <h2 className="section-title">Subjects</h2>
          <span className="micro-label-muted">
            {String(semester.subjects.length).padStart(2, '0')} SUBJECTS
          </span>
        </div>

        <div className="card-grid">
          {semester.subjects.map((subject) => (
            <FolderCard
              key={subject.id}
              to={`/course/${course.id}/year/${year.id}/semester/${semester.id}/subject/${subject.id}`}
              title={subject.title}
              subtitle={subject.subtitle}
              actionLabel="Open subject"
            />
          ))}
        </div>
      </section>
    </>
  );
}
