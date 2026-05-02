const db = require('../config/db');
const { validateServicePayload, validateIdParam } = require('../utils/validators');
const { successResponse, errorResponse } = require('../utils/response');
const { logInfo, logError } = require('../utils/logger');
const { assertActiveServiceType } = require('./serviceTypeController');

const TYPE_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function parseServiceTypesQuery(type, types) {
  if (types !== undefined && types !== null && String(types).trim() !== '') {
    const parts = String(types)
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const unique = [...new Set(parts)].slice(0, 12);
    for (const s of unique) {
      if (!s || s.length > 64 || !TYPE_SLUG_RE.test(s)) {
        return { error: 'Invalid types query' };
      }
    }
    if (unique.length) return { list: unique };
  }
  if (type !== undefined && type !== null && String(type).trim() !== '') {
    const s = String(type).trim().toLowerCase();
    if (!s || s.length > 64 || !TYPE_SLUG_RE.test(s)) {
      return { error: 'Invalid type query' };
    }
    return { list: [s] };
  }
  return { list: null };
}

/** Comma-separated OR match on title / description (each term 2–48 chars, max 16 terms). */
function parseSearchTerms(rawSearch) {
  if (rawSearch === undefined || rawSearch === null) return null;
  const trimmed = String(rawSearch).trim();
  if (!trimmed) return null;
  const parts = trimmed
    .split(',')
    .map((s) => s.trim().toLowerCase().replace(/[%_\\]/g, ''))
    .filter((s) => s.length >= 2 && s.length <= 48)
    .slice(0, 16);
  return parts.length ? parts : null;
}

