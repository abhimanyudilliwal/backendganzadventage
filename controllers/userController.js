const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { validateAdminUserPatch, validateIdParam } = require('../utils/validators');
const { errorResponse } = require('../utils/response');
const { logError, logInfo } = require('../utils/logger');

const listUsers = (req, res) => {
  db.query(
    'SELECT id, name, email, role, created_at FROM users ORDER BY id ASC',
    (err, results) => {
      if (err) {
        logError('List users failed', { error: err.message });
        return errorResponse(res, { message: 'Database error', statusCode: 500 });
      }
      res.json(results);
    }
  );
};

const updateUser = async (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid user id', statusCode: 400 });
  }
  const userId = Number(id);

  const parsed = validateAdminUserPatch(req.body);
  if (parsed.error) {
    return errorResponse(res, { message: parsed.error, errors: parsed.errors, statusCode: 400 });
  }

  if (userId === req.user.id && parsed.data.role && parsed.data.role !== 'admin') {
    return errorResponse(res, { message: 'You cannot remove your own admin role', statusCode: 400 });
  }

  try {
    const [rows] = await db.promise().query('SELECT id, role FROM users WHERE id = ?', [userId]);
    if (!rows.length) {
      return errorResponse(res, { message: 'User not found', statusCode: 404 });
    }

    const { name, email, role, password } = parsed.data;

    if (email) {
      const [taken] = await db.promise().query('SELECT id FROM users WHERE email = ? AND id != ?', [
        email,
        userId,
      ]);
      if (taken.length) {
        return errorResponse(res, {
          message: 'Email already in use',
          errors: { email: 'Email already registered' },
          statusCode: 409,
        });
      }
    }

    const fields = [];
    const vals = [];
    if (name !== undefined) {
      fields.push('name = ?');
      vals.push(name);
    }
    if (email !== undefined) {
      fields.push('email = ?');
      vals.push(email);
    }
    if (role !== undefined) {
      fields.push('role = ?');
      vals.push(role);
    }
    if (password !== undefined) {
      const hash = await bcrypt.hash(password, 10);
      fields.push('password = ?');
      vals.push(hash);
    }

    vals.push(userId);
    await db.promise().query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, vals);
    logInfo('User updated by admin', { targetUserId: userId, actorId: req.user.id });
    return res.json({ message: 'User updated' });
  } catch (error) {
    logError('Admin update user failed', { error: error.message });
    return errorResponse(res, { message: 'Error updating user', statusCode: 500 });
  }
};

const deleteUser = async (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid user id', statusCode: 400 });
  }
  const userId = Number(id);

  if (userId === req.user.id) {
    return errorResponse(res, { message: 'You cannot delete your own account', statusCode: 400 });
  }

  try {
    const [rows] = await db.promise().query('SELECT id, role FROM users WHERE id = ?', [userId]);
    if (!rows.length) {
      return errorResponse(res, { message: 'User not found', statusCode: 404 });
    }

    if (rows[0].role === 'admin') {
      const [cnt] = await db.promise().query('SELECT COUNT(*) AS c FROM users WHERE role = ?', ['admin']);
      if (Number(cnt[0]?.c) <= 1) {
        return errorResponse(res, { message: 'Cannot delete the last admin account', statusCode: 400 });
      }
    }

    await db.promise().query('DELETE FROM users WHERE id = ?', [userId]);
    logInfo('User deleted by admin', { targetUserId: userId, actorId: req.user.id });
    return res.json({ message: 'User deleted' });
  } catch (error) {
    logError('Admin delete user failed', { error: error.message });
    return errorResponse(res, { message: 'Error deleting user', statusCode: 500 });
  }
};

module.exports = { listUsers, updateUser, deleteUser };
