#!/usr/bin/env python3
"""Resumable batch import of ExamGOAL JEE Main PDFs (2019-2026) via local Ollama vision.

Pipeline per PDF (see scripts/extract_examgoal_ollama.py for the vision core):
  fitz diagram crops -> public/question-images/<slug>/
  200-DPI page renders -> qwen2.5vl:7b (local Ollama) -> LaTeX JSON
  answer-key page -> correct_answer attached
  checkpoint: data/parsed_pdfs/<slug>.json (written per page by the extractor)
  seed: npx tsx scripts/seed-examgoal-json.ts data/parsed_pdfs/<slug>.json (upsert)

Resume semantics:
- If data/parsed_pdfs/<slug>.json exists AND is complete (>=75 questions, every
  correct_answer present), Ollama extraction is skipped and the paper goes
  straight to seeding (unless already seeded, tracked in batch-status.json).
- The 5 shifts already imported from temp_jee_repo are SKIPPED by default so a
  shift never appears twice with different text:
  2025 Jan 22 S1/S2, 2026 Apr 2 S1/S2, 2026 Apr 4 S1.

Usage:
  python scripts/batch_import_examgoal.py --dry-run
  python scripts/batch_import_examgoal.py --pilot --skip-seed
  python scripts/batch_import_examgoal.py --pilot            # resume: seed pilot
  python scripts/batch_import_examgoal.py --years 2019        # full year, resumable
  python scripts/batch_import_examgoal.py                     # everything remaining
"""

import argparse
import json
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(__file__).rsplit("\\", 1)[0] if "\\" in __file__ else str(Path(__file__).parent))
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

import extract_examgoal_ollama as ex  # noqa: E402
from openai import OpenAI  # noqa: E402

PDF_ROOT_DEFAULT = r"C:\Users\jaind\OneDrive\Desktop\CLAUDE FREE\jee-practice-razorpay-stage\data\community-papers\examgoal"
OUT_DIR = "data/parsed_pdfs"
STATUS_PATH = "data/parsed_pdfs/batch-status.json"
PILOT_SLUG = "jee-main-2019-online-8th-april-morning-slot"