function assertActiveServiceTypePromise(type) {
  return new Promise((resolve, reject) => {
    assertActiveServiceType(type, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

async function titleMatchesShopForUser(providerId, title) {
  const [shops] = await db.promise().query(
    'SELECT id FROM provider_shops WHERE user_id = ? AND name = ? LIMIT 1',
    [providerId, title]
  );
  return shops.length > 0;
}

const getAllServices = (req, res) => {
  const { type, types, location, page, limit, provider_id: providerIdQuery, search: searchQuery } = req.query;
  const hasPagination = Number.isInteger(Number(page)) || Number.isInteger(Number(limit));
  const pageNumber = Math.max(1, Number.parseInt(page || '1', 10));
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(limit || '12', 10)));
  const offset = (pageNumber - 1) * pageSize;

  let providerFilter = null;
  if (providerIdQuery !== undefined && providerIdQuery !== null && String(providerIdQuery).trim() !== '') {
    if (!validateIdParam(providerIdQuery)) {
      return errorResponse(res, { message: 'Invalid provider_id', statusCode: 400 });
    }
    providerFilter = Number(providerIdQuery);
  }

  let query = `
    SELECT s.id, s.title, s.type, s.price, s.location, s.phone, s.image, s.description, s.combo_items, s.provider_id, s.created_at, u.name as provider_name,
           COALESCE(st.label, s.type) AS type_label
    FROM services s 
    JOIN users u ON s.provider_id = u.id
    LEFT JOIN service_types st ON st.slug = s.type
    WHERE 1=1
  `;
  const params = [];

  if (providerFilter !== null) {
    query += ' AND s.provider_id = ?';
    params.push(providerFilter);
  }
  const typeParse = parseServiceTypesQuery(type, types);
  if (typeParse.error) {
    return errorResponse(res, { message: typeParse.error, statusCode: 400 });
  }
  if (typeParse.list && typeParse.list.length) {
    query += ` AND s.type IN (${typeParse.list.map(() => '?').join(', ')})`;
    params.push(...typeParse.list);
  }
  if (location) {
    query += ' AND s.location LIKE ?';
    params.push(`%${location}%`);
  }

  const searchTerms = parseSearchTerms(searchQuery);
  if (searchTerms?.length) {
    const sub = searchTerms
      .map(
        () =>
          "(LOWER(s.title) LIKE ? OR LOWER(COALESCE(s.description, '')) LIKE ? OR LOWER(COALESCE(s.combo_items, '')) LIKE ?)"
      )
      .join(' OR ');
    query += ` AND (${sub})`;
    for (const t of searchTerms) {
      const like = `%${t}%`;
      params.push(like, like, like);
    }
  }

  query += ' ORDER BY s.created_at DESC';
  if (hasPagination) {
    query += ' LIMIT ? OFFSET ?';
    params.push(pageSize, offset);
  }

  db.query(query, params, (err, results) => {
    if (err) {
      logError('Get all services failed', { error: err.message });
      return errorResponse(res, { message: 'Database error', statusCode: 500 });
    }

    if (!hasPagination) {
      return res.json(results);
    }

    let countQuery = 'SELECT COUNT(*) AS total FROM services s WHERE 1=1';
    const countParams = [];
    if (providerFilter !== null) {
      countQuery += ' AND s.provider_id = ?';
      countParams.push(providerFilter);
    }
    if (typeParse.list && typeParse.list.length) {
      countQuery += ` AND s.type IN (${typeParse.list.map(() => '?').join(', ')})`;
      countParams.push(...typeParse.list);
    }
    if (location) {
      countQuery += ' AND s.location LIKE ?';
      countParams.push(`%${location}%`);
    }
    if (searchTerms?.length) {
      const sub = searchTerms
        .map(
          () =>
            "(LOWER(s.title) LIKE ? OR LOWER(COALESCE(s.description, '')) LIKE ? OR LOWER(COALESCE(s.combo_items, '')) LIKE ?)"
        )
        .join(' OR ');
      countQuery += ` AND (${sub})`;
      for (const t of searchTerms) {
        const like = `%${t}%`;
        countParams.push(like, like, like);
      }
    }

    db.query(countQuery, countParams, (countErr, countRows) => {
      if (countErr) {
        logError('Services pagination count failed', { error: countErr.message });
        return errorResponse(res, { message: 'Database error', statusCode: 500 });
      }
      return successResponse(res, {
        message: 'Services fetched successfully',
        data: {
          items: results,
          pagination: {
            page: pageNumber,
            limit: pageSize,
            total: countRows[0]?.total || 0,
          },
        },
      });
    });
  });
};

const getServiceById = (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid service id', statusCode: 400 });
  }
  db.query(
    `SELECT s.id, s.title, s.type, s.price, s.location, s.phone, s.image, s.description, s.combo_items, s.provider_id, s.created_at,
            u.name as provider_name, u.email as provider_email,
            COALESCE(st.label, s.type) AS type_label
     FROM services s 
     JOIN users u ON s.provider_id = u.id 
     LEFT JOIN service_types st ON st.slug = s.type
     WHERE s.id = ?`,
    [id],
    (err, results) => {
      if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
      if (results.length === 0) return errorResponse(res, { message: 'Service not found', statusCode: 404 });
      res.json(results[0]);
    }
  );
};

const createService = async (req, res) => {
  const result = validateServicePayload(req.body);
  if (result.error) {
    return errorResponse(res, { message: result.error, errors: result.errors, statusCode: 400 });
  }
  const { title, type, price, location, phone, image, description, combo_items, provider_id: bodyProviderId } =
    result.data;

  let providerId = req.user.id;
  if (req.user.role === 'admin') {
    if (bodyProviderId !== undefined) {
      providerId = bodyProviderId;
    }
  } else if (bodyProviderId !== undefined && Number(bodyProviderId) !== req.user.id) {
    return errorResponse(res, { message: 'Invalid listing owner', statusCode: 400 });
  }

  try {
    const [users] = await db.promise().query('SELECT id, role FROM users WHERE id = ?', [providerId]);
    if (!users.length) {
      return errorResponse(res, { message: 'Listing owner not found', statusCode: 404 });
    }
    if (!['provider', 'admin'].includes(users[0].role)) {
      return errorResponse(res, {
        message: 'Listing owner must be a provider or admin account',
        statusCode: 400,
      });
    }

    try {
      await assertActiveServiceTypePromise(type);
    } catch (typeErr) {
      if (typeErr && typeErr.message === 'INVALID_TYPE') {
        return errorResponse(res, {
          message: 'Unknown or inactive service type. Add or enable it under admin service types.',
          statusCode: 400,
        });
      }
      logError('Service type check failed', { error: typeErr.message });
      return errorResponse(res, { message: 'Database error', statusCode: 500 });
    }

    const shopOk = await titleMatchesShopForUser(providerId, title);
    if (!shopOk) {
      return errorResponse(res, {
        message: 'Title must be one of the listing owner’s saved shop names.',
        errors: { title: 'Choose a shop / display name from the list, or add one first' },
        statusCode: 400,
      });
    }

    const [insertResult] = await db.promise().query(
      'INSERT INTO services (title, type, price, location, phone, image, description, combo_items, provider_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [title, type, price, location, phone, image, description, JSON.stringify(combo_items), providerId]
    );
    logInfo('Service created', { serviceId: insertResult.insertId, providerId });
    res.status(201).json({ message: 'Service created successfully', id: insertResult.insertId });
  } catch (err) {
    logError('Create service failed', { error: err.message });
    return errorResponse(res, { message: 'Error creating service', statusCode: 500 });
  }
};

const updateService = async (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid service id', statusCode: 400 });
  }
  const result = validateServicePayload(req.body);
  if (result.error) {
    return errorResponse(res, { message: result.error, errors: result.errors, statusCode: 400 });
  }
  const { title, type, price, location, phone, image, description, combo_items } = result.data;

  try {
    const ownerSql =
      req.user.role === 'admin'
        ? 'SELECT id, provider_id FROM services WHERE id = ?'
        : 'SELECT id, provider_id FROM services WHERE id = ? AND provider_id = ?';
    const ownerParams = req.user.role === 'admin' ? [id] : [id, req.user.id];
    const [svcRows] = await db.promise().query(ownerSql, ownerParams);
    if (!svcRows.length) {
      return errorResponse(res, { message: 'Not authorized to update this service', statusCode: 403 });
    }
    const providerId = svcRows[0].provider_id;

    try {
      await assertActiveServiceTypePromise(type);
    } catch (typeErr) {
      if (typeErr && typeErr.message === 'INVALID_TYPE') {
        return errorResponse(res, {
          message: 'Unknown or inactive service type. Add or enable it under admin service types.',
          statusCode: 400,
        });
      }
      logError('Service type check failed', { error: typeErr.message });
      return errorResponse(res, { message: 'Database error', statusCode: 500 });
    }

    const shopOk = await titleMatchesShopForUser(providerId, title);
    if (!shopOk) {
      return errorResponse(res, {
        message: 'Title must be one of the listing owner’s saved shop names.',
        errors: { title: 'Choose a shop / display name from the list, or add one first' },
        statusCode: 400,
      });
    }

    await db.promise().query(
      'UPDATE services SET title=?, type=?, price=?, location=?, phone=?, image=?, description=?, combo_items=? WHERE id=?',
      [title, type, price, location, phone, image, description, JSON.stringify(combo_items), id]
    );
    logInfo('Service updated', { serviceId: id, actorId: req.user.id });
    res.json({ message: 'Service updated successfully' });
  } catch (err) {
    logError('Update service failed', { error: err.message });
    return errorResponse(res, { message: 'Error updating service', statusCode: 500 });
  }
};

