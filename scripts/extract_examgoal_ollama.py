#!/usr/bin/env python3
"""Hybrid PyMuPDF + local Ollama (qwen2.5vl:7b) extractor for ExamGOAL JEE PDFs.

Replaces the old raw-text extractor: each question page is rendered at 200 DPI
and transcribed by a local vision model into strict JSON with inline LaTeX
($...$), while embedded diagrams/option images are cropped directly from the
PDF with fitz and mapped top-to-bottom onto questions/options.

Zero external API keys: talks to Ollama's OpenAI-compatible endpoint at
http://localhost:11434/v1 with api_key="ollama".

Usage:
    python scripts/extract_examgoal_ollama.py <pdf> [<pdf> ...]
    python scripts/extract_examgoal_ollama.py --limit-pages 2 <pdf>   # smoke test

Outputs:
    data/examgoal-ollama/<paper_slug>.json      (questions + answer key attached)
    public/question-images/<paper_slug>/*.png   (cropped diagrams / option images)

Then seed with:  npm run seed:ollama -- data/examgoal-ollama/<paper_slug>.json
"""

import argparse
import base64
import json
import re
import shutil
import sys
import urllib.request
import warnings
from pathlib import Path

warnings.filterwarnings("ignore", message=".*fitz.*deprecated.*")

import fitz  # PyMuPDF
from openai import OpenAI
from pydantic import BaseModel, Field

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

SUBJECTS = ("Chemistry", "Mathematics", "Physics")
SUBJECT_ALIASES = {"maths": "Mathematics", "math": "Mathematics"}


def norm_subject(raw: str) -> str:
    s = (raw or "").strip().lower()
    if s in SUBJECT_ALIASES:
        return SUBJECT_ALIASES[s]
    for name in SUBJECTS:
        if s == name.lower():
            return name
    return (raw or "").strip().title()


# --------------------------------------------------------------------------- #
# Output schema (strict JSON the vision model must return per page)          #
# --------------------------------------------------------------------------- #
class OptionOut(BaseModel):
    label: str
    text_latex: str = ""
    has_image: bool = False
    image_file: str = ""


class QuestionOut(BaseModel):
    q_num: int
    subject: str
    q_type: str = "MCQ"  # MCQ | NUMERICAL
    out_of_syllabus: bool = False
    question_latex: str
    has_diagram: bool = False
    diagram_file: str = ""
    options: list[OptionOut] = Field(default_factory=list)
    correct_answer: str = ""


class PaperOut(BaseModel):
    paper_slug: str
    source_pdf: str
    year_shift: str
    questions: list[QuestionOut] = Field(default_factory=list)
    answer_key_source: str = ""  # "ollama-vision" | "pdf-text-fallback" | "ollama-vision+text-fallback"


# --------------------------------------------------------------------------- #
# Page classification: skip cover (p1) and trailing promo after answer key   #
# --------------------------------------------------------------------------- #
ANSWER_ENTRY_RE = re.compile(r"\b\d{1,3}\.\s*(?:[A-D]|\d+(?:\.\d+)?)\b")
QNUM_RE = re.compile(r"\bQ(\d{1,3})\s*\.")
SUBJECT_HEADING_RE = re.compile(r"·\s*(Chemistry|Mathematics|Maths|Physics)\b")
SECTION_RE = re.compile(r"\b(22|25|30)\s*questions\b")


def answer_entries(text: str) -> int:
    return len(ANSWER_ENTRY_RE.findall(text))


def find_answer_key_page(doc: fitz.Document) -> int:
    """First page (after the cover) headed 'Answer Key' with a real key table."""
    for idx in range(1, len(doc)):
        text = doc[idx].get_text()
        if "Answer Key" in text and answer_entries(text) >= 10:
            return idx
    raise ValueError("Answer Key page not found (no page with heading + entries)")


def answer_key_pages(doc: fitz.Document, start: int) -> list[int]:
    """Answer-key pages from `start` until the trailing promo page (0 entries)."""
    pages = []
    for idx in range(start, len(doc)):
        if answer_entries(doc[idx].get_text()) >= 5 or "Answer Key" in doc[idx].get_text():
            pages.append(idx)
        elif pages:
            break
    return pages


