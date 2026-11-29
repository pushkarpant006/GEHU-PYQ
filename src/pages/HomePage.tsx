import { Layers } from 'lucide-react';
import { FolderCard } from '../components/FolderCard';
import { getCourses } from '../services/libraryService';

export function HomePage() {
  const courses = getCourses();
  const countLabel = `${String(courses.length).padStart(2, '0')} COURSES`;

  return (
    <>
      <section className="hero-block">
        <span className="micro-label">GRAPHIC ERA / PYQ LIBRARY</span>
        <h1 className="page-title">Your next paper starts here.</h1>
        <p className="page-subtitle">
          Previous-year question papers and topic analysis, neatly filed by course and semester.
        </p>

        <div className="path-callout" style={{ marginTop: '6px' }}>
          <Layers size={18} className="path-callout-icon" />
          <span>Course / Year / Semester / Subject / Theory or Practical</span>
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="section-header">
          <h2 className="section-title">All courses</h2>
          <span className="micro-label-muted">{countLabel}</span>
        </div>

        <div className="card-grid card-grid-3">
          {courses.map((course) => (
            <FolderCard
              key={course.id}
              to={`/course/${course.id}`}
              title={course.title}
              subtitle={course.fullName}
              actionLabel="Open course"
            />
          ))}
        </div>
      </section>

      <section className="dashed-banner" aria-label="Archive information">
        <h3 className="dashed-banner-title">Actual university question papers ready to view.</h3>
        <p className="dashed-banner-text">
          Showing only courses currently available in the archive. Tap any paper to read it directly
          inside Graphic Era PYQ Library.
        </p>
      </section>
    </>
  );
}
