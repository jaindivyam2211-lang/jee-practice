-- Out-of-syllabus flag for JEE 2027 (owner decision 2026-12-11: keep the questions, flag them).
-- Run once in Supabase SQL Editor. Flag values are applied separately by script (see HANDOFF.md).
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS is_out_of_syllabus BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_questions_oos ON public.questions (is_out_of_syllabus);
