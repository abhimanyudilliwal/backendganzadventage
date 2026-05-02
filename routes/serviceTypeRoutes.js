const express = require('express');
const router = express.Router();
const {
  listActiveServiceTypes,
  listAllServiceTypes,
  createServiceType,
  updateServiceType,
  deleteServiceType,
} = require('../controllers/serviceTypeController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/admin', authenticate, authorize('admin'), listAllServiceTypes);
router.post('/', authenticate, authorize('admin'), createServiceType);
router.patch('/:id', authenticate, authorize('admin'), updateServiceType);
router.delete('/:id', authenticate, authorize('admin'), deleteServiceType);
router.get('/', listActiveServiceTypes);

module.exports = router;