def page_qnums(text: str) -> list[int]:
    seen: list[int] = []
    for m in QNUM_RE.findall(text):
        n = int(m)
        if n not in seen:
            seen.append(n)
    return seen


def subjects_on_page(text: str) -> list[str]:
    return [norm_subject(s) for s in SUBJECT_HEADING_RE.findall(text)]


# --------------------------------------------------------------------------- #
# Diagram extraction (embedded images cropped at 200 DPI, top-to-bottom)     #
# --------------------------------------------------------------------------- #
def extract_page_images(doc, page: fitz.Page, page_idx: int, outdir: Path) -> list[Path]:
    """Save embedded diagrams (width>100, height>50 px, 60<y0<760 pt) sorted by y0."""
    found: list[tuple[float, float, Path]] = []
    counter = 0
    for img in page.get_images(full=True):
        xref, width, height = img[0], img[2], img[3]
        if width <= 100 or height <= 50:
            continue
        for rect in page.get_image_rects(xref):
            if not (60 < rect.y0 < 760):  # skip headers/QR/footer logos
                continue
            counter += 1
            path = outdir / f"p{page_idx + 1}-img{counter}.png"
            pix = page.get_pixmap(dpi=200, clip=fitz.Rect(rect))
            pix.save(str(path))
            found.append((rect.y0, rect.x0, path))
    found.sort(key=lambda t: (t[0], t[1]))
    return [p for _, _, p in found]


def assign_images(questions: list[QuestionOut], images: list[Path], imgdir: Path) -> list[Path]:
    """Map images top-to-bottom (reading order) onto has_diagram / has_image slots.

    Assigned files are renamed to q<q_num>-diagram.png / q<q_num>-option-<L>.png.
    Returns the list of unassigned (leftover) images.
    """

    def rename(src: Path, name: str) -> str:
        dst = imgdir / name
        if dst.exists():
            dst = imgdir / (Path(name).stem + "-" + src.stem + Path(name).suffix)
        shutil.move(str(src), str(dst))
        return dst.name

    pool = list(images)
    for q in questions:
        if q.has_diagram and pool:
            q.diagram_file = rename(pool.pop(0), f"q{q.q_num}-diagram.png")
        for opt in q.options:
            if opt.has_image and pool:
                opt.image_file = rename(pool.pop(0), f"q{q.q_num}-option-{opt.label}.png")
    # Fallback pass: leftover crops go (in reading order) to options the model left
    # with empty text or hallucinated picture-as-LaTeX (now flagged has_image above).
    for q in questions:
        for opt in q.options:
            if pool and not opt.image_file and (opt.has_image or not opt.text_latex.strip()):
                opt.has_image = True
                opt.text_latex = ""
                opt.image_file = rename(pool.pop(0), f"q{q.q_num}-option-{opt.label}.png")
    # Degenerate-options pass: single question on the page whose 4 options all came
    # back with identical placeholder text (e.g. all "T") while >=4 crops remain -
    # those crops are the option pictures in reading order.
    if pool and len(questions) == 1:
        q = questions[0]
        texts = [o.text_latex.strip() for o in q.options]
        if len(q.options) == 4 and len(pool) >= 4 and len(set(texts)) == 1 and not any(o.image_file for o in q.options):
            print(f"    [warn] Q{q.q_num}: options all {texts[0]!r} with {len(pool)} crops left - assigning crops as option images")
            for opt in q.options:
                opt.has_image = True
                opt.text_latex = ""
                opt.image_file = rename(pool.pop(0), f"q{q.q_num}-option-{opt.label}.png")
    return pool


