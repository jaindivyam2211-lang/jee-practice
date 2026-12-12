#!/usr/bin/env python3
"""Progress status bar for the ExamGOAL batch import.

Reads data/parsed_pdfs/batch-status.json + checkpoint JSONs and prints:
  pilot progress, batch seeded count, and ETA based on measured extraction times.

Usage:  python scripts/batch_status.py
"""
import csv
import json
import sys
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path.cwd()
STATUS = ROOT / "data" / "parsed_pdfs" / "batch-status.json"
INVENTORY = ROOT / "tmp" / "qa" / "batch-inventory.csv"
PILOT = "jee-main-2019-online-8th-april-morning-slot"
BAR_W = 38


def bar(done: int, total: int) -> str:
    if total <= 0:
        return "[" + " " * BAR_W + "]"
    filled = round(BAR_W * min(done, total) / total)
    return "[" + "#" * filled + "-" * (BAR_W - filled) + "]"


def fmt_dur(seconds: float) -> str:
    if seconds < 0:
        return "unknown"
    if seconds < 90:
        return f"{seconds:.0f}s"
    if seconds < 5400:
        return f"{seconds / 60:.1f} min"
    if seconds < 172800:
        return f"{seconds / 3600:.1f} h"
    return f"{seconds / 86400:.1f} days"


def main() -> int:
    status = {}
    if STATUS.exists():
        try:
            status = json.loads(STATUS.read_text(encoding="utf-8"))
        except Exception:
            status = {}

    total_process = 159  # from tmp/qa/batch-inventory.csv (159 process + 5 skip)
    if INVENTORY.exists():
        with open(INVENTORY, newline="", encoding="utf-8") as f:
            total_process = sum(1 for r in csv.DictReader(f) if r.get("status") == "process")

    seeded = [s for s, v in status.items() if v.get("state") == "seeded"]
    extracted = [s for s, v in status.items() if v.get("state") in ("extracted", "extracted-not-seeded")]
    failed = [s for s, v in status.items() if v.get("state") in ("failed", "seed-failed")]
    skipped = [s for s, v in status.items() if v.get("state") == "skipped-tempjee"]
    done_n = len(seeded) + len(extracted)

    # Pilot progress from its checkpoint JSON (questions extracted so far / 90).
    pilot_done = 0
    pilot_path = ROOT / "data" / "parsed_pdfs" / f"{PILOT}.json"
    if pilot_path.exists():
        try:
            pilot_done = len(json.loads(pilot_path.read_text(encoding="utf-8")).get("questions", []))
        except Exception:
            pilot_done = 0
    pilot_pct = 100.0 * pilot_done / 90

    # ETA from measured per-paper extraction times (fallback: pilot run-1 pace).
    times = [v["extract_seconds"] for v in status.values() if isinstance(v.get("extract_seconds"), (int, float))]
    per_paper = sum(times) / len(times) if times else 1100  # pilot run 1: 1103s
    remaining = max(total_process - done_n, 0)
    batch_eta = remaining * per_paper
    pilot_eta = max(90 - pilot_done, 0) * (per_paper / 90) if pilot_done < 90 else 0

    print("ExamGOAL batch import — status")
    print("=" * 64)
    print(f"Pilot  {bar(pilot_done, 90)} {pilot_done}/90 questions ({pilot_pct:.0f}%)  ETA ~{fmt_dur(pilot_eta)}")
    print(f"Batch  {bar(done_n, total_process)} {done_n}/{total_process} papers extracted-or-seeded ({100.0 * done_n / max(total_process,1):.1f}%)")
    print(f"  seeded: {len(seeded)}   extracted-not-seeded: {len(extracted)}   failed: {len(failed)}   skipped(tempjee): {len(skipped)}")
    print(f"  pace: ~{fmt_dur(per_paper)}/paper (measured on local Ollama, includes completeness retries)")
    print(f"  ETA remaining batch: ~{fmt_dur(batch_eta)} of continuous runtime (resumable anytime)")
    if failed:
        print("  failed papers:", ", ".join(failed[:10]))
    print("=" * 64)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
