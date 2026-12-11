const User = require('../models/User');
const { PurchaseRequest } = require('../models/PurchaseRequest');
const { BuyerRequirement } = require('../models/BuyerRequirement');
const { Transaction } = require('../models/Transaction');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');
const {
  runWithTransactionOrFallback,
  completeReservedStockAtomically,
  releaseStockAtomically,
} = require('../services/reservationService');
const {
  notifyUsers,
  notifyInterestedBuyersOnStockRelease,
} = require('../services/notificationService');
const { logActivityForParticipants } = require('../services/activityService');

const POPULATE_TRANSACTION = [
  { path: 'buyer', select: 'businessName ownerName location averageRating totalReviews logo' },
  { path: 'seller', select: 'businessName ownerName location averageRating totalReviews logo' },
  {
    path: 'inventory',
    select: 'productName category unit sellingPrice condition pickupLocation status images',
  },
  {
    path: 'requirement',
    select: 'productName category requiredQuantity fulfilledQuantity remainingQuantity unit status',
  },
  {
    path: 'purchaseRequest',
    select: 'status requestedQuantity agreedQuantity agreedUnitPrice confirmedAt',
  },
];

// Allowed seller fulfillment transitions
const SELLER_TRANSITIONS = {
  Confirmed: ['Preparing', 'Ready for Pickup'],
  Preparing: ['Ready for Pickup', 'Dispatched'],
  'Ready for Pickup': ['Dispatched', 'Delivered'],
  Dispatched: ['Delivered'],
};

const CANCELLABLE_TRANSACTION_STATUSES = ['Confirmed', 'Preparing', 'Ready for Pickup'];
const COMPLETABLE_TRANSACTION_STATUSES = ['Ready for Pickup', 'Dispatched', 'Delivered'];

async function safeSideEffect(fn) {
  try {
    await fn();
  } catch (error) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('Transaction notification/activity error:', error.message);
    }
  }
}

/**
 * Atomically credit fulfilled quantity and seller contribution on a BuyerRequirement.
 */
