import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import TestRunner from './TestRunner';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return pageMetadata({
    title: 'Test Attempt | JEE Main 2027 Practice',
    description: 'Your active JEE Main practice test attempt with saved answers and resume support.',
    path: `/test/attempt/${id}`,
    noindex: true,
  });
}

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: attempt } = await supabase.from('test_attempts')
    .select('id, status, expires_at, question_order, test_title, test_kind').eq('id', id).maybeSingle();
  if (!attempt) notFound();
  if (attempt.status === 'submitted' || Date.now() > new Date(attempt.expires_at).getTime()) {
    redirect(`/results/${id}`);
  }

  const order = attempt.question_order as number[];
  const admin = createAdminClient();
  // Never select answer or solution here: this data goes to the browser.
  // Optional columns arrive via SQL migrations (qa_oos.sql / card_images.sql);
  // try the richest projection first and fall back gracefully until they run.
  type QRow = {
    id: number; topic_id: number; q_type: string; question_text: string;
    option_a: string; option_b: string; option_c: string; option_d: string;
    diagram_url: string; card_image_url?: string; is_out_of_syllabus?: boolean;
  };
  const base = 'id, topic_id, q_type, question_text, option_a, option_b, option_c, option_d, diagram_url';
  const projections = [
    `${base}, card_image_url, is_out_of_syllabus`,
    `${base}, is_out_of_syllabus`,
    `${base}, card_image_url`,
    base,
  ];
  let qs: QRow[] = [];
  let saved: { question_id: number; selected_answer: string; marked_for_review: boolean; time_spent_sec: number }[] = [];
  // Questions and answers are independent once the attempt row is known: fetch in parallel.
  await Promise.all([
    (async () => {
      for (const cols of projections) {
        const res = await admin.from('questions').select(cols).in('id', order);
        if (!res.error) {
          qs = (res.data as unknown as QRow[]) ?? [];
          break;
        }
      }
    })(),
    (async () => {
      const { data } = await supabase.from('attempt_answers')
        .select('question_id, selected_answer, marked_for_review, time_spent_sec').eq('attempt_id', id);
      saved = data ?? [];
    })(),
  ]);

  // Subject per question (topics -> units -> subjects) for NTA-style section tabs/palette.
  const topicIds = [...new Set((qs ?? []).map((q) => q.topic_id as number))];
  const subjectByTopic = new Map<number, string>();
  if (topicIds.length) {
    const { data: joined, error: jErr } = await admin.from('topics')
      .select('id, units!inner(subjects!inner(name))').in('id', topicIds);
    if (!jErr && joined) {
      for (const t of joined as unknown as { id: number; units: { subjects: { name: string } } }[]) {
        const name = t.units?.subjects?.name;
        if (name) subjectByTopic.set(t.id, name);
      }
    }
    if (!subjectByTopic.size) {
    const { data: trows } = await admin.from('topics').select('id, unit_id').in('id', topicIds);
    const unitIds = [...new Set((trows ?? []).map((t) => t.unit_id as number))];
    const { data: urows } = unitIds.length
      ? await admin.from('units').select('id, subject_id').in('id', unitIds) : { data: [] };
    const subjectIds = [...new Set((urows ?? []).map((u) => u.subject_id as number))];
    const { data: srows } = subjectIds.length
      ? await admin.from('subjects').select('id, name').in('id', subjectIds) : { data: [] };
    const nameBySubject = new Map((srows ?? []).map((s) => [s.id as number, s.name as string]));
    const subjectByUnit = new Map((urows ?? []).map((u) => [u.id as number, nameBySubject.get(u.subject_id as number) ?? 'General']));
    for (const t of trows ?? []) subjectByTopic.set(t.id as number, subjectByUnit.get(t.unit_id as number) ?? 'General');
    }
  }

  const byId = new Map((qs ?? []).map((q) => [q.id, q]));
  const questions = order.map((qid) => byId.get(qid)).filter(Boolean).map((q) => ({
    id: q!.id, type: q!.q_type as string, text: q!.question_text as string,
    subject: subjectByTopic.get(q!.topic_id as number) ?? 'General',
    formula: [q!.question_text, q!.option_a, q!.option_b, q!.option_c, q!.option_d].some((t) => String(t ?? '').includes('[formula]')),
    oos: !!q!.is_out_of_syllabus,
    options: [q!.option_a, q!.option_b, q!.option_c, q!.option_d] as string[],
    cardImage: q!.card_image_url ? (q!.card_image_url.startsWith('/') ? q!.card_image_url : `/${q!.card_image_url}`) : '',
    diagram: q!.diagram_url ? (q!.diagram_url.startsWith('/') ? q!.diagram_url : `/${q!.diagram_url}`) : '',
  }));
  const initial = Object.fromEntries((saved ?? []).map((r) => [r.question_id,
    { selected: r.selected_answer as string, marked: r.marked_for_review as boolean, time: r.time_spent_sec as number }]));

  return <TestRunner attemptId={id} title={(attempt.test_title as string) || undefined} expiresAt={attempt.expires_at} serverNow={Date.now()}
    questions={questions} initial={initial} />;
}
