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
- [x] Step 5: Test engine (`/test/...`) + scoring + results (`/results/[id]`) â€” server-side, +4/-1 MCQ, 0 numerical
- [x] Step 6: Previous Year Papers tests (`/tests`, PYQ sets from `questions` table, paid pack gated)
- [x] Step 7: Import remaining PYQ sets â€” DONE (2026-12-12): **164 PYQ sets live** (2019:16, 2020:16, 2021:26, 2022:24, 2023:24, 2024:20, 2025:19, 2026:19). 159 sets are card-backed (ExamGOAL PDF â†’ PNG cards via `scripts/slice_examgoal_fast.py`, 72â€“90 scorable each, listing gate 70); 2020/2025/2026 serve 75, 2019/2021â€“2024 serve all 90. 5 legacy text shifts remain. ~75 "Scan QR" questions have no usable answer and stay unchecked.
- [x] Step 8: `[Dummy]` questions unchecked (8 rows, `Dummy Practice` set) â€” no longer served; real PYQ card content replaces them.
- [ ] Step 9: Deploy via DEPLOY.md, run payments in test mode (see PAYMENTS.md)
- [ ] Step 10: Chapter-tag card-backed PYQ questions to canonical syllabus chapters â€” IN PROGRESS (2026-12-13): rule-high v2 (1,776) + TF-IDF ML (3,442) + ensemble ML2 (1,004) applied & verified; ~6,230 of 11,602 in-syllabus card questions now under canonical chapters (General card rows 13,650â†’7,419 incl. 1,973 out-of-syllabus). Round-3 self-training REJECTED (sample 7/12). Vision batch for remaining Mathematics (1,619 Qs, ~2.6 s/Q local qwen2.5vl) running in background via `scripts/vision_classify.py` (resumable JSONL). Next: convert+apply Math vision tags (`--confidence vision` â€” add to apply whitelist), then same vision pass for Chemistry (fix halogens=1, d/f-block=8) and Physics; spot-check /subjects, chapter test, /mistakes, /analysis.
- [x] Aesthetic 1: Paper texture & depth â€” grain overlay + `.paper` card utility class in globals.css
- [x] Aesthetic 2: Fluid typography scale + mono numbers (.font-mono-nums tabular-nums, clamp() headings) in globals.css
- [ ] Aesthetic 3: Test engine glow-up (timer colors, option cards, nav dots, progress bar)
- [ ] Aesthetic 4: Score donut on results page
- [ ] Aesthetic 5: Home hero tweaks (StudyDesk shadow, gradient text, subject cards)
- [ ] Aesthetic 6: Empty / coming-soon states
- [ ] Aesthetic 7: Mobile polish (navbar, full-width tests, touch targets)

## Current Handoff Notes

- 2026-12-12: ExamGOAL PDF card import COMPLETE (`scripts/slice_examgoal_fast.py` â†’ `public/question-cards/*.png` + `data/question-cards/*.json` manifests â†’ `questions.card_image_url`). 159 card papers seeded; 90-question papers serve all 90; mistake notebook groups wrong answers by the subject section printed in the PDF. Folder cleaned (`tmp/` scratch and CSV `*.bak`/`*.pre-*` backups removed; see `README.md`). `[Dummy]` rows unchecked. Next: checkpoint commit â†’ production build â†’ deploy staging + Razorpay test mode (see HANDOFF "Fix").
- Last completed: Aesthetic 2 â€” added fluid `clamp()` heading sizes (h1/h2/h3) and `.font-mono-nums` tabular-nums class to `src/app/globals.css`. Typecheck passes. Site loads at localhost:3000.
- Phase B (Kilo, 2019â€“2022 `[formula]` transcription, proposals only in `tmp/qa/fixes-kilo-2019-2022.md`): 2019+2020 DONE (501 slots); 2021 DONE 26/26 sets (503 slots); 2022 DONE 24/24 sets (504 slots; last set is 2022-06-30M â€” no 30th-July-morning set exists in CSV). First 825 proposals APPLIED by OpenCode to DB+CSV; total file now 1508 proposals, new segment verified 0 errors (`tmp/qa/resume_verify.py`). 1+2-slot diagram pass COMPLETE for 2019+2020+2021+2022 (see `tmp/qa/progress.md`). Next: no-diagram PDF re-crop batch + 3+slot passes (deferred, not started). No CSV/DB edits by Kilo.
- 2026-12-14: Performance optimizations deployed (version 88ef7e6f):
  1. Razorpay checkout.js already loads dynamically via loadCheckout() in BuyButton (no static script tag).
  2. Supabase queries: replaced select('*') with specific columns in unit.ts, results page, actions.ts; parallelized independent queries in analysis page with Promise.all.
  3. SQL migration supabase/perf_indexes.sql: added missing FK indexes (attempt_answers.user_id, flashcard_progress.user_id, mistake_notebook.user_id,resolved); wrapped auth.uid() in (select auth.uid()) in all RLS policies (schema.sql, payments.sql).
  4. Code-splitting: next/dynamic client wrappers for BuyButton (BuyButtonClient.tsx) and ExplainWithAI (ExplainWithAIClient.tsx) with ssr: false; route-level splitting is automatic in App Router.
  5. Preconnect headers added to root layout for Supabase + Razorpay domains.
  6. Typecheck passes, build + deploy successful.
