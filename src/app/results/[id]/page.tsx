import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { finalizeAttempt } from '@/lib/attempts';
import Markdown from '@/components/Markdown';
import ExplainWithAI from '@/components/ExplainWithAIClient';
import { aiAvailable } from '@/lib/ai';
import { ArrowLeft, BookMarked, Check, Minus, X } from 'lucide-react';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return pageMetadata({
    title: 'Test Results | JEE Main 2027 Practice',
    description: 'Your JEE Main practice test results with answer review, explanations and analysis.',
    path: `/results/${id}`,
    noindex: true,
  });
}

type QRow = {
  id: number; q_type: string; question_text: string; option_a: string; option_b: string;
  option_c: string; option_d: string; answer: string; solution?: string;
  diagram_url?: string; card_image_url?: string; topic_id: number; is_out_of_syllabus?: boolean;
};

const LETTERS = ['A', 'B', 'C', 'D'];

function optionFor(q: QRow, value: string) {
  const letter = String(value ?? '').trim().toUpperCase();
  const idx = LETTERS.indexOf(letter);
  if (idx < 0) return '';
  return [q.option_a, q.option_b, q.option_c, q.option_d][idx] ?? '';
}

export default async function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  let { data: attempt } = await supabase.from('test_attempts')
    .select('id, status, expires_at, question_order, test_title, test_kind, score, max_score, correct_count, wrong_count, unattempted_count, unit_id')
    .eq('id', id).maybeSingle();
  if (!attempt) notFound();
  if (attempt.status === 'in_progress') {
    if (Date.now() <= new Date(attempt.expires_at).getTime()) redirect(`/test/attempt/${id}`);
    await finalizeAttempt(id, user.id);
    ({ data: attempt } = await supabase.from('test_attempts')
      .select('id, status, expires_at, question_order, test_title, test_kind, score, max_score, correct_count, wrong_count, unattempted_count, unit_id')
      .eq('id', id).maybeSingle());
    if (!attempt || attempt.status !== 'submitted') throw new Error('Could not score this test. Refresh the page.');
  }

  const admin = createAdminClient();
  const [{ data: answers }, { data: qs }, { data: unit }] = await Promise.all([
    supabase.from('attempt_answers').select('id, attempt_id, user_id, question_id, selected_answer, marked_for_review, time_spent_sec, is_correct, marks_awarded, updated_at').eq('attempt_id', id),
    admin.from('questions').select('id, q_type, question_text, option_a, option_b, option_c, option_d, answer, solution, diagram_url, card_image_url, topic_id, is_out_of_syllabus').in('id', attempt.question_order as number[]),
    supabase.from('units').select('name, slug, subjects(slug)').eq('id', attempt.unit_id).maybeSingle(),
  ]);
  const ans = new Map((answers ?? []).map((a) => [a.question_id, a]));
  const qById = new Map(((qs ?? []) as QRow[]).map((q) => [q.id, q]));
  const ordered = (attempt.question_order as number[]).map((qid) => qById.get(qid)).filter(Boolean) as QRow[];
  const isFullPaper = attempt.test_kind === 'pyq' || attempt.test_kind === 'mock';
  const topicIds = [...new Set(ordered.map((q) => q.topic_id))];
  const { data: topics } = await supabase.from('topics').select('id, name').in('id', topicIds);
  const topicName = new Map((topics ?? []).map((t) => [t.id, t.name]));

  // Explanations already generated once render instantly, without a click.
  const { data: aiRows } = await admin.from('ai_explanations')
    .select('question_id, explanation').in('question_id', ordered.map((q) => q.id));
  const aiExplanation = new Map((aiRows ?? []).map((r) => [r.question_id as number, r.explanation as string]));
  const explainEnabled = await aiAvailable();

  const stats = new Map<number, { total: number; right: number }>();
  for (const q of ordered) {
    const s = stats.get(q.topic_id) ?? { total: 0, right: 0 };
    s.total++; if (ans.get(q.id)?.is_correct) s.right++;
    stats.set(q.topic_id, s);
  }
  const weak = [...stats].filter(([, s]) => s.right < s.total)
    .sort((x, y) => x[1].right / x[1].total - y[1].right / y[1].total);
  const subjectSlug = (unit?.subjects as unknown as { slug: string } | null)?.slug;
  const base = isFullPaper || !subjectSlug ? '/tests' : `/subjects/${subjectSlug}/${unit!.slug}`;
  const attempted = attempt.correct_count + attempt.wrong_count;
  const accuracy = attempted ? Math.round((attempt.correct_count / attempted) * 100) : 0;
  const totalTime = (answers ?? []).reduce((sum, a) => sum + Number(a.time_spent_sec ?? 0), 0);
  const mm = Math.floor(totalTime / 60);
  const withSolution = ordered.filter((q) => String(q.solution ?? '').trim()).length;

  return (
    <div className="bleed space-y-8">
      <Link href={base} className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition-colors hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300">
        <ArrowLeft className="h-3.5 w-3.5" /> {isFullPaper ? 'All tests' : unit?.name ?? 'Back'}
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Result</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
            {attempt.test_title || unit?.name || 'Test'}
          </h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400">
            {attempt.correct_count} correct · {attempt.wrong_count} wrong · {attempt.unattempted_count} unattempted
            {attempted > 0 && <> · {accuracy}% accuracy</>}
            {totalTime > 0 && <> · {mm} min on questions</>}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Score</p>
          <p className="font-mono-nums text-4xl font-semibold tabular-nums">
            {attempt.score}<span className="text-xl text-slate-400"> / {attempt.max_score}</span>
          </p>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-semibold">Answer review</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {withSolution > 0 ? `${withSolution} with worked explanation` : 'answer key for every question'}
            </span>
          </div>

          {ordered.map((q, k) => {
            const a = ans.get(q.id);
            const status = !a?.selected_answer ? 'unattempted' : a.is_correct ? 'correct' : 'wrong';
            const cardUrl = String(q.card_image_url ?? '')
              || (String(q.question_text ?? '') === '' && String(q.diagram_url ?? '').includes('/question-cards/') ? String(q.diagram_url) : '');
            const correctText = q.q_type === 'mcq' ? optionFor(q, q.answer) : '';
            const yourText = q.q_type === 'mcq' ? optionFor(q, a?.selected_answer ?? '') : '';
            const tone = status === 'correct'
              ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/70 dark:bg-emerald-950/20'
              : status === 'wrong'
                ? 'border-rose-200 bg-rose-50/40 dark:border-rose-900/70 dark:bg-rose-950/20'
                : 'border-slate-200 dark:border-slate-800';
            const Icon = status === 'correct' ? Check : status === 'wrong' ? X : Minus;
            const badge = status === 'correct'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
              : status === 'wrong'
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

            return (
              <details key={q.id} className={`group rounded-xl border ${tone} p-4 transition-shadow open:shadow-sm`}>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${badge}`}>
                    <Icon className="h-3.5 w-3.5" />
                    {status === 'correct' ? 'Correct' : status === 'wrong' ? 'Wrong' : 'Unattempted'}
                  </span>
                  <span className="font-medium">Question {k + 1}</span>
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    {a?.marks_awarded ?? 0} marks · {a?.time_spent_sec ?? 0}s
                  </span>
                  {q.is_out_of_syllabus && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-400 dark:bg-amber-950/60 dark:text-amber-300">
                      Out of syllabus · JEE 2027
                    </span>
                  )}
                  <span className="ml-auto text-xs text-slate-400 group-open:hidden">Open answer</span>
                </summary>

                <div className="mt-4 space-y-4">
                  {cardUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cardUrl.startsWith('/') ? cardUrl : `/${cardUrl}`} alt={`Question ${k + 1}`} loading="lazy" decoding="async" className="w-full max-w-3xl rounded-lg border border-slate-200 bg-white dark:border-slate-700" />
                  ) : (
                    <div className="max-w-3xl">
                      <Markdown>{q.question_text}</Markdown>
                      {q.diagram_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={q.diagram_url} alt="Question diagram" loading="lazy" decoding="async" className="mt-2 max-w-full rounded bg-white p-2" />
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Your answer</p>
                      <p className="mt-0.5 font-medium">
                        {a?.selected_answer ? (
                          <>
                            {a.selected_answer}
                            {yourText && <span className="font-normal text-slate-600 dark:text-slate-400"> · {yourText}</span>}
                          </>
                        ) : <span className="text-slate-400">Not answered</span>}
                      </p>
                    </div>
                    <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
                      <p className="text-xs text-emerald-800 dark:text-emerald-300">Correct answer</p>
                      <p className="mt-0.5 font-medium">
                        {q.answer}
                        {correctText && <span className="font-normal text-emerald-900/80 dark:text-emerald-200/80"> · {correctText}</span>}
                      </p>
                    </div>
                  </div>

                  {String(q.solution ?? '').trim() ? (
                    <div className="max-w-3xl rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                      <p className="mb-1 text-xs font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Explanation</p>
                      <Markdown>{String(q.solution)}</Markdown>
                    </div>
                  ) : (
                    <div className="max-w-3xl space-y-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        This paper ships with an answer key only — no official worked solution was published with it, so none is invented here.
                      </p>
                      <ExplainWithAI questionId={q.id} cached={aiExplanation.get(q.id)} enabled={explainEnabled} />
                    </div>
                  )}
                  <p className="text-xs text-slate-500 dark:text-slate-400">Topic: {topicName.get(q.topic_id) ?? '—'}</p>
                </div>
              </details>
            );
          })}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold">Topics to revise</h2>
            {weak.length ? (
              <ul className="mt-2 space-y-2 text-sm">
                {weak.slice(0, 6).map(([tid, s]) => (
                  <li key={tid}>
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate">{topicName.get(tid) ?? 'Topic'}</span>
                      <span className="font-mono-nums shrink-0 text-xs text-slate-500">{s.right}/{s.total}</span>
                    </span>
                    <span className="mt-1 block h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <span className="block h-full rounded-full bg-sky-600" style={{ width: `${(s.right / s.total) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-slate-500">Nothing to flag — every attempted topic was correct.</p>}
          </div>

          <div className="space-y-2">
            <Link href="/mistakes" className="flex items-center justify-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 dark:bg-white dark:text-slate-900">
              <BookMarked className="h-4 w-4" /> Retry your mistakes
            </Link>
            {!isFullPaper && (
              <Link href={`${base}/notes`} className="flex items-center justify-center rounded-full border border-slate-300 px-4 py-2.5 text-sm font-medium transition-colors hover:border-sky-500 hover:text-sky-800 dark:border-slate-700 dark:hover:text-sky-300">
                Read chapter notes
              </Link>
            )}
            <Link href="/tests" className="flex items-center justify-center rounded-full px-4 py-2 text-sm text-slate-500 hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300">
              Back to all tests
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
