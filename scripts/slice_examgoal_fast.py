#!/usr/bin/env python3
"""CPU-only ExamGOAL question-card slicer (PyMuPDF + Pillow, no OCR / no LLM).

For every ExamGOAL JEE Main PDF (2019-2026) this script:
  1. tracks Q1..Q90 across the whole document as one continuous sequence,
  2. crops each question block (x 35..560, y Qn-4 .. next Qn/subject-heading-4,
     clamped to the footer boundary 755) at 200 DPI,
  3. stitches cross-page questions vertically into one seamless PNG,
  4. turns watermark pixels (all RGB > 210) pure white,
  5. classifies MCQ vs NUMERICAL from the printed question header, with an
     (A)/(B) fallback, checking every page slice so split MCQs stay MCQs,
  6. parses the answer key from doc[-2] (global 1..N numbering) and validates
     it against data/pyq_questions.csv,
  7. writes public/question-cards/<slug>/q_<n>.png + a manifest in
     data/question-cards/<slug>.json, and
  8. upserts every question into Supabase (preserving existing topic mapping).

The 5 shifts already imported from temp_jee_repo are skipped by default.

Usage (run from the project root):
  python -X utf8 scripts/slice_examgoal_fast.py --pilot
  python -X utf8 scripts/slice_examgoal_fast.py --years 2019
  python -X utf8 scripts/slice_examgoal_fast.py                  # all remaining
  python -X utf8 scripts/slice_examgoal_fast.py --dry-run
  python -X utf8 scripts/slice_examgoal_fast.py --force --skip-seed
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import shutil
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

try:
    import pymupdf as fitz  # PyMuPDF >= 1.24
except ImportError:  # pragma: no cover - old builds
    import fitz  # type: ignore

import numpy as np
import requests
from PIL import Image

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path(__file__).resolve().parents[1]
PDF_ROOT_DEFAULT = Path(
    r"C:\Users\jaind\OneDrive\Desktop\CLAUDE FREE\jee-practice-razorpay-stage"
    r"\data\community-papers\examgoal"
)
CARD_ROOT = ROOT / "public" / "question-cards"
MANIFEST_DIR = ROOT / "data" / "question-cards"
STATUS_PATH = MANIFEST_DIR / "batch-status.json"
CSV_PATH = ROOT / "data" / "pyq_questions.csv"

DPI = 200
X0, X1 = 35.0, 510.0   # content column; 510 also excludes the QR / "Open solution" rail
TOP_Y = 65.0
BOTTOM_Y = 755.0
MARKER_DROP = 4.0
WATERMARK_MIN = 210

PILOT_SLUG = "jee-main-2019-online-8th-april-morning-slot"

MONTH_IDX = {
    m: i
    for i, m in enumerate(
        ["january", "february", "march", "april", "may", "june", "july",
         "august", "september", "october", "november", "december"]
    )
}
FILENAME_RE = re.compile(
    r"^jee-main-(\d{4})-online-(\d+)(?:st|nd|rd|th)-([a-z]+)-(morning|evening)-(?:shift|slot)$"
)

# (year, month_idx0, day, shift_num) already imported via temp_jee_repo.
SKIP_TEMPJEE = {
    (2025, 0, 22, 1), (2025, 0, 22, 2),
    (2026, 3, 2, 1), (2026, 3, 2, 2), (2026, 3, 4, 1),
}

SECTIONS = ("Chemistry", "Mathematics", "Physics", "Out of syllabus")
QMARK_RE = re.compile(r"^Q(\d{1,2})\.$")
# Answer key: one "<n>. <value>" per line. The value may be a single option, a
# multi-correct list ("B, D"), a number, or a range ("189494 to 189495").
AK_LINE_RE = re.compile(r"^\s*(\d{1,2})\.\s*(.+?)\s*$", re.M)
AK_LETTERS_RE = re.compile(r"^[ABCD](?:\s*,\s*[ABCD])*$", re.I)
AK_NUMBER_RE = re.compile(r"^-?\d+(?:\.\d+)?$")
AK_RANGE_RE = re.compile(r"^(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)$", re.I)
AK_OR_RE = re.compile(r"^(-?\d+(?:\.\d+)?)\s+or\s+(-?\d+(?:\.\d+)?)$", re.I)


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def parse_slug(slug: str):
    m = FILENAME_RE.match(slug)
    if not m:
        return None
    year, day, month_name, shift_word = int(m.group(1)), int(m.group(2)), m.group(3), m.group(4)
    return year, MONTH_IDX.get(month_name, 99), day, (1 if shift_word == "morning" else 2)


def year_shift_for(slug: str) -> str:
    return "PYQ: " + slug.replace("-", " ").title()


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
    if STATUS_PATH.exists():
        try:
            return json.loads(STATUS_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_status(status: dict) -> None:
    STATUS_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATUS_PATH.write_text(json.dumps(status, indent=2, ensure_ascii=False), encoding="utf-8")


# --------------------------------------------------------------------------- #
# PDF geometry                                                               #
# --------------------------------------------------------------------------- #
def page_lines(page):
    """Return [(y0, x0, y1, text)] for every text line on the page, top-to-bottom."""
    out = []
    # page.get_text("dict") re-runs a slow path in PyMuPDF (~0.9 s/page on these
    # ExamSIDE PDFs); building the textpage once and extracting the dict from it
    # is ~100x faster and returns the same structure.
    textpage = page.get_textpage()
    for block in textpage.extractDICT().get("blocks", []):
        if block.get("type") != 0:
            continue
        for line in block.get("lines", []):
            text = "".join(span.get("text", "") for span in line.get("spans", [])).strip()
            if not text:
                continue
            x0, y0, _x1, y1 = line["bbox"]
            out.append((y0, x0, y1, text))
    out.sort(key=lambda t: (round(t[0], 1), t[1]))
    return out


def collect_layout(doc):
    """Walk question pages and return ordered question starts + section headings.

    Layout item: {"kind": "q", "num": n, "page": i, "y": y0} or
                 {"kind": "h", "section": s, "page": i, "y": y0, "y1": y1}
    """
    items = []
    # pages 2..N-2 (1-indexed) are question pages; page N-1 is the answer key.
    for page_idx in range(1, max(1, doc.page_count - 2)):
        page = doc[page_idx]
        for y0, x0, y1, text in page_lines(page):
            if x0 >= 60:
                continue
            m = QMARK_RE.match(text)
            if m:
                items.append({"kind": "q", "num": int(m.group(1)), "page": page_idx, "y": y0})
            elif text in SECTIONS:
                items.append({"kind": "h", "section": text, "page": page_idx, "y": y0, "y1": y1})
    items.sort(key=lambda it: (it["page"], round(it["y"], 1)))
    return items


def build_questions(items):
    """Attach a section to every question and compute its crop parts."""
    questions = []
    section = ""
    for i, it in enumerate(items):
        if it["kind"] == "h":
            section = it["section"]
            continue
        n = it["num"]
        page = it["page"]
        y0 = it["y"]

        # Next question (any later page).
        nxt = next((x for x in items[i + 1:] if x["kind"] == "q"), None)
        # Separators on this page after this question: next Q, or a section heading.
        sep = None
        sep_kind = None
        for x in items[i + 1:]:
            if x["page"] != page or x["y"] <= y0 + 1:
                continue
            if x["kind"] in ("q", "h"):
                sep, sep_kind = x["y"], x["kind"]
                break

        # First slice: from the marker to the next Q/heading on this page, else footer.
        first_end = min(BOTTOM_Y, (sep if sep is not None else BOTTOM_Y) - MARKER_DROP)
        if first_end <= y0 + 10:
            first_end = min(BOTTOM_Y, y0 + 40)
        parts = [(page, fitz.Rect(X0, max(0.0, y0 - MARKER_DROP), X1, first_end))]

        # Cross-page continuation: only when this page ran to the footer and the
        # next question is on a later page (a heading above us means the section
        # ended here, not that this question continues).
        if nxt is not None and nxt["page"] > page and sep_kind != "h":
            next_page, next_y = nxt["page"], nxt["y"]
            for p in range(page + 1, next_page):
                parts.append((p, fitz.Rect(X0, TOP_Y, X1, BOTTOM_Y)))
            # Skip a section heading printed above the next question on its page.
            heading_bottom = 0.0
            for x in items:
                if x["kind"] == "h" and x["page"] == next_page and x["y"] < next_y:
                    heading_bottom = max(heading_bottom, x.get("y1", x["y"]))
            start_y = max(TOP_Y, heading_bottom + MARKER_DROP) if heading_bottom else TOP_Y
            end_y = max(start_y + 10, next_y - MARKER_DROP)
            parts.append((next_page, fitz.Rect(X0, start_y, X1, min(BOTTOM_Y, end_y))))

        questions.append({
            "num": n,
            "page": page,
            "page_end": parts[-1][0],
            "y": y0,
            "section": section or "",
            "parts": parts,
        })
    return questions


def detect_type(doc, parts):
    text = "\n".join(doc[p].get_text(clip=rect) for p, rect in parts)
    if re.search(r"\bNumerical\b", text, re.I):
        return "numerical"
    if re.search(r"\bMCQ\b", text, re.I):
        return "mcq"
    # Header missing: fall back to the options check across every stitched slice.
    if "(A)" in text and "(B)" in text:
        return "mcq"
    return "numerical"


def normalize_answer(value: str) -> str:
    v = value.strip()
    if not v:
        return ""
    if AK_LETTERS_RE.fullmatch(v):
        return ", ".join(part.strip().upper() for part in v.split(","))
    m = AK_RANGE_RE.fullmatch(v)
    if m:
        return f"{m.group(1)} to {m.group(2)}"
    m = AK_OR_RE.fullmatch(v)
    if m:
        return f"{m.group(1)} or {m.group(2)}"
    if AK_NUMBER_RE.fullmatch(v):
        return v
    return ""  # "Scan QR" and other non-answer text


def parse_answer_key(doc):
    if doc.page_count < 2:
        return {}
    raw = doc[-2].get_text()
    raw = raw.replace("\u2212", "-").replace("\u2013", "-").replace("\u2014", "-")
    answers = {}
    for num, value in AK_LINE_RE.findall(raw):
        n = int(num)
        if n in answers:
            continue
        ans = normalize_answer(value)
        if ans:
            answers[n] = ans
    return answers


# --------------------------------------------------------------------------- #
# Rendering                                                                  #
# --------------------------------------------------------------------------- #
def render_question(doc, parts) -> Image.Image:
    slices = []
    for page_idx, rect in parts:
        pix = doc[page_idx].get_pixmap(
            clip=rect, dpi=DPI, colorspace=fitz.csRGB, alpha=False
        )
        slices.append(Image.frombytes("RGB", (pix.width, pix.height), pix.samples))
    if len(slices) == 1:
        img = slices[0]
    else:
        width = max(s.width for s in slices)
        height = sum(s.height for s in slices)
        img = Image.new("RGB", (width, height), (255, 255, 255))
        y = 0
        for s in slices:
            img.paste(s, (0, y))
            y += s.height
    return trim_vertical(clean_watermark(img))


def clean_watermark(img: Image.Image) -> Image.Image:
    arr = np.array(img)
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    # 1) the faint grey/white wash (all channels above the threshold)
    near_white = (r > WATERMARK_MIN) & (g > WATERMARK_MIN) & (b > WATERMARK_MIN)
    # 2) ExamSIDE's pale-cyan watermark (~189,237,255): light, blue-dominant,
    #    but too saturated for the all-channels rule above.
    light_cyan = (b > 235) & (g > 225) & (r > 160) & ((b - r) > 25) & ((g - r) > 20)
    arr[near_white | light_cyan] = 255
    return Image.fromarray(arr)


def trim_vertical(img: Image.Image, pad: int = 8) -> Image.Image:
    """Drop blank top/bottom margins (keeps the full content width aligned)."""
    arr = np.array(img)
    ink = arr.min(axis=2) < 245
    rows = np.where(ink.any(axis=1))[0]
    if rows.size == 0:
        return img
    top = max(0, int(rows[0]) - pad)
    bottom = min(arr.shape[0], int(rows[-1]) + 1 + pad)
    return img.crop((0, top, img.width, bottom))


# --------------------------------------------------------------------------- #
# Supabase REST seeding                                                      #
# --------------------------------------------------------------------------- #
def load_env() -> None:
    env_path = ROOT / ".env.local"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        t = line.strip()
        if not t or t.startswith("#") or "=" not in t:
            continue
        k, v = t.split("=", 1)
        k, v = k.strip(), v.strip()
        if (v.startswith('"') and v.endswith('"')) or (v.startswith("'") and v.endswith("'")):
            v = v[1:-1]
        os.environ.setdefault(k, v)


class SupabaseRest:
    def __init__(self):
        url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        if not url or not key:
            raise RuntimeError("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
        self.base = url.rstrip("/") + "/rest/v1"
        self.headers = {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        }
        self.has_card_column = False
        self._subjects = {}
        self._general_topics = {}

    def _req(self, method: str, table: str, *, params=None, json_body=None, prefer=None):
        headers = dict(self.headers)
        if prefer:
            headers["Prefer"] = prefer
        resp = requests.request(
            method, f"{self.base}/{table}",
            params=params, json=json_body, headers=headers, timeout=60,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"{method} {table} -> {resp.status_code}: {resp.text[:500]}")
        if not resp.text:
            return None
        try:
            return resp.json()
        except Exception:
            return resp.text

    def probe_card_column(self) -> bool:
        try:
            self._req("GET", "questions", params={"select": "card_image_url", "limit": 1})
            self.has_card_column = True
        except RuntimeError as exc:
            if "card_image_url" in str(exc) or "42703" in str(exc):
                self.has_card_column = False
            else:
                raise
        return self.has_card_column

    def _subject(self, name: str):
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("&", "and")).strip("-")
        if slug in self._subjects:
            return self._subjects[slug]
        rows = self._req("GET", "subjects", params={"select": "id", "slug": f"eq.{slug}", "limit": 1}) or []
        if rows:
            sid = rows[0]["id"]
        else:
            order = {"physics": 1, "chemistry": 2, "mathematics": 3}.get(slug, 4)
            created = self._req(
                "POST", "subjects",
                json_body=[{"slug": slug, "name": name, "description": "", "display_order": order}],
                prefer="return=representation",
            )
            sid = created[0]["id"]
        self._subjects[slug] = sid
        return sid

    def _general_topic(self, subject_name: str):
        name = "Out of syllabus" if subject_name == "Out of syllabus" else subject_name
        if name in self._general_topics:
            return self._general_topics[name]
        sid = self._subject(name)
        units = self._req(
            "GET", "units",
            params={"select": "id", "subject_id": f"eq.{sid}", "slug": "eq.general", "limit": 1},
        ) or []
        if units:
            uid = units[0]["id"]
        else:
            last = self._req(
                "GET", "units",
                params={"select": "unit_number", "subject_id": f"eq.{sid}",
                        "order": "unit_number.desc", "limit": 1},
            ) or []
            unit_number = (last[0]["unit_number"] + 1) if last else 1
            created = self._req(
                "POST", "units",
                json_body=[{"subject_id": sid, "unit_number": unit_number, "slug": "general",
                            "name": "General", "section": "", "description": ""}],
                prefer="return=representation",
            )
            uid = created[0]["id"]
        topics = self._req(
            "GET", "topics",
            params={"select": "id", "unit_id": f"eq.{uid}", "slug": "eq.general", "limit": 1},
        ) or []
        if topics:
            tid = topics[0]["id"]
        else:
            created = self._req(
                "POST", "topics",
                json_body=[{"unit_id": uid, "slug": "general", "name": "General", "display_order": 1}],
                prefer="return=representation",
            )
            tid = created[0]["id"]
        self._general_topics[name] = tid
        return tid

    def upsert_questions(self, rows):
        # PostgREST requires every object in one request to have identical keys.
        groups: dict[frozenset, list] = {}
        for row in rows:
            groups.setdefault(frozenset(row.keys()), []).append(row)
        for group in groups.values():
            for start in range(0, len(group), 100):
                self._req(
                    "POST", "questions",
                    params={"on_conflict": "external_id"},
                    json_body=group[start:start + 100],
                    prefer="resolution=merge-duplicates,return=minimal",
                )


# --------------------------------------------------------------------------- #
# CSV cross-check                                                            #
# --------------------------------------------------------------------------- #
def load_csv_truth():
    truth = {}
    if not CSV_PATH.exists():
        return truth
    with open(CSV_PATH, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            ext = row.get("ID", "")
            if not ext.startswith("PYQ-"):
                continue
            try:
                num = int(ext.rsplit("-", 1)[1])
            except ValueError:
                continue
            slug = ext.rsplit("-", 1)[0][4:]
            truth[(slug, num)] = {
                "answer": (row.get("answer") or "").strip().upper(),
                "type": (row.get("type") or "").strip().lower(),
                "subject": (row.get("subject") or "").strip(),
            }
    return truth


# --------------------------------------------------------------------------- #
# Per-paper pipeline                                                         #
# --------------------------------------------------------------------------- #
def slice_paper(pdf: Path, db: SupabaseRest | None, csv_truth, *, force=False, skip_seed=False):
    slug = pdf.stem
    card_dir = CARD_ROOT / slug
    manifest_path = MANIFEST_DIR / f"{slug}.json"

    if card_dir.exists() and force:
        shutil.rmtree(card_dir, ignore_errors=True)
    card_dir.mkdir(parents=True, exist_ok=True)

    doc = fitz.open(pdf)
    items = collect_layout(doc)
    questions = build_questions(items)
    answers = parse_answer_key(doc)

    if not questions:
        raise RuntimeError("no Q markers found")

    nums = [q["num"] for q in questions]
    expected = max(nums) if nums else 0
    missing_markers = [n for n in range(1, expected + 1) if n not in nums]

    manifest_questions = []
    type_diffs = []
    answer_diffs = []
    missing_answers = []
    for q in questions:
        n = q["num"]
        q_type = detect_type(doc, q["parts"])
        card_name = f"q_{n}.png"
        card_path = card_dir / card_name
        img = render_question(doc, q["parts"])
        img.save(card_path, format="PNG", compress_level=6)

        parsed_answer = answers.get(n, "")
        truth = csv_truth.get((slug, n), {})
        answer = parsed_answer
        if not answer and truth.get("answer"):
            # "Scan QR" cells have no printed answer; the legacy CSV keeps the
            # upstream key. Use it only when its shape matches the PDF's type,
            # so an offset/corrupt CSV row can never be graded as an MCQ letter
            # on a numerical question (or the reverse).
            fallback = truth["answer"].strip()
            shape_ok = (
                q_type == "mcq" and AK_LETTERS_RE.fullmatch(fallback) is not None
            ) or (
                q_type == "numerical"
                and (bool(AK_NUMBER_RE.fullmatch(fallback)) or bool(AK_RANGE_RE.fullmatch(fallback)) or bool(AK_OR_RE.fullmatch(fallback)))
            )
            if shape_ok:
                answer = fallback
        if parsed_answer and truth.get("answer") and parsed_answer.lower() != truth["answer"].lower():
            answer_diffs.append((n, parsed_answer, truth["answer"]))
        if not answer:
            missing_answers.append(n)
        if truth.get("type") and truth["type"] in ("mcq", "numerical") and q_type != truth["type"]:
            type_diffs.append((n, q_type, truth["type"]))

        section = q["section"]
        manifest_questions.append({
            "q_num": n,
            "subject": section,
            "q_type": q_type,
            "correct_answer": answer,
            "card_image_file": card_name,
            "card_image_url": f"/question-cards/{slug}/{card_name}",
            "page_start": q["page"] + 1,
            "page_end": q["page_end"] + 1,
            "width": img.width,
            "height": img.height,
            "out_of_syllabus": section == "Out of syllabus",
            "answer_key_source": "pdf-text" if parsed_answer else ("csv-fallback" if answer else "missing"),
        })

    manifest = {
        "paper_slug": slug,
        "source_pdf": str(pdf),
        "year_shift": year_shift_for(slug),
        "generated_at": now(),
        "dpi": DPI,
        "answer_key_page": doc.page_count - 1,
        "questions": manifest_questions,
        "stats": {
            "questions": len(manifest_questions),
            "missing_markers": missing_markers,
            "missing_answers": missing_answers,
            "answer_mismatches_vs_csv": answer_diffs,
            "type_mismatches_vs_csv": type_diffs,
        },
    }
    MANIFEST_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    doc.close()

    seeded = False
    seed_note = "skipped"
    if not skip_seed:
        if db is None:
            db = SupabaseRest()
            db.probe_card_column()
        rows = []
        last_subject = None
        for m in manifest_questions:
            ext = f"PYQ-{slug}-{m['q_num']}"
            # Card rows are grouped by the section printed in the PDF, not by the
            # legacy CSV topic (which split every paper 30/30/30 and put many
            # questions in the wrong subject). The slicer is the source of truth
            # for Physics / Chemistry / Mathematics here.
            #
            # "Out of syllabus" is a block of flagged questions, not a fourth
            # subject: keep the NTA-style three section tabs by folding it into
            # the section it follows. The is_out_of_syllabus flag still marks
            # those questions.
            subject = m["subject"] or "General"
            if subject == "Out of syllabus":
                subject = last_subject or "Physics"
            else:
                last_subject = subject
            topic_id = db._general_topic(subject)
            row = {
                "external_id": ext,
                "topic_id": topic_id,
                "year_shift": manifest["year_shift"],
                "q_type": m["q_type"],
                "question_text": "",
                "option_a": "",
                "option_b": "",
                "option_c": "",
                "option_d": "",
                "answer": m["correct_answer"],
                "checked": bool(m["correct_answer"]),
            }
            if db.has_card_column:
                row["card_image_url"] = m["card_image_url"]
                row["diagram_url"] = ""
            else:
                # Bridge until supabase/card_images.sql is run: the row already
                # renders diagram_url above the options, so cards work today.
                row["diagram_url"] = m["card_image_url"]
            if m["out_of_syllabus"]:
                row["is_out_of_syllabus"] = True
            rows.append(row)
        db.upsert_questions(rows)
        seeded = True
        seed_note = "ok" if db.has_card_column else "ok (diagram_url bridge; run supabase/card_images.sql then re-seed)"

    return {
        "slug": slug,
        "questions": len(manifest_questions),
        "seeded": seeded,
        "seed_note": seed_note,
        "missing_markers": missing_markers,
        "missing_answers": missing_answers,
        "answer_mismatches": answer_diffs,
        "type_mismatches": type_diffs,
    }


def manifest_complete(slug: str) -> bool:
    path = MANIFEST_DIR / f"{slug}.json"
    if not path.exists():
        return False
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return False
    qs = data.get("questions", [])
    if not qs:
        return False
    for q in qs:
        if not (CARD_ROOT / slug / q["card_image_file"]).exists():
            return False
    return True


def fmt_secs(seconds: float) -> str:
    if seconds < 90:
        return f"{seconds:.0f}s"
    if seconds < 5400:
        return f"{seconds / 60:.1f} min"
    return f"{seconds / 3600:.1f} h"


def main() -> int:
    ap = argparse.ArgumentParser(description="CPU question-card slicer + seeder for ExamGOAL PDFs")
    ap.add_argument("--pdf-root", default=str(PDF_ROOT_DEFAULT))
    ap.add_argument("--years", default="", help="Comma list, e.g. 2019,2020 (default: all)")
    ap.add_argument("--limit", type=int, default=0, help="Process at most N papers")
    ap.add_argument("--pilot", action="store_true", help=f"Only {PILOT_SLUG}")
    ap.add_argument("--dry-run", action="store_true", help="Print the plan, do not slice/seed")
    ap.add_argument("--skip-seed", action="store_true", help="Slice cards + manifests only")
    ap.add_argument("--force", action="store_true", help="Re-slice even if a complete manifest exists")
    ap.add_argument("--include-skipped", action="store_true", help="Also process the 5 tempjee-imported shifts")
    args = ap.parse_args()

    years = {int(y) for y in args.years.split(",") if y.strip()}
    items = inventory(Path(args.pdf_root))
    plan = []
    for key, pdf in items:
        if args.pilot and pdf.stem != PILOT_SLUG:
            continue
        if years and key[0] not in years:
            continue
        plan.append((key, pdf, key in SKIP_TEMPJEE and not args.include_skipped))
    if args.limit:
        plan = plan[:args.limit]

    print(
        f"Card plan: {len(plan)} papers "
        f"({sum(1 for _, _, s in plan if s)} skipped as already-imported tempjee shifts), "
        f"pdf_root={args.pdf_root}",
        flush=True,
    )
    if args.dry_run:
        for _key, pdf, skipped in plan:
            print(f"  {'SKIP ' if skipped else 'RUN  '} {pdf.stem}", flush=True)
        return 0

    csv_truth = load_csv_truth()
    status = load_status()
    db = None
    if not args.skip_seed:
        load_env()
        db = SupabaseRest()
        has_col = db.probe_card_column()
        print(f"Supabase ready: card_image_url column = {'present' if has_col else 'MISSING (diagram_url bridge)'}", flush=True)

    started = time.time()
    done = failed = skipped_done = 0
    for idx, (_key, pdf, skipped) in enumerate(plan, start=1):
        slug = pdf.stem
        stamp = f"[{idx}/{len(plan)} {slug}]"
        if skipped:
            status[slug] = {"state": "skipped-tempjee", "at": now()}
            save_status(status)
            print(f"{stamp} SKIP (already imported via tempjee)", flush=True)
            continue
        if manifest_complete(slug) and not args.force:
            entry = status.get(slug, {})
            entry.update({"state": "done" if args.skip_seed else "seeded", "at": now()})
            status[slug] = entry
            save_status(status)
            print(f"{stamp} already sliced; skipping", flush=True)
            skipped_done += 1
            continue

        try:
            t0 = time.time()
            result = slice_paper(pdf, db, csv_truth, force=args.force, skip_seed=args.skip_seed)
            elapsed = time.time() - t0
            status[slug] = {
                "state": "extracted-not-seeded" if args.skip_seed else "seeded",
                "questions": result["questions"],
                "missing_answers": result["missing_answers"],
                "missing_markers": result["missing_markers"],
                "answer_mismatches": len(result["answer_mismatches"]),
                "type_mismatches": len(result["type_mismatches"]),
                "seconds": round(elapsed, 1),
                "seed": result["seed_note"],
                "at": now(),
            }
            save_status(status)
            done += 1
            warnings = []
            if result["missing_markers"]:
                warnings.append(f"missing Q markers {result['missing_markers'][:8]}")
            if result["missing_answers"]:
                warnings.append(f"missing answers {result['missing_answers'][:8]}")
            if result["answer_mismatches"]:
                warnings.append(f"{len(result['answer_mismatches'])} answer diffs vs CSV")
            if result["type_mismatches"]:
                warnings.append(f"{len(result['type_mismatches'])} type diffs vs CSV")
            warn = (" | WARN " + "; ".join(warnings)) if warnings else ""
            elapsed_all = time.time() - started
            pace = elapsed_all / max(done, 1)
            eta = pace * (len(plan) - idx)
            print(
                f"{stamp} {result['questions']} cards in {elapsed:.1f}s, seed={result['seed_note']} "
                f"| ETA {fmt_secs(eta)}{warn}",
                flush=True,
            )
            if result["answer_mismatches"]:
                print(f"    answer diffs: {result['answer_mismatches'][:10]}", flush=True)
            if result["type_mismatches"]:
                print(f"    type diffs: {result['type_mismatches'][:10]}", flush=True)
        except Exception as exc:
            failed += 1
            status[slug] = {"state": "failed", "error": str(exc)[:500], "at": now()}
            save_status(status)
            print(f"{stamp} FAILED: {exc}", flush=True)

    print(
        f"Card pass complete: {done} done, {skipped_done} already sliced, {failed} failed. "
        f"Total {fmt_secs(time.time() - started)}. Status: {STATUS_PATH}",
        flush=True,
    )
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
