/**
 * Security sanitizers for client-supplied query input.
 *
 * Authentication (e.g. Auth0) answers "who is the caller"; it does NOT protect
 * the query layer. An authenticated caller can still inject Mongo operators
 * through filter/sort params, so these run on every list request.
 */

/**
 * Strip MongoDB operator-injection vectors from a client-supplied object.
 * Drops any key starting with '$' (e.g. $where, $ne, $gt) or containing '.'
 * (dotted-path traversal), recursively. Returns a new object; does not mutate.
 * @param {*} value - The client-supplied value (object, array, or primitive)
 * @returns {*} A sanitized copy with injection vectors removed
 */
function sanitizeFilter(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeFilter);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue; // drop the injection vector
      }
      clean[key] = sanitizeFilter(val);
    }
    return clean;
  }
  return value;
}

/**
 * Parse and sanitize a client-supplied sort param.
 * Accepts a JSON string of { field: 1 | -1 }. Rejects operator keys and
 * coerces direction to exactly 1 or -1. Throws on invalid JSON so the caller
 * can answer 400 instead of leaking a 500.
 * @param {String} sort - JSON string from the query, e.g. '{"createdAt":-1}'
 * @param {Object} fallback - Sort to use when sort is empty (default { _id: -1 })
 * @returns {Object} A safe sort object
 * @throws {SyntaxError} When sort is present but not valid JSON
 */
function sanitizeSort(sort, fallback = { _id: -1 }) {
  if (!sort) return fallback;

  const parsed = JSON.parse(sort); // may throw SyntaxError — caller maps to 400

  const safe = {};
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    for (const [field, dir] of Object.entries(parsed)) {
      if (field.startsWith('$') || field.includes('.')) continue;
      safe[field] = dir === -1 || dir === '-1' ? -1 : 1;
    }
  }
  return Object.keys(safe).length > 0 ? safe : fallback;
}

/**
 * Escape regular-expression metacharacters in a user-supplied search term,
 * so it is matched literally and cannot trigger ReDoS or alter the pattern.
 * @param {String} term - Raw search term
 * @returns {String} The term with regex metacharacters escaped
 */
function escapeRegExp(term) {
  return String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Clamp a client-supplied page-size to a hard maximum, with a default.
 * @param {*} limit - Raw limit from the query
 * @param {Number} max - Hard cap (default 100)
 * @param {Number} fallback - Used when limit is missing/invalid (default 10)
 * @returns {Number} A safe, bounded limit
 */
function clampLimit(limit, max = 100, fallback = 10) {
  const n = parseInt(limit, 10);
  if (Number.isNaN(n) || n < 1) return fallback;
  return Math.min(n, max);
}

module.exports = { sanitizeFilter, sanitizeSort, escapeRegExp, clampLimit };
