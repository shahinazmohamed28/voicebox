# Training data and model artifacts

Everything here is reproducible from public sources plus one hand-written file.
No student data, no complaint from the live database, and no identifier of any
kind is used for training.

## Sources

| File | What it is | Source | Licence |
|---|---|---|---|
| `data/astd_full.csv` | 10,006 Arabic tweets labelled POS / NEG / OBJ / NEUTRAL | ASTD — Arabic Sentiment Tweets Dataset, mirrored at `github.com/aub-mind/hULMonA` (`data/ASTD.csv`) | research use, cite Nabil et al. 2015 |
| `data/sst2.csv` | 2,400 English movie-review sentences labelled positive / negative | SST-2 via the Hugging Face datasets server (`SetFit/sst2`, `train` split) | research use, cite Socher et al. 2013 |
| `data/urgency_seed.csv` | 113 hand-written bilingual complaint sentences labelled low / medium / high against the rubric below | written for this project | project licence |
| `labeling-sheet.csv` | 100 real Arabic sentences with empty label columns, for growing the urgency set | sampled from ASTD (NEG) | see above |

Rebuild both models:

```bash
python3 ml/build_sentiment.py     # fetches SST-2 if missing, writes server/ml/models/sentiment.json
python3 ml/build_urgency.py       # reads the seed set, writes server/ml/models/urgency.json
```

The scripts use the Python standard library only (no NumPy, no scikit-learn), so
they run anywhere Python 3 runs. Artifacts live under `server/ml/models/` on
purpose: Vercel only ships files inside the API project's root directory, and the
API must be able to read the model at runtime.

## The urgency rubric

- **low** — annoyance, logistics, preference. Nothing is broken, nobody is at risk.
- **medium** — unfairness, repeated failure, a stuck process or a deadline.
- **high** — safety, harassment, threats, retaliation, corruption, or anything time-critical.

The scorer also applies a small rule overlay on top of the model
(`server/src/ml/scorer.js`, `HIGH_SIGNALS` / `MEDIUM_SIGNALS`): a complaint that
names harassment, a threat, an assault, bribery or a safety risk is high urgency
whatever the model predicts (bribery counts, including phrasings such as "money for
grades" and "فلوس مقابل درجات"), and one that describes an ignored or repeated
problem is at least medium. Signals match whole words (an Arabic word may carry
attached prefixes such as و ب ل ال, so "بالرشوة" still matches "رشوة"), never
fragments, so "سريع" (fast) does not trigger "سري" (secret). The rule list is
short, published in the source and covered by tests, so it can be defended line
by line.

## Growing the urgency set

`labeling-sheet.csv` is for the project owner: fill `urgency_low_medium_high`
(and optionally the sentiment column) for the 100 rows, then append the labelled
rows to `data/urgency_seed.csv` and re-run `python3 ml/build_urgency.py`. The
metrics in `ml/urgency_metrics.md` are regenerated from whatever the file holds.

## Known limits

- **The labeling sheet is empty.** `labeling-sheet.csv` has 100 sentences and no
  labels yet. Growing the urgency seed set (113 hand-written sentences today) is
  future work, and it is the cheapest way to raise the urgency numbers.
- **Sentiment accuracy on complaints is lower than the held-out figure.** The
  0.7485 accuracy is measured on held-out tweets and movie-review sentences. The
  model was trained on that domain, not on university complaints, so on real
  complaint text it is weaker. Complaints are also almost always negative, so the
  label carries little information there.
- **Sentiment is hidden from the dean's inbox on purpose.** The model, the scoring
  and the `sentiment` columns stay, but the dean no longer sees the label, the
  filter or the detail line. Reasons: it was trained on tweets and movie reviews,
  nearly every complaint is negative so it adds no information, and it was wrong
  on harassment and bribery examples. The confusion matrix in
  `sentiment_metrics.md` is unchanged and still documents the model.
