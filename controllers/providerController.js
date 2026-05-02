const db = require('../config/db');
const { errorResponse } = require('../utils/response');
const { logError } = require('../utils/logger');

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function isValidServiceTypeSlug(s) {
  return typeof s === 'string' && s.length >= 1 && s.length <= 64 && SLUG_RE.test(s);
}

/**
 * Public provider list for marketing pages.
 * - `?type=camping` — only providers with at least one service of that type.
 * - `?types=rafting,camping,combo` — providers with at least one service matching any slug.
 * - no query — providers who have at least one listing (any type).
 */
const listPublicProviders = (req, res) => {
  const rawType = req.query.type;
  const rawTypes = req.query.types;

  let typeFilters = null;

  if (rawTypes !== undefined && rawTypes !== null && String(rawTypes).trim() !== '') {
    const parts = String(rawTypes)
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const unique = [...new Set(parts)].slice(0, 12);
    for (const s of unique) {
      if (!isValidServiceTypeSlug(s)) {
        return errorResponse(res, { message: 'Invalid types query', statusCode: 400 });
      }
    }
    if (unique.length) typeFilters = unique;
  } else if (rawType !== undefined && rawType !== null && String(rawType).trim() !== '') {
    const s = String(rawType).trim().toLowerCase();
    if (!isValidServiceTypeSlug(s)) {
      return errorResponse(res, { message: 'Invalid type query', statusCode: 400 });
    }
    typeFilters = [s];
  }

  let sql;
  const params = [];

  if (typeFilters && typeFilters.length) {
    const placeholders = typeFilters.map(() => '?').join(', ');
    sql = `
      SELECT u.id, u.name, u.email, u.created_at,
             COUNT(DISTINCT s.id) AS listing_count
      FROM users u
      INNER JOIN services s ON s.provider_id = u.id AND s.type IN (${placeholders})
      WHERE u.role = 'provider'
      GROUP BY u.id, u.name, u.email, u.created_at
      ORDER BY u.name ASC
    `;
    params.push(...typeFilters);
  } else {
    sql = `
      SELECT u.id, u.name, u.email, u.created_at,
             COUNT(DISTINCT s.id) AS listing_count
      FROM users u
      INNER JOIN services s ON s.provider_id = u.id
      WHERE u.role = 'provider'
      GROUP BY u.id, u.name, u.email, u.created_at
      ORDER BY u.name ASC
    `;
  }

  db.query(sql, params, (err, rows) => {
    if (err) {
      logError('List public providers failed', { error: err.message });
      return errorResponse(res, { message: 'Database error', statusCode: 500 });
    }
    res.json(rows);
  });
};

module.exports = {
  listPublicProviders,
};
