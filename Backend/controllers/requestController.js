const { Inventory } = require('../models/Inventory');
const { BuyerRequirement } = require('../models/BuyerRequirement');
const { PurchaseRequest, ACTIVE_REQUEST_STATUSES } = require('../models/PurchaseRequest');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');
const {
  getReservationExpiryDate,
  runWithTransactionOrFallback,
  reserveStockAtomically,
  releaseStockAtomically,
  expireSingleReservation,
} = require('../services/reservationService');
const {
  createNotification,
  notifyUsers,
  notifyInterestedBuyersOnStockRelease,
} = require('../services/notificationService');
const { logActivity, logActivityForParticipants } = require('../services/activityService');

const POPULATE_PARTIES = [
  { path: 'buyer', select: 'businessName ownerName location averageRating totalReviews logo' },
  { path: 'seller', select: 'businessName ownerName location averageRating totalReviews logo' },
  {
    path: 'inventory',
    select:
      'productName category availableQuantity reservedQuantity unit sellingPrice originalPrice condition pickupLocation status images expiryDate',
  },
  {
    path: 'requirement',
    select: 'productName category requiredQuantity fulfilledQuantity remainingQuantity unit targetPrice status',
  },
];

/**
 * Safely write notification/activity events without breaking primary request workflows.
 */
async function safeSideEffect(fn) {
  try {
    await fn();
  } catch (error) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('Notification/activity side-effect error:', error.message);
    }
  }
}

/**
 * @desc    Send a purchase request to a seller (never reserves inventory on creation)
 * @route   POST /api/requests
 * @access  Private (Member with buyer or both capability)
 */
const createRequest = asyncHandler(async (req, res) => {
  const { inventoryId, requirementId, requestedQuantity, proposedPrice, message } = req.body;

  const listing = await Inventory.findById(inventoryId).populate('seller', 'isActive');
  if (!listing) {
    throw new AppError('Inventory listing not found', 404);
  }

  if (!listing.seller || listing.seller.isActive === false) {
    throw new AppError('The seller account for this listing is inactive.', 400);
  }

  if (listing.seller._id.toString() === req.user._id.toString()) {
    throw new AppError('You cannot send a purchase request for your own inventory listing.', 400);
  }

  if (!['Available', 'Partially Reserved'].includes(listing.status)) {
    throw new AppError(`Inventory listing is currently ${listing.status} and unavailable for requests.`, 400);
  }

  if (listing.expiryDate && new Date(listing.expiryDate) <= new Date()) {
    throw new AppError('This inventory listing has expired.', 400);
  }

  const unreserved = Math.max(0, listing.availableQuantity - listing.reservedQuantity);
  if (requestedQuantity > unreserved) {
    throw new AppError(
      `Requested quantity (${requestedQuantity}) exceeds currently unreserved stock (${unreserved}).`,
      400
    );
  }

  let requirementDoc = null;
  if (requirementId) {
    requirementDoc = await BuyerRequirement.findById(requirementId);
    if (!requirementDoc) {
      throw new AppError('Buyer requirement not found', 404);
    }
    if (requirementDoc.buyer.toString() !== req.user._id.toString()) {
      throw new AppError('You are not authorized to link requests to another buyer’s requirement.', 403);
    }
    if (!['Open', 'Partially Fulfilled'].includes(requirementDoc.status)) {
      throw new AppError(`Cannot send requests for a ${requirementDoc.status} requirement.`, 400);
    }
  }

  const existingActive = await PurchaseRequest.findOne({
    buyer: req.user._id,
    inventory: listing._id,
    requirement: requirementId || null,
    status: { $in: ACTIVE_REQUEST_STATUSES },
  });

  if (existingActive) {
    throw new AppError(
      'An active purchase request already exists for this listing and requirement.',
      409
    );
  }

  const totalProposedAmount = Number((requestedQuantity * proposedPrice).toFixed(2));

  const purchaseRequest = await PurchaseRequest.create({
    buyer: req.user._id,
    seller: listing.seller._id,
    inventory: listing._id,
    requirement: requirementId || null,
    requestedQuantity,
    proposedPrice,
    totalProposedAmount,
    message,
    status: 'Pending',
    reservedStockQuantity: 0,
    negotiationHistory: [
      {
        action: 'Created',
        status: 'Pending',
        actor: req.user._id,
        actorRole: 'buyer',
        quantity: requestedQuantity,
        pricePerUnit: proposedPrice,
        message,
      },
    ],
  });

  await purchaseRequest.populate(POPULATE_PARTIES);

  await safeSideEffect(async () => {
    await createNotification({
      recipient: listing.seller._id,
      type: 'REQUEST_RECEIVED',
      title: 'New purchase request received',
      message: `${req.user.businessName} requested ${requestedQuantity} ${listing.unit} of "${listing.productName}" at ${proposedPrice}/unit.`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: purchaseRequest._id },
    });
    await logActivity({
      user: listing.seller._id,
      actor: req.user._id,
      type: 'REQUEST_SENT',
      title: 'Purchase request received',
      description: `Received request for ${requestedQuantity} ${listing.unit} of "${listing.productName}".`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: purchaseRequest._id },
    });
  });

  res.status(201).json({
    success: true,
    message: 'Purchase request sent successfully',
    data: {
      request: purchaseRequest,
    },
  });
});

