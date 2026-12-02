// Small abuse filter. Real deployments would load a managed list;
// keeping it short and explicit makes the mechanism easy to explain.
const BANNED_WORDS = [
  'غبي', 'حمار', 'كلب', 'زبالة', 'قليل الادب',
  'stupid', 'idiot', 'moron', 'dumb', 'trash teacher',
];

/** Returns the matched banned word, or null when the text is clean. */
function findProfanity(text) {
  if (!text) return null;
  const lower = String(text).toLowerCase();
  for (const word of BANNED_WORDS) {
    if (lower.includes(word.toLowerCase())) return word;
  }
  return null;
}

module.exports = { findProfanity, BANNED_WORDS };
