import { useParams } from 'react-router-dom';
import { BookOpen, FlaskConical } from 'lucide-react';
import { FolderCard } from '../components/FolderCard';
import { PageNavHeader } from '../components/PageNavHeader';
import { getSubjectById, useLibraryCourses } from '../services/libraryService';

export function SubjectPage() {
  const { courseId = '', yearId = '', semesterId = '', subjectId = '' } = useParams();
  const courses = useLibraryCourses();
  const { course, year, semester, subject } = getSubjectById(
    courseId,
    yearId,
    semesterId,
    subjectId,
    courses
  );

  if (!course || !year || !semester || !subject) {
    return (
      <PageNavHeader
        backTo={
          course && year && semester
            ? `/course/${course.id}/year/${year.id}/semester/${semester.id}`
            : '/'
        }
        backLabel="Back"
        eyebrow="NOT FOUND"
        title="Subject not found"
        subtitle="Go back to choose another subject."
      />
    );
  }

  const basePath = `/course/${course.id}/year/${year.id}/semester/${semester.id}/subject/${subject.id}`;
  const theoryCount = subject.papers.theory.length;
  const practicalCount = subject.papers.practical.length;

  return (
    <>
      <PageNavHeader
        backTo={`/course/${course.id}/year/${year.id}/semester/${semester.id}`}
        backLabel="Back"
        eyebrow={`${course.title} / ${year.title} / ${semester.title}`}
        title={subject.title}
        subtitle="Choose Theory or Practical papers — last-night fight yahin se shuru hoti hai ⚔️📚"
      />

      <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="section-header">
          <h2 className="section-title">Paper category</h2>
          <span className="micro-label-muted">02 FOLDERS</span>
        </div>

        <div className="card-grid">
          <FolderCard
            to={`${basePath}/theory`}
            title="Theory"
            subtitle={
              theoryCount > 0
                ? `${theoryCount} exam paper${theoryCount === 1 ? '' : 's'} available`
                : 'Paper gayab hai bhai 💀'
            }
            actionLabel="View papers"
            icon={<BookOpen size={22} strokeWidth={1.9} />}
          />

          <FolderCard
            to={`${basePath}/practical`}
            title="Practical"
            subtitle={
              practicalCount > 0
                ? `${practicalCount} exam paper${practicalCount === 1 ? '' : 's'} available`
                : 'Paper gayab hai bhai 💀'
            }
            actionLabel="View papers"
            icon={<FlaskConical size={22} strokeWidth={1.9} />}
          />
        </div>
      </section>
    </>
  );
}
