# JEE Practice Site: Handoff

## Goal
Free beta for JEE Main 2027: Physics, Chemistry, Maths. Notes, flashcards, timed
tests (+4 / -1), analysis, mistake notebook. Minimal, mobile-first, dark mode.

## Stack
Next.js 15 (App Router), TypeScript, Tailwind 4, Supabase, KaTeX, Cloudflare Workers via @opennextjs/cloudflare (Cloudflare now also recommends vinext for new apps; revisit later).

## Done (type check and production build pass)
- Home page, navbar, light/dark theme
- Login page and auth callback, route protection middleware
- Supabase browser, server and admin clients
- `supabase/schema.sql` with Row Level Security
- `scripts/import-csv.ts`; CSVs for syllabus and sample content; 7 diagrams
- Test engine (`/test/...`) + server scoring (`src/lib/attempts.ts`, `src/lib/scoring.ts`) + results (`/results/[id]`) — type check passes
- Previous Year Papers tests (`/tests` lists PYQ sets from `questions` table; `startTest` action handles `pyq` kind; pack-gated). **164 PYQ sets live (2019–2026)**: 159 card-backed from ExamGOAL PDFs via `scripts/slice_examgoal_fast.py` (question = PNG card in `public/question-cards/`, answers from the PDF key), plus 5 legacy text shifts. Card sets have 72–90 scorable questions (listing gate 70); 90-question papers serve all 90.

Not tested: login, schema and CSV import against a real Supabase project.

## Not built
Analysis page (`/analysis`, last 30 tests) and mistake notebook (`/mistakes`, retry via server action) are built. Test engine (`/test/...`) and results (`/results/[id]`) are built; scoring is server-side in `src/lib/attempts.ts`; marking rules in `src/lib/scoring.ts`. Subject, unit, notes and flashcard pages are built (flashcards save 'revise again' per user).
Cloudflare config added (OpenNext adapter, `wrangler.jsonc`); see `DEPLOY.md`.

## Payments
Built: `/pricing`, Razorpay checkout, server-side signature check, webhook, `supabase/payments.sql` (purchases table, free units, locked notes/flashcards). Setup steps in `PAYMENTS.md`. Not yet run with real Razorpay keys.
**`payments.sql` RUN in Supabase (verified 2026-12-11):** `units.is_free` exists, `purchases` table exists, `has_full_access()` exists, notes/flashcards RLS lock active. Free units: `laws-of-motion`, `current-electricity`, `optics`. Unit pages + free notes verified 200. **Still needed:** grants for the new table — run `GRANT ALL ON public.purchases TO service_role; GRANT SELECT ON public.purchases TO authenticated;` (service_role currently gets "permission denied"; added to payments.sql). Code fallbacks in `unit.ts`/`access.ts`/`test/actions.ts` remain harmless once grants land.

## Fix
- Fill in `src/lib/site.ts` (name, email, address, refund days) and the `[YOUR CITY]` line in `terms/page.tsx`; get the legal pages reviewed.
- Run `supabase/security_fix.sql` once (students become read-only on attempts, answers and mistakes).
- ~~Sample questions marked `[Dummy]` have `checked=yes`. Remove before launch.~~ DONE 2026-12-12: all 8 checked `[Dummy]` rows (`Dummy Practice` set) unchecked in DB; verified 0 checked dummy rows remain.
- Confirm NTA's current negative-marking rule for numerical questions in `scoring.ts`.

## Next 5 tasks
1. Test the engine with real accounts (two users; try editing scores from the browser console)
2. Replace dummy questions with real checked ones
3. Add real content per unit
4. Deploy using DEPLOY.md, then run payments in test mode (see PAYMENTS.md)

