const express = require('express');
const {
  getAdminOverview,
  getAllUsers,
  getUserDetails,
  updateUserStatus,
  getAllInventory,
  deleteInventoryByAdmin,
  getAllTransactions,
  getAllReviews,
  moderateReview,
  deleteReviewByAdmin,
  getPlatformActivities,
} = require('../controllers/adminController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const {
  adminUserStatusSchema,
  moderateReviewSchema,
  adminListQuerySchema,
} = require('../validation/phase10Validation');
const { paginationQuerySchema } = require('../validation/messageValidation');

const router = express.Router();

// Strictly restricted to Admin accounts
router.use(protect, authorizeRoles('admin'));

router.get('/overview', getAdminOverview);

// User management
router.get('/users', validate(adminListQuerySchema, 'query'), getAllUsers);
router.get('/users/:id', validateObjectId('id'), getUserDetails);
router.put('/users/:id/status', validateObjectId('id'), validate(adminUserStatusSchema), updateUserStatus);
router.patch('/users/:id/status', validateObjectId('id'), validate(adminUserStatusSchema), updateUserStatus);

// Inventory & transactions oversight
router.get('/inventory', validate(adminListQuerySchema, 'query'), getAllInventory);
router.delete('/inventory/:id', validateObjectId('id'), deleteInventoryByAdmin);
router.get('/transactions', validate(adminListQuerySchema, 'query'), getAllTransactions);

// Review moderation
router.get('/reviews', validate(paginationQuerySchema, 'query'), getAllReviews);
router.patch(
  '/reviews/:id/moderate',
  validateObjectId('id'),
  validate(moderateReviewSchema),
  moderateReview
);
router.delete('/reviews/:id', validateObjectId('id'), deleteReviewByAdmin);

// Platform-wide activity log
router.get('/activities', validate(paginationQuerySchema, 'query'), getPlatformActivities);

module.exports = router;

