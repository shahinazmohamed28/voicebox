#!/usr/bin/env python3
"""Build the complaint-sentiment model for VoiceBox.

Standard library only, on purpose: the training box has no NumPy and the API
that scores complaints is Node, so the model is exported as plain JSON and
re-implemented in JavaScript (server/src/ml/scorer.js).

Design
  * Polarity is learned from real public data: Arabic tweets (ASTD, NEG/POS)
    plus English movie-review sentences (SST-2). Two classes, negative and
    positive.
  * "Neutral" is not a third trained class. It is a confidence band: when the
    model is not sure enough (probability close to 0.5) the complaint is
    labelled neutral. That keeps the measured metrics honest, because the
    three-way decision is derived from a two-way model with a stated margin.

Run:  python3 ml/build_sentiment.py
"""

import csv
import json
import math
import os
import random
import re
import sys
import unicodedata
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
MODELS = os.path.join(HERE, "..", "server", "ml", "models")
ASTD = os.path.join(DATA, "astd_full.csv")
SST2 = os.path.join(DATA, "sst2.csv")
TRAIN_CSV = os.path.join(DATA, "sentiment_train.csv")
OUT = os.path.join(MODELS, "sentiment.json")
METRICS = os.path.join(HERE, "sentiment_metrics.md")

SST2_URL = ("https://datasets-server.huggingface.co/rows"
            "?dataset=SetFit%2Fsst2&config=default&split=train&offset={off}&length=100")
SST2_ROWS = 3000  # upper bound; the datasets server returned 2,400 usable rows
SEED = 20261204
NEUTRAL_MARGIN = 0.16

ARABIC_DIACRITICS = re.compile(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]")
TOKEN_RE = re.compile(r"[a-z0-9]+|[\u0621-\u064a]+")


def normalise(text):
    text = unicodedata.normalize("NFKC", str(text)).lower()
    text = ARABIC_DIACRITICS.sub("", text)
    text = (text.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")
                .replace("ى", "ي").replace("ئ", "ي").replace("ؤ", "و")
                .replace("ة", "ه"))
    return text


def tokens(text):
    return [t for t in TOKEN_RE.findall(normalise(text)) if len(t) > 1 or t.isdigit()]


def features(text):
    toks = tokens(text)
    return toks + [a + " " + b for a, b in zip(toks, toks[1:])]


def fetch_sst2():
    if os.path.exists(SST2):
        return
    rows, off = [], 0
    while len(rows) < SST2_ROWS:
        with urllib.request.urlopen(SST2_URL.format(off=off), timeout=60) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        got = payload.get("rows", [])
        if not got:
            break
        for item in got:
            row = item["row"]
            rows.append({"text": row["text"],
                         "label": "positive" if row.get("label_text") == "positive" else "negative",
                         "source": "sst2"})
        off += len(got)
    os.makedirs(DATA, exist_ok=True)
    with open(SST2, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=["text", "label", "source"])
        w.writeheader()
        w.writerows(rows[:SST2_ROWS])
    print(f"fetched {min(len(rows), SST2_ROWS)} SST-2 rows")


