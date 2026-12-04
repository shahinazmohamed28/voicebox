/**
 * Sentiment label for a lecturer-feedback comment: 'positive', 'negative' or null.
 *
 * Input is the comment text and nothing else (no stars, no student, no course).
 * The label is stored on the feedback row and shown only to the lecturer, and only
 * when the five-response gate is open.
 *
 * How it decides:
 *  1. Comments under 3 words or 10 letters get no label.
 *  2. A mixed comment (both sides present around "but"/"بس"/"لكن") gets no label.
 *     A small word list (English and Egyptian/Modern Standard Arabic) for the things
 *     students actually say about teaching. A negated word ("not clear", "مش واضح")
 *     counts for the opposite side. A clear winner decides the label.
 *  3. If the list has no clear winner, the TF-IDF model from scorer.js decides, but
 *     only when it is at least 70% confident. Otherwise the comment gets no label.
 *
 * Limits (also in docs/TECHNICAL_REPORT.md): the model was trained on tweets and
 * movie reviews, not teaching feedback; sarcasm, mixed comments and dialect words
 * outside the list are not handled; a missing label means "not sure", not "neutral".
 */
const { scoreText, signalPattern, normalise, tokens } = require('./scorer');

const POSITIVE = [
  'great', 'excellent', 'amazing', 'awesome', 'helpful', 'clear', 'clearly', 'well organized', 'organized',
  'engaging', 'patient', 'respectful', 'supportive', 'friendly', 'good', 'best', 'love', 'enjoy', 'enjoyed',
  'easy to understand', 'understandable', 'knowledgeable', 'professional', 'fair', 'thank', 'thanks', 'recommend',
  'ممتاز', 'رائع', 'جميل', 'حلو', 'كويس', 'جيد', 'محترم', 'متعاون', 'صبور', 'واضح', 'بيشرح كويس', 'شرح ممتاز',
  'شرحه حلو', 'مفيد', 'منظم', 'متميز', 'شكرا', 'تسلم', 'افضل', 'بحب', 'استفدت', 'مرن', 'عادل', 'مفهوم',
];
const NEGATIVE = [
  'bad', 'boring', 'confusing', 'unclear', 'unreadable', 'unfair', 'rude', 'late', 'disorganized', 'unorganized',
  'poor', 'terrible', 'awful', 'worst', 'waste', 'hard to follow', 'too fast', 'too slow', 'ignores', 'ignored',
  'never answers', 'does not answer', 'disrespectful', 'unhelpful', 'crowded', 'rushed', 'useless',
  'سيء', 'وحش', 'وحشه', 'ممل', 'مملل', 'معقد', 'مش واضح', 'غير واضح', 'مش عادل', 'غير عادل', 'متاخر', 'بيتاخر',
  'سريع جدا', 'بطيء', 'بيتجاهل', 'مش بيرد', 'مبيردش', 'مش بيشرح', 'مبيشرحش', 'عصبي', 'قليل الاحترام',
  'مش منظم', 'غير منظم', 'ضعيف', 'مش مفيد', 'اسوا', 'مزعج', 'صعب',
];
// "Needs more ..." is not a complaint by itself ("ممتاز محتاج أكتر منه" is praise), so these
// words never make a label negative. Next to a positive word and a contrast word they make
// the comment mixed, which gets no label.
const NEEDS = ['محتاج', 'محتاجين', 'needs', 'need to'];
const NEGATORS = ['not', 'no', 'never', 'isnt', "isn't", 'dont', "don't", 'مش', 'مو', 'ماهو', 'لا', 'مفيش', 'غير', 'ما'];

const CONTRAST = ['بس', 'لكن', 'لاكن', 'but', 'however', 'although', 'though'];

const LABEL_CONFIDENCE = 0.7;

function negatedBefore(text, index) {
  const before = text.slice(Math.max(0, index - 14), index);
  const words = before.split(/\s+/).filter(Boolean).slice(-2);
  return words.some((w) => NEGATORS.includes(w));
}

function countSide(text, list) {
  let plain = 0;
  let negated = 0;
  for (const term of list) {
    const re = new RegExp(signalPattern(term).source, 'g');
    let m;
    while ((m = re.exec(text)) !== null) {
      if (negatedBefore(text, m.index)) negated += 1;
      else plain += 1;
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }
  return { plain, negated };
}

function scoreFeedbackComment(comment) {
  const raw = String(comment || '').trim();
  if (raw.length < 10 || tokens(raw).length < 3) return null;
  const text = normalise(raw);
  const pos = countSide(text, POSITIVE);
  const neg = countSide(text, NEGATIVE);
  // A negated positive word reads negative and the other way round.
  const positive = pos.plain + neg.negated;
  const negative = neg.plain + pos.negated;
  // "Good but ...": both sides present around a contrast word is a mixed comment, so no label.
  const hasContrast = CONTRAST.some((w) => signalPattern(w).test(text));
  if (hasContrast && positive > 0 && negative > 0) return null;
  if (hasContrast && positive > 0 && NEEDS.some((w) => signalPattern(w).test(text))) return null;
  if (positive - negative >= 1 && positive > negative) return { sentiment: 'positive', score: 1, source: 'lexicon' };
  if (negative - positive >= 1 && negative > positive) return { sentiment: 'negative', score: 1, source: 'lexicon' };
  if (positive > 0 && positive === negative) return null; // mixed comment
  const model = scoreText(raw);
  if ((model.sentiment === 'positive' || model.sentiment === 'negative') && model.sentimentScore >= LABEL_CONFIDENCE) {
    return { sentiment: model.sentiment, score: model.sentimentScore, source: 'model' };
  }
  return null;
}

module.exports = { scoreFeedbackComment, LABEL_CONFIDENCE };
