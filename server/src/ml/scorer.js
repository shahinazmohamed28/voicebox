/**
 * Complaint scoring: sentiment polarity and urgency, computed from the text only.
 *
 * The models are trained offline in Python (ml/build_sentiment.py,
 * ml/build_urgency.py) and exported as JSON: a TF-IDF vocabulary with idf
 * weights plus one weight vector per class. This file re-implements exactly the
 * same tokeniser and vectoriser, so a score here matches the training-time
 * behaviour.
 *
 * Privacy: the input is the complaint's subject and body and nothing else. No
 * student identifier is read, stored or returned, and the output is written to
 * the complaint row itself, which anonymous complaints do not link to a person.
 */
const path = require('path');
const fs = require('fs');

const MODELS_DIR = path.join(__dirname, '..', '..', 'ml', 'models');

const ARABIC_DIACRITICS = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g;
const TOKEN_RE = /[a-z0-9]+|[\u0621-\u064a]+/g;

function normalise(text) {
  return String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, '')
    .replace(/\u0623|\u0625|\u0622/g, '\u0627')
    .replace(/\u0649|\u0626/g, '\u064a')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0629/g, '\u0647');
}

function tokens(text) {
  const found = normalise(text).match(TOKEN_RE) || [];
  return found.filter((t) => t.length > 1 || /^[0-9]+$/.test(t));
}

function features(text) {
  const toks = tokens(text);
  const grams = [];
  for (let i = 0; i < toks.length - 1; i += 1) grams.push(`${toks[i]} ${toks[i + 1]}`);
  return toks.concat(grams);
}

function vectorise(text, idf) {
  const counts = new Map();
  for (const term of features(text)) {
    if (Object.prototype.hasOwnProperty.call(idf, term)) {
      counts.set(term, (counts.get(term) || 0) + 1);
    }
  }
  const vec = new Map();
  let sum = 0;
  for (const [term, count] of counts) {
    const value = (1 + Math.log(count)) * idf[term];
    vec.set(term, value);
    sum += value * value;
  }
  const norm = Math.sqrt(sum) || 1;
  for (const [term, value] of vec) vec.set(term, value / norm);
  return vec;
}

function probabilities(vec, model) {
  const k = model.classes.length;
  const scores = model.bias.slice();
  for (const [term, value] of vec) {
    const w = model.weights[term];
    if (!w) continue;
    for (let i = 0; i < k; i += 1) scores[i] += value * w[i];
  }
  const top = Math.max(...scores);
  const exps = scores.map((s) => Math.exp(s - top));
  const total = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / total);
}

let cache = null;

function loadModels() {
  if (cache) return cache;
  const read = (name) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(MODELS_DIR, name), 'utf8'));
    } catch {
      return null;
    }
  };
  cache = { sentiment: read('sentiment.json'), urgency: read('urgency.json') };
  return cache;
}

/**
 * Risk overlay. The urgency model is trained on a small hand-written seed set,
 * so explicit signals are also checked directly: a complaint that names a
 * safety, harassment, retaliation or corruption event is high urgency whatever
 * the model thinks, and one that describes an ignored or repeated problem is at
 * least medium. Documented in docs/TECHNICAL_REPORT.md.
 */
const HIGH_SIGNALS = [
  'تحرش', 'تهديد', 'تهديدات', 'اعتداء', 'ضرب', 'عنصري', 'عنصرية', 'رشوة', 'فساد',
  'ابتزاز', 'إخلاء', 'اخلاء', 'أمن', 'امن', 'خطر', 'سلامة', 'انتحار', 'إيذاء', 'ايذاء',
  'تحقيق', 'سري', 'تسريب', 'تنمر', 'بلطجة', 'سلاح',
  'فلوس مقابل', 'مقابل فلوس', 'مقابل درجات', 'مقابل نجاح', 'دفع مقابل', 'مقابل مادي',
  'harass', 'threat', 'assault', 'abuse', 'racist', 'racism', 'bribe', 'corruption',
  'money for grades', 'pay for grades', 'paid for grades', 'money for marks', 'pay for marks',
  'cash for grades', 'blackmail', 'safety', 'unsafe', 'danger', 'violence', 'weapon', 'retaliat',
];
const MEDIUM_SIGNALS = [
  'ظلم', 'غير عادل', 'مش عادل', 'متكرر', 'من شهور', 'من سنة', 'محدش رد', 'مفيش رد',
  'اتأخر', 'متأخر', 'مرفوض', 'رفض', 'اتلغى', 'اتمنع', 'حرمان', 'درجاتي', 'الفاينال',
  'unfair', 'repeated', 'ignored', 'no reply', 'stuck', 'deadline', 'grades', 'denied',
];

