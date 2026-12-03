// Plain-text sanitiser for every free-text field the API stores.
// Feedback comments and complaint text are displayed in dashboards, exports and
// emails, so markup is stripped at write time instead of trusting every reader
// to escape it. Control characters and bidi overrides go too: they let a value
// rewrite how a line looks without changing what it says.

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const BIDI_OVERRIDES = /[\u202A-\u202E\u2066-\u2069]/g;
const HTML_TAG = /<\/?[a-zA-Z][^>]*>/g;

/**
 * Strip markup and control characters from a user-supplied string.
 * Returns null for empty input so callers can store SQL NULL.
 *
 * @param {unknown} value raw input
 * @param {{maxLength?: number, keepNewlines?: boolean}} options
 * @returns {string|null}
 */
function sanitizeText(value, { maxLength = 2000, keepNewlines = true } = {}) {
  if (value === null || value === undefined) return null;
  let text = String(value)
    .replace(CONTROL_CHARS, '')
    .replace(BIDI_OVERRIDES, '')
    .replace(HTML_TAG, ' ');
  if (keepNewlines) {
    text = text
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n');
  } else {
    text = text.replace(/\s+/g, ' ');
  }
  text = text.trim();
  if (!text) return null;
  return text.slice(0, maxLength);
}

module.exports = { sanitizeText };
