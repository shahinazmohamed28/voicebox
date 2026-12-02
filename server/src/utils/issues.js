// Keyword taxonomy for the automatic "most-mentioned issues" summary.
// Comments are matched case-insensitively in Arabic and English.
const ISSUE_KEYWORDS = {
  explanation_speed: ['سرعة', 'بسرعة', 'بطيء', 'سريع', 'fast', 'slow', 'speed', 'pace'],
  clarity: ['وضوح', 'مش واضح', 'غير واضح', 'مفهوم', 'unclear', 'clear', 'confusing', 'clarity'],
  interaction: ['تفاعل', 'مشاركة', 'نقاش', 'interaction', 'engage', 'discussion', 'participation'],
  organization: ['تنظيم', 'منظم', 'فوضى', 'organization', 'organized', 'disorganized', 'structure'],
  grading: ['تصحيح', 'درجات', 'امتحان', 'grading', 'grades', 'exam', 'marks'],
};

/** Count how many comments mention each issue keyword. */
function summarizeComments(comments) {
  const counts = {};
  for (const [issue, words] of Object.entries(ISSUE_KEYWORDS)) {
    counts[issue] = 0;
    for (const comment of comments) {
      const lower = String(comment || '').toLowerCase();
      if (words.some((w) => lower.includes(w.toLowerCase()))) counts[issue] += 1;
    }
  }
  return counts;
}

module.exports = { ISSUE_KEYWORDS, summarizeComments };
