-- Run once in Supabase SQL Editor.

-- 1. Free units (open to everyone, no payment)
ALTER TABLE public.units ADD COLUMN IF NOT EXISTS is_free boolean NOT NULL DEFAULT false;

-- 2. Purchases: students can read their own; only the server writes
CREATE TABLE IF NOT EXISTS public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pack text NOT NULL CHECK (pack IN ('pyq', 'full')),
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  razorpay_order_id text NOT NULL UNIQUE,
  razorpay_payment_id text UNIQUE,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS purchases_user_idx ON public.purchases (user_id, status);
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own purchases" ON public.purchases;
CREATE POLICY "Users read own purchases"
  ON public.purchases FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
REVOKE INSERT, UPDATE, DELETE ON public.purchases FROM anon, authenticated;
-- Server (service_role) must be able to read/write purchases; authenticated reads own rows only (policy above).
GRANT ALL ON public.purchases TO service_role;
GRANT SELECT ON public.purchases TO authenticated;

-- 3. Database-level lock on notes and flashcards (not just hidden in the UI)
CREATE OR REPLACE FUNCTION public.has_full_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.purchases
    WHERE user_id = (select auth.uid()) AND pack = 'full' AND status = 'paid'
  );
$$;
GRANT EXECUTE ON FUNCTION public.has_full_access() TO anon, authenticated;

DROP POLICY IF EXISTS "Public read checked notes" ON public.notes;
DROP POLICY IF EXISTS "Read checked notes if free or paid" ON public.notes;
CREATE POLICY "Read checked notes if free or paid"
  ON public.notes FOR SELECT TO anon, authenticated
  USING (checked = true AND (
    public.has_full_access()
    OR EXISTS (SELECT 1 FROM public.topics t JOIN public.units u ON u.id = t.unit_id
               WHERE t.id = notes.topic_id AND u.is_free)
  ));

DROP POLICY IF EXISTS "Public read checked flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Read checked flashcards if free or paid" ON public.flashcards;
CREATE POLICY "Read checked flashcards if free or paid"
  ON public.flashcards FOR SELECT TO anon, authenticated
  USING (checked = true AND (
    public.has_full_access()
    OR EXISTS (SELECT 1 FROM public.topics t JOIN public.units u ON u.id = t.unit_id
               WHERE t.id = flashcards.topic_id AND u.is_free)
  ));

-- 4. Choose your free units, for example:
-- UPDATE public.units SET is_free = true WHERE slug = 'current-electricity';
