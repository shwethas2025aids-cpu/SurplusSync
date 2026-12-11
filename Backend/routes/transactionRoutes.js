const express = require('express');
const {
  createTransaction,
  getAllMyTransactions,
  getBuyerTransactions,
  getSellerTransactions,
  getTransactionsByRequirement,
  getTransactionById,
  updateTransactionStatus,
  markTransactionReady,
  confirmDeliveryAndComplete,
  cancelTransaction,
} = require('../controllers/transactionController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const {
  createTransactionSchema,
  updateTransactionStatusSchema,
  transactionNoteSchema,
  transactionQuerySchema,
} = require('../validation/transactionValidation');

const router = express.Router();

router.use(protect);

// Create transaction from a Buyer Confirmed request
router.post(
  '/',
  authorizeRoles('member'),
  validate(createTransactionSchema),
  createTransaction
);

// Listing endpoints (declared before /:id)
router.get('/', validate(transactionQuerySchema, 'query'), getAllMyTransactions);
router.get(
  '/buyer',
  authorizeRoles('member'),
  authorizeTradingCapability('buyer'),
  validate(transactionQuerySchema, 'query'),
  getBuyerTransactions
);
router.get(
  '/seller',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validate(transactionQuerySchema, 'query'),
  getSellerTransactions
);
router.get(
  '/requirement/:requirementId',
  authorizeRoles('member'),
  authorizeTradingCapability('buyer'),
  validateObjectId('requirementId'),
  getTransactionsByRequirement
);

// Single transaction detail (participant or admin)
router.get('/:id', validateObjectId('id'), getTransactionById);

// Seller fulfillment status updates
router.patch(
  '/:id/status',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  validate(updateTransactionStatusSchema),
  updateTransactionStatus
);
router.put(
  '/:id/ready',
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  validate(transactionNoteSchema),
  markTransactionReady
);

// Buyer delivery confirmation & completion
router.patch(
  '/:id/confirm-delivery',
  authorizeRoles('member'),
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(transactionNoteSchema),
  confirmDeliveryAndComplete
);
router.put(
  '/:id/complete',
  authorizeRoles('member'),
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(transactionNoteSchema),
  confirmDeliveryAndComplete
);

// Eligible cancellation by buyer or seller
router.patch(
  '/:id/cancel',
  authorizeRoles('member'),
  validateObjectId('id'),
  validate(transactionNoteSchema),
  cancelTransaction
);
router.put(
  '/:id/cancel',
  authorizeRoles('member'),
  validateObjectId('id'),
  validate(transactionNoteSchema),
  cancelTransaction
);

module.exports = router;

