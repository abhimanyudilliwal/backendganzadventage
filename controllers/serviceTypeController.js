const db = require('../config/db');
const { validateIdParam } = require('../utils/validators');
const { errorResponse } = require('../utils/response');
const { logInfo, logError } = require('../utils/logger');

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const listActiveServiceTypes = (req, res) => {
  db.query(
    'SELECT slug, label FROM service_types WHERE active = 1 ORDER BY sort_order ASC, label ASC',
    (err, rows) => {
      if (err) {
        logError('List service types failed', { error: err.message });
        return errorResponse(res, { message: 'Database error', statusCode: 500 });
      }
      res.json(rows);
    }
  );
};

const listAllServiceTypes = (req, res) => {
  db.query(
    'SELECT id, slug, label, active, sort_order, created_at FROM service_types ORDER BY sort_order ASC, label ASC',
    (err, rows) => {
      if (err) {
        logError('List all service types failed', { error: err.message });
        return errorResponse(res, { message: 'Database error', statusCode: 500 });
      }
      res.json(rows);
    }
  );
};

const createServiceType = (req, res) => {
  const slugRaw = typeof req.body.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
  const label = typeof req.body.label === 'string' ? req.body.label.trim() : '';
  const sortOrder = Number.parseInt(req.body.sort_order ?? req.body.sortOrder ?? '0', 10);

  if (!slugRaw || !SLUG_RE.test(slugRaw) || slugRaw.length > 64) {
    return errorResponse(res, {
      message: 'Invalid slug: use lowercase letters, numbers, single hyphens (e.g. bike, river-rafting)',
      statusCode: 400,
    });
  }
  if (!label || label.length < 2 || label.length > 120) {
    return errorResponse(res, { message: 'Label must be 2–120 characters', statusCode: 400 });
  }

  const so = Number.isFinite(sortOrder) ? sortOrder : 0;

  db.query(
    'INSERT INTO service_types (slug, label, active, sort_order) VALUES (?, ?, 1, ?)',
    [slugRaw, label, so],
    (err, result) => {
      if (err) {
        if (err.code === 'ER_DUP_ENTRY') {
          return errorResponse(res, { message: 'This type slug already exists', statusCode: 409 });
        }
        logError('Create service type failed', { error: err.message });
        return errorResponse(res, { message: 'Database error', statusCode: 500 });
      }
      logInfo('Service type created', { id: result.insertId, slug: slugRaw });
      res.status(201).json({ message: 'Service type created', id: result.insertId });
    }
  );
};

const updateServiceType = (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid id', statusCode: 400 });
  }

  const updates = [];
  const params = [];

  if (req.body.label !== undefined) {
    const label = typeof req.body.label === 'string' ? req.body.label.trim() : '';
    if (label.length < 2 || label.length > 120) {
      return errorResponse(res, { message: 'Label must be 2–120 characters', statusCode: 400 });
    }
    updates.push('label = ?');
    params.push(label);
  }
  if (req.body.active !== undefined) {
    const active = req.body.active === true || req.body.active === 1 || req.body.active === '1' ? 1 : 0;
    updates.push('active = ?');
    params.push(active);
  }
  if (req.body.sort_order !== undefined || req.body.sortOrder !== undefined) {
    const so = Number.parseInt(req.body.sort_order ?? req.body.sortOrder, 10);
    if (!Number.isFinite(so)) {
      return errorResponse(res, { message: 'Invalid sort_order', statusCode: 400 });
    }
    updates.push('sort_order = ?');
    params.push(so);
  }

  if (updates.length === 0) {
    return errorResponse(res, { message: 'Send label, active, and/or sort_order', statusCode: 400 });
  }

  params.push(id);

  db.query(`UPDATE service_types SET ${updates.join(', ')} WHERE id = ?`, params, (err, result) => {
    if (err) {
      logError('Update service type failed', { error: err.message });
      return errorResponse(res, { message: 'Database error', statusCode: 500 });
    }
    if (result.affectedRows === 0) {
      return errorResponse(res, { message: 'Service type not found', statusCode: 404 });
    }
    logInfo('Service type updated', { id });
    res.json({ message: 'Service type updated' });
  });
};

const deleteServiceType = (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid id', statusCode: 400 });
  }

  db.query('SELECT slug FROM service_types WHERE id = ?', [id], (err, rows) => {
    if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
    if (!rows.length) return errorResponse(res, { message: 'Service type not found', statusCode: 404 });
    const slug = rows[0].slug;

    db.query('SELECT COUNT(*) AS c FROM services WHERE type = ?', [slug], (cErr, cRows) => {
      if (cErr) return errorResponse(res, { message: 'Database error', statusCode: 500 });
      if (cRows[0].c > 0) {
        return errorResponse(res, {
          message: 'Cannot delete: services still use this type. Deactivate it instead.',
          statusCode: 409,
        });
      }

      db.query('DELETE FROM service_types WHERE id = ?', [id], (dErr) => {
        if (dErr) {
          logError('Delete service type failed', { error: dErr.message });
          return errorResponse(res, { message: 'Database error', statusCode: 500 });
        }
        logInfo('Service type deleted', { id, slug });
        res.json({ message: 'Service type deleted' });
      });
    });
  });
};

/** Used by service controller: ensure type slug exists and is active. */
function assertActiveServiceType(type, callback) {
  db.query(
    'SELECT 1 FROM service_types WHERE slug = ? AND active = 1 LIMIT 1',
    [type],
    (err, rows) => {
      if (err) return callback(err);
      if (!rows.length) return callback(new Error('INVALID_TYPE'));
      callback(null);
    }
  );
}

module.exports = {
  listActiveServiceTypes,
  listAllServiceTypes,
  createServiceType,
  updateServiceType,
  deleteServiceType,
  assertActiveServiceType,
};