## Run
`npm install`, add `.env.local` with `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, run `schema.sql`
in Supabase, then `npm run seed:csv` and `npm run dev`.

## Codex review (Dec 10)
Codex built a mock-paper engine (`/mocks`, `/tests`) on 164 scraped third-party PDFs. NOT merged:
answer keys leak through `gradeMockPaper`, nothing is gated, page images are public, the PDF
route proxies another site's files, keys/topics are unverified, and copyright is unclear.
Next: port the useful part (full 75-question mock and PYQ modes using the `questions` table,
server scoring, pack check) with official or original questions only. Confirm NTA's marking
rule for numerical questions (Codex used -1, this repo uses 0 in `src/lib/scoring.ts`).

## Design (Dec 10)
Warm paper palette set once in `src/app/globals.css` (`@theme` remaps the sky and slate
scales, so every page follows). New home page and `StudyDesk` timer. Motion respects reduced-motion.

## Aesthetic upgrades (in progress)
1. ✅ Paper texture & depth — subtle grain SVG overlay + `.paper` card utility class (`rounded-2xl`, `shadow-sm`, lift-on-hover) in `globals.css`.
2. ✅ Fluid typography scale + mono numbers — `clamp()` h1/h2/h3 sizes + `.font-mono-nums` (tabular-nums) in `globals.css`.
   - Still pending: apply `.font-mono-nums` to timers/scores/numbers in components.
3. ⬜ Test engine glow-up (timer colors, option cards, nav dots, progress bar)
4. ⬜ Score donut on results page
5. ⬜ Home hero tweaks (StudyDesk shadow, gradient text, subject cards)
6. ⬜ Empty / coming-soon states
7. ⬜ Mobile polish (navbar, full-width tests, touch targets)

## Full tests (Dec 11)
`/tests` lists full 75-question Mock and PYQ sets built from the `questions` table (CSV column
`year and shift` = `Mock: Set name` or `PYQ: JEE Main 2025 Jan 22 shift 1`, 75 checked rows in order).
Needs `supabase/test_modes.sql` (already run). Mock and PYQ sets need a paid pack; chapter tests follow free-unit rules.
Numerical wrong-answer marking stays 0 in `scoring.ts`; confirm with the 2027 NTA bulletin.
**PYQ import complete (Dec 11):** `data/pyq_questions.csv` imported 13,950 questions → **164 PYQ sets live** (2019–2026), each ≥75 checked. Note: import created a "PYQ" unit (unit 21) under each subject from `chapter=PYQ` rows — cosmetic only; do NOT delete those units (topics/questions cascade from them).
**1000-row cap bug fixed (Dec 11):** `/tests` counted sets from a single unpaginated select → Supabase returned 1000 scattered rows, no set reached 75, page showed "coming soon". Fixed by paginating (ordered `range()` loop) in `tests/page.tsx`; same fix applied to the chapter-test question pool in `test/actions.ts`. Watch for this pattern anywhere else a whole-table select is counted.
**Pack gate removed from tests (Dec 11, per owner request):** all Mock/PYQ full tests and chapter tests are now startable by any signed-in user — no pack required (`tests/page.tsx` shows Start for any user; `startTest` and chapter-test start page no longer check `canTest`/owned packs). Sign-in still required. Notes/flashcards remain Full-pack/free-unit gated (`canStudy`). To restore: re-add the owned-pack checks in `tests/page.tsx`, `test/actions.ts`, `test/[slug]/[unit]/page.tsx` (helpers still in `src/lib/access.ts`).
**Figure-option bug fixed (Dec 11):** PYQ options stored as bare paths (`/mock-papers/.../q-4-figure-1.webp`) rendered as text. `Markdown.tsx` now converts standalone image paths to markdown images + styles `img` (max-h-48, white bg, rounded). Verified: regex unit cases, image serves 200. 27,725 figure files in `public/mock-papers/`.
**PYQ data audit + repair (Dec 11):** Audited all 13,950 PYQ rows. `[formula]` tokens (extractor placeholder for unreadable symbols Δo/→/Ω/≤) in 8,299 served questions — now rendered as `□` in `Markdown.tsx` (no invented content; symbol readable from figure image in 7,857 cases, missing in 442). Grader (`scoring.ts`) now accepts multi-letter keys ("B, D" — 31 rows) and range keys ("189494 to 189495" — 14 rows), unit-tested 14/14. Unchecked as unscorable (339 rows, in DB **and** CSV; backup `data/pyq_questions.csv.bak`): 202 correct-option-blank, 77 junk answers ("ScanQR"×65 etc.), 57 unscorable numerical, 3 empty-question-no-diagram; 2 mistyped numerical→mcq repaired. Side effect: 49 sets (mostly 2020 exactly-75 papers) drop below 75 checked and hide from `/tests` until those rows are manually repaired from official PDFs. Remaining degraded-but-served: 141 questions with a missing non-answer option.
**Next (owner request):** NTA-style test interface (subject tabs, palette legend with counts, Save & Next / Mark-for-review semantics, submit summary modal, instructions screen) → results SWOT analysis (strengths/weaknesses/opportunities/threats, per-subject + per-topic, wrong-question revision list) → mistake notebook polish. Note: mistake saving already exists (`finalizeAttempt` upserts wrongs to `mistake_notebook`); PYQ topics are all "General" so SWOT topic labels need subject/unit derivation.
