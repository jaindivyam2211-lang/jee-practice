import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import MistakeCard from './MistakeCard';

type TopicInfo = {
  name: string;
  units: { name: string; subject_id: number; subjects: { name: string } | null } | null;
};

const SUBJECT_ORDER = ['Physics', 'Chemistry', 'Mathematics'];

export default async function MistakesPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const { show } = await searchParams;
  const solved = show === 'solved';
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: rows, error } = await supabase.from('mistake_notebook')
    .select('question_id, last_wrong_answer, retry_count, resolved, updated_at')
    .eq('resolved', solved).order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);

  const ids = (rows ?? []).map((r) => r.question_id);
  const admin = createAdminClient();
  // Never select answer or solution here: this data goes to the browser.
  type QRow = {
    id: number; q_type: string; question_text: string; option_a: string; option_b: string;
    option_c: string; option_d: string; diagram_url: string; topic_id: number; card_image_url?: string;
    is_out_of_syllabus?: boolean;
  };
  let qs: QRow[] = [];
  let qErr: { message: string } | null = null;
  if (ids.length) {
    const base = 'id, q_type, question_text, option_a, option_b, option_c, option_d, diagram_url, topic_id';
    for (const cols of [`${base}, card_image_url, is_out_of_syllabus`, `${base}, card_image_url`, `${base}, is_out_of_syllabus`, base]) {
      const res = await admin.from('questions').select(cols).in('id', ids);
      if (!res.error) { qs = res.data as unknown as QRow[]; qErr = null; break; }
      qErr = res.error;
    }
  }
  if (qErr) throw new Error(qErr.message);
  const { data: topics } = await supabase.from('topics').select('id, name, units(name, subject_id, subjects(name))');
  const topicById = new Map((topics ?? []).map((t) => [t.id, t as unknown as TopicInfo]));
  const qById = new Map((qs ?? []).map((q) => [q.id, q]));

  // Group mistakes by the question's real subject: Physics, Chemistry, Maths,
  // then anything else (out-of-syllabus / unclassified) at the end.
  type NotebookRow = { question_id: number; last_wrong_answer: string; retry_count: number; resolved: boolean; updated_at: string };
  const sections = new Map<string, NotebookRow[]>();
  for (const r of rows ?? []) {
    const q = qById.get(r.question_id);
    if (!q) continue;
    const subject = topicById.get(q.topic_id)?.units?.subjects?.name
      ?? (q.is_out_of_syllabus ? 'Out of syllabus' : 'Other');
    sections.set(subject, [...(sections.get(subject) ?? []), r]);
  }
  const orderedSections = [...sections.entries()].sort(([a], [b]) => {
    const ia = SUBJECT_ORDER.indexOf(a), ib = SUBJECT_ORDER.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b);
  });

  const tab = (active: boolean) =>
    `rounded px-3 py-1.5 text-sm ${active ? 'bg-sky-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`;

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">Mistake notebook</h1>
      <div className="flex gap-2">
        <Link href="/mistakes" className={tab(!solved)}>To fix</Link>
        <Link href="/mistakes?show=solved" className={tab(solved)}>Solved</Link>
      </div>
      {!rows?.length && (
        <p className="text-slate-500">
          {solved ? 'Nothing solved yet.' : 'No mistakes yet. Wrong answers from your tests appear here.'}
        </p>
      )}
      {orderedSections.map(([subject, items]) => (
        <section key={subject} className="space-y-4">
          <h2 className="flex items-baseline gap-2 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">
            {subject}
            <span className="text-sm font-normal text-slate-500">{items.length} {solved ? 'solved' : 'to fix'}</span>
          </h2>
          {items.map((r) => {
            const q = qById.get(r.question_id);
            if (!q) return null;
            const t = topicById.get(q.topic_id);
            return (
              <MistakeCard key={`${q.id}-${r.retry_count}-${r.resolved}`} id={q.id} type={q.q_type}
                text={q.question_text} options={[q.option_a, q.option_b, q.option_c, q.option_d]}
                cardImage={q.card_image_url
                  ? (q.card_image_url.startsWith('/') ? q.card_image_url : `/${q.card_image_url}`)
                  : (q.question_text === '' && q.diagram_url.includes('/question-cards/')
                    ? (q.diagram_url.startsWith('/') ? q.diagram_url : `/${q.diagram_url}`) : '')}
                diagram={q.diagram_url && !q.diagram_url.includes('/question-cards/')
                  ? (q.diagram_url.startsWith('/') ? q.diagram_url : `/${q.diagram_url}`) : ''}
                topic={`${t?.units?.name ?? ''}: ${t?.name ?? ''}`} lastWrong={r.last_wrong_answer}
                retries={r.retry_count} resolved={r.resolved} />
            );
          })}
        </section>
      ))}
    </div>
  );
}
