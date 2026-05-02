const express = require('express');
const router = express.Router();
const {
  listMyShops,
  listShopsForUser,
  listAllShopsAdmin,
  createShop,
  updateShop,
  deleteShop,
} = require('../controllers/shopController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/my', authenticate, authorize('provider', 'admin'), listMyShops);
router.get('/admin', authenticate, authorize('admin'), listAllShopsAdmin);
router.get('/user/:userId', authenticate, authorize('admin'), listShopsForUser);
router.post('/', authenticate, authorize('provider', 'admin'), createShop);
router.patch('/:id', authenticate, authorize('provider', 'admin'), updateShop);
router.delete('/:id', authenticate, authorize('provider', 'admin'), deleteShop);

module.exports = router;
