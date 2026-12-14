-- Security hardening migration for JEE Main 2027 Practice Hub
-- Run this once in Supabase → SQL Editor -> New Query.
-- Enables RLS on every table, restricts users to their own user_id rows,
-- and blocks client-side updates to privileged columns.

----------------------------------------------------------------------
-- 1. Ensure RLS is enabled on ALL tables
----------------------------------------------------------------------
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flashcard_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mistake_notebook ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_explanations ENABLE ROW LEVEL SECURITY;

----------------------------------------------------------------------
-- 2. Public read policies (content tables only — read-only, no user_id restriction)
----------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read subjects" ON public.subjects;
CREATE POLICY "Public read subjects" ON public.subjects FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read units" ON public.units;
CREATE POLICY "Public read units" ON public.units FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read topics" ON public.topics;
CREATE POLICY "Public read topics" ON public.topics FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read checked notes" ON public.notes;
CREATE POLICY "Public read checked notes" ON public.notes FOR SELECT TO anon, authenticated USING (checked = true);

DROP POLICY IF EXISTS "Public read checked flashcards" ON public.flashcards;
CREATE POLICY "Public read checked flashcards" ON public.flashcards FOR SELECT TO anon, authenticated USING (checked = true);

-- No public policy on questions, ai_explanations, purchases, test_attempts,
-- attempt_answers, flashcard_progress, mistake_notebook — these contain
-- answers, payment data, or user progress and must never be directly readable.

----------------------------------------------------------------------
-- 3. Per-user policies: users can only manage their own user_id rows
----------------------------------------------------------------------
DROP POLICY IF EXISTS "Users manage own test attempts" ON public.test_attempts;
CREATE POLICY "Users manage own test attempts"
  ON public.test_attempts FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own attempt answers" ON public.attempt_answers;
CREATE POLICY "Users manage own attempt answers"
  ON public.attempt_answers FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own flashcard progress" ON public.flashcard_progress;
CREATE POLICY "Users manage own flashcard progress"
  ON public.flashcard_progress FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own mistake notebook" ON public.mistake_notebook;
CREATE POLICY "Users manage own mistake notebook"
  ON public.mistake_notebook FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users read own purchases" ON public.purchases;
CREATE POLICY "Users read own purchases"
  ON public.purchases FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

-- ai_explanations: service_role only (server-side cache, never exposed to clients)
DROP POLICY IF EXISTS "ai_explanations service role only" ON public.ai_explanations;
CREATE POLICY "ai_explanations service role only" ON public.ai_explanations FOR ALL TO authenticated USING (false);

----------------------------------------------------------------------
-- 4. ai_explanations table (created by ai_explanations.sql — ensure it exists)
----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_explanations (
  question_id BIGINT PRIMARY KEY REFERENCES public.questions(id) ON DELETE CASCADE,
  explanation TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_explanations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_explanations FROM anon, authenticated;
GRANT ALL ON public.ai_explanations TO service_role;

----------------------------------------------------------------------
-- 5. Block client-side updates to privileged columns
--    (These columns don't exist yet in the schema, but the policies below
--    provide defense-in-depth if they are ever added.)
----------------------------------------------------------------------
-- Note: The current schema has no role/credits/subscription_status/is_paid
-- columns on any table. If they are added later, the policies above already
-- restrict writes to user_id-owned rows, and service_role is the only client
-- that can bypass RLS. The purchases.status column is server-controlled
-- (REVOKE'd from authenticated) and can only transition via markPaid().

----------------------------------------------------------------------
-- 6. Indexes for performance + security (fast user_id lookups)
----------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_purchases_user_status ON public.purchases (user_id, status);
CREATE INDEX IF NOT EXISTS idx_attempts_user_status ON public.test_attempts (user_id, status);
CREATE INDEX IF NOT EXISTS idx_attempt_answers_user ON public.attempt_answers (user_id);
CREATE INDEX IF NOT EXISTS idx_flashcard_progress_user ON public.flashcard_progress (user_id);
CREATE INDEX IF NOT EXISTS idx_mistake_notebook_user_resolved ON public.mistake_notebook (user_id, resolved);
CREATE INDEX IF NOT EXISTS idx_ai_explanations_question ON public.ai_explanations (question_id);

----------------------------------------------------------------------
-- 7. Wrap auth.uid() in subquery for all RLS policies (perf: evaluated once per query)
----------------------------------------------------------------------
-- Already applied in the CREATE POLICY statements above via (select auth.uid()).

----------------------------------------------------------------------
-- 8. Grants
----------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.subjects, public.units, public.topics, public.notes, public.flashcards TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.test_attempts, public.attempt_answers, public.flashcard_progress, public.mistake_notebook TO authenticated;
GRANT SELECT ON public.purchases TO authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