# --------------------------------------------------------------------------- #
# Vision calls (local Ollama, OpenAI-compatible)                             #
# --------------------------------------------------------------------------- #
PAGE_PROMPT = """You are transcribing ONE page of a JEE Main previous-year question paper (an ExamGOAL PDF page image).

STRICT RULES:
- Completely IGNORE the diagonal "ExamGOAL" background watermark, the "ExamGOAL PYQ PDF" header, footer/"Open solution" buttons, and any app promo text. Never copy them into the output.
- Transcribe EVERY question fully visible on this page, in top-to-bottom order. Expected question numbers on this page: {qnums}. The subject section in effect at the top of the page is {current_subject}; switch subject only where a new subject heading appears inline or as a section header.
- Write ALL chemical formulas, subscripts, superscripts, Greek letters, units and math equations as clean inline LaTeX inside $...$ (e.g. $H_2SO_4$, $\\Delta H = 77.2\\ \\text{{kJ mol}}^{{-1}}$, $\\alpha$, $\\Omega$). Never output the character \u25a1 and never output [formula].
- If an option is only a picture (chemical structure, reaction scheme, graph, circuit, or any figure), set its text_latex to "" and has_image to true. NEVER describe, draw or transcribe a picture option as LaTeX text/arrays - the cropped image file itself will be attached to that option. If the question stem contains a picture, set has_diagram to true.
- NEVER output \\includegraphics anywhere, and never copy watermark text (ExamGOAL, ExamSIDE.com, etc.) into any field.
- q_type: "MCQ" for multiple-choice (options A-D), "NUMERICAL" for integer/numerical-answer questions (options must be []).
- out_of_syllabus: true ONLY if the question is clearly outside the current JEE Main syllabus; otherwise false.
- option labels must be "A","B","C","D" in order. Preserve fractions, roots, integrals and chemical charges exactly as printed.

Return ONLY a JSON object (no markdown fences, no commentary):
{{"questions": [{{"q_num": 1, "subject": "Chemistry", "q_type": "MCQ", "out_of_syllabus": false, "question_latex": "...", "has_diagram": false, "options": [{{"label": "A", "text_latex": "...", "has_image": false}}]}}]}}"""

ANSWER_KEY_PROMPT = """This image is the ANSWER KEY page(s) of a JEE Main previous-year paper. It lists answers under subject headings (Chemistry / Mathematics / Physics / Out of syllabus). The printed numbers may run GLOBALLY continuous across headings (e.g. Chemistry 1-22, Mathematics 23-45, Physics 46-73) OR restart at 1 under each heading - preserve the numbers EXACTLY as printed either way, do not renumber.

Return ONLY a JSON object (no markdown fences, no commentary) with one section per printed heading, in printed order:
{"sections": [{"heading": "Chemistry", "entries": {"1": "D", "2": "C"}}, {"heading": "Mathematics", "entries": {"23": "B"}}]}
Answers are single letters (A-D) for MCQ or numbers for numerical questions. Transcribe every entry you can see; do not invent entries."""


def clean_model_text(s: str) -> tuple[str, int]:
    """Deterministic safety net: strip watermark debris / placeholder boxes."""
    removed = s.count("\u25a1") + s.count("[formula]")
    s = s.replace("\u25a1", "").replace("[formula]", "")
    s = s.replace("ExamGOAL", "").replace("Open solution", "")
    s = s.replace("ExamSIDE.com", "").replace("ExamSIDE", "")
    s = re.sub(r"\\includegraphics(\[[^\]]*\])?\{[^}]*\}", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s, removed


def call_json(client: OpenAI, model: str, prompt: str, image_b64: str, base_url: str = "") -> dict:
    """One vision call returning parsed JSON.

    Uses Ollama's native /api/chat (same local server, no key needed) because
    the OpenAI-compatible /v1 endpoint ignores `options.num_ctx` and defaults
    to a 4096-token context — too small for a 200-DPI page image + prompt +
    JSON output. Native API accepts format="json" and per-request options.
    """
    native = re.sub(r"/v1/?$", "/api/chat", base_url or "http://localhost:11434/v1")
    payload = {
        "model": model,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0, "num_ctx": 16384, "num_predict": 6144},
        "messages": [{"role": "user", "content": prompt, "images": [image_b64]}],
    }
    req = urllib.request.Request(
        native,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=900) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    content = (data.get("message") or {}).get("content") or ""
    content = re.sub(r"^```(?:json)?|```$", "", content.strip(), flags=re.M).strip()
    return json.loads(content)


