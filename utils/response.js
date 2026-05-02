const successResponse = (res, { message = 'Success', data = null, statusCode = 200, extra = {} } = {}) => {
  const payload = { success: true, message, data, ...extra };
  return res.status(statusCode).json(payload);
};

const errorResponse = (res, { message = 'Something went wrong', errors = null, statusCode = 500 } = {}) => {
  return res.status(statusCode).json({
    success: false,
    message,
    ...(errors ? { errors } : {}),
  });
};

module.exports = {
  successResponse,
  errorResponse,
};

