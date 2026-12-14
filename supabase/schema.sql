-- JEE Main 2027 Practice Hub — Supabase PostgreSQL Schema & Row Level Security
-- Run this entire script in Supabase Dashboard -> SQL Editor -> New Query.

-- 1. Core Syllabus Hierarchy: Subjects -> Units -> Topics
CREATE TABLE IF NOT EXISTS public.subjects (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.units (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject_id BIGINT NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  unit_number INTEGER NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(subject_id, unit_number),
  UNIQUE(subject_id, slug)
);

CREATE TABLE IF NOT EXISTS public.topics (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  unit_id BIGINT NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(unit_id, slug)
);

-- 2. Study Content: Notes, Flashcards, Questions
CREATE TABLE IF NOT EXISTS public.notes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic_id BIGINT NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  content_md TEXT NOT NULL,
  diagram_url TEXT NOT NULL DEFAULT '',
  diagram_caption TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 1,
  checked BOOLEAN NOT NULL DEFAULT false,
  source_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(topic_id, slug)
);

CREATE TABLE IF NOT EXISTS public.flashcards (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic_id BIGINT NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  diagram_url TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 1,
  checked BOOLEAN NOT NULL DEFAULT false,
  source_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.questions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  external_id TEXT UNIQUE NOT NULL,
  topic_id BIGINT NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  year_shift TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'Medium',
  q_type TEXT NOT NULL CHECK (q_type IN ('mcq', 'numerical')),
  question_text TEXT NOT NULL,
  option_a TEXT NOT NULL DEFAULT '',
  option_b TEXT NOT NULL DEFAULT '',
  option_c TEXT NOT NULL DEFAULT '',
  option_d TEXT NOT NULL DEFAULT '',
  answer TEXT NOT NULL,
  solution TEXT NOT NULL DEFAULT '',
  diagram_url TEXT NOT NULL DEFAULT '',
  checked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. User-Owned Progress Tables
CREATE TABLE IF NOT EXISTS public.test_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  unit_id BIGINT NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  question_order JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ,
  score INTEGER,
  max_score INTEGER,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  unattempted_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted'))
);

CREATE TABLE IF NOT EXISTS public.attempt_answers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempt_id UUID NOT NULL REFERENCES public.test_attempts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  selected_answer TEXT NOT NULL DEFAULT '',
  marked_for_review BOOLEAN NOT NULL DEFAULT false,
  time_spent_sec INTEGER NOT NULL DEFAULT 0,
  is_correct BOOLEAN,
  marks_awarded INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(attempt_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.flashcard_progress (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  flashcard_id BIGINT NOT NULL REFERENCES public.flashcards(id) ON DELETE CASCADE,
  needs_revision BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, flashcard_id)
);

CREATE TABLE IF NOT EXISTS public.mistake_notebook (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  last_wrong_answer TEXT NOT NULL DEFAULT '',
  resolved BOOLEAN NOT NULL DEFAULT false,
  retry_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, question_id)
);

-- Helpful Indexes
CREATE INDEX IF NOT EXISTS idx_units_subject ON public.units(subject_id);
CREATE INDEX IF NOT EXISTS idx_topics_unit ON public.topics(unit_id);
CREATE INDEX IF NOT EXISTS idx_notes_topic_checked ON public.notes(topic_id, checked);
CREATE INDEX IF NOT EXISTS idx_flashcards_topic_checked ON public.flashcards(topic_id, checked);
CREATE INDEX IF NOT EXISTS idx_questions_topic_checked ON public.questions(topic_id, checked);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON public.test_attempts(user_id, status);
CREATE INDEX IF NOT EXISTS idx_attempt_answers_attempt ON public.attempt_answers(attempt_id);
CREATE INDEX IF NOT EXISTS idx_mistakes_user ON public.mistake_notebook(user_id, resolved);

-- 4. Enable Row Level Security (RLS) on EVERY table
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

-- 5. Public Read Policies (Content)
DROP POLICY IF EXISTS "Public read subjects" ON public.subjects;
CREATE POLICY "Public read subjects"
  ON public.subjects FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read units" ON public.units;
CREATE POLICY "Public read units"
  ON public.units FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read topics" ON public.topics;
CREATE POLICY "Public read topics"
  ON public.topics FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read checked notes" ON public.notes;
CREATE POLICY "Public read checked notes"
  ON public.notes FOR SELECT
  TO anon, authenticated
  USING (checked = true);

DROP POLICY IF EXISTS "Public read checked flashcards" ON public.flashcards;
CREATE POLICY "Public read checked flashcards"
  ON public.flashcards FOR SELECT
  TO anon, authenticated
  USING (checked = true);

-- IMPORTANT: No public SELECT policy on public.questions!
-- Answers and solutions never leave the server before submission.
-- Server routes use the service_role key to load questions without answers/solutions.

-- 6. Private Per-User Policies (Progress & Attempts)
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

-- 7. Safe summary RPC for checked content counts per unit ("Coming soon" check)
-- Returns only integer counts; exposes zero question text, answers, or solutions.
CREATE OR REPLACE FUNCTION public.get_unit_content_summary()
RETURNS TABLE (
  unit_id BIGINT,
  checked_notes_count BIGINT,
  checked_flashcards_count BIGINT,
  checked_questions_count BIGINT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    u.id AS unit_id,
    COUNT(DISTINCT CASE WHEN n.checked THEN n.id END) AS checked_notes_count,
    COUNT(DISTINCT CASE WHEN f.checked THEN f.id END) AS checked_flashcards_count,
    COUNT(DISTINCT CASE WHEN q.checked THEN q.id END) AS checked_questions_count
  FROM public.units u
  LEFT JOIN public.topics t ON t.unit_id = u.id
  LEFT JOIN public.notes n ON n.topic_id = t.id
  LEFT JOIN public.flashcards f ON f.topic_id = t.id
  LEFT JOIN public.questions q ON q.topic_id = t.id
  GROUP BY u.id;
$$;

GRANT EXECUTE ON FUNCTION public.get_unit_content_summary() TO anon, authenticated;

-- 8. Explicit Table & Sequence Grants
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.subjects, public.units, public.topics, public.notes, public.flashcards TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.test_attempts, public.attempt_answers, public.flashcard_progress, public.mistake_notebook TO authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
