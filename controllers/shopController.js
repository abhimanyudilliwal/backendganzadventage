const db = require('../config/db');
const { validateShopCreatePayload, validateShopPatchPayload, validateIdParam } = require('../utils/validators');
const { errorResponse } = require('../utils/response');
const { logInfo, logError } = require('../utils/logger');

const LISTING_OWNER_ROLES = ['provider', 'admin'];

function shopDbErrorResponse(res, err, context) {
  logError(context, { code: err.code, message: err.message });
  if (err.code === 'ER_NO_SUCH_TABLE') {
    return errorResponse(res, {
      message: 'Database table provider_shops is missing. Run backend/config/migration_safe_updates.sql',
      statusCode: 503,
    });
  }
  if (err.code === 'ER_DATA_TOO_LONG' || err.code === 'WARN_DATA_TRUNCATED') {
    return errorResponse(res, {
      message:
        'Shop name does not fit the database column. In phpMyAdmin set column name to VARCHAR(120) and save the table.',
      statusCode: 400,
    });
  }
  if (err.code === 'ER_BAD_NULL_ERROR' || err.message?.includes('cannot be null')) {
    return errorResponse(res, {
      message: 'Invalid data for provider_shops. Check user_id and name columns allow NULL correctly.',
      statusCode: 400,
    });
  }
  return errorResponse(res, { message: 'Database error', statusCode: 500 });
}

async function assertListingOwnerUserId(userId) {
  const [rows] = await db.promise().query('SELECT id, role FROM users WHERE id = ?', [userId]);
  if (!rows.length) return { ok: false, status: 404, message: 'User not found' };
  if (!LISTING_OWNER_ROLES.includes(rows[0].role)) {
    return { ok: false, status: 400, message: 'Shop names can only be attached to provider or admin accounts' };
  }
  return { ok: true };
}

const listMyShops = async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      'SELECT id, user_id, name, created_at FROM provider_shops WHERE user_id = ? ORDER BY name ASC',
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    return shopDbErrorResponse(res, err, 'List my shops failed');
  }
};

const listShopsForUser = async (req, res) => {
  const { userId } = req.params;
  if (!validateIdParam(userId)) {
    return errorResponse(res, { message: 'Invalid user id', statusCode: 400 });
  }
  try {
    const check = await assertListingOwnerUserId(Number(userId));
    if (!check.ok) return errorResponse(res, { message: check.message, statusCode: check.status });
    const [rows] = await db.promise().query(
      'SELECT id, user_id, name, created_at FROM provider_shops WHERE user_id = ? ORDER BY name ASC',
      [userId]
    );
    res.json(rows);
  } catch (err) {
    logError('List shops for user failed', { error: err.message });
    return errorResponse(res, { message: 'Database error', statusCode: 500 });
  }
};

const listAllShopsAdmin = async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      `SELECT ps.id, ps.user_id, ps.name, ps.created_at,
              u.name AS owner_name, u.email AS owner_email, u.role AS owner_role
       FROM provider_shops ps
       JOIN users u ON u.id = ps.user_id
       ORDER BY ps.id DESC`
    );
    res.json(rows);
  } catch (err) {
    logError('List all shops failed', { error: err.message });
    return errorResponse(res, { message: 'Database error', statusCode: 500 });
  }
};

const createShop = async (req, res) => {
  const parsed = validateShopCreatePayload(req.body);
  if (parsed.error) {
    return errorResponse(res, { message: parsed.error, errors: parsed.errors, statusCode: 400 });
  }
  const { name, user_id: bodyUserId } = parsed.data;

  const sessionUserId = Number(req.user.id);
  if (!Number.isFinite(sessionUserId) || sessionUserId <= 0) {
    return errorResponse(res, { message: 'Invalid session. Please log in again.', statusCode: 401 });
  }

  let targetUserId = sessionUserId;
  if (req.user.role === 'admin' && bodyUserId !== undefined) {
    targetUserId = Number(bodyUserId);
  } else if (req.user.role !== 'admin' && bodyUserId !== undefined && Number(bodyUserId) !== sessionUserId) {
    return errorResponse(res, { message: 'Cannot create shop for another account', statusCode: 403 });
  }

  const check = await assertListingOwnerUserId(targetUserId);
  if (!check.ok) return errorResponse(res, { message: check.message, statusCode: check.status });

  try {
    const [result] = await db.promise().query('INSERT INTO provider_shops (user_id, name) VALUES (?, ?)', [
      targetUserId,
      name,
    ]);
    logInfo('Shop name created', { shopId: result.insertId, userId: targetUserId, actorId: req.user.id });
    res.status(201).json({ message: 'Shop name created', id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return errorResponse(res, {
        message: 'This shop name already exists for this account',
        errors: { name: 'Duplicate shop name' },
        statusCode: 409,
      });
    }
    return shopDbErrorResponse(res, err, 'Create shop failed');
  }
};

const updateShop = async (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid shop id', statusCode: 400 });
  }
  const parsed = validateShopPatchPayload(req.body);
  if (parsed.error) {
    return errorResponse(res, { message: parsed.error, errors: parsed.errors, statusCode: 400 });
  }
  const { name } = parsed.data;

  try {
    const [rows] = await db.promise().query('SELECT id, user_id, name FROM provider_shops WHERE id = ?', [id]);
    if (!rows.length) return errorResponse(res, { message: 'Shop not found', statusCode: 404 });
    const shop = rows[0];
    if (req.user.role !== 'admin' && shop.user_id !== req.user.id) {
      return errorResponse(res, { message: 'Not authorized', statusCode: 403 });
    }

    await db.promise().query('UPDATE provider_shops SET name = ? WHERE id = ?', [name, id]);
    logInfo('Shop name updated', { shopId: id, actorId: req.user.id });
    res.json({ message: 'Shop name updated' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return errorResponse(res, {
        message: 'This shop name already exists for this account',
        errors: { name: 'Duplicate shop name' },
        statusCode: 409,
      });
    }
    logError('Update shop failed', { error: err.message });
    return errorResponse(res, { message: 'Database error', statusCode: 500 });
  }
};

const deleteShop = async (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid shop id', statusCode: 400 });
  }
  try {
    const [rows] = await db.promise().query('SELECT id, user_id FROM provider_shops WHERE id = ?', [id]);
    if (!rows.length) return errorResponse(res, { message: 'Shop not found', statusCode: 404 });
    if (req.user.role !== 'admin' && rows[0].user_id !== req.user.id) {
      return errorResponse(res, { message: 'Not authorized', statusCode: 403 });
    }
    await db.promise().query('DELETE FROM provider_shops WHERE id = ?', [id]);
    logInfo('Shop name deleted', { shopId: id, actorId: req.user.id });
    res.json({ message: 'Shop name deleted' });
  } catch (err) {
    logError('Delete shop failed', { error: err.message });
    return errorResponse(res, { message: 'Database error', statusCode: 500 });
  }
};

module.exports = {
  listMyShops,
  listShopsForUser,
  listAllShopsAdmin,
  createShop,
  updateShop,
  deleteShop,
};
