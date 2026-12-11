const express = require('express');
const { createReview, getBusinessReviews } = require('../controllers/reviewController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const { createReviewSchema } = require('../validation/phase10Validation');
const { paginationQuerySchema } = require('../validation/messageValidation');

const router = express.Router();

router.post(
  '/',
  protect,
  authorizeRoles('member'),
  authorizeTradingCapability('buyer'),
  validate(createReviewSchema),
  createReview
);

router.get(
  '/business/:sellerId',
  validateObjectId('sellerId'),
  validate(paginationQuerySchema, 'query'),
  getBusinessReviews
);

module.exports = router;