async function creditRequirementFulfillment(tx, session = null) {
  if (!tx.requirement) {
    return null;
  }

  const now = new Date();
  const contribution = {
    seller: tx.seller,
    transaction: tx._id,
    quantity: tx.quantity,
    agreedUnitPrice: tx.agreedUnitPrice,
    contributedAt: now,
  };

  const options = {
    returnDocument: 'after',
    updatePipeline: true,
  };
  if (session) {
    options.session = session;
  }

  const updatedReq = await BuyerRequirement.findOneAndUpdate(
    {
      _id: tx.requirement,
      'sellerContributions.transaction': { $ne: tx._id },
    },
    [
      {
        $set: {
          fulfilledQuantity: { $add: [{ $ifNull: ['$fulfilledQuantity', 0] }, tx.quantity] },
          sellerContributions: {
            $concatArrays: [{ $ifNull: ['$sellerContributions', []] }, [contribution]],
          },
        },
      },
      {
        $set: {
          remainingQuantity: {
            $max: [0, { $subtract: ['$requiredQuantity', '$fulfilledQuantity'] }],
          },
        },
      },
      {
        $set: {
          status: {
            $cond: [
              { $eq: ['$status', 'Closed'] },
              'Closed',
              {
                $cond: [
                  { $lte: ['$remainingQuantity', 0] },
                  'Fulfilled',
                  {
                    $cond: [
                      { $gt: ['$fulfilledQuantity', 0] },
                      'Partially Fulfilled',
                      'Open',
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
    ],
    options
  );

  // Close unreserved competing offers once the requirement reaches Fulfilled
  if (updatedReq && updatedReq.status === 'Fulfilled') {
    const closeOpts = session ? { session } : {};
    await PurchaseRequest.updateMany(
      {
        requirement: updatedReq._id,
        status: { $in: ['Pending', 'Counter Offered'] },
        reservedStockQuantity: 0,
      },
      {
        $set: { status: 'Cancelled' },
        $push: {
          negotiationHistory: {
            action: 'Cancelled',
            status: 'Cancelled',
            actor: null,
            actorRole: 'system',
            message: 'Requirement fulfilled by accepted seller transaction(s).',
            timestamp: now,
          },
        },
      },
      closeOpts
    );
  }

  return updatedReq;
}

/**
 * @desc    Create a transaction from a Buyer Confirmed purchase request
 * @route   POST /api/transactions
 * @access  Private (Buyer or seller participant of the Buyer Confirmed request)
 */
const createTransaction = asyncHandler(async (req, res) => {
  const { purchaseRequestId, pickupDetails } = req.body;

  const purchaseRequest = await PurchaseRequest.findById(purchaseRequestId);
  if (!purchaseRequest) {
    throw new AppError('Purchase request not found', 404);
  }

  const userId = req.user._id.toString();
  const isBuyer = purchaseRequest.buyer.toString() === userId;
  const isSeller = purchaseRequest.seller.toString() === userId;

  if (!isBuyer && !isSeller) {
    throw new AppError('You are not authorized to create a transaction for this request.', 403);
  }

  if (purchaseRequest.status !== 'Buyer Confirmed') {
    throw new AppError(
      `Transactions can only be created from Buyer Confirmed requests. Current status is "${purchaseRequest.status}".`,
      400
    );
  }

  const existingTx = await Transaction.findOne({ purchaseRequest: purchaseRequest._id });
  if (existingTx) {
    throw new AppError('A transaction already exists for this purchase request.', 409);
  }

  const quantity = purchaseRequest.agreedQuantity || purchaseRequest.requestedQuantity;
  const agreedUnitPrice = purchaseRequest.agreedUnitPrice ?? purchaseRequest.proposedPrice;
  const totalAmount = Number((quantity * agreedUnitPrice).toFixed(2));
  const actorRole = isBuyer ? 'buyer' : 'seller';

  let createdTx;
  try {
    createdTx = await runWithTransactionOrFallback(async (session) => {
      const txPayload = {
        buyer: purchaseRequest.buyer,
        seller: purchaseRequest.seller,
        purchaseRequest: purchaseRequest._id,
        requirement: purchaseRequest.requirement || null,
        inventory: purchaseRequest.inventory,
        quantity,
        agreedUnitPrice,
        totalAmount,
        status: 'Confirmed',
        pickupDetails: pickupDetails || {},
        stockSettled: false,
        requirementCredited: false,
        statusHistory: [
          {
            status: 'Confirmed',
            actor: req.user._id,
            actorRole,
            note: 'Transaction created from Buyer Confirmed purchase request',
          },
        ],
      };

      const createOpts = session ? { session } : {};
      const [created] = await Transaction.create([txPayload], createOpts);
      return created;
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError('A transaction already exists for this purchase request.', 409);
    }
    throw error;
  }

  await createdTx.populate(POPULATE_TRANSACTION);

  await safeSideEffect(async () => {
    const productName = createdTx.inventory?.productName || 'inventory item';
    await notifyUsers([createdTx.buyer._id, createdTx.seller._id], {
      type: 'TRANSACTION_UPDATE',
      title: 'Transaction created',
      message: `Transaction confirmed for ${quantity} units of "${productName}" (Total: ${totalAmount}).`,
      relatedEntity: { entityType: 'Transaction', entityId: createdTx._id },
      dedupeKey: `TRANSACTION_CREATED:${createdTx._id}`,
    });
    await logActivityForParticipants([createdTx.buyer._id, createdTx.seller._id], {
      actor: req.user._id,
      type: 'TRANSACTION_CREATED',
      title: 'Transaction created',
      description: `Created transaction for ${quantity} units of "${productName}".`,
      relatedEntity: { entityType: 'Transaction', entityId: createdTx._id },
    });
  });

  res.status(201).json({
    success: true,
    message: 'Transaction created successfully',
    data: {
      transaction: createdTx,
    },
  });
});

/**
 * Helper for paginated transaction queries.
 */
async function listTransactions(filter, queryParams) {
  const { status, page = 1, limit = 10 } = queryParams;
  if (status) {
    filter.status = status;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .populate(POPULATE_TRANSACTION)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Transaction.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * @desc    List all transactions involving the authenticated user (as buyer or seller)
 * @route   GET /api/transactions
 * @access  Private
 */
const getAllMyTransactions = asyncHandler(async (req, res) => {
  const { role } = req.query;
  let filter;

  if (role === 'buyer') {
    filter = { buyer: req.user._id };
  } else if (role === 'seller') {
    filter = { seller: req.user._id };
  } else {
    filter = { $or: [{ buyer: req.user._id }, { seller: req.user._id }] };
  }

  const result = await listTransactions(filter, req.query);

  res.status(200).json({
    success: true,
    message: 'Transactions fetched successfully',
    data: result,
  });
});

/**
 * @desc    List authenticated buyer's transactions
 * @route   GET /api/transactions/buyer
 * @access  Private (Member with buyer or both capability)
 */
const getBuyerTransactions = asyncHandler(async (req, res) => {
  const result = await listTransactions({ buyer: req.user._id }, req.query);

  res.status(200).json({
    success: true,
    message: 'Buyer transactions fetched successfully',
    data: result,
  });
});

/**
 * @desc    List authenticated seller's transactions
 * @route   GET /api/transactions/seller
 * @access  Private (Member with seller or both capability)
 */
const getSellerTransactions = asyncHandler(async (req, res) => {
  const result = await listTransactions({ seller: req.user._id }, req.query);

  res.status(200).json({
    success: true,
    message: 'Seller transactions fetched successfully',
    data: result,
  });
});

/**
 * @desc    List all split-fulfillment transactions for a buyer requirement
 * @route   GET /api/transactions/requirement/:requirementId
 * @access  Private (Requirement owner buyer only)
 */
const getTransactionsByRequirement = asyncHandler(async (req, res) => {
  const requirement = await BuyerRequirement.findById(req.params.requirementId);
  if (!requirement) {
    throw new AppError('Buyer requirement not found', 404);
  }

  if (requirement.buyer.toString() !== req.user._id.toString()) {
    throw new AppError(
      'You are not authorized to view transactions for another buyer’s requirement.',
      403
    );
  }

  const transactions = await Transaction.find({ requirement: requirement._id })
    .populate(POPULATE_TRANSACTION)
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    message: 'Requirement transactions fetched successfully',
    data: {
      requirement: {
        _id: requirement._id,
        productName: requirement.productName,
        requiredQuantity: requirement.requiredQuantity,
        fulfilledQuantity: requirement.fulfilledQuantity,
        remainingQuantity: requirement.remainingQuantity,
        status: requirement.status,
        sellerContributions: requirement.sellerContributions,
      },
      summary: {
        totalTransactions: transactions.length,
        completedTransactions: transactions.filter((t) => t.status === 'Completed').length,
        activeTransactions: transactions.filter(
          (t) => !['Completed', 'Cancelled'].includes(t.status)
        ).length,
      },
      transactions,
    },
  });
});

/**
 * @desc    Get single transaction details (participant or admin only)
 * @route   GET /api/transactions/:id
 * @access  Private
 */
const getTransactionById = asyncHandler(async (req, res) => {
  const transaction = await Transaction.findById(req.params.id).populate(POPULATE_TRANSACTION);
  if (!transaction) {
    throw new AppError('Transaction not found', 404);
  }

  const userId = req.user._id.toString();
  const isParticipant =
    transaction.buyer._id.toString() === userId ||
    transaction.seller._id.toString() === userId ||
    req.user.role === 'admin';

  if (!isParticipant) {
    throw new AppError('You are not authorized to view this transaction.', 403);
  }

  res.status(200).json({
    success: true,
    message: 'Transaction fetched successfully',
    data: {
      transaction,
    },
  });
});

/**
 * Shared helper for seller fulfillment status updates.
 */
async function transitionSellerTransactionStatus(transactionId, sellerId, nextStatus, note = '', pickupDetails) {
  const existing = await Transaction.findById(transactionId);
  if (!existing) {
    throw new AppError('Transaction not found', 404);
  }

  if (existing.seller.toString() !== sellerId.toString()) {
    throw new AppError('Only the seller of this transaction can update fulfillment status.', 403);
  }

  const allowedNext = SELLER_TRANSITIONS[existing.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(
      `Invalid status transition from "${existing.status}" to "${nextStatus}".`,
      400
    );
  }

  const updateFields = { status: nextStatus };
  if (pickupDetails) {
    if (pickupDetails.location !== undefined) updateFields['pickupDetails.location'] = pickupDetails.location;
    if (pickupDetails.instructions !== undefined)
      updateFields['pickupDetails.instructions'] = pickupDetails.instructions;
    if (pickupDetails.scheduledDate !== undefined)
      updateFields['pickupDetails.scheduledDate'] = pickupDetails.scheduledDate;
    if (pickupDetails.referenceCode !== undefined)
      updateFields['pickupDetails.referenceCode'] = pickupDetails.referenceCode;
  }

  const updated = await Transaction.findOneAndUpdate(
    { _id: existing._id, seller: sellerId, status: existing.status },
    {
      $set: updateFields,
      $push: {
        statusHistory: {
          status: nextStatus,
          actor: sellerId,
          actorRole: 'seller',
          note: note || `Status updated to ${nextStatus}`,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('Transaction status changed concurrently. Please retry.', 409);
  }

  await updated.populate(POPULATE_TRANSACTION);

  await safeSideEffect(async () => {
    const productName = updated.inventory?.productName || 'inventory item';
    await notifyUsers([updated.buyer._id], {
      type: 'TRANSACTION_UPDATE',
      title: `Order status: ${nextStatus}`,
      message: `Seller updated your order for "${productName}" to "${nextStatus}".`,
      relatedEntity: { entityType: 'Transaction', entityId: updated._id },
    });
    await logActivityForParticipants([updated.buyer._id, updated.seller._id], {
      actor: sellerId,
      type: 'TRANSACTION_UPDATED',
      title: `Transaction ${nextStatus}`,
      description: `Fulfillment status updated to ${nextStatus} for "${productName}".`,
      relatedEntity: { entityType: 'Transaction', entityId: updated._id },
    });
  });

  return updated;
}

/**
 * @desc    Seller updates transaction fulfillment status (Preparing -> Ready for Pickup -> Dispatched -> Delivered)
 * @route   PATCH /api/transactions/:id/status
 * @access  Private (Transaction seller only)
 */
const updateTransactionStatus = asyncHandler(async (req, res) => {
  const { status, note, pickupDetails } = req.body;
  const updated = await transitionSellerTransactionStatus(
    req.params.id,
    req.user._id,
    status,
    note,
    pickupDetails
  );

  res.status(200).json({
    success: true,
    message: `Transaction status updated to ${updated.status}`,
    data: {
      transaction: updated,
    },
  });
});

/**
 * @desc    Seller marks transaction Ready for Pickup (master prompt alias)
 * @route   PUT /api/transactions/:id/ready
 * @access  Private (Transaction seller only)
 */
const markTransactionReady = asyncHandler(async (req, res) => {
  const updated = await transitionSellerTransactionStatus(
    req.params.id,
    req.user._id,
    'Ready for Pickup',
    req.body?.note || 'Order is ready for pickup'
  );

  res.status(200).json({
    success: true,
    message: 'Transaction marked as Ready for Pickup',
    data: {
      transaction: updated,
    },
  });
});

/**
 * @desc    Buyer confirms delivery/receipt, completing transaction and settling reserved stock once
 * @route   PATCH /api/transactions/:id/confirm-delivery
 * @route   PUT /api/transactions/:id/complete
 * @access  Private (Transaction buyer only)
 */
const confirmDeliveryAndComplete = asyncHandler(async (req, res) => {
  const existing = await Transaction.findById(req.params.id);
  if (!existing) {
    throw new AppError('Transaction not found', 404);
  }

  if (existing.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('Only the buyer of this transaction can confirm delivery.', 403);
  }

  // Idempotent completion: repeated calls never deduct stock or credit requirement twice
  if (existing.status === 'Completed' && existing.stockSettled) {
    await existing.populate(POPULATE_TRANSACTION);
    return res.status(200).json({
      success: true,
      message: 'Transaction is already completed',
      data: {
        transaction: existing,
      },
    });
  }

  if (!COMPLETABLE_TRANSACTION_STATUSES.includes(existing.status)) {
    throw new AppError(
      `Cannot confirm delivery while transaction status is "${existing.status}". Seller must mark it Ready for Pickup, Dispatched, or Delivered first.`,
      400
    );
  }

  const note = req.body?.note || 'Buyer confirmed delivery and completed transaction';
  const now = new Date();

  const completed = await runWithTransactionOrFallback(async (session) => {
    const claimOpts = { returnDocument: 'before' };
    if (session) claimOpts.session = session;

    const preClaimTx = await Transaction.findOneAndUpdate(
      {
        _id: existing._id,
        buyer: req.user._id,
        status: { $in: COMPLETABLE_TRANSACTION_STATUSES },
        stockSettled: false,
      },
      {
        $set: {
          status: 'Completed',
          stockSettled: true,
          requirementCredited: Boolean(existing.requirement),
          completedAt: now,
        },
        $push: {
          statusHistory: {
            status: 'Completed',
            actor: req.user._id,
            actorRole: 'buyer',
            note,
            timestamp: now,
          },
        },
      },
      claimOpts
    );

    if (!preClaimTx) {
      const latest = await Transaction.findById(existing._id);
      if (latest && latest.status === 'Completed' && latest.stockSettled) {
        return { alreadyCompleted: true, transaction: latest };
      }
      throw new AppError('Transaction status changed concurrently. Unable to complete.', 409);
    }

    // Deduct reserved stock from both availableQuantity and reservedQuantity once
    const settledInventory = await completeReservedStockAtomically(
      preClaimTx.inventory,
      preClaimTx.quantity,
      session
    );

    if (!settledInventory) {
      // On standalone MongoDB, compensate the Transaction doc back to preClaimTx.status
      if (!session) {
        await Transaction.findByIdAndUpdate(preClaimTx._id, {
          $set: {
            status: preClaimTx.status,
            stockSettled: false,
            requirementCredited: false,
            completedAt: null,
          },
          $pop: { statusHistory: 1 },
        });
      }
      throw new AppError('Unable to settle inventory stock for transaction completion.', 409);
    }

    // Update linked PurchaseRequest to Completed and clear reservedStockQuantity
    const prOpts = session ? { session } : {};
    await PurchaseRequest.findByIdAndUpdate(
      preClaimTx.purchaseRequest,
      {
        $set: { status: 'Completed', reservedStockQuantity: 0 },
        $push: {
          negotiationHistory: {
            action: 'Completed',
            status: 'Completed',
            actor: req.user._id,
            actorRole: 'buyer',
            quantity: preClaimTx.quantity,
            pricePerUnit: preClaimTx.agreedUnitPrice,
            message: note,
            timestamp: now,
          },
        },
      },
      prOpts
    );

    // Update linked BuyerRequirement split fulfillment quantities & status
    if (preClaimTx.requirement) {
      await creditRequirementFulfillment(preClaimTx, session);
    }

    // Update completed trade stats for both parties
    const userOpts = session ? { session } : {};
    await Promise.all([
      User.findByIdAndUpdate(preClaimTx.buyer, { $inc: { completedTradesCount: 1 } }, userOpts),
      User.findByIdAndUpdate(preClaimTx.seller, { $inc: { completedTradesCount: 1 } }, userOpts),
    ]);

    const finalTx = await Transaction.findById(preClaimTx._id, null, prOpts);
    return { alreadyCompleted: false, transaction: finalTx };
  });

  await completed.transaction.populate(POPULATE_TRANSACTION);

  if (!completed.alreadyCompleted) {
    await safeSideEffect(async () => {
      const productName = completed.transaction.inventory?.productName || 'inventory item';
      await notifyUsers([completed.transaction.buyer._id, completed.transaction.seller._id], {
        type: 'TRANSACTION_UPDATE',
        title: 'Transaction completed',
        message: `Delivery confirmed for ${completed.transaction.quantity} units of "${productName}".`,
        relatedEntity: { entityType: 'Transaction', entityId: completed.transaction._id },
        dedupeKey: `TRANSACTION_COMPLETED:${completed.transaction._id}`,
      });
      await logActivityForParticipants(
        [completed.transaction.buyer._id, completed.transaction.seller._id],
        {
          actor: req.user._id,
          type: 'TRANSACTION_COMPLETED',
          title: 'Transaction completed',
          description: `Completed trade for ${completed.transaction.quantity} units of "${productName}".`,
          relatedEntity: { entityType: 'Transaction', entityId: completed.transaction._id },
        }
      );
    });
  }

  return res.status(200).json({
    success: true,
    message: completed.alreadyCompleted
      ? 'Transaction is already completed'
      : 'Delivery confirmed and transaction completed successfully',
    data: {
      transaction: completed.transaction,
    },
  });
});

/**
 * @desc    Cancel an eligible transaction (before dispatch/delivery) and release reserved stock
 * @route   PATCH /api/transactions/:id/cancel
 * @route   PUT /api/transactions/:id/cancel
 * @access  Private (Transaction buyer or seller)
 */
const cancelTransaction = asyncHandler(async (req, res) => {
  const existing = await Transaction.findById(req.params.id);
  if (!existing) {
    throw new AppError('Transaction not found', 404);
  }

  const userId = req.user._id.toString();
  const isBuyer = existing.buyer.toString() === userId;
  const isSeller = existing.seller.toString() === userId;

  if (!isBuyer && !isSeller) {
    throw new AppError('You are not authorized to cancel this transaction.', 403);
  }

  if (existing.status === 'Cancelled') {
    throw new AppError('This transaction is already cancelled.', 409);
  }

  if (!CANCELLABLE_TRANSACTION_STATUSES.includes(existing.status)) {
    throw new AppError(
      `Cannot cancel a transaction with status "${existing.status}".`,
      400
    );
  }

  const reason = req.body?.reason || req.body?.note || 'Transaction cancelled';
  const actorRole = isBuyer ? 'buyer' : 'seller';
  const now = new Date();

  const cancelledTx = await runWithTransactionOrFallback(async (session) => {
    const claimOpts = { returnDocument: 'before' };
    if (session) claimOpts.session = session;

    const preCancelTx = await Transaction.findOneAndUpdate(
      {
        _id: existing._id,
        status: { $in: CANCELLABLE_TRANSACTION_STATUSES },
        stockSettled: false,
      },
      {
        $set: {
          status: 'Cancelled',
          stockSettled: true,
          cancelledAt: now,
          cancellationReason: reason,
        },
        $push: {
          statusHistory: {
            status: 'Cancelled',
            actor: req.user._id,
            actorRole,
            note: reason,
            timestamp: now,
          },
        },
      },
      claimOpts
    );

    if (!preCancelTx) {
      throw new AppError('Transaction could not be cancelled because its status changed.', 409);
    }

    // Release reserved stock back to available inventory exactly once
    await releaseStockAtomically(preCancelTx.inventory, preCancelTx.quantity, session);

    const prOpts = session ? { session } : {};
    await PurchaseRequest.findByIdAndUpdate(
      preCancelTx.purchaseRequest,
      {
        $set: { status: 'Cancelled', reservedStockQuantity: 0 },
        $push: {
          negotiationHistory: {
            action: 'Cancelled',
            status: 'Cancelled',
            actor: req.user._id,
            actorRole,
            quantity: preCancelTx.quantity,
            pricePerUnit: preCancelTx.agreedUnitPrice,
            message: reason,
            timestamp: now,
          },
        },
      },
      prOpts
    );

    return Transaction.findById(preCancelTx._id, null, prOpts);
  });

  await cancelledTx.populate(POPULATE_TRANSACTION);

  await safeSideEffect(async () => {
    const productName = cancelledTx.inventory?.productName || 'inventory item';
    const recipient = isBuyer ? cancelledTx.seller._id : cancelledTx.buyer._id;
    await notifyUsers([recipient], {
      type: 'TRANSACTION_UPDATE',
      title: 'Transaction cancelled',
      message: `Transaction for ${cancelledTx.quantity} units of "${productName}" was cancelled (${reason}).`,
      relatedEntity: { entityType: 'Transaction', entityId: cancelledTx._id },
    });
    await notifyInterestedBuyersOnStockRelease(
      cancelledTx.inventory._id,
      cancelledTx.buyer._id,
      productName
    );
    await logActivityForParticipants([cancelledTx.buyer._id, cancelledTx.seller._id], {
      actor: req.user._id,
      type: 'TRANSACTION_CANCELLED',
      title: 'Transaction cancelled',
      description: `Cancelled transaction for ${cancelledTx.quantity} units of "${productName}".`,
      relatedEntity: { entityType: 'Transaction', entityId: cancelledTx._id },
    });
  });

  res.status(200).json({
    success: true,
    message: 'Transaction cancelled and reserved stock released',
    data: {
      transaction: cancelledTx,
    },
  });
});

module.exports = {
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
};

