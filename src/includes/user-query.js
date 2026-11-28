// src/includes/user-query.js
//
// Reads and validates the query string for GET /api/users.
// Kept free of Express and Mongoose so it is easy to test on its own.

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 50;
export const SORT_FIELDS = ['username', 'displayName', 'email', 'createdAt'];
export const SORT_ORDERS = ['asc', 'desc'];
export const MAX_KEYWORD_LENGTH = 100;

const WHOLE_NUMBER = /^\d+$/;

// Reads a whole number from the query string. A missing or empty value uses the fallback.
// Anything else (letters, decimals, negatives, repeated params, out of range) adds an error.
function readWholeNumber(raw, { name, fallback, min, max, errors }) {
  if (raw === undefined || raw === '') {
    return fallback;
  }

  const rangeText = max === undefined ? `${min} or more` : `from ${min} to ${max}`;
  const message = `${name} must be a whole number ${rangeText}.`;

  // A repeated param (?page=1&page=2) arrives as an array, so typeof also catches that.
  if (typeof raw !== 'string' || !WHOLE_NUMBER.test(raw)) {
    errors.push(message);
    return fallback;
  }

  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < min || (max !== undefined && number > max)) {
    errors.push(message);
    return fallback;
  }

  return number;
}

// Reads a value that must be one of a fixed list (an allow-list).
function readChoice(raw, { name, choices, fallback, errors }) {
  if (raw === undefined || raw === '') {
    return fallback;
  }

  if (typeof raw !== 'string' || !choices.includes(raw)) {
    errors.push(`${name} must be one of: ${choices.join(', ')}.`);
    return fallback;
  }

  return raw;
}

// Reads the keyword search text. Missing, blank or whitespace-only means "no search" (null).
function readKeyword(raw, { name, maxLength, errors }) {
  if (raw === undefined) {
    return null;
  }

  // Must be plain text: this rejects repeated params and objects like ?q[$ne]=x.
  if (typeof raw !== 'string' || raw.trim().length > maxLength) {
    errors.push(`${name} must be text of ${maxLength} characters or fewer.`);
    return null;
  }

  return raw.trim() || null;
}

// Turns special regular-expression characters into plain text, so a search for "(" or ".*"
// is looked up literally instead of being run as a pattern.
export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @param {object} query - req.query
 * @param {string[]} allowedRoles - role names the role filter accepts
 * @returns {{ errors: string[], values: { page: number, limit: number, sort: string, order: string, role: string|null, q: string|null } }}
 */
export function parseUserListQuery(query = {}, allowedRoles = []) {
  const errors = [];

  const values = {
    page: readWholeNumber(query.page, { name: 'page', fallback: DEFAULT_PAGE, min: 1, errors }),
    limit: readWholeNumber(query.limit, {
      name: 'limit',
      fallback: DEFAULT_LIMIT,
      min: 1,
      max: MAX_LIMIT,
      errors
    }),
    sort: readChoice(query.sort, { name: 'sort', choices: SORT_FIELDS, fallback: 'username', errors }),
    order: readChoice(query.order, { name: 'order', choices: SORT_ORDERS, fallback: 'asc', errors }),
    role: readChoice(query.role, { name: 'role', choices: allowedRoles, fallback: null, errors }),
    q: readKeyword(query.q, { name: 'q', maxLength: MAX_KEYWORD_LENGTH, errors })
  };

  return { errors, values };
}
