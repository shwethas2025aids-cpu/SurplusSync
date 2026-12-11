const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  improveDescription,
  summarizeInventory,
  suggestCategory,
  summarizeRequirement,
  listingSuggestions,
  assistant,
} = require('../controllers/aiController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate } = require('../middleware/validateMiddleware');
const {
  improveDescriptionSchema,
  summarizeInventorySchema,
  suggestCategorySchema,
  summarizeRequirementSchema,
  listingSuggestionsSchema,
  assistantSchema,
} = require('../validation/aiValidation');

const router = express.Router();

// Dedicated rate limiter for AI endpoints to protect quota and prevent abuse
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.AI_RATE_LIMIT_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many AI requests. Please wait before trying again.',
  },
});

router.use(protect, aiLimiter);

// Seller listing assistance endpoints (advisory only; never auto-modify DB)
router.post(
  '/improve-description',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validate(improveDescriptionSchema),
  improveDescription
);
router.post(
  '/suggest-description',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validate(improveDescriptionSchema),
  improveDescription
);
router.post(
  '/summarize-inventory',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validate(summarizeInventorySchema),
  summarizeInventory
);
router.post(
  '/suggest-category',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validate(suggestCategorySchema),
  suggestCategory
);
router.post(
  '/listing-suggestions',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validate(listingSuggestionsSchema),
  listingSuggestions
);

// Buyer requirement summarization
router.post(
  '/summarize-requirement',
  authorizeRoles('member'),
  authorizeTradingCapability('buyer'),
  validate(summarizeRequirementSchema),
  summarizeRequirement
);

// General platform assistant for authenticated users
router.post(
  '/assistant',
  authorizeRoles('member', 'admin'),
  validate(assistantSchema),
  assistant
);

module.exports = router;

