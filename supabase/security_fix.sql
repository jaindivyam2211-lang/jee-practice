-- Run once in Supabase SQL Editor.
-- Students can READ their own attempts and answers, but only the server
-- (service role) can write them, so scores and timers cannot be edited.

DROP POLICY IF EXISTS "Users manage own test attempts" ON public.test_attempts;
DROP POLICY IF EXISTS "Users read own test attempts" ON public.test_attempts;
CREATE POLICY "Users read own test attempts"
  ON public.test_attempts FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own attempt answers" ON public.attempt_answers;
DROP POLICY IF EXISTS "Users read own attempt answers" ON public.attempt_answers;
CREATE POLICY "Users read own attempt answers"
  ON public.attempt_answers FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own mistake notebook" ON public.mistake_notebook;
DROP POLICY IF EXISTS "Users read own mistake notebook" ON public.mistake_notebook;
CREATE POLICY "Users read own mistake notebook"
  ON public.mistake_notebook FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE ON public.test_attempts, public.attempt_answers, public.mistake_notebook FROM authenticated;
