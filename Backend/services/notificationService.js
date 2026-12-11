const { Notification } = require('../models/Notification');
const User = require('../models/User');

/**
 * Create and persist a notification document in MongoDB, then emit it
 * to the recipient's private Socket.IO room (`user:<recipient>`).
 * Supports an optional `dedupeKey` so repeated idempotent processing never duplicates notifications.
 */
async function createNotification({
  recipient,
  type,
  title,
  message,
  relatedEntity = undefined,
  dedupeKey = null,
}) {
  if (!recipient) {
    return null;
  }

  if (dedupeKey) {
    const existing = await Notification.findOne({ recipient, dedupeKey });
    if (existing) {
      return existing;
    }
  }

  let notification;
  try {
    notification = await Notification.create({
      recipient,
      type,
      title,
      message,
      relatedEntity,
      dedupeKey: dedupeKey || null,
    });
  } catch (error) {
    if (error.code === 11000 && dedupeKey) {
      return Notification.findOne({ recipient, dedupeKey });
    }
    throw error;
  }

  // Lazy require prevents circular imports when socketManager uses services
  const { emitToUser } = require('../sockets/socketManager');
  emitToUser(recipient, 'notification:new', { notification });

  return notification;
}

/**
 * Notify multiple recipients safely (deduplicating recipient IDs).
 */
async function notifyUsers(recipientIds, payload) {
  const uniqueIds = [...new Set(recipientIds.filter(Boolean).map((id) => String(id)))];
  if (uniqueIds.length === 0) {
    return [];
  }

  return Promise.all(
    uniqueIds.map((recipient) =>
      createNotification({
        recipient,
        ...payload,
      })
    )
  );
}

/**
 * Notify users watching an inventory listing when reserved stock becomes available again.
 */
async function notifyInterestedBuyersOnStockRelease(inventoryId, excludeUserId, productName) {
  if (!inventoryId) {
    return [];
  }

  const watchers = await User.find({
    watchlist: inventoryId,
    isActive: true,
    ...(excludeUserId ? { _id: { $ne: excludeUserId } } : {}),
  }).select('_id');

  const watcherIds = watchers.map((u) => u._id);
  if (watcherIds.length === 0) {
    return [];
  }

  return notifyUsers(watcherIds, {
    type: 'STOCK_AVAILABLE',
    title: 'Reserved stock released',
    message: `Reserved units of "${productName || 'watched inventory'}" are available again.`,
    relatedEntity: {
      entityType: 'Inventory',
      entityId: inventoryId,
    },
  });
}

module.exports = {
  createNotification,
  notifyUsers,
  notifyInterestedBuyersOnStockRelease,
};
