'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { grade } from '@/lib/scoring';

export async function fetchMistakes(solved: boolean) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, message: 'Log in to view mistakes.' };

  const { data: rows, error } = await supabase.from('mistake_notebook')
    .select('question_id, last_wrong_answer, retry_count, resolved, updated_at')
    .eq('resolved', solved).order('updated_at', { ascending: false });
  if (error) return { ok: false as const, message: error.message };

  const ids = (rows ?? []).map((r) => r.question_id);
  const admin = createAdminClient();
  type QRow = {
    id: number; q_type: string; question_text: string; option_a: string; option_b: string;
    option_c: string; option_d: string; diagram_url: string; topic_id: number; card_image_url?: string;
    is_out_of_syllabus?: boolean;
  };
  let qs: QRow[] = [];
  if (ids.length) {
    const base = 'id, q_type, question_text, option_a, option_b, option_c, option_d, diagram_url, topic_id';
    for (const cols of [`${base}, card_image_url, is_out_of_syllabus`, `${base}, card_image_url`, `${base}, is_out_of_syllabus`, base]) {
      const res = await admin.from('questions').select(cols).in('id', ids);
      if (!res.error) {
        qs = (res.data as unknown as QRow[]) ?? [];
        break;
      }
    }
  }

  const { data: topics } = await supabase.from('topics').select('id, name, units(name, subject_id, subjects(name))');

  return {
    ok: true as const,
    rows: rows ?? [],
    qs,
    topics: topics ?? [],
  };
}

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
