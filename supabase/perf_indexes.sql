-- Performance indexes + RLS auth.uid() optimization
-- Run once in Supabase SQL Editor.

-- 1. Missing foreign-key indexes for user lookups.
--    (purchases.user_id already has purchases_user_idx; razorpay_order_id is UNIQUE so indexed.)
CREATE INDEX IF NOT EXISTS idx_attempt_answers_user ON public.attempt_answers (user_id);
CREATE INDEX IF NOT EXISTS idx_flashcard_progress_user ON public.flashcard_progress (user_id);
CREATE INDEX IF NOT EXISTS idx_mistake_notebook_user_resolved ON public.mistake_notebook (user_id, resolved);

-- 2. Wrap auth.uid() in a subquery so Postgres evaluates it once per query
--    instead of once per row inside RLS policies.
DROP POLICY IF EXISTS "Users manage own test attempts" ON public.test_attempts;
CREATE POLICY "Users manage own test attempts"
  ON public.test_attempts FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own attempt answers" ON public.attempt_answers;
CREATE POLICY "Users manage own attempt answers"
  ON public.attempt_answers FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own flashcard progress" ON public.flashcard_progress;
CREATE POLICY "Users manage own flashcard progress"
  ON public.flashcard_progress FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own mistake notebook" ON public.mistake_notebook;
CREATE POLICY "Users manage own mistake notebook"
  ON public.mistake_notebook FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users read own purchases" ON public.purchases;
CREATE POLICY "Users read own purchases"
  ON public.purchases FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);
