#!/usr/bin/env python3
"""Build the complaint-urgency model for VoiceBox.

Urgency has no public labelled corpus for university complaints, so this model
is trained on a hand-written bilingual seed set (ml/data/urgency_seed.csv) with
a published rubric:

  low    - annoyance, logistics, preference. Nothing is broken and nobody is at risk.
  medium - unfairness, repeated failure, a deadline or a process that is stuck.
  high   - safety, harassment, threats, retaliation, corruption, or anything time-critical.

Metrics are 5-fold cross-validated on that seed set, so they measure how well the
rubric is learned, not how well it would generalise to every real complaint. The
labeling sheet (ml/labeling-sheet.csv) exists to grow the set with real rows.

Run:  python3 ml/build_urgency.py
"""

import csv
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_sentiment as bs  # noqa: E402  (shared tokeniser, vectoriser, trainer)

HERE = os.path.dirname(os.path.abspath(__file__))
SEED_CSV = os.path.join(HERE, "data", "urgency_seed.csv")
OUT = os.path.join(HERE, "..", "server", "ml", "models", "urgency.json")
METRICS = os.path.join(HERE, "urgency_metrics.md")
CLASSES = ["low", "medium", "high"]
FOLDS = 5


def load_rows():
    with open(SEED_CSV, encoding="utf-8") as fh:
        rows = [{"text": r["text"].strip(), "label": r["label"].strip()} for r in csv.DictReader(fh)]
    rows = [r for r in rows if r["text"] and r["label"] in CLASSES]
    return rows


def cross_validate(rows, seed=bs.SEED):
    rng = random.Random(seed)
    data = rows[:]
    rng.shuffle(data)
    folds = [data[i::FOLDS] for i in range(FOLDS)]
    conf = {a: {c: 0 for c in CLASSES} for a in CLASSES}
    for i in range(FOLDS):
        test = folds[i]
        train_rows = [r for j, fold in enumerate(folds) if j != i for r in fold]
        idf = bs.build_vocab(train_rows, min_df=1, max_features=20000)
        W, b = bs.train(train_rows, idf, CLASSES, epochs=25, lr=0.6, batch=16)
        for r in test:
            probs = bs.probability(bs.vectorise(r["text"], idf), W, b, CLASSES)
            pred = CLASSES[max(range(len(CLASSES)), key=lambda k: probs[k])]
            conf[r["label"]][pred] += 1
    total = sum(sum(v.values()) for v in conf.values()) or 1
    correct = sum(conf[c][c] for c in CLASSES)
    lines = [f"5-fold cross-validation on {total} hand-labelled complaints: accuracy {correct / total:.4f}",
             "", "| class | precision | recall | f1 | support |", "|---|---|---|---|---|"]
    for c in CLASSES:
        tp, fp = conf[c][c], sum(conf[a][c] for a in CLASSES if a != c)
        fn = sum(conf[c][a] for a in CLASSES if a != c)
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        lines.append(f"| {c} | {prec:.3f} | {rec:.3f} | {f1:.3f} | {tp + fn} |")
    lines += ["", "Confusion matrix (rows = true, columns = predicted):", "",
              "| true \\ pred | " + " | ".join(CLASSES) + " |", "|---|" + "---|" * len(CLASSES)]
    for a in CLASSES:
        lines.append(f"| {a} | " + " | ".join(str(conf[a][c]) for c in CLASSES) + " |")
    return "\n".join(lines), correct / total


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    rows = load_rows()
    counts = {c: sum(1 for r in rows if r["label"] == c) for c in CLASSES}
    print(f"seed rows: {len(rows)} {counts}")
    report, acc = cross_validate(rows)
    print(report)
    idf = bs.build_vocab(rows, min_df=1, max_features=20000)
    W, b = bs.train(rows, idf, CLASSES, epochs=25, lr=0.6, batch=16)
    model = {
        "version": 1,
        "task": "complaint_urgency",
        "classes": CLASSES,
        "idf": idf,
        "weights": {t: [round(x, 6) for x in w] for t, w in W.items()},
        "bias": [round(x, 6) for x in b],
        "metrics": {"cvAccuracy": round(acc, 4), "seedRows": len(rows), "classCounts": counts},
        "rubric": {"low": "annoyance, logistics, preference",
                   "medium": "unfairness, repeated failure, stuck process or deadline",
                   "high": "safety, harassment, threats, retaliation, corruption, time-critical"},
        "trainedAt": "2026-12-04",
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(model, fh, ensure_ascii=False, separators=(",", ":"))
    with open(METRICS, "w", encoding="utf-8") as fh:
        fh.write("# Urgency model metrics\n\n")
        fh.write(f"Hand-labelled seed set: {len(rows)} rows {counts}. "
                 f"Artifact {os.path.getsize(OUT) // 1024} KB.\n\n")
        fh.write(report + "\n\nLimitation: the seed set is written by the author, so these "
                          "numbers show the rubric is learnable, not that the model generalises "
                          "to every real complaint. Growing the set with real rows is the next step.\n")
    print(f"wrote {OUT} ({os.path.getsize(OUT) // 1024} KB) and {METRICS}")


if __name__ == "__main__":
    main()
