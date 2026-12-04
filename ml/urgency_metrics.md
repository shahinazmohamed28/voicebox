# Urgency model metrics

Hand-labelled seed set: 113 rows {'low': 33, 'medium': 36, 'high': 44}. Artifact 112 KB.

5-fold cross-validation on 113 hand-labelled complaints: accuracy 0.5752

| class | precision | recall | f1 | support |
|---|---|---|---|---|
| low | 0.842 | 0.485 | 0.615 | 33 |
| medium | 0.500 | 0.389 | 0.438 | 36 |
| high | 0.530 | 0.795 | 0.636 | 44 |

Confusion matrix (rows = true, columns = predicted):

| true \ pred | low | medium | high |
|---|---|---|---|
| low | 16 | 6 | 11 |
| medium | 2 | 14 | 20 |
| high | 1 | 8 | 35 |

Limitation: the seed set is written by the author, so these numbers show the rubric is learnable, not that the model generalises to every real complaint. Growing the set with real rows is the next step.
