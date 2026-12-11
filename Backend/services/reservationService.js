const mongoose = require('mongoose');
const { Inventory } = require('../models/Inventory');
const { PurchaseRequest } = require('../models/PurchaseRequest');
const { supportsTransactions } = require('../config/db');
const { notifyUsers, notifyInterestedBuyersOnStockRelease } = require('./notificationService');
const { logActivityForParticipants } = require('./activityService');

let expiryIntervalHandle = null;
let isProcessingExpirations = false;

/**
 * Compute reservation expiration timestamp using RESERVATION_EXPIRY_MINUTES.
 * @param {number} [overrideMinutes]
 * @returns {Date}
 */
function getReservationExpiryDate(overrideMinutes) {
  const configured = Number(overrideMinutes ?? process.env.RESERVATION_EXPIRY_MINUTES);
  const minutes = Number.isFinite(configured) && configured > 0 ? configured : 30;
  return new Date(Date.now() + minutes * 60 * 1000);
}

/**
 * Execute a multi-document operation inside a MongoDB transaction when replica sets are supported.
 * On standalone MongoDB deployments, executes without a session so callers use atomic conditional updates
 * and compensating rollbacks cleanly.
 * @param {(session: mongoose.ClientSession | null) => Promise<any>} work
 */
async function runWithTransactionOrFallback(work) {
  const useTransactions = await supportsTransactions();

  if (!useTransactions) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Build a MongoDB aggregation-pipeline update stage to keep Inventory.status synchronized with stock.
 */
function buildStatusSyncStage(now = new Date()) {
  return {
    $set: {
      status: {
        $cond: [
          {
            $and: [
              { $ne: [{ $ifNull: ['$expiryDate', null] }, null] },
              { $lte: ['$expiryDate', now] },
            ],
          },
          'Expired',
          {
            $cond: [
              { $lte: ['$availableQuantity', 0] },
              'Sold',
              {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'Inactive'] },
                      { $lte: ['$reservedQuantity', 0] },
                    ],
                  },
                  'Inactive',
                  {
                    $cond: [
                      { $gt: ['$reservedQuantity', 0] },
                      {
                        $cond: [
                          { $gte: ['$reservedQuantity', '$availableQuantity'] },
                          'Reserved',
                          'Partially Reserved',
                        ],
                      },
                      'Available',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  };
}

/**
 * Atomically reserve `quantity` units if enough unreserved stock exists.
 * Prevents concurrent buyers/requests from overselling the same stock.
 * @returns {Promise<object | null>} Updated Inventory document or null if insufficient stock.
 */
async function reserveStockAtomically(inventoryId, quantity, session = null) {
  if (!quantity || quantity <= 0) {
    return null;
  }

  const now = new Date();
  const options = {
    returnDocument: 'after',
    updatePipeline: true,
  };
  if (session) {
    options.session = session;
  }

  return Inventory.findOneAndUpdate(
    {
      _id: inventoryId,
      status: { $in: ['Available', 'Partially Reserved'] },
      $or: [
        { expiryDate: { $exists: false } },
        { expiryDate: null },
        { expiryDate: { $gt: now } },
      ],
      $expr: {
        $gte: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, quantity],
      },
    },
    [
      {
        $set: {
          reservedQuantity: { $add: ['$reservedQuantity', quantity] },
        },
      },
      buildStatusSyncStage(now),
    ],
    options
  );
}

/**
 * Atomically release previously reserved stock back to available inventory.
 * Never allows reservedQuantity to become negative.
 * @returns {Promise<object | null>}
 */
async function releaseStockAtomically(inventoryId, quantity, session = null) {
  if (!quantity || quantity <= 0) {
    return Inventory.findById(inventoryId);
  }

  const now = new Date();
  const options = {
    returnDocument: 'after',
    updatePipeline: true,
  };
  if (session) {
    options.session = session;
  }

  return Inventory.findOneAndUpdate(
    { _id: inventoryId },
    [
      {
        $set: {
          reservedQuantity: {
            $max: [0, { $subtract: ['$reservedQuantity', quantity] }],
          },
        },
      },
      buildStatusSyncStage(now),
    ],
    options
  );
}

/**
 * Atomically deduct reserved stock from both availableQuantity and reservedQuantity
 * when a transaction completes. Never allows negative quantities.
 * @returns {Promise<object | null>}
 */
async function completeReservedStockAtomically(inventoryId, quantity, session = null) {
  if (!quantity || quantity <= 0) {
    return null;
  }

  const now = new Date();
  const options = {
    returnDocument: 'after',
    updatePipeline: true,
  };
  if (session) {
    options.session = session;
  }

  return Inventory.findOneAndUpdate(
    {
      _id: inventoryId,
      availableQuantity: { $gte: quantity },
      reservedQuantity: { $gte: quantity },
    },
    [
      {
        $set: {
          availableQuantity: {
            $max: [0, { $subtract: ['$availableQuantity', quantity] }],
          },
          reservedQuantity: {
            $max: [0, { $subtract: ['$reservedQuantity', quantity] }],
          },
        },
      },
      buildStatusSyncStage(now),
    ],
    options
  );
}

/**
 * Atomically expire one overdue Accepted reservation and release its reserved stock exactly once.
 * Concurrent confirmation, cancellation, or duplicate expiry jobs cannot release stock twice.
 * @param {string|mongoose.Types.ObjectId} requestId
 * @returns {Promise<{ expiredRequest: object, releasedInventory: object | null } | null>}
 */
async function expireSingleReservation(requestId) {
  const now = new Date();

  const outcome = await runWithTransactionOrFallback(async (session) => {
    const findOptions = { returnDocument: 'before' };
    if (session) {
      findOptions.session = session;
    }

    // Only transitions if status is STILL 'Accepted' and deadline has passed
    const preUpdateDoc = await PurchaseRequest.findOneAndUpdate(
      {
        _id: requestId,
        status: 'Accepted',
        reservationExpiresAt: { $lte: now },
      },
      {
        $set: {
          status: 'Expired',
          reservedStockQuantity: 0,
          expiredAt: now,
        },
        $push: {
          negotiationHistory: {
            action: 'Expired',
            status: 'Expired',
            actor: null,
            actorRole: 'system',
            message: 'Reservation expired before buyer confirmation; reserved stock released.',
            timestamp: now,
          },
        },
      },
      findOptions
    );

    if (!preUpdateDoc) {
      return null;
    }

    let releasedInventory = null;
    if (preUpdateDoc.reservedStockQuantity > 0) {
      releasedInventory = await releaseStockAtomically(
        preUpdateDoc.inventory,
        preUpdateDoc.reservedStockQuantity,
        session
      );
    }

    return {
      preUpdateDoc,
      releasedInventory,
    };
  });

  if (!outcome) {
    return null;
  }

  const { preUpdateDoc, releasedInventory } = outcome;
  const expiredRequest = await PurchaseRequest.findById(preUpdateDoc._id);

  // Record notifications and activity logs without breaking expiration on secondary failures
  try {
    const qty = preUpdateDoc.reservedStockQuantity || preUpdateDoc.agreedQuantity || preUpdateDoc.requestedQuantity;
    const productName = releasedInventory?.productName || 'inventory item';

    await Promise.all([
      notifyUsers([preUpdateDoc.buyer, preUpdateDoc.seller], {
        type: 'RESERVATION_EXPIRED',
        title: 'Reservation expired',
        message: `Reservation for ${qty} units of "${productName}" expired because it was not confirmed in time. Reserved stock has been released.`,
        relatedEntity: {
          entityType: 'PurchaseRequest',
          entityId: preUpdateDoc._id,
        },
        dedupeKey: `RESERVATION_EXPIRED:${preUpdateDoc._id}`,
      }),
      notifyInterestedBuyersOnStockRelease(
        preUpdateDoc.inventory,
        preUpdateDoc.buyer,
        productName
      ),
      logActivityForParticipants([preUpdateDoc.buyer, preUpdateDoc.seller], {
        type: 'RESERVATION_EXPIRED',
        title: 'Reservation expired',
        description: `Unconfirmed reservation for ${qty} units of "${productName}" expired and released stock.`,
        relatedEntity: {
          entityType: 'PurchaseRequest',
          entityId: preUpdateDoc._id,
        },
      }),
    ]);
  } catch (notifyErr) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('Failed to record reservation expiry notifications:', notifyErr.message);
    }
  }

  return { expiredRequest, releasedInventory };
}

/**
 * Discover and expire all overdue Accepted reservations safely.
 * Guarded against overlapping execution within the same Node.js process.
 * @returns {Promise<{ skipped: boolean, processedCount: number, expiredIds: string[] }>}
 */
async function processExpiredReservations() {
  if (isProcessingExpirations) {
    return { skipped: true, processedCount: 0, expiredIds: [] };
  }

  isProcessingExpirations = true;
  const expiredIds = [];

  try {
    const now = new Date();
    const overdueRequests = await PurchaseRequest.find({
      status: 'Accepted',
      reservationExpiresAt: { $lte: now },
    })
      .select('_id')
      .lean();

    for (const item of overdueRequests) {
      const result = await expireSingleReservation(item._id);
      if (result) {
        expiredIds.push(String(item._id));
      }
    }

    return {
      skipped: false,
      processedCount: expiredIds.length,
      expiredIds,
    };
  } finally {
    isProcessingExpirations = false;
  }
}

/**
 * Start the periodic reservation expiration background check using Node's native setInterval.
 * Immediately runs one catch-up sweep so reservations that expired while offline are released.
 * @param {number} [intervalMs]
 */
function startReservationExpiryJob(intervalMs) {
  if (expiryIntervalHandle) {
    return expiryIntervalHandle;
  }

  const configuredMs = Number(intervalMs ?? process.env.RESERVATION_CHECK_INTERVAL_MS);
  const checkInterval = Number.isFinite(configuredMs) && configuredMs >= 1000 ? configuredMs : 60000;

  // Catch up immediately on startup/restart
  processExpiredReservations().catch((err) => {
    if (process.env.NODE_ENV !== 'test') {
      console.error('Initial reservation expiry sweep failed:', err.message);
    }
  });

  expiryIntervalHandle = setInterval(() => {
    processExpiredReservations().catch((err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.error('Periodic reservation expiry sweep failed:', err.message);
      }
    });
  }, checkInterval);

  if (typeof expiryIntervalHandle.unref === 'function') {
    expiryIntervalHandle.unref();
  }

  return expiryIntervalHandle;
}

/**
 * Stop the periodic reservation expiration job cleanly during server shutdown.
 */
function stopReservationExpiryJob() {
  if (expiryIntervalHandle) {
    clearInterval(expiryIntervalHandle);
    expiryIntervalHandle = null;
  }
}

/**
 * Report whether the periodic expiry timer is currently active.
 */
function isReservationExpiryJobRunning() {
  return expiryIntervalHandle !== null;
}

module.exports = {
  getReservationExpiryDate,
  runWithTransactionOrFallback,
  buildStatusSyncStage,
  reserveStockAtomically,
  releaseStockAtomically,
  completeReservedStockAtomically,
  expireSingleReservation,
  processExpiredReservations,
  startReservationExpiryJob,
  stopReservationExpiryJob,
  isReservationExpiryJobRunning,
};
