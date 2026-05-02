const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { errorResponse } = require('../utils/response');
const { logError } = require('../utils/logger');

const UPLOAD_SUBDIR = 'service-images';
const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads', UPLOAD_SUBDIR);

const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
      cb(null, UPLOAD_ROOT);
    } catch (e) {
      cb(e);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const map = { '.jpeg': '.jpg', '.jpg': '.jpg', '.png': '.png', '.gif': '.gif', '.webp': '.webp' };
    const safeExt = map[ext] || '.jpg';
    const base = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    cb(null, `${base}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (allowedMimes.has(file.mimetype)) return cb(null, true);
    return cb(new Error('INVALID_IMAGE_TYPE'));
  },
});

const uploadMiddleware = upload.single('image');

function publicBaseUrl(req) {
  const fromEnv = (process.env.PUBLIC_API_BASE_URL || process.env.API_PUBLIC_URL || '').replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  const host = req.get('host') || `localhost:${process.env.PORT || 5000}`;
  const proto = req.protocol === 'https' || process.env.FORCE_HTTPS === '1' ? 'https' : 'http';
  return `${proto}://${host}`;
}

const uploadServiceImage = (req, res) => {
  uploadMiddleware(req, res, (err) => {
    if (err) {
      if (err.message === 'INVALID_IMAGE_TYPE') {
        return errorResponse(res, {
          message: 'Only JPEG, PNG, GIF or WebP images are allowed',
          statusCode: 400,
        });
      }
      if (err.code === 'LIMIT_FILE_SIZE') {
        return errorResponse(res, { message: 'Image must be 5MB or smaller', statusCode: 400 });
      }
      logError('Upload service image failed', { error: err.message });
      return errorResponse(res, { message: err.message || 'Upload failed', statusCode: 400 });
    }
    if (!req.file) {
      return errorResponse(res, { message: 'No image file received', statusCode: 400 });
    }
    const relativePath = `/uploads/${UPLOAD_SUBDIR}/${req.file.filename}`;
    const url = `${publicBaseUrl(req)}${relativePath}`;
    res.status(201).json({ message: 'Uploaded', url, path: relativePath });
  });
};

module.exports = { uploadServiceImage };
