// Live hint for anonymous text boxes. It mirrors server/src/utils/identityScan.js in a
// simplified form: the server is the real check and rejects IDs, emails and phone numbers.
// This only warns while the student is typing.
const ARABIC_DIGITS = /[\u0660-\u0669\u06f0-\u06f9]/g;

function toAscii(text) {
  return String(text || '').replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf)));
}

/** Returns 'identifier' (ID, email or phone), 'name' (a name phrase) or null. */
export function findIdentityHint(text) {
  const clean = toAscii(text);
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(clean)) return 'identifier';
  if (/(?<!\d)\d{9}(?!\d)/.test(clean) || /(?<!\d)\d{3}[ -]\d{3}[ -]\d{3}(?!\d)/.test(clean)) return 'identifier';
  if (/(?<!\d)(?:\+?20|0020)?[ -]?0?1[0125][ -]?\d{3,4}[ -]?\d{4}(?!\d)/.test(clean)) return 'identifier';
  const folded = String(text || '').toLowerCase().replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0649/g, '\u064a');
  if (/\b(?:my name is|my name's|i am called|i'm called|call me)\b/.test(folded)) return 'name';
  if (/(?<![\u0621-\u064a])(?:\u0627\u0646\u0627\s+)?\u0627\u0633\u0645\u064a(?![\u0621-\u064a])/.test(folded)) return 'name';
  return null;
}
