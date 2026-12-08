import Link from 'next/link';
import { ArrowRight, Atom, Calculator, FlaskConical } from 'lucide-react';

const SUBJECT_PREVIEW = [
  {
    slug: 'physics',
    name: 'Physics',
    unitsCount: '20 units',
    summary: 'Mechanics, Electromagnetism, Optics, Modern Physics, and Experimental Skills.',
    Icon: Atom,
  },
  {
    slug: 'chemistry',
    name: 'Chemistry',
    unitsCount: '20 units',
    summary: 'Physical, Inorganic, and Organic Chemistry with equation and structure support.',
    Icon: FlaskConical,
  },
  {
    slug: 'mathematics',
    name: 'Mathematics',
    unitsCount: '14 units',
    summary: 'Algebra, Calculus, Coordinate Geometry, Vectors & 3D, and Probability.',
    Icon: Calculator,
  },
];

export default function HomePage() {
  return (
    <div className="space-y-12">
      <section className="max-w-2xl space-y-4">
        <p className="text-xs font-medium uppercase tracking-widest text-sky-600 dark:text-sky-400">
          JEE Main 2027 Syllabus
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-50">
          Calm, structured practice for Physics, Chemistry, and Mathematics.
        </h1>
        <p className="text-base leading-relaxed text-slate-600 dark:text-slate-400">
          Study topic notes with clear equations and diagrams, revise key formulas with flashcards,
          take timed +4 / -1 practice tests, and review every mistake in one place.
        </p>
      </section>

      <section aria-labelledby="subjects-heading" className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 id="subjects-heading" className="text-lg font-medium text-slate-900 dark:text-slate-100">
            Subjects
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            54 units across the full syllabus
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {SUBJECT_PREVIEW.map(({ slug, name, unitsCount, summary, Icon }) => (
            <Link
              key={slug}
              href={`/subjects/${slug}`}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-sky-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-400"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Icon className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {unitsCount}
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {name}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {summary}
                </p>
              </div>

              <div className="mt-6 flex items-center gap-1.5 text-sm font-medium text-sky-600 dark:text-sky-400">
                <span>Open units</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-medium text-slate-900 dark:text-slate-100">How it works</h2>
        <div className="mt-4 grid gap-6 text-sm text-slate-600 sm:grid-cols-3 dark:text-slate-400">
          <div>
            <p className="font-medium text-slate-900 dark:text-slate-200">1. Notes &amp; Flashcards</p>
            <p className="mt-1">
              Open a subject, pick a unit, and read concise notes or flip through revision cards.
            </p>
          </div>
          <div>
            <p className="font-medium text-slate-900 dark:text-slate-200">2. Timed Tests</p>
            <p className="mt-1">
              Attempt MCQs and numerical questions (+4 / -1) with a live palette and saved timer.
            </p>
          </div>
          <div>
            <p className="font-medium text-slate-900 dark:text-slate-200">3. Mistake Notebook &amp; Analysis</p>
            <p className="mt-1">
              Retry wrong questions and track accuracy across subjects, units, and topics.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
