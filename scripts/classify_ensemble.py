"""Round-2 ensemble chapter tagging.

Trains centroid (TF-IDF) + multinomial Naive Bayes per subject on the labels
already trusted (rule-high tags + applied ML tags), then predicts the
remaining card questions. A question is selected only when both models agree
on the chapter and the centroid score/margin clear thresholds:
  - untagged:      score >= --min-score, margin >= --min-margin
  - rule-medium:   ensemble top == rule label, margin >= --medium-min-margin
Writes data/chapter-tags-ml2.json (apply with --confidence ml2) and
data/ensemble-predictions.json (all remaining predictions, for inspection).
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from classify_tfidf import tokens, build_vocab, centroids, predict as centroid_predict  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
TEXT_DIR = ROOT / "data" / "card-text"
TAGS_PATH = ROOT / "data" / "chapter-tags.json"
SYLLABUS_PATH = ROOT / "data" / "syllabus.csv"
SUBJECTS = ("Physics", "Chemistry", "Mathematics")


def nb_train(train_docs, vocab, alpha=0.1):
    class_counts = Counter()
    word_counts = defaultdict(Counter)
    total = Counter()
    for label, text in train_docs:
        class_counts[label] += 1
        for f in tokens(text):
            if f in vocab:
                word_counts[label][f] += 1
                total[label] += 1
    n_docs = sum(class_counts.values())
    V = max(1, len(vocab))
    logp = {}
    for c, n in class_counts.items():
        lp = math.log((n + 1) / (n_docs + len(class_counts)))
        denom = total[c] + alpha * V
        logp[c] = (lp, denom, word_counts[c])
    return logp, alpha


def nb_predict(text, model, vocab):
    logp, alpha = model
    tf = Counter(f for f in tokens(text) if f in vocab)
    if not tf:
        return []
    scores = []
    for c, (lp, denom, wc) in logp.items():
        s = lp
        for f, cnt in tf.items():
            s += cnt * math.log((wc.get(f, 0) + alpha) / denom)
        scores.append((s, c))
    scores.sort(reverse=True)
    return scores


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-score", type=float, default=0.20)
    ap.add_argument("--min-margin", type=float, default=0.06)
    ap.add_argument("--medium-min-margin", type=float, default=0.03)
    ap.add_argument("--labels", default="data/chapter-tags-ml.json", help="comma-separated extra label files (training)")
    ap.add_argument("--out", default="data/chapter-tags-ml2.json")
    ap.add_argument("--pred-out", default="data/ensemble-predictions.json")
    args = ap.parse_args()
    pred_out = ROOT / args.pred_out
    out = ROOT / args.out
    conf_label = Path(args.out).stem.replace("chapter-tags-", "") or "ml2"

    texts = {}
    for path in sorted(TEXT_DIR.glob("*.json")):
        paper = json.loads(path.read_text(encoding="utf-8"))
        for q in paper["questions"]:
            texts[f"{paper['paper_slug']}:{q['q_num']}"] = (q.get("subject", ""), q.get("text", ""), paper["paper_slug"], q["q_num"])

    tags = json.loads(TAGS_PATH.read_text(encoding="utf-8"))
    ml = {}
    for rel in args.labels.split(","):
        rel = rel.strip()
        if not rel:
            continue
        p = ROOT / rel
        if p.exists():
            ml.update(json.loads(p.read_text(encoding="utf-8")))
    syllabus = list(csv.DictReader(SYLLABUS_PATH.open(encoding="utf-8")))
    chap_name = {(r["subject"], int(r["unit_number"])): r["unit_name"] for r in syllabus}

    predictions = {}
    selected = {}
    stats = Counter()

    # Identical stripped texts (formulas removed) appear across many chapters;
    # their predictions are prior-driven noise. Count duplicates up front.
    dup_counter = Counter()
    for _, text, _, _ in texts.values():
        dup_counter[" ".join(text.lower().split())] += 1

    for subject in SUBJECTS:
        train_labels = {}
        for k, v in tags.items():
            if v["subject"] == subject and v["confidence"] == "high" and k in texts:
                train_labels[k] = v["unit_number"]
        for k, v in ml.items():
            if v["subject"] == subject and k in texts:
                train_labels[k] = v["unit_number"]
        train_docs = [(lab, texts[k][1]) for k, lab in train_labels.items()]
        for r in syllabus:
            if r["subject"] == subject:
                train_docs.extend([(int(r["unit_number"]), r["description"])] * 3)
        vocab, idf = build_vocab(train_docs)
        cents = centroids(train_docs, vocab, idf)
        nb = nb_train(train_docs, vocab)

        for key, (subj, text, paper, q_num) in texts.items():
            if subj != subject or key in train_labels or not text.strip():
                continue
            cpred = centroid_predict(text, vocab, idf, cents)
            npred = nb_predict(text, nb, vocab)
            if not cpred or not npred:
                continue
            c_score, c_top = cpred[0]
            c_second = cpred[1][0] if len(cpred) > 1 else 0.0
            margin = c_score - c_second
            agree = c_top == npred[0][1]
            tag = tags.get(key)
            kind = "medium" if tag and tag["confidence"] == "medium" else "untagged"
            tok_count = len(tokens(text))
            dupes = dup_counter[" ".join(text.lower().split())]
            rec = {
                "unit_number": c_top,
                "subject": subject,
                "chapter": chap_name.get((subject, c_top), ""),
                "confidence": conf_label,
                "kind": kind,
                "score": round(c_score, 4),
                "margin": round(margin, 4),
                "nb_agree": agree,
                "nb_top": npred[0][1],
                "tokens": tok_count,
                "dupes": dupes,
                "paper": paper,
                "q_num": q_num,
            }
            if tag and tag["confidence"] == "medium":
                rec["rule_unit_number"] = tag["unit_number"]
                rec["rule_chapter"] = tag["chapter"]
            predictions[key] = rec
            stats[f"{subject}:{kind}"] += 1
            if not agree:
                continue
            keep = False
            # Guard: too few informative tokens, or a generic stripped text
            # shared by many questions, means the "prediction" is a prior.
            generic = tok_count < 12 or (dupes >= 4 and tok_count < 25)
            if kind == "untagged" and c_score >= args.min_score and margin >= args.min_margin and not generic:
                keep = True
            elif kind == "medium" and c_top == tag["unit_number"] and margin >= args.medium_min_margin:
                keep = True
            if keep:
                stats[f"{subject}:selected-{kind}"] += 1
                selected[key] = rec

    pred_out.write_text(json.dumps(predictions, ensure_ascii=False, indent=1), encoding="utf-8")
    out.write_text(json.dumps(selected, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"predictions={len(predictions)} selected={len(selected)}")
    print(f"wrote {pred_out}\nwrote {out}")
    for subject in SUBJECTS:
        print(subject, {k.split(":")[1]: v for k, v in stats.items() if k.startswith(subject + ":")})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