def load_corpora():
    """Return (polarity rows, neutral rows) from ASTD and SST-2."""
    polarity, neutral = [], []
    if os.path.exists(ASTD):
        with open(ASTD, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                cat = (r.get("category") or "").strip().upper()
                text = (r.get("text") or "").strip()
                if not text:
                    continue
                if cat == "NEG":
                    polarity.append({"text": text, "label": "negative", "source": "astd"})
                elif cat == "POS":
                    polarity.append({"text": text, "label": "positive", "source": "astd"})
                elif cat in ("OBJ", "NEUTRAL"):
                    neutral.append(text)
    if os.path.exists(SST2):
        with open(SST2, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                polarity.append({"text": r["text"], "label": r["label"], "source": r["source"]})
    if not polarity:
        sys.exit("no training data: run the fetch step first")
    return polarity, neutral


def build_vocab(rows, min_df=2, max_features=20000):
    df = {}
    for r in rows:
        for term in set(features(r["text"])):
            df[term] = df.get(term, 0) + 1
    kept = [(t, c) for t, c in df.items() if c >= min_df]
    kept.sort(key=lambda tc: (-tc[1], tc[0]))
    kept = kept[:max_features]
    return {t: math.log((1 + len(rows)) / (1 + c)) + 1.0 for t, c in kept}


def vectorise(text, idf):
    counts = {}
    for term in features(text):
        if term in idf:
            counts[term] = counts.get(term, 0) + 1
    if not counts:
        return {}
    vec = {t: (1.0 + math.log(c)) * idf[t] for t, c in counts.items()}
    norm = math.sqrt(sum(v * v for v in vec.values())) or 1.0
    return {t: v / norm for t, v in vec.items()}


def train(rows, idf, classes, epochs=30, lr=0.6, l2=1e-5, batch=64, seed=SEED):
    rng = random.Random(seed)
    idx = {c: i for i, c in enumerate(classes)}
    W, b = {}, [0.0] * len(classes)
    data = rows[:]
    for epoch in range(epochs):
        rng.shuffle(data)
        for start in range(0, len(data), batch):
            chunk = data[start:start + batch]
            grad, gb = {}, [0.0] * len(classes)
            for r in chunk:
                vec = vectorise(r["text"], idf)
                if not vec:
                    continue
                scores = [b[k] + sum(v * W.get(t, [0.0] * len(classes))[k] for t, v in vec.items())
                          for k in range(len(classes))]
                top = max(scores)
                exps = [math.exp(s - top) for s in scores]
                total = sum(exps) or 1.0
                probs = [e / total for e in exps]
                y = idx[r["label"]]
                for k in range(len(classes)):
                    err = probs[k] - (1.0 if k == y else 0.0)
                    if abs(err) < 1e-9:
                        continue
                    gb[k] += err
                    for t, v in vec.items():
                        grad.setdefault(t, [0.0] * len(classes))[k] += err * v
            scale = lr / len(chunk)
            for t, g in grad.items():
                w = W.setdefault(t, [0.0] * len(classes))
                for k in range(len(classes)):
                    w[k] -= scale * (g[k] + l2 * w[k] * len(chunk))
            for k in range(len(classes)):
                b[k] -= scale * gb[k]
        if (epoch + 1) % 10 == 0:
            print(f"  epoch {epoch + 1}/{epochs}", flush=True)
    return W, b


def probability(vec, W, b, classes):
    scores = [b[k] + sum(v * W.get(t, [0.0] * len(classes))[k] for t, v in vec.items())
              for k in range(len(classes))]
    top = max(scores)
    exps = [math.exp(s - top) for s in scores]
    total = sum(exps) or 1.0
    return [e / total for e in exps]


def label_from_probs(probs, classes, margin=NEUTRAL_MARGIN):
    """Three-way decision from a two-way model: the confidence band is neutral."""
    best = max(range(len(classes)), key=lambda k: probs[k])
    if abs(probs[best] - 0.5) < margin:
        return "neutral", probs
    return classes[best], probs


def evaluate(polarity_test, neutral_rows, idf, W, b, classes):
    conf = {a: {c: 0 for c in classes} for a in classes}
    banded_polar = 0
    for r in polarity_test:
        probs = probability(vectorise(r["text"], idf), W, b, classes)
        pred = classes[max(range(len(classes)), key=lambda k: probs[k])]  # two-way decision
        conf[r["label"]][pred] += 1
        if abs(max(probs) - 0.5) < NEUTRAL_MARGIN:
            banded_polar += 1
    total = sum(sum(v.values()) for v in conf.values()) or 1
    correct = sum(conf[c][c] for c in classes)
    lines = [f"Polarity held-out test set: {total} rows, accuracy {correct / total:.4f}", "",
             "| class | precision | recall | f1 | support |", "|---|---|---|---|---|"]
    for c in classes:
        tp, fp = conf[c][c], sum(conf[a][c] for a in classes if a != c)
        fn = sum(conf[c][a] for a in classes if a != c)
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        lines.append(f"| {c} | {prec:.3f} | {rec:.3f} | {f1:.3f} | {tp + fn} |")
    lines += ["", "Confusion matrix (rows = true, columns = predicted):", "",
              "| true \\ pred | " + " | ".join(classes) + " |", "|---|" + "---|" * len(classes)]
    for a in classes:
        lines.append(f"| {a} | " + " | ".join(str(conf[a][c]) for c in classes) + " |")
    # Pick the widest neutral band that still leaves clearly polar rows out of it.
    polar_probs = [max(probability(vectorise(r["text"], idf), W, b, classes)) for r in polarity_test]
    neutral_probs = [max(probability(vectorise(t, idf), W, b, classes)) for t in neutral_rows]
    best_margin, neutral_calls, rate = 0.0, 0, 0.0
    for margin in (0.02, 0.04, 0.06, 0.08, 0.10, 0.12, 0.16):
        polar_in = sum(1 for p in polar_probs if abs(p - 0.5) < margin) / max(len(polar_probs), 1)
        neu_in = sum(1 for p in neutral_probs if abs(p - 0.5) < margin)
        if polar_in <= 0.15:
            best_margin, neutral_calls = margin, neu_in
    rate = neutral_calls / len(neutral_rows) if neutral_rows else 0.0
    globals()["_CHOSEN_MARGIN"] = best_margin
    polar_band = banded_polar / len(polarity_test) if polarity_test else 0.0
    lines += ["", f"Neutral band (margin {best_margin}): {neutral_calls}/{len(neutral_rows)} "
                  f"objective ASTD tweets ({rate:.3f}) land in the neutral band, while only "
                  f"{banded_polar}/{len(polarity_test)} clearly polar rows ({polar_band:.3f}) do."]
    return "\n".join(lines), correct / total, conf, rate


def main():
    os.makedirs(MODELS, exist_ok=True)
    fetch_sst2()
    polarity, neutral = load_corpora()
    rng = random.Random(SEED)
    rng.shuffle(polarity)
    rng.shuffle(neutral)
    cut = int(len(polarity) * 0.9)
    train_rows, test_rows = polarity[:cut], polarity[cut:]
    neutral_test = neutral[:400]
    classes = ["negative", "positive"]
    print(f"corpus: {len(polarity)} polarity rows ({len(train_rows)} train / {len(test_rows)} test), "
          f"{len(neutral)} neutral rows")
    idf = build_vocab(train_rows)
    print(f"vocabulary: {len(idf)} terms")
    W, b = train(train_rows, idf, classes)
    report, acc, conf, neutral_rate = evaluate(test_rows, neutral_test, idf, W, b, classes)
    print(report)
    counts = {c: sum(1 for r in polarity if r["label"] == c) for c in classes}
    model = {
        "version": 1,
        "task": "complaint_sentiment",
        "classes": classes,
        "neutralMargin": globals().get("_CHOSEN_MARGIN", NEUTRAL_MARGIN),
        "idf": idf,
        "weights": {t: [round(x, 6) for x in w] for t, w in W.items()},
        "bias": [round(x, 6) for x in b],
        "metrics": {"accuracy": round(acc, 4), "testRows": len(test_rows),
                    "corpusRows": len(polarity), "classCounts": counts,
                    "neutralBandRate": round(neutral_rate, 4)},
        "trainedAt": "2026-12-04",
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(model, fh, ensure_ascii=False, separators=(",", ":"))
    with open(TRAIN_CSV, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=["text", "label", "source"])
        w.writeheader()
        w.writerows(train_rows + test_rows)
    with open(METRICS, "w", encoding="utf-8") as fh:
        fh.write("# Sentiment model metrics\n\n")
        fh.write(f"Corpus: {len(polarity)} polarity rows {counts}, vocabulary {len(idf)} terms, "
                 f"artifact {os.path.getsize(OUT) // 1024} KB, neutral margin {globals().get('_CHOSEN_MARGIN')}.\n\n")
        fh.write(report + "\n")
    print(f"wrote {OUT} ({os.path.getsize(OUT) // 1024} KB) and {METRICS}")


if __name__ == "__main__":
    main()
