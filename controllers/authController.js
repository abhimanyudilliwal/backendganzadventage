const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { validateRegisterPayload, validateLoginPayload } = require('../utils/validators');
const { successResponse, errorResponse } = require('../utils/response');
const { logInfo, logError } = require('../utils/logger');

const register = async (req, res) => {
  try {
    const result = validateRegisterPayload(req.body);
    if (result.error) {
      return errorResponse(res, { message: result.error, errors: result.errors, statusCode: 400 });
    }
    const { name, email, password, role: userRole } = result.data;

    // Check if email exists
    db.query('SELECT id FROM users WHERE email = ?', [email], async (err, results) => {
      if (err) {
        logError('Register email lookup failed', { email, error: err.message });
        return errorResponse(res, { message: 'Database error', statusCode: 500 });
      }
      if (results.length > 0) {
        return errorResponse(res, {
          message: 'Email already registered',
          errors: { email: 'Email already registered' },
          statusCode: 409,
        });
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      db.query(
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
        [name, email, hashedPassword, userRole],
        (err, result) => {
          if (err) {
            logError('Register insert failed', { email, error: err.message });
            return errorResponse(res, { message: 'Error creating user', statusCode: 500 });
          }

          const token = jwt.sign(
            { id: result.insertId, name, email, role: userRole },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
          );

          logInfo('User registered', { userId: result.insertId, role: userRole });
          return successResponse(res, {
            statusCode: 201,
            message: 'Registered successfully',
            data: {
              token,
              user: { id: result.insertId, name, email, role: userRole },
            },
            extra: {
              // Backward compatibility for current frontend consumers
              token,
              user: { id: result.insertId, name, email, role: userRole },
            },
          });
        }
      );
    });
  } catch (error) {
    logError('Register unexpected error', { error: error.message });
    return errorResponse(res, { message: 'Server error', statusCode: 500 });
  }
};

const login = async (req, res) => {
  try {
    const result = validateLoginPayload(req.body);
    if (result.error) {
      return errorResponse(res, { message: result.error, errors: result.errors, statusCode: 400 });
    }
    const { email, password } = result.data;

    db.query('SELECT id, name, email, password, role FROM users WHERE email = ?', [email], async (err, results) => {
      if (err) {
        logError('Login query failed', { email, error: err.message });
        return errorResponse(res, { message: 'Database error', statusCode: 500 });
      }
      if (results.length === 0) return errorResponse(res, { message: 'Invalid credentials', statusCode: 401 });

      const user = results[0];
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) return errorResponse(res, { message: 'Invalid credentials', statusCode: 401 });

      const token = jwt.sign(
        { id: user.id, name: user.name, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
      );

      logInfo('User login successful', { userId: user.id, role: user.role });
      return successResponse(res, {
        message: 'Login successful',
        data: {
          token,
          user: { id: user.id, name: user.name, email: user.email, role: user.role },
        },
        extra: {
          // Backward compatibility for current frontend consumers
          token,
          user: { id: user.id, name: user.name, email: user.email, role: user.role },
        },
      });
    });
  } catch (error) {
    logError('Login unexpected error', { error: error.message });
    return errorResponse(res, { message: 'Server error', statusCode: 500 });
  }
};

const getMe = (req, res) => {
  db.query('SELECT id, name, email, role, created_at FROM users WHERE id = ?', [req.user.id], (err, results) => {
    if (err) return errorResponse(res, { message: 'Database error', statusCode: 500 });
    if (results.length === 0) return errorResponse(res, { message: 'User not found', statusCode: 404 });
    return successResponse(res, {
      message: 'User profile fetched',
      data: results[0],
      extra: results[0], // Backward compatibility
    });
  });
};

module.exports = { register, login, getMe };
