#!/usr/bin/env python3
"""Crawl jeearchive.in book/notes pages and emit src/lib/library-data.ts.

Collects every Google Drive link (popup `data-pdf` headings and direct
anchors) from subject book pages, PYQ books, coaching material and the
NCERT page, plus the long/short notes collections. Run again whenever the
source site changes:

    python -X utf8 scripts/fetch_jeearchive.py
"""
import html
import json
import re
import subprocess
import urllib.request
from pathlib import Path

BASE = "https://jeearchive.in"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "lib" / "library-data.ts"

CATEGORIES = {
    "Physics": [
        "am", "bm-sharma", "dc-pandey", "hc-verma", "ie-irodov", "pathfinder",
        "pg-700-illustrations", "physics-galaxy", "rahul-sardana",
        "resnick-halliday", "sbt", "skc-physics-crush-class-11",
        "skc-physics-crush-class-12", "skc-sir-pw", "sl-arora",
    ],
    "Chemistry": [
        "himanshu-pandey", "jd-lee", "ks-verma", "ms-chauhan-advanced-problems",
        "ms-chauhan-elementary-problems", "narendra-awasthi", "op-tondon",
        "p-bahadur", "solomons", "vk-jaiswal",
    ],
    "Mathematics": [
        "a-das-gupta", "amit-m-aggarwal", "black-book", "cengage",
        "higher-algebra-hall-knight", "rd-sharma", "sameer-bansal-algebra",
        "sameer-bansal-calculas", "sl-loney", "wileys-objective",
    ],
}
CATEGORY_PATHS = {
    "Physics": "/physics/",
    "Chemistry": "/chemistry/",
    "Mathematics": "/maths/",
    "PYQ Books": "/pyq/",
    "Coaching Material": "/material/",
}
EXTRA_PAGES = {
    "PYQ Books": [
        "arihant-pyq-book", "disha-pyq-book", "jee-advanced-pyq",
        "jee-mains-chapterwise-pyq", "mathongo-pyq-book", "unacademy-pyq-book",
    ],
    "Coaching Material": [
        "aakash-material", "allen-material", "e-saral-material",
        "fitjee-material", "mathongo-material", "pw-material", "resonance-material",
    ],
}
GENERIC_LABELS = {"", "download", "download pdf", "pdf", "click here", "drive", "google drive", "open", "link"}


UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def fetch(path: str) -> str:
    url = BASE + path
    # The site returns HTTP 451 to plain urllib requests but serves browsers
    # (and curl with a browser UA) fine, so fetch via curl when available.
    try:
        proc = subprocess.run(
            [
                "curl.exe", "-s", "-L", "-A", UA,
                "-H", "Accept: text/html,application/xhtml+xml",
                "-H", "Accept-Language: en-IN,en;q=0.9",
                url,
            ],
            capture_output=True, timeout=60, check=True,
        )
        return proc.stdout.decode("utf-8", "replace")
    except Exception:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.read().decode("utf-8", "replace")


def clean(text: str) -> str:
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def extract_links(page_html: str):
    events = []  # (pos, label)
    for m in re.finditer(r"<h[2-4][^>]*>(.*?)</h[2-4]>", page_html, re.S):
        events.append((m.start(), clean(m.group(1))))
    raw = []
    # Popup triggers carry the real URL in data-pdf (href is sometimes "#").
    for m in re.finditer(r'data-pdf="(https://(?:drive\.google\.com|mega\.nz)[^"]+)"[^>]*>(.*?)</', page_html, re.S):
        raw.append((m.start(), m.group(1), clean(m.group(2))))
    for m in re.finditer(r'<a[^>]+href="(https://(?:drive\.google\.com|mega\.nz)[^"]+)"[^>]*>(.*?)</a>', page_html, re.S):
        raw.append((m.start(), m.group(1), clean(m.group(2))))
    links = []
    seen = set()
    for pos, url, label in raw:
        url = html.unescape(url).strip()
        if url in seen:
            continue
        seen.add(url)
        if label.lower() in GENERIC_LABELS:
            heading = ""
            for hpos, htext in events:
                if hpos < pos:
                    heading = htext
            label = heading or "Download"
        links.append({"label": label, "url": url})
    return links


def page_title(page_html: str, fallback: str) -> str:
    m = re.search(r"<h1[^>]*>(.*?)</h1>", page_html, re.S)
    if m:
        t = clean(m.group(1))
        if t and "error" not in t.lower():
            return t
    m = re.search(r"<title>(.*?)</title>", page_html, re.S)
    t = clean(m.group(1)) if m else ""
    if t and "error" not in t.lower():
        return t.split("|")[0].strip()
    return fallback.replace("-", " ").title()


def main():
    books = []
    for category, slugs in CATEGORIES.items():
        prefix = CATEGORY_PATHS[category]
        for slug in slugs:
            path = prefix + slug
            doc = fetch(path)
            books.append({
                "category": category,
                "title": page_title(doc, slug),
                "sourcePage": BASE + path,
                "links": extract_links(doc),
            })
    for category, slugs in EXTRA_PAGES.items():
        prefix = CATEGORY_PATHS[category]
        for slug in slugs:
            path = prefix + slug
            doc = fetch(path)
            books.append({
                "category": category,
                "title": page_title(doc, slug),
                "sourcePage": BASE + path,
                "links": extract_links(doc),
            })

    ncert_doc = fetch("/ncert")
    ncert_links = extract_links(ncert_doc)

    long_notes = extract_links(fetch("/notes"))
    short_notes = extract_links(fetch("/shortnotes"))

    def js(obj) -> str:
        return json.dumps(obj, ensure_ascii=False, indent=2)

    out = f"""// GENERATED by scripts/fetch_jeearchive.py — do not edit by hand.
// Source: https://jeearchive.in (links collected from its public pages).

export type LibraryLink = {{ label: string; url: string }};
export type LibraryBook = {{
  category: string;
  title: string;
  sourcePage: string;
  links: LibraryLink[];
}};

export const BOOKS: LibraryBook[] = {js(books)};

export const NCERT_LINKS: LibraryLink[] = {js(ncert_links)};

export const LONG_NOTES_COLLECTIONS: LibraryLink[] = {js(long_notes)};

export const SHORT_NOTES_COLLECTIONS: LibraryLink[] = {js(short_notes)};
"""
    OUT.write_text(out, encoding="utf-8")
    total = sum(len(b["links"]) for b in books)
    zero = [b["title"] for b in books if not b["links"]]
    print(f"books={len(books)} book_links={total} ncert={len(ncert_links)} "
          f"long={len(long_notes)} short={len(short_notes)}")
    print("books with no drive links:", zero)
    for b in books[:3]:
        print("sample:", b["category"], "|", b["title"], "|", len(b["links"]), "links")


if __name__ == "__main__":
    main()
