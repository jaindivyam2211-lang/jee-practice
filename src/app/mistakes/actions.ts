'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { grade } from '@/lib/scoring';

export async function retryMistake(questionId: number, selected: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, message: 'Log in to retry.' };

  // The student can only retry questions that are in their own notebook.
  const { data: row } = await supabase.from('mistake_notebook')
    .select('retry_count').eq('question_id', questionId).maybeSingle();
  if (!row) return { ok: false as const, message: 'This question is not in your notebook.' };

  const admin = createAdminClient();
  const { data: q } = await admin.from('questions')
    .select('q_type, answer, solution').eq('id', questionId).maybeSingle();
  if (!q) return { ok: false as const, message: 'Question not found.' };

  const outcome = grade(q.q_type, selected.slice(0, 40), q.answer);
  if (outcome === 'skipped') return { ok: false as const, message: 'Choose or enter an answer first.' };
  const correct = outcome === 'correct';

  const update: Record<string, unknown> = {
    retry_count: row.retry_count + 1, resolved: correct, updated_at: new Date().toISOString(),
  };
  if (!correct) update.last_wrong_answer = selected.slice(0, 40);
  const { error } = await admin.from('mistake_notebook').update(update)
    .eq('user_id', user.id).eq('question_id', questionId);
  if (error) return { ok: false as const, message: 'Could not save. Try again.' };

  return { ok: true as const, correct, answer: q.answer as string, solution: q.solution as string };
}
