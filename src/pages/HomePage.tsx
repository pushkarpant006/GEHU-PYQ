import { Layers } from 'lucide-react';
import { FolderCard } from '../components/FolderCard';
import { useLibraryCourses } from '../services/libraryService';

export function HomePage() {
  const courses = useLibraryCourses();
  const countLabel = `${String(courses.length).padStart(2, '0')} COURSES`;

  return (
    <>
      <section className="hero-block">
        <span className="micro-label">GRAPHIC ERA / PYQ SURVIVAL KIT 🌙☕</span>
        <h1 className="page-title">Find past papers. Survive the semester. 🎓🔥</h1>
        <p className="page-subtitle">
          1-night fight engineers ke liye official survival kit — PYQs aur repeated topics, bina 10
          WhatsApp groups chhane 😴📚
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
    </>
  );
}
