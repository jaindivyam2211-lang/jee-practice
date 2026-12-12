import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { finalizeAttempt } from '@/lib/attempts';
import Markdown from '@/components/Markdown';

export default async function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  let { data: attempt } = await supabase.from('test_attempts').select('*').eq('id', id).maybeSingle();
  if (!attempt) notFound();
  if (attempt.status === 'in_progress') {
    if (Date.now() <= new Date(attempt.expires_at).getTime()) redirect(`/test/attempt/${id}`);
    await finalizeAttempt(id, user.id);
    ({ data: attempt } = await supabase.from('test_attempts').select('*').eq('id', id).maybeSingle());
    if (!attempt || attempt.status !== 'submitted') throw new Error('Could not score this test. Refresh the page.');
  }

  const admin = createAdminClient();
  const [{ data: answers }, { data: qs }, { data: unit }] = await Promise.all([
    supabase.from('attempt_answers').select('*').eq('attempt_id', id),
    admin.from('questions').select('*').in('id', attempt.question_order as number[]),
    supabase.from('units').select('name, slug, subjects(slug)').eq('id', attempt.unit_id).maybeSingle(),
  ]);
  const { data: topics } = await supabase.from('topics').select('id, name').eq('unit_id', attempt.unit_id);
  const topicName = new Map((topics ?? []).map((t) => [t.id, t.name]));
  const ans = new Map((answers ?? []).map((a) => [a.question_id, a]));
  const qById = new Map((qs ?? []).map((q) => [q.id, q]));
  const ordered = (attempt.question_order as number[]).map((q) => qById.get(q)).filter(Boolean);

  const stats = new Map<number, { total: number; right: number }>();
  for (const q of ordered) {
    const s = stats.get(q.topic_id) ?? { total: 0, right: 0 };
    s.total++; if (ans.get(q.id)?.is_correct) s.right++;
    stats.set(q.topic_id, s);
  }
  const weak = [...stats].filter(([, s]) => s.right < s.total)
    .sort((x, y) => x[1].right / x[1].total - y[1].right / y[1].total);
  const subjectSlug = (unit?.subjects as unknown as { slug: string } | null)?.slug;
  const base = unit && subjectSlug ? `/subjects/${subjectSlug}/${unit.slug}` : '/';
  const attempted = attempt.correct_count + attempt.wrong_count;
  const accuracy = attempted ? Math.round((attempt.correct_count / attempted) * 100) : 0;

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{unit?.name ?? 'Test'}: results</h1>
        <p className="mt-2 text-4xl font-semibold tabular-nums">{attempt.score} / {attempt.max_score}</p>
        <p className="mt-1 text-slate-600 dark:text-slate-400">
          {attempt.correct_count} correct, {attempt.wrong_count} wrong, {attempt.unattempted_count} unattempted.
          Accuracy on attempted: {accuracy}%.
        </p>
      </div>

      {weak.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Topics to revise</h2>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {weak.map(([tid, s]) => (
              <li key={tid} className="flex items-baseline justify-between py-2">
                <span>{topicName.get(tid)}</span>
                <span className="text-sm text-slate-500">{s.right} of {s.total} correct</span>
              </li>
            ))}
          </ul>
          <Link href={`${base}/notes`} className="text-sky-600 dark:text-sky-400">Read the notes for this unit</Link>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Review</h2>
        {ordered.map((q, k) => {
          const a = ans.get(q.id);
          const status = !a?.selected_answer ? 'Unattempted' : a.is_correct ? 'Correct' : 'Wrong';
          const cardUrl = String((q as { card_image_url?: string }).card_image_url ?? '')
            || (String(q.question_text ?? '') === '' && String(q.diagram_url ?? '').includes('/question-cards/') ? String(q.diagram_url) : '');
          return (
            <details key={q.id} className="rounded border border-slate-200 p-4 dark:border-slate-800">
              <summary className="cursor-pointer">
                Question {k + 1}: {status}
                {!!(q as { is_out_of_syllabus?: boolean }).is_out_of_syllabus && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-400 dark:bg-amber-950/60 dark:text-amber-300">Out of syllabus · JEE 2027</span>
                )}
                <span className="ml-2 text-sm text-slate-500">
                  {a?.marks_awarded ?? 0} marks, {a?.time_spent_sec ?? 0}s
                </span>
              </summary>
              <div className="mt-3 space-y-3">
                {cardUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cardUrl.startsWith('/') ? cardUrl : `/${cardUrl}`} alt={`Question ${k + 1}`} loading="lazy" decoding="async" className="max-w-full rounded border border-slate-200 bg-white dark:border-slate-700" />
                ) : (
                  <Markdown>{q.question_text}</Markdown>
                )}
                <p className="text-sm">Your answer: {a?.selected_answer || 'none'}. Correct answer: {q.answer}.</p>
                {q.solution && <Markdown>{q.solution}</Markdown>}
                <p className="text-sm text-slate-500">Topic: {topicName.get(q.topic_id)}</p>
              </div>
            </details>
          );
        })}
      </section>
      <Link href={`${base}`} className="inline-block text-sky-600 dark:text-sky-400">Back to unit</Link>
    </div>
  );
}
