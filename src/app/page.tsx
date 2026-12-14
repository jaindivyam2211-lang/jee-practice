import Link from 'next/link';
import StudyDesk from '@/components/StudyDesk';
import { ArrowRight, Atom, Calculator, FlaskConical, FileText } from 'lucide-react';
import { pageMetadata, websiteSchema, organizationSchema, faqSchema, type FaqPair } from '@/lib/seo';

const SUBJECT_PREVIEW = [
  {
    slug: 'physics',
    name: 'Physics',
    summary: 'Mechanics, Electromagnetism, Optics, Modern Physics, and Experimental Skills.',
    Icon: Atom,
    tint: 'bg-rose-100/80 dark:bg-rose-950/40',
  },
  {
    slug: 'chemistry',
    name: 'Chemistry',
    summary: 'Physical, Inorganic, and Organic Chemistry with equation and structure support.',
    Icon: FlaskConical,
    tint: 'bg-amber-100/80 dark:bg-amber-950/40',
  },
  {
    slug: 'mathematics',
    name: 'Mathematics',
    summary: 'Algebra, Calculus, Coordinate Geometry, Vectors & 3D, and Probability.',
    Icon: Calculator,
    tint: 'bg-indigo-100/80 dark:bg-indigo-950/40',
  },
];

const TOPICS = ['Kinematics', 'Thermodynamics', 'Organic reactions', 'Calculus', 'Optics', 'Chemical bonding', 'Vectors', 'Current electricity', 'Equilibrium', 'Probability'];
const STEPS = [
  ['Read', 'Long and short notes for every chapter.'],
  ['Practise', 'Every PYQ paper, 2019 to 2026.'],
  ['Review', 'Answer key and marking for each question.'],
  ['Fix', 'Mistakes collected in one notebook.'],
];
const CHIPS = [['F = ma', 'left-0 top-2', '-4deg', '0s'], ['pH', 'right-4 top-0', '5deg', '1.2s'], ['∫ f dx', 'right-0 bottom-6', '-3deg', '2.4s']];

export const metadata = pageMetadata({
  title: 'JEE Main 2027 Practice Tests & PYQ Papers',
  description:
    'Prepare for JEE Main 2027 with chapter-wise tests, previous year papers (2019–2026), mistake notebook, and AI explanations. Physics, Chemistry, Mathematics.',
  path: '/',
});

const FAQS: FaqPair[] = [
  {
    question: 'Which JEE Main papers are included?',
    answer: '164 full papers from 2019 to 2026 — 75 questions for 2020/2025/2026 and 90 questions for 2019/2021–2024, served exactly as printed.',
  },
  {
    question: 'Are questions tagged by chapter?',
    answer: 'Yes. Card-backed PYQ questions are mapped to the canonical JEE 2027 chapters, and out-of-syllabus questions are flagged.',
  },
  {
    question: 'Do I need an account to practise?',
    answer: 'Sign in to save attempts, review answers, and use the mistake notebook. Free units can be previewed without paying.',
  },
];

export default function HomePage() {
  const d = (n: number) => ({ animationDelay: `${n}ms` });
  return (
    <div className="space-y-16 pb-6">
      <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
        <div className="relative space-y-5">
          <p className="animate-fade-up inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-medium tracking-wide text-sky-800 dark:bg-sky-950 dark:text-sky-300">
            JEE Main 2027 syllabus · papers from 2019
          </p>
          <h1 className="animate-fade-up text-4xl leading-[1.1] text-slate-900 sm:text-5xl dark:text-slate-50" style={d(80)}>
            All the past papers.
            <br />
            <span className="text-sky-700 dark:text-sky-400">One place to fix your mistakes.</span>
          </h1>
          <p className="animate-fade-up max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-400" style={d(160)}>
            Notes for every chapter, every JEE Main paper since 2019, and a mistake notebook that remembers what you got wrong.
          </p>
          <div className="animate-fade-up flex flex-wrap gap-3" style={d(240)}>
            <Link href="/tests" className="btn-primary px-6 py-3 text-sm">
              Start a paper <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/subjects/physics" className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-6 py-3 text-sm font-medium transition-colors hover:border-sky-600 hover:text-sky-700 dark:border-slate-700 dark:hover:border-sky-500 dark:hover:text-sky-300">
              Read notes
            </Link>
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

      <dl className="grid grid-cols-2 gap-4 border-y border-slate-200 py-6 sm:grid-cols-4 dark:border-slate-800">
        {[['164', 'full papers'], ['8', 'years, 2019–2026'], ['13,575', 'questions'], ['75–90', 'questions per paper']].map(([n, label]) => (
          <div key={label}>
            <dt className="font-mono-nums text-2xl font-semibold sm:text-3xl">{n}</dt>
            <dd className="mt-0.5 text-xs uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">{label}</dd>
          </div>
        ))}
      </dl>

      <div className="overflow-hidden border-y border-slate-200 py-3 dark:border-slate-800" aria-hidden="true">
        <div className="animate-marquee flex w-max gap-10 whitespace-nowrap font-serif text-slate-500 hover:[animation-play-state:paused]">
          {[...TOPICS, ...TOPICS].map((t, i) => <span key={i}>{t} <span className="ml-10 text-sky-500">✦</span></span>)}
        </div>
      </div>

      <section aria-labelledby="subjects-heading" className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="subjects-heading" className="text-2xl font-semibold">Pick a subject</h2>
          <Link href="/books" className="inline-flex items-center gap-1.5 text-sm text-slate-600 transition-colors hover:text-sky-700 dark:text-slate-300 dark:hover:text-sky-300">
            <FileText className="h-4 w-4" /> Famous books library
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          {SUBJECT_PREVIEW.map(({ slug, name, summary, Icon, tint }, i) => (
            <Link key={slug} href={`/subjects/${slug}`} style={d(i * 90)}
              className={`spot animate-fade-up group flex flex-col justify-between gap-6 rounded-2xl border border-transparent p-6 transition-all duration-300 hover:-translate-y-1 hover:border-slate-200 hover:shadow-lg ${tint}`}>
              <div className="space-y-3">
                <Icon className="h-7 w-7 text-slate-700 transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110 dark:text-slate-200" />
                <h3 className="text-xl font-semibold">{name}</h3>
                <p className="text-sm leading-snug text-slate-600 dark:text-slate-400">{summary}</p>
              </div>
              <span className="flex items-center justify-between text-sm font-medium">View chapters
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        {STEPS.map(([t, b], i) => (
          <div key={t} className="rounded-xl border border-dashed border-slate-300 p-5 transition-colors hover:border-sky-500 dark:border-slate-700 dark:hover:border-sky-600">
            <span className="font-mono-nums font-serif text-3xl text-sky-600 dark:text-sky-400">0{i + 1}</span>
            <h3 className="mt-1 font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{b}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="home-faq-heading" className="space-y-3">
        <h2 id="home-faq-heading" className="text-2xl font-semibold">Frequently asked questions</h2>
        {FAQS.map((f) => (
          <details key={f.question} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <summary className="cursor-pointer font-medium">{f.question}</summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.answer}</p>
          </details>
        ))}
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([websiteSchema(), organizationSchema(), faqSchema(FAQS)]) }}
      />
    </div>
  );
}
