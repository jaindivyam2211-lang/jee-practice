import { createAdminClient } from '@/lib/supabase/admin';
import { grade, marksFor } from '@/lib/scoring';

/** Scores an attempt on the server. Safe to call twice: only the first call writes. */
export async function finalizeAttempt(attemptId: string, userId: string) {
  const admin = createAdminClient();
  const { data: attempt } = await admin.from('test_attempts')
    .select('id, user_id, status, question_order').eq('id', attemptId).maybeSingle();
  if (!attempt || attempt.user_id !== userId || attempt.status !== 'in_progress') return;

  const ids = attempt.question_order as number[];
  const [{ data: qs }, { data: saved }] = await Promise.all([
    admin.from('questions').select('id, q_type, answer').in('id', ids),
    admin.from('attempt_answers').select('question_id, selected_answer, marked_for_review, time_spent_sec')
      .eq('attempt_id', attemptId),
  ]);
  const byQ = new Map((saved ?? []).map((r) => [r.question_id, r]));

  let score = 0, correct = 0, wrong = 0, skipped = 0;
  const rows: Record<string, unknown>[] = [];
  const mistakes: Record<string, unknown>[] = [];
  for (const q of qs ?? []) {
    const s = byQ.get(q.id);
    const selected = s?.selected_answer ?? '';
    const outcome = grade(q.q_type, selected, q.answer);
    const marks = marksFor(q.q_type, outcome);
    score += marks;
    if (outcome === 'correct') correct++; else if (outcome === 'wrong') wrong++; else skipped++;
    rows.push({
      attempt_id: attemptId, user_id: userId, question_id: q.id, selected_answer: selected,
      marked_for_review: s?.marked_for_review ?? false, time_spent_sec: s?.time_spent_sec ?? 0,
      is_correct: outcome === 'skipped' ? null : outcome === 'correct',
      marks_awarded: marks, updated_at: new Date().toISOString(),
    });
    if (outcome === 'wrong') {
      mistakes.push({ user_id: userId, question_id: q.id, last_wrong_answer: selected,
        resolved: false, updated_at: new Date().toISOString() });
    }
  }

  const { data: claimed } = await admin.from('test_attempts').update({
    status: 'submitted', submitted_at: new Date().toISOString(), score,
    correct_count: correct, wrong_count: wrong, unattempted_count: skipped,
  }).eq('id', attemptId).eq('status', 'in_progress').select('id');
  if (!claimed?.length) return;

  if (rows.length) await admin.from('attempt_answers').upsert(rows, { onConflict: 'attempt_id,question_id' });
  if (mistakes.length) await admin.from('mistake_notebook').upsert(mistakes, { onConflict: 'user_id,question_id' });
}
