'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { finalizeAttempt } from '@/lib/attempts';
import { getOwnedPacks } from '@/lib/access';
import { MARKS_CORRECT, QUESTIONS_PER_TEST, SECONDS_PER_QUESTION, MIN_FULL_TEST_QUESTIONS, FULL_TEST_DURATION_SECONDS } from '@/lib/scoring';

async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  return { supabase, user };
}

function shuffle(ids: number[]) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

export async function startTest(formData: FormData) {
  const kindIn = String(formData.get('testKind') ?? 'chapter');
  const testKind = kindIn === 'mock' || kindIn === 'pyq' ? kindIn : 'chapter';
  const sourceLabel = String(formData.get('sourceLabel') ?? '').trim();
  const back = String(formData.get('back') ?? '/tests');
  const { supabase, user } = await requireUser();
  const admin = createAdminClient();
  // Pack gate (server-side, authoritative): tests need a pack unless the unit is free.
  const owned = await getOwnedPacks(user.id);

  let unitId = Number(formData.get('unitId'));
  let order: number[] = [];
  let title = '';
  let seconds = 0;

  if (testKind === 'chapter') {
    const { data: unit } = await admin.from('units').select('id, name, is_free').eq('id', unitId).maybeSingle();
    if (!unit) redirect(back);
    if (!unit.is_free && owned.length === 0) redirect('/pricing');

    const { data: open } = await supabase.from('test_attempts').select('id')
      .eq('unit_id', unitId).eq('test_kind', 'chapter').eq('status', 'in_progress')
      .gt('expires_at', new Date().toISOString()).limit(1);
    if (open?.[0]) redirect(`/test/attempt/${open[0].id}`);

    const { data: topics, error: topicErr } = await admin.from('topics').select('id').eq('unit_id', unitId);
    if (topicErr) throw new Error(`Topics query failed: ${topicErr.message}`);
    // Paginate: a single Supabase response is capped at 1000 rows.
    const topicIds = (topics ?? []).map((t) => t.id);
    const pool: number[] = [];
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
      const { data: page, error: qErr } = await admin.from('questions').select('id')
        .in('topic_id', topicIds).eq('checked', true).order('id').range(from, from + PAGE - 1);
      if (qErr) throw new Error(`Questions query failed: ${qErr.message}`);
      pool.push(...(page ?? []).map((q) => q.id as number));
      if (!page || page.length < PAGE) break;
    }
    order = shuffle(pool).slice(0, QUESTIONS_PER_TEST);
    title = `${unit.name} chapter test`;
    seconds = order.length * SECONDS_PER_QUESTION;
  } else {
    // Full papers (Mock/PYQ): serve the paper as printed — 75 questions for
    // 2020/2025/2026, 90 for 2019 and 2021–2024. The minimum gate keeps stub
    // sets out of the list.
    const prefix = testKind === 'mock' ? 'Mock:' : 'PYQ:';
    if (!sourceLabel.toLowerCase().startsWith(prefix.toLowerCase())) redirect('/tests');
    if (owned.length === 0) redirect('/pricing');
    const { data: qs, error } = await admin.from('questions').select('id, topic_id, external_id')
      .eq('checked', true).eq('year_shift', sourceLabel).order('id');
    if (error) throw new Error(`Test question query failed: ${error.message}`);
    if ((qs ?? []).length < MIN_FULL_TEST_QUESTIONS) redirect('/tests');
    // Card-backed papers are seeded independently, so row ids are not guaranteed
    // to follow Q1..Q90; sort by the numeric external_id suffix instead.
    const qnum = (row: { external_id?: string }) => Number(/(\d+)$/.exec(row.external_id ?? '')?.[1] ?? 0);
    const sorted = [...(qs ?? [])].sort((a, b) => qnum(a) - qnum(b));
    order = sorted.map((q) => q.id as number);
    const { data: t } = await admin.from('topics').select('unit_id').eq('id', sorted[0].topic_id).maybeSingle();
    if (!t) redirect('/tests');
    unitId = t.unit_id as number;
    title = sourceLabel.replace(/^(Mock|PYQ):\s*/i, '');
    seconds = FULL_TEST_DURATION_SECONDS;

    const { data: open } = await supabase.from('test_attempts').select('id')
      .eq('test_kind', testKind).eq('test_title', title).eq('status', 'in_progress')
      .gt('expires_at', new Date().toISOString()).limit(1);
    if (open?.[0]) redirect(`/test/attempt/${open[0].id}`);
  }

  if (!order.length) redirect(back);
  const { data: attempt, error } = await admin.from('test_attempts').insert({
    user_id: user.id, unit_id: unitId, question_order: order, test_kind: testKind, test_title: title,
    expires_at: new Date(Date.now() + seconds * 1000).toISOString(),
    max_score: order.length * MARKS_CORRECT,
  }).select('id').single();
  if (error || !attempt) throw new Error(`Could not start the test: ${error?.message ?? 'no row returned'}`);
  redirect(`/test/attempt/${attempt.id}`);
}

