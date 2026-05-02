const express = require('express');
const router = express.Router();
const {
  createBooking,
  getUserBookings,
  getProviderBookings,
  getAllBookings,
  updateBookingStatus,
  cancelBooking,
  deleteBooking,
  updateBookingDetails,
} = require('../controllers/bookingController');
const { authenticate, authorize } = require('../middleware/auth');

router.post('/', authenticate, authorize('user'), createBooking);
router.get('/my-bookings', authenticate, authorize('user'), getUserBookings);
router.get('/provider-bookings', authenticate, authorize('provider'), getProviderBookings);
router.get('/all', authenticate, authorize('admin'), getAllBookings);
router.patch('/:id/status', authenticate, authorize('provider', 'admin'), updateBookingStatus);
router.patch('/:id/cancel', authenticate, authorize('user'), cancelBooking);
router.patch('/:id/details', authenticate, authorize('admin'), updateBookingDetails);
router.delete('/:id', authenticate, authorize('admin'), deleteBooking);

module.exports = router;
