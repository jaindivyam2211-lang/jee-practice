import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = pageMetadata({
  title: 'Analysis | JEE Main 2027 Practice',
  description: 'Your JEE Main practice test analysis and progress tracking across recent attempts.',
  path: '/analysis',
  noindex: true,
});

type TopicInfo = {
  id: number; name: string;
  units: { name: string; slug: string; subjects: { name: string; slug: string } | null } | null;
};
type Tally = { seen: number; right: number };

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="h-2 w-full rounded bg-slate-200 dark:bg-slate-800">
      <div className="h-2 rounded bg-sky-600" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

function add(map: Map<string, Tally>, key: string, right: boolean) {
  const t = map.get(key) ?? { seen: 0, right: 0 };
  t.seen++; if (right) t.right++;
  map.set(key, t);
}

export default async function AnalysisPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Last 30 tests keeps the data small and within the database's row limit.
  const { data: attempts, error } = await supabase.from('test_attempts')
    .select('id, unit_id, submitted_at, score, max_score, correct_count, wrong_count, unattempted_count')
    .eq('status', 'submitted').order('submitted_at', { ascending: false }).limit(30);
  if (error) throw new Error(error.message);

  if (!attempts?.length) {
    return (
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">Analysis</h1>
        <p className="text-slate-500">Take a test and your progress will show up here.</p>
        <Link href="/subjects/physics" className="text-sky-600 dark:text-sky-400">Browse Physics</Link>
      </div>
    );
  }

  const attemptIds = attempts.map((a) => a.id);
  const { data: answers, error: aErr } = await supabase.from('attempt_answers')
    .select('question_id, is_correct, time_spent_sec').in('attempt_id', attemptIds).limit(5000);
  if (aErr) throw new Error(aErr.message);

  // Questions are locked from students, so topic ids come from the server.
  const qIds = [...new Set((answers ?? []).map((a) => a.question_id))];
  const admin = createAdminClient();
  const topicOf = new Map<number, number>();
  for (let i = 0; i < qIds.length; i += 200) {
    const { data, error: qErr } = await admin.from('questions').select('id, topic_id').in('id', qIds.slice(i, i + 200));
    if (qErr) throw new Error(qErr.message);
    for (const q of data ?? []) topicOf.set(q.id, q.topic_id);
  }
  const [{ data: topicRows }, { data: unitRows }] = await Promise.all([
    supabase.from('topics').select('id, name, units(name, slug, subjects(name, slug))'),
    supabase.from('units').select('id, name').in('id', [...new Set(attempts.map((a) => a.unit_id))]),
  ]);
  const topics = new Map((topicRows ?? []).map((t) => [t.id, t as unknown as TopicInfo]));
  const unitName = new Map((unitRows ?? []).map((u) => [u.id, u.name]));

  const bySubject = new Map<string, Tally>();
  const byTopic = new Map<number, Tally>();
  let totalSeconds = 0;
  for (const a of answers ?? []) {
    const t = topics.get(topicOf.get(a.question_id) ?? -1);
    const right = a.is_correct === true;
    if (t) {
      add(bySubject, t.units?.subjects?.name ?? 'Other', right);
      const k = byTopic.get(t.id) ?? { seen: 0, right: 0 };
      k.seen++; if (right) k.right++;
      byTopic.set(t.id, k);
    }
    totalSeconds += a.time_spent_sec ?? 0;
  }

  const sum = (f: (a: NonNullable<typeof attempts>[number]) => number) => attempts.reduce((n, a) => n + f(a), 0);
  const attempted = sum((a) => a.correct_count + a.wrong_count);
  const avgScore = pct(sum((a) => a.score ?? 0), sum((a) => a.max_score ?? 0));
  const accuracy = pct(sum((a) => a.correct_count), attempted);
  const avgTime = answers?.length ? Math.round(totalSeconds / answers.length) : 0;

  const weakest = [...byTopic].filter(([, t]) => t.seen >= 2)
    .sort((x, y) => x[1].right / x[1].seen - y[1].right / y[1].seen).slice(0, 8);

  return (
    <div className="space-y-10">
      <h1 className="text-3xl font-semibold tracking-tight">Analysis</h1>

      <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        {[
          ['Tests taken', String(attempts.length)],
          ['Average score', `${avgScore}%`],
          ['Accuracy on attempted', `${accuracy}%`],
          ['Time per question', `${avgTime}s`],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-slate-500">{k}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="-mt-8 text-sm text-slate-500">Based on your last {attempts.length} tests.</p>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Subjects</h2>
        {[...bySubject].map(([name, t]) => (
          <div key={name} className="space-y-1">
            <div className="flex justify-between text-sm">
              <span>{name}</span>
              <span className="tabular-nums text-slate-500">{t.right} of {t.seen} correct ({pct(t.right, t.seen)}%)</span>
            </div>
            <Bar value={pct(t.right, t.seen)} label={`${name} accuracy ${pct(t.right, t.seen)} percent`} />
          </div>
        ))}
      </section>

      {weakest.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Topics to revise</h2>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {weakest.map(([id, t]) => {
              const info = topics.get(id);
              const href = info?.units?.subjects ? `/subjects/${info.units.subjects.slug}/${info.units.slug}/notes` : '/';
              return (
                <li key={id} className="flex items-baseline justify-between gap-4 py-2">
                  <Link href={href} className="hover:text-sky-600 dark:hover:text-sky-400">
                    {info?.name} <span className="text-sm text-slate-500">({info?.units?.name})</span>
                  </Link>
                  <span className="shrink-0 text-sm tabular-nums text-slate-500">{t.right} of {t.seen} correct</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Recent tests</h2>
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {attempts.slice(0, 10).map((a) => (
            <li key={a.id} className="space-y-1 py-3">
              <div className="flex items-baseline justify-between gap-4">
                <Link href={`/results/${a.id}`} className="hover:text-sky-600 dark:hover:text-sky-400">
                  {unitName.get(a.unit_id) ?? 'Test'}
                </Link>
                <span className="text-sm tabular-nums text-slate-500">
                  {a.score} / {a.max_score}, {a.submitted_at ? new Date(a.submitted_at).toLocaleDateString('en-IN') : ''}
                </span>
              </div>
              <Bar value={pct(a.score ?? 0, a.max_score ?? 0)} label={`Score ${pct(a.score ?? 0, a.max_score ?? 0)} percent`} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
