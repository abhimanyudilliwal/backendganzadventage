const buckets = new Map();

const createRateLimiter = ({ windowMs = 15 * 60 * 1000, max = 100, keyResolver } = {}) => {
  return (req, res, next) => {
    const key = keyResolver ? keyResolver(req) : req.ip;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || now > bucket.expiresAt) {
      buckets.set(key, { count: 1, expiresAt: now + windowMs });
      return next();
    }

    bucket.count += 1;
    if (bucket.count > max) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Please try again later.',
      });
    }

    return next();
  };
};

module.exports = {
  createRateLimiter,
};

