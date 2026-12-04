/**
 * Identity scan for anonymous free text (complaints filed anonymously, feedback comments).
 *
 * A student can break their own anonymity by typing a university ID, an email or a phone
 * number into the text box. This scan catches those patterns before anything is stored.
 * It is plain pattern matching, not machine learning, so it is easy to explain and test.
 *
 *  - findIdentifier(text) -> 'university_id' | 'email' | 'phone' | null   (the API rejects)
 *  - hasNameIntro(text)   -> true when the text introduces a name, e.g. "my name is" or
 *                            "أنا اسمي" (the API accepts but warns, because a phrase like
 *                            that is a hint, not proof)
 *
 * Arabic-Indic digits (٠-٩) and Persian digits (۰-۹) are read as ordinary digits.
 *
 * Limits: a name written without an introducing phrase is not detected, a number spelled
 * out in words is not detected, and an obfuscated email ("name at gmail dot com") is not
 * detected. The UI therefore still tells the student not to write identifying details.
 */
const ARABIC_INDIC = /[\u0660-\u0669]/g;
const PERSIAN = /[\u06f0-\u06f9]/g;

function normaliseDigits(text) {
  return String(text || '')
    .replace(ARABIC_INDIC, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(PERSIAN, (d) => String(d.charCodeAt(0) - 0x06f0));
}

const EMAIL = /[^\s@<>()[\]]+@[^\s@<>()[\]]+\.[^\s@<>()[\]]+/;
const ID_PLAIN = /(?<!\d)\d{9}(?!\d)/;
const ID_GROUPED = /(?<!\d)\d{3}[ -]\d{3}[ -]\d{3}(?!\d)/;
const NUMBER_RUN = /\+?\d(?:[\d\s().-]*\d)?/g;
// Egyptian mobile: 01x xxxx xxxx, with or without 0, +20, 0020.
const EG_MOBILE = /^(?:0020|20)?0?1[0125]\d{8}$/;

function looksLikePhone(run) {
  const digits = run.replace(/\D/g, '');
  if (EG_MOBILE.test(digits)) return true;
  // Any international number written with a leading +.
  return run.trim().startsWith('+') && digits.length >= 10 && digits.length <= 15;
}

function findIdentifier(text) {
  const clean = normaliseDigits(text);
  if (!clean) return null;
  if (EMAIL.test(clean)) return 'email';
  const runs = clean.match(NUMBER_RUN) || [];
  if (runs.some(looksLikePhone)) return 'phone';
  if (ID_PLAIN.test(clean) || ID_GROUPED.test(clean)) return 'university_id';
  return null;
}

// Arabic is compared after folding alef, yaa and taa marbuta, like the ML tokeniser does.
function foldArabic(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u0623\u0625\u0622]/g, '\u0627')
    .replace(/\u0649|\u0626/g, '\u064a');
}

const NAME_EN = /\b(?:my name is|my name's|i am called|i'm called|call me)\b/;
const NAME_AR = /(?<![\u0621-\u064a])(?:\u0627\u0646\u0627\s+)?\u0627\u0633\u0645\u064a(?![\u0621-\u064a])/;

function hasNameIntro(text) {
  const folded = foldArabic(text);
  return NAME_EN.test(folded) || NAME_AR.test(folded);
}

module.exports = { findIdentifier, hasNameIntro, normaliseDigits };
