"""Extract plain text for every question card straight from the source PDFs.

The card PNGs are crops of ExamGOAL PDFs that already have a text layer, so the
same crop rectangles the slicer used can give us the question text back — no OCR.
Output: data/card-text/<paper-slug>.json

Usage: python scripts/extract_card_text.py [--limit N] [--slug SLUG]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import slice_examgoal_fast as slicer  # noqa: E402

try:
    import pymupdf as fitz
except ImportError:  # pragma: no cover
    import fitz  # type: ignore

OUT_DIR = slicer.ROOT / "data" / "card-text"


def clean(text: str) -> str:
    lines = [ln.rstrip() for ln in text.replace("\u00a0", " ").splitlines()]
    # Drop the "Q12." marker and the type banner: they are added by the PDF template.
    out = []
    for ln in lines:
        s = ln.strip()
        if not s:
            continue
        if slicer.QMARK_RE.match(s):
            continue
        if s in ("MCQ (Single Correct Answer)", "MCQ (Multiple Correct Answer)",
                 "Numerical", "Single Correct Answer", "Multiple Correct Answer"):
            continue
        out.append(s)
    return "\n".join(out).strip()


def extract(pdf: Path, manifest: dict) -> dict:
    doc = fitz.open(pdf)
    items = slicer.collect_layout(doc)
    built = {q["num"]: q for q in slicer.build_questions(items)}
    questions = []
    for meta in manifest.get("questions", []):
        n = meta.get("q_num")
        q = built.get(n)
        text = ""
        if q:
            text = clean("\n".join(doc[p].get_text(clip=rect) for p, rect in q["parts"]))
        questions.append({
            "q_num": n,
            "subject": meta.get("subject", ""),
            "section": (q or {}).get("section", ""),
            "q_type": meta.get("q_type", ""),
            "text": text,
        })
    doc.close()
    return {
        "paper_slug": manifest.get("paper_slug"),
        "year_shift": manifest.get("year_shift"),
        "source_pdf": str(pdf),
        "questions": questions,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--slug", default="")
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifests = [
        p for p in sorted(slicer.MANIFEST_DIR.glob("*.json"))
        if p.name != "batch-status.json"
    ]
    if args.slug:
        manifests = [p for p in manifests if p.stem == args.slug]

    done = skipped = 0
    for path in manifests:
        if args.limit and done >= args.limit:
            break
        out_path = OUT_DIR / path.name
        if out_path.exists():
            skipped += 1
            continue
        manifest = json.loads(path.read_text(encoding="utf-8"))
        pdf = Path(manifest.get("source_pdf", ""))
        if not pdf.exists():
            print(f"[miss] {path.stem}: source pdf not found", flush=True)
            continue
        result = extract(pdf, manifest)
        with_text = sum(1 for q in result["questions"] if q["text"])
        out_path.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
        done += 1
        print(f"[ok] {path.stem}: {with_text}/{len(result['questions'])} with text", flush=True)

    print(f"done={done} skipped={skipped} out={OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