const deleteService = (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid service id', statusCode: 400 });
  }

  const ownerCheck = req.user.role === 'admin'
    ? 'SELECT id FROM services WHERE id = ?'
    : 'SELECT id FROM services WHERE id = ? AND provider_id = ?';
  const ownerParams = req.user.role === 'admin' ? [id] : [id, req.user.id];

  db.query(ownerCheck, ownerParams, (err, results) => {
    if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
    if (results.length === 0) return errorResponse(res, { message: 'Not authorized to delete this service', statusCode: 403 });

    db.query('DELETE FROM services WHERE id = ?', [id], (err) => {
      if (err) return errorResponse(res, { message: 'Error deleting service', statusCode: 500 });
      logInfo('Service deleted', { serviceId: id, actorId: req.user.id });
      res.json({ message: 'Service deleted successfully' });
    });
  });
};

const getProviderServices = (req, res) => {
  db.query(
    `SELECT s.id, s.title, s.type, s.price, s.location, s.phone, s.image, s.description, s.combo_items, s.provider_id, s.created_at,
            COALESCE(st.label, s.type) AS type_label
     FROM services s
     LEFT JOIN service_types st ON st.slug = s.type
     WHERE s.provider_id = ? ORDER BY s.created_at DESC`,
    [req.user.id],
    (err, results) => {
      if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
      res.json(results);
    }
  );
};

module.exports = {
  getAllServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
  getProviderServices,
};