MONTH_IDX = {m: i for i, m in enumerate(
    ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"])}
FILENAME_RE = re.compile(
    r"^jee-main-(\d{4})-online-(\d+)(?:st|nd|rd|th)-([a-z]+)-(morning|evening)-(?:shift|slot)$")

# (year, month_idx0, day, shift_num) already imported via temp_jee_repo seed.
SKIP_TEMPJEE = {
    (2025, 0, 22, 1), (2025, 0, 22, 2),
    (2026, 3, 2, 1), (2026, 3, 2, 2), (2026, 3, 4, 1),
}


def parse_slug(slug: str):
    m = FILENAME_RE.match(slug)
    if not m:
        return None
    year, day, month_name, shift_word = int(m.group(1)), int(m.group(2)), m.group(3), m.group(4)
    return year, MONTH_IDX.get(month_name, 99), day, (1 if shift_word == "morning" else 2)


def inventory(pdf_root: Path):
    items = []
    for pdf in sorted(pdf_root.rglob("*.pdf")):
        key = parse_slug(pdf.stem)
        if key is None:
            print(f"  [warn] unparsed filename: {pdf.name}", flush=True)
            continue
        items.append((key, pdf))
    items.sort(key=lambda t: t[0])
    return items


def load_status() -> dict:
    p = Path(STATUS_PATH)
    if p.exists():
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_status(status: dict) -> None:
    Path(STATUS_PATH).parent.mkdir(parents=True, exist_ok=True)
    Path(STATUS_PATH).write_text(json.dumps(status, indent=2, ensure_ascii=False), encoding="utf-8")


def json_complete(path: Path) -> tuple[bool, str]:
    """Checkpoint completeness: >=75 questions and every correct_answer present."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return False, f"unreadable ({exc})"
    qs = data.get("questions", [])
    if len(qs) < 75:
        return False, f"only {len(qs)} questions (partial checkpoint?)"
    missing = [q.get("q_num") for q in qs if not str(q.get("correct_answer") or "").strip()]
    if missing:
        return False, f"missing answers for Q{missing[:10]}"
    return True, f"{len(qs)} questions, all answered"


def seed_paper(slug: str) -> tuple[bool, str]:
    cmd = ["npx", "tsx", "scripts/seed-examgoal-json.ts", f"data/parsed_pdfs/{slug}.json"]
    if sys.platform.startswith("win"):
        cmd = ["cmd", "/c"] + cmd
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    tail = "\n".join((proc.stdout + proc.stderr).strip().splitlines()[-4:])
    return proc.returncode == 0, tail


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def main() -> int:
    ap = argparse.ArgumentParser(description="Resumable batch import of ExamGOAL PDFs via local Ollama vision")
    ap.add_argument("--pdf-root", default=PDF_ROOT_DEFAULT)
    ap.add_argument("--years", default="", help="Comma list, e.g. 2019,2020 (default: all)")
    ap.add_argument("--limit", type=int, default=0, help="Process at most N papers")
    ap.add_argument("--pilot", action="store_true", help=f"Only {PILOT_SLUG}")
    ap.add_argument("--dry-run", action="store_true", help="Print inventory/skip plan only")
    ap.add_argument("--skip-seed", action="store_true", help="Extract only, do not seed")
    ap.add_argument("--force", action="store_true", help="Re-extract even if checkpoint JSON exists")
    ap.add_argument("--include-skipped", action="store_true", help="Also process the 5 tempjee-imported shifts")
    ap.add_argument("--model", default="qwen2.5vl:7b")
    ap.add_argument("--base-url", default="http://localhost:11434/v1")
    args = ap.parse_args()

    years = {int(y) for y in args.years.split(",") if y.strip()}
    items = inventory(Path(args.pdf_root))
    plan = []
    for key, pdf in items:
        if args.pilot and pdf.stem != PILOT_SLUG:
            continue
        if years and key[0] not in years:
            continue
        skipped = key in SKIP_TEMPJEE and not args.include_skipped
        plan.append((key, pdf, skipped))
    if args.limit:
        plan = plan[: args.limit]

    n_skip = sum(1 for _, _, s in plan if s)
    print(f"Batch plan: {len(plan)} papers ({n_skip} skipped as already-imported tempjee shifts), "
          f"pdf_root={args.pdf_root}", flush=True)
    if args.dry_run:
        for key, pdf, skipped in plan:
            print(f"  {'SKIP ' if skipped else 'RUN  '} {pdf.stem}", flush=True)
        return 0

    Path(OUT_DIR).mkdir(parents=True, exist_ok=True)
    client = OpenAI(base_url=args.base_url, api_key="ollama", timeout=60)
    try:
        models = [m.id for m in client.models.list().data]
    except Exception as exc:
        print(f"Ollama not reachable at {args.base_url} ({exc}). Start it with `ollama serve`.", flush=True)
        return 1
    if args.model not in models:
        print(f"Model {args.model} not pulled. Run: ollama pull {args.model}", flush=True)
        return 1

    extract_args = SimpleNamespace(
        out_dir=OUT_DIR, img_root="public/question-images", dpi=200,
        model=args.model, base_url=args.base_url, limit_pages=0,
    )
    status = load_status()
    done = failed = 0
    for idx, (key, pdf, skipped) in enumerate(plan, start=1):
        slug = pdf.stem
        stamp = f"[{idx}/{len(plan)} {slug} {now()}]"
        if skipped:
            status[slug] = {"state": "skipped-tempjee", "at": now()}
            print(f"{stamp} SKIP (already imported via tempjee)", flush=True)
            continue
        json_path = Path(OUT_DIR) / f"{slug}.json"
        entry = status.get(slug, {})
        try:
            complete, why = (False, "no checkpoint") if not json_path.exists() else json_complete(json_path)
            if complete and not args.force:
                print(f"{stamp} resume: checkpoint complete ({why}); skipping Ollama", flush=True)
            else:
                if json_path.exists() and not args.force:
                    print(f"{stamp} checkpoint incomplete ({why}); re-extracting", flush=True)
                t0 = time.time()
                paper = ex.extract_pdf(pdf, extract_args, client)
                entry.update({"state": "extracted", "questions": len(paper.questions),
                              "extract_seconds": round(time.time() - t0), "at": now()})
                print(f"{stamp} extracted {len(paper.questions)} questions in {round(time.time() - t0)}s", flush=True)
            if args.skip_seed:
                entry["state"] = "extracted-not-seeded"
            elif entry.get("state") == "seeded" and not args.force:
                print(f"{stamp} already seeded; nothing to do", flush=True)
            else:
                ok, tail = seed_paper(slug)
                entry.update({"state": "seeded" if ok else "seed-failed", "seed_tail": tail[-500:], "at": now()})
                print(f"{stamp} seed {'OK' if ok else 'FAILED'}: {tail}", flush=True)
                if not ok:
                    failed += 1
                    status[slug] = entry
                    save_status(status)
                    continue
            done += 1
        except Exception as exc:
            entry.update({"state": "failed", "error": str(exc)[:500], "at": now()})
            failed += 1
            print(f"{stamp} FAILED: {exc}", flush=True)
        status[slug] = entry
        save_status(status)
    print(f"Batch pass complete: {done} done, {failed} failed/skipped-seed-failures. Status: {STATUS_PATH}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
