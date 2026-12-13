# JEE Practice — project map

Next.js app for JEE Main 2027 practice: notes, chapter/full tests, results,
analysis, and a mistake notebook. **Start here**, then read in this order:
`WEBSITE_STATE.md` (current state) → `HANDOFF.md` (exact next step).

## Folder map

| Path | What lives there | Touch it? |
|---|---|---|
| `src/` | The site: `app/` routes, `components/`, `lib/` (scoring, attempts, payments) | Yes — application code |
| `public/question-cards/` | Per-question card PNGs sliced from ExamGOAL PDFs (served by tests/results/mistakes) | ⚠️ Do not delete — live site assets |
| `public/question-images/` | Figure images referenced by the 5 legacy text shifts | ⚠️ Do not delete — referenced by DB rows |
| `../jee-practice-assets-backup/mock-papers/` (outside the project) | 27,725 figure WebPs from the old CSV pipeline — **zero DB references** (card PNGs embed figures); moved out of `public/` 2026-12-13 to fit the Cloudflare Workers free 20k-file limit | Backup only; site does not use it |
| `data/question-cards/` | One JSON manifest per paper (answers, subjects, image paths) written by the slicer | ⚠️ Keep in sync with `public/question-cards/` |
| `data/pyq_questions.csv` | Canonical legacy question bank; cross-check + answer fallback for the slicer | Keep; backups (`*.bak`, `*.pre-*`) are ignored clutter |
| `data/*.csv` (`notes`, `syllabus`, `flashcards`, `questions`) | Seed content for notes/units | Yes |
| `data/parsed_pdfs/`, `data/examgoal-ollama/` | Old Ollama-pipeline pilot outputs (legacy scripts only, not used by the site) | Leave alone |
| `scripts/slice_examgoal_fast.py` | **Canonical importer**: ExamGOAL PDF → card PNGs + manifests → Supabase `questions` | Yes — the one import path |
| `scripts/fetch_jeearchive.py` | Regenerates `src/lib/library-data.ts` (Famous Books page links) by crawling jeearchive.in | Run when the source site changes |
| `src/app/books/`, `src/lib/library.ts` | Famous Books section + per-chapter Long/Short notes link choices for Subjects | Yes |
| `scripts/` (others) | Legacy/alternate importers (`import-csv.ts`, `seed-temp-jee.ts`, Ollama pipeline) | Leave alone; not used by the live site |
| `supabase/*.sql` | One-off DB migrations, applied manually in the Supabase SQL editor | Keep; each file is run once |
| `src/app/mistakes/`, `src/lib/attempts.ts` | Mistake notebook: wrong answers are written on submit, grouped by subject | Yes — core feature |
| `.env.local` | Secrets (Supabase keys, Razorpay) | Never commit, never share |
| `node_modules/`, `.next/`, `.open-next/`, `.wrangler/` | Generated caches/builds (gitignored) | Safe to regenerate; leave while dev server runs |

## Docs (root, intentionally)

- `WEBSITE_STATE.md` — canonical current state + checklist. Read first.
- `HANDOFF.md` — what to do next, in order.
- `DEPLOY.md` — Cloudflare deploy steps.
- `PAYMENTS.md` — Razorpay setup and packs.
- `COLLAB.md` — historical two-agent coordination log (reference only).
- `AGENTS.md` / `CLAUDE.md` — identical agent instructions for different tools.

## Run

```powershell
npm run dev        # local dev server
npm run typecheck  # tsc --noEmit — must pass before handing off
npm run build      # production build
npm run deploy     # Cloudflare via OpenNext (see DEPLOY.md)
```

## Importing papers (when new PDFs arrive)

```powershell
python -X utf8 -u scripts/slice_examgoal_fast.py --pilot --force   # one paper check
python -X utf8 -u scripts/slice_examgoal_fast.py                   # full batch
```

The slicer renders each question as a white card PNG, attaches answers from the
PDF answer key (legacy CSV only as a shape-checked fallback), folds
“Out of syllabus” questions into the preceding subject
(`is_out_of_syllabus` still flags them), and seeds `questions.card_image_url`.
Questions with no usable answer anywhere stay unchecked — never served, never scored.

## Cleanup rules

- Scratch/probe scripts and QA renders go in `tmp/` (gitignored) — never in `src/` or `public/`.
- No `*.bak` / `*.pre-*` copies next to canonical CSVs; they are gitignored.
- Deleting caches (`node_modules`, `.next`) is safe only with the dev server stopped;
  they rebuild on next `npm run dev`.
- Nothing under `public/` or `data/question-cards/` is disposable: the live site serves it.
