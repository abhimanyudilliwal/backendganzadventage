const express = require('express');
const router = express.Router();
const { uploadServiceImage } = require('../controllers/uploadController');
const { authenticate, authorize } = require('../middleware/auth');

router.post('/service-image', authenticate, authorize('provider', 'admin'), uploadServiceImage);

module.exports = router;
