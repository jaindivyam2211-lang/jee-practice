import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { MIN_FULL_TEST_QUESTIONS } from '@/lib/scoring';
import { Clock, PlayCircle } from 'lucide-react';
import PreflightStart from './PreflightStart';
import { pageMetadata, faqSchema, quizSchema, SITE_URL, type FaqPair } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = pageMetadata({
  title: 'JEE Main 2027 Free Mock Test & Shift-Wise PYQs',
  description:
    'JEE Main 2027 previous year papers 2019–2026 — free mock tests with 75 or 90 questions per paper, answer keys, and mistake notebook.',
  path: '/tests',
});

const TESTS_FAQS: FaqPair[] = [
  {
    question: 'How many questions are in each JEE Main paper?',
    answer: 'JEE Main papers have 75 questions for 2020/2025/2026 and 90 questions for 2019/2021–2024, served exactly as printed.',
  },
  {
    question: 'Are these official PYQ papers?',
    answer: 'Yes. All papers are previous year JEE Main papers from 2019 to 2026, chapter-wise tagged to the JEE 2027 syllabus.',
  },
];

const SET_RULE = /^(mock|pyq):/i;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** Chronological sort for labels like "PYQ: Jee Main 2019 Online 10Th April Evening Slot". */
function sortKey(label: string): [number, number, number, number] {
  const year = Number(label.match(/(20\d\d)/)?.[1] ?? 0);
  const monthIdx = MONTHS.findIndex((m) => label.toLowerCase().includes(m));
  const day = Number(label.match(/(\d+)(?:th|st|nd|rd)/i)?.[1] ?? 0);
  const shift = /evening/i.test(label) ? 1 : 0;
  return [year, monthIdx < 0 ? 99 : monthIdx, day, shift];
}

function timeLeft(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return '';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

export default async function TestsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const admin = createAdminClient();
  const counts = new Map<string, number>();
  // Fast path: single grouped RPC (supabase/perf_counts.sql). Fallback: paginate (1000-row cap per response).
  const rpc = await admin.rpc('get_test_set_counts');
  if (!rpc.error && rpc.data) {
    for (const r of rpc.data as unknown as { year_shift: string; n: number }[]) {
      if (SET_RULE.test(r.year_shift)) counts.set(r.year_shift, Number(r.n));
    }
  } else {
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin.from('questions').select('year_shift')
        .eq('checked', true).order('year_shift').range(from, from + PAGE - 1);
      if (error) throw new Error(`Could not load test sets: ${error.message}`);
      for (const r of data ?? []) {
        const l = (r.year_shift ?? '') as string;
        if (SET_RULE.test(l)) counts.set(l, (counts.get(l) ?? 0) + 1);
      }
      if (!data || data.length < PAGE) break;
    }
  }

  const sets = [...counts]
    .filter(([, n]) => n >= MIN_FULL_TEST_QUESTIONS)
    .sort((a, b) => {
      const ka = sortKey(a[0]), kb = sortKey(b[0]);
      for (let i = 0; i < 4; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
      return a[0].localeCompare(b[0]);
    });

  // Group by year (descending) for separated year/shift blocks.
  const byYear = new Map<string, [string, number][]>();
  for (const entry of sets) {
    const year = entry[0].match(/(20\d\d)/)?.[1] ?? 'Other';
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year)!.push(entry);
  }
  const years = [...byYear.keys()].sort((a, b) => Number(b) - Number(a) || a.localeCompare(b));

  const { data: openAttempts } = user
    ? await supabase.from('test_attempts')
        .select('id, test_title, test_kind, expires_at')
        .eq('status', 'in_progress')
        .gt('expires_at', new Date().toISOString())
        .order('started_at', { ascending: false })
    : { data: null };

  const openByKey = new Map<string, { id: string; expires_at: string }>();
  for (const a of openAttempts ?? []) {
    openByKey.set(`${a.test_kind}|${a.test_title}`, { id: a.id, expires_at: a.expires_at });
  }

  return (
    <div className="space-y-9">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Practice</p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight">Full papers</h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
            Every JEE Main paper from 2019–2026, exactly as printed: 75 or 90 questions in 3 hours.
            Questions outside the JEE 2027 syllabus are flagged during the test.
          </p>
        </div>
        <Link href="/subjects/physics" className="text-sm font-medium text-sky-700 hover:underline dark:text-sky-300">
          Chapter tests →
        </Link>
      </header>

      {openAttempts && openAttempts.length > 0 && (
        <section className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            <Clock className="h-4 w-4" /> Tests in progress
          </h2>
          <ul className="mt-2 divide-y divide-emerald-200/70 dark:divide-emerald-900/60">
            {openAttempts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{a.test_title}</span>
                  <span className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                    {a.test_kind === 'chapter' ? 'Chapter test' : 'Full paper'} · {timeLeft(a.expires_at)}
                  </span>
                </span>
                <Link href={`/test/attempt/${a.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white transition-transform hover:-translate-y-0.5 hover:bg-emerald-600">
                  <PlayCircle className="h-4 w-4" /> Resume
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!sets.length && <p className="text-slate-500">Full mock and PYQ papers are coming soon.</p>}

      <section aria-labelledby="tests-faq-heading" className="space-y-3">
        <h2 id="tests-faq-heading" className="text-xl font-semibold">Frequently asked questions</h2>
        {TESTS_FAQS.map((f) => (
          <details key={f.question} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <summary className="cursor-pointer font-medium">{f.question}</summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.answer}</p>
          </details>
        ))}
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            faqSchema(TESTS_FAQS),
            quizSchema({
              name: 'JEE Main 2027 Full Paper Mock Test',
              url: `${SITE_URL}/tests`,
              subject: 'Physics, Chemistry and Mathematics',
              numberOfQuestions: 90,
              minutes: 180,
            }),
          ]),
        }}
      />

      {years.length > 1 && (
        <nav aria-label="Jump to year" className="flex flex-wrap gap-2">
          {years.map((y) => (
            <a key={y} href={`#year-${y}`}
              className="rounded-full border border-slate-300 px-3 py-1 text-sm font-medium transition-colors hover:border-sky-600 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:hover:border-sky-500 dark:hover:bg-sky-950/50 dark:hover:text-sky-300">
              {y} <span className="text-slate-400">{byYear.get(y)!.length}</span>
            </a>
          ))}
        </nav>
      )}

      <div className="space-y-10">
        {years.map((year) => (
          <section key={year} id={`year-${year}`} aria-labelledby={`year-${year}-heading`} className="scroll-mt-24">
            <h2 id={`year-${year}-heading`} className="mb-3 flex items-baseline gap-3 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">
              {year}
              <span className="font-mono-nums text-sm font-normal text-slate-500">{byYear.get(year)!.length} papers</span>
            </h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {byYear.get(year)!.map(([label]) => {
                const kind = /^mock:/i.test(label) ? 'mock' : 'pyq';
                const clean = label.replace(SET_RULE, '').trim();
                const open = openByKey.get(`${kind}|${clean}`);
                return (
                  <li key={label}
                    className="spot flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium leading-snug break-words">{clean}</span>
                      <span className="text-[11px] uppercase tracking-wide text-slate-500">
                        {kind === 'mock' ? 'Mock' : 'PYQ'} · {counts.get(label)} Q
                      </span>
                    </span>
                    {user ? (
                      <PreflightStart kind={kind} label={label} resumeId={open?.id} />
                    ) : (
                      <Link href="/login" className="shrink-0 text-sm text-sky-700 hover:underline dark:text-sky-300">
                        Log in
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
