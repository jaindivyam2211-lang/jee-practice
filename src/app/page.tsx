import Link from 'next/link';
import StudyDesk from '@/components/StudyDesk';
import { ArrowRight, Atom, Calculator, FlaskConical } from 'lucide-react';

const SUBJECT_PREVIEW = [
  {
    slug: 'physics',
    name: 'Physics',
    unitsCount: '20 units',
    summary: 'Mechanics, Electromagnetism, Optics, Modern Physics, and Experimental Skills.',
    Icon: Atom,
    tint: 'bg-rose-100 dark:bg-rose-950/40',
  },
  {
    slug: 'chemistry',
    name: 'Chemistry',
    unitsCount: '20 units',
    summary: 'Physical, Inorganic, and Organic Chemistry with equation and structure support.',
    Icon: FlaskConical,
    tint: 'bg-amber-100 dark:bg-amber-950/40',
  },
  {
    slug: 'mathematics',
    name: 'Mathematics',
    unitsCount: '14 units',
    summary: 'Algebra, Calculus, Coordinate Geometry, Vectors & 3D, and Probability.',
    Icon: Calculator,
    tint: 'bg-indigo-100 dark:bg-indigo-950/40',
  },
];

const TOPICS = ['Kinematics', 'Thermodynamics', 'Organic reactions', 'Calculus', 'Optics', 'Chemical bonding', 'Vectors', 'Current electricity', 'Equilibrium', 'Probability'];
const STEPS = [['Read', 'Short notes with clean equations.'], ['Revise', 'Flashcards for quick recall.'], ['Test', 'Timed +4 / -1 practice.'], ['Fix', 'Your mistake notebook, solved.']];
const CHIPS = [['F = ma', 'left-0 top-2', '-4deg', '0s'], ['pH', 'right-4 top-0', '5deg', '1.2s'], ['∫ f dx', 'right-0 bottom-6', '-3deg', '2.4s']];

export default function HomePage() {
  const d = (n: number) => ({ animationDelay: `${n}ms` });
  return (
    <div className="space-y-20">
      <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
        <div className="relative space-y-5">
          <p className="animate-fade-up inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-medium tracking-wide text-sky-700 dark:bg-sky-950 dark:text-sky-300">
            JEE Main 2027 syllabus
          </p>
          <h1 className="animate-fade-up text-4xl font-semibold leading-tight text-slate-900 sm:text-5xl dark:text-slate-50" style={d(80)}>
            A calm desk for Physics, Chemistry and Maths.
          </h1>
          <p className="animate-fade-up max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-400" style={d(160)}>
            Notes, flashcards, timed tests and a mistake notebook, all in one quiet place.
          </p>
          <div className="animate-fade-up flex flex-wrap gap-3" style={d(240)}>
            <Link href="/subjects/physics" className="inline-flex items-center gap-2 rounded-full bg-sky-600 px-6 py-3 text-white transition-transform hover:-translate-y-0.5 hover:shadow-lg">
              Start studying <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/pricing" className="rounded-full border border-slate-300 px-6 py-3 transition-colors hover:border-sky-600 hover:text-sky-600 dark:border-slate-700">See pricing</Link>
          </div>
          <div className="relative hidden h-24 sm:block" aria-hidden="true">
            {CHIPS.map(([t, pos, r, delay]) => (
              <span key={t} className={`animate-float absolute ${pos} rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-serif text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900`}
                style={{ '--r': r, animationDelay: delay } as React.CSSProperties}>{t}</span>
            ))}
          </div>
        </div>
        <div className="animate-fade-up" style={d(200)}><StudyDesk /></div>
      </section>

      <div className="overflow-hidden border-y border-slate-200 py-3 dark:border-slate-800" aria-hidden="true">
        <div className="animate-marquee flex w-max gap-10 whitespace-nowrap font-serif text-slate-500 hover:[animation-play-state:paused]">
          {[...TOPICS, ...TOPICS].map((t, i) => <span key={i}>{t} <span className="ml-10 text-sky-500">✦</span></span>)}
        </div>
      </div>

      <section aria-labelledby="subjects-heading" className="space-y-5">
        <div className="flex items-baseline justify-between">
          <h2 id="subjects-heading" className="text-2xl font-semibold">Pick a subject</h2>
          <span className="text-sm text-slate-500">54 units, full syllabus</span>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          {SUBJECT_PREVIEW.map(({ slug, name, unitsCount, summary, Icon, tint }, i) => (
            <Link key={slug} href={`/subjects/${slug}`} style={d(i * 90)}
              className={`animate-fade-up group flex flex-col justify-between gap-6 rounded-3xl p-6 transition-all duration-300 hover:-translate-y-1.5 hover:rotate-[-0.6deg] hover:shadow-xl ${tint}`}>
              <div className="space-y-3">
                <Icon className="h-7 w-7 text-slate-700 transition-transform duration-500 group-hover:rotate-12 dark:text-slate-200" />
                <h3 className="text-xl font-semibold">{name}</h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">{summary}</p>
              </div>
              <span className="flex items-center justify-between text-sm font-medium">{unitsCount}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-4">
        {STEPS.map(([t, b], i) => (
          <div key={t} className="rounded-2xl border border-dashed border-slate-300 p-5 transition-colors hover:border-sky-600 dark:border-slate-700">
            <span className="font-serif text-3xl text-sky-500">{i + 1}</span>
            <h3 className="mt-1 font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{b}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