def parse_page_questions(raw: dict) -> list[QuestionOut]:
    out: list[QuestionOut] = []
    removed_boxes = 0
    for item in raw.get("questions", []):
        q = QuestionOut.model_validate(item)
        q.subject = norm_subject(q.subject)
        q.q_type = "NUMERICAL" if str(q.q_type).upper().startswith("NUM") else "MCQ"
        q.question_latex, r1 = clean_model_text(q.question_latex)
        removed_boxes += r1
        for opt in q.options:
            # Hallucinated picture-as-LaTeX (structure drawn as array / includegraphics):
            # the real crop will be attached by assign_images; drop the invented text.
            if any(m in opt.text_latex for m in ("\\includegraphics", "\\begin{array}", "ExamSIDE")):
                opt.has_image = True
                opt.text_latex = ""
                continue
            opt.text_latex, r2 = clean_model_text(opt.text_latex)
            removed_boxes += r2
        if q.q_type == "NUMERICAL":
            q.options = []
        out.append(q)
    if removed_boxes:
        print(f"    [warn] stripped {removed_boxes} placeholder box(es) from model output")
    return out


# --------------------------------------------------------------------------- #
# Answer key: vision primary, deterministic PDF-text fallback/completion     #
# --------------------------------------------------------------------------- #
AK_HEADINGS = ("Chemistry", "Mathematics", "Maths", "Physics", "Out of syllabus")
AK_ENTRY_RE = re.compile(r"\b(\d{1,3})\.\s*([A-D]|\d+(?:\.\d+)?)\b")


def parse_answer_key_text(doc, pages: list[int]) -> tuple[list[tuple[int, str]], dict[str, dict[str, str]]]:
    """Parse AK pages in reading order.

    Returns (ordered_entries, sections) where ordered_entries is [(num, answer)]
    in printed order and sections maps heading -> {printed_num: answer}.
    ExamGOAL AKs number GLOBALLY across headings; some restart per subject -
    attach_answers detects which by checking number uniqueness/coverage.
    """
    ordered: list[tuple[int, str]] = []
    sections: dict[str, dict[str, str]] = {}
    current = ""
    for idx in pages:
        for raw_line in doc[idx].get_text().splitlines():
            line = raw_line.strip()
            head = re.match(r"^(Chemistry|Mathematics|Maths|Physics|Out of syllabus)\b", line)
            if head and len(line) < 40:
                current = "Out of syllabus" if head.group(1) == "Out of syllabus" else norm_subject(head.group(1))
                continue
            for num, ans in AK_ENTRY_RE.findall(line):
                ordered.append((int(num), ans))
                if current:
                    sections.setdefault(current, {})[num] = ans
    return ordered, sections


def _global_map(pairs: list[tuple[int, str]]) -> dict[str, str] | None:
    nums = [n for n, _ in pairs]
    if not nums or len(set(nums)) != len(nums):
        return None
    return {str(n): a for n, a in pairs}


def _restart_map(sections: dict[str, dict[str, str]], questions: list[QuestionOut]) -> dict[int, str]:
    by_subject: dict[str, list[QuestionOut]] = {}
    for q in questions:
        by_subject.setdefault(q.subject, []).append(q)
    out: dict[int, str] = {}
    for subj, qs in by_subject.items():
        bucket = sections.get(subj, {})
        for i, q in enumerate(qs, start=1):
            if str(i) in bucket:
                out[q.q_num] = bucket[str(i)]
    return out


def attach_answers(questions: list[QuestionOut], candidates: list[tuple[str, dict[int, str]]]) -> str:
    """Pick the candidate answer map with best coverage; assign; return its source label."""
    best_source, best_map, best_cov = candidates[0][0], candidates[0][1], -1
    for source, amap in candidates:
        cov = sum(1 for q in questions if amap.get(q.q_num))
        if cov > best_cov:
            best_source, best_map, best_cov = source, amap, cov
    for q in questions:
        q.correct_answer = str(best_map.get(q.q_num, "") or "")
    return best_source


