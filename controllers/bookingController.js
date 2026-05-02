const db = require('../config/db');
const {
  validateBookingPayload,
  validateBookingStatus,
  validateIdParam,
  validateAdminBookingDetailsPatch,
} = require('../utils/validators');
const { errorResponse } = require('../utils/response');
const { logInfo, logError } = require('../utils/logger');

const generateBookingCode = () => `BK${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

const createBooking = async (req, res) => {
  const result = validateBookingPayload(req.body);
  if (result.error) {
    return errorResponse(res, { message: result.error, errors: result.errors, statusCode: 400 });
  }

  const { service_id, date, quantity } = result.data;

  try {
    const [services] = await db.promise().query(
      'SELECT id, title, type, price, location, phone FROM services WHERE id = ?',
      [service_id]
    );

    if (!services.length) {
      return errorResponse(res, { message: 'Service not found', statusCode: 404 });
    }

    const service = services[0];
    const total = Number(service.price) * quantity;

    const [duplicates] = await db.promise().query(
      `SELECT id FROM bookings
       WHERE user_id = ? AND service_id = ? AND date = ? AND status IN ('pending', 'confirmed')
       LIMIT 1`,
      [req.user.id, service_id, date]
    );
    if (duplicates.length) {
      return errorResponse(res, {
        message: 'Duplicate booking detected for this date and service',
        statusCode: 409,
      });
    }

    const bookingCode = generateBookingCode();

    const [insertResult] = await db.promise().query(
      'INSERT INTO bookings (booking_code, user_id, service_id, date, quantity, total, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [bookingCode, req.user.id, service_id, date, quantity, total, 'pending']
    );
    logInfo('Booking created', {
      bookingId: insertResult.insertId,
      bookingCode,
      userId: req.user.id,
      serviceId: service_id,
    });

    return res.status(201).json({
      message: 'Booking created successfully',
      bookingId: insertResult.insertId,
      bookingCode,
      id: insertResult.insertId,
      total,
      service: {
        id: service.id,
        title: service.title,
        type: service.type,
        location: service.location,
        phone: service.phone,
      },
      date,
      quantity,
      status: 'pending',
    });
  } catch (error) {
    logError('Create booking failed', { userId: req.user?.id, error: error.message });
    return errorResponse(res, { message: 'Error creating booking', statusCode: 500 });
  }
};

const getUserBookings = (req, res) => {
  db.query(
    `SELECT b.id, b.booking_code, b.user_id, b.service_id, b.date, b.quantity, b.total, b.status, b.created_at,
            s.title as service_title, s.type as service_type, s.location, s.image
     FROM bookings b
     JOIN services s ON b.service_id = s.id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC`,
    [req.user.id],
    (err, results) => {
      if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
      res.json(results);
    }
  );
};

const getProviderBookings = (req, res) => {
  db.query(
    `SELECT b.id, b.booking_code, b.user_id, b.service_id, b.date, b.quantity, b.total, b.status, b.created_at,
            s.title as service_title, s.type as service_type, s.location,
            u.name as user_name, u.email as user_email
     FROM bookings b
     JOIN services s ON b.service_id = s.id
     JOIN users u ON b.user_id = u.id
     WHERE s.provider_id = ?
     ORDER BY b.created_at DESC`,
    [req.user.id],
    (err, results) => {
      if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
      res.json(results);
    }
  );
};

const getAllBookings = (req, res) => {
  db.query(
    `SELECT b.id, b.booking_code, b.user_id, b.service_id, b.date, b.quantity, b.total, b.status, b.created_at,
            s.title as service_title, s.type as service_type,
            u.name as user_name, u.email as user_email,
            p.name as provider_name
     FROM bookings b
     JOIN services s ON b.service_id = s.id
     JOIN users u ON b.user_id = u.id
     JOIN users p ON s.provider_id = p.id
     ORDER BY b.created_at DESC`,
    (err, results) => {
      if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
      res.json(results);
    }
  );
};

const updateBookingStatus = (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid booking id', statusCode: 400 });
  }

  if (!validateBookingStatus(status)) {
    return errorResponse(res, { message: 'Invalid status', statusCode: 400 });
  }

  // Admin can update any booking; provider can only update bookings for their services
  let query, params;
  if (req.user.role === 'admin') {
    query = 'UPDATE bookings SET status = ? WHERE id = ?';
    params = [status, id];
  } else {
    query = `
      UPDATE bookings b
      JOIN services s ON b.service_id = s.id
      SET b.status = ?
      WHERE b.id = ? AND s.provider_id = ?
    `;
    params = [status, id, req.user.id];
  }

  db.query(query, params, (err, result) => {
    if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
    if (result.affectedRows === 0) return errorResponse(res, { message: 'Not authorized or booking not found', statusCode: 403 });
    logInfo('Booking status updated', { bookingId: id, status, actorId: req.user.id, role: req.user.role });
    res.json({ message: 'Booking status updated' });
  });
};

const cancelBooking = (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid booking id', statusCode: 400 });
  }
  db.query(
    'UPDATE bookings SET status = ? WHERE id = ? AND user_id = ? AND status = ?',
    ['cancelled', id, req.user.id, 'pending'],
    (err, result) => {
      if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
      if (result.affectedRows === 0) return errorResponse(res, { message: 'Cannot cancel this booking', statusCode: 403 });
      logInfo('Booking cancelled', { bookingId: id, userId: req.user.id });
      res.json({ message: 'Booking cancelled' });
    }
  );
};

const deleteBooking = (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid booking id', statusCode: 400 });
  }
  if (req.user.role !== 'admin') {
    return errorResponse(res, { message: 'Forbidden', statusCode: 403 });
  }
  db.query('DELETE FROM bookings WHERE id = ?', [id], (err, result) => {
    if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
    if (result.affectedRows === 0) return errorResponse(res, { message: 'Booking not found', statusCode: 404 });
    logInfo('Booking deleted', { bookingId: id, actorId: req.user.id });
    res.json({ message: 'Booking deleted' });
  });
};

const toDateOnlyString = (value) => {
  if (!value) return '';
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(value).slice(0, 10);
  return s;
};

const updateBookingDetails = async (req, res) => {
  const { id } = req.params;
  if (!validateIdParam(id)) {
    return errorResponse(res, { message: 'Invalid booking id', statusCode: 400 });
  }
  if (req.user.role !== 'admin') {
    return errorResponse(res, { message: 'Forbidden', statusCode: 403 });
  }

  const parsed = validateAdminBookingDetailsPatch(req.body);
  if (parsed.error) {
    return errorResponse(res, { message: parsed.error, errors: parsed.errors, statusCode: 400 });
  }

  try {
    const [rows] = await db.promise().query(
      `SELECT b.id, b.user_id, b.service_id, b.date, b.quantity, b.status, s.price
       FROM bookings b
       JOIN services s ON b.service_id = s.id
       WHERE b.id = ?`,
      [id]
    );
    if (!rows.length) {
      return errorResponse(res, { message: 'Booking not found', statusCode: 404 });
    }
    const row = rows[0];
    const nextDate =
      parsed.data.date !== undefined ? parsed.data.date : toDateOnlyString(row.date);
    const nextQty = parsed.data.quantity !== undefined ? parsed.data.quantity : Number(row.quantity);
    const total = Number(row.price) * nextQty;

    const [dup] = await db.promise().query(
      `SELECT id FROM bookings
       WHERE user_id = ? AND service_id = ? AND date = ? AND status IN ('pending', 'confirmed') AND id != ?
       LIMIT 1`,
      [row.user_id, row.service_id, nextDate, id]
    );
    if (dup.length) {
      return errorResponse(res, {
        message: 'Another active booking exists for this user, service and date',
        statusCode: 409,
      });
    }

    await db.promise().query('UPDATE bookings SET date = ?, quantity = ?, total = ? WHERE id = ?', [
      nextDate,
      nextQty,
      total,
      id,
    ]);
    logInfo('Booking details updated', { bookingId: id, actorId: req.user.id });
    return res.json({ message: 'Booking updated', date: nextDate, quantity: nextQty, total });
  } catch (error) {
    logError('Update booking details failed', { error: error.message });
    return errorResponse(res, { message: 'Error updating booking', statusCode: 500 });
  }
};

module.exports = {
  createBooking,
  getUserBookings,
  getProviderBookings,
  getAllBookings,
  updateBookingStatus,
  cancelBooking,
  deleteBooking,
  updateBookingDetails,
};
