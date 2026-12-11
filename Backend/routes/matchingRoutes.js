const express = require('express');
const {
  getMatchesForRequirement,
  getMatchesForInventory,
} = require('../controllers/matchingController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const { matchingQuerySchema } = require('../validation/requirementValidation');

const router = express.Router();

router.use(protect, authorizeRoles('member'));

// Match buyer requirements for a seller's listing (declared before /:requirementId)
router.get(
  '/inventory/:inventoryId',
  authorizeTradingCapability('seller'),
  validateObjectId('inventoryId'),
  validate(matchingQuerySchema, 'query'),
  getMatchesForInventory
);

// Match available inventory for a buyer's requirement (supports both paths)
router.get(
  '/requirement/:requirementId',
  authorizeTradingCapability('buyer'),
  validateObjectId('requirementId'),
  validate(matchingQuerySchema, 'query'),
  getMatchesForRequirement
);

router.get(
  '/:requirementId',
  authorizeTradingCapability('buyer'),
  validateObjectId('requirementId'),
  validate(matchingQuerySchema, 'query'),
  getMatchesForRequirement
);

module.exports = router;