# --------------------------------------------------------------------------- #
# Per-PDF pipeline                                                            #
# --------------------------------------------------------------------------- #
def extract_pdf(pdf: Path, args, client: OpenAI) -> PaperOut:
    slug = pdf.stem
    root = Path.cwd()
    imgdir = root / args.img_root / slug
    imgdir.mkdir(parents=True, exist_ok=True)
    out_path = Path(args.out_dir) / f"{slug}.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    doc = fitz.open(str(pdf))
    ak_start = find_answer_key_page(doc)
    ak_pages = answer_key_pages(doc, ak_start)
    q_page_idxs = list(range(1, ak_start))  # skip cover p1, stop before answer key
    if args.limit_pages:
        q_page_idxs = q_page_idxs[: args.limit_pages]
    print(f"[{slug}] pages={len(doc)} cover=skip, question pages={len(q_page_idxs)}, "
          f"answer-key pages={[p + 1 for p in ak_pages]}")

    paper = PaperOut(
        paper_slug=slug,
        source_pdf=str(pdf),
        year_shift="PYQ: " + slug.replace("-", " ").title(),
    )
    current_subject = "Chemistry"
    leftovers: list[Path] = []

    for pi, idx in enumerate(q_page_idxs, start=1):
        page = doc[idx]
        text = page.get_text()
        headings = subjects_on_page(text)
        if headings:
            current_subject = headings[0]
        qnums = page_qnums(text)
        pix = page.get_pixmap(dpi=args.dpi)
        b64 = base64.b64encode(pix.tobytes("png")).decode()

        prompt = PAGE_PROMPT.format(
            qnums=qnums or "unknown - read them from the page",
            current_subject=current_subject,
        )
        try:
            raw = call_json(client, args.model, prompt, b64, args.base_url)
        except Exception as exc:  # one retry with a stricter reminder
            print(f"  page {idx + 1}: attempt 1 failed ({exc}); retrying...", flush=True)
            raw = call_json(client, args.model, prompt + "\nReturn ONLY valid JSON.", b64, args.base_url)
        questions = parse_page_questions(raw)

        # Completeness retry: PDF text layer knows which Q<n>. markers are on this
        # page; if the model dropped any, re-ask for exactly those and merge.
        missing_q = [n for n in qnums if n not in {q.q_num for q in questions}]
        if missing_q:
            print(f"  page {idx + 1}: model missed Q{missing_q}; retrying for those only", flush=True)
            try:
                raw2 = call_json(
                    client, args.model,
                    prompt + f"\nIMPORTANT: Questions {missing_q} were missed previously. Transcribe ONLY questions {missing_q} from this page now, in order, same JSON format.",
                    b64, args.base_url,
                )
                have = {q.q_num for q in questions}
                questions.extend(q for q in parse_page_questions(raw2) if q.q_num not in have)
                questions.sort(key=lambda q: q.q_num)
            except Exception as exc:
                print(f"  page {idx + 1}: completeness retry failed ({exc})", flush=True)
            still = [n for n in missing_q if n not in {q.q_num for q in questions}]
            if still:
                print(f"  page {idx + 1}: [warn] still missing Q{still} after retry", flush=True)

        images = extract_page_images(doc, page, idx, imgdir)
        unused = assign_images(questions, images, imgdir)
        leftovers.extend(unused)
        if unused:
            print(f"  page {idx + 1}: {len(unused)} unassigned cropped image(s) left in folder")

        paper.questions.extend(questions)
        if questions:
            current_subject = questions[-1].subject
        print(f"  page {idx + 1}/{len(doc)}: Q{[q.q_num for q in questions]} "
              f"subjects={[q.subject[:4] for q in questions]} images={len(images)}")

        # Checkpoint after every page so a long run is resumable by hand.
        out_path.write_text(
            json.dumps(paper.model_dump(), ensure_ascii=False, indent=2), encoding="utf-8"
        )

    # --- Answer key ------------------------------------------------------- #
    # Candidates in priority order (best coverage wins in attach_answers):
    # text-global > vision-global > text-restart > vision-restart.
    text_pairs, text_sections = parse_answer_key_text(doc, ak_pages)
    candidates: list[tuple[str, dict[int, str]]] = []
    tg = _global_map(text_pairs)
    if tg:
        candidates.append(("pdf-text-global", {int(k): v for k, v in tg.items()}))
    candidates.append(("pdf-text-restart", _restart_map(text_sections, paper.questions)))

    vision_sections: dict[str, dict[str, str]] = {}
    vision_pairs: list[tuple[int, str]] = []
    for idx in ak_pages:
        b64 = base64.b64encode(doc[idx].get_pixmap(dpi=args.dpi).tobytes("png")).decode()
        try:
            raw_ak = call_json(client, args.model, ANSWER_KEY_PROMPT, b64, args.base_url)
        except Exception as exc:
            print(f"  [warn] answer-key vision failed on page {idx + 1}: {exc}")
            continue
        for sec in raw_ak.get("sections", []):
            heading = sec.get("heading", "")
            subj = "Out of syllabus" if heading.strip().lower().startswith("out") else norm_subject(heading)
            entries = {str(k): str(v) for k, v in (sec.get("entries") or {}).items()}
            vision_sections.setdefault(subj, {}).update(entries)
            vision_pairs.extend((int(k), v) for k, v in entries.items() if str(k).isdigit())
    vg = _global_map(vision_pairs)
    if vg:
        candidates.insert(1, ("ollama-vision-global", {int(k): v for k, v in vg.items()}))
    candidates.append(("ollama-vision-restart", _restart_map(vision_sections, paper.questions)))

    coverages = {src: sum(1 for q in paper.questions if amap.get(q.q_num)) for src, amap in candidates}
    source = attach_answers(paper.questions, candidates)
    paper.answer_key_source = source
    vis_cov = coverages.get("ollama-vision-global", coverages.get("ollama-vision-restart", 0))
    txt_cov = coverages.get("pdf-text-global", coverages.get("pdf-text-restart", 0))
    mismatches = -1  # coverage per candidate is logged instead

    missing = [q.q_num for q in paper.questions if not q.correct_answer]
    print(f"[{slug}] DONE questions={len(paper.questions)} answers_missing={missing} "
          f"ak_source={source} (candidate coverages={coverages}) "
          f"unassigned_images={len(leftovers)}")
    out_path.write_text(json.dumps(paper.model_dump(), ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[{slug}] wrote {out_path}  images -> {imgdir}")
    return paper


def main() -> int:
    ap = argparse.ArgumentParser(description="ExamGOAL PDF -> vision JSON (PyMuPDF + local Ollama qwen2.5vl:7b)")
    ap.add_argument("pdfs", nargs="+", help="ExamGOAL PDF path(s)")
    ap.add_argument("--out-dir", default="data/examgoal-ollama")
    ap.add_argument("--img-root", default="public/question-images")
    ap.add_argument("--dpi", type=int, default=200)
    ap.add_argument("--model", default="qwen2.5vl:7b")
    ap.add_argument("--base-url", default="http://localhost:11434/v1")
    ap.add_argument("--limit-pages", type=int, default=0, help="Only first N question pages (smoke test)")
    args = ap.parse_args()

    for pkg in ("fitz", "openai", "pydantic"):
        try:
            __import__(pkg)
        except ImportError:
            print(f"Missing package '{pkg}'. Install: pip install pymupdf openai pydantic", file=sys.stderr)
            return 1

    client = OpenAI(base_url=args.base_url, api_key="ollama", timeout=600)
    try:
        models = [m.id for m in client.models.list().data]
    except Exception as exc:
        print(f"Ollama not reachable at {args.base_url} ({exc}). Start it with `ollama serve`.", file=sys.stderr)
        return 1
    if args.model not in models:
        print(f"Model {args.model} not pulled. Run: ollama pull {args.model}", file=sys.stderr)
        return 1

    for raw in args.pdfs:
        pdf = Path(raw)
        if not pdf.exists():
            print(f"PDF not found: {pdf}", file=sys.stderr)
            return 1
        extract_pdf(pdf, args, client)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