// Signals match whole words, never fragments: "سري" (secret) must not fire inside
// "سريع" (fast), and "امن" (security) must not fire inside "ضامن" (guarantor).
// Arabic attaches particles to words, so a signal may carry a short prefix
// (و ف ب ل ك س ال لل بي هي ي ت ن ا م, up to three, e.g. "بالرشوة", "والتحرش",
// "بيتحرش") and a short ending (ه ها هم هن ك كم ني نا ات ان ين ون وا ت ي).
// Nothing else may touch the signal. English signals match from the start of a
// word and may run on ("harass" matches "harassment").
const AR_LETTER = '\\u0621-\\u064a';
const AR_PREFIX = '(?:و|ف|ب|ل|ك|س|ال|لل|بي|هي|ي|ت|ن|ا|م){0,3}';
const AR_SUFFIX = '(?:ه|ها|هم|هن|ك|كم|ني|نا|ات|ان|ين|ون|وا|ت|ي)?';
const patternCache = new Map();

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function signalPattern(term) {
  if (patternCache.has(term)) return patternCache.get(term);
  const clean = normalise(term).trim();
  const body = escapeRegex(clean).replace(/\s+/g, '\\s+');
  const regex = /[\u0621-\u064a]/.test(clean)
    ? new RegExp(`(?<![${AR_LETTER}])${AR_PREFIX}${body}${AR_SUFFIX}(?![${AR_LETTER}])`)
    : new RegExp(`(?<![a-z0-9])${body}`);
  patternCache.set(term, regex);
  return regex;
}

function overlay(text, level) {
  const lower = normalise(text);
  const has = (list) => list.some((term) => signalPattern(term).test(lower));
  if (has(HIGH_SIGNALS)) return 'high';
  if (level === 'high') return 'high';
  if (has(MEDIUM_SIGNALS) && level === 'low') return 'medium';
  return level;
}

const LABELS = {
  negative: 'negative',
  positive: 'positive',
  low: 'low',
  medium: 'medium',
  high: 'high',
};

/**
 * Score a complaint's text.
 * @param {{subject?: string, body?: string}} complaint
 * @returns {{sentiment: string, sentimentScore: number, urgency: string, urgencyScore: number, modelVersion: number}}
 */
function scoreComplaint(complaint) {
  const text = [complaint && complaint.subject, complaint && complaint.body].filter(Boolean).join('. ');
  return scoreText(text);
}

function scoreText(text) {
  const models = loadModels();
  const result = {
    sentiment: 'unknown',
    sentimentScore: 0,
    urgency: 'medium',
    urgencyScore: 0,
    modelVersion: 0,
  };
  if (models.sentiment) {
    const probs = probabilities(vectorise(text, models.sentiment.idf), models.sentiment);
    const best = probs.indexOf(Math.max(...probs));
    result.sentiment = LABELS[models.sentiment.classes[best]] || models.sentiment.classes[best];
    result.sentimentScore = Number(probs[best].toFixed(4));
    result.modelVersion = models.sentiment.version || 0;
  }
  if (models.urgency) {
    const probs = probabilities(vectorise(text, models.urgency.idf), models.urgency);
    const best = probs.indexOf(Math.max(...probs));
    const raw = models.urgency.classes[best];
    result.urgency = overlay(text, raw);
    result.urgencyScore = Number(probs[best].toFixed(4));
  }
  return result;
}

module.exports = { scoreComplaint, scoreText, signalPattern, overlay, normalise, tokens, features, loadModels, HIGH_SIGNALS, MEDIUM_SIGNALS };
