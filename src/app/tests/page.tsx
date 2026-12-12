import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { MIN_FULL_TEST_QUESTIONS } from '@/lib/scoring';
import PreflightStart from './PreflightStart';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tests' };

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

  return (
    <div className="max-w-2xl space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Tests</h1>
        <p className="text-slate-600 dark:text-slate-400">
          Full papers follow the JEE Main pattern: 75 or 90 questions in 3 hours, as the original paper was. Chapter tests are inside each unit.
          Questions no longer in the JEE 2027 syllabus are flagged during the test.
        </p>
      </div>

      {!sets.length && <p className="text-slate-500">Full mock and PYQ papers are coming soon.</p>}

      {years.length > 1 && (
        <nav aria-label="Jump to year" className="flex flex-wrap gap-2">
          {years.map((y) => (
            <a key={y} href={`#year-${y}`}
              className="rounded-full border border-slate-300 px-3 py-1 text-sm font-medium transition-colors hover:border-sky-600 hover:text-sky-600 dark:border-slate-700">
              {y} <span className="text-slate-400">({byYear.get(y)!.length})</span>
            </a>
          ))}
        </nav>
      )}

      {years.map((year) => (
        <section key={year} id={`year-${year}`} aria-labelledby={`year-${year}-heading`} className="space-y-3 scroll-mt-24">
          <h2 id={`year-${year}-heading`} className="flex items-baseline gap-3 text-2xl font-semibold">
            {year}
            <span className="text-sm font-normal text-slate-500">{byYear.get(year)!.length} papers</span>
          </h2>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {byYear.get(year)!.map(([label]) => {
              const kind = /^mock:/i.test(label) ? 'mock' : 'pyq';
              return (
                <li key={label} className="flex items-center justify-between gap-4 py-3">
                  <span>
                    {label.replace(SET_RULE, '').trim()}
                    <span className="ml-2 text-xs uppercase tracking-wide text-slate-500">{kind === 'mock' ? 'Mock' : 'PYQ'}</span>
                  </span>
                  {user ? (
                    <PreflightStart kind={kind} label={label} />
                  ) : (
                    <Link href="/login" className="text-sm text-sky-600 dark:text-sky-400">
                      Log in
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <Link href="/subjects/physics" className="inline-block text-sky-600 dark:text-sky-400">Chapter tests: pick a subject</Link>
    </div>
  );
}
