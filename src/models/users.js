// src/models/users.js
import bcrypt from 'bcrypt';
import User from './schemas/users.js';
import Role, { ROLE_NAMES } from './schemas/roles.js';
import { escapeRegex } from '../includes/user-query.js';

// bcrypt cost factor: high enough to slow down brute-force attacks,
// low enough to keep sign-in fast.
const SALT_ROUNDS = 12;

/**
 * Creates a new user with the customer role.
 * The role is always assigned here on the server, never taken from the form,
 * so nobody can register themselves as an admin.
 * Throws if the customer role has not been seeded (run `npm run db:import`).
 */
export async function createUser({ displayName, username, email, password }) {
  const customerRole = await Role.findOne({ name: ROLE_NAMES.CUSTOMER });

  if (!customerRole) {
    throw new Error('Customer role is missing. Run "npm run db:import".');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  return User.create({
    displayName,
    username,
    email,
    passwordHash,
    role: customerRole._id
  });
}

// Returns the user with this email (with the role populated), or null.
export async function findUserByEmail(email) {
  return User.findOne({ email: String(email).trim().toLowerCase() }).populate('role');
}

// Returns the user with this username (with the role populated), or null.
export async function findUserByUsername(username) {
  return User.findOne({ username: String(username).trim().toLowerCase() }).populate('role');
}

// Looks a user up by email or username, whichever the sign-in form received.
export async function findUserByLogin(identifier) {
  return String(identifier).includes('@')
    ? findUserByEmail(identifier)
    : findUserByUsername(identifier);
}

// True when the plain-text password matches the stored bcrypt hash.
export async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

/* =========================================================================
 * User admin (Feature Set 3): list, update and delete
 * ========================================================================= */

// The only user fields the user admin page ever receives (never the password hash).
function toPublicUser(user) {
  return {
    id: String(user._id),
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    role: user.role?.name ?? null,
    createdAt: user.createdAt
  };
}

/**
 * One page of users for the admin page, optionally filtered by role and/or a keyword.
 * Pass onlyUserId to limit the list to a single user (what a customer is allowed to see).
 * @returns {Promise<{ users: object[], totalItems: number }>}
 */
export async function listUsers({
  onlyUserId,
  page = 1,
  limit = 10,
  sort = 'username',
  order = 'asc',
  role = null,
  q = null
} = {}) {
  const filter = onlyUserId ? { _id: onlyUserId } : {};
  const direction = order === 'desc' ? -1 : 1;

  if (role) {
    // Users store the role's _id, so look the role up by name first.
    const roleDocument = await Role.findOne({ name: role });
    if (!roleDocument) {
      return { users: [], totalItems: 0 };
    }
    filter.role = roleDocument._id;
  }

  if (q) {
    // Case-insensitive "contains" match on any of the three fields.
    const keyword = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ displayName: keyword }, { username: keyword }, { email: keyword }];
  }

  const [users, totalItems] = await Promise.all([
    User.find(filter)
      .select('-passwordHash')
      .populate('role', 'name')
      // Case-insensitive sorting, so "alice" and "Bob" sort the way people expect.
      .collation({ locale: 'en', strength: 2 })
      // _id is a tie-breaker so users with equal values never swap between pages.
      .sort({ [sort]: direction, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter)
  ]);

  return { users: users.map(toPublicUser), totalItems };
}

// One user (public fields only), or null if there is no user with this id.
export async function findUserById(id) {
  const user = await User.findById(id).select('-passwordHash').populate('role', 'name').lean();
  return user ? toPublicUser(user) : null;
}

/**
 * Updates displayName, username, email and/or role (given as a role name).
 * Returns the updated user, or null if there is no user with this id.
 * Throws an error with code 11000 if the username or email is already taken.
 */
export async function updateUser(id, changes) {
  const update = { ...changes };

  if (changes.role) {
    // Users store the role's _id, so look the role up by name first.
    const role = await Role.findOne({ name: changes.role });
    if (!role) {
      throw new Error(`Role "${changes.role}" is missing. Run "npm run db:import".`);
    }
    update.role = role._id;
  }

  const user = await User.findByIdAndUpdate(id, update, { new: true, runValidators: true })
    .select('-passwordHash')
    .populate('role', 'name')
    .lean();

  return user ? toPublicUser(user) : null;
}

// Deletes the user. Returns true if a user was deleted, false if there was none.
export async function deleteUser(id) {
  const deleted = await User.findByIdAndDelete(id);
  return Boolean(deleted);
}

// How many admins exist (used to stop the last admin from being deleted).
export async function countAdmins() {
  const adminRole = await Role.findOne({ name: ROLE_NAMES.ADMIN });
  return adminRole ? User.countDocuments({ role: adminRole._id }) : 0;
}
