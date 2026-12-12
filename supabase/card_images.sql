-- Question-card images (CPU slicer, scripts/slice_examgoal_fast.py).
-- Run once in Supabase SQL Editor.
--
-- Card-backed rows store their PNG in card_image_url and leave the text/option
-- columns empty; the attempt and results pages render the card above the
-- answer controls. Until this migration runs the slicer falls back to
-- diagram_url so the site keeps working.

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS card_image_url TEXT NOT NULL DEFAULT '';

-- Move card rows off the diagram_url bridge and into the real column.
UPDATE public.questions
SET card_image_url = diagram_url,
    diagram_url = ''
WHERE card_image_url = ''
  AND question_text = ''
  AND diagram_url LIKE '/question-cards/%';

CREATE INDEX IF NOT EXISTS idx_questions_card_image
  ON public.questions (card_image_url)
  WHERE card_image_url <> '';