export type PreflightResult = {
  total: number;
  missingOptions: number;
  unscorable: number;
  formulaTokens: number;
  /** 1-indexed positions (in test order) of questions containing [formula] placeholders. */
  flagged: number[];
  withDiagram: number;
  oos: number;
};

/** Deterministic pre-flight check before a full paper starts. Read-only: never mutates questions.
 *  Safe auto-corrections (degree signs, figure rendering) happen at render time in Markdown.tsx;
 *  anything needing the source PDF is reported here + fixed in the QA data pass, never invented. */
export async function preflightTest(input: { testKind: string; sourceLabel: string }): Promise<PreflightResult> {
  const { user } = await requireUser();
  void user;
  const admin = createAdminClient();
  const base = 'q_type, question_text, option_a, option_b, option_c, option_d, answer, diagram_url';
  type Pq = {
    q_type: string; question_text: string; option_a: string; option_b: string; option_c: string;
    option_d: string; answer: string; diagram_url: string; card_image_url?: string; is_out_of_syllabus?: boolean;
  };
  let qs: Pq[] = [];
  for (const cols of [`${base}, card_image_url, is_out_of_syllabus`, `${base}, card_image_url`, `${base}, is_out_of_syllabus`, base]) {
    const res = await admin.from('questions').select(cols)
      .eq('checked', true).eq('year_shift', input.sourceLabel).order('id');
    if (!res.error) { qs = res.data as unknown as Pq[]; break; }
  }

  let missingOptions = 0, unscorable = 0, formulaTokens = 0, withDiagram = 0, oos = 0;
  const flagged: number[] = [];
  const MULTI = /^[ABCD][,\s]*([ABCD][,\s]*)+$/i;
  const RANGE = /^(-?[\d.]+)\s*to\s*(-?[\d.]+)$/i;
  qs.forEach((q, idx) => {
    const opts = [q.option_a, q.option_b, q.option_c, q.option_d].map((o) => String(o ?? ''));
    const card = String(q.card_image_url ?? '') !== ''
      || (String(q.question_text ?? '') === '' && String(q.diagram_url ?? '').includes('/question-cards/'));
    const empties = opts.filter((o) => !o.trim()).length;
    if (q.q_type === 'mcq' && empties > 0 && !card) missingOptions++;
    const ans = String(q.answer ?? '').trim();
    let bad = false;
    if (card) {
      bad = !ans;
    } else if (q.q_type === 'mcq') {
      if (/^[ABCD]$/i.test(ans)) bad = !opts['ABCD'.indexOf(ans.toUpperCase())]?.trim();
      else if (!MULTI.test(ans)) bad = true;
    } else if (q.q_type === 'numerical') {
      bad = !RANGE.test(ans) && !Number.isFinite(Number(ans));
    }
    if (bad) unscorable++;
    const tokens = card ? 0 : ([q.question_text, ...opts].join('\n').match(/\[formula\]/g) ?? []).length;
    formulaTokens += tokens;
    if (tokens > 0) flagged.push(idx + 1);
    if (q.diagram_url && !String(q.diagram_url).includes('/question-cards/')) withDiagram++;
    if (q.is_out_of_syllabus) oos++;
  });
  return { total: qs.length, missingOptions, unscorable, formulaTokens, flagged, withDiagram, oos };
}

export async function saveAnswer(input: {
  attemptId: string; questionId: number; selected: string; marked: boolean; timeSpentSec: number;
}) {
  const { supabase, user } = await requireUser();
  const { data: attempt } = await supabase.from('test_attempts')
    .select('status, expires_at, question_order').eq('id', input.attemptId).maybeSingle();
  if (!attempt || attempt.status !== 'in_progress') return { ok: false };
  if (Date.now() > new Date(attempt.expires_at).getTime() + 5000) return { ok: false };
  if (!(attempt.question_order as number[]).includes(input.questionId)) return { ok: false };

  const admin = createAdminClient();
  const { error } = await admin.from('attempt_answers').upsert({
    attempt_id: input.attemptId, user_id: user.id, question_id: input.questionId,
    selected_answer: input.selected.trim().slice(0, 40), marked_for_review: !!input.marked,
    time_spent_sec: Math.max(0, Math.min(Math.round(input.timeSpentSec) || 0, 20000)),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'attempt_id,question_id' });
  return { ok: !error };
}

export async function submitTest(attemptId: string) {
  const { user } = await requireUser();
  await finalizeAttempt(attemptId, user.id);
}
