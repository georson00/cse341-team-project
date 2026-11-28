// src/includes/user-update.js
//
// Checks the JSON body of PUT /api/users/:id and keeps only the fields people are
// allowed to change. Free of Express and Mongoose so it is easy to test on its own.

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_DISPLAY_NAME_LENGTH = 60;

const asText = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * @param {object} body - req.body
 * @param {string[]} allowedRoles - role names a role change may use
 * @returns {{ errors: string[], changes: object }}
 *   changes only ever contains displayName, username, email and role. Any other
 *   field in the body (like passwordHash or _id) is ignored on purpose.
 */
export function parseUserUpdate(body, allowedRoles = []) {
  if (body === undefined || body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Request body must be a JSON object.'], changes: {} };
  }

  const errors = [];
  const changes = {};

  if (body.displayName !== undefined) {
    const displayName = asText(body.displayName);
    if (!displayName || displayName.length > MAX_DISPLAY_NAME_LENGTH) {
      errors.push(`displayName is required (${MAX_DISPLAY_NAME_LENGTH} characters max).`);
    } else {
      changes.displayName = displayName;
    }
  }

  if (body.username !== undefined) {
    const username = asText(body.username).toLowerCase();
    if (!USERNAME_PATTERN.test(username)) {
      errors.push('username must be 3-30 characters: letters, numbers, dots, dashes or underscores.');
    } else {
      changes.username = username;
    }
  }

  if (body.email !== undefined) {
    const email = asText(body.email).toLowerCase();
    if (!EMAIL_PATTERN.test(email)) {
      errors.push('email must be a valid email address.');
    } else {
      changes.email = email;
    }
  }

  if (body.role !== undefined) {
    if (typeof body.role !== 'string' || !allowedRoles.includes(body.role)) {
      errors.push(`role must be one of: ${allowedRoles.join(', ')}.`);
    } else {
      changes.role = body.role;
    }
  }

  if (errors.length === 0 && Object.keys(changes).length === 0) {
    errors.push('Provide at least one of: displayName, username, email, role.');
  }

  return { errors, changes };
}
