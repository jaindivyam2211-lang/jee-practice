"""TF-IDF centroid classifier for chapter tagging (second signal).

Trains per subject on the high-confidence rule tags (data/chapter-tags.json)
plus syllabus descriptions, then predicts every non-high card question.
Writes:
  data/tfidf-predictions.json   all medium/untagged predictions with scores
  data/chapter-tags-ml.json     selected candidates (apply with
                                scripts/apply_chapter_tags.ts --tags=data/chapter-tags-ml.json --confidence ml)

Selection:
  - "medium-agree": rule-medium label == TF-IDF top label (margin filter)
  - "untagged-strong": no rule label, TF-IDF score+margin above thresholds
This is a filter on top of the rule tags, not a replacement for them.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEXT_DIR = ROOT / "data" / "card-text"
TAGS_PATH = ROOT / "data" / "chapter-tags.json"
SYLLABUS_PATH = ROOT / "data" / "syllabus.csv"
PRED_OUT = ROOT / "data" / "tfidf-predictions.json"
ML_OUT = ROOT / "data" / "chapter-tags-ml.json"
SUBJECTS = ("Physics", "Chemistry", "Mathematics")

STOP = set(
    "the and for are with this that from have has were was will would can could should not its it is as at by on in of to a an be or if then than when which who whom whose what where why how all any both each few more most other some such only over under again further once here there".split()
)


def tokens(text: str) -> list[str]:
    words = re.findall(r"[a-z][a-z']{2,}", text.lower())
    words = [w.strip("'") for w in words]
    words = [w for w in words if w not in STOP and len(w) >= 3]
    feats = list(words)
    feats.extend(a + " " + b for a, b in zip(words, words[1:]))
    return feats


def build_vocab(train_docs):
    df = Counter()
    for _, text in train_docs:
        df.update(set(tokens(text)))
    vocab = {f for f, c in df.items() if c >= 2}
    n = max(1, len(train_docs))
    idf = {f: math.log((n + 1) / (df[f] + 1)) + 1.0 for f in vocab}
    return vocab, idf


def vectorize(text, vocab, idf):
    tf = Counter(f for f in tokens(text) if f in vocab)
    v = {}
    norm = 0.0
    for f, c in tf.items():
        val = (1 + math.log(c)) * idf[f]
        v[f] = val
        norm += val * val
    if norm == 0:
        return {}
    inv = 1.0 / math.sqrt(norm)
    return {f: val * inv for f, val in v.items()}


def centroids(train_docs, vocab, idf):
    sums = defaultdict(lambda: defaultdict(float))
    counts = Counter()
    for label, text in train_docs:
        counts[label] += 1
        for f, val in vectorize(text, vocab, idf).items():
            sums[label][f] += val
    cents = {}
    for label, s in sums.items():
        c = {f: val / counts[label] for f, val in s.items()}
        norm = math.sqrt(sum(x * x for x in c.values())) or 1.0
        cents[label] = {f: val / norm for f, val in c.items()}
    return cents


def predict(text, vocab, idf, cents):
    v = vectorize(text, vocab, idf)
    if not v:
        return []
    scores = [(sum(val * c.get(f, 0.0) for f, val in v.items()), label) for label, c in cents.items()]
    scores.sort(reverse=True)
    return scores


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-score", type=float, default=0.22, help="untagged-strong minimum top score")
    ap.add_argument("--min-margin", type=float, default=0.08, help="untagged-strong minimum margin over runner-up")
    ap.add_argument("--medium-min-margin", type=float, default=0.03, help="medium-agree minimum margin")
    args = ap.parse_args()

    texts: dict[str, tuple[str, str, str, int]] = {}  # key -> (subject, text, paper, q_num)
    for path in sorted(TEXT_DIR.glob("*.json")):
        paper = json.loads(path.read_text(encoding="utf-8"))
        for q in paper["questions"]:
            texts[f"{paper['paper_slug']}:{q['q_num']}"] = (q.get("subject", ""), q.get("text", ""), paper["paper_slug"], q["q_num"])

    tags = json.loads(TAGS_PATH.read_text(encoding="utf-8"))
    syllabus = list(csv.DictReader(SYLLABUS_PATH.open(encoding="utf-8")))
    chap_name = {(r["subject"], int(r["unit_number"])): r["unit_name"] for r in syllabus}
    desc_docs = {(r["subject"], int(r["unit_number"])): r["description"] for r in syllabus}

    predictions: dict[str, dict] = {}
    selected: dict[str, dict] = {}
    stats = Counter()

    for subject in SUBJECTS:
        labelled = [(k, v["unit_number"]) for k, v in tags.items() if v["subject"] == subject and v["confidence"] == "high" and k in texts]
        train_docs = [(lab, texts[k][1]) for k, lab in labelled]
        for (s, unit), desc in desc_docs.items():
            if s == subject:
                train_docs.extend([(unit, desc)] * 3)
        vocab, idf = build_vocab(train_docs)
        cents = centroids(train_docs, vocab, idf)

        # Stratified holdout on high labels (optimistic: labels are rule-derived).
        by_label = defaultdict(list)
        for k, lab in labelled:
            by_label[lab].append(k)
        correct = total = 0
        holdout_keys = set()
        for lab, keys in by_label.items():
            ordered = sorted(keys, key=lambda x: hashlib.sha256(x.encode()).hexdigest())
            holdout_keys.update(ordered[::5])
        for k in holdout_keys:
            pred = predict(texts[k][1], vocab, idf, cents)
            total += 1
            if pred and pred[0][1] == dict(labelled)[k]:
                correct += 1
        print(f"{subject}: high-holdout(self-eval, optimistic) {correct}/{total}")

        for key, (subj, text, paper, q_num) in texts.items():
            if subj != subject or key not in texts:
                continue
            tag = tags.get(key)
            if tag and tag["confidence"] == "high":
                continue
            if not text.strip():
                continue
            pred = predict(text, vocab, idf, cents)
            if not pred:
                continue
            top_score, top_label = pred[0]
            second_score = pred[1][0] if len(pred) > 1 else 0.0
            margin = top_score - second_score
            if tag and tag["confidence"] == "medium":
                kind = "medium-agree" if top_label == tag["unit_number"] else "medium-disagree"
            else:
                kind = "untagged"
            rec = {
                "unit_number": top_label,
                "subject": subject,
                "chapter": chap_name.get((subject, top_label), ""),
                "confidence": "ml",
                "kind": kind,
                "score": round(top_score, 4),
                "margin": round(margin, 4),
                "runner_up": pred[1][1] if len(pred) > 1 else None,
                "paper": paper,
                "q_num": q_num,
            }
            if kind == "medium-disagree":
                rec["rule_unit_number"] = tag["unit_number"]
                rec["rule_chapter"] = tag["chapter"]
            predictions[key] = rec
            stats[f"{subject}:{kind}"] += 1

            keep = False
            if kind == "medium-agree" and margin >= args.medium_min_margin:
                keep = True
            elif kind == "untagged" and top_score >= args.min_score and margin >= args.min_margin:
                keep = True
            if keep:
                stats[f"{subject}:selected-{kind}"] += 1
                selected[key] = rec

    PRED_OUT.write_text(json.dumps(predictions, ensure_ascii=False, indent=1), encoding="utf-8")
    ML_OUT.write_text(json.dumps(selected, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"predictions={len(predictions)} selected={len(selected)}")
    print(f"wrote {PRED_OUT}")
    print(f"wrote {ML_OUT}")
    for subject in SUBJECTS:
        row = {k.split(":")[1]: v for k, v in stats.items() if k.startswith(subject + ":")}
        print(subject, row)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
