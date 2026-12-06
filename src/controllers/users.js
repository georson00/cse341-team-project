// src/controllers/users.js
import mongoose from 'mongoose';
import { parseUserUpdate } from '../includes/user-update.js';
import { ROLE_NAMES } from '../models/schemas/roles.js';
import {
  countAdmins,
  deleteUser,
  findUserById,
  listUsers,
  updateUser
} from '../models/users.js';

const isAdmin = (user) => user.role === ROLE_NAMES.ADMIN;

// Anyone may manage their own account. Admins may manage any account.
const canManage = (viewer, targetId) => isAdmin(viewer) || viewer.id === targetId;

// express-session uses callbacks, so wrap them to use async/await.
const saveSession = (req) =>
  new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });

const destroySession = (req) =>
  new Promise((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()));
  });

/* =========================================================================
 * Page controller
 * ========================================================================= */

// GET /users (protected with requirePageLogin). The table is filled in by
// public/js/users-admin.js, which calls the API below.
export function usersAdminPage(req, res) {
  return res.status(200).render('users', { title: 'User Admin' });
}

/* =========================================================================
 * API controllers (all protected with requireApiLogin in the routes)
 * ========================================================================= */

// GET /api/users: admins get every user, everyone else gets only themselves.
export async function getUsers(req, res) {
  try {
    const users = await listUsers(isAdmin(req.user) ? {} : { onlyUserId: req.user.id });
    return res.status(200).json({ users });
  } catch (error) {
    console.error('Error listing users:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

// PUT /api/users/:id
export async function updateUserById(req, res) {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid user id' });
  }
  if (!canManage(req.user, id)) {
    return res.status(403).json({ message: 'Forbidden' });
  }

  const { errors, changes } = parseUserUpdate(req.body, Object.values(ROLE_NAMES));
  if (errors.length > 0) {
    return res.status(400).json({ message: errors.join(' '), errors });
  }

  const isSelf = req.user.id === id;

  if (changes.role !== undefined) {
    // Without this check a customer could make themselves an admin.
    if (!isAdmin(req.user)) {
      return res.status(403).json({ message: 'Only admins can change roles' });
    }
    // An admin changing their own role could leave the site with no admin.
    if (isSelf && changes.role !== req.user.role) {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }
  }

  try {
    const user = await updateUser(id, changes);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (isSelf) {
      // Keep the signed-in user's session in step with their new details.
      Object.assign(req.session.user, {
        displayName: user.displayName,
        username: user.username,
        email: user.email
      });
      await saveSession(req);
    }

    return res.status(200).json({ user });
  } catch (error) {
    // 11000 = duplicate key (another account already has that username or email).
    if (error?.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || 'username or email';
      return res.status(409).json({ message: `That ${field} is already in use` });
    }
    if (error?.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    console.error('Error updating user:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/users/:id
export async function deleteUserById(req, res) {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid user id' });
  }
  if (!canManage(req.user, id)) {
    return res.status(403).json({ message: 'Forbidden' });
  }

  try {
    const target = await findUserById(id);
    if (!target) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Never delete the only admin, or nobody could manage the site any more.
    if (target.role === ROLE_NAMES.ADMIN && (await countAdmins()) <= 1) {
      return res.status(409).json({ message: 'You cannot delete the last admin' });
    }

    await deleteUser(id);

    if (req.user.id === id) {
      // They deleted their own account, so sign them out as well.
      await destroySession(req);
      res.clearCookie('kizuna.sid', { path: '/' });
    }

    return res.status(204).send();
  } catch (error) {
    console.error('Error deleting user:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
}
