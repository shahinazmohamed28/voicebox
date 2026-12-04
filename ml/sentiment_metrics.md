# Sentiment model metrics

Corpus: 4883 polarity rows {'negative': 2840, 'positive': 2043}, vocabulary 12245 terms, artifact 778 KB, neutral margin 0.04.

Polarity held-out test set: 489 rows, accuracy 0.7485

| class | precision | recall | f1 | support |
|---|---|---|---|---|
| negative | 0.739 | 0.855 | 0.793 | 275 |
| positive | 0.766 | 0.612 | 0.681 | 214 |

Confusion matrix (rows = true, columns = predicted):

| true \ pred | negative | positive |
|---|---|---|
| negative | 235 | 40 |
| positive | 83 | 131 |

Neutral band (margin 0.04): 15/400 objective ASTD tweets (0.037) land in the neutral band, while only 273/489 clearly polar rows (0.558) do.
