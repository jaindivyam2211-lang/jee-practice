"""Vision chapter tagging with local Ollama (qwen2.5vl).

Used for questions whose extracted text lost the formulas (mostly Mathematics):
the card PNG still contains them. Resumable: appends one JSON line per
question to the output JSONL and skips keys already present.

Pool: keys in an ensemble predictions file (questions not yet tagged).
Usage:
  python scripts/vision_classify.py --subject Mathematics \
      --pool data/ensemble-predictions-r3.json \
      --out data/vision-tags-math.jsonl [--limit N]
Convert afterwards:
  python scripts/vision_classify.py --convert data/vision-tags-math.jsonl
"""
from __future__ import annotations

import argparse
import base64
import csv
import json
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:11434/api/chat"
MODEL = "qwen2.5vl:7b"


def load_manifests():
    manifests = {}
    for p in (ROOT / "data/question-cards").glob("*.json"):
        if p.name == "batch-status.json":
            continue
        d = json.loads(p.read_text(encoding="utf-8"))
        manifests[d["paper_slug"]] = {q["q_num"]: q for q in d["questions"]}
    return manifests


def convert(jsonl: Path, out_json: Path, subject: str, chap_name):
    selected = {}
    for line in jsonl.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        rec = json.loads(line)
        key = f"{rec['paper']}:{rec['q_num']}"
        selected[key] = {
            "unit_number": rec["unit_number"],
            "subject": subject,
            "chapter": chap_name[rec["unit_number"]],
            "confidence": "vision",
            "vision_confidence": rec.get("vision_confidence"),
            "paper": rec["paper"],
            "q_num": rec["q_num"],
        }
    out_json.write_text(json.dumps(selected, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"converted {len(selected)} -> {out_json}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--subject", default="Mathematics")
    ap.add_argument("--pool", default="data/ensemble-predictions-r3.json")
    ap.add_argument("--out", default="data/vision-tags-math.jsonl")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--convert", default="", help="convert an existing JSONL to JSON and exit")
    args = ap.parse_args()

    syllabus = list(csv.DictReader((ROOT / "data/syllabus.csv").open(encoding="utf-8")))
    chap_name = {int(r["unit_number"]): r["unit_name"] for r in syllabus if r["subject"] == args.subject}
    unit_lines = "\n".join(f"{n}. {name}" for n, name in sorted(chap_name.items()))

    if args.convert:
        src = ROOT / args.convert
        convert(src, src.with_suffix(".json"), args.subject, chap_name)
        return 0

    pool = json.loads((ROOT / args.pool).read_text(encoding="utf-8"))
    keys = sorted(k for k, v in pool.items() if v["subject"] == args.subject)
    manifests = load_manifests()

    out_path = ROOT / args.out
    out_path.parent.mkdir(parents=True, exist_ok=True)
    done = set()
    if out_path.exists():
        for line in out_path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                r = json.loads(line)
                done.add(f"{r['paper']}:{r['q_num']}")
    todo = [k for k in keys if k not in done]
    if args.limit:
        todo = todo[: args.limit]
    print(f"pool={len(keys)} done={len(done)} todo={len(todo)}", flush=True)

    prompt_head = (
        f"Classify this JEE Main {args.subject} question into exactly one chapter from the list.\n"
        "Use the image (formulas/structures are in the image). Return JSON only: "
        '{"unit_number": <int>, "confidence": <0..1>}\n\nChapters:\n' + unit_lines
    )

    started = time.time()
    errors = 0
    with out_path.open("a", encoding="utf-8") as fh:
        for i, key in enumerate(todo, 1):
            slug, qnum = key.rsplit(":", 1)
            meta = manifests[slug][int(qnum)]
            img = ROOT / "public" / meta["card_image_url"].lstrip("/")
            b64 = base64.b64encode(img.read_bytes()).decode()
            try:
                resp = requests.post(URL, json={
                    "model": MODEL,
                    "messages": [{"role": "user", "content": prompt_head, "images": [b64]}],
                    "stream": False,
                    "options": {"temperature": 0, "num_predict": 60},
                }, timeout=300)
                content = resp.json()["message"]["content"]
                parsed = json.loads(content[content.index("{"):content.rindex("}") + 1])
                unit = int(parsed["unit_number"])
                if unit not in chap_name:
                    raise ValueError(f"bad unit {unit}")
                rec = {"paper": slug, "q_num": int(qnum), "unit_number": unit,
                       "vision_confidence": parsed.get("confidence")}
                errors = 0
            except Exception as e:  # noqa: BLE001 - record and continue, stop if Ollama is down
                errors += 1
                print(f"[err {errors}] {key}: {e}", flush=True)
                if errors >= 5:
                    print("too many consecutive errors; stopping (resume by re-running)", flush=True)
                    break
                continue
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
            fh.flush()
            if i % 50 == 0:
                elapsed = time.time() - started
                print(f"{i}/{len(todo)} elapsed={elapsed:.0f}s eta={elapsed / i * (len(todo) - i):.0f}s", flush=True)
    print(f"finished this run: {len(todo)} attempted, file={out_path}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
