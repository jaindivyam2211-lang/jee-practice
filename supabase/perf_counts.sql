-- Fast test-set counts for /tests (one grouped query instead of fetching ~14k rows).
-- Run once in Supabase SQL Editor. Code falls back to paginated fetching until this exists.
CREATE OR REPLACE FUNCTION public.get_test_set_counts()
RETURNS TABLE (year_shift TEXT, n BIGINT)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT q.year_shift, COUNT(*)::BIGINT AS n
  FROM public.questions q
  WHERE q.checked = true
    AND (q.year_shift ILIKE 'PYQ:%' OR q.year_shift ILIKE 'Mock:%')
  GROUP BY q.year_shift;
$$;

GRANT EXECUTE ON FUNCTION public.get_test_set_counts() TO service_role;