- Math vision chapter-tagging COMPLETE (1,619/1,619 applied & verified). All 54 canonical chapters covered.
- REMAINING: phone test (fresh signup → 90Q/75Q → resume → results → mistakes), then live Razorpay keys + webhook → real ₹200 → refund → publish.
- 2026-12-14: Security hardening audit COMPLETE (version 03631edf):
  1. Secrets audit: scanned all frontend files — zero hardcoded secrets found. Only NEXT_PUBLIC_* vars exposed to client. .env.local, .env, .dev.vars all in .gitignore. createAdminClient has typeof window guard.
  2. Razorpay security: webhook now has HMAC-SHA256 signature verification (already existed), idempotency checks (order already paid → return ok), payment_id uniqueness (rejects replay attacks), amount verification. verifyPayment server action has idempotency + user_id ownership check. markPaid transitions only created→paid with payment_id uniqueness check.
  3. SQL migration supabase/security_hardening.sql: RLS enabled on ALL 12 tables including purchases and ai_explanations; per-user policies with (select auth.uid()) subquery; ai_explanations restricted to service_role only; missing FK indexes added.
  4. API validation & CORS: new src/lib/security.ts with corsPreflight(), withSecurityHeaders(), validateBody() (Zod), safeFetch() (try/catch wrapper), jsonError(). CORS locked to production domain. X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Cache-Control headers on all API responses. OPTIONS handlers on explain + webhook routes.
  5. Frontend resilience: global ErrorBoundary component wrapped around main content in layout.tsx. Loading skeletons for /tests, /test/attempt/[id], /results/[id]. BuyButton already has busy state (double-click prevention).
- `payments.sql` RUN + purchases GRANTs verified. Free units: laws-of-motion, current-electricity, optics. PYQ import complete: 164 sets imported. BUG FIXED: /tests empty (1000-row cap) â€” paginated queries. Pack gate REMOVED from all tests (owner request). FIXED figure paths rendering as text. PYQ AUDIT+REPAIR done: grader handles multi-letter/range keys; `[formula]` renders as â–¡; 339 unscorable rows unchecked in DB+CSV (49 sets now <75, hidden from /tests); backup `data/pyq_questions.csv.bak`. Next: NTA-style test interface (TestRunner) â†’ results SWOT â†’ notebook polish. Known cosmetic issue: import created a "PYQ" unit under each subject (chapter=PYQ) â€” do not delete (CASCADE would wipe questions).
- 2026-12-13: Chapter tagging in progress. `scripts/extract_card_text.py` recovered text for 159 card papers (13,575 rows incl. 1,973 out-of-syllabus); `scripts/classify_chapters.py` (v2: variant terms, de-Broglie/elastic-collision/inductor/IUPAC fixes) produced 4,633 candidates (1,776 high / 2,857 medium); `scripts/classify_tfidf.py` (centroid trained on high+syllabus desc) selected 3,442 (medium-agree + untagged-strong, sample ~22/24); `scripts/classify_ensemble.py` (centroid+NB agreement on high+ML labels, generic-text guard) added 1,004 (sample ~19-21/24). All applied via `scripts/apply_chapter_tags.ts` (dry-run default, JSON backup per batch in data/chapter-tag-backup-*.json, verified counts). Round-3 ensemble REJECTED on sample (7/12, self-training drift; file data/chapter-tags-ml3.json NOT applied). Text-batch VLM pilot rejected (degenerate). Vision-per-image pilot: Math disagreements favour vision (reads stripped formulas). `scripts/vision_classify.py` Mathematics batch (1,619 Qs from data/ensemble-predictions-r3.json pool) RUNNING in background 2026-12-13, resumable data/vision-tags-math.jsonl (~2.6 s/Q â†’ ~70 min). Exact next step: when vision done, `--convert` JSONLâ†’JSON, add `vision` to apply whitelist, apply with `--tags=data/vision-tags-math.json --confidence vision`, recount, update this note; then launch Chemistry + Physics vision pools (build pools from ensemble-predictions-r3 filtered by subject, excluding Math once applied).
