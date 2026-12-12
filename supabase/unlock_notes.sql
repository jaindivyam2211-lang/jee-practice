-- Trial unlock: any signed-in user can read checked notes/flashcards (free-unit + anon rules unchanged).
-- Run once in Supabase SQL Editor. App code also fetches via service role server-side as a fallback,
-- so the site works before/after this runs; this makes the client-side policy match the trial intent.
DROP POLICY IF EXISTS "Signed-in read checked notes" ON public.notes;
CREATE POLICY "Signed-in read checked notes"
  ON public.notes FOR SELECT TO authenticated
  USING (checked = true);

DROP POLICY IF EXISTS "Signed-in read checked flashcards" ON public.flashcards;
CREATE POLICY "Signed-in read checked flashcards"
  ON public.flashcards FOR SELECT TO authenticated
  USING (checked = true);
