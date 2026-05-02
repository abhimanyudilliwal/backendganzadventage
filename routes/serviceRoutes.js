const express = require('express');
const router = express.Router();
const {
  getAllServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
  getProviderServices,
} = require('../controllers/serviceController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', getAllServices);
router.get('/my-services', authenticate, authorize('provider'), getProviderServices);
router.get('/:id', getServiceById);
router.post('/', authenticate, authorize('provider', 'admin'), createService);
router.put('/:id', authenticate, authorize('provider', 'admin'), updateService);
router.delete('/:id', authenticate, authorize('provider', 'admin'), deleteService);

module.exports = router;