/**
 * @desc    View purchase requests sent by the authenticated buyer
 * @route   GET /api/requests/sent
 * @access  Private (Member with buyer or both capability)
 */
const getSentRequests = asyncHandler(async (req, res) => {
  const { status, requirementId, inventoryId, page = 1, limit = 10 } = req.query;

  const filter = { buyer: req.user._id };
  if (status) filter.status = status;
  if (requirementId) filter.requirement = requirementId;
  if (inventoryId) filter.inventory = inventoryId;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    PurchaseRequest.find(filter)
      .populate(POPULATE_PARTIES)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    PurchaseRequest.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: 'Sent purchase requests fetched successfully',
    data: {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

/**
 * @desc    View purchase requests received by the authenticated seller
 * @route   GET /api/requests/received
 * @access  Private (Member with seller or both capability)
 */
const getReceivedRequests = asyncHandler(async (req, res) => {
  const { status, inventoryId, page = 1, limit = 10 } = req.query;

  const filter = { seller: req.user._id };
  if (status) filter.status = status;
  if (inventoryId) filter.inventory = inventoryId;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    PurchaseRequest.find(filter)
      .populate(POPULATE_PARTIES)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    PurchaseRequest.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: 'Received purchase requests fetched successfully',
    data: {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

/**
 * @desc    Get single purchase request details (buyer or seller only)
 * @route   GET /api/requests/:id
 * @access  Private (Request buyer or seller)
 */
const getRequestById = asyncHandler(async (req, res) => {
  const purchaseRequest = await PurchaseRequest.findById(req.params.id).populate(POPULATE_PARTIES);

  if (!purchaseRequest) {
    throw new AppError('Purchase request not found', 404);
  }

  const userId = req.user._id.toString();
  const isParticipant =
    purchaseRequest.buyer._id.toString() === userId ||
    purchaseRequest.seller._id.toString() === userId;

  if (!isParticipant) {
    throw new AppError('You are not authorized to view this purchase request.', 403);
  }

  res.status(200).json({
    success: true,
    message: 'Purchase request fetched successfully',
    data: {
      request: purchaseRequest,
    },
  });
});

/**
 * @desc    Get live reservation status for a purchase request (and auto-expire if overdue)
 * @route   GET /api/requests/:id/reservation-status
 * @access  Private (Request buyer or seller)
 */
const getReservationStatus = asyncHandler(async (req, res) => {
  let purchaseRequest = await PurchaseRequest.findById(req.params.id);
  if (!purchaseRequest) {
    throw new AppError('Purchase request not found', 404);
  }

  const userId = req.user._id.toString();
  const isParticipant =
    purchaseRequest.buyer.toString() === userId ||
    purchaseRequest.seller.toString() === userId;

  if (!isParticipant) {
    throw new AppError('You are not authorized to view this reservation status.', 403);
  }

  // Lazily expire overdue Accepted reservations so status and stock are always accurate
  if (
    purchaseRequest.status === 'Accepted' &&
    purchaseRequest.reservationExpiresAt &&
    purchaseRequest.reservationExpiresAt <= new Date()
  ) {
    await expireSingleReservation(purchaseRequest._id);
    purchaseRequest = await PurchaseRequest.findById(req.params.id);
  }

  const inventory = await Inventory.findById(purchaseRequest.inventory).select(
    'productName availableQuantity reservedQuantity unit status'
  );

  const nowMs = Date.now();
  const expiresAtMs = purchaseRequest.reservationExpiresAt
    ? new Date(purchaseRequest.reservationExpiresAt).getTime()
    : 0;
  const remainingSeconds =
    purchaseRequest.status === 'Accepted' && expiresAtMs > nowMs
      ? Math.ceil((expiresAtMs - nowMs) / 1000)
      : 0;

  res.status(200).json({
    success: true,
    message: 'Reservation status fetched successfully',
    data: {
      requestId: purchaseRequest._id,
      status: purchaseRequest.status,
      reservedStockQuantity: purchaseRequest.reservedStockQuantity,
      reservationExpiresAt: purchaseRequest.reservationExpiresAt,
      confirmedAt: purchaseRequest.confirmedAt,
      expiredAt: purchaseRequest.expiredAt,
      isReserved: ['Accepted', 'Buyer Confirmed'].includes(purchaseRequest.status),
      isConfirmed: purchaseRequest.status === 'Buyer Confirmed',
      isExpired: purchaseRequest.status === 'Expired',
      remainingSeconds,
      inventory,
    },
  });
});

/**
 * @desc    Compare all seller offers & request statuses for a buyer requirement
 * @route   GET /api/requests/requirement/:requirementId/offers
 * @access  Private (Requirement owner buyer)
 */
const getOffersForRequirement = asyncHandler(async (req, res) => {
  const requirement = await BuyerRequirement.findById(req.params.requirementId);
  if (!requirement) {
    throw new AppError('Buyer requirement not found', 404);
  }

  if (requirement.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('You are not authorized to view offers for another buyer’s requirement.', 403);
  }

  const requests = await PurchaseRequest.find({ requirement: requirement._id }).populate(POPULATE_PARTIES);

  const statusPriority = {
    Accepted: 1,
    'Buyer Confirmed': 2,
    'Counter Offered': 3,
    Pending: 4,
    Completed: 5,
    Rejected: 6,
    Cancelled: 7,
    Expired: 8,
  };

  const offers = requests
    .map((doc) => {
      const offerUnitPrice = doc.agreedUnitPrice ?? doc.counterOfferPrice ?? doc.proposedPrice;
      const offerQuantity = doc.agreedQuantity ?? doc.counterOfferQuantity ?? doc.requestedQuantity;
      return {
        request: doc,
        seller: doc.seller,
        inventory: doc.inventory,
        status: doc.status,
        offerUnitPrice,
        offerQuantity,
        offerTotalAmount: Number((offerUnitPrice * offerQuantity).toFixed(2)),
        reservedStockQuantity: doc.reservedStockQuantity,
        reservationExpiresAt: doc.reservationExpiresAt,
      };
    })
    .sort((a, b) => {
      const rankDiff = (statusPriority[a.status] || 99) - (statusPriority[b.status] || 99);
      if (rankDiff !== 0) return rankDiff;
      return a.offerUnitPrice - b.offerUnitPrice;
    });

  const acceptedOffers = offers.filter((o) =>
    ['Accepted', 'Buyer Confirmed', 'Completed'].includes(o.status)
  );
  const acceptedTotalQuantity = acceptedOffers.reduce((sum, o) => sum + o.offerQuantity, 0);

  const activePrices = offers
    .filter((o) => ['Accepted', 'Buyer Confirmed', 'Counter Offered', 'Pending'].includes(o.status))
    .map((o) => o.offerUnitPrice);
  const acceptedPrices = acceptedOffers.map((o) => o.offerUnitPrice);

  res.status(200).json({
    success: true,
    message: 'Requirement offers comparison fetched successfully',
    data: {
      requirement: {
        _id: requirement._id,
        productName: requirement.productName,
        requiredQuantity: requirement.requiredQuantity,
        fulfilledQuantity: requirement.fulfilledQuantity,
        remainingQuantity: requirement.remainingQuantity,
        targetPrice: requirement.targetPrice,
        status: requirement.status,
      },
      comparisonSummary: {
        totalRequests: offers.length,
        acceptedCount: offers.filter((o) => o.status === 'Accepted').length,
        confirmedCount: offers.filter((o) => o.status === 'Buyer Confirmed').length,
        counterOfferedCount: offers.filter((o) => o.status === 'Counter Offered').length,
        pendingCount: offers.filter((o) => o.status === 'Pending').length,
        rejectedCount: offers.filter((o) => o.status === 'Rejected').length,
        cancelledCount: offers.filter((o) => o.status === 'Cancelled').length,
        expiredCount: offers.filter((o) => o.status === 'Expired').length,
        acceptedTotalQuantity,
        remainingNeededAfterAccepted: Math.max(0, requirement.remainingQuantity - acceptedTotalQuantity),
        bestAcceptedOfferPrice: acceptedPrices.length ? Math.min(...acceptedPrices) : null,
        bestOverallOfferPrice: activePrices.length ? Math.min(...activePrices) : null,
      },
      offers,
    },
  });
});

/**
 * @desc    Seller accepts a Pending purchase request and atomically reserves requested stock
 * @route   PATCH /api/requests/:id/accept
 * @route   PUT /api/requests/:id/accept
 * @access  Private (Intended seller only)
 */
const acceptRequest = asyncHandler(async (req, res) => {
  const existing = await PurchaseRequest.findById(req.params.id);
  if (!existing) {
    throw new AppError('Purchase request not found', 404);
  }

  if (existing.seller.toString() !== req.user._id.toString()) {
    throw new AppError('Only the intended seller can accept this purchase request.', 403);
  }

  if (['Accepted', 'Buyer Confirmed', 'Completed'].includes(existing.status)) {
    throw new AppError('This purchase request has already been accepted.', 409);
  }

  if (existing.status !== 'Pending') {
    throw new AppError(`Cannot accept a request with status "${existing.status}".`, 400);
  }

  const message = req.body.message || '';
  const quantityToReserve = existing.requestedQuantity;
  const agreedPrice = existing.proposedPrice;
  const reservationExpiresAt = getReservationExpiryDate();

  const updatedRequest = await runWithTransactionOrFallback(async (session) => {
    const reservedInventory = await reserveStockAtomically(
      existing.inventory,
      quantityToReserve,
      session
    );

    if (!reservedInventory) {
      throw new AppError(
        'Insufficient unreserved stock available to accept this request.',
        409
      );
    }

    const requestOptions = { returnDocument: 'after' };
    if (session) requestOptions.session = session;

    const transitioned = await PurchaseRequest.findOneAndUpdate(
      { _id: existing._id, status: 'Pending' },
      {
        $set: {
          status: 'Accepted',
          agreedQuantity: quantityToReserve,
          agreedUnitPrice: agreedPrice,
          totalProposedAmount: Number((quantityToReserve * agreedPrice).toFixed(2)),
          reservedStockQuantity: quantityToReserve,
          reservationExpiresAt,
          sellerResponse: message,
        },
        $push: {
          negotiationHistory: {
            action: 'Accepted',
            status: 'Accepted',
            actor: req.user._id,
            actorRole: 'seller',
            quantity: quantityToReserve,
            pricePerUnit: agreedPrice,
            message,
          },
        },
      },
      requestOptions
    );

    if (!transitioned) {
      if (!session) {
        await releaseStockAtomically(existing.inventory, quantityToReserve);
      }
      throw new AppError('This purchase request was already processed.', 409);
    }

    return transitioned;
  });

  await updatedRequest.populate(POPULATE_PARTIES);

  await safeSideEffect(async () => {
    await createNotification({
      recipient: existing.buyer,
      type: 'REQUEST_ACCEPTED',
      title: 'Purchase request accepted',
      message: `Seller accepted your request for ${quantityToReserve} units. Confirm before ${reservationExpiresAt.toISOString()}.`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updatedRequest._id },
      dedupeKey: `REQUEST_ACCEPTED:${updatedRequest._id}`,
    });
    await logActivityForParticipants([existing.buyer, existing.seller], {
      actor: req.user._id,
      type: 'REQUEST_ACCEPTED',
      title: 'Purchase request accepted',
      description: `Seller accepted and reserved ${quantityToReserve} units.`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updatedRequest._id },
    });
  });

  res.status(200).json({
    success: true,
    message: 'Purchase request accepted and inventory reserved',
    data: {
      request: updatedRequest,
    },
  });
});

/**
 * @desc    Buyer confirms an Accepted reservation before expiry (retains reserved stock)
 * @route   PATCH /api/requests/:id/confirm
 * @route   PUT /api/requests/:id/confirm
 * @access  Private (Requesting buyer only)
 */
const confirmRequest = asyncHandler(async (req, res) => {
  const existing = await PurchaseRequest.findById(req.params.id);
  if (!existing) {
    throw new AppError('Purchase request not found', 404);
  }

  if (existing.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('Only the requesting buyer can confirm this reservation.', 403);
  }

  // Idempotent confirmation: repeated confirm calls never reserve or deduct stock twice
  if (existing.status === 'Buyer Confirmed') {
    await existing.populate(POPULATE_PARTIES);
    return res.status(200).json({
      success: true,
      message: 'Reservation is already confirmed',
      data: {
        request: existing,
      },
    });
  }

  if (existing.status === 'Expired') {
    throw new AppError('Reservation has expired and cannot be confirmed.', 409);
  }

  if (existing.status === 'Cancelled' || existing.status === 'Rejected') {
    throw new AppError(`Cannot confirm a request with status "${existing.status}".`, 400);
  }

  if (existing.status !== 'Accepted') {
    throw new AppError(
      `Only Accepted reservations can be confirmed. Current status is "${existing.status}".`,
      400
    );
  }

  const now = new Date();
  if (existing.reservationExpiresAt && existing.reservationExpiresAt <= now) {
    await expireSingleReservation(existing._id);
    throw new AppError('Reservation has expired and reserved stock has been released.', 409);
  }

  // Also ensure the underlying inventory has not expired since acceptance
  const inventoryDoc = await Inventory.findById(existing.inventory).select('status expiryDate');
  if (
    !inventoryDoc ||
    inventoryDoc.status === 'Expired' ||
    (inventoryDoc.expiryDate && inventoryDoc.expiryDate <= now)
  ) {
    await runWithTransactionOrFallback(async (session) => {
      const claimOpts = { returnDocument: 'before' };
      if (session) claimOpts.session = session;
      const preExpired = await PurchaseRequest.findOneAndUpdate(
        { _id: existing._id, status: 'Accepted' },
        {
          $set: { status: 'Expired', reservedStockQuantity: 0, expiredAt: now },
          $push: {
            negotiationHistory: {
              action: 'Expired',
              status: 'Expired',
              actor: null,
              actorRole: 'system',
              message: 'Listing expired before buyer confirmation; reserved stock released.',
              timestamp: now,
            },
          },
        },
        claimOpts
      );
      if (preExpired && preExpired.reservedStockQuantity > 0) {
        await releaseStockAtomically(preExpired.inventory, preExpired.reservedStockQuantity, session);
      }
    });
    throw new AppError('Cannot confirm reservation because the inventory listing has expired.', 409);
  }

  const message = req.body.message || '';

  // Atomic conditional check ensures concurrent expiry cannot overlap with confirmation
  const updated = await PurchaseRequest.findOneAndUpdate(
    {
      _id: existing._id,
      buyer: req.user._id,
      status: 'Accepted',
      $or: [
        { reservationExpiresAt: null },
        { reservationExpiresAt: { $gt: now } },
      ],
    },
    {
      $set: {
        status: 'Buyer Confirmed',
        confirmedAt: now,
      },
      $push: {
        negotiationHistory: {
          action: 'Buyer Confirmed',
          status: 'Buyer Confirmed',
          actor: req.user._id,
          actorRole: 'buyer',
          quantity: existing.agreedQuantity || existing.requestedQuantity,
          pricePerUnit: existing.agreedUnitPrice || existing.proposedPrice,
          message,
          timestamp: now,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    const latest = await PurchaseRequest.findById(existing._id).populate(POPULATE_PARTIES);
    if (latest && latest.status === 'Buyer Confirmed') {
      return res.status(200).json({
        success: true,
        message: 'Reservation is already confirmed',
        data: { request: latest },
      });
    }
    if (latest && latest.status === 'Expired') {
      throw new AppError('Reservation has expired and cannot be confirmed.', 409);
    }
    throw new AppError('Unable to confirm reservation because its status changed.', 409);
  }

  await updated.populate(POPULATE_PARTIES);

  await safeSideEffect(async () => {
    const qty = updated.agreedQuantity || updated.requestedQuantity;
    await notifyUsers([updated.buyer._id, updated.seller._id], {
      type: 'RESERVATION_CONFIRMED',
      title: 'Reservation confirmed by buyer',
      message: `Buyer confirmed the reservation for ${qty} units of "${updated.inventory?.productName || 'inventory'}".`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updated._id },
      dedupeKey: `RESERVATION_CONFIRMED:${updated._id}`,
    });
    await logActivityForParticipants([updated.buyer._id, updated.seller._id], {
      actor: req.user._id,
      type: 'RESERVATION_CONFIRMED',
      title: 'Reservation confirmed',
      description: `Buyer confirmed reservation for ${qty} units.`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updated._id },
    });
  });

  return res.status(200).json({
    success: true,
    message: 'Reservation confirmed successfully',
    data: {
      request: updated,
    },
  });
});

/**
 * @desc    Seller rejects a purchase request (does not affect other requests)
 * @route   PATCH /api/requests/:id/reject
 * @route   PUT /api/requests/:id/reject
 * @access  Private (Intended seller only)
 */
const rejectRequest = asyncHandler(async (req, res) => {
  const existing = await PurchaseRequest.findById(req.params.id);
  if (!existing) {
    throw new AppError('Purchase request not found', 404);
  }

  if (existing.seller.toString() !== req.user._id.toString()) {
    throw new AppError('Only the intended seller can reject this purchase request.', 403);
  }

  if (!['Pending', 'Counter Offered'].includes(existing.status)) {
    throw new AppError(`Cannot reject a request with status "${existing.status}".`, 400);
  }

  const message = req.body.message || '';

  const updated = await PurchaseRequest.findOneAndUpdate(
    { _id: existing._id, status: { $in: ['Pending', 'Counter Offered'] } },
    {
      $set: {
        status: 'Rejected',
        sellerResponse: message,
      },
      $push: {
        negotiationHistory: {
          action: 'Rejected',
          status: 'Rejected',
          actor: req.user._id,
          actorRole: 'seller',
          quantity: existing.counterOfferQuantity || existing.requestedQuantity,
          pricePerUnit: existing.counterOfferPrice || existing.proposedPrice,
          message,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('This purchase request was already processed.', 409);
  }

  await updated.populate(POPULATE_PARTIES);

  await safeSideEffect(async () => {
    await createNotification({
      recipient: existing.buyer,
      type: 'REQUEST_REJECTED',
      title: 'Purchase request rejected',
      message: `Seller declined your purchase request${message ? `: ${message}` : '.'}`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updated._id },
    });
    await logActivityForParticipants([existing.buyer, existing.seller], {
      actor: req.user._id,
      type: 'REQUEST_REJECTED',
      title: 'Purchase request rejected',
      description: 'Seller rejected the purchase request.',
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updated._id },
    });
  });

  res.status(200).json({
    success: true,
    message: 'Purchase request rejected',
    data: {
      request: updated,
    },
  });
});

/**
 * @desc    Seller submits a counteroffer (price and/or quantity) without reserving stock
 * @route   PATCH /api/requests/:id/counteroffer
 * @route   PUT /api/requests/:id/counter
 * @access  Private (Intended seller only)
 */
const counterofferRequest = asyncHandler(async (req, res) => {
  const existing = await PurchaseRequest.findById(req.params.id);
  if (!existing) {
    throw new AppError('Purchase request not found', 404);
  }

  if (existing.seller.toString() !== req.user._id.toString()) {
    throw new AppError('Only the intended seller can submit a counteroffer.', 403);
  }

  if (!['Pending', 'Counter Offered'].includes(existing.status)) {
    throw new AppError(`Cannot counteroffer a request with status "${existing.status}".`, 400);
  }

  const { counterOfferPrice, counterOfferQuantity, message } = req.body;
  const effectiveQty = counterOfferQuantity || existing.requestedQuantity;

  const listing = await Inventory.findById(existing.inventory);
  if (!listing || !['Available', 'Partially Reserved'].includes(listing.status)) {
    throw new AppError('Inventory listing is no longer available.', 400);
  }

  const unreserved = Math.max(0, listing.availableQuantity - listing.reservedQuantity);
  if (effectiveQty > unreserved) {
    throw new AppError(
      `Counteroffer quantity (${effectiveQty}) exceeds currently unreserved stock (${unreserved}).`,
      400
    );
  }

  const updated = await PurchaseRequest.findOneAndUpdate(
    { _id: existing._id, status: { $in: ['Pending', 'Counter Offered'] } },
    {
      $set: {
        status: 'Counter Offered',
        counterOfferPrice,
        counterOfferQuantity: effectiveQty,
        totalProposedAmount: Number((effectiveQty * counterOfferPrice).toFixed(2)),
        sellerResponse: message || '',
      },
      $push: {
        negotiationHistory: {
          action: 'Counter Offered',
          status: 'Counter Offered',
          actor: req.user._id,
          actorRole: 'seller',
          quantity: effectiveQty,
          pricePerUnit: counterOfferPrice,
          message: message || '',
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('This purchase request was already processed.', 409);
  }

  await updated.populate(POPULATE_PARTIES);

  await safeSideEffect(async () => {
    await createNotification({
      recipient: existing.buyer,
      type: 'COUNTER_OFFER_RECEIVED',
      title: 'Counteroffer received',
      message: `Seller proposed ${effectiveQty} units at ${counterOfferPrice}/unit.`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updated._id },
    });
    await logActivityForParticipants([existing.buyer, existing.seller], {
      actor: req.user._id,
      type: 'COUNTER_OFFER_SUBMITTED',
      title: 'Counteroffer submitted',
      description: `Seller proposed ${effectiveQty} units at ${counterOfferPrice}/unit.`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updated._id },
    });
  });

  res.status(200).json({
    success: true,
    message: 'Counteroffer submitted successfully',
    data: {
      request: updated,
    },
  });
});

/**
 * @desc    Buyer accepts a seller's counteroffer and atomically reserves stock
 * @route   PATCH /api/requests/:id/accept-counteroffer
 * @route   PUT /api/requests/:id/accept-counteroffer
 * @access  Private (Requesting buyer only)
 */
const acceptCounteroffer = asyncHandler(async (req, res) => {
  const existing = await PurchaseRequest.findById(req.params.id);
  if (!existing) {
    throw new AppError('Purchase request not found', 404);
  }

  if (existing.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('Only the requesting buyer can accept this counteroffer.', 403);
  }

  if (['Accepted', 'Buyer Confirmed', 'Completed'].includes(existing.status)) {
    throw new AppError('This offer has already been accepted.', 409);
  }

  if (existing.status !== 'Counter Offered' || existing.counterOfferPrice === null) {
    throw new AppError('There is no active counteroffer to accept on this request.', 400);
  }

  const message = req.body.message || '';
  const quantityToReserve = existing.counterOfferQuantity || existing.requestedQuantity;
  const agreedPrice = existing.counterOfferPrice;
  const reservationExpiresAt = getReservationExpiryDate();

  const updatedRequest = await runWithTransactionOrFallback(async (session) => {
    const reservedInventory = await reserveStockAtomically(
      existing.inventory,
      quantityToReserve,
      session
    );

    if (!reservedInventory) {
      throw new AppError(
        'Insufficient unreserved stock available to accept this counteroffer.',
        409
      );
    }

    const requestOptions = { returnDocument: 'after' };
    if (session) requestOptions.session = session;

    const transitioned = await PurchaseRequest.findOneAndUpdate(
      { _id: existing._id, status: 'Counter Offered' },
      {
        $set: {
          status: 'Accepted',
          agreedQuantity: quantityToReserve,
          agreedUnitPrice: agreedPrice,
          totalProposedAmount: Number((quantityToReserve * agreedPrice).toFixed(2)),
          reservedStockQuantity: quantityToReserve,
          reservationExpiresAt,
        },
        $push: {
          negotiationHistory: {
            action: 'Counter Offer Accepted',
            status: 'Accepted',
            actor: req.user._id,
            actorRole: 'buyer',
            quantity: quantityToReserve,
            pricePerUnit: agreedPrice,
            message,
          },
        },
      },
      requestOptions
    );

    if (!transitioned) {
      if (!session) {
        await releaseStockAtomically(existing.inventory, quantityToReserve);
      }
      throw new AppError('This counteroffer was already processed.', 409);
    }

    return transitioned;
  });

  await updatedRequest.populate(POPULATE_PARTIES);

  await safeSideEffect(async () => {
    await createNotification({
      recipient: existing.seller,
      type: 'COUNTER_OFFER_ACCEPTED',
      title: 'Counteroffer accepted',
      message: `Buyer accepted your counteroffer for ${quantityToReserve} units at ${agreedPrice}/unit.`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updatedRequest._id },
    });
  });

  res.status(200).json({
    success: true,
    message: 'Counteroffer accepted and inventory reserved',
    data: {
      request: updatedRequest,
    },
  });
});

/**
 * @desc    Buyer rejects a seller's counteroffer
 * @route   PATCH /api/requests/:id/reject-counteroffer
 * @route   PUT /api/requests/:id/reject-counteroffer
 * @access  Private (Requesting buyer only)
 */
const rejectCounteroffer = asyncHandler(async (req, res) => {
  const existing = await PurchaseRequest.findById(req.params.id);
  if (!existing) {
    throw new AppError('Purchase request not found', 404);
  }

  if (existing.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('Only the requesting buyer can reject this counteroffer.', 403);
  }

  if (existing.status !== 'Counter Offered') {
    throw new AppError('There is no active counteroffer to reject on this request.', 400);
  }

  const message = req.body.message || '';

  const updated = await PurchaseRequest.findOneAndUpdate(
    { _id: existing._id, status: 'Counter Offered' },
    {
      $set: { status: 'Rejected' },
      $push: {
        negotiationHistory: {
          action: 'Counter Offer Rejected',
          status: 'Rejected',
          actor: req.user._id,
          actorRole: 'buyer',
          quantity: existing.counterOfferQuantity || existing.requestedQuantity,
          pricePerUnit: existing.counterOfferPrice,
          message,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('This counteroffer was already processed.', 409);
  }

  await updated.populate(POPULATE_PARTIES);

  await safeSideEffect(async () => {
    await createNotification({
      recipient: existing.seller,
      type: 'COUNTER_OFFER_REJECTED',
      title: 'Counteroffer rejected',
      message: `Buyer declined your counteroffer${message ? `: ${message}` : '.'}`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updated._id },
    });
  });

  res.status(200).json({
    success: true,
    message: 'Counteroffer rejected',
    data: {
      request: updated,
    },
  });
});

/**
 * @desc    Buyer cancels an eligible purchase request and releases any reserved stock exactly once
 * @route   PATCH /api/requests/:id/cancel
 * @route   PUT /api/requests/:id/cancel
 * @access  Private (Requesting buyer only)
 */
const cancelRequest = asyncHandler(async (req, res) => {
  const existing = await PurchaseRequest.findById(req.params.id);
  if (!existing) {
    throw new AppError('Purchase request not found', 404);
  }

  if (existing.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('Only the requesting buyer can cancel this purchase request.', 403);
  }

  if (['Expired', 'Cancelled'].includes(existing.status)) {
    throw new AppError(`This purchase request is already ${existing.status}.`, 409);
  }

  if (!['Pending', 'Counter Offered', 'Accepted'].includes(existing.status)) {
    throw new AppError(`Cannot cancel a request with status "${existing.status}".`, 400);
  }

  const message = req.body.message || '';

  const result = await runWithTransactionOrFallback(async (session) => {
    const requestOptions = { returnDocument: 'before' };
    if (session) requestOptions.session = session;

    // returnDocument: 'before' ensures only the single winning atomic transition reads & releases reservedStockQuantity
    const preTransitionDoc = await PurchaseRequest.findOneAndUpdate(
      {
        _id: existing._id,
        buyer: req.user._id,
        status: { $in: ['Pending', 'Counter Offered', 'Accepted'] },
      },
      {
        $set: {
          status: 'Cancelled',
          reservedStockQuantity: 0,
          reservationExpiresAt: null,
        },
        $push: {
          negotiationHistory: {
            action: 'Cancelled',
            status: 'Cancelled',
            actor: req.user._id,
            actorRole: 'buyer',
            quantity: existing.agreedQuantity || existing.requestedQuantity,
            pricePerUnit: existing.agreedUnitPrice || existing.proposedPrice,
            message,
          },
        },
      },
      requestOptions
    );

    if (!preTransitionDoc) {
      throw new AppError('This purchase request has already been cancelled, confirmed, or expired.', 409);
    }

    let releasedInventory = null;
    if (preTransitionDoc.reservedStockQuantity > 0) {
      releasedInventory = await releaseStockAtomically(
        preTransitionDoc.inventory,
        preTransitionDoc.reservedStockQuantity,
        session
      );
    }

    return {
      releasedQty: preTransitionDoc.reservedStockQuantity,
      releasedInventory,
    };
  });

  const updatedRequest = await PurchaseRequest.findById(existing._id).populate(POPULATE_PARTIES);

  await safeSideEffect(async () => {
    const productName = updatedRequest.inventory?.productName || 'inventory';
    await notifyUsers([existing.seller], {
      type: 'RESERVATION_CANCELLED',
      title: 'Purchase request cancelled',
      message: `Buyer cancelled the request for "${productName}".${result.releasedQty > 0 ? ` ${result.releasedQty} reserved units were released.` : ''}`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updatedRequest._id },
    });
    if (result.releasedQty > 0) {
      await notifyInterestedBuyersOnStockRelease(
        existing.inventory,
        existing.buyer,
        productName
      );
    }
    await logActivityForParticipants([existing.buyer, existing.seller], {
      actor: req.user._id,
      type: 'RESERVATION_CANCELLED',
      title: 'Request cancelled',
      description: `Buyer cancelled request${result.releasedQty > 0 ? ` and released ${result.releasedQty} reserved units` : ''}.`,
      relatedEntity: { entityType: 'PurchaseRequest', entityId: updatedRequest._id },
    });
  });

  res.status(200).json({
    success: true,
    message: 'Purchase request cancelled successfully',
    data: {
      request: updatedRequest,
    },
  });
});

module.exports = {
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
};
