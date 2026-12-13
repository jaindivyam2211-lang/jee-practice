-- AI explanations cache (optional but recommended: makes repeat views instant).
-- Run this once in Supabase → SQL Editor.
create table if not exists public.ai_explanations (
  question_id bigint primary key references public.questions(id) on delete cascade,
  explanation text not null,
  model text not null default '',
  created_at timestamptz not null default now()
);

alter table public.ai_explanations enable row level security;

-- Only the server (service role) reads or writes these; students never query it directly.
revoke all on public.ai_explanations from anon, authenticated;
grant all on public.ai_explanations to service_role;
