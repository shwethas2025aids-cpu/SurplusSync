const express = require('express');
const {
  getBuyerDashboard,
  getSellerDashboard,
  getAdminDashboard,
  getAnalytics,
} = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate } = require('../middleware/validateMiddleware');
const { analyticsQuerySchema } = require('../validation/phase10Validation');

const router = express.Router();

router.use(protect);

router.get(
  '/buyer',
  authorizeRoles('member'),
  authorizeTradingCapability('buyer'),
  getBuyerDashboard
);
router.get(
  '/seller',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  getSellerDashboard
);
router.get('/admin', authorizeRoles('admin'), getAdminDashboard);
router.get('/analytics', validate(analyticsQuerySchema, 'query'), getAnalytics);

module.exports = router;

