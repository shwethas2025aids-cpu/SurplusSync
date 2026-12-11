const express = require('express');
const {
  createRequest,
  getSentRequests,
  getReceivedRequests,
  getRequestById,
  getReservationStatus,
  getOffersForRequirement,
  acceptRequest,
  confirmRequest,
  rejectRequest,
  counterofferRequest,
  acceptCounteroffer,
  rejectCounteroffer,
  cancelRequest,
} = require('../controllers/requestController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const {
  createRequestSchema,
  respondMessageSchema,
  counterofferSchema,
  requestQuerySchema,
} = require('../validation/requestValidation');

const router = express.Router();

router.use(protect, authorizeRoles('member'));

// Buyer sends a request
router.post('/', authorizeTradingCapability('buyer'), validate(createRequestSchema), createRequest);

// Buyer & seller listing views (declared before /:id)
router.get('/sent', authorizeTradingCapability('buyer'), validate(requestQuerySchema, 'query'), getSentRequests);
router.get(
  '/received',
  authorizeTradingCapability('seller'),
  validate(requestQuerySchema, 'query'),
  getReceivedRequests
);
router.get(
  '/requirement/:requirementId/offers',
  authorizeTradingCapability('buyer'),
  validateObjectId('requirementId'),
  getOffersForRequirement
);

// Single request detail & reservation status (participant check in controller)
router.get('/:id', validateObjectId('id'), getRequestById);
router.get('/:id/reservation-status', validateObjectId('id'), getReservationStatus);

// Buyer confirms an accepted reservation before expiry
router.patch(
  '/:id/confirm',
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  confirmRequest
);
router.put(
  '/:id/confirm',
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  confirmRequest
);

// Seller actions (supports both PATCH and PUT)
router.patch(
  '/:id/accept',
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  acceptRequest
);
router.put(
  '/:id/accept',
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  acceptRequest
);

router.patch(
  '/:id/reject',
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  rejectRequest
);
router.put(
  '/:id/reject',
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  rejectRequest
);

router.patch(
  '/:id/counteroffer',
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  validate(counterofferSchema),
  counterofferRequest
);
router.put(
  '/:id/counter',
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  validate(counterofferSchema),
  counterofferRequest
);

// Buyer counteroffer & cancellation actions (supports both PATCH and PUT)
router.patch(
  '/:id/accept-counteroffer',
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  acceptCounteroffer
);
router.put(
  '/:id/accept-counteroffer',
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  acceptCounteroffer
);

router.patch(
  '/:id/reject-counteroffer',
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  rejectCounteroffer
);
router.put(
  '/:id/reject-counteroffer',
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  rejectCounteroffer
);

router.patch(
  '/:id/cancel',
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  cancelRequest
);
router.put(
  '/:id/cancel',
  authorizeTradingCapability('buyer'),
  validateObjectId('id'),
  validate(respondMessageSchema),
  cancelRequest
);

module.exports = router;

