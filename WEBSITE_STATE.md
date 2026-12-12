# Website Project State

## Tech Stack & Design Rules

- Stack: Next.js 15 (App Router), TypeScript, Tailwind 4, Supabase, KaTeX, Cloudflare via @opennextjs/cloudflare
- Pages & Features: Landing, navbar, light/dark theme, login + auth callback + route protection, subjects/units, notes, flashcards, chapter tests, full PYQ & mock tests (`/tests`), timed test engine, results page, analysis, mistake notebook, pricing + Razorpay payments
- Style: Warm paper palette (globals.css @theme), dark mode, mobile-first, reduced-motion respected, subtle grain overlay + `.paper` card class

## Task Checklist

- [x] Step 1: Set up project structure, global styles, and navigation bar
- [x] Step 2: Build hero section and core landing page layout
- [x] Step 3: Build secondary sections/pages and interactive forms
- [x] Step 4: Make layout fully responsive and fix any console/build errors
- [x] Step 5: Test engine (`/test/...`) + scoring + results (`/results/[id]`) — server-side, +4/-1 MCQ, 0 numerical
- [x] Step 6: Previous Year Papers tests (`/tests`, PYQ sets from `questions` table, paid pack gated)
- [x] Step 7: Import remaining PYQ sets — DONE (2026-12-12): **164 PYQ sets live** (2019:16, 2020:16, 2021:26, 2022:24, 2023:24, 2024:20, 2025:19, 2026:19). 159 sets are card-backed (ExamGOAL PDF → PNG cards via `scripts/slice_examgoal_fast.py`, 72–90 scorable each, listing gate 70); 2020/2025/2026 serve 75, 2019/2021–2024 serve all 90. 5 legacy text shifts remain. ~75 "Scan QR" questions have no usable answer and stay unchecked.
- [x] Step 8: `[Dummy]` questions unchecked (8 rows, `Dummy Practice` set) — no longer served; real PYQ card content replaces them.
- [ ] Step 9: Deploy via DEPLOY.md, run payments in test mode (see PAYMENTS.md)
- [x] Aesthetic 1: Paper texture & depth — grain overlay + `.paper` card utility class in globals.css
- [x] Aesthetic 2: Fluid typography scale + mono numbers (.font-mono-nums tabular-nums, clamp() headings) in globals.css
- [ ] Aesthetic 3: Test engine glow-up (timer colors, option cards, nav dots, progress bar)
- [ ] Aesthetic 4: Score donut on results page
- [ ] Aesthetic 5: Home hero tweaks (StudyDesk shadow, gradient text, subject cards)
- [ ] Aesthetic 6: Empty / coming-soon states
- [ ] Aesthetic 7: Mobile polish (navbar, full-width tests, touch targets)

## Current Handoff Notes

- 2026-12-12: ExamGOAL PDF card import COMPLETE (`scripts/slice_examgoal_fast.py` → `public/question-cards/*.png` + `data/question-cards/*.json` manifests → `questions.card_image_url`). 159 card papers seeded; 90-question papers serve all 90; mistake notebook groups wrong answers by the subject section printed in the PDF. Folder cleaned (`tmp/` scratch and CSV `*.bak`/`*.pre-*` backups removed; see `README.md`). `[Dummy]` rows unchecked. Next: checkpoint commit → production build → deploy staging + Razorpay test mode (see HANDOFF "Fix").
- Last completed: Aesthetic 2 — added fluid `clamp()` heading sizes (h1/h2/h3) and `.font-mono-nums` tabular-nums class to `src/app/globals.css`. Typecheck passes. Site loads at localhost:3000.
- Phase B (Kilo, 2019–2022 `[formula]` transcription, proposals only in `tmp/qa/fixes-kilo-2019-2022.md`): 2019+2020 DONE (501 slots); 2021 DONE 26/26 sets (503 slots); 2022 DONE 24/24 sets (504 slots; last set is 2022-06-30M — no 30th-July-morning set exists in CSV). First 825 proposals APPLIED by OpenCode to DB+CSV; total file now 1508 proposals, new segment verified 0 errors (`tmp/qa/resume_verify.py`). 1+2-slot diagram pass COMPLETE for 2019+2020+2021+2022 (see `tmp/qa/progress.md`). Next: no-diagram PDF re-crop batch + 3+slot passes (deferred, not started). No CSV/DB edits by Kilo.
- `payments.sql` RUN + purchases GRANTs verified. Free units: laws-of-motion, current-electricity, optics. PYQ import complete: 164 sets imported. BUG FIXED: /tests empty (1000-row cap) — paginated queries. Pack gate REMOVED from all tests (owner request). FIXED figure paths rendering as text. PYQ AUDIT+REPAIR done: grader handles multi-letter/range keys; `[formula]` renders as □; 339 unscorable rows unchecked in DB+CSV (49 sets now <75, hidden from /tests); backup `data/pyq_questions.csv.bak`. Next: NTA-style test interface (TestRunner) → results SWOT → notebook polish. Known cosmetic issue: import created a "PYQ" unit under each subject (chapter=PYQ) — do not delete (CASCADE would wipe questions).
